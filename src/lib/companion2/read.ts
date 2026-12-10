/**
 * «رفيق السفر» v2 — what a typed message means for the trip: the services
 * it asks for (up to three) and what it tells about the trip (place, days,
 * party, budget). Read on the device first; the AI agent only when the
 * device found nothing (behind consent and caps). Either way every value is
 * re-checked here and again by each service's `answer()`.
 *
 * Pure: names come in through the lexicon and the places.
 */

import { intentsOf, monthOf, placeIn, plain, type Lexicon } from "../companion/understand.ts";
import type { AirportAnswer, AiReading } from "../companion/aiReading.ts";
import type { CityRefAnswer, Intent, TravelersAnswer } from "../companion/types.ts";
import type { Trip, TripPlaces2 } from "./trip.ts";

export interface Heard {
  intents: Intent[];
  /** The trip with what the message told. */
  trip: Trip;
  /** A month named without days («في أبريل»): the seasons service reads it. */
  month: number | null;
  /** Anything understood at all (a service or a piece of the trip). */
  understood: boolean;
}

/** A place on its own: a city replaces the country and the other way round. */
function withPlace(trip: Trip, city: CityRefAnswer | null, country: { code: string; label: string } | null): Trip {
  if (city) {
    const next = { ...trip, city };
    delete next.country;
    return next;
  }
  if (country) {
    const next = { ...trip, country };
    if (next.city && next.city.country !== country.code) delete next.city;
    return next;
  }
  return trip;
}

/** The device's own reading: service words, our city and country names, months. */
export function hearLocal(text: string, trip: Trip, lex: Lexicon): Heard {
  if (plain(text).trim().length < 2) return { intents: [], trip, month: null, understood: false };
  const intents = intentsOf(text);
  const { city, country } = placeIn(text, lex);
  const month = monthOf(text);
  return { intents, trip: withPlace(trip, city, country), month, understood: intents.length > 0 || Boolean(city || country) };
}

/** Our city by its exact name in either language. */
function cityNamed(name: string | null, lex: Lexicon): CityRefAnswer | null {
  if (!name) return null;
  const p = plain(name);
  return lex.cities.find((c) => c.names.some((n) => plain(n) === p))?.ref ?? null;
}

/** The agent's reading (server-checked: our airports, our countries, future days, sane party). */
export interface AgentReading extends Omit<AiReading, "intent"> {
  intents: Intent[];
}

export function hearAgent(r: AgentReading, trip: Trip, lex: Lexicon, places: TripPlaces2, airport: AirportAnswer): Heard {
  if (r.notTravel) return { intents: [], trip, month: null, understood: false };
  const city = cityNamed(r.city, lex) ?? (r.destination ? places.cityOfAirport(r.destination) : null);
  const country = !city && r.country ? { code: r.country, label: places.countryLabel(r.country) } : null;
  let next = withPlace(trip, city, country);
  const origin = r.origin ? airport(r.origin, true) : null;
  if (origin) next = { ...next, origin };
  if (r.depart && r.ret) next = { ...next, dates: { depart: r.depart, ret: r.ret } };
  if (r.adults) {
    // Children under two fly on a lap: the forms count them apart.
    const travelers: TravelersAnswer = {
      party: { adults: r.adults, childrenAges: r.childrenAges.filter((a) => a >= 2), infants: r.childrenAges.filter((a) => a < 2).length },
      cabin: "economy",
      rooms: 1,
    };
    next = { ...next, travelers };
  }
  if (r.amount && r.intents.some((i) => i === "suggest" || i === "suggestHotel")) {
    next = { ...next, budget: { amount: String(r.amount), currency: r.currency ?? origin?.currency ?? next.origin?.currency ?? "SAR" } };
  }
  const month = r.month ?? (r.depart ? Number(r.depart.slice(5, 7)) : null);
  const understood = r.intents.length > 0 || next !== trip;
  return { intents: r.intents.slice(0, 3), trip: next, month, understood };
}
