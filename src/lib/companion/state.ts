/**
 * «رفيق السفر» — where a conversation is kept (owner 9 Dec: in the device's
 * storage, not packed into the address, so the address stays short as the
 * conversation grows in later phases).
 *
 * The address carries only a short id (`?c=…`); the answers live in
 * localStorage under that id, so refresh, back and the return pill on the
 * results pages find them. A conversation not touched for 30 days is
 * dropped; at most 5 are kept (the oldest goes first). Anything unreadable
 * (another version, a hand-edited value) is treated as no conversation.
 *
 * Pure apart from the `Storage` passed in, so `node --test` covers it.
 */

import { INTENTS } from "./scenarios.ts";
import { PLAN_COMPANY, PLAN_FOOD, PLAN_INTERESTS, PLAN_MAX_INTERESTS, PLAN_MOVE, PLAN_PACE, PLAN_SPEND, PLAN_START, PLAN_TAILOR, PRICED_SERVICES, type CompanionState, type Intent, type SlotId, type TrailStep, type TripFacts } from "./types.ts";

export const ID_PARAM = "c";
const PREFIX = "sfr-companion:";
const MAX_KEPT = 5;
const MAX_AGE_MS = 30 * 86_400_000;

/** The part of `Storage` used here (window.localStorage, or a stand-in in tests). */
export type KeyStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const SLOT_IDS: SlotId[] = [
  "tripRoute",
  "origin",
  "destination",
  "dates",
  "legs",
  "hotelOut",
  "city",
  "hotelName",
  "travelers",
  "budget",
  "flightPrefs",
  "hotelPrefs",
  "stops",
  "suggestWith",
  "hotelBudget",
  "suggestPrefs",
  "target",
  "style",
  "cityRef",
  "company",
  "interests",
  "pace",
  "service",
  "month",
  "seasonPrefs",
  "nationality",
  "country",
  "money",
  "tailor",
  "start",
  "move",
  "spend",
  "food",
];
const inList = (list: readonly string[], v: unknown) => isStr(v) && list.includes(v);
const isList = (x: unknown) => Array.isArray(x) && x.length <= 12 && x.every(isStr);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === "string";
const isDate = (x: unknown) => isStr(x) && (x === "" || /^\d{4}-\d{2}-\d{2}$/.test(x));

/** A cheap shape check per answer: enough that the page never draws from a broken value. */
export function slotOk(id: SlotId, v: unknown): boolean {
  switch (id) {
    case "tripRoute":
      return v === "roundtrip" || v === "oneway" || v === "multicity";
    case "origin":
    case "destination":
      return isObj(v) && isStr(v.code) && isStr(v.label) && (v.currency === undefined || isStr(v.currency));
    case "dates":
      return isObj(v) && isDate(v.depart) && isDate(v.ret);
    case "legs":
      return Array.isArray(v) && v.length <= 6 && v.every((l) => isObj(l) && isStr(l.origin) && isStr(l.destination) && isDate(l.date));
    case "hotelOut":
      return isDate(v);
    case "city":
      return isObj(v) && isStr(v.text) && (v.cityEntry === null || isObj(v.cityEntry)) && (v.agodaCity === null || isObj(v.agodaCity));
    case "hotelName":
      return isObj(v) && isStr(v.name) && typeof v.picked === "boolean";
    case "travelers":
      return isObj(v) && isObj(v.party) && typeof v.party.adults === "number" && Array.isArray(v.party.childrenAges) && typeof v.rooms === "number";
    case "budget":
      return isObj(v) && isStr(v.amount) && isStr(v.currency);
    case "flightPrefs":
      return isObj(v) && typeof v.directOnly === "boolean" && Array.isArray(v.depSlots);
    case "hotelPrefs":
      return isObj(v) && typeof v.minStars === "number" && isObj(v.prefs);
    case "stops":
      return v === 0 || v === 2 || v === 3 || v === 4;
    case "suggestWith":
      return v === "flight" || v === "combo";
    case "hotelBudget":
      return isStr(v) && /^\d{0,7}$/.test(v);
    case "suggestPrefs":
      return isObj(v) && isList(v.continents) && isList(v.categories) && isList(v.seasonKinds) && typeof v.directOnly === "boolean" && typeof v.minStars === "number";
    case "target":
      return v === "place" || v === "hotel";
    case "style":
      return v === "budget" || v === "mid" || v === "luxury";
    case "cityRef":
      return isObj(v) && isStr(v.country) && isStr(v.slug) && isStr(v.label);
    case "company":
      return inList(PLAN_COMPANY, v);
    case "interests":
      return Array.isArray(v) && v.length <= PLAN_MAX_INTERESTS && v.every((i) => inList(PLAN_INTERESTS, i));
    case "pace":
      return inList(PLAN_PACE, v);
    case "service":
      return inList(PRICED_SERVICES, v);
    case "month":
      return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 12;
    case "seasonPrefs":
      return isObj(v) && isList(v.continents) && isList(v.seasonKinds);
    case "nationality":
      return v === "sa" || v === "other";
    case "country":
      return isObj(v) && isStr(v.code) && isStr(v.label);
    case "money":
      return isObj(v) && isStr(v.from) && isStr(v.to) && isStr(v.amount) && /^\d{0,9}$/.test(v.amount);
    case "tailor":
      return inList(PLAN_TAILOR, v);
    case "start":
      return inList(PLAN_START, v);
    case "move":
      return inList(PLAN_MOVE, v);
    case "spend":
      return inList(PLAN_SPEND, v);
    case "food":
      return inList(PLAN_FOOD, v);
  }
}

/** A trip summary step: one of our services, our own results path, a real day. */
function trailStepOk(v: unknown): v is TrailStep {
  if (!isObj(v) || !INTENTS.includes(v.i as Intent)) return false;
  if (v.h !== undefined && !(isStr(v.h) && /^\/(ar|en)\/[^/\\]/.test(v.h) && v.h.length <= 2000)) return false;
  if (v.d !== undefined && !(isStr(v.d) && /^\d{4}-\d{2}-\d{2}$/.test(v.d))) return false;
  return v.f === undefined || v.f === 1;
}

/** The trip as told so far: each part kept only when it reads right. */
function tripFacts(v: unknown): TripFacts | null {
  if (!isObj(v)) return null;
  const day = (d: unknown) => (isStr(d) && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined);
  const out: TripFacts = {};
  if (slotOk("cityRef", v.city)) out.city = v.city as TripFacts["city"];
  if (day(v.depart)) out.depart = day(v.depart);
  if (day(v.ret)) out.ret = day(v.ret);
  if (typeof v.pax === "number" && Number.isInteger(v.pax) && v.pax >= 1 && v.pax <= 30) out.pax = v.pax;
  return Object.keys(out).length ? out : null;
}

/** A stored conversation, or null when it is not one this version can read. */
export function parseState(raw: string | null): CompanionState | null {
  if (!raw) return null;
  let x: unknown;
  try {
    x = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(x) || x.v !== 1 || !isObj(x.slots) || !Array.isArray(x.skipped) || typeof x.done !== "boolean") return null;
  if (x.intent !== null && !INTENTS.includes(x.intent as Intent)) return null;
  for (const [k, v] of Object.entries(x.slots)) {
    if (!SLOT_IDS.includes(k as SlotId) || !slotOk(k as SlotId, v)) return null;
  }
  if (!x.skipped.every((k) => SLOT_IDS.includes(k as SlotId))) return null;
  // The services done earlier for this trip (follow-ups): a bad list is dropped, not the conversation.
  const past = Array.isArray(x.past) ? (x.past.filter((i) => INTENTS.includes(i as Intent)).slice(0, 16) as Intent[]) : [];
  // The trip summary's steps: a bad step is dropped, not the conversation.
  const trail = Array.isArray(x.trail) ? x.trail.filter(trailStepOk).slice(-16) : [];
  const trip = tripFacts(x.trip);
  return {
    v: 1,
    intent: x.intent as Intent | null,
    slots: x.slots as CompanionState["slots"],
    skipped: x.skipped as SlotId[],
    done: x.done,
    ...(past.length ? { past } : {}),
    ...(trail.length ? { trail } : {}),
    ...(x.fu === true ? { fu: true as const } : {}),
    ...(x.j === 1 ? { j: 1 as const } : {}),
    ...(trip ? { trip } : {}),
  };
}

/** A new conversation id: 10 lowercase letters/digits (`rand` = Math.random in the page). */
export function newConversationId(rand: () => number = Math.random): string {
  let id = "";
  for (let i = 0; i < 10; i++) id += "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rand() * 36)];
  return id;
}

export const isConversationId = (id: string | null | undefined): id is string => !!id && /^[a-z0-9]{10}$/.test(id);

interface Stored {
  at: number;
  state: CompanionState;
}

function readStored(store: KeyStore, key: string): Stored | null {
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const x = JSON.parse(raw) as { at?: unknown; state?: unknown };
    const state = parseState(JSON.stringify(x.state ?? null));
    return typeof x.at === "number" && state ? { at: x.at, state } : null;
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

/** The conversation kept under this id, or null (missing, too old, unreadable). */
export function loadConversation(store: KeyStore, id: string, now: number): CompanionState | null {
  if (!isConversationId(id)) return null;
  const got = readStored(store, PREFIX + id);
  return got && now - got.at <= MAX_AGE_MS ? got.state : null;
}

/** Keeps the conversation; drops expired ones and all but the newest `MAX_KEPT`. Never throws (storage full/blocked). */
export function saveConversation(store: KeyStore, id: string, state: CompanionState, now: number): void {
  if (!isConversationId(id)) return;
  try {
    store.setItem(PREFIX + id, JSON.stringify({ at: now, state }));
    const kept = ourKeys(store)
      .map((k) => ({ k, at: readStored(store, k)?.at ?? 0 }))
      .sort((a, b) => b.at - a.at);
    kept.forEach((e, i) => {
      if (i >= MAX_KEPT || now - e.at > MAX_AGE_MS) store.removeItem(e.k);
    });
  } catch {
    // Storage full or blocked (private mode): the conversation still works for this visit.
  }
}

/** The most recently touched conversation's id (the pill's way back without an id), or null. */
export function latestConversationId(store: KeyStore, now: number): string | null {
  try {
    let best: { id: string; at: number } | null = null;
    for (const k of ourKeys(store)) {
      const got = readStored(store, k);
      if (got && now - got.at <= MAX_AGE_MS && (!best || got.at > best.at)) best = { id: k.slice(PREFIX.length), at: got.at };
    }
    return best?.id ?? null;
  } catch {
    return null;
  }
}
