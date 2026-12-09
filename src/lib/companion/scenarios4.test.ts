// «رفيق السفر» phase 4: the AI reading of a typed request (bounds + re-checks) and «ملخص رحلتك».
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, isReady, startState } from "./scenarios.ts";
import { followUps, type TripPlaces } from "./followups.ts";
import { cleanAiAnswer, fromAiReading, type AiRaw, type AiReading, type AirportAnswer } from "./aiReading.ts";
import type { Lexicon } from "./understand.ts";
import { carryTrip, finished, stepOf, tripSummary } from "./summary.ts";
import { parseState } from "./state.ts";
import type { CityRefAnswer, CompanionState } from "./types.ts";

const TODAY = "2026-12-09";
const ISTANBUL: CityRefAnswer = { country: "TR", slug: "istanbul", label: "إسطنبول" };
const DUBAI: CityRefAnswer = { country: "AE", slug: "dubai", label: "دبي" };
const AIRPORT: Record<string, string> = { istanbul: "IST", dubai: "DXB" };
const places: TripPlaces = {
  cityOfAirport: (c) => ({ IST: ISTANBUL, DXB: DUBAI })[c] ?? null,
  cityByName: (n) => ({ Istanbul: ISTANBUL, Dubai: DUBAI })[n] ?? null,
  airportOfCity: (c) => (AIRPORT[c.slug] ? { code: AIRPORT[c.slug], label: c.label } : null),
  hotelCity: (c) => ({ text: c.label, cityEntry: { nameEn: c.slug, nameAr: c.label }, agodaCity: null }),
  countryLabel: (c) => ({ TR: "تركيا", AE: "الإمارات", FR: "فرنسا" })[c] ?? c,
  visaFree: (c) => c === "AE",
};
const lex: Lexicon = {
  cities: [
    { ref: ISTANBUL, names: ["إسطنبول", "Istanbul"] },
    { ref: DUBAI, names: ["دبي", "Dubai"] },
  ],
  countries: [],
};
const KNOWN = new Set(["RUH", "IST", "DXB", "CDG"]);
const airport: AirportAnswer = (code, asOrigin) => (KNOWN.has(code) ? { code, label: code, ...(asOrigin ? { currency: "SAR" } : {}) } : null);
const IATA: Record<string, string> = { Riyadh: "RUH", Istanbul: "IST", Dubai: "DXB", Paris: "CDG" };
const iataOf = (c: string) => IATA[c] ?? null;
const isCountry = (c: string) => ["TR", "AE", "FR", "SA"].includes(c);

const raw = (x: Partial<AiRaw>): AiRaw => ({
  intent: "none",
  not_travel: false,
  origin_city: null,
  destination_city: null,
  destination_country: null,
  depart_date: null,
  return_date: null,
  adults: null,
  children_ages: [],
  amount: null,
  currency: null,
  currency_to: null,
  month: null,
  ...x,
});
const read = (x: Partial<AiRaw>) => cleanAiAnswer(raw(x), TODAY, iataOf, isCountry);

test("cleanAiAnswer keeps only our intents, airports, countries and sane values", () => {
  const r = read({
    intent: "flights",
    origin_city: "Riyadh",
    destination_city: "Atlantis",
    destination_country: "zz",
    depart_date: "2026-12-20",
    return_date: "2026-12-18",
    adults: 40,
    children_ages: [5, 30, -1, 1.5],
    amount: -10,
    currency: "riyal",
    month: 13,
  });
  assert.equal(r.intent, "flights");
  assert.equal(r.origin, "RUH");
  assert.equal(r.destination, null, "a city not in our airport list is no airport");
  assert.equal(r.city, "Atlantis");
  assert.equal(r.country, null);
  assert.equal(r.depart, "2026-12-20");
  assert.equal(r.ret, null, "a return before the departure is dropped");
  assert.equal(r.adults, null);
  assert.deepEqual(r.childrenAges, [5]);
  assert.equal(r.amount, null);
  assert.equal(r.currency, null);
  assert.equal(r.month, null);
  assert.equal(read({ intent: "book_now" }).intent, null);
  assert.equal(read({ depart_date: "2026-12-01" }).depart, null, "a past day is dropped");
  assert.equal(read({ depart_date: "2026-02-30" }).depart, null, "a day that does not exist is dropped");
  assert.equal(read({ depart_date: "2028-06-01" }).depart, null, "more than 400 days ahead is dropped");
  assert.equal(read({ return_date: "2026-12-20" }).ret, null, "no return without a departure");
  assert.equal(read({ destination_city: "<script>x</script>" }).city, "scriptx/script");
  assert.equal(read({ destination_city: "x".repeat(80) }).city, null);
  assert.equal(read({ amount: 5000.4, currency: "sar", currency_to: "try" }).amount, 5000);
  assert.equal(read({ currency: "sar" }).currency, "SAR");
  assert.equal(read({ destination_country: "tr" }).country, "TR");
});

test("fromAiReading opens the service with every answer re-checked", () => {
  const r = read({
    intent: "flights",
    origin_city: "Riyadh",
    destination_city: "Istanbul",
    depart_date: "2026-12-20",
    return_date: "2026-12-27",
    adults: 2,
    children_ages: [7, 1],
    amount: 6000,
  });
  const got = fromAiReading(r, lex, places, airport);
  assert.equal(got.kind, "service");
  if (got.kind !== "service") return;
  const x = got.state.slots;
  assert.equal(got.state.intent, "flights");
  assert.equal(x.tripRoute, "roundtrip");
  assert.equal(x.origin?.code, "RUH");
  assert.equal(x.destination?.code, "IST");
  assert.deepEqual(x.dates, { depart: "2026-12-20", ret: "2026-12-27" });
  assert.deepEqual(x.travelers?.party, { adults: 2, childrenAges: [7], infants: 1 });
  assert.deepEqual(x.budget, { amount: "6000", currency: "SAR" });
  assert.equal(isReady(got.state), false, "optional preferences are still asked");
});

test("fromAiReading: a value the search would refuse is left to ask", () => {
  // Same place both ways: the destination is refused, so it is asked.
  const same = fromAiReading(read({ intent: "flights", origin_city: "Istanbul", destination_city: "Istanbul" }), lex, places, airport);
  assert.equal(same.kind === "service" && same.state.slots.destination, undefined);
  // A departure alone does not answer a return trip's dates.
  const oneDay = fromAiReading(read({ intent: "hotels", destination_city: "Dubai", depart_date: "2026-12-20" }), lex, places, airport);
  assert.ok(oneDay.kind === "service" && oneDay.state.slots.city && !oneDay.state.slots.dates);
  // A plan longer than 14 days is asked again.
  const long = fromAiReading(read({ intent: "plan", destination_city: "إسطنبول", depart_date: "2026-12-20", return_date: "2027-01-10" }), lex, places, airport);
  assert.ok(long.kind === "service" && long.state.slots.cityRef?.slug === "istanbul" && !long.state.slots.dates);
  // A city that is not ours gives no city answer.
  const other = fromAiReading(read({ intent: "activities", destination_city: "Atlantis" }), lex, places, airport);
  assert.ok(other.kind === "service" && !other.state.slots.cityRef);
});

test("fromAiReading: visa, seasons, currency and the hotel name", () => {
  const visa = fromAiReading(read({ intent: "visa", destination_city: "Istanbul" }), lex, places, airport);
  assert.ok(visa.kind === "service" && visa.state.slots.country?.code === "TR" && !visa.state.slots.nationality);
  const fr = fromAiReading(read({ intent: "visa", destination_country: "FR" }), lex, places, airport);
  assert.ok(fr.kind === "service" && fr.state.slots.country?.label === "فرنسا");
  const season = fromAiReading(read({ intent: "seasons", depart_date: "2027-03-10" }), lex, places, airport);
  assert.ok(season.kind === "service" && season.state.slots.month === 3);
  const money = fromAiReading(read({ intent: "currency", amount: 500, currency: "SAR", currency_to: "TRY" }), lex, places, airport);
  assert.ok(money.kind === "service" && money.state.slots.money?.amount === "500" && money.state.slots.money.to === "TRY");
  const noTo = fromAiReading(read({ intent: "currency", amount: 500 }), lex, places, airport);
  assert.ok(noTo.kind === "service" && !noTo.state.slots.money);
  const hotel = fromAiReading(read({ intent: "hotel", destination_city: "Dubai", depart_date: "2026-12-20", return_date: "2026-12-22" }), lex, places, airport);
  assert.ok(hotel.kind === "service" && !hotel.state.slots.hotelName, "a hotel is picked from the list, never typed by the AI");
});

test("fromAiReading: not travel or no service → the place's services, or not understood", () => {
  assert.deepEqual(fromAiReading(read({ not_travel: true }), lex, places, airport), { kind: "none" });
  assert.deepEqual(fromAiReading(read({ intent: "none", destination_city: "Dubai" }), lex, places, airport), { kind: "place", city: DUBAI });
  assert.deepEqual(fromAiReading(read({ intent: "flights", not_travel: true }), lex, places, airport), { kind: "none" });
});

const two = { party: { adults: 2, childrenAges: [], infants: 0 }, cabin: "economy" as const, rooms: 1 };
function readyFlight(): CompanionState {
  let s = startState("flights");
  s = answer(s, "tripRoute", "roundtrip");
  s = answer(s, "origin", { code: "RUH", label: "الرياض", currency: "SAR" });
  s = answer(s, "destination", { code: "IST", label: "إسطنبول" });
  s = answer(s, "dates", { depart: "2026-12-20", ret: "2026-12-27" });
  s = answer(s, "travelers", two);
  s = { ...s, skipped: ["budget", "flightPrefs"] };
  return s;
}

test("summary: a results search counts once opened; an answer here once shown", () => {
  const s = readyFlight();
  assert.equal(finished(s), false, "ready but not opened");
  assert.equal(tripSummary(s, places, "/ar/results?x", TODAY), null);
  const opened = { ...s, done: true };
  const sum = tripSummary(opened, places, "/ar/results?x", TODAY);
  assert.ok(sum);
  assert.equal(sum.city?.slug, "istanbul");
  assert.equal(sum.depart, "2026-12-20");
  assert.equal(sum.ret, "2026-12-27");
  assert.equal(sum.pax, 2);
  assert.deepEqual(sum.steps, [{ intent: "flights", href: "/ar/results?x", here: false, current: true }]);
  assert.equal(sum.followUps, 0);
  // Its day passed: the link is not offered.
  assert.equal(tripSummary(opened, places, "/ar/results?x", "2026-12-21")?.steps[0].href, null);
});

test("summary: a follow-up chain keeps the steps, the trip and the count", () => {
  const flight = { ...readyFlight(), done: true };
  const visaCard = followUps(flight, places).find((f) => f.intent === "visa");
  assert.ok(visaCard);
  let visa = carryTrip(flight, visaCard.state, places, "/ar/results?x", true);
  assert.equal(visa.fu, true);
  assert.deepEqual(visa.trail, [{ i: "flights", h: "/ar/results?x", d: "2026-12-20" }]);
  visa = answer(visa, "nationality", "sa");
  assert.ok(isReady(visa));
  const sum = tripSummary(visa, places, null, TODAY);
  assert.ok(sum);
  // The visa service carries no dates or party: the trip still has them.
  assert.equal(sum.city?.slug, "istanbul");
  assert.equal(sum.depart, "2026-12-20");
  assert.equal(sum.pax, 2);
  assert.deepEqual(
    sum.steps.map((x) => [x.intent, x.href, x.here, x.current]),
    [
      ["flights", "/ar/results?x", false, false],
      ["visa", null, true, true],
    ],
  );
  assert.equal(sum.followUps, 1);
  // The next step from the visa answer is a follow-up too, and marked as one.
  const next = carryTrip(visa, startState("activities"), places, null, true);
  assert.deepEqual(next.trail?.map((x) => [x.i, x.f ?? 0]), [
    ["flights", 0],
    ["visa", 1],
  ]);
  assert.equal(stepOf(next, null), null, "an unfinished service is not a step yet");
});

test("state: the trail and the trip survive storage; bad parts are dropped, not the conversation", () => {
  const flight = { ...readyFlight(), done: true };
  const card = followUps(flight, places).find((f) => f.intent === "hotels");
  assert.ok(card);
  const s = carryTrip(flight, card.state, places, "/ar/results?x", true);
  assert.deepEqual(parseState(JSON.stringify(s)), s);
  const bad = parseState(
    JSON.stringify({
      ...s,
      trail: [{ i: "flights", h: "https://evil.example/x" }, { i: "nope" }, { i: "visa", d: "soon" }, { i: "plan", f: 1 }],
      trip: { city: { country: "TR" }, depart: "x", pax: 99 },
      fu: "yes",
    }),
  );
  assert.ok(bad);
  assert.deepEqual(bad.trail, [{ i: "plan", f: 1 }]);
  assert.equal(bad.trip, undefined);
  assert.equal(bad.fu, undefined);
});

test("AiReading type stays what the route sends (no extra fields)", () => {
  const r: AiReading = read({ intent: "plan" });
  assert.deepEqual(Object.keys(r).sort(), ["adults", "amount", "childrenAges", "city", "country", "currency", "currencyTo", "depart", "destination", "intent", "month", "notTravel", "origin", "ret"]);
});
