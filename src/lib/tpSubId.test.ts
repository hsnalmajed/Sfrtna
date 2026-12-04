// Regression (audit 4 Dec 2026): every Travelpayouts exit carried
// sub_id=activities, whatever the section.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tpSubId } from "./tpSubId.ts";

const kinds: Record<string, string> = { airalo: "esim", kiwitaxi: "transfer", localrent: "car", radicalstorage: "luggage" };
const kindOf = (b: string) => kinds[b];

test("flight brands report flights", () => {
  assert.equal(tpSubId("aviasales", kindOf), "flights");
  assert.equal(tpSubId("kiwi", kindOf), "flights");
});

test("place brands report their own kind", () => {
  assert.equal(tpSubId("airalo", kindOf), "esim");
  assert.equal(tpSubId("kiwitaxi", kindOf), "transfer");
  assert.equal(tpSubId("localrent", kindOf), "car");
  assert.equal(tpSubId("radicalstorage", kindOf), "luggage");
});

test("activity searches stay activities", () => {
  assert.equal(tpSubId("klook", kindOf), "activities");
  assert.equal(tpSubId("tiqets", kindOf), "activities");
});
