/**
 * «رفيق السفر» — TripContext (owner 16 Dec, architecture §2.1): ONE read
 * model of everything known about the traveller's trip, built from the kept
 * conversation (`Conv`). The conversation stays the stored truth (so every
 * trip kept on a device reads as before); this view is what the orchestrator,
 * the flow registry, the service tools — and later an LLM — read.
 *
 * Pure, so `node --test` covers it.
 */

import { isReady } from "../companion/scenarios.ts";
import type { Intent, PlaceAnswer } from "../companion/types.ts";
import { bookStatus, type BookStatus, type Conv, type Turn } from "./conv.ts";
import type { Tool } from "./journey.ts";

export type ServiceStatus = BookStatus;

export interface Money {
  amount: number;
  currency: string;
}

export interface TripDestination {
  kind: "city" | "country";
  /** ISO country. */
  country: string;
  /** Our city's slug (city pages, hotels, plans). */
  slug?: string;
  label: string;
}

export interface TripContext {
  tripId: string;
  origin: PlaceAnswer | null;
  destinations: TripDestination[];
  dates: { depart: string; return: string | null; legs: { date: string; to: string }[] } | null;
  travelers: { adults: number; childrenAges: number[]; infants: number } | null;
  rooms: number | null;
  budget: { flights: Money | null; hotel: Money | null; trip: Money | null };
  /** The currency prices are read in: the departure's, else riyals. */
  currency: string;
  /** Asked once for the visa; `null` = not told. */
  passport: "SA" | "other" | null;
  preferences: Record<string, unknown>;
  /** The service of the newest turn, when it still asks or just answered. */
  activeService: Tool | null;
  bookedServices: Partial<Record<Tool, ServiceStatus>>;
  conversationHistory: { k: string; service: Tool | null; said?: string; answered: string[]; ready: boolean }[];
  status: "active" | "closed";
}

const num = (x: string | undefined) => {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** The service a turn is about (a service of the engine, a booking at its first choices, or one of the conversation's own). */
export const turnTool = (x: Turn): Tool | null => x.tool ?? x.state.intent ?? x.entry?.e ?? null;

const FLIGHT_BUDGET: Intent[] = ["flights", "combo", "suggest"];
const HOTEL_BUDGET: Intent[] = ["hotels", "suggestHotel"];

/** Every service a trip can hold a state for (the start screen's 14 + the named hotel and «اقترح لي فندق»). */
const ALL_TOOLS: Tool[] = ["flights", "hotels", "hotel", "combo", "suggest", "suggestHotel", "destinations", "seasons", "budget", "plan", "activities", "services", "esim", "car", "visa", "currency"];

export function toTripContext(tripId: string, conv: Conv): TripContext {
  const t = conv.trip;
  const destinations: TripDestination[] = t.city
    ? [{ kind: "city", country: t.city.country, slug: t.city.slug, label: t.city.label }]
    : t.country
      ? [{ kind: "country", country: t.country.code, label: t.country.label }]
      : [];
  // Several cities: every leg's stop after the first destination (as the form lists them).
  const legs = conv.turns.flatMap((x) => (x.state.slots.tripRoute === "multicity" ? (x.state.slots.legs ?? []) : [])).map((l) => ({ date: l.date, to: l.destination }));
  const currency = t.origin?.currency || "SAR";
  let flights: Money | null = null;
  let hotel: Money | null = null;
  for (const x of conv.turns) {
    const s = x.state;
    if (!s.intent) continue;
    const b = s.slots.budget;
    if (b && num(b.amount) && FLIGHT_BUDGET.includes(s.intent)) flights = { amount: num(b.amount)!, currency: b.currency };
    if (b && num(b.amount) && HOTEL_BUDGET.includes(s.intent)) hotel = { amount: num(b.amount)!, currency: b.currency };
    const hb = s.slots.hotelBudget || s.slots.hotelPrefs?.hotelBudget;
    if (num(hb)) hotel = { amount: num(hb)!, currency: b?.currency ?? currency };
  }
  const trip = t.budget && num(t.budget.amount) ? { amount: num(t.budget.amount)!, currency: t.budget.currency } : null;
  const preferences: Record<string, unknown> = {};
  for (const x of conv.turns) {
    const sl = x.state.slots;
    if (sl.flightPrefs) preferences.flight = sl.flightPrefs;
    if (sl.hotelPrefs) preferences.hotel = { minStars: sl.hotelPrefs.minStars, breakfast: sl.hotelPrefs.breakfast };
    if (sl.interests) preferences.interests = sl.interests;
    if (sl.pace) preferences.pace = sl.pace;
    if (sl.company) preferences.company = sl.company;
  }
  const bookedServices: Partial<Record<Tool, ServiceStatus>> = {};
  for (const tool of ALL_TOOLS) {
    const st = bookStatus(conv, tool);
    if (st !== "none") bookedServices[tool] = st;
  }
  const last = conv.turns.at(-1);
  return {
    tripId,
    origin: t.origin ?? null,
    destinations,
    dates: t.dates ? { depart: t.dates.depart, return: t.dates.ret || null, legs } : legs.length ? { depart: legs[0].date, return: null, legs } : null,
    travelers: t.travelers ? { adults: t.travelers.party.adults, childrenAges: [...t.travelers.party.childrenAges], infants: t.travelers.party.infants } : null,
    rooms: t.travelers?.rooms ?? null,
    budget: { flights, hotel, trip },
    currency,
    passport: t.nat === "sa" ? "SA" : t.nat === "other" ? "other" : null,
    preferences,
    activeService: last ? turnTool(last) : null,
    bookedServices,
    conversationHistory: conv.turns.map((x) => ({
      k: x.k,
      service: turnTool(x),
      ...(x.u ? { said: x.u } : {}),
      answered: Object.keys(x.state.slots),
      ready: Boolean(x.tool) || isReady(x.state),
    })),
    status: conv.finished === undefined ? "active" : "closed",
  };
}

/**
 * The trip in one line for a reader that is not this page (the AI agent's
 * `context`): place, days, departure, party, what is booked. No personal data.
 */
export function contextLine(c: TripContext): string {
  const parts = [
    c.destinations.map((d) => d.label).join(", "),
    c.dates ? `${c.dates.depart}..${c.dates.return ?? ""}` : "",
    c.origin ? `from ${c.origin.code}` : "",
    c.travelers ? `${c.travelers.adults} adults${c.travelers.childrenAges.length ? `, children ${c.travelers.childrenAges.join("/")}` : ""}${c.travelers.infants ? `, ${c.travelers.infants} infants` : ""}` : "",
    Object.entries(c.bookedServices)
      .filter(([, v]) => v === "confirmed")
      .map(([k]) => `booked ${k}`)
      .join(", "),
  ];
  return parts.filter(Boolean).join(" | ");
}
