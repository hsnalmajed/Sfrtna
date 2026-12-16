/**
 * «رفيق السفر» v2 — the conversation kept on this device: the trip, the
 * services asked for it (each a v1 engine state), and what he opened from
 * the cards. The address carries only the short id (?c=), as in v1.
 *
 * Pure (storage passed in), so `node --test` covers it.
 */

import { INTENTS } from "../companion/scenarios.ts";
import { parseState, slotOk } from "../companion/state.ts";
import type { CompanionState, Intent } from "../companion/types.ts";
import type { Trip } from "./trip.ts";
import type { Entry, Tool } from "./journey.ts";

export interface Turn {
  /** Unique within the conversation (React key, scroll target). */
  k: string;
  /** What he typed, when the turn came from the box. */
  u?: string;
  state: CompanionState;
  /** A booking still at its first choices (route, then known/suggest): the engine starts once they are answered. */
  entry?: { e: Entry; a: string[] };
  /** A start-screen service the engine does not have: answered by the conversation itself. */
  tool?: OwnTool;
  /** A destination he chose from this turn's suggestions (our city when we have one, and its airport). */
  chosen?: Chosen;
}

export interface Chosen {
  country?: string;
  slug?: string;
  label: string;
  airport: string;
}

/** The start screen's services the conversation answers itself (owner 15 Dec). */
export type OwnTool = "esim" | "car" | "destinations";
const OWN_TOOLS: readonly string[] = ["esim", "car", "destinations"];

/**
 * The last page he opened to book (owner 15 Dec): asked «حجزت؟» on his return.
 * `h` is kept only for our own pages; a partner's address is never stored.
 */
export interface Exit {
  i: Tool;
  at: number;
  label: string;
  h?: string;
  /** The trip's first day when he left: the page drops a past trip's dates, the question still ends then. */
  d?: string;
}

/** A card he opened: the service, our own page or the partner's exit, its first day. */
export interface Opened {
  i: Intent;
  /** Our path (/ar/…) — partner exits are recorded as the service only. */
  h?: string;
  /** Its first day (YYYY-MM-DD): the link is not offered again once it has passed. */
  d?: string;
}

export interface Conv {
  v: 2;
  trip: Trip;
  turns: Turn[];
  picks: Opened[];
  /** What he said he booked («حجزت؟» → yes), each service once. */
  booked: Tool[];
  /**
   * Each service's state beyond «booked» (spec 16 Dec): opened at a partner
   * (`c` = clicked_partner) or set aside by him (`s` = skipped). «confirmed»
   * is `booked`; a service in neither is «none».
   */
  st?: Partial<Record<Tool, "c" | "s">>;
  exit?: Exit;
  /** When he pressed «انتهيت»: not offered to resume, still readable. */
  finished?: number;
}

export const EMPTY_CONV: Conv = { v: 2, trip: {}, turns: [], picks: [], booked: [] };

/** What can be booked: only these leave an exit to ask «حجزت؟» about. */
export const BOOKABLE: ReadonlySet<Tool> = new Set<Tool>(["flights", "hotels", "hotel", "combo", "suggestHotel", "activities", "services", "esim", "car"]);
const TOOLS: readonly string[] = [...INTENTS, "destinations", "esim", "car"];
const ENTRIES: readonly string[] = ["flights", "hotels", "combo"];
const ASK_AFTER_MS = 3_000;
const ASK_WITHIN_MS = 7 * 86_400_000;

const PREFIX = "sfr-companion2:";
// Never cleared by itself (owner 16 Dec): a year of trips, the newest 30, a long conversation whole.
const MAX_KEPT = 30;
const MAX_AGE_MS = 365 * 86_400_000;
const MAX_TURNS = 60;
const MAX_PICKS = 24;

export type KeyStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === "string";
const isDay = (x: unknown): x is string => isStr(x) && /^\d{4}-\d{2}-\d{2}$/.test(x);

/** The trip, each part kept only when it reads right (the same checks as v1's answers). */
export function parseTrip(x: unknown): Trip {
  if (!isObj(x)) return {};
  const t: Trip = {};
  if (slotOk("cityRef", x.city)) t.city = x.city as Trip["city"];
  if (slotOk("country", x.country)) t.country = x.country as Trip["country"];
  if (slotOk("origin", x.origin)) t.origin = x.origin as Trip["origin"];
  if (slotOk("dates", x.dates) && isDay((x.dates as { depart: unknown }).depart)) t.dates = x.dates as Trip["dates"];
  if (slotOk("travelers", x.travelers)) t.travelers = x.travelers as Trip["travelers"];
  if (slotOk("budget", x.budget)) t.budget = x.budget as Trip["budget"];
  if (slotOk("nationality", x.nat)) t.nat = x.nat as Trip["nat"];
  return t;
}

/** One of our own pages (/ar/… or /en/…), never another site. */
const isOurPath = (x: unknown): x is string => isStr(x) && /^\/(ar|en)\/[^/\\]/.test(x) && x.length <= 2000;

function parseOpened(x: unknown): Opened | null {
  if (!isObj(x) || !INTENTS.includes(x.i as Intent)) return null;
  if (x.h !== undefined && !isOurPath(x.h)) return null;
  if (x.d !== undefined && !isDay(x.d)) return null;
  return { i: x.i as Intent, ...(x.h ? { h: x.h as string } : {}), ...(x.d ? { d: x.d as string } : {}) };
}

function parseEntry(x: unknown): Turn["entry"] {
  if (!isObj(x) || !ENTRIES.includes(x.e as string) || !Array.isArray(x.a) || x.a.length > 3) return undefined;
  if (!x.a.every((a) => isStr(a) && /^[a-z]{1,12}$/.test(a))) return undefined;
  return { e: x.e as Entry, a: x.a as string[] };
}

function parseChosen(x: unknown): Chosen | undefined {
  if (!isObj(x) || !isStr(x.label) || !x.label.trim() || x.label.length > 120 || !isStr(x.airport) || !/^[A-Z]{3}$/.test(x.airport)) return undefined;
  const city = isStr(x.country) && /^[A-Z]{2}$/.test(x.country) && isStr(x.slug) && /^[a-z0-9-]{1,60}$/.test(x.slug);
  return { ...(city ? { country: x.country as string, slug: x.slug as string } : {}), label: x.label, airport: x.airport };
}

function parseExit(x: unknown): Exit | undefined {
  if (!isObj(x) || !BOOKABLE.has(x.i as Tool) || typeof x.at !== "number" || !Number.isFinite(x.at)) return undefined;
  if (!isStr(x.label) || x.label.length > 200) return undefined;
  return { i: x.i as Tool, at: x.at, label: x.label, ...(isOurPath(x.h) ? { h: x.h } : {}), ...(isDay(x.d) ? { d: x.d } : {}) };
}

/** A stored conversation; a bad turn or pick is dropped, not the conversation. */
export function parseConv(raw: unknown): Conv | null {
  if (!isObj(raw) || raw.v !== 2) return null;
  const turns: Turn[] = [];
  for (const t of Array.isArray(raw.turns) ? raw.turns.slice(-MAX_TURNS) : []) {
    if (!isObj(t) || !isStr(t.k) || !/^[a-z0-9]{1,12}$/.test(t.k)) continue;
    const state = parseState(JSON.stringify(t.state ?? null));
    const entry = parseEntry(t.entry);
    const tool = OWN_TOOLS.includes(t.tool as string) ? (t.tool as OwnTool) : undefined;
    // A turn is a service, a booking still at its first choices, or one of the conversation's own.
    if (!state || (!state.intent && !entry && !tool)) continue;
    const chosen = parseChosen(t.chosen);
    turns.push({ k: t.k, state, ...(isStr(t.u) && t.u.length <= 500 ? { u: t.u } : {}), ...(entry ? { entry } : {}), ...(tool ? { tool } : {}), ...(chosen ? { chosen } : {}) });
  }
  const picks = (Array.isArray(raw.picks) ? raw.picks : []).map(parseOpened).filter((p): p is Opened => p !== null).slice(-MAX_PICKS);
  const booked = (Array.isArray(raw.booked) ? raw.booked : []).filter((b, i, all): b is Tool => TOOLS.includes(b as string) && all.indexOf(b) === i);
  const exit = parseExit(raw.exit);
  const finished = typeof raw.finished === "number" && Number.isFinite(raw.finished) ? raw.finished : undefined;
  const st: NonNullable<Conv["st"]> = {};
  if (isObj(raw.st)) for (const [k, v] of Object.entries(raw.st)) if (TOOLS.includes(k) && (v === "c" || v === "s") && !booked.includes(k as Tool)) st[k as Tool] = v;
  return { v: 2, trip: parseTrip(raw.trip), turns, picks, booked, ...(Object.keys(st).length ? { st } : {}), ...(exit ? { exit } : {}), ...(finished !== undefined ? { finished } : {}) };
}

/** He opened a page to book: remembered to ask «حجزت؟» when he is back. Other services leave none. */
export function markExit(conv: Conv, exit: Exit): Conv {
  if (!BOOKABLE.has(exit.i)) return conv;
  const d = exit.d ?? conv.trip.dates?.depart;
  const st = conv.booked.includes(exit.i) ? conv.st : { ...conv.st, [exit.i]: "c" as const };
  return { ...conv, ...(st ? { st } : {}), exit: { i: exit.i, at: exit.at, label: exit.label, ...(isOurPath(exit.h) ? { h: exit.h } : {}), ...(isDay(d) ? { d } : {}) } };
}

/**
 * «حجزت؟» once he is back (3 s after leaving, so not while the page is
 * still opening), within 7 days, and not once the trip's first day has passed.
 */
export function shouldAskBooked(conv: Conv, now: number, today: string): boolean {
  const e = conv.exit;
  if (!e || now - e.at < ASK_AFTER_MS || now - e.at > ASK_WITHIN_MS) return false;
  const first = e.d ?? conv.trip.dates?.depart;
  return !first || today <= first;
}

/** His answer: the question is gone either way; «نعم» keeps the service as booked (once). */
export function answerBooked(conv: Conv, yes: boolean): Conv {
  const e = conv.exit;
  const next: Conv = { ...conv };
  delete next.exit;
  if (yes && e && !conv.booked.includes(e.i)) {
    next.booked = [...conv.booked, e.i];
    if (next.st?.[e.i]) {
      const st = { ...next.st };
      delete st[e.i];
      if (Object.keys(st).length) next.st = st;
      else delete next.st;
    }
  }
  return next;
}

/** A service's state for this trip: «none», opened at a partner, booked (his «نعم»), or set aside. */
export type BookStatus = "none" | "clicked_partner" | "confirmed" | "skipped";
export function bookStatus(conv: Conv, tool: Tool): BookStatus {
  if (conv.booked.includes(tool)) return "confirmed";
  const s = conv.st?.[tool];
  return s === "c" ? "clicked_partner" : s === "s" ? "skipped" : "none";
}

/** «لا أحتاجها»: left out of «التالي» and counted as settled in the summary; «أعدها» brings it back. */
export function setSkipped(conv: Conv, tool: Tool, on: boolean): Conv {
  if (conv.booked.includes(tool)) return conv;
  const st = { ...conv.st };
  if (on) st[tool] = "s";
  else if (st[tool] === "s") delete st[tool];
  const next: Conv = { ...conv, st };
  if (!Object.keys(st).length) delete next.st;
  return next;
}

/** Services he set aside («لا أحتاجها»). */
export const skippedTools = (conv: Conv): Tool[] => Object.entries(conv.st ?? {}).filter(([, v]) => v === "s").map(([k]) => k as Tool);

/** «انتهيت»: the trip is closed; the conversation stays to read. */
export function finish(conv: Conv, now: number): Conv {
  const next: Conv = { ...conv, finished: now };
  delete next.exit;
  return next;
}

/** He came back to a finished trip and asked for more. */
export function reopen(conv: Conv): Conv {
  const next: Conv = { ...conv };
  delete next.finished;
  return next;
}

export const isConvId = (id: string | null | undefined): id is string => !!id && /^[a-z0-9]{10}$/.test(id);

export function newId(len = 10, rand: () => number = Math.random): string {
  let id = "";
  for (let i = 0; i < len; i++) id += "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rand() * 36)];
  return id;
}

function readStored(store: KeyStore, key: string): { at: number; conv: Conv } | null {
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const x = JSON.parse(raw) as { at?: unknown; conv?: unknown };
    const conv = parseConv(x.conv);
    return typeof x.at === "number" && conv ? { at: x.at, conv } : null;
  } catch {
    return null;
  }
}

function ourKeys(store: KeyStore): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(PREFIX)) keys.push(k);
  }
  return keys;
}

export function loadConv(store: KeyStore, id: string, now: number): Conv | null {
  if (!isConvId(id)) return null;
  const got = readStored(store, PREFIX + id);
  return got && now - got.at <= MAX_AGE_MS ? got.conv : null;
}

/** Keeps it; drops expired ones and all but the newest five. Never throws (storage full or blocked). */
export function saveConv(store: KeyStore, id: string, conv: Conv, now: number): void {
  if (!isConvId(id)) return;
  try {
    const kept: Conv = { ...conv, turns: conv.turns.slice(-MAX_TURNS), picks: conv.picks.slice(-MAX_PICKS) };
    store.setItem(PREFIX + id, JSON.stringify({ at: now, conv: kept }));
    ourKeys(store)
      .map((k) => ({ k, at: readStored(store, k)?.at ?? 0 }))
      .sort((a, b) => b.at - a.at)
      .forEach((e, i) => {
        if (i >= MAX_KEPT || now - e.at > MAX_AGE_MS) store.removeItem(e.k);
      });
  } catch {
    // The conversation still works for this visit.
  }
}

/** Every kept trip of this device for the welcome: open ones first, then finished, newest first; none without a place. */
export function listConvs(store: KeyStore, now: number, except?: string): { id: string; conv: Conv }[] {
  try {
    const all: { id: string; at: number; conv: Conv }[] = [];
    for (const k of ourKeys(store)) {
      const id = k.slice(PREFIX.length);
      if (id === except) continue;
      const got = readStored(store, k);
      if (got && now - got.at <= MAX_AGE_MS && (got.conv.trip.city || got.conv.trip.country)) all.push({ id, at: got.at, conv: got.conv });
    }
    const open = (c: Conv) => (c.finished === undefined ? 0 : 1);
    return all.sort((a, b) => open(a.conv) - open(b.conv) || b.at - a.at).map(({ id, conv }) => ({ id, conv }));
  } catch {
    return [];
  }
}

/** The newest conversation with a trip in it (the welcome's «أكمل رحلتك»), or null. */
export function latestConv(store: KeyStore, now: number, except?: string): { id: string; conv: Conv } | null {
  return newest(store, now, except, () => true);
}

/**
 * The conversation to open when he arrives without an id (a menu link, a new
 * tab): his newest open one with a place or any service in it — it is never
 * started again by itself, only by «رحلة جديدة» (owner 16 Dec).
 */
export function latestActiveConv(store: KeyStore, now: number): { id: string; conv: Conv } | null {
  try {
    let best: { id: string; at: number; conv: Conv } | null = null;
    for (const k of ourKeys(store)) {
      const got = readStored(store, k);
      if (!got || now - got.at > MAX_AGE_MS || got.conv.finished !== undefined) continue;
      if (!(got.conv.trip.city || got.conv.trip.country || got.conv.turns.length)) continue;
      if (!best || got.at > best.at) best = { id: k.slice(PREFIX.length), at: got.at, conv: got.conv };
    }
    return best ? { id: best.id, conv: best.conv } : null;
  } catch {
    return null;
  }
}

/** The same, leaving out trips he closed with «انتهيت» (the floating button's «أكمل رحلتك»). */
export function latestOpenConv(store: KeyStore, now: number, except?: string): { id: string; conv: Conv } | null {
  return newest(store, now, except, (c) => c.finished === undefined);
}

function newest(store: KeyStore, now: number, except: string | undefined, ok: (c: Conv) => boolean): { id: string; conv: Conv } | null {
  try {
    let best: { id: string; at: number; conv: Conv } | null = null;
    for (const k of ourKeys(store)) {
      const id = k.slice(PREFIX.length);
      if (id === except) continue;
      const got = readStored(store, k);
      if (!got || now - got.at > MAX_AGE_MS || !(got.conv.trip.city || got.conv.trip.country) || !ok(got.conv)) continue;
      if (!best || got.at > best.at) best = { id, at: got.at, conv: got.conv };
    }
    return best ? { id: best.id, conv: best.conv } : null;
  } catch {
    return null;
  }
}

/** Past days are asked again: a trip kept for a month may have started already. */
export function dropPastTrip(trip: Trip, today: string): Trip {
  if (trip.dates && trip.dates.depart < today) {
    const next = { ...trip };
    delete next.dates;
    return next;
  }
  return trip;
}
