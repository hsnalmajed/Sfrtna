/**
 * «رفيق السفر» — «ملخص رحلتك» (design §7.6, phase 4): what the traveller did
 * for this trip, built only from what the conversation holds — the city, the
 * days, how many travel, each service finished (with its results page when
 * one was opened) and the follow-up cards taken. Never a price and never a
 * «pick»: what he chooses on a results or partner page is not known here
 * (the flights widget draws in a shadow root and reports nothing).
 *
 * Pure, so `node --test` covers it.
 */

import { ANSWERS_HERE, isReady } from "./scenarios.ts";
import { tripOf, type TripPlaces } from "./followups.ts";
import type { CityRefAnswer, CompanionState, Intent, TrailStep, TripFacts } from "./types.ts";

/** At most this many steps are kept for one trip. */
const MAX_STEPS = 16;

/** This conversation's service is finished: its answer shown here, or its results opened. */
export function finished(s: CompanionState): boolean {
  return s.intent !== null && isReady(s) && (ANSWERS_HERE.includes(s.intent) || s.done);
}

/** The step this conversation adds to the trip; null while it is unfinished. `href` = its results page. */
export function stepOf(s: CompanionState, href: string | null): TrailStep | null {
  if (!s.intent || !finished(s)) return null;
  const d = s.slots.dates?.depart || s.slots.legs?.[0]?.date || "";
  return {
    i: s.intent,
    ...(href && !ANSWERS_HERE.includes(s.intent) ? { h: href } : {}),
    ...(d ? { d } : {}),
    ...(s.fu ? { f: 1 as const } : {}),
  };
}

/** The trip as known in this conversation (its own answers win over earlier ones). */
export function factsOf(s: CompanionState, places: TripPlaces): TripFacts {
  const t = tripOf(s, places);
  const p = t.travelers?.party;
  const pax = p ? p.adults + p.childrenAges.length + (p.infants ?? 0) : undefined;
  const out: TripFacts = { ...(s.trip ?? {}) };
  if (t.city) out.city = t.city;
  if (t.dates?.depart) {
    out.depart = t.dates.depart;
    if (t.dates.ret) out.ret = t.dates.ret;
    else delete out.ret;
  }
  if (pax) out.pax = pax;
  return out;
}

/**
 * The next conversation of the same trip (a follow-up card, or «ابحث بهذه
 * الميزانية»): it carries the finished steps and what the trip knows.
 */
export function carryTrip(from: CompanionState, next: CompanionState, places: TripPlaces, href: string | null, viaFollowUp: boolean): CompanionState {
  const step = stepOf(from, href);
  const trail = [...(from.trail ?? []), ...(step ? [step] : [])].slice(-MAX_STEPS);
  const trip = factsOf(from, places);
  const out: CompanionState = { ...next };
  delete out.trail;
  delete out.fu;
  delete out.trip;
  return {
    ...out,
    ...(trail.length ? { trail } : {}),
    ...(viaFollowUp ? { fu: true as const } : {}),
    ...(Object.keys(trip).length ? { trip } : {}),
  };
}

export interface SummaryStep {
  intent: Intent;
  /** Its results page, again (live prices there); null when answered here or its day has passed. */
  href: string | null;
  /** Answered in the conversation itself (no results page). */
  here: boolean;
  /** The service of this conversation. */
  current: boolean;
}

export interface TripSummary {
  city: CityRefAnswer | null;
  depart: string | null;
  ret: string | null;
  pax: number | null;
  steps: SummaryStep[];
  /** Follow-up cards taken for this trip. */
  followUps: number;
}

/** The summary card's content; null until a service of the trip is finished. `today` = YYYY-MM-DD. */
export function tripSummary(s: CompanionState, places: TripPlaces, href: string | null, today: string): TripSummary | null {
  const cur = stepOf(s, href);
  const all = [...(s.trail ?? []), ...(cur ? [cur] : [])];
  if (!all.length) return null;
  const facts = factsOf(s, places);
  return {
    city: facts.city ?? null,
    depart: facts.depart ?? null,
    ret: facts.ret ?? null,
    pax: facts.pax ?? null,
    steps: all.map((x, n) => ({
      intent: x.i,
      href: x.h && !(x.d && x.d < today) ? x.h : null,
      here: ANSWERS_HERE.includes(x.i),
      current: cur !== null && n === all.length - 1,
    })),
    followUps: (s.trail ?? []).filter((x) => x.f).length + (s.fu ? 1 : 0),
  };
}
