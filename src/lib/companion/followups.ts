/**
 * «رفيق السفر» — what comes next for the same trip (design §7.6): after a
 * search is opened or an answer is shown, the next useful services, already
 * filled with what he told us (the city, the dates, the party), one tap each.
 * Ordered by what he has not done yet: flights → hotels → plan → activities →
 * services → visa (only where a Saudi passport is not known to need nothing)
 * → the budget. Every answer passes the same checks as a typed one
 * (`answer`), so a follow-up never carries a value the search would refuse.
 *
 * Pure: the places (our cities, airports, visa data) come in through
 * `TripPlaces`, so `node --test` covers it without the site's data files.
 */

import { answer, startState } from "./scenarios.ts";
import type { CityAnswer, CityRefAnswer, CompanionState, DatesAnswer, Intent, PlaceAnswer, TravelersAnswer } from "./types.ts";

export interface TripPlaces {
  /** Our city an airport serves, or null. */
  cityOfAirport(code: string): CityRefAnswer | null;
  /** Our city by its English name (a hotel search's city), or null. */
  cityByName(nameEn: string): CityRefAnswer | null;
  /** The airport a city flies into, as an answer, or null. */
  airportOfCity(city: CityRefAnswer): PlaceAnswer | null;
  /** The hotel search's city answer for one of our cities. */
  hotelCity(city: CityRefAnswer): CityAnswer;
  /** A country's name in the page's language. */
  countryLabel(code: string): string;
  /** True only when the visa data says a Saudi passport needs no visa there. */
  visaFree(country: string): boolean;
}

/** What is known about the trip, whichever service it came from. */
export interface TripContext {
  city: CityRefAnswer | null;
  origin: PlaceAnswer | null;
  dates: DatesAnswer | null;
  travelers: TravelersAnswer | null;
}

export function tripOf(s: CompanionState, places: TripPlaces): TripContext {
  const x = s.slots;
  const legs = x.legs ?? [];
  const city =
    x.cityRef ??
    (x.destination ? places.cityOfAirport(x.destination.code) : null) ??
    (x.city?.cityEntry ? places.cityByName(x.city.cityEntry.nameEn) : null) ??
    // Several cities: the first place he flies to.
    (legs[0]?.destination ? places.cityOfAirport(legs[0].destination) : null);
  // A one-way flight with a last hotel night is a stay from the flight to that night.
  const dates = x.dates?.depart ? (x.dates.ret ? x.dates : x.hotelOut ? { depart: x.dates.depart, ret: x.hotelOut } : x.dates) : null;
  return { city, origin: x.origin ?? null, dates, travelers: x.travelers ?? null };
}

/** The order next steps are offered in. */
export const FOLLOW_ORDER: Intent[] = ["flights", "hotels", "plan", "activities", "services", "visa", "budget"];

/** Services that already cover a follow-up (a flight + hotel search covers both). */
const COVERS: Partial<Record<Intent, Intent[]>> = {
  combo: ["flights", "hotels"],
  hotel: ["hotels"],
  suggestHotel: ["hotels"],
};

export interface FollowUp {
  intent: Intent;
  /** The new conversation, filled with what is known. */
  state: CompanionState;
}

/** Answers in order; one the checks refuse is left for him to give. */
function fill(intent: Intent, answers: [keyof CompanionState["slots"], unknown][], past: Intent[]): CompanionState {
  let s = startState(intent);
  for (const [slot, value] of answers) {
    if (value !== undefined && value !== null) s = answer(s, slot, value as never);
  }
  return past.length ? { ...s, past } : s;
}

/** The next steps for this trip, prefilled; [] when nothing is known to build on. */
export function followUps(s: CompanionState, places: TripPlaces): FollowUp[] {
  const trip = tripOf(s, places);
  const { city, origin, dates, travelers } = trip;
  if (!city) return [];
  const past = [...new Set([...(s.past ?? []), ...(s.intent ? [s.intent] : [])])];
  const done = new Set<Intent>([...past, ...past.flatMap((i) => COVERS[i] ?? [])]);
  const airport = places.airportOfCity(city);
  const out: FollowUp[] = [];
  for (const intent of FOLLOW_ORDER) {
    if (done.has(intent)) continue;
    switch (intent) {
      case "flights":
        if (!airport) break;
        out.push({
          intent,
          state: fill(
            intent,
            [
              ["tripRoute", dates?.ret ? "roundtrip" : undefined],
              ["origin", origin],
              ["destination", airport],
              ["dates", dates?.ret ? dates : undefined],
              ["travelers", travelers],
            ],
            past,
          ),
        });
        break;
      case "hotels":
        out.push({
          intent,
          state: fill(
            intent,
            [
              ["city", places.hotelCity(city)],
              ["dates", dates?.ret ? dates : undefined],
              ["travelers", travelers],
            ],
            past,
          ),
        });
        break;
      case "plan":
        out.push({ intent, state: fill(intent, [["cityRef", city], ["dates", dates?.ret ? dates : undefined]], past) });
        break;
      case "activities":
      case "services":
        out.push({ intent, state: fill(intent, [["cityRef", city]], past) });
        break;
      case "visa":
        if (city.country === "SA" || places.visaFree(city.country)) break;
        out.push({ intent, state: fill(intent, [["country", { code: city.country, label: places.countryLabel(city.country) }]], past) });
        break;
      case "budget":
        // The trip's cost needs the way there and back: a return trip from a known airport.
        if (!airport || !origin || !dates?.ret || origin.code === airport.code) break;
        out.push({
          intent,
          state: fill(
            intent,
            [
              ["tripRoute", "roundtrip"],
              ["origin", origin],
              ["target", "place"],
              ["destination", airport],
              ["dates", dates],
              ["travelers", travelers],
            ],
            past,
          ),
        });
        break;
    }
  }
  return out;
}
