// Recovery when no source priced a flight (owner 5 Dec 2026): the same
// search a day earlier or later, inside Sfrtna — never other sites' links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shiftedSearchUrl } from "./shiftSearch.ts";

const href =
  "https://sfrtna.com/ar/results?flightSearch=RUH1712IST2412c1#tripType=flight&origin=RUH&departDate=2026-12-17&destination=IST&returnDate=2026-12-24&cabin=business";

test("a day later moves both dates in the hash and the partner code", () => {
  const u = new URL(shiftedSearchUrl(href, 1, "2026-12-05") as string);
  assert.equal(u.searchParams.get("flightSearch"), "RUH1812IST2512c1");
  const h = new URLSearchParams(u.hash.slice(1));
  assert.equal(h.get("departDate"), "2026-12-18");
  assert.equal(h.get("returnDate"), "2026-12-25");
  assert.equal(h.get("cabin"), "business");
});

test("crosses a month and keeps one-way trips one-way", () => {
  const ow = "https://sfrtna.com/ar/results?flightSearch=JED3112DXB2#tripType=flight&departDate=2026-12-31&returnDate=";
  const u = new URL(shiftedSearchUrl(ow, 1, "2026-12-05") as string);
  assert.equal(u.searchParams.get("flightSearch"), "JED0101DXB2");
  assert.equal(new URLSearchParams(u.hash.slice(1)).get("departDate"), "2027-01-01");
});

test("never a departure in the past, never a guess", () => {
  assert.equal(shiftedSearchUrl(href, -1, "2026-12-17"), null);
  assert.equal(shiftedSearchUrl("https://sfrtna.com/ar/results", 1, "2026-12-05"), null);
  assert.equal(shiftedSearchUrl("not a url", 1, "2026-12-05"), null);
});
