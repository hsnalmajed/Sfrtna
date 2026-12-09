/**
 * The flight and hotel searches, as pure functions: what a search asks is
 * checked here and the results address is built here, so the search forms
 * (TripPlanner, HotelPlanner) and «رفيق السفر» send exactly the same search
 * and refuse exactly the same answers (owner 9 Dec, companion design §7.3).
 *
 * Moved out of the two forms without changing what they send: every key, its
 * value and its order are the forms' own (searchUrls.test.ts pins them).
 * Imports are relative with their extension so `node --test` can load this.
 */

import type { Cabin, FlightRoute, TravelerCounts } from "./types.ts";
import type { DepSlot } from "./flightPrefs.ts";
import { writeCombo, type ComboHotel } from "./combo.ts";
import { writeHotelPrefs, type HotelPrefs } from "./hotelPrefs.ts";
import { serializeChildrenAges } from "./searchParamsUtil.ts";

/** A typed place → its airport code, or null when we cannot be sure (flights.ts `strictIata`). */
export type IataResolver = (input: string) => string | null;

export interface FlightLeg {
  origin: string;
  destination: string;
  date: string;
}

export interface FlightSearch {
  /** "known" = a destination he chose; "discover" = «اقترح لي وجهة». */
  mode: "known" | "discover";
  tripRoute: FlightRoute;
  origin: string;
  destination: string;
  departDate: string;
  /** "" when there is none. */
  returnDate: string;
  /** Multi-city to places he names: every flight; the first one's from/date are `origin`/`departDate`. */
  legs: FlightLeg[];
  travelers: TravelerCounts;
  cabin: Cabin;
  depSlots: DepSlot[];
  /** Digits, "" when none. */
  budget: string;
  currency: string;
  directOnly: boolean;
  baggageIncluded: boolean;
  /** «اقترح لي وجهة» + several countries: how many he picked (0 = ours). */
  stopCount: number;
  preferenceCategories: string[];
  continents: string[];
  seasonKinds: string[];
  /** «طيران + فندق»: the hotel half, or null for a flight alone. */
  combo: ComboHotel | null;
  /** Flight + hotel, one way: when the hotel ends ("" when not asked). */
  hotelOut: string;
  /** The new search forms (formV2.ts). */
  v2: boolean;
}

export type FlightErrorKey =
  | "origin"
  | "destination"
  | "legs"
  | "departDate"
  | "returnDate"
  | "budget"
  | "hotel"
  | "hotelBudget"
  | "hotelOut";
export type FlightErrorCode =
  | "required"
  | "unknownPlace"
  | "samePlace"
  | "legIncomplete"
  | "legOrder"
  | "stopsTooShort"
  | "positive"
  | "pickHotel"
  | "hotelOutBeforeDepart";
export type FlightErrors = Partial<Record<FlightErrorKey, FlightErrorCode>>;

/** The same rounding as the forms' nightsBetween (PlannerFields.tsx). */
function nightsBetween(a: string, b: string): number {
  const t1 = new Date(a).getTime();
  const t2 = new Date(b).getTime();
  return Math.max(1, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

/** What the answers imply, computed once for the checks and the address. */
function flightShape(s: FlightSearch) {
  const listsLegs = s.mode === "known" && s.tripRoute === "multicity";
  const isOneWay = s.tripRoute === "oneway";
  const showReturnDate = !isOneWay && !listsLegs;
  const tripNights =
    s.departDate && s.returnDate && s.returnDate > s.departDate
      ? Math.round((Date.parse(s.returnDate) - Date.parse(s.departDate)) / 86_400_000)
      : 0;
  const stopsMax = tripNights ? Math.max(2, Math.min(4, Math.floor(tripNights / 3))) : 4;
  const stopsBest = tripNights ? stopsMax : 2;
  const stopsShown = s.stopCount ? Math.max(2, Math.min(s.stopCount, stopsMax)) : stopsBest;
  const showDestination = s.mode === "known" && !listsLegs;
  return { listsLegs, isOneWay, showReturnDate, tripNights, stopsShown, showDestination };
}

/** Every gap at once, keyed by the form field it belongs to. */
export function validateFlightSearch(s: FlightSearch, iata: IataResolver): FlightErrors {
  const { listsLegs, showReturnDate, tripNights, showDestination, isOneWay } = flightShape(s);
  const next: FlightErrors = {};
  if (!s.origin.trim()) next.origin = "required";
  else if (!iata(s.origin)) next.origin = "unknownPlace";
  if (showDestination && !s.destination.trim()) next.destination = "required";
  else if (showDestination && !iata(s.destination)) next.destination = "unknownPlace";
  else if (showDestination && iata(s.destination) === iata(s.origin)) next.destination = "samePlace";
  if (listsLegs) {
    const flights = s.legs.map((l, i) => (i === 0 ? { ...l, origin: s.origin, date: s.departDate } : l));
    if (flights.some((l) => !iata(l.origin) || !iata(l.destination) || !l.date)) next.legs = "legIncomplete";
    else if (flights.some((l, i) => i > 0 && l.date < flights[i - 1].date)) next.legs = "legOrder";
  }
  if (!s.departDate) next.departDate = "required";
  if (showReturnDate && !s.returnDate) next.returnDate = "required";
  else if (s.mode === "discover" && s.tripRoute === "multicity" && tripNights > 0 && tripNights < 4)
    next.returnDate = "stopsTooShort";
  // The budget is required only when we choose for the traveller (owner 27 Oct).
  if (s.mode === "discover") {
    if (!s.budget) next.budget = "required";
    else if (Number(s.budget) <= 0) next.budget = "positive";
  }
  if (s.combo) {
    if (s.mode === "known" && s.combo.name.trim() && !s.combo.picked) next.hotel = "pickHotel";
    if (s.mode === "discover" && !(Number(s.combo.budget) > 0)) next.hotelBudget = "required";
    if (s.v2 && s.mode === "known" && isOneWay && !(s.hotelOut > s.departDate)) next.hotelOut = "hotelOutBeforeDepart";
  }
  return next;
}

/** The results address: `/<locale>/results?…` or `/<locale>/discover-results?…`. */
export function flightSearchPath(s: FlightSearch, locale: string): string {
  const { listsLegs, isOneWay, showReturnDate, stopsShown } = flightShape(s);
  // The trip's length still travels: discover and multi-city size the stay by it.
  const stayNights = showReturnDate ? nightsBetween(s.departDate, s.returnDate) : 5;
  const shared: Record<string, string> = {
    tripType: "flight",
    tripRoute: s.tripRoute,
    origin: s.origin,
    departDate: s.departDate,
    adults: String(s.travelers.adults),
    childrenAges: serializeChildrenAges(s.travelers.childrenAges),
    infants: String(s.travelers.infants),
    budget: String(Number(s.budget) || 0),
    currency: s.currency,
    directOnly: String(s.directOnly),
    baggageIncluded: String(s.baggageIncluded),
    nights: String(stayNights),
    ...(s.mode !== "discover" && s.cabin !== "economy" ? { cabin: s.cabin } : {}),
    ...(s.mode !== "discover" && s.depSlots.length ? { dep: s.depSlots.join(",") } : {}),
  };

  if (listsLegs) {
    const flights = s.legs.map((l, i) => ({
      origin: i === 0 ? s.origin : l.origin,
      destination: l.destination,
      date: i === 0 ? s.departDate : l.date,
    }));
    // Straight to the first flight's results; the others are tabs there (owner 13 Oct).
    const params = new URLSearchParams({
      ...shared,
      tripRoute: "multicity",
      origin: flights[0].origin,
      destination: flights[0].destination,
      departDate: flights[0].date,
      returnDate: "",
      legs: JSON.stringify(flights),
      leg: "0",
    });
    if (s.combo) {
      writeCombo({ ...s.combo, name: "", picked: false }, params);
      if (s.hotelOut) params.set("hco", s.hotelOut);
    }
    return `/${locale}/results?${params.toString()}`;
  }

  if (s.mode === "discover") {
    const params = new URLSearchParams({
      ...shared,
      mode: "discover",
      returnDate: showReturnDate ? s.returnDate : "",
      multiDestination: String(s.tripRoute === "multicity"),
      stops: String(stopsShown),
      oneWayOnly: String(isOneWay),
      preferenceCategory: s.preferenceCategories.join(","),
      continents: s.continents.join(","),
      seasonKinds: s.seasonKinds.join(","),
    });
    if (s.combo) writeCombo(s.combo, params);
    return `/${locale}/discover-results?${params.toString()}`;
  }

  const params = new URLSearchParams({
    ...shared,
    mode: "known",
    destination: s.destination,
    returnDate: showReturnDate ? s.returnDate : "",
  });
  if (s.combo) writeCombo(s.combo, params);
  if (s.combo && isOneWay && s.hotelOut) params.set("hco", s.hotelOut);
  return `/${locale}/results?${params.toString()}`;
}

/** One of our cities (src/data cities), as the hotel search needs it. */
export interface HotelCityRef {
  nameEn: string;
  nameAr: string;
}

/** One of Agoda's other places (HotelCityInput's AgodaCityPick). */
export interface AgodaCityRef {
  id: number;
  name: string;
  nameAr: string;
  country: string;
}

export interface HotelSearch {
  /** "known" = a named hotel; "discover" = hotels in a city. */
  mode: "known" | "discover";
  hotel: string;
  /** Picked from the suggestion list (a typed name finds the wrong hotel). */
  hotelPicked: boolean;
  hotelArea: string;
  hotelLabel: string;
  areaLabel: string;
  /** What is in the city box, as typed. */
  cityText: string;
  cityEntry: HotelCityRef | null;
  agodaCity: AgodaCityRef | null;
  checkIn: string;
  checkOut: string;
  travelers: TravelerCounts;
  rooms: number;
  budget: string;
  currency: string;
  minStars: number;
  breakfast: boolean;
  prefs: HotelPrefs;
  /** «اقترح لي فندق»: the budget picks the hotels, so it is required. */
  suggest: boolean;
  v2: boolean;
}

export type HotelErrorKey = "hotel" | "city" | "departDate" | "returnDate" | "budget";
export type HotelErrorCode = "required" | "pickHotel" | "pickCity" | "positive";
export type HotelErrors = Partial<Record<HotelErrorKey, HotelErrorCode>>;

export function validateHotelSearch(s: HotelSearch): HotelErrors {
  const next: HotelErrors = {};
  if (s.mode === "known") {
    if (!s.hotel.trim()) next.hotel = "required";
    else if (!s.hotelPicked) next.hotel = "pickHotel";
  }
  if (s.mode === "discover") {
    if (!s.cityText.trim()) next.city = "required";
    else if (!s.cityEntry && !s.agodaCity) next.city = "pickCity";
  }
  if (!s.checkIn) next.departDate = "required";
  if (!s.checkOut) next.returnDate = "required";
  // A city he chose: the budget only narrows (owner 3–4 Dec); «اقترح لي فندق» picks by it.
  if (s.v2 && s.suggest && s.mode === "discover") {
    if (!s.budget) next.budget = "required";
    else if (Number(s.budget) <= 0) next.budget = "positive";
  }
  return next;
}

/** The results address: `/<locale>/hotel-results?…`. */
export function hotelSearchPath(s: HotelSearch, locale: string): string {
  const params = new URLSearchParams({
    hmode: s.mode,
    checkIn: s.checkIn,
    checkOut: s.checkOut,
    adults: String(s.travelers.adults),
    childrenAges: serializeChildrenAges(s.travelers.childrenAges),
    infants: String(s.travelers.infants),
  });
  if (s.rooms > 1) params.set("rooms", String(s.rooms));
  if (s.mode === "known") {
    if (Number(s.budget) > 0) {
      params.set("budget", String(Number(s.budget)));
      params.set("currency", s.currency);
    }
    params.set("hotel", s.hotel.trim());
    if (s.hotelArea) params.set("hotelArea", s.hotelArea);
    if (s.hotelLabel && s.hotelLabel !== s.hotel) params.set("label", s.hotelLabel);
    if (s.areaLabel && s.areaLabel !== s.hotelArea) params.set("areaLabel", s.areaLabel);
  } else {
    if (!s.cityEntry && s.agodaCity) {
      const a = s.agodaCity;
      params.set("city", a.country ? `${a.name}, ${a.country}` : a.name);
      params.set("label", locale === "ar" && a.nameAr ? a.nameAr : a.name);
      params.set("acid", String(a.id));
    }
    if (s.cityEntry) {
      params.set("city", s.cityEntry.nameEn);
      params.set("label", locale === "ar" ? s.cityEntry.nameAr : s.cityEntry.nameEn);
    }
    params.set("budget", String(Number(s.budget)));
    params.set("currency", s.currency);
    if (s.minStars) params.set("minStars", String(s.minStars));
    if (s.v2 && s.suggest) params.set("hsug", "1");
    writeHotelPrefs(s.prefs, params);
    if (s.breakfast) params.set("breakfast", "true");
  }
  return `/${locale}/hotel-results?${params.toString()}`;
}
