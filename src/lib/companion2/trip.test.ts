// «رفيق السفر» v2: one trip fills every service; the conversation store; typed messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isReady, nextStep, skip, toFlightSearch, toHotelSearch } from "../companion/scenarios.ts";
import type { AirportAnswer } from "../companion/aiReading.ts";
import type { Lexicon } from "../companion/understand.ts";
import type { CityRefAnswer, Intent } from "../companion/types.ts";
import { nextAfter, stateFor, tripWithChoice, tripFrom, tripParts, type Trip, type TripPlaces2 } from "./trip.ts";
import { EMPTY_CONV, dropPastTrip, latestConv, loadConv, parseConv, saveConv, type KeyStore } from "./conv.ts";
import { hearAgent, hearLocal, type AgentReading } from "./read.ts";

const ISTANBUL: CityRefAnswer = { country: "TR", slug: "istanbul", label: "إسطنبول" };
const DUBAI: CityRefAnswer = { country: "AE", slug: "dubai", label: "دبي" };
const AIRPORT: Record<string, string> = { istanbul: "IST", dubai: "DXB" };
const places: TripPlaces2 = {
  cityOfAirport: (c) => ({ IST: ISTANBUL, DXB: DUBAI })[c] ?? null,
  cityByName: (n) => ({ Istanbul: ISTANBUL, Dubai: DUBAI })[n] ?? null,
  airportOfCity: (c) => (AIRPORT[c.slug] ? { code: AIRPORT[c.slug], label: c.label } : null),
  hotelCity: (c) => ({ text: c.label, cityEntry: { nameEn: c.slug, nameAr: c.label }, agodaCity: null }),
  countryLabel: (c) => ({ TR: "تركيا", AE: "الإمارات", FR: "فرنسا", SA: "السعودية" })[c] ?? c,
  visaFree: (c) => c === "AE",
  currencyOf: (c) => ({ TR: "TRY", AE: "AED", FR: "EUR", SA: "SAR" })[c] ?? null,
};
const lex: Lexicon = {
  cities: [
    { ref: ISTANBUL, names: ["إسطنبول", "Istanbul"] },
    { ref: DUBAI, names: ["دبي", "Dubai"] },
  ],
  countries: [
    { code: "TR", label: "تركيا", names: ["تركيا", "Turkey"] },
    { code: "FR", label: "فرنسا", names: ["فرنسا", "France"] },
  ],
};
const airport: AirportAnswer = (code, asOrigin) => (["RUH", "IST", "DXB"].includes(code) ? { code, label: code, ...(asOrigin ? { currency: "SAR" } : {}) } : null);

const FULL: Trip = {
  city: ISTANBUL,
  origin: { code: "RUH", label: "الرياض", currency: "SAR" },
  dates: { depart: "2027-01-12", ret: "2027-01-18" },
  travelers: { party: { adults: 2, childrenAges: [], infants: 0 }, cabin: "economy", rooms: 1 },
};

test("a whole trip leaves flights, hotels and flight + hotel only their optional questions (owner 15 Dec: asked, each with «تخطَّ»)", () => {
  for (const i of ["flights", "hotels", "combo"] as Intent[]) {
    const s = stateFor(i, FULL, places);
    assert.equal(nextStep(s)?.slot, "budget", `${i} asks ${nextStep(s)?.slot}`);
    assert.equal(nextStep(s)?.skippable, true);
  }
  const flights = skip(skip(stateFor("flights", FULL, places), "budget"), "flightPrefs");
  assert.equal(isReady(flights), true);
  const hotels = skip(skip(stateFor("hotels", FULL, places), "budget"), "hotelPrefs");
  const f = toFlightSearch(flights);
  assert.equal(f?.origin, "RUH");
  assert.equal(f?.destination, "IST");
  assert.equal(toHotelSearch(hotels)?.checkIn, "2027-01-12");
});

test("only what the trip lacks is asked", () => {
  const s = stateFor("flights", { city: ISTANBUL }, places);
  assert.equal(nextStep(s)?.slot, "tripRoute");
  const h = stateFor("hotels", { city: ISTANBUL }, places);
  assert.equal(nextStep(h)?.slot, "dates");
  // Optional refinements are asked (with «تخطَّ»), never skipped for him.
  const done = stateFor("hotels", { ...FULL }, places);
  assert.ok(!done.skipped.includes("hotelPrefs"));
  assert.equal(nextStep(done)?.slot, "budget");
});

test("visa, seasons, currency, plan come from the same trip", () => {
  const v = stateFor("visa", { ...FULL, nat: "sa" }, places);
  assert.equal(isReady(v), true);
  assert.equal(v.slots.country?.code, "TR");
  assert.equal(stateFor("seasons", FULL, places).slots.month, 1);
  assert.equal(stateFor("seasons", { country: { code: "TR", label: "تركيا" } }, places, { month: 4 }).slots.month, 4);
  const c = stateFor("currency", FULL, places);
  assert.deepEqual(c.slots.money, { from: "SAR", to: "TRY", amount: "1000" });
  const p = stateFor("plan", FULL, places);
  assert.equal(p.slots.cityRef?.slug, "istanbul");
  assert.equal(nextStep(p)?.slot, "company");
});

test("what a service learnt goes back into the trip", () => {
  let s = stateFor("hotels", { city: DUBAI }, places);
  assert.equal(nextStep(s)?.slot, "dates");
  s = { ...s, slots: { ...s.slots, dates: { depart: "2027-02-01", ret: "2027-02-04" } } };
  const t = tripFrom({ city: DUBAI }, s, places);
  assert.deepEqual(t.dates, { depart: "2027-02-01", ret: "2027-02-04" });
  // A visa for another country moves the trip there.
  const v = stateFor("visa", { city: DUBAI, nat: "sa" }, places);
  const moved = tripFrom({ city: DUBAI }, { ...v, slots: { ...v.slots, country: { code: "FR", label: "فرنسا" } } }, places);
  assert.equal(moved.city, undefined);
  assert.equal(moved.country?.code, "FR");
});

test("the trip bar: every part unknown on an empty trip", () => {
  assert.deepEqual(tripParts({}).map((p) => p.known), [false, false, false, false, false]);
});

test("«التالي لرحلتك»: after flights the hotel first, after a hotel the flight, in the owner's order", () => {
  assert.deepEqual(nextAfter(FULL, ["flights"], "flights", places), ["hotels", "plan", "services", "activities", "esim", "visa", "car", "currency"]);
  assert.deepEqual(nextAfter(FULL, ["hotels"], "hotels", places), ["flights", "plan", "services", "activities", "esim", "visa", "car", "currency"]);
  assert.deepEqual(nextAfter(FULL, ["hotel"], "hotel", places)[0], "flights");
  assert.deepEqual(nextAfter(FULL, ["visa"], "visa", places), ["flights", "hotels", "plan", "services", "activities", "esim", "car", "currency"]);
  assert.deepEqual(nextAfter(FULL, [], null, places), ["flights", "hotels", "plan", "services", "activities", "esim", "car", "visa", "currency"]);
  // After a plan or activities (owner 16 Dec): flight/hotel, then transfer, eSIM, car hire.
  assert.deepEqual(nextAfter(FULL, ["plan"], "plan", places), ["flights", "hotels", "services", "esim", "car", "activities", "visa", "currency"]);
  assert.deepEqual(nextAfter(FULL, ["activities", "flights"], "activities", places), ["hotels", "services", "esim", "car", "plan", "visa", "currency"]);
});

test("«التالي لرحلتك»: flight + hotel covers both; done services are not offered again", () => {
  const afterCombo = nextAfter(FULL, ["combo"], "combo", places);
  assert.equal(afterCombo[0], "plan");
  assert.ok(!afterCombo.includes("hotels") && !afterCombo.includes("flights"));
  assert.ok(!nextAfter(FULL, ["flights", "esim", "plan"], "plan", places).some((t) => t === "esim" || t === "plan"));
});

test("«التالي لرحلتك»: a country alone gives no city services; Saudi Arabia no visa, no currency", () => {
  const tr = nextAfter({ country: { code: "TR", label: "تركيا" } }, [], null, places);
  assert.ok(!["plan", "activities", "services", "car", "hotels", "flights"].some((t) => tr.includes(t as never)));
  assert.ok(tr.includes("visa") && tr.includes("esim") && tr.includes("currency"));
  const riyadh = { country: "SA", slug: "riyadh", label: "الرياض" };
  const sa = nextAfter({ ...FULL, city: riyadh }, [], null, places);
  assert.ok(!sa.includes("visa") && !sa.includes("currency"));
  assert.ok(!sa.includes("flights"), "no airport known for this city");
  assert.ok(!nextAfter({ ...FULL, city: DUBAI }, [], null, places).includes("visa"), "UAE is visa-free for a Saudi passport");
});

test("typed messages: several services, the place and the month", () => {
  const h = hearLocal("هل أحتاج تأشيرة لتركيا؟ ومتى أفضل وقت في أبريل", {}, lex);
  assert.deepEqual(h.intents, ["visa", "seasons"]);
  assert.equal(h.trip.country?.code, "TR");
  assert.equal(h.month, 4);
  const f = hearLocal("ابي طيران وفندق في دبي", { country: { code: "TR", label: "تركيا" } }, lex);
  assert.deepEqual(f.intents, ["combo"]);
  assert.equal(f.trip.city?.slug, "dubai");
  assert.equal(f.trip.country, undefined);
  assert.equal(hearLocal("كيف الحال", {}, lex).understood, false);
});

test("the agent's reading fills the trip and never a budget outside a suggestion", () => {
  const r: AgentReading = {
    intents: ["flights", "plan"],
    notTravel: false,
    origin: "RUH",
    destination: "IST",
    city: "Istanbul",
    country: null,
    depart: "2027-01-12",
    ret: "2027-01-18",
    adults: 2,
    childrenAges: [5, 1],
    amount: 5000,
    currency: "SAR",
    currencyTo: null,
    month: null,
  };
  const h = hearAgent(r, {}, lex, places, airport);
  assert.equal(h.trip.city?.slug, "istanbul");
  assert.equal(h.trip.origin?.code, "RUH");
  assert.deepEqual(h.trip.travelers?.party, { adults: 2, childrenAges: [5], infants: 1 });
  assert.equal(h.trip.budget, undefined);
  assert.equal(hearAgent({ ...r, notTravel: true }, {}, lex, places, airport).understood, false);
});

function memStore(): KeyStore & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

test("the conversation is kept, bad parts dropped, past days asked again", () => {
  const store = memStore();
  const conv = { ...EMPTY_CONV, trip: FULL, turns: [{ k: "a1", u: "اسطنبول", state: stateFor("flights", FULL, places) }], picks: [{ i: "flights" as Intent, h: "/ar/results?x=1", d: "2027-01-12" }] };
  saveConv(store, "abcdefghij", conv, 1000);
  const back = loadConv(store, "abcdefghij", 2000);
  assert.equal(back?.turns.length, 1);
  assert.equal(back?.trip.city?.slug, "istanbul");
  assert.equal(loadConv(store, "abcdefghij", 1000 + 31 * 86_400_000)?.turns.length, 1, "kept past a month (owner 16 Dec: never cleared by itself)");
  assert.equal(loadConv(store, "abcdefghij", 1000 + 366 * 86_400_000), null);
  const bad = parseConv({ v: 2, trip: { city: { slug: 1 }, nat: "xx" }, turns: [{ k: "BAD!", state: {} }], picks: [{ i: "flights", h: "https://evil.example" }] });
  assert.deepEqual(bad, { v: 2, trip: {}, turns: [], picks: [], booked: [] });
  assert.equal(dropPastTrip(FULL, "2027-01-13").dates, undefined);
  assert.equal(latestConv(store, 2000)?.id, "abcdefghij");
  assert.equal(latestConv(store, 2000, "abcdefghij"), null);
});

test("editing the trip moves every service with it; its own answers stay", async () => {
  const { rebase, fillFrom } = await import("./trip.ts");
  const { answer } = await import("../companion/scenarios.ts");
  let plan = stateFor("plan", FULL, places);
  plan = answer(plan, "company", "couple");
  const moved = rebase(plan, { ...FULL, city: DUBAI, dates: { depart: "2027-03-01", ret: "2027-03-04" } }, places);
  assert.equal(moved.slots.cityRef?.slug, "dubai");
  assert.equal(moved.slots.dates?.depart, "2027-03-01");
  assert.equal(moved.slots.company, "couple");
  // A service under way takes what the trip learnt since.
  const half = stateFor("hotels", { city: DUBAI }, places);
  assert.equal(nextStep(fillFrom(half, { ...FULL, city: DUBAI }, places))?.slot, "budget");
});

test("the agent's answer keeps only our tools, at most three, and the v1 bounds", async () => {
  const { cleanAgentAnswer, AGENT_SCHEMA } = await import("./agent.ts");
  assert.ok(!("intent" in AGENT_SCHEMA.properties));
  assert.ok(AGENT_SCHEMA.required.includes("intents"));
  const r = cleanAgentAnswer(
    {
      intents: ["visa", "hack", "visa", "seasons", "plan", "flights"],
      not_travel: false,
      origin_city: "Riyadh",
      destination_city: "Istanbul",
      destination_country: null,
      depart_date: "2020-01-01",
      return_date: null,
      adults: 50,
      children_ages: [],
      amount: null,
      currency: null,
      currency_to: null,
      month: 4,
    },
    "2026-12-10",
    (c) => ({ Riyadh: "RUH", Istanbul: "IST" })[c] ?? null,
    () => true,
  );
  assert.deepEqual(r.intents, ["visa", "seasons", "plan"]);
  assert.equal(r.origin, "RUH");
  assert.equal(r.depart, null);
  assert.equal(r.adults, null);
  assert.equal(r.month, 4);
});

test("review fix: a chosen place that is not one of our cities replaces the old city (its country when known)", () => {
  const ours = tripWithChoice(FULL, { country: "AE", slug: "dubai", label: "دبي" }, places);
  assert.equal(ours.city?.slug, "dubai");
  assert.equal(ours.country, undefined);
  const notOurs = tripWithChoice(FULL, { country: "TR", label: "بودروم" }, places);
  assert.equal(notOurs.city, undefined, "the old city is not kept");
  assert.equal(notOurs.country?.code, "TR");
  const unknown = tripWithChoice(FULL, { label: "Somewhere" }, places);
  assert.equal(unknown.city, undefined);
  assert.equal(unknown.country, undefined);
  assert.equal(unknown.dates, FULL.dates, "the rest of the trip stays");
});
