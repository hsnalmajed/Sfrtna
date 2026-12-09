// «رفيق السفر» phase 2: suggest a destination, suggest a hotel, the budget a trip needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, checkAnswer, isReady, nextStep, resultsPath, searchFromBudget, skip, startState, stepsFor, stopChoices, toBudgetAsk } from "./scenarios.ts";
import type { CompanionState } from "./types.ts";

const iata = (x: string) => (/^[A-Z]{3}$/.test(x) ? x : null);
const RUH = { code: "RUH", label: "الرياض", currency: "SAR" };
const IST = { code: "IST", label: "إسطنبول" };
const CDG = { code: "CDG", label: "باريس" };
const two = { party: { adults: 2, childrenAges: [7], infants: 0 }, cabin: "economy" as const, rooms: 1 };
const q = (href: string | null) => new URLSearchParams((href ?? "").split("?")[1] ?? "");

function suggestUpTo(route: "roundtrip" | "oneway" | "multicity", withWhat: "flight" | "combo"): CompanionState {
  let s = startState("suggest");
  s = answer(s, "origin", RUH);
  s = answer(s, "tripRoute", route);
  s = answer(s, "dates", { depart: "2027-01-10", ret: route === "oneway" ? "" : "2027-01-22" });
  if (route === "multicity") s = answer(s, "stops", 3);
  s = answer(s, "suggestWith", withWhat);
  s = answer(s, "travelers", two);
  return s;
}

test("suggest: the budget is required, the preferences are not", () => {
  const s = suggestUpTo("roundtrip", "flight");
  const b = nextStep(s);
  assert.equal(b?.slot, "budget");
  assert.equal(b?.skippable, false);
  assert.equal(skip(s, "budget"), s);
  assert.equal(checkAnswer(s, "budget", { amount: "0", currency: "SAR" }), "budget");
});

test("suggest, flight only: opens discover-results with the form's own parameters", () => {
  let s = answer(suggestUpTo("roundtrip", "flight"), "budget", { amount: "4000", currency: "SAR" });
  s = answer(s, "suggestPrefs", { continents: ["europe"], categories: ["beach"], seasonKinds: [], directOnly: true, minStars: 0 });
  assert.equal(isReady(s), true);
  const href = resultsPath(s, "ar", iata);
  assert.ok(href?.startsWith("/ar/discover-results?"), href ?? "");
  const p = q(href);
  assert.equal(p.get("mode"), "discover");
  assert.equal(p.get("budget"), "4000");
  assert.equal(p.get("continents"), "europe");
  assert.equal(p.get("preferenceCategory"), "beach");
  assert.equal(p.get("directOnly"), "true");
  assert.equal(p.get("cmp"), "1");
});

test("suggest with a hotel: the hotel budget is asked and required, and travels with the search", () => {
  let s = answer(suggestUpTo("roundtrip", "combo"), "budget", { amount: "4000", currency: "SAR" });
  assert.equal(nextStep(s)?.slot, "hotelBudget");
  assert.equal(checkAnswer(s, "hotelBudget", ""), "budget");
  s = answer(s, "hotelBudget", "3000");
  s = skip(s, "suggestPrefs");
  const href = resultsPath(s, "ar", iata);
  assert.ok(href?.includes("discover-results"), href ?? "");
  assert.ok(Object.values(Object.fromEntries(q(href))).includes("3000"), "hotel budget in the address");
});

test("suggest, several countries: needs 4 nights; the count offered follows the nights", () => {
  let s = answer(answer(startState("suggest"), "origin", RUH), "tripRoute", "multicity");
  assert.equal(checkAnswer(s, "dates", { depart: "2027-01-10", ret: "2027-01-12" }), "stopsShort");
  s = answer(s, "dates", { depart: "2027-01-10", ret: "2027-01-17" }); // 7 nights
  assert.deepEqual(stopChoices(s), [2]);
  assert.equal(checkAnswer(s, "stops", 3), "stopsShort");
  s = answer(s, "stops", 2);
  // Fewer nights than the count needs clears it.
  s = answer(s, "dates", { depart: "2027-01-10", ret: "2027-01-22" });
  assert.equal(s.slots.stops, 2);
  const many = answer(answer(s, "dates", { depart: "2027-01-10", ret: "2027-01-24" }), "stops", 4);
  assert.equal(answer(many, "dates", { depart: "2027-01-10", ret: "2027-01-18" }).slots.stops, undefined);
});

test("suggest a hotel: city, stay, party, required budget → hotel-results with hsug=1", () => {
  let s = startState("suggestHotel");
  s = answer(s, "city", { text: "إسطنبول", cityEntry: { nameEn: "Istanbul", nameAr: "إسطنبول" }, agodaCity: null });
  s = answer(s, "dates", { depart: "2027-01-10", ret: "2027-01-14" });
  s = answer(s, "travelers", two);
  assert.equal(nextStep(s)?.skippable, false);
  s = answer(s, "budget", { amount: "2500", currency: "SAR" });
  s = skip(s, "hotelPrefs");
  const p = q(resultsPath(s, "ar", iata));
  assert.equal(p.get("hsug"), "1");
  assert.equal(p.get("budget"), "2500");
  assert.equal(p.get("city"), "Istanbul");
});

test("budget: return to a place → the request the estimate route reads", () => {
  let s = startState("budget");
  s = answer(s, "tripRoute", "roundtrip");
  s = answer(s, "origin", RUH);
  s = answer(s, "target", "place");
  s = answer(s, "destination", IST);
  s = answer(s, "dates", { depart: "2027-01-10", ret: "2027-01-15" });
  s = answer(s, "travelers", { ...two, rooms: 2 });
  assert.equal(nextStep(s)?.slot, "style");
  s = answer(s, "style", "luxury");
  assert.equal(resultsPath(s, "ar", iata), null, "answered in the conversation");
  const a = toBudgetAsk(s);
  assert.deepEqual(
    { route: a?.tripRoute, o: a?.origin, d: a?.destination, from: a?.from, to: a?.to, rooms: a?.rooms, style: a?.style, cur: a?.currency, hotel: a?.hotel },
    { route: "roundtrip", o: "RUH", d: "IST", from: "2027-01-10", to: "2027-01-15", rooms: 2, style: "luxury", cur: "SAR", hotel: null },
  );
});

test("budget: one way asks the last hotel night; a named hotel replaces the place", () => {
  let s = answer(answer(startState("budget"), "tripRoute", "oneway"), "origin", RUH);
  s = answer(s, "target", "hotel");
  assert.equal(nextStep(s)?.slot, "hotelName");
  s = answer(s, "hotelName", { name: "Lafif Hotel", area: "Medina, Saudi Arabia", label: "", areaLabel: "", picked: true });
  s = answer(s, "dates", { depart: "2027-01-10", ret: "" });
  assert.equal(nextStep(s)?.slot, "hotelOut");
  assert.equal(checkAnswer(s, "hotelOut", "2027-01-09"), "hotelOut");
  s = answer(s, "hotelOut", "2027-01-13");
  s = answer(answer(s, "travelers", two), "style", "mid");
  const a = toBudgetAsk(s);
  assert.equal(a?.to, "2027-01-13");
  assert.deepEqual(a?.hotel, { name: "Lafif Hotel", area: "Medina, Saudi Arabia" });
  assert.equal(a?.destination, "");
  // «ابحث»: the named hotel's own prices for the same stay.
  const next = searchFromBudget(s, { flights: 900, hotel: null });
  assert.equal(next?.intent, "hotel");
  assert.equal(next && isReady(next), true);
  assert.deepEqual(next?.slots.dates, { depart: "2027-01-10", ret: "2027-01-13" });
});

test("budget: several cities → every flight; a last night is asked only when the trip ends away from home", () => {
  let s = answer(answer(startState("budget"), "tripRoute", "multicity"), "origin", RUH);
  assert.ok(!stepsFor(s).some((x) => x.slot === "target"));
  const home = [
    { origin: "RUH", destination: "IST", date: "2027-01-10" },
    { origin: "IST", destination: "CDG", date: "2027-01-14" },
    { origin: "CDG", destination: "RUH", date: "2027-01-18" },
  ];
  const back = answer(s, "legs", home);
  assert.equal(nextStep(back)?.slot, "travelers");
  s = answer(s, "legs", home.slice(0, 2));
  assert.equal(nextStep(s)?.slot, "hotelOut");
  assert.equal(checkAnswer(s, "hotelOut", "2027-01-14"), "hotelOut");
  s = answer(answer(answer(s, "hotelOut", "2027-01-18"), "travelers", two), "style", "budget");
  const a = toBudgetAsk(s);
  assert.equal(a?.legs.length, 2);
  assert.equal(a?.from, "2027-01-10");
  assert.equal(a?.to, "2027-01-18");
  // «ابحث»: flight + hotel over the same flights, the live figures +10 % as its budgets.
  const next = searchFromBudget(s, { flights: 3000, hotel: 2000 });
  assert.equal(next?.intent, "combo");
  assert.equal(next?.slots.budget?.amount, "3500");
  assert.equal(next?.slots.hotelPrefs?.hotelBudget, "2500");
  assert.equal(next?.slots.legs?.length, 2);
});

test("budget: a different target clears the place; a missing live figure leaves that budget open", () => {
  let s = answer(answer(answer(startState("budget"), "tripRoute", "roundtrip"), "origin", RUH), "target", "place");
  s = answer(s, "destination", CDG);
  s = answer(s, "target", "hotel");
  assert.equal(s.slots.destination, undefined);
  let r = answer(answer(answer(startState("budget"), "tripRoute", "roundtrip"), "origin", RUH), "target", "place");
  r = answer(answer(answer(r, "destination", IST), "dates", { depart: "2027-01-10", ret: "2027-01-15" }), "travelers", two);
  r = answer(r, "style", "mid");
  const next = searchFromBudget(r, { flights: null, hotel: null });
  assert.equal(next?.slots.budget, undefined);
  assert.deepEqual(next?.skipped, ["budget"]);
  assert.equal(nextStep(next as CompanionState)?.slot, "flightPrefs");
});
