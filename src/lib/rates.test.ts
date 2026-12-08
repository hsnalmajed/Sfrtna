// Regression (audit 5 Dec 2026): rates come only from the CC0 currency feed
// (open.er-api.com required a visible attribution link we did not show).
import { test } from "node:test";
import assert from "node:assert/strict";
import { RATE_FEEDS, parseCurrencyApi, rateBetween } from "./rates.ts";

test("no feed that requires attribution", () => {
  assert.ok(RATE_FEEDS.length >= 2);
  for (const u of RATE_FEEDS) assert.ok(!u.includes("er-api"), u);
});

test("the feed's lower-case table becomes ours, SAR per USD kept", () => {
  const r = parseCurrencyApi({ date: "2026-12-04", usd: { sar: 3.75, try: 50.97, eur: 0.9, bad: "x", zero: 0 } });
  assert.ok(r);
  assert.equal(r.rates.SAR, 3.75);
  assert.equal(r.rates.BAD, undefined);
  assert.equal(r.rates.ZERO, undefined);
  assert.equal(r.updatedAt, "2026-12-04T00:00:00.000Z");
  assert.equal(Math.round((rateBetween("SAR", "TRY", r) ?? 0) * 100) / 100, 13.59);
});

test("an answer without the riyal or without a table is refused", () => {
  assert.equal(parseCurrencyApi({ date: "2026-12-04", usd: { eur: 0.9 } }), null);
  assert.equal(parseCurrencyApi({ error: "x" }), null);
  assert.equal(parseCurrencyApi(null), null);
});
