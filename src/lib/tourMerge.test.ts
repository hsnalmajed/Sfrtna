import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeTours, toursNaming } from "./tourMerge.ts";
import type { ViatorTour } from "./viator.ts";

const t = (code: string, title: string, reviewCount?: number): ViatorTour => ({ code, title, description: "", currency: "USD", url: "x", priceFrom: 10, reviewCount });

test("two sellers' tours become one list: nothing lost, each seller's order kept", () => {
  const out = mergeTours([t("v1", "a", 900), t("v2", "b", 50)], [t("w1", "c", 561), t("w2", "d")]).map((x) => x.code);
  assert.deepEqual(out, ["v1", "w1", "v2", "w2"]);
});

test("a place's offers are only tours that name the place, not just its city", () => {
  const all = [t("1", "Hagia Sophia: Skip-the-Line Ticket"), t("2", "Istanbul: Galata District Audio Tour")];
  assert.deepEqual(toursNaming(all, "Hagia Sophia Istanbul", "Istanbul").map((x) => x.code), ["1"]);
  assert.deepEqual(toursNaming(all, "Istanbul", "Istanbul"), []);
  assert.deepEqual(toursNaming(all, "airport transfer", "Istanbul"), []);
});
