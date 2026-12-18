// «رفيق السفر» phase 1 (owner 17 Dec): «حجز طيران» walks the flight form's steps in order, never skipping one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, isReady, nextStep, skip, stepsFor, toFlightSearch } from "../companion/scenarios.ts";
import type { CityRefAnswer } from "../companion/types.ts";
import { entryState } from "./journey.ts";
import { askedStep, editTarget, givenSteps, isFlightPath } from "./steps.ts";
import { CONTINUE_AFTER_FLIGHT, continueAfterFlight, type Trip, type TripPlaces2 } from "./trip.ts";

const JED = { code: "JED", label: "جدة", currency: "SAR" };
const IST = { code: "IST", label: "إسطنبول" };
const PARTY = { party: { adults: 2, childrenAges: [7], infants: 0 }, cabin: "economy" as const, rooms: 1 };
const DATES = { depart: "2027-02-10", ret: "2027-02-17" };

/** Walks a state, answering each asked step with `answers[slot]`, and returns the slots in the order asked. */
function walk(s: ReturnType<typeof entryState>, answers: Record<string, unknown>) {
  const asked: string[] = [];
  for (let n = 0; n < 20; n++) {
    const st = nextStep(s);
    if (!st) break;
    asked.push(`${st.slot}:${st.input}`);
    if (answers[st.slot] === "skip") s = skip(s, st.slot);
    else s = answer(s, st.slot, answers[st.slot] as never);
  }
  return { s, asked };
}

test("known destination, round trip: from←to on one card, dates, party, budget, direct only", () => {
  const start = entryState("flights", ["roundtrip", "known"]);
  assert.ok(isFlightPath(start));
  const { s, asked } = walk(start, { origin: JED, destination: IST, dates: DATES, travelers: PARTY, budget: "skip", flightPrefs: "skip" });
  assert.deepEqual(asked, ["origin:routePair", "destination:routePair", "dates:dateRange", "travelers:travelers", "budget:budget", "flightPrefs:directOnly"]);
  assert.ok(isReady(s));
  const q = toFlightSearch(s);
  assert.equal(q?.origin, "JED");
  assert.equal(q?.destination, "IST");
  assert.equal(q?.returnDate, "2027-02-17");
  assert.equal(q?.budget, "");
});

test("one way asks one date; budget and direct only are optional steps", () => {
  const start = entryState("flights", ["oneway", "known"]);
  const steps = stepsFor(start).map((x) => [x.slot, x.input, x.skippable]);
  assert.deepEqual(steps, [
    ["tripRoute", "chips", false],
    ["origin", "routePair", false],
    ["destination", "routePair", false],
    ["dates", "date", false],
    ["travelers", "travelers", false],
    ["budget", "budget", true],
    ["flightPrefs", "directOnly", true],
  ]);
});

test("several cities: from, then every flight (its own from), party, budget, direct only", () => {
  const start = entryState("flights", ["multicity", "known"]);
  assert.deepEqual(
    stepsFor(start).map((x) => `${x.slot}:${x.input}`),
    ["tripRoute:chips", "origin:airport", "legs:legs", "travelers:travelers", "budget:budget", "flightPrefs:directOnly"],
  );
  const legs = [
    { origin: "JED", destination: "IST", date: "2027-02-10" },
    { origin: "SAW", destination: "DXB", date: "2027-02-15" },
  ];
  let s = answer(start, "origin", JED);
  s = answer(s, "legs", legs);
  assert.deepEqual(s.slots.legs, legs, "a later flight keeps its own «من»");
});

test("suggest a destination (flight): from, dates, party, flight budget (required), then continent · kind · season", () => {
  const start = entryState("flights", ["roundtrip", "suggest"]);
  assert.ok(isFlightPath(start));
  const order = stepsFor(start)
    .filter((x) => start.slots[x.slot] === undefined)
    .map((x) => `${x.slot}:${x.skippable ? "optional" : "required"}`);
  assert.deepEqual(order, ["origin:required", "dates:required", "travelers:required", "budget:required", "suggestPrefs:optional"]);
});

test("several countries asks how many after the dates (2 to 4)", () => {
  let s = entryState("flights", ["multicity", "suggest"]);
  s = answer(s, "origin", JED);
  s = answer(s, "dates", { depart: "2027-02-01", ret: "2027-02-13" });
  const st = nextStep(s);
  assert.equal(st?.slot, "stops");
  assert.deepEqual(st?.chips?.map((c) => c.value), ["0", "2", "3", "4"]);
});

test("the answers given are told back in order; the pair is one line; editing reopens that step only", () => {
  let s = entryState("flights", ["roundtrip", "known"]);
  s = answer(answer(s, "origin", JED), "destination", IST);
  s = answer(s, "dates", DATES);
  assert.deepEqual(givenSteps(s).map((g) => g.step.slot), ["tripRoute", "destination", "dates"]);
  assert.equal(askedStep(s)?.slot, "travelers");
  assert.equal(editTarget(s, "destination"), "origin", "«من ← إلى» opens on the pair");
  assert.equal(askedStep(s, "dates")?.slot, "dates");
  assert.deepEqual(givenSteps(s, "dates").map((g) => g.step.slot), ["tripRoute", "destination"]);
  const skipped = skip(s, "budget");
  assert.equal(givenSteps(answer(skipped, "travelers", PARTY)).find((g) => g.step.slot === "budget")?.skipped, true);
});

test("the companion's flight path is only the journey's flights or flight suggestions", () => {
  assert.equal(isFlightPath(entryState("combo", ["roundtrip", "known"])), false);
  assert.equal(isFlightPath(entryState("combo", ["roundtrip", "suggest"])), false);
  assert.equal(isFlightPath({ ...entryState("flights", ["roundtrip", "known"]), j: undefined }), false);
});

const ISTANBUL: CityRefAnswer = { country: "TR", slug: "istanbul", label: "إسطنبول" };
const places: TripPlaces2 = {
  cityOfAirport: () => null,
  cityByName: () => null,
  airportOfCity: () => ({ code: "IST", label: "إسطنبول" }),
  hotelCity: (c) => ({ text: c.label, cityEntry: { nameEn: c.slug, nameAr: c.label }, agodaCity: null }),
  countryLabel: (c) => c,
  visaFree: () => true,
  currencyOf: () => "TRY",
};

test("«أكمل رحلتك» after flights: hotel · plan · transfer · activities · eSIM · visa, without what is done", () => {
  assert.deepEqual(CONTINUE_AFTER_FLIGHT, ["hotels", "plan", "services", "activities", "esim", "visa"]);
  const trip: Trip = { city: ISTANBUL };
  assert.deepEqual(continueAfterFlight(trip, ["flights"], places), ["hotels", "plan", "services", "activities", "esim", "visa"]);
  assert.deepEqual(continueAfterFlight(trip, ["flights", "combo", "plan"], places), ["services", "activities", "esim", "visa"]);
  assert.deepEqual(continueAfterFlight({}, ["flights"], places), [], "nothing city-bound without a city");
  assert.deepEqual(continueAfterFlight({ city: { country: "SA", slug: "riyadh", label: "الرياض" } }, [], places), ["hotels", "plan", "services", "activities", "esim"], "no visa at home");
});

test("phase 2 — hotels in a city: city, stay, guests, budget («تخطَّ»), preferences («تخطَّ»); the answers told back in order", () => {
  const s0 = entryState("hotels", ["city"]);
  assert.deepEqual(
    stepsFor(s0).map((x) => `${x.slot}:${x.skippable ? "optional" : "required"}`),
    ["city:required", "dates:required", "travelers:required", "budget:optional", "hotelPrefs:optional"],
  );
  let s = answer(s0, "city", { text: "إسطنبول", cityEntry: { nameEn: "Istanbul", nameAr: "إسطنبول" }, agodaCity: null } as never);
  s = answer(s, "dates", DATES);
  assert.deepEqual(givenSteps(s).map((g) => g.step.slot), ["city", "dates"]);
  assert.equal(askedStep(s)?.slot, "travelers");
  assert.equal(askedStep(s, "city")?.slot, "city", "«تعديل» reopens the city");
});

test("phase 2 — a hotel by name: the hotel, the stay, the guests", () => {
  assert.deepEqual(stepsFor(entryState("hotels", ["named"])).map((x) => x.slot), ["hotelName", "dates", "travelers"]);
});

test("phase 2 — flight + hotel: from ← to on one card like flights, then the hotel's questions", () => {
  const steps = stepsFor(entryState("combo", ["roundtrip", "known"])).map((x) => `${x.slot}:${x.input}`);
  assert.deepEqual(steps.slice(0, 4), ["tripRoute:chips", "origin:routePair", "destination:routePair", "dates:dateRange"]);
  assert.ok(steps.includes("hotelPrefs:hotelPrefs"));
  let s = answer(answer(entryState("combo", ["roundtrip", "known"]), "origin", JED), "destination", IST);
  s = answer(s, "dates", DATES);
  assert.deepEqual(givenSteps(s).map((g) => g.step.slot), ["tripRoute", "destination", "dates"]);
});
