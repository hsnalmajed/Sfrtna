"use client";

import ShareButton from "@/components/ShareButton";
import FlightRecovery, { useFallbackFares, type FallbackAnswer, type FallbackFlight, type FallbackRoute } from "@/components/FallbackFlights";
import FlightSellersSheet from "@/components/FlightSellersSheet";
import { googleFlightsUrl } from "@/lib/suppliers";
import { routeSellers, sellerRouter } from "@/lib/flightSellers";
import { joinSellers, type SellerRow } from "@/lib/sellerList";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import type { Dictionary } from "@/lib/dictionaries";
import { findAirport } from "@/lib/airports";
import { widgetLacksRoute } from "@/lib/widgetGaps";
import { countLabel } from "@/lib/format";
import Icon from "@/components/ui/Icon";
import FilterPill, { FILTER_ROW } from "@/components/ui/FilterPill";
import { lastSearchContext, track } from "@/lib/analytics";

/**
 * The flight results, held to the traveller's budget — drawn as our own
 * cards, from the live search's own data.
 *
 * The partner widget still runs the search (every fare, airline and time on
 * these cards is read from what it found) and still takes the booking: our
 * "Book this flight" presses that same flight's button in the widget, so
 * its offers open and the booking carries our marker. What changes is what
 * the traveller sees, in the order they read it:
 *
 *   1. one flight picked for them within the budget — the widget's own
 *      "best" if it fits, otherwise the cheapest that does — as one card:
 *      the airline, each way with its times, airports, length and stops, and
 *      beside it the total, one booking button, and a quiet box for the
 *      flights over budget (how many, and from how much more);
 *   2. along its foot, the other flights within the budget, with their
 *      count. Opened, they line up under the pick, cheapest first, each
 *      with its difference from the pick;
 *   3. when nothing fits, the page says what flights there start at, and the
 *      over-budget flights are one tap away, each saying by how much.
 *
 * Gold is for the pick and the booking button; everything else is navy on
 * white, so nothing competes with the answer. Nothing is shown that the
 * search did not give us — no ratings, no meals.
 *
 * Markers read in the widget's shadow root (checked on sfrtna.com, 28 Sep 2026):
 *
 *   card          [class*="FlightCard-module__card___"]  (data-testid flight-card-…)
 *   book button   [class*="FlightCard-module__cardLeftButton"]  (::after is a hover overlay)
 *   airlines      [class*="FlightCard-module__cardTop___"] [class*="AirCompany-module__cardAirCompany___"]
 *                 → name as text, or in [class*="Tooltip-module__text"] when several share a card
 *   one leg       [class*="Flight-module__cardFlight___"]
 *   leg ends      [class*="cardFlightInfo"] → cardFlightTime, cardFlightCity, cardFlightDay, cardFlightAirport
 *   duration      [class*="cardFlightTravelTime"]  → "رحلة مباشرةمدة الرحلة: 4س 10دقيقة"
 *   a stop        [class*="cardFlightTravelLineTransfer"] → airportCode + "15س 15م transfer"
 *   price         [data-testid^="flight-card-price-"]
 *   baggage       [class*="cardLeftBaggageLeftPc"]  → "+481" when extra
 *   tags          [class*="cardBadges"]             → "الاختيار الأمثل"
 *   searching     [class*="SearchProgressbar"]
 *   more button   [class*="TicketsWidget-module__moreTickets"]
 */

const STYLE_ID = "sfr-guide-style";

function css(bookLabel: string): string {
  const label = bookLabel.replace(/["\\]/g, "");
  return `
[class*="DirectFlights-module__root"]{display:none !important}
/* Its nearby-dates strip: prices there are not the live ones. */
[class*="FlightMatrix"]{display:none !important}
/* "Book this flight" instead of the widget's "Select ticket", where its own
   cards are shown (no budget, or another currency). */
[class*="FlightCard-module__cardLeftButton"] > span{display:none !important}
[class*="FlightCard-module__cardLeftButton"]::after{content:"${label}" !important;position:static !important;opacity:1 !important;background:none !important;width:auto !important;height:auto !important;inset:auto !important;font-family:inherit;font-weight:800}
/* With a budget, our cards above are the list; the widget's stay hidden
   (still there, so their buttons open the offers). */
:host([data-sfr-filter]) [class*="FlightCard-module__card___"],
:host([data-sfr-filter]) [class*="TicketsWidget-module__moreTickets"],
:host([data-sfr-filter]) [class*="FlightFilters-module__filerContainer"],
:host([data-sfr-filter]) [class*="FlightFiltersMobileMenu-module__root"]{display:none !important}
:host([data-sfr-filter]) [class*="TicketsWidget-module__wrapper"]{grid-column:1 / -1 !important}
/* With a budget, our page is the list: the widget's own results, its
   placeholders and its progress bar stay hidden (still running, so its
   buttons open the offers). Our search bar sits at the top instead. */
:host([data-sfr-own]) [class*="TicketsWidget-module__root"]{display:none !important}
`;
}

/** "1,250 SAR" — Western digits, like the rest of the site's prices. */
function moneyIn(currency: string, n: number): string {
  return `${Math.round(Math.abs(n)).toLocaleString("en-US")} ${currency}`;
}

const TAG_BEST = /الأمثل|best/i;

const CURRENCY_MARKS: [RegExp, string][] = [
  [/ر\.س|SAR/, "SAR"],
  [/د\.إ|AED/, "AED"],
  [/د\.ك|KWD/, "KWD"],
  [/ر\.ق|QAR/, "QAR"],
  [/د\.ب|BHD/, "BHD"],
  [/ر\.ع|OMR/, "OMR"],
  [/US\$|\$|USD/, "USD"],
  [/€|EUR/, "EUR"],
  [/£|GBP/, "GBP"],
];
function currencyOf(text: string): string | null {
  for (const [re, code] of CURRENCY_MARKS) if (re.test(text)) return code;
  return null;
}
function western(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
/**
 * The widget runs in Arabic, so the times, days and waits it prints are
 * Arabic. On the English pages they are put into English here: "01:25 م" →
 * "1:25 PM", "17 نوفمبر, ثلاثاء" → "Tue, 17 Nov", "15س 15م" → "15h 15m"
 * (English page showed Arabic inside its cards, 13 Oct).
 */
const AR_MONTHS: Record<string, string> = {
  يناير: "Jan", فبراير: "Feb", مارس: "Mar", أبريل: "Apr", ابريل: "Apr", مايو: "May", يونيو: "Jun",
  يوليو: "Jul", أغسطس: "Aug", اغسطس: "Aug", سبتمبر: "Sep", أكتوبر: "Oct", اكتوبر: "Oct", نوفمبر: "Nov", ديسمبر: "Dec",
};
const AR_DAYS: [RegExp, string][] = [
  [/(ال)?سبت/, "Sat"], [/(ال)?أحد|(ال)?احد/, "Sun"], [/(ال)?اثنين|(ال)?إثنين/, "Mon"], [/(ال)?ثلاثاء/, "Tue"],
  [/(ال)?أربعاء|(ال)?اربعاء/, "Wed"], [/(ال)?خميس/, "Thu"], [/(ال)?جمعة/, "Fri"],
];
function enTime(text: string): string {
  const s = western(text).trim();
  const m = s.match(/(\d{1,2}):(\d{2})\s*([صم])?/);
  if (!m) return s;
  const h = Number(m[1]);
  return m[3] ? `${h}:${m[2]} ${m[3] === "ص" ? "AM" : "PM"}` : `${m[1]}:${m[2]}`;
}
function enDay(text: string): string {
  const s = western(text);
  const day = s.match(/\d{1,2}/)?.[0];
  const mon = Object.keys(AR_MONTHS).find((k) => s.includes(k));
  const wd = AR_DAYS.find(([re]) => re.test(s))?.[1];
  if (!day || !mon) return s;
  return `${wd ? `${wd}, ` : ""}${day} ${AR_MONTHS[mon]}`;
}
function enSpan(text: string): string {
  return western(text)
    .replace(/(\d+)\s*(?:يوم|أيام|ايام)/g, "$1d")
    .replace(/(\d+)\s*س/g, "$1h")
    .replace(/(\d+)\s*(?:دقيقة|دقائق|د|م)(?![a-z])/g, "$1m")
    .replace(/\s+/g, " ")
    .trim();
}

function amountOf(text: string): number | null {
  const n = Number(western(text).replace(/[^\d.,]/g, "").replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}
function clean(el: Element | null | undefined): string {
  return (el?.textContent || "").replace(/[\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
}


interface Stop {
  city: string;
  wait: string;
  /** The wait in minutes (0 when unreadable). */
  waitMin: number;
}
interface Leg {
  depTime: string;
  depCode: string;
  depCity: string;
  depDay: string;
  arrTime: string;
  arrCode: string;
  arrCity: string;
  /** Days later than it left: "+1" on the arrival time. */
  plusDays: number;
  duration: string;
  minutes: number;
  stops: Stop[];
  /** Local departure / arrival hour, 0–24 (-1 when unreadable). */
  depHour: number;
  arrHour: number;
}
interface Flight {
  id: string;
  /** The fare as found, without an added bag — what the budget is held to. */
  price: number;
  airlines: string[];
  logos: string[];
  legs: Leg[];
  /** Average length of its flights, in minutes. */
  avgMinutes: number;
  /** Most stops on any one way. */
  maxStops: number;
  /** "in": the fare includes a checked bag; "extra": one can be added. */
  bag: "in" | "extra" | null;
  /** What adding the bag costs, as the widget prices it. */
  bagExtra: number | null;
  /** "1×23 كجم". */
  bagAllowance: string;
  /** The traveller added the bag here; `total` is then the widget's own new fare. */
  bagOn: boolean;
  total: number;
  best: boolean;
  /** The widget's notes on this flight: overnight stop, long stop, airport change… */
  warnings: string[];
  /**
   * Second source only (Google Flights): where «احجز» goes, and whether the
   * fare is for the round trip while only the way out is drawn.
   */
  href?: string;
  roundTripFare?: boolean;
  /**
   * Every seller and its live price for the party, cheapest first (owner
   * 2 Dec: «the customer chooses freely, commission or not»). `ours`: the
   * button goes through our programme with that company.
   */
  sellers?: SellerRow[];
}

/** A booking site in the live search, with its cheapest fare. */
interface Agency {
  name: string;
  price: number | null;
}

interface State {
  searching: boolean;
  settled: boolean;
  /** With a budget in the widget's currency, we draw the cards. */
  filtering: boolean;
  comparable: boolean;
  total: number;
  /** Within the budget, cheapest first. */
  fits: Flight[];
  /** Over the budget, cheapest first. */
  over: Flight[];
  hasMore: boolean;
  /** Every booking site selling flights in this search. */
  agencies: Agency[];
}

const EMPTY: State = {
  searching: true,
  settled: false,
  filtering: false,
  comparable: true,
  total: 0,
  fits: [],
  over: [],
  hasMore: false,
  agencies: [],
};

/**
 * Cards where the traveller added a bag through our switch, with the fare
 * they had before it. The widget then shows the fare with the bag; we keep
 * holding the flight to the budget by the fare without it.
 */
const bagBase = new Map<string, number>();

/**
 * The companion's feed (owner 17 Dec): what this page found, sent to the
 * conversation that opened it unseen (`embed=1&feed=1`, the layout's first
 * script marks it `html.embed-feed`). Types shared with
 * src/components/companion2/FlightCards.tsx.
 */
export const FEED_SRC = "sfr-flights";
export const FEED_ASK = "sfr-flights-ask";
export type FeedFlight = Flight;
export interface FeedOffer {
  name: string;
  price: number | null;
  href: string;
}
export interface FeedList {
  src: typeof FEED_SRC;
  kind: "list";
  searching: boolean;
  /** Every source has answered: the list is final. */
  done: boolean;
  /** Fares in the traveller's currency: the cards can be drawn. */
  filtering: boolean;
  total: number;
  currency: string;
  budget: number;
  travelers: number;
  /** Within the budget and the preferences, cheapest first (the first 40). */
  fits: FeedFlight[];
  fitsCount: number;
  best: string | null;
  cheapest: string | null;
  fastest: string | null;
  overCount: number;
  overFrom: number | null;
}
export interface FeedOffers {
  src: typeof FEED_SRC;
  kind: "offers";
  id: string;
  offers: FeedOffer[];
}
export interface FeedAsk {
  src: typeof FEED_ASK;
  kind: "offers";
  ids: string[];
}

function feedOn(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("embed-feed") && window.parent !== window;
}

const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * One flight's booking sites, as the partner's own offers window lists them:
 * its «شراء» links (the partner's redirect, our marker on it) and prices.
 * The window is opened through the card's own button, read, then closed.
 */
async function readOffers(id: string): Promise<FeedOffer[]> {
  const modalRoot = () => document.getElementById("tpwl-modals")?.shadowRoot ?? null;
  const closeModal = () => (modalRoot()?.querySelector('[class*="TicketDetail-module__close"]') as HTMLElement | null)?.click();
  closeModal();
  await pause(150);
  const button = cardById(id)?.querySelector('[class*="FlightCard-module__cardLeftButton"]') as HTMLElement | null;
  if (!button) return [];
  button.click();
  const links = () => [...(modalRoot()?.querySelectorAll<HTMLAnchorElement>('[class*="TicketProposals-module__list"] a[href]') ?? [])];
  let found = links();
  for (let n = 0; n < 40 && !found.length; n++) {
    await pause(200);
    found = links();
  }
  // «N عروض إضافية»: every seller, not only the first three.
  const more = modalRoot()?.querySelector('[class*="TicketProposals-module__more"]') as HTMLElement | null;
  if (found.length && more) {
    more.click();
    await pause(500);
    found = links();
  }
  const list = modalRoot()?.querySelector('[class*="TicketProposals-module__list"]');
  const seen = new Set<string>();
  const offers: FeedOffer[] = [];
  for (const a of found) {
    let row: Element = a;
    while (row.parentElement && row.parentElement !== list) row = row.parentElement;
    let name = "";
    try {
      name = new URL(a.href).searchParams.get("gate_name") ?? "";
    } catch {
      name = "";
    }
    const text = western(clean(row));
    const m = text.match(/\d[\d\s  ,.]*/);
    const price = m ? amountOf(m[0]) : null;
    name = name || text.replace(/[\d\s  ,.]+/g, " ").replace(/شراء|buy/gi, "").trim().slice(0, 40);
    if (!name || seen.has(name) || !/^https:\/\//.test(a.href)) continue;
    seen.add(name);
    offers.push({ name, price, href: a.href });
  }
  closeModal();
  return offers.sort((x, y) => (x.price ?? Infinity) - (y.price ?? Infinity));
}

/** One read at a time: the partner has one offers window. */
let offersQueue: Promise<unknown> = Promise.resolve();
let offersReading = 0;

/** The same, on the visible page: the partner's window stays unseen while it is read. */
function readOffersQuietly(id: string): Promise<FeedOffer[]> {
  offersReading++;
  document.documentElement.classList.add("sfr-reading-offers");
  const job = offersQueue.then(() => readOffers(id)).catch((): FeedOffer[] => []);
  offersQueue = job.then(async () => {
    // Its closing animation, then visible again for whoever opens it himself.
    await pause(300);
    if (--offersReading === 0) document.documentElement.classList.remove("sfr-reading-offers");
  });
  return job;
}

function ticketsRoot(): ShadowRoot | null {
  return document.getElementById("tpwl-tickets")?.shadowRoot ?? null;
}
function cardById(id: string): Element | null {
  return ticketsRoot()?.querySelector(`[data-testid="${CSS.escape(id)}"]`) ?? null;
}
/** "4س 25دقيقة" / "1يوم 3س" / "1d 3h 25m" → minutes. */
function minutesOf(text: string): number {
  const s = western(text);
  const d = s.match(/(\d+)\s*(?:يوم|أيام|ايام|d)/i);
  const h = s.match(/(\d+)\s*(?:س|h)/i);
  // "40م" / "40د" / "40m": minutes (a duration, never a clock time here).
  const m = s.match(/(\d+)\s*(?:دقيقة|دقائق|د|م|m)(?![a-z])/i);
  return (d ? Number(d[1]) * 1440 : 0) + (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
}

/** "03:45 م" / "3:45 PM" / "15:45" → 15.75; -1 when there is no time. */
function hourOf(text: string): number {
  const s = western(text);
  const m = s.match(/(\d{1,2}):(\d{2})\s*(ص|م|AM|PM|am|pm)?/);
  if (!m) return -1;
  let h = Number(m[1]) % 12;
  const pm = m[3] === "م" || /pm/i.test(m[3] ?? "");
  const marked = Boolean(m[3]);
  if (!marked) h = Number(m[1]);
  else if (pm) h += 12;
  return h + Number(m[2]) / 60;
}

/** The widget's own words for a change of airport between two flights. */
const SELF_TRANSFER = /تغيير\s*(?:في\s*)?المطار|تغيير\s*مطار|نقل\s*ذاتي|إعادة\s*تسجيل|self.?transfer|airport\s*change|change\s*of\s*airport|re-?check/i;
const NIGHT_STOP = /أثناء\s*الليل|ليلة|overnight|night/i;
/** A layover longer than this is "long" (owner, 20 Oct: up to 4 hours). */
const LONG_STOP_MIN = 240;

type Stops = "0" | "1" | "2";
type Feature = "noNight" | "noLong" | "noSelf" | "bag";
type Slot = "0" | "1" | "2" | "3";
interface Filters {
  stops: Stops[];
  features: Feature[];
  out: Slot[];
  back: Slot[];
  airlines: string[];
  sites: string[];
}
const NO_FILTERS: Filters = { stops: [], features: [], out: [], back: [], airlines: [], sites: [] };
type Facet = keyof Filters;

const slotOf = (h: number): Slot | null => (h < 0 ? null : (String(Math.min(3, Math.floor(h / 6))) as Slot));
/**
 * A flight "at night" is one in the air between 1 and 5 in the morning
 * (local times as printed), or one with an overnight stop — what travellers
 * mean by a night flight. Landing at 00:30 is not one.
 */
function inAirAtNight(l: Leg): boolean {
  if (l.depHour < 0 || l.arrHour < 0) return false;
  let end = l.arrHour + 24 * l.plusDays;
  if (end < l.depHour) end += 24;
  return [1, 25].some((w) => l.depHour < w + 4 && end > w);
}
/**
 * «الأفضل» is ours, not the partner's tag (owner, 20 Nov 2026: Saudia via
 * Jeddah, 9 h 25, was «best» over a 3 h 55 non-stop costing 664 more — «غير
 * صحيحة»). Each flight costs its fare plus the traveller's time: every hour
 * on the way is worth HOUR_VALUE per traveller (100 SAR, owner 20 Nov), and
 * a night in the air or at a stop, a stop over 4 h, or a change of airport
 * count as extra hours. The lowest total is «الأفضل».
 */
const HOUR_VALUE: Record<string, number> = {
  // 100 SAR in each currency (Gulf ones are pegged; the rest rounded).
  SAR: 100, AED: 98, QAR: 97, OMR: 10.3, BHD: 10, KWD: 8.2, USD: 26.7, EUR: 25,
  GBP: 21, JOD: 19, EGP: 1300, TRY: 1100, MYR: 120, IDR: 430000, INR: 2300,
  PKR: 7400, THB: 900, LKR: 8000, MAD: 250, GEL: 72, AZN: 45,
};
const NIGHT_HOURS = 2;
const LONG_STOP_HOURS = 2;
const SELF_TRANSFER_HOURS = 4;
function tripMinutes(f: Flight): number {
  const sum = f.legs.reduce((s, l) => s + (l.minutes > 0 ? l.minutes : 0), 0);
  return sum || f.avgMinutes * Math.max(1, f.legs.length);
}
function weighedHours(f: Flight): number {
  const x = flightFacts(f);
  return (
    tripMinutes(f) / 60 +
    (x.night ? NIGHT_HOURS : 0) +
    (x.long ? LONG_STOP_HOURS : 0) +
    (x.self ? SELF_TRANSFER_HOURS : 0)
  );
}
/** «الأفضل» among `fits` (cheapest first): lowest fare + time, ties to the cheaper. */
function pickBest(fits: Flight[], travelers: number, currency: string): Flight | null {
  if (!fits.length) return null;
  const n = Math.max(1, travelers);
  // A currency we hold no value for: an hour = 5 % of the cheapest fare a head.
  const hour = HOUR_VALUE[currency.toUpperCase()] ?? (fits[0].price / n) * 0.05;
  let best = fits[0];
  let bestCost = Infinity;
  for (const f of fits) {
    const cost = f.price + hour * n * weighedHours(f);
    if (cost < bestCost - 0.5 || (Math.abs(cost - bestCost) <= 0.5 && f.price < best.price)) {
      best = f;
      bestCost = cost;
    }
  }
  return best;
}
const factsCache = new WeakMap<Flight, ReturnType<typeof readFacts>>();
function flightFacts(f: Flight) {
  let x = factsCache.get(f);
  if (!x) factsCache.set(f, (x = readFacts(f)));
  return x;
}
function readFacts(f: Flight) {
  return {
    stops: (f.maxStops >= 2 ? "2" : String(f.maxStops)) as Stops,
    night: f.legs.some(inAirAtNight) || f.warnings.some((w) => NIGHT_STOP.test(w)),
    long: f.legs.some((l) => l.stops.some((s) => s.waitMin > LONG_STOP_MIN)),
    self: f.warnings.some((w) => SELF_TRANSFER.test(w)),
    bag: f.bag === "in" || f.bagOn,
    out: slotOf(f.legs[0]?.depHour ?? -1),
    back: f.legs.length === 2 ? slotOf(f.legs[1].depHour) : null,
  };
}
/** Does this flight pass every filter (but `skip`, for that filter's own counts)? */
function passes(f: Flight, fl: Filters, skip?: Facet): boolean {
  const x = flightFacts(f);
  if (skip !== "stops" && fl.stops.length && !fl.stops.includes(x.stops)) return false;
  if (skip !== "features") {
    if (fl.features.includes("noNight") && x.night) return false;
    if (fl.features.includes("noLong") && x.long) return false;
    if (fl.features.includes("noSelf") && x.self) return false;
    if (fl.features.includes("bag") && !x.bag) return false;
  }
  if (skip !== "out" && fl.out.length && !(x.out && fl.out.includes(x.out))) return false;
  if (skip !== "back" && fl.back.length && !(x.back && fl.back.includes(x.back))) return false;
  if (skip !== "airlines" && fl.airlines.length && !f.airlines.some((a) => fl.airlines.includes(a))) return false;
  // Booking sites are applied by the widget itself (it knows which site
  // sells which flight), so every flight it still shows passes here.
  return true;
}

type Tab = "best" | "cheapest" | "fastest";
type Sort = "cheapest" | "fastest";

export default function FlightResultsGuide({
  locale,
  budget,
  currency,
  travelers,
  cityName,
  editHref,
  directOnly = false,
  bagIncluded = false,
  onPicked,
  route,
  initialOut = [],
  noPartner = false,
}: {
  /**
   * iPhone app, tracking not allowed (owner 2 Dec 2026: a friend saw sites
   * only while the owner beside him saw flights): the partner's search is
   * never loaded, so the same tabs, filters and cards are drawn from OUR
   * server's live fares straight away — no 12 s wait, no partner code.
   */
  noPartner?: boolean;
  /** Departure slots chosen on the search form ("1,2"): the results open filtered. */
  initialOut?: string[];
  locale: Locale;
  /** The flight budget for the whole party; 0 when none was given. */
  budget: number;
  currency: string;
  travelers: number;
  cityName: string;
  /** Back to the search form, filled in. */
  editHref: string;
  /** Preferences from the search form: held to on the pick and the lists. */
  directOnly?: boolean;
  bagIncluded?: boolean;
  /** Told the fare the traveller went to book (multi-city keeps the sum). */
  onPicked?: (fare: number) => void;
  /** The trip, for the second source of fares when the partner cannot be reached. */
  route?: FallbackRoute;
}) {
  const t = useDictionary().results;
  const [state, setState] = useState<State>(EMPTY);
  const [tab, setTab] = useState<Tab>("best");
  // The fares come from the flight partner's own search, loaded from its
  // servers. When those cannot be reached (13 Oct: from the owner's network
  // every partner host timed out after 30–40 s), the moving plane would run
  // for ever. After 12 s with nothing loaded, the page says so and offers a
  // retry — never a made-up result.
  const [stalled, setStalled] = useState(noPartner);
  useEffect(() => {
    if (noPartner) return;
    const id = window.setTimeout(() => {
      if (!document.getElementById("tpwl-tickets")?.shadowRoot) {
        setStalled(true);
        // The flight partner did not load: seen in GA4 as a failure.
        track("service_failure", { service: "flight_search", reason: "widget_not_loaded" });
      }
    }, 12_000);
    const watch = window.setInterval(() => {
      if (document.getElementById("tpwl-tickets")?.shadowRoot) {
        setStalled(false);
        window.clearInterval(watch);
      }
    }, 1000);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(watch);
    };
  }, [noPartner]);
  const [showWithin, setShowWithin] = useState(false);
  const [sort, setSort] = useState<Sort>("cheapest");
  const [filters, setFilters] = useState<Filters>(() => ({
    ...NO_FILTERS,
    out: initialOut.filter((x): x is Slot => ["0", "1", "2", "3"].includes(x)),
  }));
  const [limit, setLimit] = useState(10);
  const money = (n: number) => moneyIn(currency, n);
  const dur = (min: number) => {
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    return `${h}${t.durHours} ${String(m).padStart(2, "0")}${t.durMinutes}`;
  };

  // Read the widget's cards every 800ms: it re-draws them whenever it
  // sorts, loads more, or refreshes a fare.
  useEffect(() => {
    const en = locale === "en";
    const cityOf = (code: string) => {
      const a = findAirport(code);
      return a ? (locale === "ar" ? a.cityAr : a.cityEn) : code;
    };
    let lastKey = "";
    let lastChange = Date.now();
    let sawProgress = false;
    let autoLoadedAt = 0;
    let lastSettled = false;
    let flights: Flight[] = [];
    // Reading two hundred cards takes tens of milliseconds; once the search
    // has settled, read again only when the widget has changed something.
    let dirty = true;
    let settledOnce = false;
    let watched: ShadowRoot | null = null;
    const observer = new MutationObserver(() => {
      dirty = true;
    });

    function read(card: Element, shown: number, best: boolean): Flight {
      const id = card.getAttribute("data-testid") || "";
      const top = card.querySelector('[class*="FlightCard-module__cardTop___"]') ?? card;
      const companies = [...top.querySelectorAll('[class*="AirCompany-module__cardAirCompany___"]')];
      const airlines = [
        ...new Set(
          companies
            .map((c) => clean(c.querySelector('[data-role="flight-card-air-company"]')) || clean(c.querySelector('[class*="Tooltip-module__text"]')))
            .filter(Boolean)
        ),
      ];
      const logos = [
        ...new Set(companies.map((c) => c.querySelector("img")?.getAttribute("src") || "").filter(Boolean)),
      ].slice(0, 2);
      const legs = [...card.querySelectorAll('[class*="Flight-module__cardFlight___"]')].map((leg): Leg => {
        const [dep, arr] = [...leg.querySelectorAll('[class*="cardFlightInfo"]')];
        const part = (end: Element | undefined, cls: string) => clean(end?.querySelector(`[class*="${cls}"]`));
        const depDay = part(dep, "cardFlightDay");
        const dayNum = (s: string) => Number(western(s).match(/\d+/)?.[0] ?? NaN);
        const d = dayNum(part(arr, "cardFlightDay")) - dayNum(depDay);
        const plusDays = Number.isFinite(d) ? (d < 0 ? 1 : d) : 0;
        const stops = [...leg.querySelectorAll('[class*="cardFlightTravelLineTransfer"]')].map((s) => {
          const code = clean(s.querySelector('[class*="airportCode"]'));
          const wait = clean(s).replace(code, "").replace(/transfer/i, "").trim();
          return { city: cityOf(code), wait: en ? enSpan(wait) : wait, waitMin: minutesOf(wait) };
        });
        const duration = clean(leg.querySelector('[class*="cardFlightTravelTime"]')).replace(/^.*:\s*/, "");
        return {
          depTime: en ? enTime(part(dep, "cardFlightTime")) : part(dep, "cardFlightTime"),
          depCode: part(dep, "cardFlightAirport"),
          depCity: en ? cityOf(part(dep, "cardFlightAirport")) : part(dep, "cardFlightCity"),
          depDay: en ? enDay(depDay) : depDay,
          arrTime: en ? enTime(part(arr, "cardFlightTime")) : part(arr, "cardFlightTime"),
          arrCode: part(arr, "cardFlightAirport"),
          arrCity: en ? cityOf(part(arr, "cardFlightAirport")) : part(arr, "cardFlightCity"),
          plusDays,
          duration: en ? enSpan(duration) : duration,
          minutes: minutesOf(duration),
          stops,
          depHour: hourOf(part(dep, "cardFlightTime")),
          arrHour: hourOf(part(arr, "cardFlightTime")),
        };
      });

      // Baggage, as the widget prices it: "+308 ر.س" beside its switch
      // when a bag can be added; the allowance in its tooltip.
      const bagBox = card.querySelector('[class*="cardLeftBaggage"]');
      const bagLabel = clean(card.querySelector('[class*="cardLeftBaggageLeftPc"]'));
      const allowance = western(clean(card.querySelector('[class*="cardTooltipBaggageItem"]'))).match(/(\d+)\s*x\s*(\d+)/i);
      const checked = Boolean((bagBox?.querySelector("input") as HTMLInputElement | null)?.checked);
      const base = bagBase.get(id);
      const bagOn = checked && base !== undefined;
      const price = bagOn ? (base as number) : shown;
      const bag: Flight["bag"] = bagOn || bagLabel.includes("+") ? "extra" : /تشمل الأمتعة|baggage included/i.test(bagLabel) ? "in" : null;
      const bagExtra = bagOn ? shown - price : bagLabel.includes("+") ? amountOf(bagLabel.split("+")[1] ?? "") : null;

      const minutes = legs.map((l) => l.minutes).filter((m) => m > 0);
      const warnings = [
        ...card.querySelectorAll('[class*="cardTopRight"] [class*="Tooltip-module__text"]'),
      ].map((w) => clean(w)).filter(Boolean);
      return {
        warnings,
        id,
        price,
        airlines,
        logos,
        legs,
        avgMinutes: minutes.length ? minutes.reduce((a, b) => a + b, 0) / minutes.length : 0,
        maxStops: legs.reduce((m, l) => Math.max(m, l.stops.length), 0),
        bag,
        bagExtra,
        bagAllowance: allowance ? `${allowance[1]}×${allowance[2]} ${locale === "ar" ? "كجم" : "kg"}` : "",
        bagOn,
        total: shown,
        best,
      };
    }

    function pass() {
      const host = document.getElementById("tpwl-tickets");
      const root = host?.shadowRoot;
      if (!host || !root) return;
      if (!root.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = css(t.cardBook);
        root.appendChild(style);
      }
      if (watched !== root) {
        observer.disconnect();
        observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true });
        watched = root;
        dirty = true;
      }
      if (!dirty && settledOnce) return;
      dirty = false;

      const cards = [...root.querySelectorAll('[class*="FlightCard-module__card___"]')];
      const priced = cards.map((card) => {
        const text = card.querySelector('[data-testid^="flight-card-price-"]')?.textContent || "";
        const best = [...card.querySelectorAll('[class*="cardBadges"]')].some((b) => TAG_BEST.test(b.textContent || ""));
        return { card, price: amountOf(text), cur: currencyOf(text), best };
      });
      const widgetCurrency = priced.find((p) => p.cur)?.cur ?? null;
      // Our cards are the list whenever the fares are in the traveller's
      // currency — with a budget or without. Before 13 Oct they were drawn
      // only with a budget, so a search without one never read a single
      // flight and the preferences (direct, bag) were never applied.
      const comparable = widgetCurrency === null || widgetCurrency === currency;
      const filtering = comparable && priced.length > 0;
      if (filtering) host.setAttribute("data-sfr-filter", "");
      else host.removeAttribute("data-sfr-filter");
      // Until a fare shows otherwise, assume the fares are ours to draw.
      if (priced.length === 0 || comparable) host.setAttribute("data-sfr-own", "");
      else host.removeAttribute("data-sfr-own");

      const searching = Boolean(root.querySelector('[class*="SearchProgressbar"]'));
      if (searching) sawProgress = true;
      const moreButton = root.querySelector('[class*="TicketsWidget-module__moreTickets"]');
      // The widget shows its ten cheapest first — often all low-cost fares
      // without a bag. Load the rest as soon as it offers them (during the
      // search too), so "best", "fastest", "direct" and "bag included" are
      // chosen from every flight found so far, not from the first ten.
      // Once per batch: clicked again only after the last click has added
      // cards, so a button that does nothing is not pressed in a loop.
      if (filtering && moreButton && priced.length > autoLoadedAt) {
        autoLoadedAt = priced.length;
        ((moreButton.querySelector("button") ?? moreButton) as HTMLElement).click();
      }
      const hasMore = Boolean(moreButton);

      // The booking sites, from the widget's own filter list (opened once so
      // its rows are drawn; the panel itself stays hidden).
      const agencyRoot = root.querySelector('[class*="Agencies-module__root"]');
      if (agencyRoot && !agencyRoot.querySelector("label")) {
        (agencyRoot.querySelector("button") as HTMLElement | null)?.click();
      }
      const agencies: Agency[] = agencyRoot
        ? [...agencyRoot.querySelectorAll("label")]
            .map((l) => {
              const spans = [...l.querySelectorAll("span")].filter((sp) => sp.children.length === 0);
              const priceEl = l.querySelector('[class*="price"]');
              const name = clean(spans.find((sp) => sp !== priceEl) ?? null);
              return { name, price: priceEl ? amountOf(clean(priceEl)) : null };
            })
            .filter((a) => a.name)
            .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
        : [];

      // What decides "still changing": the fares themselves (each card's
      // price, in order) and the search's own state. Cheap to take from the
      // prices alone; the full read of every card below runs only when this
      // changes. Reading two hundred cards every 400 ms, and re-rendering
      // with them, froze the page once a search had finished (6 Oct 2026).
      const prices = priced.map((p) => p.price ?? 0);
      const key = `${searching ? 1 : 0}|${filtering ? 1 : 0}|${hasMore ? 1 : 0}|${prices.join(",")}|${agencies
        .map((a) => `${a.name}:${a.price}`)
        .join(",")}`;
      const changed = key !== lastKey;
      if (changed) {
        lastKey = key;
        lastChange = Date.now();
        flights = filtering
          ? priced.filter((p) => p.price !== null).map((p) => read(p.card, p.price as number, p.best))
          : [];
      }
      const calm = Date.now() - lastChange;
      // Settled: no progress bar and nothing new for a moment — or, should
      // the bar never clear, no new fare for twenty seconds.
      const settled =
        (priced.length > 0 || sawProgress) &&
        ((!searching && calm >= (sawProgress ? 1000 : 4000)) || (priced.length > 0 && calm >= 20000));
      if (settled) settledOnce = true;
      else dirty = true; // keep reading until the search has settled
      if (!changed && settled === lastSettled) return;
      lastSettled = settled;

      // Without a budget every flight "fits": the pick, the tabs and the
      // list work the same, only the budget lines are left out.
      const fits = flights.filter((f) => budget <= 0 || f.price <= budget).sort((a, b) => a.price - b.price);
      const over = budget <= 0 ? [] : flights.filter((f) => f.price > budget).sort((a, b) => a.price - b.price);
      setState({
        searching: searching && !settled,
        filtering,
        comparable,
        total: priced.length,
        fits,
        over,
        hasMore,
        settled,
        agencies,
      });
    }

    pass();
    // Every 400 ms while the search runs, so the answer shows the moment the
    // first fares land; once settled the observer above keeps reads rare.
    const id = window.setInterval(pass, 400);
    return () => {
      window.clearInterval(id);
      observer.disconnect();
    };
  }, [locale, budget, currency, t]);

  // «احجز» (owner 19 Dec): every site that sells the flight, in one sheet —
  // the partner's own offers (read from its window) and the other sellers of
  // the same flight. `offers` null: the partner's are still being read.
  const [sheet, setSheet] = useState<{ flight: Flight; offers: SellerRow[] | null } | null>(null);
  const book = useCallback(
    (f: Flight) => {
      // One seller (or the search page itself): the card's button is its link.
      if (f.href && (f.sellers?.length ?? 0) < 2) {
        onPicked?.(f.price);
        return;
      }
      track("flight_sellers_open", { sellers: f.sellers?.length ?? 0 });
      setSheet({ flight: f, offers: f.href ? [] : null });
      if (f.href) return;
      void readOffersQuietly(f.id).then((list) => {
        const offers = list.flatMap((x): SellerRow[] => (x.price === null ? [] : [{ name: x.name, price: x.price, href: x.href, airline: false, ours: true }]));
        setSheet((s) => (s && s.flight.id === f.id ? { ...s, offers } : s));
      });
    },
    [onPicked]
  );
  /** The partner's own offers window, opened as its own button would. */
  const openPartnerWindow = useCallback(
    (f: Flight) => {
      setSheet(null);
      onPicked?.(f.bagOn ? f.total : f.price);
      void offersQueue.then(() => (cardById(f.id)?.querySelector('[class*="FlightCard-module__cardLeftButton"]') as HTMLElement | null)?.click());
    },
    [onPicked]
  );
  /** Add or remove the bag through the widget's own switch, so its fare is the one booked. */
  const toggleBag = useCallback((f: Flight) => {
    const input = cardById(f.id)?.querySelector('[class*="cardLeftBaggage"] input') as HTMLInputElement | null;
    if (!input) return;
    if (!input.checked) bagBase.set(f.id, f.price);
    else window.setTimeout(() => bagBase.delete(f.id), 4000);
    input.click();
  }, []);
  const loadMore = useCallback(() => {
    const more = ticketsRoot()?.querySelector('[class*="TicketsWidget-module__moreTickets"]');
    ((more?.querySelector("button") ?? more) as HTMLElement | null)?.click();
  }, []);

  // Booking sites and "no change of airport" are the widget's own filters:
  // only it knows which site sells a flight and where a change of airport
  // is. Its (hidden) checkboxes are set to match ours; it then re-draws its
  // cards and the reader above picks up the new list.
  const siteKey = filters.sites.join("|");
  const noSelf = filters.features.includes("noSelf");
  useEffect(() => {
    const want = new Set(siteKey ? siteKey.split("|") : []);
    // One change per second: the widget re-renders its filter after each
    // click, and two clicks in the same moment lose one (seen live 20 Oct).
    // Runs until two quiet checks in a row, or 40 s.
    let quiet = 0;
    let tries = 0;
    const step = (): boolean => {
      const root = ticketsRoot();
      if (!root) return false;
      const agencyRoot = root.querySelector('[class*="Agencies-module__root"]');
      if (want.size && !agencyRoot) return false;
      for (const l of agencyRoot?.querySelectorAll("label") ?? []) {
        const input = l.querySelector("input");
        const name = clean([...l.querySelectorAll("span")].find((sp) => sp.children.length === 0) ?? null);
        if (input && input.checked !== want.has(name)) {
          input.click();
          return false;
        }
      }
      const selfBox = [...root.querySelectorAll("label")].find((l) => /تغييرات في المطار|airport change/i.test(l.textContent || ""));
      const input = selfBox?.querySelector("input");
      if (input && input.checked !== noSelf) {
        input.click();
        return false;
      }
      return true;
    };
    // While a site (or "no change of airport") is chosen, keep checking for
    // as long as the page is open: the widget redraws its filter as the
    // search goes on and can drop a choice (seen live 20 Oct). With none
    // chosen, stop once everything is cleared.
    const keep = want.size > 0 || noSelf;
    const id = window.setInterval(() => {
      quiet = step() ? quiet + 1 : 0;
      if (!keep && (quiet >= 2 || ++tries > 40)) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [siteKey, noSelf]);

  // The second source (Google Flights), when the flight partner did not
  // load or found nothing for the route (Riyadh): its fares go through the
  // same pick, tabs, filters and cards as the partner's — the plain list
  // shown before was what the owner saw on the phone (13 Nov). The partner
  // stays first: should it find flights later, its own are shown.
  // The widget loaded but found NO flight and never settles (3 Dec, RUH→IST:
  // it polled for minutes, the page said «نبحث…» for ever and the fallback
  // never started): after 10 s with no fare, the other sources are asked too.
  const noFaresYet = !noPartner && state.total === 0 && !state.settled;
  useEffect(() => {
    if (!noFaresYet) return;
    const id = window.setTimeout(() => {
      setStalled(true);
      track("service_failure", { service: "flight_search", reason: "no_fares_10s" });
    }, 10_000);
    return () => window.clearTimeout(id);
  }, [noFaresYet]);
  const [fbWanted, setFbWanted] = useState(false);
  // A route the widget has no fares for (Riyadh) asks at once: the 10 s wait
  // above was pure delay there (audit 4 Dec: first price 20–30 s).
  const fbNow = Boolean(route) && (stalled || (state.settled && state.total === 0) || widgetLacksRoute(route));
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fbNow) setFbWanted(true);
  }, [fbNow]);
  // Two questions at once (19 Dec 2026: from Riyadh every «احجز» opened Google
  // Flights, because the sellers were asked for the iPhone app only): the
  // quick fares, drawn as soon as they come, and every seller of every flight,
  // joined to them when they arrive.
  const fbQuick = useFallbackFares(route, fbWanted, currency, locale, directOnly, "fares");
  const fbSellers = useFallbackFares(route, fbWanted, currency, locale, directOnly, "sellers");
  const fbDone = fbQuick !== null && fbSellers !== null;
  const fbEmpty = fbQuick === "none" && fbSellers === "none";
  const fbFlights = useMemo(() => {
    const quick = fbQuick && fbQuick !== "none" ? fbQuick : null;
    const full = fbSellers && fbSellers !== "none" ? fbSellers : null;
    if (!route || (!quick && !full)) return null;
    const trip = { ...route, childrenAges: route.childrenAges ?? [], currency, locale };
    const google = googleFlightsUrl(trip);
    const router = sellerRouter(trip);
    return joinSources(
      quick ? fromFallback(quick, locale, t, quick.url || google, router) : [],
      full ? fromFallback(full, locale, t, full.url || google, router, "sky") : []
    );
  }, [fbQuick, fbSellers, route, locale, t, currency]);
  const fbShown = fbWanted && fbFlights !== null && state.total === 0;
  // Our own fares on screen: the partner's windows («the connection is gone»,
  // when it cannot be reached) must not cover them.
  useEffect(() => {
    if (!fbShown) return;
    document.documentElement.classList.add("sfr-own-fares");
    return () => document.documentElement.classList.remove("sfr-own-fares");
  }, [fbShown]);

  // Every seller for the visitor who ALLOWED tracking too (owner 2 Dec, plan
  // step 1): once the partner's search has settled, Skyscanner's answer for
  // the same trip is asked once. The partner's cards stay as they are (price,
  // bag, «احجز»); each gets the other sellers of that same flight under
  // «كل الأسعار», and the flights the partner lacks are added. Its own daily
  // cap on the server; nothing shown when it has no answer.
  const [mergeWanted, setMergeWanted] = useState(false);
  const mergeNow = Boolean(route) && !noPartner && state.settled && state.filtering && state.total > 0;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mergeNow) setMergeWanted(true);
  }, [mergeNow]);
  const skyAnswer = useFallbackFares(route, mergeWanted, currency, locale, directOnly, "merge");
  const skyExtra = useMemo(() => {
    if (!route || !skyAnswer || skyAnswer === "none") return null;
    const router = sellerRouter({ ...route, childrenAges: route.childrenAges ?? [], currency, locale });
    const byKey = new Map<string, Flight>();
    for (const f of fromFallback(skyAnswer, locale, t, skyAnswer.url || "", router, "sky")) {
      if (!f.sellers?.length) continue;
      const k = sameFlightKey(f);
      const had = byKey.get(k);
      if (!had || f.price < had.price) byKey.set(k, f);
    }
    return byKey;
  }, [skyAnswer, route, locale, t, currency]);
  const siteChosen = filters.sites.length > 0;
  const [merged, mergedCount] = useMemo((): [State, { matched: number; extra: number }] => {
    if (fbShown || !skyExtra || skyExtra.size === 0 || state.total === 0) return [state, { matched: 0, extra: 0 }];
    const seen = new Set<string>();
    const add = (f: Flight): Flight => {
      const k = sameFlightKey(f);
      const sky = skyExtra.get(k);
      if (!sky) return f;
      seen.add(k);
      // The card shows the cheapest site's price (owner 19 Dec) — unless the
      // partner's fare has the bag in it (the other site's may not), or a
      // booking site was chosen.
      const low = sky.sellers?.[0]?.price ?? Infinity;
      return { ...f, sellers: sky.sellers, price: !siteChosen && f.bag !== "in" && !f.bagOn && low < f.price ? low : f.price };
    };
    const own = [...state.fits, ...state.over].map(add);
    // The partner applies a chosen booking site itself; Skyscanner's own
    // flights are left out then, as the partner cannot filter them.
    const extra = siteChosen ? [] : [...skyExtra.entries()].filter(([k]) => !seen.has(k)).map(([, f]) => f);
    const all = [...own, ...extra];
    return [
      {
        ...state,
        total: state.total + extra.length,
        fits: all.filter((f) => budget <= 0 || f.price <= budget).sort((x, y) => x.price - y.price),
        over: budget <= 0 ? [] : all.filter((f) => f.price > budget).sort((x, y) => x.price - y.price),
      },
      { matched: seen.size, extra: extra.length },
    ];
  }, [fbShown, skyExtra, state, budget, siteChosen]);
  const st: State = useMemo(
    () =>
      fbShown && fbFlights
        ? {
            searching: !fbDone,
            settled: fbDone,
            filtering: true,
            comparable: true,
            total: fbFlights.length,
            fits: fbFlights.filter((f) => budget <= 0 || f.price <= budget).sort((x, y) => x.price - y.price),
            over: budget <= 0 ? [] : fbFlights.filter((f) => f.price > budget).sort((x, y) => x.price - y.price),
            hasMore: false,
            agencies: [],
          }
        : merged,
    [fbShown, fbFlights, fbDone, budget, merged]
  );
  // What the second source cannot tell: a checked bag, a change of airport.
  const bagKnown = !fbShown;

  const hasBudget = budget > 0;

  // One flight_results per search (GA4), sent once the widget has settled
  // and the verdict on screen is final. A later sort or "more" is not a new
  // search, so it is not counted again.
  const reported = useRef(false);
  useEffect(() => {
    if (!st.settled || reported.current) return;
    if (route && state.total === 0 && !fbDone) return;
    reported.current = true;
    const prices = [...st.fits, ...st.over].map((f) => f.price);
    const comparable = hasBudget && st.comparable;
    track("flight_results", {
      results_count: st.total,
      cheapest_fare: prices.length ? Math.min(...prices) : undefined,
      budget: budget || undefined,
      currency,
      within_budget_count: comparable ? st.fits.length : undefined,
      all_over_budget: comparable ? st.fits.length === 0 && st.over.length > 0 : undefined,
      ...lastSearchContext(),
    });
  }, [st, hasBudget, budget, currency, route, state.total, fbDone]);

  // The traveller's preferences from the search form — direct only, a
  // checked bag in the fare — are held to strictly: a flight that breaks
  // them is never shown unless the traveller agrees to see such flights.
  // A bag counts only when the fare includes it, so the price shown is the
  // price with it. Matches are shown the moment they arrive; nothing waits
  // for the whole search to finish.
  const bagPref = bagIncluded && bagKnown;
  const meets = (f: Flight) => (!directOnly || f.maxStops === 0) && (!bagPref || f.bag === "in");
  const prefsSet = directOnly || bagPref;
  const [relaxed, setRelaxed] = useState(false);
  const strict = prefsSet && !relaxed;
  const found = [...st.fits, ...st.over];
  // Flights found, none of them meeting the preferences (yet).
  const prefsNone = strict && st.filtering && found.length > 0 && !found.some(meets);
  // Still none: asked on the page once a wide set of flights is in, and
  // over the page when every agency has answered. Not from the first
  // batches: those are the cheapest low-cost fares, and the direct flight
  // with a bag usually arrives with the next load (live test 13 Oct: none
  // in the first 20 at 6 s, matches at 18 s once 200 were in).
  const prefsAsk = prefsNone && (st.settled || found.length >= 100);
  // The traveller's filters on the results (stops, features, times,
  // airlines, booking sites) narrow every list: the pick, the tabs, the rest.
  const fitsAll = strict ? st.fits.filter(meets) : st.fits;
  const overAll0 = strict ? st.over.filter(meets) : st.over;
  const fits = fitsAll.filter((f) => passes(f, filters));
  const over = overAll0.filter((f) => passes(f, filters));
  const pool = [...fitsAll, ...overAll0];
  const filtersOn = (Object.keys(filters) as Facet[]).some((k) => filters[k].length > 0);
  const countBy = (facet: Facet, test: (f: Flight) => boolean) =>
    pool.filter((f) => passes(f, filters, facet) && test(f)).length;
  const prefsLabel = [directOnly ? t.chipDirect : "", bagPref ? t.chipBag : ""].filter(Boolean).join(" · ");
  const cheapestFit = fits[0] ?? null;
  const fastestFit = fits.length
    ? fits.reduce((a, b) => (b.avgMinutes > 0 && (a.avgMinutes === 0 || b.avgMinutes < a.avgMinutes) ? b : a))
    : null;
  const bestFit = pickBest(fits, travelers, currency);
  // Why it is «الأفضل», in one line under its badge.
  const bestWhy = (() => {
    if (!bestFit || !cheapestFit) return "";
    const isFastest = fastestFit === bestFit;
    // Same price as the cheapest (another flight at that fare): no «for 0 SAR» line.
    if (bestFit === cheapestFit || bestFit.price <= cheapestFit.price) return isFastest ? t.bestWhyBoth : t.bestWhyCheapest;
    const saved = Math.round((tripMinutes(cheapestFit) - tripMinutes(bestFit)) / 60);
    const more = money(bestFit.price - cheapestFit.price);
    return saved >= 1
      ? t.bestWhySaves.replace("{h}", String(saved)).replace("{amount}", more)
      : t.bestWhyEasier.replace("{amount}", more);
  })();
  const shown = tab === "cheapest" ? cheapestFit : tab === "fastest" ? fastestFit : bestFit;
  const others = fits.filter((f) => f !== shown);
  // Nothing within the budget among the flights found: said on the page
  // straight away ("so far", with the search still running above it), and
  // over the page once every agency has answered.
  const noneWithin = hasBudget && st.filtering && !shown && over.length > 0;
  const noneBody = (st.settled ? t.guideNoneBody : t.guideNoneSoFar)
    .replace("{city}", cityName)
    .replace("{amount}", money(over[0]?.price ?? 0))
    .replace("{count}", String(travelers))
    .replace("{budget}", money(budget))
    .replace("{over}", money((over[0]?.price ?? budget) - budget));
  const [prefsDismissed, setPrefsDismissed] = useState(false);
  const closePrefs = useCallback(() => setPrefsDismissed(true), []);
  const showOthers = useCallback(() => {
    setPrefsDismissed(true);
    setRelaxed(true);
  }, []);
  const flightsLabel = (n: number) =>
    countLabel(n, { one: t.flightsOne, two: t.flightsTwo, few: t.flightsFew, many: t.flightsMany });

  // «رفيق السفر» (owner 17 Dec, phase 1): this page, opened unseen inside the
  // companion (`embed=1&feed=1`), tells it what it found — the same list, the
  // same budget held strictly, the same «الأفضل / الأرخص / الأسرع» — so the
  // conversation draws them as its own cards. Same origin only.
  const feedDone = st.settled && (state.total > 0 || !fbWanted || fbDone);
  const feedKey = `${st.searching}|${feedDone}|${st.filtering}|${fits.map((f) => `${f.id}:${f.price}:${f.sellers?.length ?? 0}`).join(",")}|${over.length}|${stalled}`;
  const feedRef = useRef({ fits, over, bestFit, cheapestFit, fastestFit, st, feedDone, stalled });
  useEffect(() => {
    feedRef.current = { fits, over, bestFit, cheapestFit, fastestFit, st, feedDone, stalled };
  });
  useEffect(() => {
    if (!feedOn()) return;
    const x = feedRef.current;
    const msg: FeedList = {
      src: FEED_SRC,
      kind: "list",
      searching: x.st.searching,
      done: x.feedDone,
      filtering: x.st.filtering,
      total: x.st.total,
      currency,
      budget,
      travelers,
      fits: x.fits.slice(0, 40),
      fitsCount: x.fits.length,
      best: x.bestFit?.id ?? null,
      cheapest: x.cheapestFit?.id ?? null,
      fastest: x.fastestFit?.id ?? null,
      overCount: x.over.length,
      overFrom: x.over[0]?.price ?? null,
    };
    window.parent.postMessage(msg, window.location.origin);
  }, [feedKey, currency, budget, travelers]);
  // The companion asks a flight's booking sites (the partner's own «شراء» links, our marker on them).
  useEffect(() => {
    if (!feedOn()) return;
    let queue = Promise.resolve();
    const onAsk = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const ask = e.data as FeedAsk | null;
      if (!ask || ask.src !== FEED_ASK || ask.kind !== "offers" || !Array.isArray(ask.ids)) return;
      for (const id of ask.ids.slice(0, 8)) {
        if (typeof id !== "string" || !id) continue;
        queue = queue.then(async () => {
          const offers = await readOffers(id);
          const msg: FeedOffers = { src: FEED_SRC, kind: "offers", id, offers };
          window.parent.postMessage(msg, window.location.origin);
        });
      }
    };
    window.addEventListener("message", onAsk);
    return () => window.removeEventListener("message", onAsk);
  }, []);

  const refine = (list: Flight[]) =>
    [...list]
      .sort((a, b) => (sort === "fastest" ? a.avgMinutes - b.avgMinutes || a.price - b.price : a.price - b.price));
  const withinAll = refine(others);
  const withinShown = withinAll.slice(0, limit);
  const moreHidden = showWithin && withinAll.length > limit;

  const card = { locale, t, money, travelers, budget, onBook: book, onBag: toggleBag };

  const chip = (on: boolean, onClick: () => void, label: string) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-sm font-bold transition ${
        on ? "bg-navy-950 text-white" : "bg-white text-navy-800 ring-1 ring-mist-300 hover:ring-navy-300"
      }`}
    >
      {label}
    </button>
  );
  const controls = (
    <div className="mb-3 mt-4 flex flex-wrap items-center gap-2">
      {chip(sort === "cheapest", () => setSort("cheapest"), t.tabCheapest)}
      {chip(sort === "fastest", () => setSort("fastest"), t.tabFastest)}
    </div>
  );


  // ── The filter row (owner, 20 Oct: "like Wego") ─────────────────────
  const setFacet = <K extends Facet>(k: K, v: Filters[K]) => {
    setFilters((prev) => ({ ...prev, [k]: v }));
    track("flight_filter", { filter: k, values: v.length ? v.join(",").slice(0, 90) : "all" });
  };
  const facts = (f: Flight) => flightFacts(f);
  const hasReturn = pool.some((f) => f.legs.length === 2);
  const airlineFrom = new Map<string, number>();
  for (const f of pool) for (const a of f.airlines) airlineFrom.set(a, Math.min(airlineFrom.get(a) ?? Infinity, f.price));
  const slotOptions = (facet: "out" | "back") =>
    (["0", "1", "2", "3"] as Slot[]).map((v) => ({
      value: v,
      label: t[`fT${v}` as "fT0"],
      count: countBy(facet, (f) => facts(f)[facet] === v),
    }));
  const filterBar = st.filtering && pool.length > 0 && !prefsAsk && (
    <div className="mb-4">
      <p className="mb-2 text-sm font-extrabold text-navy-900">{t.fTitle}</p>
      <div className={FILTER_ROW}>
        <FilterPill<Stops>
          locale={locale}
          multi
          icon="🛫"
          label={t.fStops}
          allLabel={t.fStopsAll}
          value={filters.stops}
          onChange={(v) => setFacet("stops", v)}
          options={(["0", "1", "2"] as Stops[]).map((v) => ({
            value: v,
            label: v === "0" ? t.fStops0 : v === "1" ? t.fStops1 : t.fStops2,
            count: countBy("stops", (f) => facts(f).stops === v),
          }))}
        />
        <FilterPill<Feature>
          locale={locale}
          multi
          icon="✨"
          label={t.fFeatures}
          allLabel={t.fFeaturesAll}
          value={filters.features}
          onChange={(v) => setFacet("features", v)}
          options={[
            { value: "noNight" as Feature, label: t.fNoNight, count: countBy("features", (f) => !facts(f).night) },
            { value: "noLong" as Feature, label: t.fNoLong, count: countBy("features", (f) => !facts(f).long) },
            ...(bagKnown
              ? [
                  { value: "noSelf" as Feature, label: t.fNoSelf, count: countBy("features", (f) => !facts(f).self) },
                  { value: "bag" as Feature, label: t.fBagIn, count: countBy("features", (f) => facts(f).bag) },
                ]
              : []),
          ]}
        />
        <FilterPill<Slot>
          locale={locale}
          multi
          icon="🕒"
          label={t.fOutTime}
          allLabel={t.fOutAny}
          value={filters.out}
          onChange={(v) => setFacet("out", v)}
          options={slotOptions("out")}
        />
        {hasReturn && (
          <FilterPill<Slot>
            locale={locale}
            multi
            icon="🕘"
            label={t.fBackTime}
            allLabel={t.fBackAny}
            value={filters.back}
            onChange={(v) => setFacet("back", v)}
            options={slotOptions("back")}
          />
        )}
        <FilterPill<string>
          locale={locale}
          multi
          icon="✈️"
          label={t.fAirlines}
          allLabel={t.fAirlinesAll}
          value={filters.airlines}
          onChange={(v) => setFacet("airlines", v)}
          options={[...airlineFrom]
            .sort((a, b) => a[1] - b[1])
            .map(([name, from]) => ({
              value: name,
              label: name,
              count: countBy("airlines", (f) => f.airlines.includes(name)),
              note: t.fSitesNote.replace("{price}", money(from)),
            }))}
        />
        {st.agencies.length > 0 && (
          <FilterPill<string>
            locale={locale}
            multi
            icon="🛒"
            label={t.fSites}
            allLabel={t.fSitesAll}
            value={filters.sites}
            onChange={(v) => setFacet("sites", v)}
            options={st.agencies.map((a) => ({
              value: a.name,
              label: a.name,
              note: a.price ? t.fSitesNote.replace("{price}", money(a.price)) : undefined,
            }))}
          />
        )}
        {filtersOn && (
          <button
            type="button"
            onClick={() => setFilters(NO_FILTERS)}
            className="col-span-2 min-h-10 shrink-0 rounded-full px-3.5 py-2 text-sm font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
          >
            {t.fReset}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs font-semibold text-navy-500">
        {filtersOn
          ? t.fShowing.replace("{n}", flightsLabel(fits.length + over.length)).replace("{total}", String(pool.length))
          : st.agencies.length > 1
            ? t.fSitesCount.replace("{n}", String(st.agencies.length))
            : null}
      </p>
      {filtersOn && fits.length + over.length === 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4 ring-1 ring-mist-200">
          <p className="text-sm font-semibold text-navy-700">{t.fNoneMatch}</p>
          <button
            type="button"
            onClick={() => setFilters(NO_FILTERS)}
            className="rounded-full bg-navy-900 px-4 py-2 text-sm font-extrabold text-white"
          >
            {t.fReset}
          </button>
        </div>
      )}
    </div>
  );

  const tabs: { key: Tab; label: string; f: Flight | null }[] = [
    { key: "best", label: t.tabBest, f: bestFit },
    { key: "cheapest", label: t.tabCheapest, f: cheapestFit },
    { key: "fastest", label: t.tabFastest, f: fastestFit },
  ];

  return (
    <section
      aria-live="polite"
      data-flights-outside={noPartner ? "" : undefined}
      data-sky-merge={skyExtra ? `${skyExtra.size}:${mergedCount.matched}:${mergedCount.extra}` : undefined}
    >
      {/* The search, while it runs: a plane along a line at the top, and
          how many flights are in so far. Results below appear as they
          arrive; the bar stays until every agency has answered. */}
      {/* With a second source the traveller just sees fares — no warning
          banner over them (owner, 20 Oct). Without one, the plain truth. */}
      {!route && (stalled || (state.settled && state.total === 0)) && (
        <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-5 py-3 ring-1 ring-amber-200">
          <p className="min-w-0 flex-1 text-sm leading-relaxed text-amber-900">
            <span className="font-extrabold">{t.stalledTitle}</span> {t.stalledBody}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 rounded-full bg-navy-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-navy-800"
          >
            {t.stalledRetry}
          </button>
        </div>
      )}
      {route && fbWanted && state.total === 0 && !fbDone && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-sm font-semibold text-navy-700 shadow-sm ring-1 ring-black/5">
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-sun-400" aria-hidden="true" />
          {fbFlights ? t.sellersLoading : t.fallbackLoading}
        </p>
      )}
      {route && fbWanted && state.total === 0 && fbEmpty && (
        <FlightRecovery editHref={editHref} />
      )}
      {!st.settled && !stalled && !(fbWanted && state.total === 0) && (
        <div className="mb-5 overflow-hidden rounded-2xl bg-white px-5 py-3.5 shadow-sm ring-1 ring-black/5">
          <p className="flex items-center gap-2 text-sm font-semibold text-navy-700">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-sun-400" aria-hidden="true" />
            {prefsNone
              ? t.prefsWaiting.replace("{prefs}", prefsLabel)
              : st.total > 0
                ? t.guideFoundSoFar.replace("{n}", flightsLabel(st.total))
                : hasBudget
                  ? t.guideSearching
                  : t.guideSearchingAny}
          </p>
          <div className="sfr-flight-track mt-2 text-sun-500" aria-hidden="true">
            <span className="sfr-flight-plane">
              <Icon name="plane" className="h-[22px] w-[22px]" />
            </span>
          </div>
        </div>
      )}

      {relaxed && prefsSet && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
          {t.prefsRelaxed.replace("{prefs}", prefsLabel)}
        </p>
      )}

      {/* Nothing meets the preferences: asked, never assumed. */}
      {prefsAsk && st.settled && !prefsDismissed && (
        <NoneWithinDialog
          icon="✈️"
          title={t.prefsAskTitle}
          body={t.prefsAskBody.replace("{prefs}", prefsLabel)}
          searching={false}
          searchingLabel=""
          showLabel={t.prefsAskShow}
          editLabel={t.prefsAskEdit}
          closeLabel={t.closeOptions}
          editHref={editHref}
          onShow={showOthers}
          onClose={closePrefs}
        />
      )}
      {prefsAsk && (
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="font-display text-lg font-extrabold text-navy-950">{t.prefsAskTitle}</p>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            {st.settled
              ? t.prefsAskBody.replace("{prefs}", prefsLabel)
              : t.prefsAskSoFar.replace("{n}", flightsLabel(found.length)).replace("{prefs}", prefsLabel)}
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <a
              href={editHref}
              className="flex flex-1 items-center justify-center rounded-xl bg-sun-400 px-4 py-3 text-sm font-extrabold text-navy-950 transition hover:bg-sun-300"
            >
              {t.prefsAskEdit}
            </a>
            <button
              type="button"
              onClick={showOthers}
              className="flex flex-1 items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-bold text-navy-800 ring-1 ring-mist-300 transition hover:ring-navy-300"
            >
              {t.prefsAskShow}
            </button>
          </div>
        </div>
      )}

      {filterBar}

      {shown && (
        <>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <div>
              <h2 className="font-display text-xl font-extrabold text-navy-950">
                {hasBudget ? t.guidePickedTitle : t.guidePickedTitleAny}
              </h2>
              {strict && (
                <p className="mt-1 text-sm font-semibold text-navy-600">{t.prefsApplied.replace("{prefs}", prefsLabel)}</p>
              )}
            </div>
            {hasBudget && (
              <p className="text-sm font-semibold text-navy-600">{t.pickLeft.replace("{amount}", money(budget - shown.price))}</p>
            )}
          </div>

          {/* Best, cheapest, fastest — within the budget, at a glance. Hidden
              when all three are the same flight (one fits): three equal boxes
              say nothing (owner's phone, 14 Nov). */}
          {new Set(tabs.map((x) => x.f?.id)).size > 1 && (
          <div role="tablist" className="mb-6 grid grid-cols-3 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-mist-200">
            {tabs.map(({ key, label, f }, i) => {
              const on = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  disabled={!f}
                  onClick={() => setTab(key)}
                  className={`px-3 py-3 text-center transition sm:px-5 ${i > 0 ? "border-s border-mist-200" : ""} ${
                    on ? "bg-navy-950 text-white" : "text-navy-950 hover:bg-mist-50"
                  }`}
                >
                  <span className={`block text-sm font-bold ${on ? "text-white/80" : "text-navy-600"}`}>{label}</span>
                  <span className="mt-0.5 block font-display text-lg font-black sm:text-xl">
                    {f ? <bdi dir="ltr">{money(f.price)}</bdi> : "—"}
                  </span>
                  {f && f.avgMinutes > 0 && (
                    <span
                      className={`flex items-center gap-1 whitespace-nowrap text-xs ${on ? "text-white/70" : "text-navy-500"}`}
                      title={t.tabAvg.replace("{d}", dur(f.avgMinutes))}
                    >
                      <Icon name="clock" className="h-3.5 w-3.5 shrink-0" />
                      {dur(f.avgMinutes)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          )}

          <FlightCard
            {...card}
            flight={shown}
            featured
            badge={tab === "cheapest" ? (hasBudget ? t.badgeCheapest : t.tabCheapest) : tab === "fastest" ? (hasBudget ? t.badgeFastest : t.tabFastest) : t.pickBadge}
            note={tab === "best" ? bestWhy : ""}
          />

          {/* Three flights in sight — the pick and the next two — and the
              rest behind one button that says how many (owner, 13 Nov). */}
          {withinAll.length > 0 && (
            <>
              {showWithin && controls}
              <ol className={`space-y-3 ${showWithin ? "" : "mt-3"}`}>
                {(showWithin ? withinShown : withinAll.slice(0, 2)).map((f) => (
                  <li key={f.id}>
                    <FlightCard {...card} flight={f} diff={f.price - shown.price} />
                  </li>
                ))}
              </ol>
              {withinAll.length > 2 && (
                <button
                  type="button"
                  aria-expanded={showWithin}
                  onClick={() => {
                    setShowWithin((v) => !v);
                    setLimit(10);
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 text-base font-extrabold text-navy-950 shadow-sm ring-1 ring-mist-300 transition hover:ring-navy-300"
                >
                  {showWithin ? t.allWithinHide : t.showRest.replace("{n}", String(withinAll.length - 2))}
                  <Icon name="chevron" className={`h-5 w-5 text-navy-700 transition ${showWithin ? "rotate-180" : ""}`} />
                </button>
              )}
            </>
          )}
        </>
      )}

      {/* Nothing within the budget: said plainly, with the way to change
          the search — the flights over it are never listed (owner, 8 Dec). */}
      {noneWithin && (
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="font-display text-lg font-extrabold text-navy-950">{t.guideNoneTitle}</p>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">{noneBody}</p>
          <a
            href={editHref}
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy-950 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-navy-800"
          >
            {t.noneEditSearch}
          </a>
        </div>
      )}

      {showWithin && (moreHidden || st.hasMore) && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => (moreHidden ? setLimit((n) => n + 10) : loadMore())}
            className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-navy-800 ring-1 ring-mist-300 transition hover:ring-navy-300"
          >
            {t.dialogLoadMore}
          </button>
        </div>
      )}

      {st.settled && !st.comparable && (
        <p className="rounded-2xl bg-white px-5 py-4 text-sm text-navy-600 ring-1 ring-black/5">{t.guideOtherCurrency}</p>
      )}
      {st.settled && st.total === 0 && !route && (
        <p className="rounded-2xl bg-white px-5 py-4 text-sm text-navy-600 ring-1 ring-black/5">{t.guideNoResults}</p>
      )}

      {sheet && (
        <FlightSellersSheet
          title={sheet.flight.airlines.join(" + ")}
          trip={sheet.flight.legs.map((l) => `${l.depDay ? `${l.depDay} · ` : ""}${l.depCity} ${l.depTime} ${locale === "ar" ? "←" : "→"} ${l.arrCity} ${l.arrTime}`)}
          // With the partner's bag added, the other sites' prices are for another fare.
          rows={joinSellers(sheet.offers ?? [], sheet.flight.bagOn ? [] : (found.find((f) => f.id === sheet.flight.id)?.sellers ?? sheet.flight.sellers ?? []))}
          loading={sheet.offers === null}
          t={t}
          money={money}
          onPick={(x) => onPicked?.(x.price)}
          onWindow={!sheet.flight.href && sheet.offers?.length === 0 ? () => openPartnerWindow(sheet.flight) : undefined}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  );
}

type Dict = Dictionary["results"];

/**
 * The second source's fares as our flights: one way drawn (Google prices a
 * round trip by its way out), its stops and waits, local times as given.
 * Nothing is added that Google did not say — no bag, no seller list.
 */

/**
 * The same flight in both lists: each way's airports, departure and arrival
 * clock times (to the minute) and number of stops. The partner prints its
 * times in Arabic and 12-hour form; `depHour`/`arrHour` are already numbers.
 */
function sameFlightKey(f: Flight): string {
  return f.legs
    .map((l) => `${l.depCode}${Math.round(l.depHour * 60)}-${l.arrCode}${Math.round(l.arrHour * 60)}-${l.stops.length}`)
    .join("|");
}

/**
 * The quick fares and the sellers' list as one. The same flight in both: the
 * sellers' card; if the quick source had a lower fare, that page joins the
 * list with its own price (the card always shows a price one of its buttons
 * opens). A quick fare for a round trip names the way out only: left out once
 * the sellers' list has that way out at the same price or less.
 */
function joinSources(quick: Flight[], full: Flight[]): Flight[] {
  if (!full.length) return quick;
  const byKey = new Map<string, Flight>();
  const fromOut = new Map<string, number>();
  const wayOut = (f: Flight) => sameFlightKey({ ...f, legs: f.legs.slice(0, 1) });
  for (const f of full) {
    const k = sameFlightKey(f);
    const had = byKey.get(k);
    if (!had || f.price < had.price) byKey.set(k, f);
    fromOut.set(wayOut(f), Math.min(f.price, fromOut.get(wayOut(f)) ?? Infinity));
  }
  for (const f of quick) {
    if (f.roundTripFare) {
      if ((fromOut.get(wayOut(f)) ?? Infinity) > f.price) byKey.set(`out:${f.id}`, f);
      continue;
    }
    const k = sameFlightKey(f);
    const same = byKey.get(k);
    if (!same) byKey.set(k, f);
    else if (f.price < same.price && f.href) {
      const own: SellerRow = { name: "Google Flights", price: f.price, href: f.href, airline: false, ours: false };
      byKey.set(k, { ...same, price: f.price, total: f.price, href: f.href, sellers: joinSellers([own], same.sellers ?? []) });
    }
  }
  return [...byKey.values()].sort((a, b) => a.price - b.price);
}

function fromFallback(
  a: FallbackAnswer,
  locale: Locale,
  t: Dict,
  href: string,
  router: ReturnType<typeof sellerRouter>,
  prefix = "fb"
): Flight[] {
  const isAr = locale === "ar";
  const cityOf = (code: string) => {
    const x = findAirport(code);
    return x ? (isAr ? x.cityAr : x.cityEn) : code;
  };
  const dur = (m: number) => `${Math.floor(m / 60)}${t.durHours} ${String(Math.round(m % 60)).padStart(2, "0")}${t.durMinutes}`;
  const fmt = new Intl.DateTimeFormat(isAr ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const day = (d: string) => {
    const ms = Date.parse(`${d}T12:00:00Z`);
    return Number.isFinite(ms) ? fmt.format(ms) : "";
  };
  const hour = (s: string) => {
    const m = s.match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) + Number(m[2]) / 60 : -1;
  };
  // One way of the trip (its flights and stops) as a card leg.
  const toLeg = (w: { legs: FallbackFlight["legs"]; layovers: FallbackFlight["layovers"]; minutes: number }): Leg => {
    const first = w.legs[0];
    const last = w.legs[w.legs.length - 1];
    const plus =
      first.depDate && last.arrDate ? Math.max(0, Math.round((Date.parse(last.arrDate) - Date.parse(first.depDate)) / 86_400_000)) : 0;
    const minutes = w.minutes || w.legs.reduce((n, l) => n + l.minutes, 0);
    return {
      depTime: first.depTime,
      depCode: first.depCode,
      depCity: cityOf(first.depCode),
      depDay: day(first.depDate),
      arrTime: last.arrTime,
      arrCode: last.arrCode,
      arrCity: cityOf(last.arrCode),
      plusDays: plus,
      duration: minutes ? dur(minutes) : "",
      minutes,
      stops: w.layovers.map((l) => ({ city: cityOf(l.code), wait: l.minutes ? dur(l.minutes) : "", waitMin: l.minutes })),
      depHour: hour(first.depTime),
      arrHour: hour(last.arrTime),
    };
  };
  return a.flights
    .filter((f) => f.legs.length > 0)
    .map((f, i): Flight => {
      const out = toLeg(f);
      const back = f.back && f.back.legs.length > 0 ? toLeg(f.back) : null;
      const legs = back ? [out, back] : [out];
      const all = [...f.legs, ...(f.back?.legs ?? [])];
      const sellers = routeSellers(f.sellers ?? [], router);
      const price = sellers[0]?.price ?? f.price;
      return {
        id: `${prefix}-${i}`,
        price,
        airlines: [...new Set(all.map((l) => l.airline).filter(Boolean))],
        logos: [...new Set(all.map((l) => l.logo).filter(Boolean))].slice(0, 2),
        legs,
        avgMinutes: Math.round(legs.reduce((n, l) => n + l.minutes, 0) / legs.length),
        maxStops: Math.max(f.stops, f.layovers.length, f.back?.stops ?? 0),
        bag: null,
        bagExtra: null,
        bagAllowance: "",
        bagOn: false,
        total: price,
        best: f.best,
        warnings: [],
        // «احجز» = the cheapest seller (or Google Flights, without sellers).
        href: sellers[0]?.href || href || undefined,
        roundTripFare: back ? false : a.roundTrip,
        sellers: sellers.length ? sellers : undefined,
      };
    });
}

/**
 * One flight, as a card: the airline and two tags — direct (blue) or its
 * stops (light red), bag included (green) or not (grey); each way as
 * departure — the line with its length and stops — arrival; and beside it
 * the total, the bag switch with its price, and the booking button.
 */
function FlightCard({
  flight,
  locale,
  t,
  money,
  travelers,
  budget,
  onBook,
  onBag,
  featured = false,
  badge,
  aside,
  note,
  foot,
  diff,
  overBy,
}: {
  flight: Flight;
  locale: Locale;
  t: Dict;
  money: (n: number) => string;
  travelers: number;
  budget: number;
  onBook: (f: Flight) => void;
  onBag: (f: Flight) => void;
  featured?: boolean;
  badge?: string;
  aside?: React.ReactNode;
  /** One line under the pick's badge: why it is «الأفضل». */
  note?: string;
  foot?: React.ReactNode;
  diff?: number;
  overBy?: number;
}) {
  const isAr = locale === "ar";
  const labels =
    flight.legs.length === 2
      ? [t.cardOutbound, t.cardReturn]
      : flight.roundTripFare
        ? [t.cardOutbound]
        : flight.legs.map(() => t.cardLeg);
  // «احجز»: the sheet with every site that sells this flight; a plain link
  // when only one does.
  const bookButton = (cls: string) =>
    flight.href && (flight.sellers?.length ?? 0) < 2 ? (
      <a
        href={flight.href}
        target="_blank"
        rel="noopener noreferrer"
        data-partner={flight.sellers?.[0]?.ours ? flight.sellers[0].name : flight.sellers ? "seller" : "google-flights"}
        data-placement="flight_card"
        onClick={() => onBook(flight)}
        className={cls}
      >
        {t.cardBook}
        <span aria-hidden="true">{isAr ? "←" : "→"}</span>
      </a>
    ) : (
      <button type="button" aria-haspopup="dialog" data-book-sheet="" onClick={() => onBook(flight)} className={cls}>
        {t.cardBook}
        <span aria-hidden="true">{isAr ? "←" : "→"}</span>
      </button>
    );
  const pay = flight.bagOn ? flight.total : flight.price;
  const bagOver = flight.bagOn && budget > 0 ? flight.total - budget : 0;

  return (
    <article
      className={`relative rounded-3xl bg-white shadow-sm ${
        featured ? "mt-5 ring-2 ring-sun-400 shadow-[0_18px_40px_-24px_rgba(6,38,83,0.45)]" : "ring-1 ring-mist-200"
      }`}
    >
      {featured && badge && (
        <span className="absolute -top-4 start-6 inline-flex items-center gap-1.5 rounded-full bg-sun-400 px-4 py-1.5 text-sm font-extrabold text-navy-950 shadow-sm">
          <Icon name="star" className="h-4 w-4" />
          {badge}
        </span>
      )}

      <div className="grid md:grid-cols-[minmax(0,1fr)_260px]">
        {/* The flight. */}
        <div className={`p-3 sm:p-5 ${featured ? "pt-6 sm:pt-7" : ""}`}>
          {featured && note ? (
            <p className="mb-3 rounded-xl bg-sun-50 px-3 py-2 text-sm font-bold leading-6 text-navy-900">{note}</p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex shrink-0 -space-x-2 rtl:space-x-reverse">
                {flight.logos.length ? (
                  flight.logos.map((src) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={src} src={src} alt="" className="h-11 w-11 rounded-xl bg-white object-contain ring-1 ring-mist-200" />
                  ))
                ) : (
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-mist-100 text-navy-700">
                    <Icon name="plane" className="h-5 w-5" />
                  </span>
                )}
              </div>
              <p className="min-w-0 truncate font-display text-base font-extrabold text-navy-950 sm:text-lg">
                {flight.airlines.join(" + ")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {flight.legs.length > 0 &&
                (flight.maxStops === 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 ring-1 ring-sky-200">
                    <Icon name="plane" className="h-3.5 w-3.5" />
                    {t.chipDirect}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                    <Icon name="route" className="h-3.5 w-3.5" />
                    {t.chipStops.replace("{n}", String(flight.maxStops))}
                  </span>
                ))}
              {flight.bag === "in" || flight.bagOn ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                  <Icon name="luggage" className="h-3.5 w-3.5" />
                  {t.cardBagIn}
                  {flight.bagAllowance && <span className="font-semibold">· {flight.bagAllowance}</span>}
                </span>
              ) : flight.bag === "extra" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-mist-100 px-3 py-1.5 text-xs font-bold text-navy-600 ring-1 ring-mist-200">
                  <Icon name="luggage" className="h-3.5 w-3.5" />
                  {t.cardBagExtra}
                </span>
              ) : null}
              {/* This flight, to send to whoever travels with you (owner,
                    21 Oct: share the flight, not the whole search). */}
                <ShareButton
                  tone="light"
                  className="!min-h-9 !px-2.5 !py-1.5 text-xs"
                  title={flight.airlines.join(" + ")}
                  text={[
                    flight.airlines.join(" + "),
                    ...flight.legs.map(
                      (l, i) =>
                        `${labels[i]}: ${l.depCity} ${l.depTime} ${isAr ? "←" : "→"} ${l.arrCity} ${l.arrTime} · ${l.depDay}${
                          l.stops.length ? ` · ${l.stops.map((st) => t.stopAt.replace("{city}", st.city)).join("، ")}` : ` · ${t.legDirect}`
                        }`
                    ),
                    `${t.priceTotalLabel}: ${money(pay)}`,
                  ].join("\n")}
                />
            </div>
          </div>

          <div className="mt-3 divide-y divide-mist-100 rounded-2xl ring-1 ring-mist-100 sm:mt-4">
            {flight.legs.map((l, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 px-3 py-2.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-y-3 sm:p-4">
                {/* Phone: "Outbound · Tue, 17 Nov" on one small line above the
                    times; wider: an icon with the label and day beside them. */}
                <div className="flex items-center gap-2.5">
                  <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mist-50 text-navy-800 sm:flex">
                    <Icon name={i === 0 ? "takeoff" : "plane"} className="h-4 w-4" />
                  </span>
                  <div className="flex min-w-0 items-baseline gap-1.5 sm:block">
                    <p className="text-xs font-extrabold text-navy-950 sm:text-sm">{labels[i]}</p>
                    <span className="text-xs text-navy-400 sm:hidden" aria-hidden="true">·</span>
                    <p className="truncate text-xs text-navy-500">{l.depDay}</p>
                  </div>
                </div>

                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  <div className="text-start">
                    <p className="font-display text-lg font-black text-navy-950 sm:text-xl">{l.depTime}</p>
                    <p className="text-xs font-bold text-navy-700">
                      {l.depCode} <span className="font-semibold text-navy-500">{l.depCity}</span>
                    </p>
                  </div>
                  <div className="min-w-0 text-center">
                    <p className="text-xs font-semibold text-navy-500">{l.duration}</p>
                    <div className="my-1 flex items-center gap-1.5" aria-hidden="true">
                      <span className="h-2 w-2 rounded-full ring-2 ring-navy-200" />
                      <span className="h-px flex-1 bg-navy-200" />
                      {l.stops.map((_, k) => (
                        <span key={k} className="h-2 w-2 rounded-full bg-rose-400" />
                      ))}
                      {l.stops.length > 0 && <span className="h-px flex-1 bg-navy-200" />}
                      <span className="h-2 w-2 rounded-full ring-2 ring-navy-200" />
                    </div>
                    <p className={`truncate text-xs font-bold ${l.stops.length ? "text-rose-700" : "text-sky-700"}`}>
                      {l.stops.length === 0 ? t.legDirect : t.chipStops.replace("{n}", String(l.stops.length))}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="font-display text-lg font-black text-navy-950 sm:text-xl">
                      {l.arrTime}
                      {l.plusDays > 0 && (
                        <sup dir="ltr" className="ms-1 text-xs font-extrabold text-rose-700">
                          +{l.plusDays}
                        </sup>
                      )}
                    </p>
                    <p className="text-xs font-bold text-navy-700">
                      {l.arrCode} <span className="font-semibold text-navy-500">{l.arrCity}</span>
                    </p>
                  </div>
                </div>
                {/* Where the flight stops and for how long, in full (owner,
                    21 Oct: «أبوظبي (1…» cut off on phones was not acceptable). */}
                {l.stops.length > 0 && (
                  <ul className="space-y-1 rounded-xl bg-rose-50/70 px-3 py-2 text-xs font-bold text-rose-900 ring-1 ring-rose-100 sm:col-start-2">
                    {l.stops.map((st, k) => (
                      <li key={k} className="flex flex-wrap items-center gap-x-1.5">
                        <Icon name="route" className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        <span>{t.stopAt.replace("{city}", st.city)}</span>
                        {st.wait && (
                          <span className="font-semibold text-rose-800/80">· {t.stopWait.replace("{wait}", st.wait)}</span>
                        )}
                        {st.waitMin > LONG_STOP_MIN && <span className="rounded-full bg-rose-200/70 px-2 py-0.5 text-[11px]">{t.stopLong}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* The price, the bag, and the way to book. */}
        <div className="flex flex-col gap-3 border-t border-mist-100 p-3 sm:p-5 md:border-s md:border-t-0">
          {/* Phone: the price and the booking button side by side. */}
          <div className="flex items-end justify-between gap-3 md:block">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-navy-500">
              <Icon name="users" className="h-3.5 w-3.5" />
              {t.priceTotalLabel}
            </p>
            <p className="mt-1 font-display text-2xl font-black text-navy-950 md:text-3xl">
              <bdi dir="ltr">{money(pay)}</bdi>
            </p>
            <p className="mt-0.5 text-xs text-navy-500">
              {countLabel(travelers, { one: t.travelersOne, two: t.travelersTwo, few: t.travelersFew, many: t.travelersMany })}
              {flight.bagOn && ` · ${t.bagAdded}`}
              {flight.roundTripFare && ` · ${t.fallbackRoundTrip}`}
            </p>
            {flight.sellers && flight.sellers.length > 1 && (
              <p className="mt-0.5 text-xs font-bold text-emerald-700">
                {countLabel(flight.sellers.length, { one: t.sellersOne, two: t.sellersTwo, few: t.sellersFew, many: t.sellersMany })}
              </p>
            )}
          </div>
          {bookButton(
            `flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sun-400 px-5 font-extrabold text-navy-950 shadow-[var(--shadow-sun)] transition hover:bg-sun-300 md:hidden ${
              featured ? "py-3 text-base" : "py-2.5 text-sm"
            }`
          )}
          </div>

          {flight.bag === "extra" && flight.bagExtra !== null && (
            <div className="rounded-xl ring-1 ring-mist-200">
              <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={flight.bagOn}
                  onChange={() => onBag(flight)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`relative h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-sun-400 ${
                    flight.bagOn ? "bg-emerald-600" : "bg-mist-300"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                      flight.bagOn ? "start-[18px]" : "start-0.5"
                    }`}
                  />
                </span>
                <span className="min-w-0 flex-1 text-xs font-bold text-navy-800">
                  <span className="block">{t.bagAdd}</span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy-500">{flight.bagAllowance}</span>
                    <bdi dir="ltr" className="font-extrabold text-navy-950">
                      +{money(flight.bagExtra)}
                    </bdi>
                  </span>
                </span>
              </label>
              {bagOver > 0 && (
                <p className="border-t border-mist-100 px-3 py-2 text-xs font-bold text-rose-700">
                  <Amount template={t.bagOverBudget} amount={money(bagOver)} />
                </p>
              )}
            </div>
          )}

          {overBy !== undefined && (
            <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800">
              <Amount template={t.cardOver} amount={money(overBy)} />
            </p>
          )}
          {diff !== undefined && (
            <p className="rounded-lg bg-mist-50 px-3 py-1.5 text-xs font-bold text-navy-700">
              {diff === 0 ? t.cardSame : <Amount template={diff > 0 ? t.cardMore : t.cardLess} amount={money(diff)} />}
            </p>
          )}
          {bookButton(
            `hidden items-center justify-center gap-2 rounded-xl bg-sun-400 px-4 font-extrabold text-navy-950 shadow-[var(--shadow-sun)] transition hover:bg-sun-300 md:flex md:w-full ${
              featured ? "py-3.5 text-base" : "py-3 text-sm"
            }`
          )}
          {aside}
        </div>
      </div>

      {foot && <div className="border-t border-mist-100 p-3 sm:p-4">{foot}</div>}
    </article>
  );
}

/** A sentence with an amount in it, the amount kept left-to-right ("+9 SAR"). */
function Amount({ template, amount }: { template: string; amount: string }) {
  const [before, after = ""] = template.split("{amount}");
  const plus = before.endsWith("+");
  return (
    <>
      {plus ? before.slice(0, -1) : before}
      <bdi dir="ltr">{plus ? `+${amount}` : amount}</bdi>
      {after}
    </>
  );
}

/** "No flight fits your budget": the cheapest real fare, and the two ways on. */
function NoneWithinDialog({
  icon = "💸",
  title,
  body,
  searching,
  searchingLabel,
  showLabel,
  editLabel,
  closeLabel,
  editHref,
  onShow,
  onClose,
}: {
  icon?: string;
  title: string;
  body: string;
  searching: boolean;
  searchingLabel: string;
  showLabel: string;
  editLabel: string;
  closeLabel: string;
  editHref: string;
  onShow: () => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (!panelRef.current?.contains(e.target as Node)) onClose();
      }}
    >
      <div className="absolute inset-0 bg-navy-990/70 backdrop-blur-sm" aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="relative w-full max-w-md overflow-hidden rounded-t-3xl bg-white p-6 shadow-2xl outline-none sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="absolute end-3 top-3 rounded-lg p-2 text-navy-400 transition hover:bg-mist-100 hover:text-navy-800"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-2xl" aria-hidden="true">
          {icon}
        </span>
        <h2 id={headingId} className="mt-4 font-display text-xl font-extrabold text-navy-950">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-navy-700">{body}</p>
        {searching && (
          <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-navy-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-sun-400" aria-hidden="true" />
            {searchingLabel}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <a
            href={editHref}
            className="flex flex-1 items-center justify-center rounded-xl bg-sun-400 px-4 py-3 text-sm font-extrabold text-navy-950 transition hover:bg-sun-300"
          >
            {editLabel}
          </a>
          <button
            type="button"
            onClick={onShow}
            className="flex flex-1 items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-bold text-navy-800 ring-1 ring-mist-300 transition hover:ring-navy-300"
          >
            {showLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
