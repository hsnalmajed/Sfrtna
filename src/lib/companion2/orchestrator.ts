/**
 * «رفيق السفر» — CompanionOrchestrator (owner 16 Dec, architecture §2.4):
 * what turns a typed message into services for the trip. One interface, two
 * engines behind it:
 *
 * - `guidedOrchestrator` (now): read on the device — service words, our city
 *   and country names, months. No network, no AI.
 * - `llmOrchestrator` (when the owner switches the AI on): the agent route
 *   picks the tools and their fields from the message and the TripContext;
 *   it never writes a reply, a price or a visa rule. Its answer is checked on
 *   the server and again here, then every value again by each service's own
 *   `answer()`.
 *
 * Both answer with the same `Heard`, so the conversation, the flows and the
 * tools never know which engine read the message.
 *
 * Pure apart from the injected `fetch`, so `node --test` covers it.
 */

import type { Lexicon } from "../companion/understand.ts";
import type { AirportAnswer } from "../companion/aiReading.ts";
import { contextLine, type TripContext } from "./context.ts";
import { hearAgent, hearLocal, type AgentReading, type Heard } from "./read.ts";
import type { Trip, TripPlaces2 } from "./trip.ts";

export interface HearInput {
  text: string;
  trip: Trip;
  ctx: TripContext;
  locale: "ar" | "en";
}

export interface OrchestratorDeps {
  lex: Lexicon;
  places: TripPlaces2;
  airport: AirportAnswer;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

/** «heard» = services or trip parts understood; «none» = said plainly with the tiles; `reason` for the measurement. */
export type Hearing = { kind: "heard"; heard: Heard } | { kind: "none"; reason: string };

export interface CompanionOrchestrator {
  readonly kind: "guided" | "llm";
  hear(input: HearInput, deps: OrchestratorDeps): Promise<Hearing>;
}

export const guidedOrchestrator: CompanionOrchestrator = {
  kind: "guided",
  async hear({ text, trip }, { lex }) {
    const h = hearLocal(text, trip, lex);
    return h.understood ? { kind: "heard", heard: h } : { kind: "none", reason: "local" };
  },
};

export const llmOrchestrator: CompanionOrchestrator = {
  kind: "llm",
  async hear({ text, trip, ctx, locale }, { lex, places, airport, fetch: f = fetch, signal }) {
    try {
      const r = await f("/api/companion/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, locale, context: contextLine(ctx) }),
        signal,
      });
      const j = (r.ok ? await r.json() : null) as { ok?: boolean; reading?: AgentReading; reason?: string } | null;
      if (!j?.ok || !j.reading) return { kind: "none", reason: j?.reason ?? "error" };
      const h = hearAgent(j.reading, trip, lex, places, airport);
      return h.understood ? { kind: "heard", heard: h } : { kind: "none", reason: "read" };
    } catch {
      return { kind: "none", reason: signal?.aborted ? "aborted" : "error" };
    }
  },
};
