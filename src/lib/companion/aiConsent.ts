/**
 * «رفيق السفر» — the traveller's «موافق» before anything is sent to an AI
 * service (Apple 5.1.2(i), design §7.4), kept on this device. One key per
 * kind of data sent, so a «yes» covers only what its card said:
 *  - `sfr-ai-consent`: the budget's daily spending (city, style, currency).
 *  - `sfr-ai-consent-text`: a typed request (the words typed, nothing else).
 */

export const CONSENT_BUDGET = "sfr-ai-consent";
export const CONSENT_TEXT = "sfr-ai-consent-text";

export type Consent = "yes" | "no" | "";

export function readConsent(key: string): Consent {
  try {
    const v = window.localStorage.getItem(key);
    return v === "yes" || v === "no" ? v : "";
  } catch {
    return "";
  }
}

const listeners = new Set<() => void>();

/** For `useSyncExternalStore`: told whenever any answer changes. */
export function subscribeConsent(on: () => void) {
  listeners.add(on);
  return () => {
    listeners.delete(on);
  };
}

export function writeConsent(key: string, v: "yes" | "no") {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    /* private mode: asked again next time */
  }
  listeners.forEach((l) => l());
}
