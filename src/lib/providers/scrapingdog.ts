import { headers } from "next/headers";
import { cachedJson } from "@/lib/edgeCache";
import { countUse } from "@/lib/usage";
import { mergeFlights } from "@/lib/flightMerge";
import { sellerAllowed } from "@/lib/sellerList";
import type { FallbackFlight, FallbackFlights } from "@/lib/providers/serpapi";

/**
 * Live flight prices from Google Flights through Scrapingdog (owner rule,
 * 24 Nov 2026: "show flights from ANY source, but nothing without its live
 * price"). Same data as our SerpApi fallback — it covers Riyadh and the
 * Saudi airlines that the flight partner does not show — paid per request
 * instead of SerpApi's free 250 a month for the whole site.
 *
 * Read from Scrapingdog's own docs on 25 Nov 2026
 * (scrapingdog.com/documentation/google-flights-api):
 *  - GET https://api.scrapingdog.com/google_flights, 5 credits a request;
 *  - api_key (Cloudflare secret SCRAPINGDOG_KEY, never in code),
 *    departure_id, arrival_id, outbound_date, return_date, type (1 round,
 *    2 one way), adults, children, infants_on_lap, currency, country,
 *    language, stops (1 = non-stop);
 *  - answer: best_flights[] (and other_flights[] when given) with
 *    flights[] segments, layovers[], total_duration, price.
 *
 * Inactive until the secret exists. Answers are cached 20 minutes (as the
 * SerpApi source) and our own site checks never spend.
 */

const BASE = "https://api.scrapingdog.com/google_flights";

function key(): string {
  return process.env.SCRAPINGDOG_KEY || "";
}

export function sdConfigured(): boolean {
  return Boolean(key());
}

async function isOwnCheck(): Promise<boolean> {
  const token = process.env.SMOKE_TOKEN;
  if (!token) return false;
  try {
    const h = await headers();
    return h.get("x-sfrtna-smoke") === token && h.get("x-sfrtna-spend") !== "1";
  } catch {
    return false;
  }
}

/** The last refusal, for the site check only (never shown to visitors). */
let lastError = "";
/** Index (in sdFlights' list) of the market/language form that answered last. */
let workingForm = -1;
let lastForm = "";
export function sdLastError(): string {
  return [lastForm && `ok=${lastForm}`, lastError].filter(Boolean).join(" ");
}

const https = (u?: string) => (u && u.startsWith("https://") ? u : "");

interface Segment {
  departure_airport?: { id?: string; time?: string };
  arrival_airport?: { id?: string; time?: string };
  duration?: number;
  airline?: string;
  airline_logo?: string;
  flight_number?: string;
}
interface Option {
  flights?: Segment[];
  layovers?: { id?: string; duration?: number }[];
  total_duration?: number;
  price?: number | string;
}

/** Google Flights opened on the same route, dates and currency. */
export function googleFlightsUrl(q: { origin: string; destination: string; departDate: string; returnDate?: string; currency: string; locale: "ar" | "en" }): string {
  const text = `Flights from ${q.origin} to ${q.destination} on ${q.departDate}${q.returnDate ? ` through ${q.returnDate}` : " one way"}`;
  const u = new URL("https://www.google.com/travel/flights");
  u.searchParams.set("q", text);
  u.searchParams.set("curr", q.currency);
  u.searchParams.set("hl", q.locale);
  u.searchParams.set("gl", "sa");
  return u.toString();
}

type Cabin4 = "economy" | "comfort" | "business" | "first";
/** Google Flights' travel_class: 1 economy, 2 premium economy, 3 business, 4 first. */
const GOOGLE_CLASS: Record<Cabin4, string> = { economy: "1", comfort: "2", business: "3", first: "4" };
/** Skyscanner's cabinclass. */
const SKY_CLASS: Record<Cabin4, string> = { economy: "economy", comfort: "premiumeconomy", business: "business", first: "first" };

export async function sdFlights(q: {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  adults: number;
  children: number;
  infants: number;
  currency: string;
  locale: "ar" | "en";
  directOnly: boolean;
  cabin?: Cabin4;
}): Promise<FallbackFlights | null> {
  if (!key()) return null;
  const round = Boolean(q.returnDate);
  const cacheKey = `sd-flights1:${q.origin}:${q.destination}:${q.departDate}:${q.returnDate || "-"}:${q.adults}:${q.children}:${q.infants}:${q.currency}:${q.locale}:${q.directOnly ? 1 : 0}${q.cabin && q.cabin !== "economy" ? `:${q.cabin}` : ""}`;
  return cachedJson<FallbackFlights>(cacheKey, 20 * 60, async () => {
    // Our own checks read the cache only.
    if (await isOwnCheck()) return null;
    const base: Record<string, string> = {
      api_key: key(),
      departure_id: q.origin,
      arrival_id: q.destination,
      outbound_date: q.departDate,
      type: round ? "1" : "2",
      adults: String(q.adults),
      currency: q.currency,
    };
    if (round) base.return_date = q.returnDate as string;
    if (q.children) base.children = String(q.children);
    if (q.infants) base.infants_on_lap = String(q.infants);
    if (q.directOnly) base.stops = "1";
    if (q.cabin && q.cabin !== "economy") base.travel_class = GOOGLE_CLASS[q.cabin];
    // The docs list market/language examples only (us/uk/fr, en/es/fr/de):
    // the Saudi market in Arabic is asked first, then plainer forms. The one
    // that answered is kept for the next searches (and shown to the check).
    const forms = [
      { country: "sa", language: q.locale },
      { country: "sa", language: "en" },
      { country: "us", language: "en" },
    ];
    const order = workingForm >= 0 ? [forms[workingForm], ...forms.filter((_, i) => i !== workingForm)] : forms;
    let body: Record<string, unknown> | null = null;
    const errors: string[] = [];
    for (const form of order) {
      const url = new URL(BASE);
      for (const [k, v] of Object.entries({ ...base, ...form })) url.searchParams.set(k, v);
      try {
        const res = await fetch(url.toString(), { signal: AbortSignal.timeout(18000) });
        countUse("scrapingdog");
        if (!res.ok) {
          // The reason, for the site check (never the key: it is not echoed).
          const why = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120);
          errors.push(`${form.country}/${form.language}: http ${res.status} ${why}`);
          continue;
        }
        const b = (await res.json()) as Record<string, unknown>;
        if (b.error) {
          errors.push(`${form.country}/${form.language}: ${String(b.error).slice(0, 120)}`);
          continue;
        }
        body = b;
        workingForm = forms.indexOf(form);
        lastForm = `${form.country}/${form.language}`;
        break;
      } catch (e) {
        errors.push(`${form.country}/${form.language}: ${e instanceof Error ? e.message : "fetch failed"}`);
        // Too slow: another form of the same question would be as slow, and
        // the traveller is waiting (3 Dec: the fallback hung for minutes).
        if (e instanceof Error && e.name === "TimeoutError") break;
      }
    }
    lastError = errors.join(" | ").slice(0, 400);
    if (!body) return null;
    // More priced flights (audit 5 Dec 2026, G2): Google's default «top
    // flights» answer held 9 itineraries where Google Flights itself listed
    // ~84 (RUH→IST 17–24 Dec). The same search sorted by price (sort_by=2,
    // Scrapingdog docs read 5 Dec) is asked too and merged, each itinerary
    // once at its lowest live price. 5 more credits a search, so OFF until
    // the Runtime var SD_PRICE_SORT=on (measure the gain with the source
    // check first).
    let byPrice: Record<string, unknown> | null = null;
    if (process.env.SD_PRICE_SORT === "on" && lastForm) {
      try {
        const [country, language] = lastForm.split("/");
        const url = new URL(BASE);
        for (const [k, v] of Object.entries({ ...base, country, language, sort_by: "2" })) url.searchParams.set(k, v);
        const res = await fetch(url.toString(), { signal: AbortSignal.timeout(15000) });
        countUse("scrapingdog");
        const b = res.ok ? ((await res.json()) as Record<string, unknown>) : null;
        if (b && !b.error) byPrice = b;
      } catch {
        // The first answer stands alone.
      }
    }
    const flights = mergeFlights(toFlights(body), byPrice ? toFlights(byPrice) : []);
    if (flights.length === 0) return null;
    return { flights, url: googleFlightsUrl(q), roundTrip: round, currency: q.currency };
  });
}

/** Google Flights' answer (best_flights + other_flights) as our flights. */
function toFlights(body: Record<string, unknown>): FallbackFlight[] {
    const best = (body.best_flights as Option[] | undefined) ?? [];
    const other = (body.other_flights as Option[] | undefined) ?? [];
    // Times come unpadded ("2026-12-17 2:55", "… 16" for 16:00): pad them.
    const time = (s?: string) => {
      const m = /^\d{4}-\d{2}-\d{2}[ T](\d{1,2})(?::(\d{1,2}))?/.exec(s ?? "");
      return m ? `${m[1].padStart(2, "0")}:${(m[2] ?? "0").padStart(2, "0")}` : "";
    };
    return [...best.map((o) => [o, true] as const), ...other.map((o) => [o, false] as const)]
      .map(([o, isBest]) => [o, Number(o.price), isBest] as const)
      .filter(([o, price]) => Number.isFinite(price) && price > 0 && (o.flights?.length ?? 0) > 0)
      .map(([o, price, isBest]) => ({
        price,
        minutes: o.total_duration ?? 0,
        stops: (o.flights?.length ?? 1) - 1,
        layovers: (o.layovers ?? []).map((l) => ({ code: l.id ?? "", minutes: l.duration ?? 0 })),
        legs: (o.flights ?? []).map((s) => ({
          depDate: (s.departure_airport?.time ?? "").slice(0, 10),
          arrDate: (s.arrival_airport?.time ?? "").slice(0, 10),
          depTime: time(s.departure_airport?.time),
          depCode: s.departure_airport?.id ?? "",
          arrTime: time(s.arrival_airport?.time),
          arrCode: s.arrival_airport?.id ?? "",
          minutes: s.duration ?? 0,
          airline: s.airline ?? "",
          logo: https(s.airline_logo),
          flightNumber: s.flight_number ?? "",
        })),
        best: isBest,
      }));
}

/**
 * One-off probe of Scrapingdog's Skyscanner search (25 Nov 2026), for our
 * own source check only — never called for visitors. Its docs are not
 * public; the dashboard shows GET /skyscanner/search with froms, to, date1,
 * date2 (empty = one way), adults, children, child_ages, cabinclass,
 * region, currency. The date format is not shown, so the probe tries the
 * likely ones and returns a short outline of the first answer.
 */
export async function sdSkyscannerProbe(q: {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  adults: number;
  children: number;
  currency: string;
}): Promise<{ form: string; status: number; keys: string[]; outline: string; errors: string[] }> {
  const errors: string[] = [];
  const iso = (d: string) => d;
  const us = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
  const yy = (d: string) => `${d.slice(2, 4)}${d.slice(5, 7)}${d.slice(8, 10)}`;
  for (const [name, f] of [["iso", iso], ["us", us], ["yymmdd", yy]] as const) {
    const url = new URL("https://api.scrapingdog.com/skyscanner/search");
    const p: Record<string, string> = {
      api_key: key(),
      froms: q.origin,
      to: q.destination,
      date1: f(q.departDate),
      adults: String(q.adults),
      children: String(q.children),
      cabinclass: "economy",
      region: "SA",
      currency: q.currency,
    };
    if (q.returnDate) p.date2 = f(q.returnDate);
    if (q.children) p.child_ages = Array(q.children).fill("8").join(",");
    for (const [k, v] of Object.entries(p)) url.searchParams.set(k, v);
    try {
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(18000) });
      countUse("scrapingdog");
      const text = await res.text();
      if (!res.ok) {
        errors.push(`${name}: http ${res.status} ${text.replace(/\s+/g, " ").slice(0, 150)}`);
        continue;
      }
      let keys: string[] = [];
      try {
        const j = JSON.parse(text) as unknown;
        keys = Array.isArray(j) ? [`array(${j.length})`] : Object.keys(j as object).map((k) => {
          const v = (j as Record<string, unknown>)[k];
          return Array.isArray(v) ? `${k}[${v.length}]` : k;
        });
      } catch {
        keys = ["not json"];
      }
      // Outline: itineraries, cheapest, stops, airlines and every seller
      // (name, airline or agency, how many itineraries, its lowest price).
      let outline = "";
      try {
        const j = JSON.parse(text) as {
          search_information?: Record<string, unknown>;
          search_metadata?: Record<string, unknown>;
          itineraries?: { price?: number; legs?: { stops?: number; flights?: { airline?: string }[] }[]; booking_options?: { book_with?: string; is_airline?: boolean; price?: number }[] }[];
        };
        const its = j.itineraries ?? [];
        const sellers = new Map<string, { n: number; min: number; airline: boolean }>();
        const airlines = new Set<string>();
        let direct = 0;
        for (const it of its) {
          if ((it.legs ?? []).every((l) => (l.stops ?? 0) === 0)) direct++;
          for (const l of it.legs ?? []) for (const f of l.flights ?? []) if (f.airline) airlines.add(f.airline);
          for (const b of it.booking_options ?? []) {
            const k = b.book_with ?? "?";
            const cur = sellers.get(k) ?? { n: 0, min: Infinity, airline: Boolean(b.is_airline) };
            cur.n++;
            if (typeof b.price === "number") cur.min = Math.min(cur.min, b.price);
            sellers.set(k, cur);
          }
        }
        const prices = its.map((i) => i.price ?? Infinity).sort((a, b) => a - b);
        outline =
          `complete=${String(j.search_metadata?.results_complete)} quotes=${JSON.stringify(j.search_information?.quote_requests ?? {})} ` +
          `itineraries=${its.length} direct=${direct} cheapest=${prices[0]} 5th=${prices[4]} 10th=${prices[9]} ` +
          `airlines(${airlines.size})=${[...airlines].join(", ")} || sellers(${sellers.size})=` +
          [...sellers.entries()].sort((a, b) => a[1].min - b[1].min).map(([k, v]) => `${k}${v.airline ? "(airline)" : ""} x${v.n} min ${Math.round(v.min)}`).join("; ");
        // One itinerary in full (2 Dec: to build the live list from it), and the metadata.
        outline +=
          ` || META ${JSON.stringify({ m: j.search_metadata, i: j.search_information }).replaceAll(key(), "***").slice(0, 800)}` +
          ` || SAMPLE ${JSON.stringify(its[0]).replaceAll(key(), "***").slice(0, 3500)}`;
      } catch {
        outline = text.replace(/\s+/g, " ").replaceAll(key(), "***").slice(0, 1500);
      }
      return { form: name, status: res.status, keys, outline, errors };
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : "fetch failed"}`);
    }
  }
  return { form: "none", status: 0, keys: [], outline: "", errors };
}

/* ── Skyscanner through Scrapingdog: every seller of every itinerary ──────
 * Owner 2 Dec 2026: «the iPhone visitor who refuses tracking must see all the
 * prices, like the one who allows» — and every company, commission or not.
 * Probe (DMM→JED 10–12 Dec, 2ad+1ch): 1,164 itineraries, 17 sellers, cheapest
 * 1,781 SAR (Google Flights: 2,214). `price` = the whole party (1 adult:
 * 580; 2ad+1ch: 1,781). The first answer can be partial (agencies still
 * quoting: results_complete false, quote_requests.pending > 0), so it is
 * asked once more after a few seconds. A daily cap (Runtime var
 * SKYSCANNER_DAILY, calls a day, default 28) keeps the prepaid credit from
 * running out early; past it, Google Flights answers.
 */
interface SkyPlace {
  id?: string;
  date?: string;
  time?: string;
}
interface SkyFlight {
  departure_airport?: SkyPlace;
  arrival_airport?: SkyPlace;
  duration?: number;
  airline?: string;
  airline_logo?: string;
  airline_code?: string;
  flight_number?: string;
}
interface SkyLeg {
  departure_airport?: SkyPlace;
  arrival_airport?: SkyPlace;
  total_duration?: number;
  stops?: number;
  flights?: SkyFlight[];
}
interface SkyOption {
  book_with?: string;
  is_airline?: boolean;
  price?: number;
  tracking_link?: string;
}
interface SkyItinerary {
  price?: number;
  legs?: SkyLeg[];
  booking_options?: SkyOption[];
}
interface SkyAnswer {
  search_metadata?: { results_complete?: boolean };
  search_information?: { quote_requests?: { pending?: number } };
  itineraries?: SkyItinerary[];
}

const minutesAt = (p?: SkyPlace) => {
  const ms = Date.parse(`${p?.date ?? ""}T${p?.time ?? ""}:00Z`);
  return Number.isFinite(ms) ? ms / 60_000 : NaN;
};

/** The airlines' own Arabic names (Skyscanner answers in English), by IATA code. */
const AIRLINE_AR: Record<string, string> = {
  SV: "السعودية",
  XY: "طيران ناس",
  F3: "طيران أديل",
  G9: "العربية للطيران",
  "3L": "العربية للطيران أبوظبي",
  EK: "طيران الإمارات",
  FZ: "فلاي دبي",
  EY: "الاتحاد للطيران",
  QR: "الخطوط الجوية القطرية",
  GF: "طيران الخليج",
  WY: "الطيران العماني",
  KU: "الخطوط الجوية الكويتية",
  J9: "طيران الجزيرة",
  MS: "مصر للطيران",
  RJ: "الملكية الأردنية",
  ME: "طيران الشرق الأوسط",
  TK: "الخطوط الجوية التركية",
};

function skyWay(leg: SkyLeg, ar = false): { minutes: number; stops: number; layovers: { code: string; minutes: number }[]; legs: FallbackFlight["legs"] } {
  const fl = leg.flights ?? [];
  const legs = fl.map((f) => ({
    depDate: f.departure_airport?.date ?? "",
    arrDate: f.arrival_airport?.date ?? "",
    depTime: f.departure_airport?.time ?? "",
    depCode: f.departure_airport?.id ?? "",
    arrTime: f.arrival_airport?.time ?? "",
    arrCode: f.arrival_airport?.id ?? "",
    minutes: f.duration ?? 0,
    airline: (ar && f.airline_code && AIRLINE_AR[f.airline_code]) || f.airline || "",
    logo: https(f.airline_logo),
    flightNumber: f.flight_number ?? "",
  }));
  const layovers = fl.slice(0, -1).map((f, i) => {
    const wait = minutesAt(fl[i + 1].departure_airport) - minutesAt(f.arrival_airport);
    return { code: f.arrival_airport?.id ?? "", minutes: Number.isFinite(wait) && wait > 0 ? Math.round(wait) : 0 };
  });
  return { minutes: leg.total_duration ?? legs.reduce((n, l) => n + l.minutes, 0), stops: leg.stops ?? layovers.length, layovers, legs };
}

/**
 * Merge (owner 2 Dec, plan step 1): a visitor who ALLOWS tracking already has
 * the partner's list; Skyscanner only adds the sellers and flights it lacks.
 * Those calls have their own smaller cap inside the daily one (Runtime var
 * SKYSCANNER_MERGE_DAILY, default 10), so the visitors with no other source
 * (iPhone, tracking refused) always keep the rest of the day's calls.
 */
/** Why the last Skyscanner ask gave nothing (own site check only). */
let skyWhy = "";
export function skyLastWhy(): string {
  return skyWhy;
}

async function skyBudgetLeft(merge = false): Promise<boolean> {
  const cap = Number(process.env.SKYSCANNER_DAILY || 28);
  if (!(cap > 0)) return false;
  const mergeCap = Number(process.env.SKYSCANNER_MERGE_DAILY || 10);
  if (merge && !(mergeCap > 0)) return false;
  try {
    const { accounts } = await import("@/lib/accounts");
    const store = await accounts();
    if (!store) return true;
    const day = new Date().toISOString().slice(0, 10);
    const next = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const rows = await store.statsRange(day, next);
    const used = rows.find((r) => r.kind === "ext" && r.key === "skyscanner")?.n ?? 0;
    const merged = rows.find((r) => r.kind === "ext" && r.key === "skyscanner-merge")?.n ?? 0;
    return used < cap && (!merge || merged < mergeCap);
  } catch {
    return true;
  }
}

/** Which sellers the visitors' searches show, for the partner study (owner 2 Dec). */
function logSellers(names: string[]): void {
  const job = (async () => {
    const { accounts } = await import("@/lib/accounts");
    const store = await accounts();
    if (store && names.length) await store.statsAdd(names.map((n) => ["seller", n.slice(0, 60)] as [string, string]));
  })().catch(() => undefined);
  void import("@opennextjs/cloudflare")
    .then(({ getCloudflareContext }) => getCloudflareContext().ctx.waitUntil(job))
    .catch(() => undefined);
}

export async function skyFlights(q: {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  adults: number;
  children: number;
  childrenAges?: number[];
  infants: number;
  currency: string;
  locale: string;
  directOnly?: boolean;
  cabin?: Cabin4;
}, merge = false): Promise<FallbackFlights | null> {
  if (!key()) return null;
  const round = Boolean(q.returnDate);
  // Scrapingdog takes child ages 2–17 only (400 otherwise, seen 2 Dec). A
  // baby under 2 cannot be priced there, so such a trip is left to the other
  // sources rather than shown at a wrong price.
  const given = (q.childrenAges ?? []).slice(0, q.children);
  if (q.infants > 0 || given.some((x) => x < 2)) return null;
  const ages = [...given, ...Array(Math.max(0, q.children - given.length)).fill(8)];
  const cacheKey = `sky-flights2:${q.locale}:${q.origin}:${q.destination}:${q.departDate}:${q.returnDate || "-"}:${q.adults}:${ages.join(".")}:${q.currency}:${q.directOnly ? 1 : 0}${q.cabin && q.cabin !== "economy" ? `:${q.cabin}` : ""}`;
  return cachedJson<FallbackFlights>(cacheKey, 20 * 60, async () => {
    if (await isOwnCheck()) return null;
    if (!(await skyBudgetLeft(merge))) {
      skyWhy = merge ? "cap (merge or daily)" : "cap (daily)";
      return null;
    }
    skyWhy = "";
    const url = new URL("https://api.scrapingdog.com/skyscanner/search");
    const p: Record<string, string> = {
      api_key: key(),
      froms: q.origin,
      to: q.destination,
      date1: q.departDate,
      adults: String(q.adults),
      children: String(ages.length),
      cabinclass: SKY_CLASS[q.cabin ?? "economy"],
      region: "SA",
      currency: q.currency,
    };
    if (round) p.date2 = q.returnDate as string;
    if (ages.length) p.child_ages = ages.join(",");
    for (const [k, v] of Object.entries(p)) url.searchParams.set(k, v);
    const ask = async (): Promise<SkyAnswer | null> => {
      try {
        const res = await fetch(url.toString(), { signal: AbortSignal.timeout(18000) });
        countUse("scrapingdog");
        countUse("skyscanner");
        if (merge) countUse("skyscanner-merge");
        if (!res.ok) {
          const why = (await res.text().catch(() => "")).replace(/api_key=[^&\s"]+/g, "api_key=…").slice(0, 160);
          lastError = skyWhy = `sky: http ${res.status} ${why}`;
          return null;
        }
        return (await res.json()) as SkyAnswer;
      } catch (e) {
        lastError = skyWhy = `sky: ${e instanceof Error ? e.message : "fetch failed"}`;
        return null;
      }
    };
    // Scrapingdog sometimes answers 400 «Something went wrong» and then
    // succeeds on the same search (seen 2 Dec): one more try after a pause.
    let a = await ask();
    if (!a) {
      await new Promise((r) => setTimeout(r, 2500));
      a = await ask();
    }
    if (a && a.search_metadata?.results_complete === false && (a.search_information?.quote_requests?.pending ?? 0) > 0) {
      await new Promise((r) => setTimeout(r, 4000));
      const again = await ask();
      if (again && (again.itineraries?.length ?? 0) >= (a.itineraries?.length ?? 0)) a = again;
    }
    const its = (a?.itineraries ?? []).filter((it) => typeof it.price === "number" && (it.legs?.length ?? 0) >= (round ? 2 : 1));
    if (its.length === 0) {
      skyWhy ||= `sky: 0 itineraries (complete=${a?.search_metadata?.results_complete ?? "-"})`;
      return null;
    }
    const mapped = its.flatMap((it): FallbackFlight[] => {
      const ar = q.locale !== "en";
      const out = skyWay(it.legs![0], ar);
      const back = round && it.legs![1] ? skyWay(it.legs![1], ar) : undefined;
      const byName = new Map<string, NonNullable<FallbackFlight["sellers"]>[number]>();
      for (const b of it.booking_options ?? []) {
        if (!b.book_with || typeof b.price !== "number" || !https(b.tracking_link) || !sellerAllowed(b.book_with)) continue;
        const had = byName.get(b.book_with);
        if (!had || b.price < had.price) byName.set(b.book_with, { name: b.book_with, price: b.price, href: b.tracking_link!, airline: Boolean(b.is_airline) });
      }
      const sellers = [...byName.values()].sort((x, y) => x.price - y.price).slice(0, 30);
      // Sold only by sellers the owner refused: not a flight we can offer.
      if (sellers.length === 0 && (it.booking_options ?? []).length > 0) return [];
      return [{
        price: sellers[0]?.price ?? (it.price as number),
        minutes: out.minutes,
        stops: out.stops,
        layovers: out.layovers,
        legs: out.legs,
        best: false,
        back,
        sellers,
      }];
    });
    const pool = q.directOnly ? mapped.filter((f) => f.stops === 0 && (f.back?.stops ?? 0) === 0) : mapped;
    // The list a person reads: the cheapest 120 and the quickest 20.
    const byPrice = [...pool].sort((x, y) => x.price - y.price);
    const byTime = [...pool].sort((x, y) => x.minutes + (x.back?.minutes ?? 0) - (y.minutes + (y.back?.minutes ?? 0)));
    const flights = [...new Set([...byPrice.slice(0, 120), ...byTime.slice(0, 20)])];
    if (flights.length === 0) return null;
    // «Best»: among the 15 cheapest, the quickest few.
    for (const f of [...byPrice.slice(0, 15)].sort((x, y) => x.minutes - y.minutes).slice(0, 3)) f.best = true;
    logSellers([...new Set(flights.flatMap((f) => (f.sellers ?? []).map((s) => s.name)))]);
    return { flights, url: googleFlightsUrl({ ...q, locale: q.locale === "en" ? "en" : "ar" }), roundTrip: false, currency: q.currency };
  });
}
