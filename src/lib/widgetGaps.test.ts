// Regression (audit 4 Dec 2026): Riyadh searches waited 10 s for a widget
// that has no Riyadh fares before the live sources were asked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { widgetLacksRoute } from "./widgetGaps.ts";

test("a Riyadh departure or arrival skips the widget wait", () => {
  assert.equal(widgetLacksRoute({ origin: "RUH", destination: "IST" }), true);
  assert.equal(widgetLacksRoute({ origin: "ist", destination: "ruh" }), true);
});

test("other routes keep the widget first", () => {
  assert.equal(widgetLacksRoute({ origin: "JED", destination: "IST" }), false);
  assert.equal(widgetLacksRoute(null), false);
});
