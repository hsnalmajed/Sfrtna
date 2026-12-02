"use client";

import { useSyncExternalStore } from "react";

/**
 * How hotel prices are shown (owner 2 Dec): a night, or the whole stay. One
 * choice at the top of the hotel results, shared by every list on the page and
 * kept for the next visit (this browser only).
 */
export type PriceMode = "night" | "stay";
const KEY = "sfr-price-mode";
const EVENT = "sfr-price-mode";

function read(): PriceMode {
  try {
    return localStorage.getItem(KEY) === "night" ? "night" : "stay";
  } catch {
    return "stay";
  }
}

function subscribe(fn: () => void) {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

export function setPriceMode(m: PriceMode) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* private mode: the choice lasts until the page closes */
    memo = m;
  }
  window.dispatchEvent(new Event(EVENT));
}
let memo: PriceMode | null = null;

export function usePriceMode(): PriceMode {
  return useSyncExternalStore(subscribe, () => memo ?? read(), () => "stay");
}
