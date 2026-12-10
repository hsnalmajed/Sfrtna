/**
 * «رفيق السفر» — a typed request read on the device (design §6 row 14,
 * phase 3). Nothing leaves the phone: the words for each service (Arabic,
 * Gulf spellings, English) and the names of our cities, countries and months
 * are matched here, and the request opens that service with what was found
 * already answered. What is not understood is said plainly and the tiles
 * stay. The AI reader joins in phase 4, behind the consent card and its caps.
 *
 * Pure: the city and country names come in through `Lexicon`.
 */

import { answer, startState } from "./scenarios.ts";
import type { TripPlaces } from "./followups.ts";
import type { CityRefAnswer, CompanionState, Intent } from "./types.ts";

export interface Lexicon {
  /** Our cities, each with every way it is written (Arabic, English). */
  cities: { ref: CityRefAnswer; names: string[] }[];
  /** Countries, each with every way it is written. */
  countries: { code: string; label: string; names: string[] }[];
}

/** Letters compared the way people type them: no marks, one alef, ى = ي, ة = ه, lower case. */
export function plain(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;
}

/** Is any of these words (already plain) in the text — as a whole word or a word's start («فنادق», «بالفندق»)? */
function has(t: string, words: string[]): boolean {
  return words.some((w) => t.includes(` ${w}`) || t.includes(` ب${w}`) || t.includes(` و${w}`) || t.includes(` ال${w}`) || t.includes(` لل${w}`));
}

const W = {
  visa: ["تاشيره", "تاشيرات", "فيزا", "الفيزا", "visa", "visas"],
  currency: ["عمله", "عملات", "صرف", "سعر الصرف", "تحويل عمله", "currency", "exchange"],
  seasons: ["موسم", "مواسم", "افضل وقت", "متي اسافر", "وقت السفر", "الطقس", "الجو", "season", "seasons", "weather", "best time"],
  plan: ["خطه", "خطط", "جدول", "برنامج سياحي", "برنامج", "itinerary", "plan"],
  activities: ["انشطه", "نشاطات", "نشاط", "فعاليات", "جولات", "جوله", "رحلات بحريه", "تذاكر دخول", "activities", "activity", "tours", "tour", "tickets"],
  services: ["توصيل", "استقبال", "ليموزين", "تاكسي المطار", "transfer", "transfers", "pickup"],
  suggest: ["اقترح", "اقتراح", "اقترحي", "وين اسافر", "وين اروح", "فين اسافر", "suggest", "where to go", "recommend"],
  budget: ["ميزانيه", "كم تكلف", "كم يكلف", "تكلفه", "تكاليف", "budget", "cost", "how much"],
  hotel: ["فندق", "فنادق", "سكن", "اقامه", "شقق فندقيه", "منتجع", "hotel", "hotels", "stay", "resort"],
  flight: ["طيران", "طياره", "رحله طيران", "تذكره", "تذاكر", "حجز طيران", "flight", "flights", "fly", "ticket", "tickets", "airfare"],
};
const plainWords = Object.fromEntries(Object.entries(W).map(([k, list]) => [k, list.map((w) => plain(w).trim())])) as Record<keyof typeof W, string[]>;

/** Month names as written in the Gulf, the Levant and English (index = month − 1). */
const MONTHS: string[][] = [
  ["يناير", "كانون الثاني", "january", "jan"],
  ["فبراير", "شباط", "february", "feb"],
  ["مارس", "اذار", "march"],
  ["ابريل", "نيسان", "april", "apr"],
  ["مايو", "ايار", "may"],
  ["يونيو", "حزيران", "june", "jun"],
  ["يوليو", "تموز", "july", "jul"],
  ["اغسطس", "اب", "august", "aug"],
  ["سبتمبر", "ايلول", "september", "sep", "sept"],
  ["اكتوبر", "تشرين الاول", "october", "oct"],
  ["نوفمبر", "تشرين الثاني", "november", "nov"],
  ["ديسمبر", "كانون الاول", "december", "dec"],
].map((list) => list.map((w) => plain(w).trim()));

/** The service a request names, most specific first; null when none. */
export function intentOf(text: string): Intent | null {
  const t = plain(text);
  const w = plainWords;
  const hotel = has(t, w.hotel);
  const suggest = has(t, w.suggest);
  if (has(t, w.visa)) return "visa";
  if (has(t, w.currency)) return "currency";
  if (has(t, w.budget)) return "budget";
  if (suggest && hotel) return "suggestHotel";
  if (has(t, w.seasons)) return "seasons";
  if (has(t, w.plan)) return "plan";
  if (has(t, w.services)) return "services";
  // «تذاكر» is a flight ticket unless the request names an activity («تذاكر دخول», «جولات»).
  if (has(t, w.activities) && !has(t, ["طيران", "flight", "flights"])) return "activities";
  if (suggest) return "suggest";
  const flight = has(t, w.flight);
  if (flight && hotel) return "combo";
  if (hotel) return "hotels";
  if (flight) return "flights";
  return null;
}

/**
 * Every service a request names, in the order a trip needs them (v2: «هل
 * أحتاج تأشيرة؟ ومتى أفضل وقت؟» = visa + seasons). Same words as `intentOf`;
 * flight + hotel together stay one service (combo).
 */
export function intentsOf(text: string): Intent[] {
  const t = plain(text);
  const w = plainWords;
  const hotel = has(t, w.hotel);
  const suggest = has(t, w.suggest);
  const flight = has(t, w.flight);
  const activity = has(t, w.activities) && !has(t, ["طيران", "flight", "flights"]);
  const out: Intent[] = [];
  if (suggest && hotel) out.push("suggestHotel");
  else if (suggest) out.push("suggest");
  else if (flight && hotel) out.push("combo");
  else if (flight && !activity) out.push("flights");
  else if (hotel) out.push("hotels");
  if (has(t, w.visa)) out.push("visa");
  if (has(t, w.plan)) out.push("plan");
  if (activity) out.push("activities");
  if (has(t, w.services)) out.push("services");
  if (has(t, w.seasons)) out.push("seasons");
  if (has(t, w.currency)) out.push("currency");
  if (has(t, w.budget)) out.push("budget");
  return out.slice(0, 3);
}

/** The city (else the country) a request names, by the longest name found. */
export function placeIn(text: string, lex: Lexicon): { city: CityRefAnswer | null; country: { code: string; label: string } | null } {
  const t = plain(text);
  const city = longest(t, lex.cities, (c) => c.names)?.ref ?? null;
  const c = city ? null : longest(t, lex.countries, (x) => x.names);
  return { city, country: c ? { code: c.code, label: c.label } : null };
}

/** The longest place name in the text (so «المدينة المنورة» wins over «المدينة»). */
function longest<T>(t: string, items: T[], names: (x: T) => string[]): T | null {
  let best: { item: T; len: number } | null = null;
  for (const item of items) {
    for (const n of names(item)) {
      const p = plain(n).trim();
      if (p.length < 3) continue;
      if ((t.includes(` ${p} `) || t.includes(` ل${p} `) || t.includes(` ب${p} `) || t.includes(` في${p} `)) && (!best || p.length > best.len)) best = { item, len: p.length };
    }
  }
  return best?.item ?? null;
}

export function monthOf(text: string): number | null {
  const t = plain(text);
  for (let i = 0; i < 12; i++) if (MONTHS[i].some((m) => t.includes(` ${m} `) || t.includes(` في${m} `))) return i + 1;
  return null;
}

export type Reading =
  /** A service was found: the conversation to open (what was found already answered). */
  | { kind: "service"; state: CompanionState }
  /** Only a place: the services for it are offered. */
  | { kind: "place"; city: CityRefAnswer }
  | { kind: "none" };

/** What a typed request asks for. */
export function understandLocal(text: string, lex: Lexicon, places: TripPlaces): Reading {
  const t = plain(text);
  if (t.trim().length < 2) return { kind: "none" };
  const intent = intentOf(text);
  const city = longest(t, lex.cities, (c) => c.names)?.ref ?? null;
  const country = city ? null : longest(t, lex.countries, (c) => c.names);
  if (!intent) return city ? { kind: "place", city } : { kind: "none" };
  let s = startState(intent);
  const give = (slot: keyof CompanionState["slots"], value: unknown) => {
    if (value) s = answer(s, slot, value as never);
  };
  const airport = city ? places.airportOfCity(city) : null;
  switch (intent) {
    case "flights":
    case "combo":
      give("destination", airport);
      break;
    case "budget":
      if (airport) {
        give("target", "place");
        give("destination", airport);
      }
      break;
    case "hotels":
    case "suggestHotel":
      if (city) give("city", places.hotelCity(city));
      break;
    case "plan":
    case "activities":
    case "services":
      give("cityRef", city);
      break;
    case "visa": {
      const code = city?.country ?? country?.code;
      if (code) give("country", { code, label: places.countryLabel(code) });
      break;
    }
    case "seasons":
      give("month", monthOf(text));
      break;
  }
  return { kind: "service", state: s };
}
