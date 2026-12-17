/**
 * «رفيق السفر» — what a conversation holds (design:
 * docs/superpowers/specs/2026-12-09-travel-companion-design.md §7.3).
 * Phase 1: flights, hotels in a city, a named hotel, flight + hotel.
 * Phase 2: suggest a destination, suggest a hotel, the budget a trip needs.
 * Phase 3: a day plan, activities, services, seasons, visa, currency.
 */

import type { Cabin, DestinationCategory, FlightRoute, TravelerCounts } from "../types.ts";
import type { Continent } from "../countries.ts";
import type { SeasonKind } from "../travelSeason/kinds.ts";
import type { DepSlot } from "../flightPrefs.ts";
import type { HotelPrefs } from "../hotelPrefs.ts";
import type { AgodaCityRef, FlightLeg, HotelCityRef } from "../searchUrls.ts";

export type Intent =
  | "flights"
  | "hotels"
  | "hotel"
  | "combo"
  | "suggest"
  | "suggestHotel"
  | "budget"
  | "plan"
  | "activities"
  | "services"
  | "seasons"
  | "visa"
  | "currency";

/** «خطة سياحية»: who travels, how full a day is (the city planner's own answers, src/lib/ai/plan.ts). */
export const PLAN_COMPANY = ["solo", "couple", "family_kids", "family_adults", "friends", "seniors"] as const;
export type PlanCompany = (typeof PLAN_COMPANY)[number];
export const PLAN_INTERESTS = [
  "famous",
  "history",
  "islamic",
  "museums",
  "art",
  "oldtown",
  "nature",
  "mountains",
  "beaches",
  "relax",
  "kids",
  "malls",
  "souqs",
  "food",
  "modern",
  "photo",
  "night",
  "churches",
] as const;
export type PlanInterest = (typeof PLAN_INTERESTS)[number];
export const PLAN_PACE = ["relaxed", "balanced", "packed"] as const;
export type PlanPace = (typeof PLAN_PACE)[number];
/**
 * «تخصيص أدق» (owner 16 Dec): the city planner's extra questions, asked only
 * when he picks it — the same values as src/lib/ai/plan.ts (START, MOVE, SPEND, FOOD).
 */
export const PLAN_TAILOR = ["yes", "no"] as const;
export const PLAN_START = ["early", "normal", "late"] as const;
export const PLAN_MOVE = ["walk_transit", "taxi", "car"] as const;
export const PLAN_SPEND = ["budget", "mid", "luxury"] as const;
export const PLAN_FOOD = ["local", "international", "fine", "quick"] as const;
/** The planner's limit (cleanPlanRequest): 1 to 14 days. */
export const PLAN_MAX_DAYS = 14;
/** The planner takes at most this many interests. */
export const PLAN_MAX_INTERESTS = 8;

/**
 * «خدمات السفر»: only the services with a live price (owner Q2, 9 Dec);
 * eSIM, cars, luggage, insurance join once a price source exists.
 */
export const PRICED_SERVICES = ["transfer"] as const;
export type ServiceKind = (typeof PRICED_SERVICES)[number];

export type Nationality = "sa" | "other";

/** «اقترح لي وجهة»: a flight alone, or a flight and a hotel. */
export type SuggestWith = "flight" | "combo";
/** «ميزانية رحلتي»: a place (city or country, from the airport list) or a named hotel. */
export type BudgetTarget = "place" | "hotel";
export type SpendStyle = "budget" | "mid" | "luxury";

export type SlotId =
  | "tripRoute"
  | "origin"
  | "destination"
  | "dates"
  | "legs"
  | "hotelOut"
  | "city"
  | "hotelName"
  | "travelers"
  | "budget"
  | "flightPrefs"
  | "hotelPrefs"
  | "stops"
  | "suggestWith"
  | "hotelBudget"
  | "suggestPrefs"
  | "target"
  | "style"
  | "cityRef"
  | "company"
  | "interests"
  | "pace"
  | "service"
  | "month"
  | "seasonPrefs"
  | "nationality"
  | "country"
  | "money"
  | "tailor"
  | "start"
  | "move"
  | "spend"
  | "food";

/** An airport or city picked from the list: its code and how it reads. */
export interface PlaceAnswer {
  code: string;
  label: string;
  /**
   * Departure only: the currency the forms would use from this airport
   * (currencyForOrigin), so a search without a budget is shown in the same
   * currency as from the forms, and a hotel budget reads in it.
   */
  currency?: string;
}

/** Departure and return (`ret` "" for one way). Hotels: check-in and check-out. */
export interface DatesAnswer {
  depart: string;
  ret: string;
}

export interface TravelersAnswer {
  party: TravelerCounts;
  cabin: Cabin;
  rooms: number;
}

export interface BudgetAnswer {
  amount: string;
  currency: string;
}

export interface FlightPrefsAnswer {
  directOnly: boolean;
  baggageIncluded: boolean;
  depSlots: DepSlot[];
}

export interface HotelPrefsAnswer {
  minStars: number;
  breakfast: boolean;
  prefs: HotelPrefs;
  /** Flight + hotel: the hotel's own budget for the whole stay, digits ("" = none). */
  hotelBudget: string;
}

/** «اقترح لي وجهة»: what shapes the suggestions (all optional). */
export interface SuggestPrefsAnswer {
  continents: Continent[];
  categories: DestinationCategory[];
  seasonKinds: SeasonKind[];
  directOnly: boolean;
  /** With a hotel: the lowest star class (0 = any). */
  minStars: number;
}

/** One of our cities (a city page exists): its country, its slug, how it reads. */
export interface CityRefAnswer {
  country: string;
  slug: string;
  label: string;
}

/** A country, by its ISO code. */
export interface CountryAnswer {
  code: string;
  label: string;
}

/** «مواسم السفر»: what narrows the month's destinations (all optional). */
export interface SeasonPrefsAnswer {
  continents: Continent[];
  seasonKinds: SeasonKind[];
}

/** «العملة»: the two currencies and the amount, digits. */
export interface MoneyAnswer {
  from: string;
  to: string;
  amount: string;
}

export interface CityAnswer {
  /** As typed / shown. */
  text: string;
  cityEntry: HotelCityRef | null;
  agodaCity: AgodaCityRef | null;
}

export interface HotelNameAnswer {
  name: string;
  area: string;
  label: string;
  areaLabel: string;
  /** Picked from the suggestion list (a typed name finds the wrong hotel). */
  picked: boolean;
}

export interface SlotValues {
  tripRoute: FlightRoute;
  origin: PlaceAnswer;
  destination: PlaceAnswer;
  dates: DatesAnswer;
  /** Multi-city: every flight; the first one's origin is the `origin` answer. */
  legs: FlightLeg[];
  hotelOut: string;
  city: CityAnswer;
  hotelName: HotelNameAnswer;
  travelers: TravelersAnswer;
  budget: BudgetAnswer;
  flightPrefs: FlightPrefsAnswer;
  hotelPrefs: HotelPrefsAnswer;
  /** Several countries: how many (0 = we choose). */
  stops: number;
  suggestWith: SuggestWith;
  /** The hotel's budget for the whole stay, digits, in the trip's currency. */
  hotelBudget: string;
  suggestPrefs: SuggestPrefsAnswer;
  target: BudgetTarget;
  style: SpendStyle;
  cityRef: CityRefAnswer;
  company: PlanCompany;
  interests: PlanInterest[];
  pace: PlanPace;
  service: ServiceKind;
  /** «مواسم السفر»: 1–12. */
  month: number;
  seasonPrefs: SeasonPrefsAnswer;
  nationality: Nationality;
  country: CountryAnswer;
  money: MoneyAnswer;
  /** «تخصيص أدق»: «yes» asks the four below, «no» shows the plan. */
  tailor: (typeof PLAN_TAILOR)[number];
  start: (typeof PLAN_START)[number];
  move: (typeof PLAN_MOVE)[number];
  spend: (typeof PLAN_SPEND)[number];
  food: (typeof PLAN_FOOD)[number];
}

export interface CompanionState {
  v: 1;
  intent: Intent | null;
  slots: Partial<SlotValues>;
  /** Optional steps he chose to skip. */
  skipped: SlotId[];
  /** The search was opened (he may come back for the next step). */
  done: boolean;
  /**
   * The services already done for this trip (a follow-up carries them on), so
   * the next steps offered are the ones he has not done yet (design §7.6).
   */
  past?: Intent[];
  /**
   * «ملخص رحلتك» (phase 4): the services finished earlier for this trip, in
   * order — only what we really hold (no prices, no picks made on partner pages).
   */
  trail?: TrailStep[];
  /** This conversation was opened from a follow-up card. */
  fu?: true;
  /**
   * Started from the journey's start screen (owner 15 Dec): flight + hotel
   * asks «فندقك» after the flight, like the form. The v1 companion has none.
   */
  j?: 1;
  /** What earlier services of the trip knew (a visa follow-up carries no dates, the summary still has them). */
  trip?: TripFacts;
}

/** The trip as told so far: the city, the days, how many travel. */
export interface TripFacts {
  city?: CityRefAnswer;
  depart?: string;
  ret?: string;
  pax?: number;
}

/** One finished service of the trip. */
export interface TrailStep {
  i: Intent;
  /** Its results page on our site, when one was opened. */
  h?: string;
  /** Its first day (YYYY-MM-DD): the results link is not offered once it has passed. */
  d?: string;
  /** Opened from a follow-up card. */
  f?: 1;
}

export type StepInput =
  | "chips"
  | "airport"
  /** «رفيق السفر» flights (owner 17 Dec): from ← to on one card, with a swap button. */
  | "routePair"
  /** «رفيق السفر» flights: the one preference the form has for a known destination — direct only. */
  | "directOnly"
  | "dateRange"
  | "date"
  | "legs"
  | "hotelCity"
  | "hotelName"
  | "travelers"
  | "budget"
  | "flightPrefs"
  | "hotelPrefs"
  | "suggestPrefs"
  | "hotelBudget"
  | "ourCity"
  | "interests"
  | "month"
  | "seasonPrefs"
  | "country"
  | "money";

export interface Step {
  slot: SlotId;
  input: StepInput;
  /** Key of the question in the dictionary's `companion` section. */
  questionKey: string;
  /** Optional: offers «تخطّي». */
  skippable: boolean;
  /** Ready answers for a chips step: value + its dictionary key. */
  chips?: { value: string; labelKey: string }[];
}

/** Why an answer is not taken: the step stays open with this message. */
export type AnswerError =
  | "pickPlace"
  | "samePlace"
  | "pickCity"
  | "pickHotel"
  | "dates"
  | "legs"
  | "hotelOut"
  | "budget"
  | "stopsShort"
  | "planDays"
  | "pickCountry"
  | "currency";
