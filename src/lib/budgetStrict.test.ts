import { test } from "node:test";
import assert from "node:assert/strict";
import { fits, routeFits, suggestionFits } from "./budgetStrict.ts";
import { areasFor, mergeCheapest } from "./exploreAreas.ts";

test("a price fits only when known and within the budget", () => {
  assert.equal(fits(5000, 5000), true);
  assert.equal(fits(5001, 5000), false);
  assert.equal(fits(0, 5000), false);
  assert.equal(fits(null, 5000), false);
  assert.equal(fits(undefined, 5000), false);
  assert.equal(fits(Number.NaN, 5000), false);
  // No budget: no ceiling.
  assert.equal(fits(99999, 0), true);
  assert.equal(fits(null, 0), true);
});

test("a destination needs its flight within the budget and, when asked, its hotel within the hotel budget", () => {
  assert.equal(suggestionFits({ totalPrice: 2443 }, 5000), true);
  assert.equal(suggestionFits({ totalPrice: 5400 }, 5000), false);
  assert.equal(suggestionFits({ totalPrice: 0 }, 5000), false);
  assert.equal(suggestionFits({ totalPrice: 2443, stay: { total: 1800 } }, 5000, 2000), true);
  assert.equal(suggestionFits({ totalPrice: 2443, stay: { total: 2100 } }, 5000, 2000), false);
  // A hotel budget with no hotel price: cannot be said to fit.
  assert.equal(suggestionFits({ totalPrice: 2443 }, 5000, 2000), false);
  // No hotel budget: the hotel does not decide.
  assert.equal(suggestionFits({ totalPrice: 2443 }, 5000, 0), true);
});

test("a route needs every flight priced and both budgets kept", () => {
  assert.equal(routeFits({ totalPrice: 4200 }, 5000), true);
  assert.equal(routeFits({ totalPrice: 4200, partlyPriced: true }, 5000), false);
  assert.equal(routeFits({ totalPrice: 5200 }, 5000), false);
  assert.equal(routeFits({ totalPrice: 4200, hotelTotal: 3000 }, 5000, 3000), true);
  assert.equal(routeFits({ totalPrice: 4200, hotelTotal: 3100 }, 5000, 3000), false);
  assert.equal(routeFits({ totalPrice: 4200 }, 5000, 3000), false);
});

test("explore answers merge to the cheapest fare per airport; null only when every ask failed", () => {
  const merged = mergeCheapest([
    [{ airport: "CDG", price: 2900 }, { airport: "IST", price: 1200 }],
    null,
    [{ airport: "CDG", price: 2443 }, { airport: "NCE", price: 2600 }],
  ]);
  assert.deepEqual(
    merged?.sort((a, b) => a.airport.localeCompare(b.airport)),
    [{ airport: "CDG", price: 2443 }, { airport: "IST", price: 1200 }, { airport: "NCE", price: 2600 }]
  );
  assert.equal(mergeCheapest([null, null]), null);
  assert.deepEqual(mergeCheapest([[], null]), []);
});

test("regions asked follow the traveller's continents", () => {
  assert.equal(areasFor([]).length, 7);
  assert.equal(areasFor(undefined).length, 7);
  assert.deepEqual(areasFor(["europe"]).map((a) => a.name), ["Europe"]);
  assert.deepEqual(areasFor(["asia"]).map((a) => a.name), ["Asia", "Middle East"]);
});
