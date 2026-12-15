// «رفيق السفر» journey (owner 15 Dec): the start screen and how each booking begins, in the forms' order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { START_GROUPS, entryQuestion, entryState, flightHandoffTool } from "./journey.ts";

test("flights asks the route, then known destination or suggest", () => {
  assert.equal(entryQuestion("flights", [])?.key, "route");
  assert.deepEqual(
    entryQuestion("flights", [])?.chips.map((c) => c.value),
    ["roundtrip", "oneway", "multicity"],
  );
  assert.equal(entryQuestion("flights", ["oneway"])?.key, "mode");
  assert.deepEqual(
    entryQuestion("flights", ["oneway"])?.chips.map((c) => c.value),
    ["known", "suggest"],
  );
  assert.equal(entryQuestion("flights", ["oneway", "known"]), null);
});

test("flights + known → flights with the route answered", () => {
  const s = entryState("flights", ["oneway", "known"]);
  assert.equal(s.intent, "flights");
  assert.equal(s.slots.tripRoute, "oneway");
});

test("flights + suggest → suggest, flight only, route kept", () => {
  const s = entryState("flights", ["roundtrip", "suggest"]);
  assert.equal(s.intent, "suggest");
  assert.equal(s.slots.suggestWith, "flight");
  assert.equal(s.slots.tripRoute, "roundtrip");
});

test("combo + suggest → suggest with a hotel", () => {
  assert.equal(entryState("combo", ["roundtrip", "suggest"]).slots.suggestWith, "combo");
});

test("combo + known → combo with the route answered", () => {
  const s = entryState("combo", ["multicity", "known"]);
  assert.equal(s.intent, "combo");
  assert.equal(s.slots.tripRoute, "multicity");
});

test("hotels asks one question: named, city or suggest", () => {
  assert.equal(entryQuestion("hotels", [])?.key, "hotelMode");
  assert.deepEqual(
    entryQuestion("hotels", [])?.chips.map((c) => c.value),
    ["named", "city", "suggest"],
  );
  assert.equal(entryQuestion("hotels", ["city"]), null);
});

test("hotels: named → hotel, city → hotels, suggest → suggestHotel", () => {
  assert.equal(entryState("hotels", ["named"]).intent, "hotel");
  assert.equal(entryState("hotels", ["city"]).intent, "hotels");
  assert.equal(entryState("hotels", ["suggest"]).intent, "suggestHotel");
});

test("an answer that is not one of the chips is not taken", () => {
  assert.equal(entryQuestion("flights", ["sideways"])?.key, "route");
});

test("start screen: book, plan, ready — every service once, 14 in all", () => {
  const all = START_GROUPS.flatMap((g) => g.tools);
  assert.deepEqual(
    START_GROUPS.map((g) => g.key),
    ["book", "plan", "ready"],
  );
  assert.deepEqual(START_GROUPS[0].tools, ["flights", "hotels", "combo"]);
  assert.equal(new Set(all).size, all.length);
  assert.equal(all.length, 14);
});

test("a booking started from the start screen carries the journey mark, kept when the trip changes", async () => {
  const { rebase } = await import("./trip.ts");
  const s = entryState("combo", ["oneway", "known"]);
  assert.equal(s.j, 1);
  assert.equal(entryState("hotels", ["city"]).j, 1);
  const places = {
    cityOfAirport: () => null,
    cityByName: () => null,
    airportOfCity: () => null,
    hotelCity: (c: { label: string }) => ({ text: c.label, cityEntry: null, agodaCity: null }),
    countryLabel: (c: string) => c,
    visaFree: () => false,
    currencyOf: () => null,
  };
  assert.equal(rebase(s, { dates: { depart: "2027-03-01", ret: "" } }, places as never).j, 1);
});

test("review fix: the flight card of «طيران + فندق» is a flight booking (the hotel half has its own)", () => {
  assert.equal(flightHandoffTool("combo"), "flights");
  assert.equal(flightHandoffTool("flights"), "flights");
});
