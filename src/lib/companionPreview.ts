"use client";

import { useSyncExternalStore } from "react";

/**
 * «رفيق السفر» is a preview until the owner approves it (owner 9 Dec): its
 * home tab and the way back from the results pages appear only for whoever
 * opened the site once with `?companion=1` (kept on this device);
 * `?companion=0` hides them again. Everyone else sees the site unchanged.
 */
export const DEFAULT_COMPANION = false;
const KEY = "sfr-companion";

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
