/**
 * «رفيق السفر» — the questions of each service, in order, and what an answer
 * does (design §6 rows 1–4, §7.3). Pure: the page draws one step at a time
 * and sends the finished search through the forms' own builders
 * (../searchUrls.ts), so the companion and the forms open the same results.
 *
 * Rules:
 *   - a step already answered (or skipped, when optional) is not asked again;
 *   - an answer the search would refuse is not taken (`checkAnswer`);
 *   - changing an answer clears the answers that depended on it.
 */

import { EMPTY_COMBO } from "../combo.ts";
import { NO_HOTEL_PREFS } from "../hotelPrefs.ts";
import {
  flightSearchPath,
  hotelSearchPath,
  validateFlightSearch,
  validateHotelSearch,
  type FlightErrors,
  type FlightSearch,
  type HotelErrors,
  type HotelSearch,
  type IataResolver,
} from "../searchUrls.ts";
import type { AnswerError, CompanionState, Intent, SlotId, SlotValues, Step } from "./types.ts";

/** The tiles, in the order shown. */
export const INTENTS: Intent[] = ["flights", "hotels", "hotel", "combo", "suggest", "suggestHotel", "budget"];

export const EMPTY_STATE: CompanionState = { v: 1, intent: null, slots: {}, skipped: [], done: false };

/** A conversation that starts with this service. */
export function startState(intent: Intent): CompanionState {
  return { ...EMPTY_STATE, intent };
}

const ROUTE_CHIPS: Step["chips"] = [
  { value: "roundtrip", labelKey: "routeReturn" },
  { value: "oneway", labelKey: "routeOneway" },
  { value: "multicity", labelKey: "routeMulti" },
];
// «اقترح لي وجهة»: «several» is several countries we choose, not flights he lists.
const SUGGEST_ROUTE_CHIPS: Step["chips"] = [
  { value: "roundtrip", labelKey: "routeReturn" },
  { value: "oneway", labelKey: "routeOneway" },
  { value: "multicity", labelKey: "routeCountries" },
];
const WITH_CHIPS: Step["chips"] = [
  { value: "flight", labelKey: "withFlight" },
  { value: "combo", labelKey: "withCombo" },
];
const TARGET_CHIPS: Step["chips"] = [
  { value: "place", labelKey: "targetPlace" },
  { value: "hotel", labelKey: "targetHotel" },
];
const STYLE_CHIPS: Step["chips"] = [
  { value: "budget", labelKey: "styleBudget" },
  { value: "mid", labelKey: "styleMid" },
  { value: "luxury", labelKey: "styleLuxury" },
];

const nightsOf = (a: string, b: string) => (a && b && b > a ? Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) : 0);

/**
 * Several countries: the counts he may choose for this trip — the search
 * form's own rule (searchUrls `flightShape`: 2 to 4, a stop per 3 nights).
 */
export function stopChoices(s: CompanionState): number[] {
  const n = nightsOf(s.slots.dates?.depart ?? "", s.slots.dates?.ret ?? "");
  const max = n ? Math.max(2, Math.min(4, Math.floor(n / 3))) : 4;
  return Array.from({ length: max - 1 }, (_, i) => i + 2);
}

/** «ميزانية رحلتي», several cities: the last flight lands away from home, so a last hotel night is asked. */
function lastStayAway(s: CompanionState): boolean {
  const legs = s.slots.legs ?? [];
  const last = legs[legs.length - 1];
  return Boolean(last && last.destination !== s.slots.origin?.code);
}

/** Every step of the conversation's service, in order (what is asked depends on earlier answers). */
export function stepsFor(s: CompanionState): Step[] {
  const route = s.slots.tripRoute ?? "roundtrip";
  const step = (slot: SlotId, input: Step["input"], questionKey: string, skippable = false): Step => ({ slot, input, questionKey, skippable });
  switch (s.intent) {
    case "suggest": {
      const withHotel = s.slots.suggestWith === "combo";
      return [
        step("origin", "airport", "qOrigin"),
        { ...step("tripRoute", "chips", "qSuggestRoute"), chips: SUGGEST_ROUTE_CHIPS },
        step("dates", route === "oneway" ? "date" : "dateRange", route === "oneway" ? "qDepart" : "qDates"),
        ...(route === "multicity"
          ? [{ ...step("stops", "chips", "qStops"), chips: [{ value: "0", labelKey: "stopsAuto" }, ...stopChoices(s).map((n) => ({ value: String(n), labelKey: `stops${n}` }))] }]
          : []),
        // Asked before the party: with a hotel, the party step also asks the rooms.
        { ...step("suggestWith", "chips", "qSuggestWith"), chips: WITH_CHIPS },
        step("travelers", "travelers", "qTravelers"),
        step("budget", "budget", "qBudgetFlights"),
        ...(withHotel ? [step("hotelBudget", "hotelBudget", "qHotelBudget")] : []),
        step("suggestPrefs", "suggestPrefs", "qSuggestPrefs", true),
      ];
    }
    case "suggestHotel":
      return [
        step("city", "hotelCity", "qCity"),
        step("dates", "dateRange", "qStay"),
        step("travelers", "travelers", "qTravelers"),
        step("budget", "budget", "qBudgetHotel"),
        step("hotelPrefs", "hotelPrefs", "qHotelPrefs", true),
      ];
    case "budget": {
      const hotel = s.slots.target === "hotel";
      return [
        { ...step("tripRoute", "chips", "qTripRoute"), chips: ROUTE_CHIPS },
        step("origin", "airport", "qOrigin"),
        ...(route === "multicity"
          ? [step("legs", "legs", "qLegs"), ...(lastStayAway(s) ? [step("hotelOut", "date", "qLastNight")] : [])]
          : [
              { ...step("target", "chips", "qTarget"), chips: TARGET_CHIPS },
              hotel ? step("hotelName", "hotelName", "qHotelName") : step("destination", "airport", "qBudgetPlace"),
              step("dates", route === "oneway" ? "date" : "dateRange", route === "oneway" ? "qDepart" : "qDates"),
              ...(route === "oneway" ? [step("hotelOut", "date", "qLastNight")] : []),
            ]),
        step("travelers", "travelers", "qTravelers"),
        { ...step("style", "chips", "qStyle"), chips: STYLE_CHIPS },
      ];
    }
    case "flights":
    case "combo": {
      const combo = s.intent === "combo";
      return [
        { ...step("tripRoute", "chips", "qTripRoute"), chips: ROUTE_CHIPS },
        step("origin", "airport", "qOrigin"),
        ...(route === "multicity"
          ? [step("legs", "legs", "qLegs")]
          : [step("destination", "airport", "qDestination"), step("dates", route === "oneway" ? "date" : "dateRange", route === "oneway" ? "qDepart" : "qDates")]),
        ...(combo && route === "oneway" ? [step("hotelOut", "date", "qHotelOut")] : []),
        step("travelers", "travelers", "qTravelers"),
        step("budget", "budget", "qBudget", true),
        step("flightPrefs", "flightPrefs", "qFlightPrefs", true),
        ...(combo ? [step("hotelPrefs", "hotelPrefs", "qHotelPrefs", true)] : []),
      ];
    }
    case "hotels":
      return [
        step("city", "hotelCity", "qCity"),
        step("dates", "dateRange", "qStay"),
        step("travelers", "travelers", "qTravelers"),
        step("budget", "budget", "qBudget", true),
        step("hotelPrefs", "hotelPrefs", "qHotelPrefs", true),
      ];
    case "hotel":
      return [step("hotelName", "hotelName", "qHotelName"), step("dates", "dateRange", "qStay"), step("travelers", "travelers", "qTravelers")];
    default:
      return [];
  }
}

const answered = (s: CompanionState, slot: SlotId) => s.slots[slot] !== undefined || s.skipped.includes(slot);

/** The first step not yet answered or skipped; null when there is none (or no service yet). */
export function nextStep(s: CompanionState): Step | null {
  return stepsFor(s).find((st) => !answered(s, st.slot)) ?? null;
}

/** Every step answered or skipped: the search can be opened. */
export function isReady(s: CompanionState): boolean {
  return s.intent !== null && nextStep(s) === null;
}

const isCode = (c: string | undefined) => /^[A-Z]{3}$/.test(c ?? "");

/** Why this answer would not be taken, or null when it is fine. */
export function checkAnswer<K extends SlotId>(s: CompanionState, slot: K, value: SlotValues[K]): AnswerError | null {
  const v = value as SlotValues[SlotId];
  switch (slot) {
    case "origin": {
      const p = v as SlotValues["origin"];
      return isCode(p.code) ? null : "pickPlace";
    }
    case "destination": {
      const p = v as SlotValues["destination"];
      if (!isCode(p.code)) return "pickPlace";
      return p.code === s.slots.origin?.code ? "samePlace" : null;
    }
    case "city": {
      const c = v as SlotValues["city"];
      return c.cityEntry || c.agodaCity ? null : "pickCity";
    }
    case "hotelName": {
      const h = v as SlotValues["hotelName"];
      return h.name.trim() && h.picked ? null : "pickHotel";
    }
    case "dates": {
      const d = v as SlotValues["dates"];
      const route = s.slots.tripRoute ?? "roundtrip";
      const hotelOnly = s.intent === "hotels" || s.intent === "hotel" || s.intent === "suggestHotel";
      // Several countries we choose: a return date, and room for two stops (the form's rule).
      const countries = s.intent === "suggest" && route === "multicity";
      const needsReturn = hotelOnly || route === "roundtrip" || countries;
      if (!d.depart) return "dates";
      if (needsReturn && !(d.ret > d.depart)) return "dates";
      if (countries && nightsOf(d.depart, d.ret) < 4) return "stopsShort";
      return null;
    }
    case "stops": {
      const n = v as number;
      return n === 0 || stopChoices(s).includes(n) ? null : "stopsShort";
    }
    case "hotelBudget":
      return Number(v as string) > 0 ? null : "budget";
    case "legs": {
      const legs = v as SlotValues["legs"];
      if (legs.length < 2 || legs.some((l) => !isCode(l.destination) || !l.date || (l.origin && !isCode(l.origin)))) return "legs";
      return legs.some((l, i) => i > 0 && l.date < legs[i - 1].date) ? "legs" : null;
    }
    case "hotelOut": {
      const out = v as string;
      // Several cities: the last night comes after the last flight.
      const legs = s.slots.legs ?? [];
      const depart = s.intent === "budget" && (s.slots.tripRoute ?? "roundtrip") === "multicity" ? legs[legs.length - 1]?.date ?? "" : s.slots.dates?.depart ?? "";
      return depart && out > depart ? null : "hotelOut";
    }
    case "budget": {
      const b = v as SlotValues["budget"];
      return Number(b.amount) > 0 ? null : "budget";
    }
    default:
      return null;
  }
}

/** Takes the answer (unless `checkAnswer` refuses it) and clears what depended on the old one. */
export function answer<K extends SlotId>(s: CompanionState, slot: K, value: SlotValues[K]): CompanionState {
  if (checkAnswer(s, slot, value)) return s;
  const slots: Partial<SlotValues> = { ...s.slots, [slot]: value };
  const clear = (...ids: SlotId[]) => ids.forEach((id) => delete slots[id]);
  if (slot === "tripRoute" && s.slots.tripRoute !== value) clear("dates", "legs", "hotelOut", "stops");
  if (slot === "target" && s.slots.target !== value) clear("destination", "hotelName");
  // Fewer nights may allow fewer countries than he chose.
  if (slot === "dates" && slots.stops && !stopChoices({ ...s, slots }).includes(slots.stops)) clear("stops");
  // Several cities: a last flight now after the last night asks that night again.
  if (slot === "legs" && s.intent === "budget") {
    const legs = value as SlotValues["legs"];
    if (slots.hotelOut && !(slots.hotelOut > (legs[legs.length - 1]?.date ?? ""))) clear("hotelOut");
  }
  if (slot === "origin") {
    const code = (value as SlotValues["origin"]).code;
    if (slots.destination?.code === code) clear("destination");
    // Only the first flight leaves from the origin: the list is kept (its
    // first flight now leaves from the new place) unless it would fly there.
    if (slots.legs?.length) {
      if (slots.legs[0].destination === code) clear("legs");
      else slots.legs = slots.legs.map((l, i) => (i === 0 ? { ...l, origin: code } : l));
    }
  }
  if (slot === "dates" && slots.hotelOut && !(slots.hotelOut > (value as SlotValues["dates"]).depart)) clear("hotelOut");
  return { ...s, slots, skipped: s.skipped.filter((x) => x !== slot), done: false };
}

/**
 * The one currency of a flight search: the budget's when one was given, else
 * the departure airport's (as the forms do), else riyals. A hotel budget in
 * flight + hotel is read in this same currency.
 */
export function tripCurrency(s: CompanionState): string {
  return s.slots.budget?.currency || s.slots.origin?.currency || "SAR";
}

/**
 * A kept conversation opened again later (the pill, `?c=`): dates already
 * past are asked again rather than searched (`today` = YYYY-MM-DD).
 */
export function dropPastDates(s: CompanionState, today: string): CompanionState {
  const x = s.slots;
  const past = (d: string | undefined) => !!d && d < today;
  const stale: SlotId[] = [
    ...(past(x.dates?.depart) ? (["dates", "hotelOut"] as SlotId[]) : []),
    ...(x.legs?.some((l) => past(l.date)) ? (["legs"] as SlotId[]) : []),
    ...(past(x.hotelOut) ? (["hotelOut"] as SlotId[]) : []),
  ];
  if (!stale.length) return s;
  const slots = { ...x };
  stale.forEach((id) => delete slots[id]);
  return { ...s, slots, done: false };
}

/** Skips an optional step (a required one cannot be skipped). */
export function skip(s: CompanionState, slot: SlotId): CompanionState {
  const st = stepsFor(s).find((x) => x.slot === slot);
  if (!st?.skippable || s.skipped.includes(slot)) return s;
  const slots = { ...s.slots };
  delete slots[slot];
  return { ...s, slots, skipped: [...s.skipped, slot], done: false };
}

/** The flight search the conversation stands for (flights, flight + hotel), once ready. */
export function toFlightSearch(s: CompanionState): FlightSearch | null {
  if (s.intent === "suggest") return isReady(s) ? toSuggestSearch(s) : null;
  if ((s.intent !== "flights" && s.intent !== "combo") || !isReady(s)) return null;
  const x = s.slots;
  const route = x.tripRoute ?? "roundtrip";
  const multi = route === "multicity";
  const legs = multi ? (x.legs ?? []).map((l, i) => (i === 0 ? { ...l, origin: x.origin?.code ?? "" } : l)) : [];
  const t = x.travelers;
  const hp = x.hotelPrefs;
  return {
    mode: "known",
    tripRoute: route,
    origin: x.origin?.code ?? "",
    destination: multi ? legs[0]?.destination ?? "" : x.destination?.code ?? "",
    departDate: multi ? legs[0]?.date ?? "" : x.dates?.depart ?? "",
    returnDate: route === "roundtrip" ? x.dates?.ret ?? "" : "",
    legs,
    travelers: t?.party ?? { adults: 1, childrenAges: [], infants: 0 },
    cabin: t?.cabin ?? "economy",
    depSlots: x.flightPrefs?.depSlots ?? [],
    budget: x.budget?.amount ?? "",
    currency: tripCurrency(s),
    directOnly: x.flightPrefs?.directOnly ?? false,
    baggageIncluded: x.flightPrefs?.baggageIncluded ?? false,
    stopCount: 0,
    preferenceCategories: [],
    continents: [],
    seasonKinds: [],
    combo:
      s.intent === "combo"
        ? {
            ...EMPTY_COMBO,
            budget: hp?.hotelBudget ?? "",
            minStars: hp?.minStars ?? 0,
            breakfast: hp?.breakfast ?? false,
            prefs: hp?.prefs ?? NO_HOTEL_PREFS,
            rooms: t?.rooms ?? 1,
          }
        : null,
    hotelOut: route === "oneway" ? x.hotelOut ?? "" : "",
    v2: true,
  };
}

/** «اقترح لي وجهة»: the search form's own «suggest» search (discover-results), with every answer. */
function toSuggestSearch(s: CompanionState): FlightSearch {
  const x = s.slots;
  const route = x.tripRoute ?? "roundtrip";
  const t = x.travelers;
  const p = x.suggestPrefs;
  return {
    mode: "discover",
    tripRoute: route,
    origin: x.origin?.code ?? "",
    destination: "",
    departDate: x.dates?.depart ?? "",
    returnDate: route === "oneway" ? "" : x.dates?.ret ?? "",
    legs: [],
    travelers: t?.party ?? { adults: 1, childrenAges: [], infants: 0 },
    cabin: "economy",
    depSlots: [],
    budget: x.budget?.amount ?? "",
    currency: tripCurrency(s),
    directOnly: p?.directOnly ?? false,
    baggageIncluded: false,
    stopCount: route === "multicity" ? x.stops ?? 0 : 0,
    preferenceCategories: p?.categories ?? [],
    continents: p?.continents ?? [],
    seasonKinds: p?.seasonKinds ?? [],
    combo:
      x.suggestWith === "combo"
        ? { ...EMPTY_COMBO, budget: x.hotelBudget ?? "", minStars: p?.minStars ?? 0, rooms: t?.rooms ?? 1 }
        : null,
    hotelOut: "",
    v2: true,
  };
}

/** The hotel search the conversation stands for (hotels in a city, a named hotel, suggest a hotel), once ready. */
export function toHotelSearch(s: CompanionState): HotelSearch | null {
  if ((s.intent !== "hotels" && s.intent !== "hotel" && s.intent !== "suggestHotel") || !isReady(s)) return null;
  const x = s.slots;
  const named = s.intent === "hotel";
  return {
    mode: named ? "known" : "discover",
    hotel: named ? x.hotelName?.name ?? "" : "",
    hotelPicked: named ? x.hotelName?.picked ?? false : false,
    hotelArea: named ? x.hotelName?.area ?? "" : "",
    hotelLabel: named ? x.hotelName?.label ?? "" : "",
    areaLabel: named ? x.hotelName?.areaLabel ?? "" : "",
    cityText: named ? "" : x.city?.text ?? "",
    cityEntry: named ? null : x.city?.cityEntry ?? null,
    agodaCity: named ? null : x.city?.agodaCity ?? null,
    checkIn: x.dates?.depart ?? "",
    checkOut: x.dates?.ret ?? "",
    travelers: x.travelers?.party ?? { adults: 1, childrenAges: [], infants: 0 },
    rooms: x.travelers?.rooms ?? 1,
    budget: x.budget?.amount ?? "",
    currency: x.budget?.currency ?? "SAR",
    minStars: x.hotelPrefs?.minStars ?? 0,
    breakfast: x.hotelPrefs?.breakfast ?? false,
    prefs: x.hotelPrefs?.prefs ?? NO_HOTEL_PREFS,
    suggest: s.intent === "suggestHotel",
    v2: true,
  };
}

/** What «ميزانية رحلتي» asks /api/budget-estimate (the same fields the /budget page sends, and the new ones). */
export interface BudgetAsk {
  tripRoute: "roundtrip" | "oneway" | "multicity";
  origin: string;
  destination: string;
  hotel: { name: string; area: string } | null;
  legs: { origin: string; destination: string; date: string }[];
  /** The first flight and the last hotel night's check-out. */
  from: string;
  to: string;
  adults: number;
  childrenAges: number[];
  infants: number;
  rooms: number;
  currency: string;
  style: "budget" | "mid" | "luxury";
}

/** The budget question, once every answer is in (null before). */
export function toBudgetAsk(s: CompanionState): BudgetAsk | null {
  if (s.intent !== "budget" || !isReady(s)) return null;
  const x = s.slots;
  const route = x.tripRoute ?? "roundtrip";
  const party = x.travelers?.party ?? { adults: 1, childrenAges: [], infants: 0 };
  const multi = route === "multicity";
  const legs = multi ? (x.legs ?? []).map((l, i) => (i === 0 ? { ...l, origin: x.origin?.code ?? "" } : l)) : [];
  const last = legs[legs.length - 1];
  const hotel = !multi && x.target === "hotel" && x.hotelName ? { name: x.hotelName.name, area: x.hotelName.area } : null;
  return {
    tripRoute: route,
    origin: x.origin?.code ?? "",
    destination: !multi && x.target !== "hotel" ? x.destination?.code ?? "" : "",
    hotel,
    legs,
    from: multi ? legs[0]?.date ?? "" : x.dates?.depart ?? "",
    // One way and several cities: the last night he named (several cities ending at home: the last flight).
    to: route === "roundtrip" ? x.dates?.ret ?? "" : x.hotelOut || (multi ? last?.date ?? "" : ""),
    adults: party.adults,
    childrenAges: party.childrenAges,
    infants: party.infants ?? 0,
    rooms: x.travelers?.rooms ?? 1,
    currency: tripCurrency(s),
    style: x.style ?? "mid",
  };
}

/** Rounded up to a tidy figure (as the budget advisor rounds its recommendation). */
const tidy = (n: number) => Math.ceil(n / (n >= 20_000 ? 1000 : 500)) * (n >= 20_000 ? 1000 : 500);

/**
 * «ابحث بهذه الميزانية»: the same trip as a search, every answer kept. A named
 * hotel opens that hotel's prices; anything else opens flight + hotel with the
 * live figures found (plus 10 %) as the flight and hotel budgets, so what fits
 * them is what shows. A part with no live figure gets no budget.
 */
export function searchFromBudget(s: CompanionState, live: { flights: number | null; hotel: number | null }): CompanionState | null {
  if (s.intent !== "budget" || !isReady(s)) return null;
  const x = s.slots;
  const route = x.tripRoute ?? "roundtrip";
  if (route !== "multicity" && x.target === "hotel" && x.hotelName) {
    const out = route === "roundtrip" ? x.dates?.ret ?? "" : x.hotelOut ?? "";
    return { v: 1, intent: "hotel", slots: { hotelName: x.hotelName, dates: { depart: x.dates?.depart ?? "", ret: out }, travelers: x.travelers }, skipped: [], done: false };
  }
  const currency = tripCurrency(s);
  const slots: CompanionState["slots"] = {
    tripRoute: route,
    origin: x.origin,
    travelers: x.travelers,
    ...(route === "multicity" ? { legs: x.legs } : { destination: x.destination, dates: x.dates }),
    ...(route === "oneway" && x.hotelOut ? { hotelOut: x.hotelOut } : {}),
    ...(live.flights ? { budget: { amount: String(tidy(live.flights * 1.1)), currency } } : {}),
  };
  const next: CompanionState = { v: 1, intent: "combo", slots, skipped: live.flights ? [] : ["budget"], done: false };
  // The hotel budget is part of the hotel's preferences: kept as a default there, the rest still his to choose.
  return live.hotel ? { ...next, slots: { ...slots, hotelPrefs: { minStars: 0, breakfast: false, prefs: NO_HOTEL_PREFS, hotelBudget: String(tidy(live.hotel * 1.1)) } } } : next;
}

/** What the forms' own checks still refuse in the finished search ({} = nothing). */
export function searchErrors(s: CompanionState, iata: IataResolver): FlightErrors | HotelErrors {
  const f = toFlightSearch(s);
  if (f) return validateFlightSearch(f, iata);
  const h = toHotelSearch(s);
  if (h) return validateHotelSearch(h);
  return {};
}

/** The results page to open (marked `cmp=1` for the way back), or null while not ready or refused. */
export function resultsPath(s: CompanionState, locale: string, iata: IataResolver): string | null {
  if (!isReady(s) || Object.keys(searchErrors(s, iata)).length) return null;
  const f = toFlightSearch(s);
  const h = f ? null : toHotelSearch(s);
  const path = f ? flightSearchPath(f, locale) : h ? hotelSearchPath(h, locale) : null;
  return path ? `${path}&cmp=1` : null;
}
