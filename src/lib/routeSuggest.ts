// "My budget, two or three countries": whole routes that start and end at
// home, priced flight by flight.
//
// A route is home → A → B (→ C) → home. The trip's days are split evenly
// between the stops, which fixes the day of every flight, and every flight is
// priced as the cheapest one-way fare seen that month (labelled as such when
// it was seen for a different day). Only routes whose flights the budget
// covers are offered first; if none fit, the cheapest few are shown as over.
//
// Pricing all orderings of all candidate cities pair by pair would cost
// hundreds of requests. Instead one request per city answers "cheapest from
// here to everywhere" (see oneWayFaresFrom), so a whole search costs one call
// per candidate city and month.
//
// The candidates are every city the site suggests (discoverPool.ts, ~200),
// narrowed by the traveller's continent and kind of place, then ranked
// with the one table already needed — fares from home — so the cities
// actually flown to from home, in season, come first. Only the top ones get
// a table of their own. On Workers Paid (since 27 Oct; 10,000 subrequests a
// request) MAX_REQUESTS is set by time, not by the limit: the tables are
// loaded 16 at a time and kept at the edge for six hours, so a repeat search
// for the same month answers from the cache.

import type { SeasonKind } from "@/lib/travelSeason/kinds";
import { DESTINATIONS } from "@/lib/destinations";
import { discoverCandidates, type Candidate } from "@/lib/discoverPool";
import { placeForDestination } from "@/lib/destinationPlace";
import { CITY_OF_AIRPORT, oneWayFaresFrom, tripFaresFrom, type OneWayFare } from "@/lib/providers/travelpayouts";
import { exploreFares, searchesLeft } from "@/lib/providers/serpapi";
import type { DestinationCategory, RouteLeg, RouteStop, RouteSuggestion } from "@/lib/types";
import { findCountryByEnglishName, type Continent } from "@/lib/countries";
import { findAirport } from "@/lib/airports";
import { cachedJson } from "@/lib/edgeCache";
import { agodaCity, agodaCityPick, agodaIdsOfOurCity } from "@/lib/providers/agoda";

/** Fare tables one search may load: home's, plus one per city and month. */
const MAX_REQUESTS = 121;
/**
 * Cities whose orderings are tried: 120 × 119 two-stop orderings, and
 * 40 × 39 × 38 ≈ 59,000 three-stop ones (each a few map lookups). On the
 * free plan 28 cities × 3 stops ran out of CPU (503); the paid plan allows
 * 30 s, and this stays well under a second.
 */
const MAX_CITIES: Record<2 | 3 | 4, number> = { 2: 120, 3: 40, 4: 18 };
/**
 * The longest hop between two stops (owner, 4 Dec: never far-apart cities):
 * ~2,500 km is about a 3½–4 hour flight — Istanbul–Tbilisi, Bangkok–Kuala
 * Lumpur, Paris–Rome — never Tokyo–Paris.
 */
const MAX_HOP_KM = 2500;

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** Fare tables fetched at the same time. */
const PARALLEL = 16;
/** How long a month's fare table from one city is reused. */
const TABLE_TTL = 6 * 3600;

export interface RouteQuery {
  origin: string; // IATA
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  stops: 2 | 3 | 4;
  budgetTotal: number;
  currency: string;
  /** Adults and children: the seats that are paid for. */
  paying: number;
  /** The party, for the exact-day price of the first flight. */
  adults: number;
  children: number;
  infants: number;
  directOnly: boolean;
  /** Any of these kinds of place; empty = any. */
  categories?: DestinationCategory[];
  /** Only stops on these continents; empty = anywhere. */
  continents?: Continent[];
  /** Only stops whose season that month is one of these; empty = any. */
  seasonKinds?: SeasonKind[];
  /** Flight + hotel: a hotel priced at every stop, against its own budget. */
  hotel?: { rooms: number; minStars: number; budget: number; childrenAges: number[] };
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** Split `total` nights over `n` stops, the extra nights going to the first. */
function splitNights(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => base + (i < total % n ? 1 : 0));
}

/**
 * Split `total` nights over the stops by weight (a bigger city, or one of
 * the kinds the traveller likes, gets more), at least two nights each; when
 * the trip is too short for that, evenly.
 */
function splitWeighted(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (total < 2 * n) return splitNights(total, n);
  const spare = total - 2 * n;
  const sum = weights.reduce((a, b) => a + b, 0) || n;
  const raw = weights.map((w) => (spare * w) / sum);
  const out = raw.map((r) => 2 + Math.floor(r));
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) out[order[k][1]]++;
  return out;
}

function permutations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  items.forEach((item, i) => {
    const rest = items.slice(0, i).concat(items.slice(i + 1));
    for (const tail of permutations(rest, k - 1)) out.push([item, ...tail]);
  });
  return out;
}

/** Sample fares for local development only, where there is no API token. */
function devFares(origin: string, month: string, codes: string[]): Map<string, OneWayFare> {
  const out = new Map<string, OneWayFare>();
  for (const code of [...new Set([...DESTINATIONS.map((d) => d.code), ...codes, "RUH", "JED", "DMM"])]) {
    let h = 0;
    for (const ch of origin + code + month) h = (h * 31 + ch.charCodeAt(0)) % 997;
    out.set(code, {
      destination: code,
      price: 250 + (h % 900),
      airline: "Sample Air",
      airlineCode: "XX",
      departureAt: `${month}-10T08:00:00Z`,
      transfers: h % 3 === 0 ? 0 : 1,
    });
  }
  return out;
}

/** What one search did, for the site check (never shown to visitors). */
export interface RouteStats {
  pool: number;
  candidates: number;
  tables: number;
  emptyTables: number;
  priced: number;
  /** Orderings that stopped at flight i (no fare, or not direct). */
  failAt?: number[];
  sameCountry?: number;
  /** Places in the home table (month ask) and how many are in the pool. */
  homeSize?: number;
  homeInPool?: number;
  /** Exact-day prices for the first flight, and the merged home table. */
  homeExact?: number;
  homeMerged?: number;
  homeMergedInPool?: number;
  exploreRows?: number;
  exploreDates?: string[];
  searchesLeft?: number;
  /** Median size of the other tables. */
  medianSize?: number;
  /** Site check only: the same home ask by the exact day (±2), for comparison. */
  homeDaySize?: number;
  homeDayInPool?: number;
}

export async function suggestRoutes(q: RouteQuery, stats?: RouteStats): Promise<RouteSuggestion[]> {
  const totalNights = Math.max(q.stops, daysBetween(q.startDate, q.endDate));
  // The days of the flights with nights shared evenly — only to know which
  // months' fare tables are needed (each route shares its own nights below).
  const nights = splitNights(totalNights, q.stops);
  const legDates = [q.startDate];
  for (const n of nights) legDates.push(addDays(legDates[legDates.length - 1], n));
  const datesFor = (ns: number[]) => {
    const out = [q.startDate];
    for (const n of ns) out.push(addDays(out[out.length - 1], n));
    return out;
  };

  // "Several countries": never a city in the traveller's own country, and
  // never two stops in the same country (checked per route below).
  const homeCountry = findCountryByEnglishName(findAirport(q.origin)?.countryEn ?? "")?.code;
  const pool = discoverCandidates().filter(
    (d) =>
      d.code !== q.origin &&
      d.countryCode !== homeCountry &&
      (!q.categories?.length || d.categories.some((c) => q.categories!.includes(c))) &&
      (!q.continents?.length || (d.continent !== undefined && q.continents.includes(d.continent))) &&
      (!q.seasonKinds?.length ||
        (placeForDestination(d.code, d.nameEn, Number(q.startDate.slice(5, 7)))?.seasonKinds ?? []).some((k) => q.seasonKinds!.includes(k)))
  );
  if (pool.length < q.stops) return [];

  // Fares needed: from home in the first flight's month, and from every
  // candidate in the months of the later flights.
  const month = (iso: string) => iso.slice(0, 7);
  // Every month the trip touches (a route's own nights may move a flight
  // into the next month).
  const laterMonths: string[] = [];
  for (let d = addDays(q.startDate, 1); d <= q.endDate; d = addDays(d, 1)) if (!laterMonths.includes(month(d))) laterMonths.push(month(d));
  if (!laterMonths.length) laterMonths.push(month(q.endDate));
  const useDev = process.env.NODE_ENV === "development";
  const load = async (from: string, m: string) => {
    const rows = await cachedJson<OneWayFare[]>(`ow:v1:${from}:${m}:${q.currency.toLowerCase()}`, TABLE_TTL, async () => {
      const fares = await oneWayFaresFrom(from, m, q.currency);
      // An empty table may be a refused call: never remembered.
      return fares.size ? [...fares.entries()].map(([k, f]) => ({ ...f, destination: k })) : null;
    });
    const fares = new Map((rows ?? []).map((f) => [f.destination, f]));
    return fares.size === 0 && useDev ? devFares(from, m, pool.map((c) => c.code)) : fares;
  };

  const table = new Map<string, Map<string, OneWayFare>>();
  const homeKey = `${q.origin}|${month(legDates[0])}`;
  // The first flight: the partner's month table, completed with the exact
  // day's one-way prices for this party (the same source "suggest a
  // destination" uses). Since 30 Oct 2026 the partner's table from home has
  // held only a handful of places (route-probe 3 Nov: Riyadh, January — 4,
  // and 0 by the day), so every ordering failed at flight 1. Same rule as
  // there: the partner's fare stays when it is for that day and no dearer.
  const exploreDebug: { rows?: number; dates?: string[] } = {};
  const [partnerHome, exact] = await Promise.all([
    load(q.origin, month(legDates[0])),
    useDev
      ? Promise.resolve(null)
      : exploreFares({
          origin: q.origin,
          departDate: legDates[0],
          adults: q.adults,
          children: q.children,
          infants: q.infants,
          currency: q.currency.toUpperCase(),
          directOnly: q.directOnly,
        }, stats ? exploreDebug : undefined),
  ]);
  const home = new Map(partnerHome);
  for (const g of exact ?? []) {
    const fare: OneWayFare = {
      destination: g.airport,
      // Google's price covers the whole party; a fare here is per seat.
      price: Math.round(g.price / Math.max(1, q.paying)),
      airline: g.airline || "—",
      airlineCode: "",
      departureAt: legDates[0],
      transfers: g.stops,
    };
    for (const k of [g.airport, CITY_OF_AIRPORT[g.airport]]) {
      if (!k) continue;
      const prev = home.get(k);
      if (!prev || prev.departureAt.slice(0, 10) !== legDates[0] || prev.price > fare.price) home.set(k, { ...fare, destination: k });
    }
  }
  table.set(homeKey, home);

  // Which cities get a table: flown to from home first, in season in the
  // month of the trip next, cheapest next.
  const startMonth = Number(legDates[0].slice(5, 7));
  const seasonal = (c: Candidate) => (placeForDestination(c.code, c.nameEn, startMonth)?.inSeason ? 1 : 0);
  const ranked = [...pool].sort((a, b) => {
    const fa = home.get(a.code)?.price;
    const fb = home.get(b.code)?.price;
    if ((fa !== undefined) !== (fb !== undefined)) return fa !== undefined ? -1 : 1;
    return seasonal(b) - seasonal(a) || (fa ?? 0) - (fb ?? 0);
  });
  const perCity = Math.max(1, laterMonths.length);
  const candidates = ranked.slice(
    0,
    Math.max(q.stops, Math.min(MAX_CITIES[q.stops], Math.floor((MAX_REQUESTS - 1) / perCity)))
  );

  // How big each city is (Agoda's hotels in it) — a city with ten times the
  // hotels gets more of the trip — and a kind the traveller asked for, more.
  const weight = new Map<string, number>();
  await Promise.all(
    candidates.map(async (c) => {
      let hotels = 0;
      try {
        const ids = c.slug ? await agodaIdsOfOurCity(c.slug) : null;
        for (const id of (ids ?? []).slice(0, 3)) hotels += (await agodaCity(id))?.[6] ?? 0;
      } catch {}
      const liked = q.categories?.length && c.categories.some((k) => q.categories!.includes(k)) ? 1.4 : 1;
      weight.set(c.code, Math.log10(hotels + 30) * liked);
    })
  );

  // Each stop's season facts, worked out once rather than once per ordering.
  const places = new Map<string, ReturnType<typeof placeForDestination>>();
  const placeOf = (c: Candidate, date: string) => {
    const key = `${c.code}|${date.slice(5, 7)}`;
    if (!places.has(key)) places.set(key, placeForDestination(c.code, c.nameEn, Number(date.slice(5, 7))));
    return places.get(key);
  };

  const requests: { key: string; from: string; m: string }[] = [];
  for (const c of candidates) for (const m of laterMonths) requests.push({ key: `${c.code}|${m}`, from: c.code, m });
  for (let i = 0; i < requests.length; i += PARALLEL) {
    const batch = requests.slice(i, i + PARALLEL);
    const loaded = await Promise.all(batch.map((r) => load(r.from, r.m)));
    batch.forEach((r, j) => table.set(r.key, loaded[j]));
  }

  if (stats) {
    stats.pool = pool.length;
    stats.candidates = candidates.length;
    stats.tables = table.size;
    stats.emptyTables = [...table.values()].filter((t) => t.size === 0).length;
    stats.homeSize = partnerHome.size;
    // -1: the search was refused or failed (null); rows: before the day filter.
    stats.homeExact = exact === null ? -1 : exact.length;
    stats.exploreRows = exploreDebug.rows;
    stats.exploreDates = exploreDebug.dates;
    stats.searchesLeft = (await searchesLeft()) ?? undefined;
    stats.homeMerged = home.size;
    stats.homeMergedInPool = pool.filter((c) => home.has(c.code)).length;
    stats.homeInPool = pool.filter((c) => home.has(c.code)).length;
    const sizes = [...table.entries()].filter(([k]) => k !== homeKey).map(([, t]) => t.size).sort((a, b) => a - b);
    stats.medianSize = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
    const byDay = await tripFaresFrom(q.origin, q.startDate, undefined, q.currency);
    stats.homeDaySize = byDay.size;
    stats.homeDayInPool = pool.filter((c) => byDay.has(c.code)).length;
  }

  const fare = (from: string, to: string, date: string): OneWayFare | undefined =>
    table.get(`${from}|${month(date)}`)?.get(to);

  const routes: RouteSuggestion[] = [];
  for (const perm of permutations<Candidate>(candidates, q.stops)) {
    if (new Set(perm.map((d) => d.countryCode)).size < perm.length) {
      if (stats) stats.sameCountry = (stats.sameCountry ?? 0) + 1;
      continue;
    }
    // Stops near each other: each hop a short flight (cities with no known
    // place are let through rather than dropped).
    let far = false;
    for (let i = 0; i < perm.length - 1 && !far; i++) {
      const a = perm[i];
      const b = perm[i + 1];
      if (a.lat !== undefined && b.lat !== undefined && km({ lat: a.lat, lng: a.lng! }, { lat: b.lat, lng: b.lng! }) > MAX_HOP_KM) far = true;
    }
    if (far) continue;
    const path = [q.origin, ...perm.map((d) => d.code), q.origin];
    const ns = splitWeighted(totalNights, perm.map((d) => weight.get(d.code) ?? 1));
    const dates = datesFor(ns);
    const legs: RouteLeg[] = [];
    let ok = true;
    for (let i = 0; i < path.length - 1; i++) {
      const f0 = i === 0 ? fare(path[i], path[i + 1], legDates[0]) : fare(path[i], path[i + 1], dates[i]);
      // No fare seen from home at all (Riyadh, Dec 2026: the partner's table
      // from RUH is empty and the day search can fail): the first flight
      // keeps no price rather than killing every route — its button searches
      // it live; the route is ranked by the flights we could price.
      // The same for the flight back home: the tables from the stops hold no
      // Riyadh either.
      const homeBlind = (i === 0 || i === path.length - 2) && home.size === 0;
      const f = f0 ?? (homeBlind ? ({ destination: path[1], price: 0, airline: "", airlineCode: "", departureAt: "", transfers: null } as unknown as OneWayFare) : undefined);
      if (!f || (q.directOnly && f.transfers !== 0 && !(homeBlind && !f0))) {
        if (stats) (stats.failAt ??= Array(path.length - 1).fill(0))[i]++;
        ok = false;
        break;
      }
      legs.push({
        from: path[i],
        to: path[i + 1],
        date: dates[i],
        price: f.price * q.paying,
        pricePerSeat: f.price,
        airline: f.airline,
        transfers: f.transfers,
        approximate: f.departureAt.slice(0, 10) !== dates[i],
        ...(f0 ? {} : { unpriced: true }),
      });
    }
    if (!ok) continue;
    const totalPrice = legs.reduce((s, l) => s + l.price, 0);
    const unpriced = legs.some((l) => l.unpriced);
    const stops: RouteStop[] = perm.map((d, i) => ({
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      emoji: d.emoji,
      nights: ns[i],
      arrive: dates[i],
      place: placeOf(d, dates[i]),
      slug: d.slug,
      continent: d.continent,
      categories: d.categories,
    }));
    routes.push({
      stops,
      legs,
      totalPrice,
      currency: q.currency.toUpperCase(),
      withinBudget: totalPrice <= q.budgetTotal,
      remainingBudget: q.budgetTotal - totalPrice,
      ...(unpriced ? { partlyPriced: true } : {}),
    });
  }

  if (stats) stats.priced = routes.length;
  // One ordering per set of countries — the cheapest — so the list is
  // different trips, not the same trip backwards.
  const bestPerSet = new Map<string, RouteSuggestion>();
  for (const r of routes) {
    const key = r.stops.map((s) => s.code).sort().join("-");
    const prev = bestPerSet.get(key);
    if (!prev || r.totalPrice < prev.totalPrice) bestPerSet.set(key, r);
  }
  const unique = [...bestPerSet.values()];
  const inSeason = (r: RouteSuggestion) => r.stops.filter((s) => s.place?.inSeason).length;
  const within = unique
    .filter((r) => r.withinBudget)
    .sort((a, b) => inSeason(b) - inSeason(a) || a.totalPrice - b.totalPrice);
  // The page filters by season and visa and keeps what is over budget behind
  // a button, so it gets enough of both to do that with.
  const over = unique.filter((r) => !r.withinBudget).sort((a, b) => a.totalPrice - b.totalPrice);
  const shown = [...within.slice(0, 24), ...over.slice(0, 8)];
  if (!q.hotel) return shown.map(strip);

  // Flight + hotel: a live hotel at every stop of the first routes (Agoda,
  // the stars asked, well rated, cheapest), then the routes whose flights AND
  // hotels fit their budgets first.
  const h = q.hotel;
  const priced = shown.slice(0, 16);
  const jobs = priced.flatMap((r) => r.stops.map((st) => ({ r, st })));
  for (let i = 0; i < jobs.length; i += 12) {
    await Promise.all(
      jobs.slice(i, i + 12).map(async ({ st }) => {
        const ids = st.slug ? await agodaIdsOfOurCity(st.slug).catch(() => null) : null;
        const cid = ids?.[0];
        if (!cid) return;
        const rate = await agodaCityPick(
          cid,
          { checkIn: st.arrive, checkOut: addDays(st.arrive, st.nights), adults: Math.max(1, Math.ceil(q.adults / h.rooms)), childrenAges: h.childrenAges, currency: q.currency.toUpperCase() },
          h.minStars
        ).catch(() => null);
        if (!rate) return;
        st.hotel = {
          name: rate.hotelName,
          stars: rate.starRating,
          rating: rate.reviewScore,
          photo: rate.imageURL,
          perNight: Math.round(rate.dailyRate),
          total: Math.round(rate.dailyRate * st.nights * h.rooms),
          landing: rate.landingURL,
        };
      })
    );
  }
  for (const r of priced) {
    if (r.stops.every((st) => st.hotel)) {
      r.hotelTotal = r.stops.reduce((a, st) => a + (st.hotel?.total ?? 0), 0);
      r.hotelsWithinBudget = !(h.budget > 0) || r.hotelTotal <= h.budget;
    }
  }
  const fits = (r: RouteSuggestion) => (r.withinBudget ? 2 : 0) + (r.hotelsWithinBudget ? 1 : 0);
  return [...priced.sort((a, b) => fits(b) - fits(a)), ...shown.slice(16)].map(strip);
}

/** Our working field off the stops before they leave the server. */
function strip(r: RouteSuggestion): RouteSuggestion {
  return {
    ...r,
    stops: r.stops.map((st) => {
      const copy = { ...st };
      delete copy.slug;
      return copy;
    }),
  };
}
