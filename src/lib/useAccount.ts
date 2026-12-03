"use client";

/**
 * Who is signed in, for any component (asked once per page load from
 * /api/auth/me, shared by every caller). Pages are cached at the edge for
 * everyone, so this is always asked by the browser, never rendered in.
 */

import { useEffect, useSyncExternalStore } from "react";

export interface AccountUser {
  id: string;
  email: string | null;
  name: string | null;
  google: boolean;
}

export interface AccountState {
  status: "loading" | "ready";
  user: AccountUser | null;
  methods: { google: string | null; email: boolean };
}

const initial: AccountState = { status: "loading", user: null, methods: { google: null, email: false } };
let state: AccountState = initial;
let asked = false;
const listeners = new Set<() => void>();

function set(next: AccountState) {
  state = next;
  listeners.forEach((l) => l());
}

export async function refreshAccount(): Promise<AccountState> {
  asked = true;
  try {
    let res = await fetch("/api/auth/me", { cache: "no-store" });
    // A busy page (hotel prices) can meet the per-visitor limit: ask once more.
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 3000));
      res = await fetch("/api/auth/me", { cache: "no-store" });
    }
    if (!res.ok) throw new Error(String(res.status));
    const json = (await res.json()) as { user?: AccountUser | null; methods?: AccountState["methods"] };
    // A refusal's body ({error}) has no methods: it crashed every page reading
    // `methods.google` («Cannot read properties of undefined», 3 Dec audit).
    set({ status: "ready", user: json.user ?? null, methods: json.methods ?? { google: null, email: false } });
  } catch {
    set({ status: "ready", user: null, methods: { google: null, email: false } });
  }
  return state;
}

/** Who is signed in right now, for code outside React (null when unknown). */
export function currentUserId(): string | null {
  return state.user?.id ?? null;
}

export function setSignedIn(user: AccountUser | null) {
  set({ ...state, status: "ready", user });
}

export function useAccount(): AccountState {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => initial
  );
  useEffect(() => {
    if (!asked) void refreshAccount();
  }, []);
  return s;
}

/** A plan waiting to be saved once the traveller has signed in. */
export const PENDING_PLAN_KEY = "sfr-pending-plan";
