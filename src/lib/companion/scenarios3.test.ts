// «رفيق السفر» phase 3: plan, activities, services, seasons, visa, currency, follow-ups, typed requests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, checkAnswer, isReady, nextStep, seasonsQuery, skip, startState, stepsFor, toPlanAsk, cityPagePath } from "./scenarios.ts";
import { followUps, tripOf, type TripPlaces } from "./followups.ts";
import { intentOf, monthOf, understandLocal, type Lexicon } from "./understand.ts";
import { parseState } from "./state.ts";
import type { CityRefAnswer } from "./types.ts";

const ISTANBUL: CityRefAnswer = { country: "TR", slug: "istanbul", label: "إسطنبول" };
const PARIS: CityRefAnswer = { country: "FR", slug: "paris", label: "باريس" };
const DUBAI: CityRefAnswer = { country: "AE", slug: "dubai", label: "دبي" };
const RUH = { code: "RUH", label: "الرياض", currency: "SAR" };
const two = { party: { adults: 2, childrenAges: [], infants: 0 }, cabin: "economy" as const, rooms: 1 };

const AIRPORT: Record<string, string> = { istanbul: "IST", paris: "CDG", dubai: "DXB" };
const places: TripPlaces = {
  cityOfAirport: (c) => ({ IST: ISTANBUL, CDG: PARIS, DXB: DUBAI })[c] ?? null,
  cityByName: (n) => ({ Istanbul: ISTANBUL, Paris: PARIS, Dubai: DUBAI })[n] ?? null,
  airportOfCity: (c) => (AIRPORT[c.slug] ? { code: AIRPORT[c.slug], label: c.label } : null),
  hotelCity: (c) => ({ text: c.label, cityEntry: { nameEn: c.slug, nameAr: c.label }, agodaCity: null }),
  countryLabel: (c) => ({ TR: "تركيا", FR: "فرنسا", AE: "الإمارات" })[c] ?? c,
  visaFree: (c) => c === "AE",
};
const lex: Lexicon = {
  cities: [
    { ref: ISTANBUL, names: ["إسطنبول", "اسطنبول", "Istanbul"] },
    { ref: PARIS, names: ["باريس", "Paris"] },
    { ref: { country: "SA", slug: "madinah", label: "المدينة المنورة" }, names: ["المدينة المنورة", "Madinah"] },
  ],
  countries: [
    { code: "JP", label: "اليابان", names: ["اليابان", "Japan"] },
    { code: "TR", label: "تركيا", names: ["تركيا", "Turkey"] },
  ],
};

test("plan: city, days (1–14, same day allowed), who; interests and pace may be skipped", () => {
  let s = startState("plan");
  assert.equal(nextStep(s)?.slot, "cityRef");
  assert.equal(checkAnswer(s, "cityRef", { country: "", slug: "x", label: "" }), "pickCity");
  s = answer(s, "cityRef", ISTANBUL);
  assert.equal(checkAnswer(s, "dates", { depart: "2027-03-01", ret: "2027-03-15" }), "planDays", "15 days is over the planner's limit");
  assert.equal(checkAnswer(s, "dates", { depart: "2027-03-02", ret: "2027-03-01" }), "planDays");
  assert.equal(checkAnswer(s, "dates", { depart: "2027-03-01", ret: "2027-03-01" }), null, "one day is a plan");
  s = answer(s, "dates", { depart: "2027-03-01", ret: "2027-03-04" });
  assert.equal(nextStep(s)?.slot, "company");
  assert.equal(nextStep(s)?.skippable, false);
  s = answer(s, "company", "family_kids");
  s = skip(s, "interests");
  s = skip(s, "pace");
  assert.ok(isReady(s));
  const ask = toPlanAsk(s, "ar");
  assert.equal(ask?.guideOnly, true, "the companion never asks the AI for a plan");
  assert.deepEqual([ask?.code, ask?.slug, ask?.from, ask?.to], ["TR", "istanbul", "2027-03-01", "2027-03-04"]);
  assert.deepEqual(ask?.answers.interests, ["famous"]);
  assert.equal(ask?.answers.pace, "balanced");
  assert.equal(ask?.answers.company, "family_kids");
  assert.equal(checkAnswer(s, "interests", []), "budget", "no interest is not an answer (the page skips instead)");
});

test("activities and services: one of our cities; a budget for activities is optional", () => {
  let a = answer(startState("activities"), "cityRef", PARIS);
  assert.equal(nextStep(a)?.slot, "budget");
  assert.equal(nextStep(a)?.skippable, true);
  a = skip(a, "budget");
  assert.ok(isReady(a));
  // One priced service today: no question with a single answer.
  const sv = startState("services");
  assert.deepEqual(stepsFor(sv).map((x) => x.slot), ["cityRef"]);
  assert.ok(isReady(answer(sv, "cityRef", PARIS)));
  assert.equal(cityPagePath("ar", PARIS, { view: "activities" }), "/ar/attractions/FR/paris?view=activities");
});

test("seasons: a month, optional continents and kinds, in the query", () => {
  let s = startState("seasons");
  assert.equal(checkAnswer(s, "month", 13), "dates");
  s = answer(s, "month", 3);
  assert.equal(seasonsQuery(s, "ar"), null, "not ready before the preferences are given or skipped");
  s = answer(s, "seasonPrefs", { continents: ["europe", "asia"], seasonKinds: ["spring"] });
  assert.equal(seasonsQuery(s, "en"), "m=3&l=en&c=europe%2Casia&k=spring");
  assert.equal(seasonsQuery(skip(answer(startState("seasons"), "month", 7), "seasonPrefs"), "ar"), "m=7&l=ar");
});

test("visa: nationality then country; a Saudi passport is not asked about Saudi Arabia", () => {
  let s = startState("visa");
  assert.equal(nextStep(s)?.slot, "nationality");
  s = answer(s, "nationality", "sa");
  assert.equal(checkAnswer(s, "country", { code: "SA", label: "السعودية" }), "pickCountry");
  assert.equal(checkAnswer(s, "country", { code: "tr", label: "" }), "pickCountry");
  s = answer(s, "country", { code: "TR", label: "تركيا" });
  assert.ok(isReady(s));
  // Another nationality may ask about Saudi Arabia; switching back to Saudi drops it.
  let o = answer(answer(startState("visa"), "nationality", "other"), "country", { code: "SA", label: "السعودية" });
  assert.equal(o.slots.country?.code, "SA");
  o = answer(o, "nationality", "sa");
  assert.equal(o.slots.country, undefined);
});

test("currency: two different currencies and an amount", () => {
  const s = startState("currency");
  assert.equal(checkAnswer(s, "money", { from: "SAR", to: "SAR", amount: "100" }), "currency");
  assert.equal(checkAnswer(s, "money", { from: "SAR", to: "TRY", amount: "0" }), "budget");
  assert.ok(isReady(answer(s, "money", { from: "SAR", to: "TRY", amount: "250" })));
});

test("follow-ups after a return flight: hotel, plan, activities, services, visa, budget — filled", () => {
  let s = startState("flights");
  s = answer(s, "tripRoute", "roundtrip");
  s = answer(s, "origin", RUH);
  s = answer(s, "destination", { code: "IST", label: "إسطنبول" });
  s = answer(s, "dates", { depart: "2027-03-01", ret: "2027-03-06" });
  s = answer(s, "travelers", two);
  const next = followUps(s, places);
  assert.deepEqual(next.map((f) => f.intent), ["hotels", "plan", "activities", "services", "visa", "budget"]);
  const hotel = next[0].state;
  assert.equal(hotel.slots.city?.text, "إسطنبول");
  assert.deepEqual(hotel.slots.dates, { depart: "2027-03-01", ret: "2027-03-06" });
  assert.deepEqual(hotel.slots.travelers, two);
  assert.deepEqual(hotel.past, ["flights"]);
  assert.equal(nextStep(next[1].state)?.slot, "company", "the plan asks only who travels next");
  assert.equal(next[4].state.slots.country?.code, "TR");
  assert.equal(nextStep(next[4].state)?.slot, "nationality", "the passport is still his to say");
  assert.ok(isReady(next[5].state) === false && nextStep(next[5].state)?.slot === "style");
  // After the hotel: flights already done, hotels too.
  const after = followUps(hotel, places).map((f) => f.intent);
  assert.ok(!after.includes("flights") && !after.includes("hotels"));
});

test("follow-ups: no visa step where a Saudi passport needs none; flight + hotel covers both", () => {
  let s = answer(startState("combo"), "tripRoute", "roundtrip");
  s = answer(s, "origin", RUH);
  s = answer(s, "destination", { code: "DXB", label: "دبي" });
  const next = followUps(s, places).map((f) => f.intent);
  assert.ok(!next.includes("visa"));
  assert.ok(!next.includes("flights") && !next.includes("hotels"));
  assert.deepEqual(followUps(startState("seasons"), places), [], "nothing known, nothing offered");
});

test("follow-ups: from a plan, the flight there keeps the dates; a long plan's dates still fit a hotel", () => {
  let s = answer(startState("plan"), "cityRef", PARIS);
  s = answer(s, "dates", { depart: "2027-05-01", ret: "2027-05-05" });
  const f = followUps(s, places).find((x) => x.intent === "flights")!;
  assert.equal(f.state.slots.destination?.code, "CDG");
  assert.equal(f.state.slots.tripRoute, "roundtrip");
  assert.deepEqual(f.state.slots.dates, { depart: "2027-05-01", ret: "2027-05-05" });
  assert.equal(nextStep(f.state)?.slot, "origin");
  assert.equal(tripOf(s, places).city?.slug, "paris");
});

test("typed requests: the service and the place, read on the device", () => {
  assert.equal(intentOf("أبي تأشيرة اليابان"), "visa");
  assert.equal(intentOf("ابي فندق في اسطنبول"), "hotels");
  assert.equal(intentOf("اقترح لي فندق في دبي"), "suggestHotel");
  assert.equal(intentOf("تذاكر طيران وفندق لباريس"), "combo");
  assert.equal(intentOf("تذاكر طيران للرياض"), "flights");
  assert.equal(intentOf("جولات في اسطنبول"), "activities");
  assert.equal(intentOf("أبي خطة سياحية لباريس"), "plan");
  assert.equal(intentOf("وين أسافر في مارس"), "suggest");
  assert.equal(intentOf("أفضل وقت للسفر في مارس"), "seasons");
  assert.equal(intentOf("Hotels in Paris"), "hotels");
  assert.equal(intentOf("مرحبا"), null);
  assert.equal(monthOf("في شهر مارس"), 3);
  assert.equal(monthOf("in October"), 10);

  const visa = understandLocal("أبي تأشيرة اليابان", lex, places);
  assert.equal(visa.kind, "service");
  if (visa.kind === "service") assert.equal(visa.state.slots.country?.code, "JP");
  const plan = understandLocal("أبي خطة سياحية لباريس", lex, places);
  if (plan.kind === "service") assert.equal(plan.state.slots.cityRef?.slug, "paris");
  const fl = understandLocal("طيران الى اسطنبول", lex, places);
  if (fl.kind === "service") assert.equal(fl.state.slots.destination?.code, "IST");
  // «المدينة المنورة», not a shorter name inside it.
  const madinah = understandLocal("خطة في المدينة المنورة", lex, places);
  if (madinah.kind === "service") assert.equal(madinah.state.slots.cityRef?.slug, "madinah");
  assert.deepEqual(understandLocal("اسطنبول", lex, places), { kind: "place", city: ISTANBUL });
  assert.deepEqual(understandLocal("كيف حالك", lex, places), { kind: "none" });
});

test("state keeps the new answers and the services done; refuses a broken one", () => {
  let s = answer(startState("plan"), "cityRef", ISTANBUL);
  s = answer(s, "company", "couple");
  s = answer(s, "interests", ["history", "food"]);
  s = { ...s, past: ["flights"] };
  assert.deepEqual(parseState(JSON.stringify(s)), s);
  assert.equal(parseState(JSON.stringify({ ...s, slots: { ...s.slots, company: "aliens" } })), null);
  assert.equal(parseState(JSON.stringify({ ...s, slots: { month: 13 } })), null);
  // A bad «past» list is dropped, not the conversation.
  assert.equal(parseState(JSON.stringify({ ...s, past: ["nope"] }))?.past, undefined);
});
