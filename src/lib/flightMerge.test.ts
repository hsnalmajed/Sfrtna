import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeFlights, type MergeFlight } from "./flightMerge.ts";

const leg = (n: string, t: string) => ({ flightNumber: n, depDate: "2026-12-17", depTime: t });

test("same itinerary from two answers appears once, at the lower price", () => {
  const top: MergeFlight[] = [{ price: 1300, legs: [leg("TK 145", "02:55")], best: true }];
  const cheap: MergeFlight[] = [
    { price: 1168, legs: [leg("TK145", "02:55")] },
    { price: 1200, legs: [leg("XY 501", "08:10"), leg("PC 811", "14:00")] },
  ];
  const out = mergeFlights(top, cheap);
  assert.equal(out.length, 2);
  assert.equal(out[0].price, 1168);
  assert.equal(out[0].best, true);
  assert.equal(out[1].legs.length, 2);
});

test("different times are different flights; bad prices are dropped", () => {
  const out = mergeFlights(
    [{ price: 900, legs: [leg("XY 1", "08:00")] }],
    [{ price: 950, legs: [leg("XY 1", "20:00")] }, { price: 0, legs: [leg("XY 2", "09:00")] }, { price: NaN, legs: [leg("XY 3", "09:00")] }],
  );
  assert.deepEqual(out.map((f) => f.price), [900, 950]);
});
