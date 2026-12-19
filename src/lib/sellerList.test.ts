import { test } from "node:test";
import assert from "node:assert/strict";
import { joinSellers, sellerAllowed, sellerKey, type SellerRow } from "./sellerList.ts";

const row = (name: string, price: number, more: Partial<SellerRow> = {}): SellerRow => ({ name, price, href: `https://x.test/${name}`, airline: false, ours: false, ...more });

test("one company under the names its sources use", () => {
  assert.equal(sellerKey("Trip.com"), sellerKey("trip.com"));
  assert.equal(sellerKey("Etihad Airways"), "etihad");
  assert.equal(sellerKey("Pegasus Airlines"), "pegasus");
  assert.equal(sellerKey("Gulf Air"), "gulfair");
  assert.notEqual(sellerKey("flynas"), sellerKey("flyadeal"));
});

test("refused sellers never reach the list", () => {
  assert.equal(sellerAllowed("Travelwings.com"), false);
  assert.equal(sellerAllowed("TravelWings"), false);
  assert.equal(sellerAllowed("UBFly"), false);
  assert.equal(sellerAllowed("Rehlat"), true);
  assert.deepEqual(joinSellers([row("UBFly", 100), row("flynas", 200)]).map((x) => x.name), ["flynas"]);
});

test("every seller, cheapest first, each once at its lowest price", () => {
  const out = joinSellers([row("Kiwi.com", 900), row("flynas", 860)], [row("kiwi.com", 850), row("Almosafer", 870)]);
  assert.deepEqual(out.map((x) => [x.name, x.price]), [["kiwi.com", 850], ["flynas", 860], ["Almosafer", 870]]);
});

test("no site without a price or a link; equal price keeps the link that pays us", () => {
  const out = joinSellers([row("A", 0), row("B", NaN), row("C", 5, { href: "" }), row("Trip.com", 700)], [row("trip.com", 700, { ours: true })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].ours, true);
});
