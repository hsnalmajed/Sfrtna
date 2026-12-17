/**
 * «رفيق السفر» — FlowRegistry (owner 16 Dec, architecture §2.2): the 14
 * services of the start screen (docs/COMPANION_DIAGRAMS.docx, «الخدمات الـ14»),
 * each described once: its group, how it starts (the forms' first choices),
 * the engine that asks its questions in the diagrams' order (scenarios.ts —
 * required vs optional with «تخطَّ»), what the trip fills by itself, which
 * service tool answers it, how the answer is shown in the conversation, and
 * whether it ends at a partner (the «حجزت؟» loop).
 *
 * The no-repeat rule lives in `trip.ts` (`fillFrom`): a value the trip
 * already has is never asked again; `fromTrip` names those values so the
 * conversation shows them as a small editable summary instead.
 *
 * Pure, so `node --test` covers it.
 */

import { stepsFor } from "../companion/scenarios.ts";
import type { CompanionState, Intent, SlotId } from "../companion/types.ts";
import type { Entry, Tool } from "./journey.ts";
import type { ToolName } from "./tools.ts";
import type { Trip } from "./trip.ts";

/** The trip's parts, as the trip bar names them. */
export type TripKey = "place" | "dates" | "travelers" | "origin" | "budget" | "passport";

/** How the answer is drawn in the conversation (every one with «عرض الكل» to the site's own page). */
export type FlowView =
  /** The site's results page body, in the conversation (hotels, suggestions). */
  | "pageBody"
  /** The flight results in a sheet over the conversation: the site's own page, every seller (flight + hotel). */
  | "flightSheet"
  /** The best flights as cards in the conversation, from the flight results page's own search (owner 17 Dec). */
  | "flightCards"
  /** Flights | hotel, as two tabs, each with its own «عرض الكل» and its own booking. */
  | "comboTabs"
  /** Priced cards (tours, transfers) from the partner's live prices. */
  | "pricedCards"
  /** Partner cards without a price, said so plainly (eSIM, car hire, luggage, compensation). */
  | "partnerCards"
  /** An answer of ours (plan, visa, currency, seasons, budget, destinations). */
  | "answer";

export interface FlowDef {
  tool: Tool;
  group: "book" | "plan" | "ready";
  /** Starts with the forms' first choices (route; known/suggest; named/city/suggest). */
  entry?: Entry;
  /** The engine service whose questions it asks; null = the conversation's own (no questions). */
  engine: Intent | null;
  /** Trip parts it takes without asking. */
  prefill: TripKey[];
  /** The service tool(s) that answer it. */
  tools: ToolName[];
  view: FlowView;
  /** Ends at a partner: «احجز» opens a new tab and «حجزت؟» is asked once on return. */
  partnerExit: boolean;
  /** For partner cards: the needs shown (tripEssentials kinds). */
  needs?: string[];
}

/** The 14, in the start screen's order (book · plan · get ready). */
export const FLOWS: FlowDef[] = [
  { tool: "flights", group: "book", entry: "flights", engine: "flights", prefill: ["origin", "place", "dates", "travelers"], tools: ["searchFlights"], view: "flightCards", partnerExit: true },
  { tool: "hotels", group: "book", entry: "hotels", engine: "hotels", prefill: ["place", "dates", "travelers"], tools: ["searchHotels", "getHotelDetails"], view: "pageBody", partnerExit: true },
  { tool: "combo", group: "book", entry: "combo", engine: "combo", prefill: ["origin", "place", "dates", "travelers"], tools: ["searchPackages", "searchFlights", "searchHotels"], view: "comboTabs", partnerExit: true },
  { tool: "plan", group: "plan", engine: "plan", prefill: ["place", "dates"], tools: ["generateItinerary"], view: "answer", partnerExit: false },
  { tool: "suggest", group: "plan", engine: "suggest", prefill: ["origin", "dates", "travelers", "budget"], tools: ["suggestDestinations"], view: "pageBody", partnerExit: false },
  { tool: "destinations", group: "plan", engine: null, prefill: [], tools: ["browseDestinations"], view: "answer", partnerExit: false },
  { tool: "seasons", group: "plan", engine: "seasons", prefill: ["dates"], tools: ["getSeasons"], view: "answer", partnerExit: false },
  { tool: "budget", group: "plan", engine: "budget", prefill: ["origin", "place", "dates", "travelers"], tools: ["calculateBudget"], view: "answer", partnerExit: false },
  { tool: "activities", group: "ready", engine: "activities", prefill: ["place"], tools: ["getActivities"], view: "pricedCards", partnerExit: true },
  { tool: "services", group: "ready", engine: "services", prefill: ["place"], tools: ["getActivities", "getTripServices"], view: "pricedCards", partnerExit: true, needs: ["transfer", "luggage"] },
  { tool: "esim", group: "ready", engine: null, prefill: ["place"], tools: ["getTripServices"], view: "partnerCards", partnerExit: true, needs: ["esim"] },
  { tool: "car", group: "ready", engine: null, prefill: ["place", "dates"], tools: ["getTripServices"], view: "partnerCards", partnerExit: true, needs: ["car", "luggage", "compensation"] },
  { tool: "visa", group: "ready", engine: "visa", prefill: ["place", "passport"], tools: ["checkVisa"], view: "answer", partnerExit: false },
  { tool: "currency", group: "ready", engine: "currency", prefill: ["place", "origin"], tools: ["convertCurrency"], view: "answer", partnerExit: false },
];

const BY_TOOL = new Map<Tool, FlowDef>(FLOWS.map((f) => [f.tool, f]));
/** The named hotel and «اقترح لي فندق» are hotels' own starts. */
BY_TOOL.set("hotel", { ...BY_TOOL.get("hotels")!, tool: "hotel", engine: "hotel" });
BY_TOOL.set("suggestHotel", { ...BY_TOOL.get("hotels")!, tool: "suggestHotel", engine: "suggestHotel", prefill: ["place", "dates", "travelers", "budget"] });

export function flowOf(tool: Tool): FlowDef | null {
  return BY_TOOL.get(tool) ?? null;
}

/** Its questions in order, each required or optional («تخطَّ»), as the engine asks them for this state. */
export function flowSteps(s: CompanionState): { slot: SlotId; required: boolean }[] {
  return stepsFor(s).map((st) => ({ slot: st.slot, required: !st.skippable }));
}

/** Which trip part a slot belongs to: those are filled from the trip, never asked twice. */
const SLOT_PART: Partial<Record<SlotId, TripKey>> = {
  origin: "origin",
  destination: "place",
  city: "place",
  cityRef: "place",
  country: "place",
  dates: "dates",
  travelers: "travelers",
  nationality: "passport",
};

/**
 * The values this service took from the trip rather than asking (shown as
 * «من رحلتك: …» with «تعديل»): the slot is filled and the trip has that part.
 */
export function fromTrip(s: CompanionState, trip: Trip): TripKey[] {
  const has: Record<TripKey, boolean> = {
    place: Boolean(trip.city || trip.country),
    dates: Boolean(trip.dates?.depart),
    travelers: Boolean(trip.travelers),
    origin: Boolean(trip.origin),
    budget: Boolean(trip.budget),
    passport: Boolean(trip.nat),
  };
  const out = new Set<TripKey>();
  for (const [slot, part] of Object.entries(SLOT_PART) as [SlotId, TripKey][]) if (s.slots[slot] !== undefined && has[part]) out.add(part);
  if ((s.intent === "suggest" || s.intent === "suggestHotel") && s.slots.budget && has.budget) out.add("budget");
  return [...out];
}
