// Regression (audit 8 Dec 2026): hotel results lost Agoda on some dates and
// some hotels. Causes: Google names the hotel otherwise than Agoda («LVIV
// Hotel 7» = Agoda «Lafif Hotel Al-Khaldia»), so the name match gave no id;
// and Agoda lists one hotel twice, the wrong twin having no rooms.
// Rows below are the real ones from public/data/agoda/tiles/24_39.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { agodaIdNear, listingIds, matchAgodaRows, placeWords, pricedListing, type AgodaRow } from "./agodaPick.ts";

const LAFIF: AgodaRow = [91948701, 23028, 24.4625, 39.65666, "Lafif Hotel Al-Khaldia", 1];
const LAFIF_TWIN: AgodaRow = [80658454, 23028, 24.46287, 39.6589, "Lafif Hotel Al-Khaldya", 0];
const PLATINUM: AgodaRow = [13576479, 23028, 24.46299, 39.6576, "PLATINUM HOTEL", 1];
const ARAEK: AgodaRow = [74517244, 23028, 24.46974, 39.6047, "Araek Taiba Hotel", 1];
const ROWS = [LAFIF, LAFIF_TWIN, PLATINUM, ARAEK];
// Where Google places «LVIV Hotel 7» (its name for Lafif Al-Khaldia).
const GOOGLE_LVIV = { name: "LVIV Hotel 7", lat: 24.4624103, lng: 39.6566225 };

test("Google's other name finds no Agoda id by name: why the page's own id is needed", () => {
  assert.equal(matchAgodaRows(GOOGLE_LVIV, ROWS), null);
});

test("the page's Agoda id is trusted when it is at the hotel's place", () => {
  assert.equal(agodaIdNear(91948701, GOOGLE_LVIV, ROWS), true);
});

test("the page's Agoda id is refused when it is elsewhere (never a neighbour's price)", () => {
  // Araek Taiba is ~5.3 km from Lafif.
  assert.equal(agodaIdNear(74517244, GOOGLE_LVIV, ROWS), false);
  assert.equal(agodaIdNear(99999999, GOOGLE_LVIV, ROWS), false);
  assert.equal(agodaIdNear(91948701, GOOGLE_LVIV, null), false);
});

test("same name → every twin listing is matched, the nearest first", () => {
  const m = matchAgodaRows({ name: "Lafif Hotel Al-Khaldia", lat: 24.4625, lng: 39.65666 }, ROWS);
  assert.ok(m);
  assert.equal(m.hotelId, 91948701);
  assert.deepEqual(m.ids, [91948701, 80658454]);
});

test("a neighbour with another name is never matched", () => {
  const m = matchAgodaRows({ name: "Lafif Hotel Al-Khaldia", lat: 24.4625, lng: 39.65666 }, ROWS);
  assert.ok(m && !m.ids.includes(13576479));
});

test("page id first, then matches, no duplicates or bad ids", () => {
  assert.deepEqual(listingIds(91948701, [80658454, 91948701]), [91948701, 80658454]);
  assert.deepEqual(listingIds(undefined, [80658454]), [80658454]);
  assert.deepEqual(listingIds(undefined, undefined), []);
  assert.deepEqual(listingIds(0, [-1, 1.5, 7]), [7]);
});

test("the priced twin is used, not the first one", () => {
  // Araek Taiba: Agoda had rooms on 74517244 only (962.37), not on 31470589.
  const rates = [{ hotelId: 74517244, dailyRate: 962.37 }];
  assert.deepEqual(pricedListing([31470589, 74517244], rates), { hotelId: 74517244, dailyRate: 962.37 });
});

test("the cheapest priced listing of this hotel wins; other hotels' rates are ignored", () => {
  const rates = [
    { hotelId: 1, dailyRate: 300 },
    { hotelId: 2, dailyRate: 250 },
    { hotelId: 3, dailyRate: 100 },
    { hotelId: 2, dailyRate: 0 },
  ];
  assert.equal(pricedListing([1, 2], rates)?.dailyRate, 250);
});

// Regression (live check 8 Dec 2026): Google's «Madinah Hilton» took Agoda's
// «Shaza Regency Plaza Al Madinah» (210 m away) as a twin through «madinah»,
// so the Shaza search showed Hilton's page and Shaza's price on Hilton.
const TILE = JSON.parse(readFileSync(new URL("../../public/data/agoda/tiles/24_39.json", import.meta.url), "utf8")) as AgodaRow[];
const GOOGLE_HILTON = { name: "Madinah Hilton", lat: 24.471902099999998, lng: 39.6109279 };

test("the city's own name is a place word, a hotel's name is not", () => {
  const place = placeWords(TILE);
  assert.ok(place.has("madinah"));
  assert.ok(!place.has("hilton") && !place.has("shaza") && !place.has("lafif") && !place.has("araek"));
});

test("Madinah Hilton matches Agoda's Madinah Hilton only, never Shaza", () => {
  const m = matchAgodaRows(GOOGLE_HILTON, TILE);
  assert.ok(m);
  assert.equal(m.hotelId, 66988);
  assert.ok(!m.ids.includes(63274755), `Shaza taken as a twin: ${m.ids.join(",")}`);
});

test("Shaza matches itself, not Hilton nor «Shaza Almonawara» 750 m away", () => {
  const m = matchAgodaRows({ name: "Shaza Regency Plaza Al Madinah", lat: 24.47367, lng: 39.61014 }, TILE);
  assert.ok(m);
  assert.deepEqual(m.ids, [63274755]);
});

test("the real tile still finds Lafif with its twin and Araek", () => {
  assert.deepEqual(matchAgodaRows({ name: "Lafif Hotel Al-Khaldia", lat: 24.4625, lng: 39.65666 }, TILE)?.ids.slice(0, 2), [91948701, 80658454]);
  assert.equal(matchAgodaRows({ name: "Araek Taiba Hotel", lat: 24.46974, lng: 39.6047 }, TILE)?.hotelId, 74517244);
});

test("no priced listing → no Agoda offer (nothing invented)", () => {
  assert.equal(pricedListing([1, 2], []), undefined);
  assert.equal(pricedListing([1, 2], null), undefined);
  assert.equal(pricedListing([1], [{ hotelId: 1, dailyRate: Number.NaN }]), undefined);
});
