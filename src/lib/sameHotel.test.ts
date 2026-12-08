// Regression (live check 8 Dec 2026): a search for «Shaza Regency Plaza Al
// Madinah» opened Google's «Madinah Hilton» (210 m away) — the shared word
// «madinah» and the 350 m «same place» rule both let it through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sameHotel } from "./sameHotel.ts";

const SHAZA_AGODA = { lat: 24.47367, lng: 39.61014 };
const GOOGLE_HILTON = { name: "Madinah Hilton", nameAr: "المدينة هيلتون", lat: 24.471902099999998, lng: 39.6109279 };

test("a neighbour sharing only the city's name is not the searched hotel", () => {
  assert.equal(sameHotel(GOOGLE_HILTON, "Shaza Regency Plaza Al Madinah Medina, Saudi Arabia", SHAZA_AGODA), false);
  assert.equal(sameHotel(GOOGLE_HILTON, "Shaza Regency Plaza Al Madinah", null), false);
  assert.equal(sameHotel(GOOGLE_HILTON, "شذا ريجنسي بلازا المدينة المنورة", null), false);
});

test("Google's other name at the same place is still the hotel (LVIV Hotel 7 = Lafif Al-Khaldia)", () => {
  assert.equal(sameHotel({ name: "LVIV Hotel 7", lat: 24.4624103, lng: 39.6566225 }, "Lafif Hotel Al-Khaldia", { lat: 24.4625, lng: 39.65666 }), true);
});

test("a distinctive word of the name still finds it (Lafif Compound = Lafif Apartments Al-Salam)", () => {
  assert.equal(sameHotel({ name: "كمباوند لفيف - Lafif Compound", lat: 24.4627, lng: 39.5729 }, "Lafif Apartments Al-Salam", { lat: 24.46245, lng: 39.57247 }), true);
});

test("the same name far away is refused", () => {
  assert.equal(sameHotel({ name: "Shaza Regency Plaza", lat: 21.42, lng: 39.82 }, "Shaza Regency Plaza Al Madinah", SHAZA_AGODA), false);
});
