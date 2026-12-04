"use client";

import { useSyncExternalStore } from "react";

/**
 * The new, shorter search forms (owner, 4 Dec: «like Wego and Booking, in our
 * own look»), shown first only to whoever opens the site with `?form=2`, so
 * the owner can try them before every traveller gets them. `?form=1` goes
 * back. APPROVED by the owner 4 Dec 07:25: on for everyone (`?form=1` still
 * shows the old forms, for comparison only).
 */
export const DEFAULT_V2 = true;
const KEY = "sfr-form-v2";

function read(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("form");
    if (q === "2") localStorage.setItem(KEY, "1");
    if (q === "1") localStorage.setItem(KEY, "0");
    const v = localStorage.getItem(KEY);
    return v === null ? DEFAULT_V2 : v === "1";
  } catch {
    return DEFAULT_V2;
  }
}

const noop = () => () => {};

/** True when the new search forms are to be drawn. */
export function useFormV2(): boolean {
  return useSyncExternalStore(noop, read, () => DEFAULT_V2);
}
