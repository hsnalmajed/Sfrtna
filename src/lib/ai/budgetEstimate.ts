/**
 * «كم أحتاج؟» — the budget advisor for a traveller who does not know their
 * budget yet (owner, 21 Oct 2026: "help him set his budget because he does
 * not know it at all"). Also «رفيق السفر»'s «ميزانية رحلتي» (design §6 row 12).
 *
 * Every part says where its number comes from:
 *   - flights: live, for these dates and this party (Google Travel Explore,
 *     else Google Flights) — the cheapest fare found now; one way and several
 *     cities price each flight on its own;
 *   - hotel: live, the city's list for these nights at the chosen level —
 *     the cheapest well-rated stay and the typical one; a named hotel, its
 *     own price; several cities, a stay in each;
 *   - daily spending (food, local transport, entry tickets) and one-offs:
 *     an estimate the AI reads from published sources (web search, links
 *     shown), never presented as a price — a range, labelled as such.
 * LIVE PRICES ONLY (owner 9 Dec, Q1): a part with no live price now has no
 * number — no fare seen days ago, no stored hotel range, no stored daily
 * costs. The total is a range plus a recommended budget (the high end and a
 * 10 % reserve), which the traveller can then search with.
 */

import { aiJson, aiConfigured, type AiSource } from "@/lib/ai/provider";
import { takeAi } from "@/lib/ai/quota";
import { cachedJson } from "@/lib/edgeCache";
import { findAirport, searchAirports, type Airport } from "@/lib/airports";
import { CITY_OF_AIRPORT } from "@/lib/providers/travelpayouts";
import { exploreFares, googleFlights, hotelPrices, type HotelResult } from "@/lib/providers/serpapi";
import { sdFlights } from "@/lib/providers/scrapingdog";
import { discoverCandidates } from "@/lib/discoverPool";
import type { Continent } from "@/lib/countries";

export type Style = "budget" | "mid" | "luxury";
export const STYLES: Style[] = ["budget", "mid", "luxury"];
const STARS: Record<Style, number> = { budget: 3, mid: 4, luxury: 5 };

export interface EstimateLeg {
  origin: string;
  destination: string;
  date: string;
}

export interface EstimateRequest {
  origin: string;
  destination: string;
  continents: Continent[];
  /** The first flight and the check-out of the last hotel night. */
  from: string;
  to: string;
  adults: number;
  childrenAges: number[];
  infants: number;
  currency: string;
  style: Style;
  directOnly: boolean;
  locale: "ar" | "en";
  /** Return (default), one way (no flight back), or several cities (`legs`). */
  tripRoute?: "roundtrip" | "oneway" | "multicity";
  /** Several cities: every flight, the first from `origin`. */
  legs?: EstimateLeg[];
  /** A named hotel instead of a city's hotels: its own price, and its city's flights. */
  hotel?: { name: string; area: string } | null;
  /** Rooms (default: one for every two adults). */
  rooms?: number;
  /** false: no AI call for daily spending (no consent given). Default true. */
  daily?: boolean;
}

export interface Range {
  low: number;
  high: number;
}

export interface DailyCosts {
  food: Range;
  transport: Range;
  activities: Range;
  /** One-off costs per traveller (eSIM, airport transfer, a city pass…). */
  extras: { label: string; low: number; high: number }[];
  /** What the food range means, e.g. "three meals in mid-range restaurants". */
  basis: string;
  tips: string[];
  sources: AiSource[];
}

export interface BudgetEstimate {
  kind: "estimate";
  /** Several cities: their names joined, the first's code. */
  city: { code: string; nameAr: string; nameEn: string };
  nights: number;
  travellers: number;
  currency: string;
  style: Style;
  /** Always a live price now (`live` kept true for the views that tag it). */
  flight: { price: number; stops: number | null; airline: string; live: boolean } | null;
  hotel: {
    low: number;
    typical: number;
    rooms: number;
    stars: number;
    examples: { name: string; stars: number | null; rating: number | null; total: number }[];
    live: boolean;
    /** The traveller's own hotel, priced by name (low = typical = its price). */
    named?: boolean;
  } | null;
  daily: DailyCosts | null;
  total: Range & { recommended: number };
  /** Parts with no number right now (no live price, AI off or not agreed to). */
  missing: ("flight" | "hotel" | "daily")[];
}

export interface DestinationOption {
  code: string;
  nameAr: string;
  nameEn: string;
  emoji: string;
  price: number;
  stops: number | null;
  /** Always a price found now. */
  live: boolean;
}

export interface EstimateList {
  kind: "list";
  options: DestinationOption[];
  currency: string;
}

const nightsOf = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000));
const sameCity = (a: string, b: string) => a === b || (CITY_OF_AIRPORT[a] ?? a) === (CITY_OF_AIRPORT[b] ?? b);

type Flight = NonNullable<BudgetEstimate["flight"]>;

/** Cheapest live fare from `from` to `dest` on `date` (back on `back`, or one way), for the whole party. */
async function liveFare(r: EstimateRequest, from: string, dest: string, date: string, back: string): Promise<Flight | null> {
  const party = { adults: r.adults, children: r.childrenAges.length, infants: r.infants, currency: r.currency, directOnly: r.directOnly };
  const explore = await exploreFares({ origin: from, departDate: date, ...(back ? { returnDate: back } : {}), ...party });
  const hit = (explore ?? []).filter((f) => sameCity(f.airport, dest)).sort((a, b) => a.price - b.price)[0];
  if (hit) return { price: hit.price, stops: hit.stops, airline: hit.airline, live: true };
  const ask = { origin: from, destination: dest, departDate: date, ...(back ? { returnDate: back } : {}), ...party, locale: r.locale };
  const gf = (await sdFlights(ask)) ?? (await googleFlights({ ...ask, pace: "explore" }));
  const best = (gf?.flights ?? []).slice().sort((a, b) => a.price - b.price)[0];
  return best ? { price: Math.round(best.price), stops: best.stops, airline: best.legs[0]?.airline ?? "", live: true } : null;
}

/** The trip's flights: a return, a one way, or every flight of several cities (all priced, or none). */
async function flightsFor(r: EstimateRequest, dest: string): Promise<Flight | null> {
  if (!r.origin) return null;
  if (r.tripRoute === "multicity") {
    const legs = r.legs ?? [];
    const fares = await Promise.all(legs.map((l) => liveFare(r, l.origin, l.destination, l.date, "")));
    if (!legs.length || fares.some((f) => !f)) return null;
    const priced = fares as Flight[];
    return { price: priced.reduce((s, f) => s + f.price, 0), stops: null, airline: "", live: true };
  }
  return liveFare(r, r.origin, dest, r.from, r.tripRoute === "oneway" ? "" : r.to);
}

/** A room for every two adults unless he said how many; children stay with the adults. */
function roomsOf(r: EstimateRequest) {
  const rooms = Math.max(1, Math.min(r.adults, r.rooms ?? Math.ceil(r.adults / 2)));
  return { rooms, perRoomAdults: Math.ceil(r.adults / rooms), ages: rooms === 1 ? r.childrenAges : [] };
}

type Hotel = NonNullable<BudgetEstimate["hotel"]>;

/** A city's hotels for these nights at the chosen level, live. */
async function hotelsIn(r: EstimateRequest, cityEn: string, checkIn: string, checkOut: string): Promise<Hotel | null> {
  const stars = STARS[r.style];
  const { rooms, perRoomAdults, ages } = roomsOf(r);
  const res = await hotelPrices({ q: `hotels in ${cityEn}`, checkIn, checkOut, adults: perRoomAdults, childrenAges: ages, currency: r.currency, minStars: stars });
  if (!res || res.kind !== "list") return null;
  const nights = nightsOf(checkIn, checkOut);
  // The whole stay; Google gives a total for most, a nightly rate for the rest.
  const stay = (h: HotelResult) => h.total ?? (h.perNight ? h.perNight * nights : 0);
  const priced = (res.hotels as HotelResult[])
    .map((h) => ({ ...h, total: stay(h) }))
    .filter((h) => h.total > 0 && (h.stars == null || h.stars === stars || (stars === 3 && h.stars <= 3)));
  // Well-rated only (Google's guest rating out of 5): what a traveller would book.
  const good = priced.filter((h) => (h.rating ?? 0) >= 4 && (h.reviews ?? 0) >= 50);
  const pool = (good.length >= 3 ? good : priced).slice().sort((a, b) => a.total - b.total);
  if (!pool.length) return null;
  const totals = pool.map((h) => h.total);
  const typical = totals[Math.floor((totals.length - 1) / 2)];
  const examples = pool
    .slice(0, Math.max(3, Math.ceil(pool.length / 2)))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3)
    .map((h) => ({ name: h.name, stars: h.stars, rating: h.rating, total: Math.round(h.total * rooms) }));
  return { low: Math.round(totals[0] * rooms), typical: Math.round(typical * rooms), rooms, stars, examples, live: true };
}

const NAME_NOISE = new Set(["hotel", "hotels", "the", "and", "by", "resort", "suites", "suite", "apartments", "apartment", "inn", "residence", "al", "el"]);
const nameWords = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9؀-ۿ]+/)
    .filter((w) => w.length >= 3 && !NAME_NOISE.has(w));

/**
 * The traveller's own hotel, priced by its name for these nights. Google
 * sometimes answers a name with another hotel (PROJECT_NOTES 3 Dec): a price
 * is taken only when the answer shares a real word of the name.
 */
async function namedHotel(r: EstimateRequest, hotel: { name: string; area: string }): Promise<Hotel | null> {
  const { rooms, perRoomAdults, ages } = roomsOf(r);
  const q = hotel.area ? `${hotel.name}, ${hotel.area}` : hotel.name;
  const res = await hotelPrices({ q, checkIn: r.from, checkOut: r.to, adults: perRoomAdults, childrenAges: ages, currency: r.currency, one: true });
  const want = new Set(nameWords(hotel.name));
  const h = (res?.hotels ?? []).find((x) => nameWords(x.name).some((w) => want.has(w)));
  if (!h) return null;
  const nights = nightsOf(r.from, r.to);
  const each = h.total ?? (h.perNight ? h.perNight * nights : 0);
  if (!(each > 0)) return null;
  const total = Math.round(each * rooms);
  return {
    low: total,
    typical: total,
    rooms,
    stars: h.stars ?? 0,
    examples: [{ name: h.name, stars: h.stars, rating: h.rating, total }],
    live: true,
    named: true,
  };
}

/** The airport for a hotel's area ("Medina, Saudi Arabia" → MED). */
function airportOfArea(area: string): Airport | undefined {
  const parts = area.split(",").map((p) => p.trim()).filter(Boolean);
  for (const p of parts) {
    const hit = searchAirports(p, 1)[0];
    if (hit && hit.iata.length === 3) return findAirport(hit.iata) ?? hit;
  }
  return undefined;
}

const RANGE = {
  type: "object",
  additionalProperties: false,
  required: ["low", "high"],
  properties: { low: { type: "number" }, high: { type: "number" } },
} as const;

const DAILY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["food", "transport", "activities", "extras", "basis", "tips"],
  properties: {
    food: RANGE,
    transport: RANGE,
    activities: RANGE,
    extras: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "low", "high"],
        properties: { label: { type: "string" }, low: { type: "number" }, high: { type: "number" } },
      },
    },
    basis: { type: "string" },
    tips: { type: "array", items: { type: "string" } },
  },
} as const;

/** Per traveller per day, from published sources; cached two weeks per city and level. */
async function dailyCosts(r: EstimateRequest, cityEn: string, countryEn: string): Promise<DailyCosts | null> {
  if (r.daily === false || !aiConfigured()) return null;
  const key = `ai-daily1:${cityEn.toLowerCase()}:${r.style}:${r.currency}:${r.locale}`;
  return cachedJson<DailyCosts>(key, 14 * 86_400, async () => {
    if (!(await takeAi("budget"))) return null;
    const lang = r.locale === "ar" ? "Arabic" : "English";
    const level = { budget: "budget (casual local restaurants, public transport)", mid: "mid-range (good sit-down restaurants, taxis or ride-hailing sometimes)", luxury: "luxury (fine restaurants, private car or taxis)" }[r.style];
    const answer = await aiJson<Omit<DailyCosts, "sources">>({
      system: `You estimate a tourist's daily spending in a city from current published sources, for a Saudi traveller. Search the web (cost-of-living sites, official transport fares, official attraction ticket prices, recent travel guides from 2025–2026). Rules:
- All amounts in ${r.currency}, per traveller (one adult), converted at today's rate.
- food: a day's three meals at the ${level} level (halal-friendly options). transport: a day's local transport at that level (not the airport). activities: an average day's entry tickets / tours at that level.
- low and high give an honest range; high ≥ low; no zeros unless truly free.
- extras: one-off costs per traveller that most visitors pay — airport transfer one way each direction (both together), a tourist SIM/eSIM, a city card or museum pass only if commonly bought. At most 4. Never include flights, hotels or visa fees.
- basis: one short line saying what the food range assumes, in ${lang}.
- tips: up to 5 concrete money-saving tips for this city, in ${lang}, each one sentence (a real pass name, free days, cheaper transport…).
- labels in ${lang}. Never invent: if you cannot find a figure, give the range the sources support.`,
      user: `City: ${cityEn}, ${countryEn}. Level: ${r.style}.`,
      schemaName: "daily_costs",
      schema: DAILY_SCHEMA as unknown as Record<string, unknown>,
      search: { city: cityEn },
      effort: "low",
      timeoutMs: 90_000,
    });
    if ("error" in answer) return null;
    const a = answer.data;
    const fix = (x: Range): Range => {
      const low = Math.max(0, Math.round(x.low));
      return { low, high: Math.max(low, Math.round(x.high)) };
    };
    return {
      food: fix(a.food),
      transport: fix(a.transport),
      activities: fix(a.activities),
      extras: a.extras.slice(0, 4).map((e) => ({ label: e.label.slice(0, 80), ...fix(e) })),
      basis: a.basis.slice(0, 160),
      tips: a.tips.slice(0, 5).map((t) => t.slice(0, 200)),
      sources: answer.sources.slice(0, 8),
    };
  });
}

/** Round up to a tidy number (500 under 20k, 1,000 above). */
function tidy(n: number): number {
  const step = n >= 20_000 ? 1000 : 500;
  return Math.ceil(n / step) * step;
}

/** No destination yet: the cheapest places for these dates, live, to choose one. */
async function cheapestPlaces(r: EstimateRequest): Promise<EstimateList | null> {
  if (!r.origin) return null;
  const fares = await exploreFares({
    origin: r.origin,
    departDate: r.from,
    ...(r.tripRoute === "oneway" ? {} : { returnDate: r.to }),
    adults: r.adults,
    children: r.childrenAges.length,
    infants: r.infants,
    currency: r.currency,
    directOnly: r.directOnly,
  });
  if (!fares) return null;
  const best = new Map<string, DestinationOption>();
  for (const c of discoverCandidates()) {
    if (r.continents.length && (!c.continent || !r.continents.includes(c.continent))) continue;
    const f = fares.filter((x) => sameCity(x.airport, c.code)).sort((a, b) => a.price - b.price)[0];
    if (!f) continue;
    const prev = best.get(c.code);
    if (!prev || f.price < prev.price) best.set(c.code, { code: c.code, nameAr: c.nameAr, nameEn: c.nameEn, emoji: c.emoji, price: f.price, stops: f.stops, live: true });
  }
  return { kind: "list", options: [...best.values()].sort((a, b) => a.price - b.price).slice(0, 18), currency: r.currency };
}

interface Stay {
  ap: Airport;
  checkIn: string;
  checkOut: string;
}

/** Several cities: a stay in each city a flight lands in, until the next flight (the last until `to`); home is no stay. */
function staysOf(r: EstimateRequest): Stay[] {
  const legs = r.legs ?? [];
  const out: Stay[] = [];
  legs.forEach((l, i) => {
    if (r.origin && sameCity(l.destination, r.origin)) return;
    const checkOut = legs[i + 1]?.date ?? r.to;
    const ap = findAirport(l.destination);
    if (ap && checkOut > l.date) out.push({ ap, checkIn: l.date, checkOut });
  });
  return out;
}

/** Several cities' daily spending as one per-day figure: each city weighted by its nights; their one-offs and sources together. */
function mergeDaily(parts: { d: DailyCosts; nights: number; city: string }[]): DailyCosts | null {
  if (!parts.length) return null;
  const n = parts.reduce((s, p) => s + p.nights, 0);
  const avg = (k: "food" | "transport" | "activities"): Range => ({
    low: Math.round(parts.reduce((s, p) => s + p.d[k].low * p.nights, 0) / n),
    high: Math.round(parts.reduce((s, p) => s + p.d[k].high * p.nights, 0) / n),
  });
  const seen = new Set<string>();
  return {
    food: avg("food"),
    transport: avg("transport"),
    activities: avg("activities"),
    extras: parts.flatMap((p) => p.d.extras.map((e) => ({ ...e, label: `${e.label} (${p.city})` }))).slice(0, 8),
    basis: parts[0].d.basis,
    // Tips are written for one city: shown only when the trip has one.
    tips: parts.length === 1 ? parts[0].d.tips : [],
    sources: parts.flatMap((p) => p.d.sources).filter((s) => !seen.has(s.url) && seen.add(s.url)).slice(0, 8),
  };
}

function assemble(
  r: EstimateRequest,
  city: BudgetEstimate["city"],
  nights: number,
  flight: Flight | null,
  hotel: Hotel | null,
  daily: DailyCosts | null,
): BudgetEstimate {
  const travellers = r.adults + r.childrenAges.length;
  const perDay = (k: "low" | "high") => (daily ? daily.food[k] + daily.transport[k] + daily.activities[k] : 0);
  const extras = (k: "low" | "high") => (daily ? daily.extras.reduce((s, e) => s + e[k], 0) : 0);
  const low = (flight?.price ?? 0) + (hotel?.low ?? 0) + (perDay("low") * nights + extras("low")) * travellers;
  const high = (flight?.price ?? 0) + (hotel?.typical ?? 0) + (perDay("high") * nights + extras("high")) * travellers;
  const missing: BudgetEstimate["missing"] = [];
  if (!flight && r.origin) missing.push("flight");
  if (!hotel) missing.push("hotel");
  if (!daily) missing.push("daily");
  return {
    kind: "estimate",
    city,
    nights,
    travellers,
    currency: r.currency,
    style: r.style,
    flight,
    hotel,
    daily,
    total: { low: Math.round(low), high: Math.round(high), recommended: tidy(high * 1.1) },
    missing,
  };
}

export async function estimateBudget(r: EstimateRequest): Promise<BudgetEstimate | EstimateList | null> {
  // Several cities: each flight, a stay in each city, each city's daily spending.
  if (r.tripRoute === "multicity") {
    const stays = staysOf(r);
    const [flight, hotels, dailies] = await Promise.all([
      flightsFor(r, ""),
      Promise.all(stays.map((s) => hotelsIn(r, s.ap.cityEn, s.checkIn, s.checkOut))),
      Promise.all(stays.map((s) => dailyCosts(r, s.ap.cityEn, s.ap.countryEn))),
    ]);
    const nights = stays.reduce((n, s) => n + nightsOf(s.checkIn, s.checkOut), 0);
    const priced = hotels.every(Boolean) && stays.length > 0 ? (hotels as Hotel[]) : null;
    const hotel: Hotel | null = priced
      ? {
          low: priced.reduce((s, h) => s + h.low, 0),
          typical: priced.reduce((s, h) => s + h.typical, 0),
          rooms: priced[0].rooms,
          stars: priced[0].stars,
          examples: [],
          live: true,
        }
      : null;
    const daily = dailies.every(Boolean) && stays.length
      ? mergeDaily(stays.map((s, i) => ({ d: dailies[i] as DailyCosts, nights: nightsOf(s.checkIn, s.checkOut), city: r.locale === "ar" ? s.ap.cityAr : s.ap.cityEn })))
      : null;
    const names = (k: "cityAr" | "cityEn") => [...new Set(stays.map((s) => s.ap[k]))].join(k === "cityAr" ? "، " : ", ");
    const first = stays[0]?.ap ?? findAirport(r.legs?.[0]?.destination ?? "");
    if (!first) return null;
    return assemble(r, { code: first.iata, nameAr: names("cityAr") || first.cityAr, nameEn: names("cityEn") || first.cityEn }, Math.max(1, nights), flight, hotel, daily);
  }

  // A named hotel: its own price, its city's flights and daily spending.
  if (r.hotel) {
    const ap = airportOfArea(r.hotel.area);
    const [flight, hotel, daily] = await Promise.all([
      ap ? flightsFor(r, ap.iata) : Promise.resolve(null),
      namedHotel(r, r.hotel),
      ap ? dailyCosts(r, ap.cityEn, ap.countryEn) : Promise.resolve(null),
    ]);
    const city = ap ? { code: ap.iata, nameAr: ap.cityAr, nameEn: ap.cityEn } : { code: "", nameAr: r.hotel.area, nameEn: r.hotel.area };
    return assemble(r, city, nightsOf(r.from, r.to), flight, hotel, daily);
  }

  if (!r.destination) return cheapestPlaces(r);

  const ap = findAirport(r.destination);
  if (!ap) return null;
  const [flight, hotel, daily] = await Promise.all([flightsFor(r, r.destination), hotelsIn(r, ap.cityEn, r.from, r.to), dailyCosts(r, ap.cityEn, ap.countryEn)]);
  return assemble(r, { code: r.destination, nameAr: ap.cityAr, nameEn: ap.cityEn }, nightsOf(r.from, r.to), flight, hotel, daily);
}
