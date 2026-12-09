// «رفيق السفر» phase 1: the questions of each service and what an answer does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, checkAnswer, dropPastDates, isReady, nextStep, resultsPath, searchErrors, skip, startState, stepsFor, tripCurrency } from "./scenarios.ts";
import { flightSearchPath } from "../searchUrls.ts";
import type { CompanionState } from "./types.ts";

const iata = (x: string) => (/^[A-Z]{3}$/.test(x) ? x : null);
const RUH = { code: "RUH", label: "الرياض" };
const IST = { code: "IST", label: "إسطنبول" };
const party = { party: { adults: 2, childrenAges: [7], infants: 1 }, cabin: "economy" as const, rooms: 1 };

/** A flights conversation answered up to (not including) the optional steps. */
function flightsTo(route: "roundtrip" | "oneway", intent: "flights" | "combo" = "flights"): CompanionState {
  let s = startState(intent);
  s = answer(s, "tripRoute", route);
  s = answer(s, "origin", RUH);
  s = answer(s, "destination", IST);
  s = answer(s, "dates", { depart: "2026-12-17", ret: route === "roundtrip" ? "2026-12-24" : "" });
  return s;
}

test("flights: asks the route, then from, to, dates; an answered origin is not asked again", () => {
  let s = startState("flights");
  assert.equal(nextStep(s)?.slot, "tripRoute");
  s = answer(s, "origin", RUH); // filled from where he is
  s = answer(s, "tripRoute", "roundtrip");
  assert.equal(nextStep(s)?.slot, "destination");
});

test("the route decides the dates question: range, one day, or the flights list", () => {
  const at = (route: "roundtrip" | "oneway" | "multicity") => {
    const s = answer(answer(startState("flights"), "tripRoute", route), "origin", RUH);
    return stepsFor(s).map((x) => `${x.slot}:${x.input}`);
  };
  assert.ok(at("roundtrip").includes("dates:dateRange"));
  assert.ok(at("oneway").includes("dates:date"));
  assert.ok(at("multicity").includes("legs:legs"));
  assert.ok(!at("multicity").some((x) => x.startsWith("destination") || x.startsWith("dates")));
});

test("budget and preferences are optional: skipped, the search is ready", () => {
  let s = answer(flightsTo("roundtrip"), "travelers", party);
  const b = nextStep(s);
  assert.equal(b?.slot, "budget");
  assert.equal(b?.skippable, true);
  s = skip(s, "budget");
  s = skip(s, "flightPrefs");
  assert.equal(nextStep(s), null);
  assert.equal(isReady(s), true);
});

test("a required step cannot be skipped", () => {
  const s = startState("hotels");
  assert.equal(skip(s, "city"), s);
});

test("a new origin keeps the multi-city flights (first one leaves from it), unless it flies there; a new route clears the dates", () => {
  let s = answer(answer(startState("flights"), "tripRoute", "multicity"), "origin", RUH);
  s = answer(s, "legs", [
    { origin: "RUH", destination: "IST", date: "2026-12-17" },
    { origin: "IST", destination: "CDG", date: "2026-12-20" },
  ]);
  const jed = answer(s, "origin", { code: "JED", label: "جدة" });
  assert.equal(jed.slots.legs?.length, 2);
  assert.equal(jed.slots.legs?.[0].origin, "JED");
  assert.equal(jed.slots.legs?.[1].origin, "IST");
  assert.equal(answer(s, "origin", IST).slots.legs, undefined);
  const r = answer(flightsTo("roundtrip"), "tripRoute", "oneway");
  assert.equal(r.slots.dates, undefined);
});

test("one currency: the budget's, else the departure airport's, else riyals", () => {
  let s = startState("combo");
  assert.equal(tripCurrency(s), "SAR");
  s = answer(s, "origin", { code: "DXB", label: "دبي", currency: "AED" });
  assert.equal(tripCurrency(s), "AED");
  s = answer(s, "budget", { amount: "3000", currency: "USD" });
  assert.equal(tripCurrency(s), "USD");
});

test("a conversation opened again later asks past dates again", () => {
  const s = answer(flightsTo("oneway", "combo"), "hotelOut", "2026-12-21");
  const later = dropPastDates(s, "2026-12-18");
  assert.equal(later.slots.dates, undefined);
  assert.equal(later.slots.hotelOut, undefined);
  assert.equal(later.slots.destination?.code, "IST");
  assert.equal(nextStep(later)?.slot, "dates");
  assert.equal(dropPastDates(s, "2026-12-10"), s);
});

test("flight + hotel, one way: the hotel check-out is asked and cleared when the departure moves past it", () => {
  let s = flightsTo("oneway", "combo");
  assert.equal(nextStep(s)?.slot, "hotelOut");
  s = answer(s, "hotelOut", "2026-12-21");
  assert.equal(s.slots.hotelOut, "2026-12-21");
  s = answer(s, "dates", { depart: "2026-12-22", ret: "" });
  assert.equal(s.slots.hotelOut, undefined);
  assert.ok(!stepsFor(flightsTo("roundtrip", "combo")).some((x) => x.slot === "hotelOut"));
});

test("a named hotel never asks a budget", () => {
  assert.ok(!stepsFor(startState("hotel")).some((x) => x.slot === "budget"));
});

test("answers the search would refuse are not taken", () => {
  const s = answer(startState("flights"), "origin", RUH);
  assert.equal(checkAnswer(s, "destination", RUH), "samePlace");
  assert.equal(answer(s, "destination", RUH), s);
  assert.equal(checkAnswer(s, "origin", { code: "", label: "Riyad" }), "pickPlace");
  const h = startState("hotels");
  const typed = { text: "Medinaa", cityEntry: null, agodaCity: null };
  assert.equal(checkAnswer(h, "city", typed), "pickCity");
  assert.equal(answer(h, "city", typed), h);
  const n = startState("hotel");
  assert.equal(checkAnswer(n, "hotelName", { name: "Hilton", area: "", label: "", areaLabel: "", picked: false }), "pickHotel");
  assert.equal(checkAnswer(h, "dates", { depart: "2026-12-20", ret: "2026-12-17" }), "dates");
  assert.equal(checkAnswer(h, "budget", { amount: "0", currency: "SAR" }), "budget");
});

test("the results address is the forms' own, marked for the way back", () => {
  let s = answer(flightsTo("roundtrip"), "travelers", party);
  s = skip(skip(s, "budget"), "flightPrefs");
  const p = resultsPath(s, "ar", iata);
  const same = flightSearchPath(
    {
      mode: "known",
      tripRoute: "roundtrip",
      origin: "RUH",
      destination: "IST",
      departDate: "2026-12-17",
      returnDate: "2026-12-24",
      legs: [],
      travelers: party.party,
      cabin: "economy",
      depSlots: [],
      budget: "",
      currency: "SAR",
      directOnly: false,
      baggageIncluded: false,
      stopCount: 0,
      preferenceCategories: [],
      continents: [],
      seasonKinds: [],
      combo: null,
      hotelOut: "",
      v2: true,
    },
    "ar",
  );
  assert.equal(p, `${same}&cmp=1`);
});

test("not ready, or refused by the forms' checks → no address", () => {
  assert.equal(resultsPath(flightsTo("roundtrip"), "ar", iata), null);
  let s = answer(flightsTo("roundtrip"), "travelers", party);
  s = skip(skip(s, "budget"), "flightPrefs");
  const unknown = () => null; // nothing resolves
  assert.ok(Object.keys(searchErrors(s, unknown)).length > 0);
  assert.equal(resultsPath(s, "ar", unknown), null);
});

test("hotels in a city and a named hotel open the hotel results", () => {
  let h = startState("hotels");
  h = answer(h, "city", { text: "المدينة المنورة", cityEntry: { nameEn: "Medina", nameAr: "المدينة المنورة" }, agodaCity: null });
  h = answer(h, "dates", { depart: "2026-12-17", ret: "2026-12-20" });
  h = answer(h, "travelers", { ...party, rooms: 2 });
  h = skip(skip(h, "budget"), "hotelPrefs");
  const p = resultsPath(h, "ar", iata) as string;
  const u = new URL(p, "https://x");
  assert.equal(u.pathname, "/ar/hotel-results");
  assert.equal(u.searchParams.get("hmode"), "discover");
  assert.equal(u.searchParams.get("city"), "Medina");
  assert.equal(u.searchParams.get("rooms"), "2");
  assert.equal(u.searchParams.get("childrenAges"), "7");
  assert.equal(u.searchParams.get("infants"), "1");
  assert.equal(u.searchParams.get("cmp"), "1");

  let n = startState("hotel");
  n = answer(n, "hotelName", { name: "Hilton Riyadh", area: "Riyadh", label: "هيلتون الرياض", areaLabel: "", picked: true });
  n = answer(n, "dates", { depart: "2026-12-17", ret: "2026-12-20" });
  n = answer(n, "travelers", party);
  const k = new URL(resultsPath(n, "ar", iata) as string, "https://x");
  assert.equal(k.searchParams.get("hmode"), "known");
  assert.equal(k.searchParams.get("hotel"), "Hilton Riyadh");
});
