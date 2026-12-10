/**
 * «رفيق السفر» v2 — the agent's half that is pure: what the AI is asked and
 * how its answer is cleaned. The AI picks the services (tools) a message asks
 * for — up to three — and their fields; it never writes a reply, a price, an
 * availability or a visa rule. The page runs the tools (the site's own live
 * engines) and draws their answers. Same bounds as v1 (`cleanAiAnswer`).
 */

import { INTENTS } from "../companion/scenarios.ts";
import { AI_SCHEMA, cleanAiAnswer, type AiRaw } from "../companion/aiReading.ts";
import type { Intent } from "../companion/types.ts";
import type { AgentReading } from "./read.ts";

export interface AgentRaw extends Omit<AiRaw, "intent"> {
  intents: string[];
}

const { intent: _drop, ...FIELDS } = AI_SCHEMA.properties;
void _drop;

export const AGENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intents", ...AI_SCHEMA.required.filter((k) => k !== "intent")],
  properties: {
    intents: { type: "array", items: { type: "string", enum: INTENTS }, maxItems: 3 },
    ...FIELDS,
  },
} as const;

/** The instructions: tools and fields only, read against the trip told so far. */
export function agentInstructions(today: string, context: string): string {
  return `You are the planner of a travel price-comparison companion (Arabic, often Gulf dialect, or English). Read one message and choose which tools to run (up to 3, in the order the traveller needs them) and their fields. Today is ${today}.
The trip so far (from earlier messages; may be empty): ${context || "nothing yet"}. A message that adds to it ("and a hotel?", "for 4 days") keeps that trip: leave fields the message does not change as null.
Tools (intents):
- flights: flight tickets. hotels: hotels in a city. hotel: one named hotel. combo: flight + hotel together.
- suggest: suggest a destination for a budget. suggestHotel: suggest a hotel in a city for a budget.
- budget: how much a trip costs. plan: day-by-day sightseeing plan. activities: tours, tickets, things to do.
- services: airport transfer. seasons: best time / weather. visa: visa needed or where to apply. currency: exchange rate.
- [] when no tool fits (a place alone still fills destination_city / destination_country).
Fields:
- origin_city / destination_city: city names in English ("Riyadh", "Istanbul"). A country alone goes in destination_country (ISO 3166-1 alpha-2).
- depart_date / return_date: YYYY-MM-DD only when a day is said or clearly implied; "for 4 days" from a known start = start + 4. A month alone goes in month (1–12).
- adults / children_ages: only when said ("me and my wife" = 2 adults, "with my 2 kids aged 5 and 8" = [5, 8]).
- amount + currency: a budget or an amount to convert, digits ("ألف" = 1000); ISO currency only when said ("ريال" = SAR). currency_to: the currency to convert to.
- not_travel: true when the message is not about travel.
Never answer the message. Never state or guess prices, availability, visa rules or any fact. Anything not said → null (or [] / false).`;
}

/** Server side: only our tools, our airports and countries, future days, a sane party. */
export function cleanAgentAnswer(raw: AgentRaw, today: string, iataOf: (city: string) => string | null, isCountry: (code: string) => boolean): AgentReading {
  const intents = [...new Set((Array.isArray(raw.intents) ? raw.intents : []).filter((i): i is Intent => (INTENTS as string[]).includes(i)))].slice(0, 3);
  const { intent: _i, ...rest } = cleanAiAnswer({ ...raw, intent: intents[0] ?? "none" }, today, iataOf, isCountry);
  void _i;
  return { ...rest, intents };
}
