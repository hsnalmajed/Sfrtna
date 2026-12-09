/**
 * «رفيق السفر» — what a conversation holds (design:
 * docs/superpowers/specs/2026-12-09-travel-companion-design.md §7.3).
 * Phase 1: flights, hotels in a city, a named hotel, flight + hotel.
 */

import type { Cabin, FlightRoute, TravelerCounts } from "../types.ts";
import type { DepSlot } from "../flightPrefs.ts";
import type { HotelPrefs } from "../hotelPrefs.ts";
import type { AgodaCityRef, FlightLeg, HotelCityRef } from "../searchUrls.ts";

export type Intent = "flights" | "hotels" | "hotel" | "combo";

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
  | "hotelPrefs";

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
}

export interface CompanionState {
  v: 1;
  intent: Intent | null;
  slots: Partial<SlotValues>;
  /** Optional steps he chose to skip. */
  skipped: SlotId[];
  /** The search was opened (he may come back for the next step). */
  done: boolean;
}

export type StepInput =
  | "chips"
  | "airport"
  | "dateRange"
  | "date"
  | "legs"
  | "hotelCity"
  | "hotelName"
  | "travelers"
  | "budget"
  | "flightPrefs"
  | "hotelPrefs";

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
export type AnswerError = "pickPlace" | "samePlace" | "pickCity" | "pickHotel" | "dates" | "legs" | "hotelOut" | "budget";
