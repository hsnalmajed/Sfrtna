// «رفيق السفر» journey (owner 15 Dec): flight + hotel asks «فندقك» after the flight, like the form.
// Only conversations started from the journey's start screen (`j: 1`); the v1 companion keeps its order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, nextStep, skip, startState, stepsFor, toFlightSearch } from "./scenarios.ts";
import { parseState } from "./state.ts";
import { flightSearchPath } from "../searchUrls.ts";
import type { FlightRoute } from "../types.ts";
import type { CompanionState } from "./types.ts";

const RUH = { code: "RUH", label: "الرياض" };
const IST = { code: "IST", label: "إسطنبول" };
const party = { party: { adults: 2, childrenAges: [], infants: 0 }, cabin: "economy" as const, rooms: 1 };
const HOTEL = { name: "Swissotel The Bosphorus", area: "Istanbul, Turkey", label: "سويس أوتيل البوسفور", areaLabel: "إسطنبول", picked: true };

const journey = (route: FlightRoute): CompanionState => ({ ...answer(startState("combo"), "tripRoute", route), j: 1 });
const slots = (s: CompanionState) => stepsFor(s).map((x) => x.slot);

test("journey combo asks the hotel's name after the flight's own questions", () => {
  const order = slots(journey("roundtrip"));
  assert.ok(order.includes("hotelName"));
  assert.ok(order.indexOf("hotelName") > order.indexOf("flightPrefs"));
  assert.ok(order.indexOf("hotelName") < order.indexOf("hotelPrefs"));
  assert.equal(stepsFor(journey("roundtrip")).find((x) => x.slot === "hotelName")?.skippable, true);
});

test("journey combo, one way: the hotel check-out is asked in «فندقك», not right after the dates", () => {
  const order = slots(journey("oneway"));
  assert.ok(order.indexOf("hotelOut") > order.indexOf("travelers"));
  assert.equal(stepsFor(journey("oneway")).find((x) => x.slot === "hotelOut")?.skippable, false);
});

test("journey combo, several cities: no hotel name, the last hotel's check-out is optional", () => {
  const order = slots(journey("multicity"));
  assert.ok(!order.includes("hotelName"));
  assert.equal(stepsFor(journey("multicity")).find((x) => x.slot === "hotelOut")?.skippable, true);
});

test("the v1 companion keeps its order (no hotel name, check-out right after the dates)", () => {
  const v1 = answer(startState("combo"), "tripRoute", "oneway");
  const order = slots(v1);
  assert.ok(!order.includes("hotelName"));
  assert.equal(order.indexOf("hotelOut"), order.indexOf("dates") + 1);
});

test("several cities: the check-out must come after the last flight", () => {
  let s = journey("multicity");
  s = answer(s, "origin", RUH);
  s = answer(s, "legs", [
    { origin: "RUH", destination: "IST", date: "2027-02-01" },
    { origin: "IST", destination: "DXB", date: "2027-02-05" },
  ]);
  assert.equal(answer(s, "hotelOut", "2027-02-04").slots.hotelOut, undefined);
  assert.equal(answer(s, "hotelOut", "2027-02-08").slots.hotelOut, "2027-02-08");
});

test("a named hotel and a several-cities check-out reach the search address", () => {
  let s = journey("roundtrip");
  for (const [k, v] of [
    ["origin", RUH],
    ["destination", IST],
    ["dates", { depart: "2027-02-01", ret: "2027-02-06" }],
    ["travelers", party],
  ] as const)
    s = answer(s, k, v as never);
  s = skip(skip(s, "budget"), "flightPrefs");
  s = answer(s, "hotelName", HOTEL);
  s = skip(s, "hotelPrefs");
  assert.equal(nextStep(s), null);
  const path = flightSearchPath(toFlightSearch(s)!, "ar");
  assert.equal(new URLSearchParams(path.split("?")[1]).get("hn"), "Swissotel The Bosphorus");

  let m = journey("multicity");
  m = answer(m, "origin", RUH);
  m = answer(m, "legs", [
    { origin: "RUH", destination: "IST", date: "2027-02-01" },
    { origin: "IST", destination: "DXB", date: "2027-02-05" },
  ]);
  m = answer(m, "travelers", party);
  m = skip(skip(m, "budget"), "flightPrefs");
  m = answer(m, "hotelOut", "2027-02-08");
  m = skip(m, "hotelPrefs");
  assert.equal(nextStep(m), null);
  assert.match(flightSearchPath(toFlightSearch(m)!, "ar"), /hco=2027-02-08/);
});

test("the journey mark survives storage", () => {
  const s = parseState(JSON.stringify(journey("oneway")));
  assert.equal(s?.j, 1);
});
