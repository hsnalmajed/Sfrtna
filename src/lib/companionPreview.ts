"use client";

import { useSyncExternalStore } from "react";

/**
 * «رفيق السفر» is ON for everyone (owner 9 Dec, launched with phase 4): its
 * floating button and the way back from the results pages show on the site
 * and in the apps. `?companion=0` hides them on this device (kept),
 * `?companion=1` brings them back. A new key, so an «off» saved while it
 * was a preview does not hide the launch.
 */
export const DEFAULT_COMPANION = true;
const KEY = "sfr-companion-on";

function read(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("companion");
    if (q === "1") localStorage.setItem(KEY, "1");
    if (q === "0") localStorage.setItem(KEY, "0");
    const v = localStorage.getItem(KEY);
    return v === null ? DEFAULT_COMPANION : v === "1";
  } catch {
    return DEFAULT_COMPANION;
  }
}

const noop = () => () => {};

/** True when the companion's entry points are to be drawn. */
export function useCompanionPreview(): boolean {
  return useSyncExternalStore(noop, read, () => DEFAULT_COMPANION);
}
