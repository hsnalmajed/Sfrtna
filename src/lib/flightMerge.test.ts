import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeFlights, type MergeFlight } from "./flightMerge.ts";

const leg = (t: string, n = "") => ({ depCode: "RUH", arrCode: "IST", depDate: "2026-12-17", depTime: t, arrTime: "07:00", flightNumber: n });

test("same itinerary from two sources appears once, at the lower price", () => {
  const top: MergeFlight[] = [{ price: 1300, legs: [leg("02:55", "TK 145")], best: true }];
  const cheap: MergeFlight[] = [
    { price: 1168, legs: [leg("02:55", "TK145")] },
    { price: 1200, legs: [leg("08:10")] },
  ];
  const out = mergeFlights(top, cheap);
  assert.equal(out.length, 2);
  assert.equal(out[0].price, 1168);
  assert.equal(out[0].best, true);
});

test("every seller is kept with its own price", () => {
  const sky: MergeFlight[] = [{ price: 1250, legs: [leg("02:55")], sellers: [{ name: "Rehlat", price: 1250 }, { name: "flynas", price: 1290 }] }];
  const other: MergeFlight[] = [{ price: 1230, legs: [leg("02:55")], sellers: [{ name: "Kiwi.com", price: 1230 }, { name: "flynas", price: 1275 }] }];
  const [f] = mergeFlights(sky, other);
  assert.equal(f.price, 1230);
  assert.deepEqual(f.sellers?.map((s) => `${s.name}:${s.price}`), ["Kiwi.com:1230", "Rehlat:1250", "flynas:1275"]);
});

test("a different time or a different way back is another flight; bad prices dropped", () => {
  const back = { legs: [{ depCode: "IST", arrCode: "RUH", depDate: "2026-12-24", depTime: "10:00", arrTime: "14:00" }] };
  const out = mergeFlights(
    [{ price: 900, legs: [leg("08:00")] }, { price: 950, legs: [leg("08:00")], back }],
    [{ price: 990, legs: [leg("20:00")] }, { price: 0, legs: [leg("09:00")] }, { price: NaN, legs: [leg("10:00")] }],
  );
  assert.deepEqual(out.map((f) => f.price), [900, 950, 990]);
});
