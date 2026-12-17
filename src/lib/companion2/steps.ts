/**
 * «رفيق السفر» phase 1 (owner 17 Dec 2026): the answers already given in a
 * service, in the form's order, shown as short lines with «تعديل» over the one
 * question being asked now.
 *
 * Pure, so `node --test` covers it.
 */

import { nextStep, stepsFor } from "../companion/scenarios.ts";
import type { CompanionState, SlotId, Step } from "../companion/types.ts";

export interface Given {
  step: Step;
  /** He chose «تخطَّ». */
  skipped: boolean;
}

/**
 * Every step answered (or skipped) before the one asked now, in order; all of
 * them once the service is ready. `editing` is left out: it is the card.
 * The destination's own line is dropped where it shares one card with the
 * departure («من ← إلى»): the departure's line already says both.
 */
export function givenSteps(s: CompanionState, editing?: SlotId | null): Given[] {
  const all = stepsFor(s);
  const current = nextStep(s);
  const out: Given[] = [];
  for (const step of all) {
    if (current && step.slot === current.slot) break;
    if (step.slot === editing) continue;
    const skipped = s.skipped.includes(step.slot);
    if (!skipped && s.slots[step.slot] === undefined) continue;
    out.push({ step, skipped });
  }
  // One line for the pair: kept on the destination (it reads «من ← إلى»).
  const pair = out.some((g) => g.step.slot === "destination" && g.step.input === "routePair");
  return pair ? out.filter((g) => !(g.step.slot === "origin" && g.step.input === "routePair")) : out;
}

/** The step to draw as the card: the one being edited, else the next unanswered one. */
export function askedStep(s: CompanionState, editing?: SlotId | null): Step | null {
  if (editing) {
    const st = stepsFor(s).find((x) => x.slot === editing);
    if (st) return st;
  }
  return nextStep(s);
}

/** Editing «من ← إلى» edits both: the card opens on the departure's step with both drafts. */
export function editTarget(s: CompanionState, slot: SlotId): SlotId {
  const st = stepsFor(s).find((x) => x.slot === slot);
  return st?.input === "routePair" && slot === "destination" ? "origin" : slot;
}

/** The companion's flight path (journey mark): flights, or a destination suggested for a flight. */
export function isFlightPath(s: CompanionState): boolean {
  return s.j === 1 && (s.intent === "flights" || (s.intent === "suggest" && s.slots.suggestWith === "flight"));
}
