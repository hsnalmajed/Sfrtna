// The control centre's supply counts (src/lib/supply.ts): only live prices
// count, one row per (partner, different item), and Agoda is one partner
// whichever list priced the hotel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { activityRows, agodaRows, flightRows, hotelRows, partnerName, recordSupply } from "./supply.ts";

const offer = (source: string, perNight: number | null, beforeTax: number | null = null) => ({
  source,
  perNight,
  total: null,
  perNightBeforeTax: beforeTax,
  official: false,
  link: null,
});
// Only the fields hotelRows reads; the rest of HotelResult is not needed here.
const hotel = (over: Record<string, unknown>) => ({ name: "Hotel X", token: null, agodaId: null, offers: [], ...over }) as never;

test("hotels: one row per site with a live price; no price, no row", () => {
  const rows = hotelRows(
    [
      hotel({ token: "ChA1", offers: [offer("Booking.com", 400), offer("Expedia.com", null), offer("Agoda", null, 350)] }),
      hotel({ token: "ChB2", offers: [offer("Booking.com", 0)] }),
    ],
    "Dubai",
  );
  assert.deepEqual(rows, [
    ["hotel", "Booking.com", "g:ChA1", "Dubai"],
    ["hotel", "Agoda", "g:ChA1", "Dubai"],
  ]);
});

test("hotels: keyed by the Agoda id when known, so Agoda's own list counts the same hotel once", () => {
  const rows = hotelRows([hotel({ token: "ChA1", agodaId: 77, offers: [offer("agoda.com", 300)] })], "Dubai");
  assert.deepEqual(rows, [["hotel", "Agoda", "a:77", "Dubai"]]);
  assert.deepEqual(agodaRows([77], "dubai"), [["hotel", "Agoda", "a:77", "dubai"]]);
});

test("hotels: a site listed twice for one hotel is one row", () => {
  const rows = hotelRows([hotel({ name: "Same", offers: [offer("Booking.com", 300), offer("Booking.com", 310)] })], "");
  assert.equal(rows.length, 1);
  assert.equal(rows[0][2], "n:same");
});

const leg = (flightNumber: string, airline: string) => ({
  depDate: "2027-01-10",
  arrDate: "2027-01-10",
  depTime: "08:00",
  depCode: "RUH",
  arrTime: "12:00",
  arrCode: "IST",
  minutes: 240,
  airline,
  logo: "",
  flightNumber,
});

test("flights: every seller and airline of a priced itinerary; unpriced flights skipped", () => {
  const rows = flightRows(
    [
      { price: 1500, minutes: 240, stops: 0, layovers: [], legs: [leg("TK 145", "Turkish Airlines")], best: true, sellers: [{ name: "Rehlat", price: 1500, href: "", airline: false }, { name: "Kiwi", price: 0, href: "", airline: false }] },
      { price: 0, minutes: 240, stops: 0, layovers: [], legs: [leg("XY 1", "flynas")], best: false },
    ],
    "RUH-IST",
    "Google Flights",
  );
  assert.deepEqual(rows, [
    ["flight", "Rehlat", "TK 145@2027-01-10", "RUH-IST"],
    ["airline", "Turkish Airlines", "TK 145@2027-01-10", "RUH-IST"],
  ]);
});

test("flights: no seller list → the source's own price", () => {
  const rows = flightRows([{ price: 900, minutes: 120, stops: 0, layovers: [], legs: [leg("XY 1", "flynas")], best: true }], "RUH-DXB", "Google Flights");
  assert.equal(rows[0][1], "Google Flights");
});

test("activities: only priced ones", () => {
  const tours = [
    { code: "P1", title: "", description: "", currency: "SAR", priceFrom: 120 },
    { code: "P2", title: "", description: "", currency: "SAR" },
  ] as never[];
  assert.deepEqual(activityRows("Viator", tours, "istanbul"), [["activity", "Viator", "P1", "istanbul"]]);
});

test("partner names: Agoda always one name", () => {
  assert.equal(partnerName("agoda.com"), "Agoda");
  assert.equal(partnerName("  Booking.com "), "Booking.com");
});

test("recordSupply never throws outside Cloudflare", () => {
  assert.doesNotThrow(() => recordSupply(new Request("https://sfrtna.com/api/x"), [["hotel", "Agoda", "a:1", ""]]));
});
