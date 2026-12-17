// «رفيق السفر» layers (owner 16 Dec): TripContext, FlowRegistry, ServiceTools, Orchestrator.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, nextStep, skip } from "../companion/scenarios.ts";
import type { AirportAnswer } from "../companion/aiReading.ts";
import type { Lexicon } from "../companion/understand.ts";
import type { CityRefAnswer } from "../companion/types.ts";
import { stateFor, type Trip, type TripPlaces2 } from "./trip.ts";
import { EMPTY_CONV, answerBooked, finish, markExit, setSkipped, type Conv } from "./conv.ts";
import { START_GROUPS } from "./journey.ts";
import { contextLine, toTripContext } from "./context.ts";
import { FLOWS, flowOf, flowSteps, fromTrip } from "./flows.ts";
import { checkVisa, convertCurrency, getActivities, getTripServices, searchFlights, type ToolDeps } from "./tools.ts";
import { guidedOrchestrator, llmOrchestrator } from "./orchestrator.ts";

const ISTANBUL: CityRefAnswer = { country: "TR", slug: "istanbul", label: "إسطنبول" };
const places: TripPlaces2 = {
  cityOfAirport: (c) => (c === "IST" ? ISTANBUL : null),
  cityByName: (n) => (n === "Istanbul" ? ISTANBUL : null),
  airportOfCity: (c) => (c.slug === "istanbul" ? { code: "IST", label: c.label } : null),
  hotelCity: (c) => ({ text: c.label, cityEntry: { nameEn: c.slug, nameAr: c.label }, agodaCity: null }),
  countryLabel: (c) => ({ TR: "تركيا" })[c] ?? c,
  visaFree: () => false,
  currencyOf: (c) => ({ TR: "TRY", SA: "SAR" })[c] ?? null,
};
const lex: Lexicon = { cities: [{ ref: ISTANBUL, names: ["إسطنبول", "Istanbul"] }], countries: [{ code: "TR", label: "تركيا", names: ["تركيا"] }] };
const airport: AirportAnswer = (code, asOrigin) => (["RUH", "IST"].includes(code) ? { code, label: code, ...(asOrigin ? { currency: "SAR" } : {}) } : null);
const FULL: Trip = {
  city: ISTANBUL,
  origin: { code: "RUH", label: "الرياض", currency: "SAR" },
  dates: { depart: "2027-01-12", ret: "2027-01-18" },
  travelers: { party: { adults: 2, childrenAges: [7], infants: 0 }, cabin: "economy", rooms: 1 },
};

function deps(over: Partial<ToolDeps> = {}): ToolDeps {
  return {
    locale: "ar",
    fetch: (async () => new Response("{}", { status: 500 })) as typeof fetch,
    iata: (s) => (/^[A-Z]{3}$/.test(s) ? s : null),
    servicesFor: () => [
      { kind: "esim", links: [{ partner: "airalo", name: "Airalo", href: "/api/go/tp?b=airalo&c=TR&p=istanbul" }] },
      { kind: "transfer", links: [{ partner: "kiwitaxi", name: "Kiwitaxi", href: "/api/go/tp?b=kiwitaxi" }] },
      { kind: "car", links: [{ partner: "localrent", name: "Localrent", href: "/api/go/tp?b=localrent" }] },
      { kind: "luggage", links: [{ partner: "radicalstorage", name: "Radical Storage", href: "/api/go/tp?b=radicalstorage" }] },
    ],
    carHire: (a, f, t) => [{ partner: "kayak-cars", name: "KAYAK", href: `https://www.kayak.com/cars/${a}/${f}/${t}` }],
    compensation: { partner: "airhelp", name: "AirHelp", href: "/api/go/tp?b=airhelp" },
    visaFor: (c) => (c === "TR" ? { category: "free", source: "https://www.mfa.gov.tr/", checked: "2026-09-26" } : null),
    officialVisa: (c) => (c === "TR" ? "https://www.evisa.gov.tr/" : undefined),
    agencyVisa: () => undefined,
    ...over,
  };
}
const json = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

// —— TripContext ————————————————————————————————————————————————

test("TripContext reads the whole trip, each service's state and the history", () => {
  const flights = stateFor("flights", FULL, places);
  let conv: Conv = { ...EMPTY_CONV, trip: { ...FULL, nat: "sa" }, turns: [{ k: "a1", u: "رحلة لإسطنبول", state: answer(flights, "budget", { amount: "3000", currency: "SAR" }) }] };
  conv = answerBooked(markExit(conv, { i: "flights", at: 1, label: "RUH-IST" }), true);
  conv = setSkipped(markExit(conv, { i: "hotels", at: 2, label: "x" }), "esim", true);
  const c = toTripContext("abcdefghij", conv);
  assert.equal(c.tripId, "abcdefghij");
  assert.deepEqual(c.destinations, [{ kind: "city", country: "TR", slug: "istanbul", label: "إسطنبول" }]);
  assert.deepEqual(c.dates, { depart: "2027-01-12", return: "2027-01-18", legs: [] });
  assert.deepEqual(c.travelers, { adults: 2, childrenAges: [7], infants: 0 });
  assert.equal(c.rooms, 1);
  assert.deepEqual(c.budget.flights, { amount: 3000, currency: "SAR" });
  assert.equal(c.currency, "SAR");
  assert.equal(c.passport, "SA");
  assert.deepEqual(c.bookedServices, { flights: "confirmed", hotels: "clicked_partner", esim: "skipped" });
  assert.equal(c.activeService, "flights");
  assert.equal(c.conversationHistory[0].said, "رحلة لإسطنبول");
  assert.equal(c.status, "active");
  assert.equal(toTripContext("x", finish(conv, 9)).status, "closed");
  const line = contextLine(c);
  assert.match(line, /إسطنبول/);
  assert.match(line, /booked flights/);
  assert.doesNotMatch(line, /hotels/, "an exit he has not confirmed is not «booked»");
});

// —— FlowRegistry ——————————————————————————————————————————————————

test("FlowRegistry holds the 14 services of the diagrams, in the start screen's groups and order", () => {
  assert.equal(FLOWS.length, 14);
  for (const g of START_GROUPS) assert.deepEqual(FLOWS.filter((f) => f.group === g.key).map((f) => f.tool), g.tools);
  assert.equal(flowOf("flights")?.view, "flightSheet");
  assert.equal(flowOf("combo")?.view, "comboTabs");
  assert.deepEqual(flowOf("esim")?.needs, ["esim"]);
  assert.equal(flowOf("hotel")?.engine, "hotel");
  // Every partner-free answer leaves no «حجزت؟».
  for (const t of ["visa", "currency", "seasons", "plan", "destinations", "budget", "suggest"] as const) assert.equal(flowOf(t)?.partnerExit, false, t);
});

test("required vs optional steps, and what the trip filled is named for the editable summary", () => {
  const s = stateFor("hotels", FULL, places);
  assert.deepEqual(flowSteps(s), [
    { slot: "city", required: true },
    { slot: "dates", required: true },
    { slot: "travelers", required: true },
    { slot: "budget", required: false },
    { slot: "hotelPrefs", required: false },
  ]);
  assert.equal(nextStep(s)?.slot, "budget", "place, dates and party are never asked again");
  assert.deepEqual(fromTrip(s, FULL).sort(), ["dates", "place", "travelers"]);
  assert.deepEqual(fromTrip(stateFor("hotels", {}, places), {}), []);
});

test("the plan offers «تخصيص أدق» after its five questions; «no» shows the plan, «yes» asks four more, each optional", () => {
  let s = stateFor("plan", FULL, places);
  s = answer(s, "company", "couple");
  s = skip(skip(s, "interests"), "pace");
  assert.equal(nextStep(s)?.slot, "tailor");
  assert.equal(nextStep(answer(s, "tailor", "no")), null);
  const more = answer(s, "tailor", "yes");
  assert.deepEqual(flowSteps(more).slice(-4), [
    { slot: "start", required: false },
    { slot: "move", required: false },
    { slot: "spend", required: false },
    { slot: "food", required: false },
  ]);
  assert.equal(nextStep(answer(answer(more, "start", "early"), "move", "car"))?.slot, "spend");
});

// —— ServiceTools ————————————————————————————————————————————————

test("searchFlights: the site's own results page (every seller), or «not ready» — never a made-up list", () => {
  const ready = skip(skip(stateFor("flights", FULL, places), "budget"), "flightPrefs");
  const r = searchFlights(ready, deps());
  assert.equal(r.kind, "page");
  if (r.kind === "page") {
    assert.match(r.href, /^\/ar\/results\?/);
    assert.equal(r.viewAllHref, r.href);
  }
  assert.deepEqual(searchFlights(stateFor("flights", {}, places), deps()), { kind: "none", tool: "searchFlights", reason: "not_ready" });
});

test("getTripServices: partner cards with no price, our exits, car hire for the dates, compensation; only the needs asked", () => {
  const all = getTripServices({ country: "TR", city: "istanbul", cityNameEn: "Istanbul", airport: "IST", dates: { from: "2027-01-12", to: "2027-01-18" } }, deps());
  assert.equal(all.kind, "partners");
  if (all.kind !== "partners") return;
  assert.equal(all.priced, false);
  assert.deepEqual(all.groups.map((g) => g.need), ["esim", "transfer", "car", "luggage", "compensation"]);
  assert.equal(all.groups.find((g) => g.need === "car")?.links.length, 2);
  assert.match(all.viewAllHref, /^\/ar\/services\?code=TR&city=istanbul$/);
  const esim = getTripServices({ country: "TR", city: "istanbul", cityNameEn: "Istanbul" }, deps(), ["esim"]);
  assert.deepEqual(esim.kind === "partners" && esim.groups.map((g) => g.need), ["esim"]);
});

test("checkVisa: a status only for a Saudi passport and a country in our data, with its source and date", () => {
  const sa = checkVisa({ country: "TR", passport: "SA" }, deps());
  assert.equal(sa.kind === "visa" && sa.visa.status?.category, "free");
  assert.equal(sa.kind === "visa" && sa.visa.status?.checked, "2026-09-26");
  const other = checkVisa({ country: "TR", passport: "other" }, deps());
  assert.equal(other.kind === "visa" && other.visa.status, null, "another passport: official sources only");
  const unknown = checkVisa({ country: "ZZ", passport: "SA" }, deps());
  assert.equal(unknown.kind === "visa" && unknown.visa.status, null, "a country not in our data: no status");
});

test("convertCurrency and getActivities: live figures only; no rate or no offer is said, never filled", async () => {
  const r = await convertCurrency({ from: "SAR", to: "TRY", amount: 1000 }, deps({ fetch: json({ rate: 9.12, updatedAt: "2026-12-16" }) }));
  assert.deepEqual(r, { kind: "rate", tool: "convertCurrency", from: "SAR", to: "TRY", rate: 9.12, amount: 1000, result: 9120, updatedAt: "2026-12-16" });
  assert.equal((await convertCurrency({ from: "SAR", to: "TRY", amount: 1000 }, deps({ fetch: json({ rate: null }) }))).kind, "none");
  const acts = await getActivities({ country: "TR", city: "istanbul" }, deps({ fetch: json({ ok: true, offers: [{ code: "A", title: "Bosphorus", priceFrom: 25, currency: "USD", url: "https://x" }, { code: "B", title: "No price", currency: "USD", url: "https://y" }] }) }));
  assert.equal(acts.kind, "activities");
  if (acts.kind === "activities") {
    assert.deepEqual(acts.items.map((i) => i.price), [{ amount: 25, currency: "USD" }, null]);
    assert.equal(acts.priced, true);
  }
  assert.equal((await getActivities({ country: "TR", city: "istanbul" }, deps({ fetch: json({ ok: true, offers: [] }) }))).kind, "none");
});

// —— Orchestrator ——————————————————————————————————————————————————

test("the guided orchestrator reads on the device; the LLM one answers in the same shape from the agent route", async () => {
  const ctx = toTripContext("abcdefghij", { ...EMPTY_CONV, trip: FULL });
  const g = await guidedOrchestrator.hear({ text: "فنادق إسطنبول", trip: {}, ctx, locale: "ar" }, { lex, places, airport });
  assert.equal(g.kind, "heard");
  if (g.kind === "heard") {
    assert.deepEqual(g.heard.intents, ["hotels"]);
    assert.equal(g.heard.trip.city?.slug, "istanbul");
  }
  assert.equal((await guidedOrchestrator.hear({ text: "مرحبا", trip: {}, ctx, locale: "ar" }, { lex, places, airport })).kind, "none");
  let sent = "";
  const agent = (async (_u: string, init?: RequestInit) => {
    sent = String(init?.body);
    return new Response(JSON.stringify({ ok: true, reading: { intents: ["plan"], city: "Istanbul", origin: null, destination: null, country: null, depart: null, ret: null, month: null, adults: null, childrenAges: [], amount: null, currency: null, currencyTo: null, notTravel: false } }), { status: 200 });
  }) as unknown as typeof fetch;
  const l = await llmOrchestrator.hear({ text: "ابي خطة", trip: {}, ctx, locale: "ar" }, { lex, places, airport, fetch: agent });
  assert.equal(l.kind === "heard" && l.heard.intents[0], "plan");
  assert.match(JSON.parse(sent).context, /from RUH/, "the agent reads the TripContext");
  const off = (async () => new Response(JSON.stringify({ ok: false, reason: "off" }), { status: 200 })) as unknown as typeof fetch;
  assert.deepEqual(await llmOrchestrator.hear({ text: "x y", trip: {}, ctx, locale: "ar" }, { lex, places, airport, fetch: off }), { kind: "none", reason: "off" });
});
