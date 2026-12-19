/**
 * «رفيق السفر» journey (owner 15 Dec 2026, design
 * docs/superpowers/specs/2026-12-15-companion-journey-design.md §3.1–3.3).
 *
 * The start screen shows every service in three groups, and a booking
 * starts the way the site's forms do: flights and flight + hotel ask the
 * route, then «عندي وجهة» or «اقترح لي وجهة»; hotels ask a named hotel, a
 * city, or «اقترح لي فندق». The answers pick the engine's service
 * (scenarios.ts) and answer its first steps, through `answer()` so the
 * same checks apply.
 *
 * Pure, so `node --test` covers it.
 */

import { answer, startState } from "../companion/scenarios.ts";
import type { CompanionState, Intent } from "../companion/types.ts";

/** A start-screen service: the engine's, plus three the conversation answers itself. */
/** (Car hire is off the screens since 19 Dec: no partner of ours gives its live price; kept conversations may still hold it.) */
export type Tool = Intent | "destinations" | "esim" | "car";

/** The start screen, in the owner's order: book · plan · get ready. */
export const START_GROUPS: { key: "book" | "plan" | "ready"; tools: Tool[] }[] = [
  { key: "book", tools: ["flights", "hotels", "combo"] },
  // Owner 17 Dec (phase 1): the plan first, then suggest · explore · seasons · budget.
  { key: "plan", tools: ["plan", "suggest", "destinations", "seasons", "budget"] },
  { key: "ready", tools: ["activities", "services", "esim", "visa", "currency"] },
];

/** The bookings that start with the forms' first choices. */
export type Entry = "flights" | "hotels" | "combo";

export interface EntryQuestion {
  key: "route" | "mode" | "hotelMode";
  /** Each choice and its word in the dictionary's `companion2` section. */
  chips: { value: string; labelKey: string }[];
}

const ROUTE: EntryQuestion = {
  key: "route",
  chips: [
    { value: "roundtrip", labelKey: "entryRoundtrip" },
    { value: "oneway", labelKey: "entryOneway" },
    { value: "multicity", labelKey: "entryMulticity" },
  ],
};
const MODE: EntryQuestion = {
  key: "mode",
  chips: [
    { value: "known", labelKey: "entryKnown" },
    { value: "suggest", labelKey: "entrySuggest" },
  ],
};
const HOTEL_MODE: EntryQuestion = {
  key: "hotelMode",
  chips: [
    { value: "named", labelKey: "entryNamed" },
    { value: "city", labelKey: "entryCity" },
    { value: "suggest", labelKey: "entrySuggestHotel" },
  ],
};

const questionsOf = (e: Entry): EntryQuestion[] => (e === "hotels" ? [HOTEL_MODE] : [ROUTE, MODE]);

/** The answers that fit, in order: the first one that is not a choice ends the list. */
function taken(e: Entry, answers: string[]): string[] {
  const out: string[] = [];
  for (const q of questionsOf(e)) {
    const a = answers[out.length];
    if (a === undefined || !q.chips.some((c) => c.value === a)) break;
    out.push(a);
  }
  return out;
}

/** The next first-choice question, or null once the booking can start. */
export function entryQuestion(e: Entry, answers: string[]): EntryQuestion | null {
  return questionsOf(e)[taken(e, answers).length] ?? null;
}

/**
 * The engine's service for these first choices, its first steps answered,
 * marked as the journey's (`j: 1`: flight + hotel asks «فندقك» like the form).
 */
export function entryState(e: Entry, answers: string[]): CompanionState {
  const [first, second] = taken(e, answers);
  const mark = (s: CompanionState): CompanionState => ({ ...s, j: 1 });
  if (e === "hotels") return mark(startState(first === "named" ? "hotel" : first === "suggest" ? "suggestHotel" : "hotels"));
  const route = first === "oneway" || first === "multicity" ? first : "roundtrip";
  if (second === "suggest") {
    const s = answer(startState("suggest"), "tripRoute", route);
    return mark(answer(s, "suggestWith", e === "combo" ? "combo" : "flight"));
  }
  return mark(answer(startState(e), "tripRoute", route));
}

/**
 * What the flight card's «احجز» books: a flight, even inside «طيران + فندق» —
 * the hotel half records its own exit, so «نعم» to the flight never marks the
 * hotel as booked.
 */
export function flightHandoffTool(intent: Intent): Tool {
  return intent === "combo" ? "flights" : intent;
}
