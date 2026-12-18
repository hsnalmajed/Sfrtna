/**
 * Anonymous counts for the owner's weekly report «لوحة سفرتنا» (owner, 23 Oct).
 * The browser sends a few words about an event — never who, never an address —
 * and the server adds one to each (kind, key) for the day.
 */
export const STAT_KINDS = [
  "visit", // web|app
  "platform", // web|ios|android (control centre, 18 Dec)
  "device", // mobile|desktop
  "source", // utm_source, else referrer host, else "direct"
  "lang", // ar|en
  "page", // page type of the visit's first page
  "search", // flight|hotel|discover|multicity|flight_hotel…
  "dest", // destination code or city
  "origin", // origin code
  "hotel", // named hotel
  "hotel_city", // hotel search city
  "partner", // partner clicked
  "partner_page", // where the click happened (results, city page…)
  // «رفيق السفر» (design §7.7): how far conversations go.
  "companion_start", // the service chosen (tile, typed request, follow-up)
  "companion_step", // intent.slot answered
  "companion_handoff", // intent whose results page was opened / answer shown
  "companion_followup", // from>to: a next step taken
  "companion_ai", // a typed request read by the AI: service, place, none, busy, off, error, declined
  // The journey (owner 15 Dec): what comes after a booking.
  "companion_next", // offered.<tool> / took.<tool>: «التالي لرحلتك»
  "companion_booked", // yes.<tool> / notyet.<tool>: «حجزت؟»
  "companion_finish", // services done when he said «انتهيت» (finishKey)
  "companion_resume", // fab / pill / welcome: back to a kept trip
] as const;
export type StatKind = (typeof STAT_KINDS)[number];

/** A companion key as the cleaner keeps it: «:» and «>» (not kept) become «.» and «-». */
export function companionKey(key: string): string {
  return key.replace(/:/g, ".").replace(/>/g, "-");
}

/** Services done when he said «انتهيت»: 0–8 each, then one row. */
export function finishKey(done: number): string {
  return done >= 9 ? "9 or more" : String(Math.max(0, Math.floor(done)));
}

/** Keys are short plain words: letters, digits, space, - _ . and Arabic. */
export function cleanStatKey(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} ._-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}
