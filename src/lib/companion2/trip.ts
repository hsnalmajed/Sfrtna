/**
 * «رفيق السفر» v2 (owner 10 Dec, phase 1 approved): ONE trip, told once.
 *
 * The traveller says where, when and with whom once; every service then
 * starts already filled from that trip (`stateFor`), and asks only what it
 * still lacks. Each service is still checked by the v1 engine (`answer()` →
 * `checkAnswer()`), so v2 never sends a search the site's forms would refuse.
 *
 * Pure: the site's places come in through `TripPlaces2`, so `node --test`
 * covers it without the site's data files.
 */

import { answer, startState, stepsFor } from "../companion/scenarios.ts";
import { tripOf, type TripPlaces } from "../companion/followups.ts";
import type { Tool } from "./journey.ts";
import type {
  BudgetAnswer,
  CityRefAnswer,
  CompanionState,
  CountryAnswer,
  DatesAnswer,
  Intent,
  Nationality,
  PlaceAnswer,
  SlotId,
  SlotValues,
  TravelersAnswer,
} from "../companion/types.ts";

export interface TripPlaces2 extends TripPlaces {
  /** The ISO currency a country pays in, or null. */
  currencyOf(country: string): string | null;
}

/** What is known about the trip. Every part optional; each was checked when it was given. */
export interface Trip {
  city?: CityRefAnswer;
  /** A country without a city yet («تركيا»): its visa, its seasons, its cities. */
  country?: CountryAnswer;
  origin?: PlaceAnswer;
  dates?: DatesAnswer;
  travelers?: TravelersAnswer;
  budget?: BudgetAnswer;
  /** Asked once for the visa, then kept. */
  nat?: Nationality;
}

/** The 13 services, as the welcome screen groups them (owner: every product, in the right place). */
export const TOOL_GROUPS: { key: "book" | "plan" | "ready"; tools: Intent[] }[] = [
  { key: "book", tools: ["flights", "hotels", "combo", "activities"] },
  { key: "plan", tools: ["plan", "seasons", "budget", "suggestHotel"] },
  { key: "ready", tools: ["visa", "services", "currency", "hotel"] },
];

const monthOfDay = (iso: string | undefined) => (iso && /^\d{4}-\d{2}/.test(iso) ? Number(iso.slice(5, 7)) : null);

/** The trip's country: the city's, else the one named alone. */
export function tripCountry(trip: Trip, places: TripPlaces2): CountryAnswer | null {
  if (trip.city) return { code: trip.city.country, label: places.countryLabel(trip.city.country) };
  return trip.country ?? null;
}

/**
 * A suggestion he chose becomes the trip's destination: one of our cities, or —
 * when it is not one — its country (if known) and no city, never the old city
 * (his flight would go one way and «التالي» offer another city's hotels).
 */
export function tripWithChoice(trip: Trip, p: { country?: string; slug?: string; label: string }, places: TripPlaces2): Trip {
  const next: Trip = { ...trip };
  delete next.city;
  delete next.country;
  if (p.country && p.slug) next.city = { country: p.country, slug: p.slug, label: p.label };
  else if (p.country) next.country = { code: p.country, label: places.countryLabel(p.country) };
  return next;
}

/** What the trip gives a slot, for this service; undefined = the service asks it. */
/** What one message said beyond the trip itself («في أبريل» = the month, not days). */
export interface Hint {
  month?: number | null;
}

function valueFor(intent: Intent, slot: SlotId, trip: Trip, places: TripPlaces2, hint: Hint): unknown {
  const city = trip.city ?? null;
  const roundTrip = Boolean(trip.dates?.depart && trip.dates?.ret);
  switch (slot) {
    case "tripRoute":
      // One way is never assumed: without a return date the route is asked.
      return roundTrip ? "roundtrip" : undefined;
    case "origin":
      return trip.origin;
    case "destination":
      return city ? (places.airportOfCity(city) ?? undefined) : undefined;
    case "dates":
      if (!trip.dates?.depart) return undefined;
      // A stay, a plan and a round trip need both days.
      return roundTrip ? trip.dates : undefined;
    case "travelers":
      return trip.travelers;
    case "city":
      return city ? places.hotelCity(city) : undefined;
    case "cityRef":
      return city ?? undefined;
    case "country": {
      const c = tripCountry(trip, places);
      return c ?? undefined;
    }
    case "budget":
      // The budget is the whole trip's: it fills the services that are about money for it.
      return intent === "suggest" || intent === "suggestHotel" ? trip.budget : undefined;
    case "target":
      return intent === "budget" && city ? "place" : undefined;
    case "month":
      return hint.month ?? monthOfDay(trip.dates?.depart) ?? undefined;
    case "nationality":
      return trip.nat;
    case "money": {
      const c = tripCountry(trip, places);
      const to = c ? places.currencyOf(c.code) : null;
      const from = trip.origin?.currency || "SAR";
      // The converter opens on 1,000 of his own money, as the site's converter does; he changes the amount in place.
      return to && to !== from ? { from, to, amount: "1000" } : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * A service, started from the trip: every step the trip can answer is
 * answered (through `answer()`, so the same checks), and what is left is
 * asked — optional steps too, each with «تخطَّ» (owner 15 Dec).
 */
export function stateFor(intent: Intent, trip: Trip, places: TripPlaces2, hint: Hint = {}): CompanionState {
  // The plan is the journey's (`j: 1`): it offers «تخصيص أدق» after the five questions (owner 16 Dec).
  const s = startState(intent);
  return fillFrom(intent === "plan" ? { ...s, j: 1 } : s, trip, places, hint);
}

/** The same filling, from a service already under way (what he answered himself stays). */
export function fillFrom(start: CompanionState, trip: Trip, places: TripPlaces2, hint: Hint = {}): CompanionState {
  const intent = start.intent;
  if (!intent) return start;
  let s = start;
  // Answering one step can add or remove others (route → dates/legs): walk until nothing changes.
  for (let guard = 0; guard < 12; guard++) {
    const open = stepsFor(s).filter((st) => s.slots[st.slot] === undefined && !s.skipped.includes(st.slot));
    let moved = false;
    for (const st of open) {
      const v = valueFor(intent, st.slot, trip, places, hint);
      // What the trip cannot answer is asked; an optional step offers «تخطَّ»
      // (owner 15 Dec: every question of the form, in its order).
      if (v === undefined) continue;
      const next = answer(s, st.slot, v as SlotValues[typeof st.slot]);
      if (next.slots[st.slot] !== undefined) {
        s = next;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return s;
}

/** Slots that belong to the trip, not to one service: they follow the trip when it is edited. */
const TRIP_SLOTS: SlotId[] = ["tripRoute", "origin", "destination", "dates", "legs", "hotelOut", "city", "cityRef", "country", "travelers", "month", "money", "target"];

/**
 * A service after the trip was edited (the bar's «عدّل»): its own answers
 * (the hotel's name, the plan's company, the nationality…) stay, the trip's
 * parts are taken again from the edited trip.
 */
export function rebase(s: CompanionState, trip: Trip, places: TripPlaces2): CompanionState {
  if (!s.intent) return s;
  const own = Object.fromEntries(Object.entries(s.slots).filter(([k]) => !TRIP_SLOTS.includes(k as SlotId)));
  const start: CompanionState = { ...startState(s.intent), ...(s.j ? { j: s.j } : {}), slots: own, skipped: s.skipped.filter((k) => !TRIP_SLOTS.includes(k)) };
  return fillFrom(start, trip, places);
}

/** The trip after a service learnt something: what it now knows wins, the rest stays. */
export function tripFrom(prev: Trip, s: CompanionState, places: TripPlaces2): Trip {
  const known = tripOf(s, places);
  const x = s.slots;
  const next: Trip = { ...prev };
  if (known.city) {
    next.city = known.city;
    delete next.country;
  } else if (x.country && !prev.city) next.country = x.country;
  else if (x.country && prev.city && prev.city.country !== x.country.code) {
    // A visa asked for another country: that country, its city unknown.
    delete next.city;
    next.country = x.country;
  }
  if (known.origin) next.origin = known.origin;
  if (known.dates?.depart && known.dates.ret) next.dates = known.dates;
  if (known.travelers) next.travelers = known.travelers;
  if (x.budget && (s.intent === "suggest" || s.intent === "suggestHotel")) next.budget = x.budget;
  if (x.nationality) next.nat = x.nationality;
  return next;
}

/** The parts of the trip the bar shows, in its order; `missing` ones are offered as «+». */
export type TripPart = "place" | "dates" | "travelers" | "origin" | "budget";
export function tripParts(trip: Trip): { part: TripPart; known: boolean }[] {
  return [
    { part: "place", known: Boolean(trip.city || trip.country) },
    { part: "dates", known: Boolean(trip.dates?.depart) },
    { part: "travelers", known: Boolean(trip.travelers) },
    { part: "origin", known: Boolean(trip.origin) },
    { part: "budget", known: Boolean(trip.budget) },
  ];
}

/** Services one trip needs, in the order a traveller does them (the summary and the next steps). */
export const TRIP_NEEDS: Intent[] = ["flights", "hotels", "visa", "plan", "activities", "services", "currency", "seasons"];

/** Services that already cover another (flight + hotel covers both; a named hotel covers hotels). */
const COVERS: Partial<Record<Tool, Tool[]>> = { combo: ["flights", "hotels"], hotel: ["hotels"], suggestHotel: ["hotels"] };

/** What is done, and what that covers; the start screen's own tools cover only themselves. */
export function covered<T extends Tool>(done: T[]): Set<Tool> {
  return new Set<Tool>([...done, ...done.flatMap((i) => COVERS[i] ?? [])]);
}

/** «التالي لرحلتك» (owner 15 Dec): after a flight the hotel first, after a hotel the flight. */
// Owner 16 Dec: after a flight → hotel · plan · transfer · activities · eSIM · visa; after a hotel → the
// flight first · plan · transfer · activities · eSIM; after a plan or activities → flight/hotel · transfer ·
// eSIM · car hire (luggage storage sits with the transfer and car partners in the services card).
const AFTER_FLIGHT: Tool[] = ["hotels", "plan", "services", "activities", "esim", "visa", "car", "currency"];
const AFTER_HOTEL: Tool[] = ["flights", "plan", "services", "activities", "esim", "visa", "car", "currency"];
const AFTER_PLAN: Tool[] = ["flights", "hotels", "services", "esim", "car", "activities", "plan", "visa", "currency"];
const AFTER_OTHER: Tool[] = ["flights", "hotels", "plan", "services", "activities", "esim", "car", "visa", "currency"];

/**
 * «أكمل رحلتك إلى …» after the flights (owner 17 Dec, phase 1): hotel · plan ·
 * airport transfer · activities · eSIM · visa, in that order — never what is
 * done or set aside; city services need the trip's city, eSIM and visa its
 * country (the visa: abroad only).
 */
export const CONTINUE_AFTER_FLIGHT: Tool[] = ["hotels", "plan", "services", "activities", "esim", "visa"];
export function continueAfterFlight(trip: Trip, done: Tool[], places: TripPlaces2): Tool[] {
  const have = covered(done);
  const country = tripCountry(trip, places);
  return CONTINUE_AFTER_FLIGHT.filter((t) => {
    if (have.has(t)) return false;
    if (t === "esim") return Boolean(country);
    if (t === "visa") return Boolean(country && country.code !== "SA");
    return Boolean(trip.city);
  });
}

/**
 * Everything this trip can still use, in the owner's order for what he just
 * did (the page shows the first four and «المزيد»). Never what is done or
 * covered; visa only where a Saudi passport is not known to need nothing;
 * currency only abroad with another currency; city services only with a
 * city; flights only to a city with an airport we know; eSIM with a country.
 */
export function nextAfter(trip: Trip, done: Tool[], last: Tool | null, places: TripPlaces2): Tool[] {
  const have = covered(done);
  const country = tripCountry(trip, places);
  const order =
    last === "flights" || last === "combo"
      ? AFTER_FLIGHT
      : last === "hotels" || last === "hotel" || last === "suggestHotel"
        ? AFTER_HOTEL
        : last === "plan" || last === "activities"
          ? AFTER_PLAN
          : AFTER_OTHER;
  return order.filter((t) => {
    if (have.has(t)) return false;
    switch (t) {
      case "visa":
        return Boolean(country && country.code !== "SA" && !places.visaFree(country.code));
      case "currency": {
        const cur = country ? places.currencyOf(country.code) : null;
        return Boolean(cur && cur !== (trip.origin?.currency || "SAR"));
      }
      case "esim":
        return Boolean(country);
      case "flights":
        return Boolean(trip.city && places.airportOfCity(trip.city));
      default:
        return Boolean(trip.city);
    }
  });
}

