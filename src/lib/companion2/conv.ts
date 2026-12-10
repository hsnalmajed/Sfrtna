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

export interface Turn {
  /** Unique within the conversation (React key, scroll target). */
  k: string;
  /** What he typed, when the turn came from the box. */
  u?: string;
  state: CompanionState;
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
}

export const EMPTY_CONV: Conv = { v: 2, trip: {}, turns: [], picks: [] };

const PREFIX = "sfr-companion2:";
const MAX_KEPT = 5;
const MAX_AGE_MS = 30 * 86_400_000;
const MAX_TURNS = 24;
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

function parseOpened(x: unknown): Opened | null {
  if (!isObj(x) || !INTENTS.includes(x.i as Intent)) return null;
  if (x.h !== undefined && !(isStr(x.h) && /^\/(ar|en)\/[^/\\]/.test(x.h) && x.h.length <= 2000)) return null;
  if (x.d !== undefined && !isDay(x.d)) return null;
  return { i: x.i as Intent, ...(x.h ? { h: x.h as string } : {}), ...(x.d ? { d: x.d as string } : {}) };
}

/** A stored conversation; a bad turn or pick is dropped, not the conversation. */
export function parseConv(raw: unknown): Conv | null {
  if (!isObj(raw) || raw.v !== 2) return null;
  const turns: Turn[] = [];
  for (const t of Array.isArray(raw.turns) ? raw.turns.slice(-MAX_TURNS) : []) {
    if (!isObj(t) || !isStr(t.k) || !/^[a-z0-9]{1,12}$/.test(t.k)) continue;
    const state = parseState(JSON.stringify(t.state ?? null));
    if (!state?.intent) continue;
    turns.push({ k: t.k, state, ...(isStr(t.u) && t.u.length <= 500 ? { u: t.u } : {}) });
  }
  const picks = (Array.isArray(raw.picks) ? raw.picks : []).map(parseOpened).filter((p): p is Opened => p !== null).slice(-MAX_PICKS);
  return { v: 2, trip: parseTrip(raw.trip), turns, picks };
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

/** The newest conversation with a trip in it (the welcome's «أكمل رحلتك»), or null. */
export function latestConv(store: KeyStore, now: number, except?: string): { id: string; conv: Conv } | null {
  try {
    let best: { id: string; at: number; conv: Conv } | null = null;
    for (const k of ourKeys(store)) {
      const id = k.slice(PREFIX.length);
      if (id === except) continue;
      const got = readStored(store, k);
      if (!got || now - got.at > MAX_AGE_MS || !(got.conv.trip.city || got.conv.trip.country)) continue;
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
