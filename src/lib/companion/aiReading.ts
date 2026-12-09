/**
 * «رفيق السفر» — a typed request the device could not read, read by the AI
 * (design §7.4, phase 4). The AI only turns the words into a service and
 * that service's answers: never a price, an availability, a visa status or a
 * fact. Both halves here are pure:
 *  - `cleanAiAnswer` (server): keeps only values inside our own lists and
 *    bounds (our airports, our countries, future dates, sane party sizes).
 *  - `fromAiReading` (page): names → our cities through the lexicon, and every
 *    answer through `answer()`, whose `checkAnswer()` refuses what a search
 *    would refuse — that question is then simply asked.
 */

import { INTENTS, answer, startState } from "./scenarios.ts";
import type { TripPlaces } from "./followups.ts";
import { plain, type Lexicon, type Reading } from "./understand.ts";
import type { CityRefAnswer, CompanionState, Intent, PlaceAnswer, SlotId, SlotValues } from "./types.ts";

/** What the AI answers (strict schema below). */
export interface AiRaw {
  intent: string;
  not_travel: boolean;
  origin_city: string | null;
  destination_city: string | null;
  destination_country: string | null;
  depart_date: string | null;
  return_date: string | null;
  adults: number | null;
  children_ages: number[];
  amount: number | null;
  currency: string | null;
  currency_to: string | null;
  month: number | null;
}

/** The AI's answer after the server's checks: only values we can stand behind. */
export interface AiReading {
  intent: Intent | null;
  notTravel: boolean;
  /** IATA codes found in our airport list. */
  origin: string | null;
  destination: string | null;
  /** The destination city as the AI wrote it (matched to our cities on the page). */
  city: string | null;
  /** ISO 3166-1 alpha-2, found in our country list. */
  country: string | null;
  depart: string | null;
  ret: string | null;
  adults: number | null;
  childrenAges: number[];
  amount: number | null;
  currency: string | null;
  currencyTo: string | null;
  month: number | null;
}

const SN = { type: ["string", "null"] } as const;
const IN = { type: ["integer", "null"] } as const;

export const AI_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "intent",
    "not_travel",
    "origin_city",
    "destination_city",
    "destination_country",
    "depart_date",
    "return_date",
    "adults",
    "children_ages",
    "amount",
    "currency",
    "currency_to",
    "month",
  ],
  properties: {
    intent: { type: "string", enum: [...INTENTS, "none"] },
    not_travel: { type: "boolean" },
    origin_city: SN,
    destination_city: SN,
    destination_country: SN,
    depart_date: SN,
    return_date: SN,
    adults: IN,
    children_ages: { type: "array", items: { type: "integer" } },
    amount: { type: ["number", "null"] },
    currency: SN,
    currency_to: SN,
    month: IN,
  },
} as const;

/** The instructions: fields only, nothing answered. */
export function aiInstructions(today: string): string {
  return `You read one short request typed into a travel price-comparison site (Arabic, often Gulf dialect, or English) and pick the service it asks for and fill that service's fields. Today is ${today}.
Services (intent):
- flights: flight tickets to a known place. hotels: hotels in a city. hotel: one named hotel. combo: flight + hotel together.
- suggest: "where should I travel" (a destination suggested for a budget). suggestHotel: "suggest a hotel" in a city for a budget.
- budget: "how much does a trip cost". plan: a day-by-day sightseeing plan / itinerary. activities: tours, tickets, things to do.
- services: airport transfer / pickup. seasons: best time / month to travel, weather. visa: visa needed or how to apply. currency: exchange rate / converting money.
- none: anything else.
Fields:
- origin_city / destination_city: city names in English ("Riyadh", "Istanbul"). A country alone goes in destination_country (ISO 3166-1 alpha-2, e.g. "TR"), not in destination_city.
- depart_date / return_date: YYYY-MM-DD, only when a day is said or clearly implied ("next Friday"); a month alone is not a date — put it in month (1–12).
- adults / children_ages: only when said ("me and my wife" = 2 adults).
- amount + currency: a budget or an amount to convert, digits ("ألف" = thousand); currency as ISO code only when said or written ("ريال" = SAR, "درهم" = AED, "دولار" = USD). currency_to: the currency to convert to.
- not_travel: true when the request is not about travel.
Never answer the request. Never state or guess prices, availability, visa rules or any fact. Anything not said → null (or [] / false).`;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const realDay = (d: string) => ISO_DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** How far ahead a typed date may be (airlines sell about a year ahead). */
const MAX_AHEAD_DAYS = 400;

const cleanName = (v: string | null) => {
  const s = (v ?? "").replace(/[<>{}[\]"`\\]/g, "").replace(/\s+/g, " ").trim();
  return s && s.length <= 60 ? s : null;
};
const code3 = (v: string | null) => (v && /^[A-Z]{3}$/.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : null);

/**
 * Server side: the AI's answer kept only where it fits our lists and limits.
 * `iataOf` = our airport list's best match for an English city name;
 * `isCountry` = the code is in our country list.
 */
export function cleanAiAnswer(raw: AiRaw, today: string, iataOf: (city: string) => string | null, isCountry: (code: string) => boolean): AiReading {
  const intent = (INTENTS as string[]).includes(raw.intent) ? (raw.intent as Intent) : null;
  const last = addDays(today, MAX_AHEAD_DAYS);
  const day = (d: string | null) => (d && realDay(d) && d >= today && d <= last ? d : null);
  const depart = day(raw.depart_date);
  const ret = depart ? day(raw.return_date) : null;
  const origin = cleanName(raw.origin_city);
  const city = cleanName(raw.destination_city);
  const country = raw.destination_country && /^[A-Za-z]{2}$/.test(raw.destination_country) ? raw.destination_country.toUpperCase() : null;
  const adults = Number.isInteger(raw.adults) && raw.adults! >= 1 && raw.adults! <= 9 ? raw.adults : null;
  const amount = typeof raw.amount === "number" && Number.isFinite(raw.amount) && raw.amount > 0 && raw.amount <= 10_000_000 ? Math.round(raw.amount) : null;
  return {
    intent,
    notTravel: raw.not_travel === true,
    origin: origin ? iataOf(origin) : null,
    destination: city ? iataOf(city) : null,
    city,
    country: country && isCountry(country) ? country : null,
    depart,
    ret: ret && depart && ret > depart ? ret : null,
    adults,
    childrenAges: (Array.isArray(raw.children_ages) ? raw.children_ages : []).filter((a) => Number.isInteger(a) && a >= 0 && a <= 17).slice(0, 6),
    amount,
    currency: code3(raw.currency),
    currencyTo: code3(raw.currency_to),
    month: Number.isInteger(raw.month) && raw.month! >= 1 && raw.month! <= 12 ? raw.month : null,
  };
}

/** Our city by its exact name (either language), or null. */
function cityNamed(name: string | null, lex: Lexicon): CityRefAnswer | null {
  if (!name) return null;
  const p = plain(name);
  return lex.cities.find((c) => c.names.some((n) => plain(n) === p))?.ref ?? null;
}

/** An airport as a step's answer (departure: with the currency the forms would use). */
export type AirportAnswer = (code: string, asOrigin: boolean) => PlaceAnswer | null;

/** Page side: the conversation the AI's reading opens (every answer re-checked). */
export function fromAiReading(r: AiReading, lex: Lexicon, places: TripPlaces, airport: AirportAnswer): Reading {
  const city = cityNamed(r.city, lex) ?? (r.destination ? places.cityOfAirport(r.destination) : null);
  if (!r.intent || r.notTravel) return city ? { kind: "place", city } : { kind: "none" };
  let s: CompanionState = startState(r.intent);
  const give = <K extends SlotId>(slot: K, value: SlotValues[K] | null | undefined) => {
    if (value !== null && value !== undefined) s = answer(s, slot, value);
  };
  const origin = r.origin ? airport(r.origin, true) : null;
  const destination = (r.destination ? airport(r.destination, false) : null) ?? (city ? places.airportOfCity(city) : null);
  const dates = r.depart ? { depart: r.depart, ret: r.ret ?? "" } : null;
  // Children under two fly on a lap: the forms count them apart.
  const travelers = r.adults
    ? {
        party: { adults: r.adults, childrenAges: r.childrenAges.filter((a) => a >= 2), infants: r.childrenAges.filter((a) => a < 2).length },
        cabin: "economy" as const,
        rooms: 1,
      }
    : null;
  const budget = r.amount ? { amount: String(r.amount), currency: r.currency ?? origin?.currency ?? "SAR" } : null;
  const route = r.ret ? ("roundtrip" as const) : null;
  switch (r.intent) {
    case "flights":
    case "combo":
      give("tripRoute", route);
      give("origin", origin);
      give("destination", destination);
      give("dates", dates);
      give("travelers", travelers);
      give("budget", budget);
      break;
    case "suggest":
      give("origin", origin);
      give("tripRoute", route);
      give("dates", dates);
      give("travelers", travelers);
      give("budget", budget);
      break;
    case "budget":
      give("tripRoute", route);
      give("origin", origin);
      if (destination) {
        give("target", "place");
        give("destination", destination);
      }
      give("dates", dates);
      give("travelers", travelers);
      break;
    case "hotels":
    case "suggestHotel":
      give("city", city ? places.hotelCity(city) : null);
      give("dates", dates);
      give("travelers", travelers);
      give("budget", budget);
      break;
    case "hotel":
      // The hotel itself is picked from the suggestion list (a typed name finds the wrong one).
      give("dates", dates);
      give("travelers", travelers);
      break;
    case "plan":
      give("cityRef", city);
      give("dates", dates);
      break;
    case "activities":
      give("cityRef", city);
      give("budget", budget);
      break;
    case "services":
      give("cityRef", city);
      break;
    case "visa": {
      const code = r.country ?? city?.country ?? null;
      give("country", code ? { code, label: places.countryLabel(code) } : null);
      break;
    }
    case "seasons":
      give("month", r.month ?? (r.depart ? Number(r.depart.slice(5, 7)) : null));
      break;
    case "currency":
      if (r.currencyTo) give("money", { from: r.currency ?? "SAR", to: r.currencyTo, amount: String(r.amount ?? 100) });
      break;
  }
  return { kind: "service", state: s };
}
