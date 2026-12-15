// «اختر» on a hotel card: always the hotel's own page, whatever list it sits in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hotelCardHref } from "./hotelCardHref.ts";

const SHAZA = { name: "Shaza Al Madina", nameAr: "شذا المدينة", token: "tok1", beforeTax: false };
const AREA = { cityQuery: "Medina", cityName: "المدينة المنورة", citySlug: "medina" };

test("from the flight + hotel results page: the hotel page, not the flight results again", () => {
  const sp = new URLSearchParams("origin=RUH&destination=MED&departDate=2027-01-10&returnDate=2027-01-14&combo=1");
  const href = hotelCardHref("ar", sp, SHAZA, { ...AREA, embedded: false, back: `/ar/results?${sp}` });
  assert.ok(href.startsWith("/ar/hotel-results?"), href);
  const q = new URLSearchParams(href.split("?")[1]);
  assert.equal(q.get("hmode"), "known");
  assert.equal(q.get("open"), "1");
  assert.equal(q.get("hotel"), "Shaza Al Madina");
  assert.equal(q.get("label"), "شذا المدينة");
  assert.equal(q.get("hotelArea"), "Medina");
  assert.equal(q.get("hcity"), "medina");
  assert.equal(q.get("back"), `/ar/results?${sp}`);
  assert.equal(q.get("cmp"), null);
});

test("inside the conversation: the hotel page with the way back (cmp=1), never /companion", () => {
  const sp = new URLSearchParams("hmode=city&city=Medina&checkIn=2027-01-10&checkOut=2027-01-14&adults=2");
  const href = hotelCardHref("en", sp, { ...SHAZA, beforeTax: true, agodaId: 123 }, { ...AREA, embedded: true, back: "/en/companion?v=2&c=abcdefghij" });
  assert.ok(href.startsWith("/en/hotel-results?"), href);
  const q = new URLSearchParams(href.split("?")[1]);
  assert.equal(q.get("cmp"), "1");
  assert.equal(q.get("city"), null, "the list's own city is not carried");
  assert.equal(q.get("label"), null, "the Arabic name only in Arabic");
  assert.equal(q.get("token"), null, "a before-tax price has no Google token");
  assert.equal(q.get("ag"), "123");
});
