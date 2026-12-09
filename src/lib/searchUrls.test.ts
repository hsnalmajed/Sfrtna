// The search forms and «رفيق السفر» share these builders (owner 9 Dec):
// the addresses below are what TripPlanner / HotelPlanner sent before the
// move, key for key and in order. A change here changes the live forms.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  flightSearchPath,
  hotelSearchPath,
  validateFlightSearch,
  validateHotelSearch,
  type FlightSearch,
  type HotelSearch,
} from "./searchUrls.ts";
import { EMPTY_COMBO } from "./combo.ts";
import { NO_HOTEL_PREFS } from "./hotelPrefs.ts";

const KNOWN: Record<string, string> = { RUH: "RUH", IST: "IST", JED: "JED", DXB: "DXB", CDG: "CDG", "الرياض": "RUH" };
const iata = (x: string) => KNOWN[x.trim()] ?? null;

const flight = (over: Partial<FlightSearch> = {}): FlightSearch => ({
  mode: "known",
  tripRoute: "roundtrip",
  origin: "RUH",
  destination: "IST",
  departDate: "2026-12-17",
  returnDate: "2026-12-24",
  legs: [],
  travelers: { adults: 1, childrenAges: [], infants: 0 },
  cabin: "economy",
  depSlots: [],
  budget: "",
  currency: "SAR",
  directOnly: false,
  baggageIncluded: false,
  stopCount: 0,
  preferenceCategories: [],
  continents: [],
  seasonKinds: [],
  combo: null,
  hotelOut: "",
  v2: true,
  ...over,
});

const hotel = (over: Partial<HotelSearch> = {}): HotelSearch => ({
  mode: "discover",
  hotel: "",
  hotelPicked: false,
  hotelArea: "",
  hotelLabel: "",
  areaLabel: "",
  cityText: "المدينة المنورة",
  cityEntry: { nameEn: "Medina", nameAr: "المدينة المنورة" },
  agodaCity: null,
  checkIn: "2026-12-17",
  checkOut: "2026-12-20",
  travelers: { adults: 2, childrenAges: [], infants: 0 },
  rooms: 1,
  budget: "",
  currency: "SAR",
  minStars: 0,
  breakfast: false,
  prefs: NO_HOTEL_PREFS,
  suggest: false,
  v2: true,
  ...over,
});

/** Path + its query, decoded for readable comparison. */
const q = (path: string) => decodeURIComponent(path.replace(/\+/g, " "));

test("known round trip: every key in the forms' order, cabin and departure slot kept", () => {
  const p = flightSearchPath(
    flight({ travelers: { adults: 2, childrenAges: [7], infants: 1 }, cabin: "business", depSlots: ["1"] }),
    "ar",
  );
  assert.equal(
    q(p),
    "/ar/results?tripType=flight&tripRoute=roundtrip&origin=RUH&departDate=2026-12-17&adults=2&childrenAges=7&infants=1&budget=0&currency=SAR&directOnly=false&baggageIncluded=false&nights=7&cabin=business&dep=1&mode=known&destination=IST&returnDate=2026-12-24",
  );
});

test("known one way: empty return, five nights", () => {
  const p = flightSearchPath(flight({ tripRoute: "oneway", returnDate: "" }), "en");
  assert.equal(
    q(p),
    "/en/results?tripType=flight&tripRoute=oneway&origin=RUH&departDate=2026-12-17&adults=1&childrenAges=&infants=0&budget=0&currency=SAR&directOnly=false&baggageIncluded=false&nights=5&mode=known&destination=IST&returnDate=",
  );
});

test("multi-city: the first flight is the form's origin and date, then legs and leg=0", () => {
  const p = flightSearchPath(
    flight({
      tripRoute: "multicity",
      returnDate: "",
      legs: [
        { origin: "", destination: "IST", date: "" },
        { origin: "IST", destination: "CDG", date: "2026-12-20" },
        { origin: "CDG", destination: "RUH", date: "2026-12-27" },
      ],
    }),
    "ar",
  );
  const u = new URL(p, "https://x");
  assert.equal(u.pathname, "/ar/results");
  assert.deepEqual(
    [...u.searchParams.keys()],
    ["tripType", "tripRoute", "origin", "departDate", "adults", "childrenAges", "infants", "budget", "currency", "directOnly", "baggageIncluded", "nights", "destination", "returnDate", "legs", "leg"],
  );
  assert.equal(u.searchParams.get("tripRoute"), "multicity");
  assert.equal(u.searchParams.get("destination"), "IST");
  assert.equal(u.searchParams.get("returnDate"), "");
  assert.equal(u.searchParams.get("leg"), "0");
  assert.deepEqual(JSON.parse(u.searchParams.get("legs") as string), [
    { origin: "RUH", destination: "IST", date: "2026-12-17" },
    { origin: "IST", destination: "CDG", date: "2026-12-20" },
    { origin: "CDG", destination: "RUH", date: "2026-12-27" },
  ]);
});

test("suggest a destination: discover keys, no cabin or departure slot even when set", () => {
  const p = flightSearchPath(
    flight({
      mode: "discover",
      destination: "",
      budget: "5000",
      cabin: "business",
      depSlots: ["2"],
      preferenceCategories: ["beach", "family"],
      continents: ["europe"],
      seasonKinds: ["winter"],
    }),
    "ar",
  );
  assert.equal(
    q(p),
    "/ar/discover-results?tripType=flight&tripRoute=roundtrip&origin=RUH&departDate=2026-12-17&adults=1&childrenAges=&infants=0&budget=5000&currency=SAR&directOnly=false&baggageIncluded=false&nights=7&mode=discover&returnDate=2026-12-24&multiDestination=false&stops=2&oneWayOnly=false&preferenceCategory=beach,family&continents=europe&seasonKinds=winter",
  );
});

test("flight + hotel, one way: combo keys and the hotel's check-out (hco)", () => {
  const p = flightSearchPath(
    flight({ tripRoute: "oneway", returnDate: "", combo: { ...EMPTY_COMBO, budget: "3000", minStars: 4, rooms: 2 }, hotelOut: "2026-12-21" }),
    "ar",
  );
  const u = new URL(p, "https://x");
  assert.equal(u.searchParams.get("combo"), "1");
  assert.equal(u.searchParams.get("hb"), "3000");
  assert.equal(u.searchParams.get("hs"), "4");
  assert.equal(u.searchParams.get("hr"), "2");
  assert.equal(u.searchParams.get("hco"), "2026-12-21");
  assert.equal([...u.searchParams.keys()].at(-1), "hco");
});

test("a named hotel: budget only when given, rooms only above one", () => {
  const base = hotel({ mode: "known", hotel: " Hilton Riyadh ", hotelPicked: true, hotelArea: "Riyadh", hotelLabel: "هيلتون الرياض", cityText: "", cityEntry: null });
  assert.equal(
    q(hotelSearchPath(base, "ar")),
    "/ar/hotel-results?hmode=known&checkIn=2026-12-17&checkOut=2026-12-20&adults=2&childrenAges=&infants=0&hotel=Hilton Riyadh&hotelArea=Riyadh&label=هيلتون الرياض",
  );
  assert.equal(
    q(hotelSearchPath({ ...base, budget: "900", rooms: 2 }, "ar")),
    "/ar/hotel-results?hmode=known&checkIn=2026-12-17&checkOut=2026-12-20&adults=2&childrenAges=&infants=0&rooms=2&budget=900&currency=SAR&hotel=Hilton Riyadh&hotelArea=Riyadh&label=هيلتون الرياض",
  );
});

test("hotels in our city: city, label, budget, stars, suggest, breakfast", () => {
  assert.equal(
    q(hotelSearchPath(hotel({ minStars: 4, suggest: true, budget: "2000", breakfast: true, travelers: { adults: 2, childrenAges: [5, 9], infants: 1 } }), "ar")),
    "/ar/hotel-results?hmode=discover&checkIn=2026-12-17&checkOut=2026-12-20&adults=2&childrenAges=5,9&infants=1&city=Medina&label=المدينة المنورة&budget=2000&currency=SAR&minStars=4&hsug=1&breakfast=true",
  );
});

test("hotels in one of Agoda's places: name + country, Arabic label, its id", () => {
  const p = hotelSearchPath(
    hotel({ cityText: "Uzungol", cityEntry: null, agodaCity: { id: 98765, name: "Uzungol", nameAr: "أوزنجول", country: "Turkey" } }),
    "ar",
  );
  assert.equal(
    q(p),
    "/ar/hotel-results?hmode=discover&checkIn=2026-12-17&checkOut=2026-12-20&adults=2&childrenAges=&infants=0&city=Uzungol, Turkey&label=أوزنجول&acid=98765&budget=0&currency=SAR",
  );
});

test("flight checks: empty, unknown, same place, budget for suggestions, leg order", () => {
  assert.deepEqual(validateFlightSearch(flight({ origin: "" }), iata), { origin: "required" });
  assert.deepEqual(validateFlightSearch(flight({ origin: "Xyz" }), iata), { origin: "unknownPlace" });
  assert.deepEqual(validateFlightSearch(flight({ destination: "الرياض" }), iata), { destination: "samePlace" });
  assert.deepEqual(validateFlightSearch(flight({ returnDate: "" }), iata), { returnDate: "required" });
  assert.deepEqual(validateFlightSearch(flight({ tripRoute: "oneway", returnDate: "" }), iata), {});
  assert.deepEqual(validateFlightSearch(flight({ mode: "discover", destination: "" }), iata), { budget: "required" });
  assert.deepEqual(validateFlightSearch(flight({ mode: "discover", destination: "", budget: "0" }), iata), { budget: "positive" });
  const legs = [
    { origin: "", destination: "IST", date: "" },
    { origin: "IST", destination: "CDG", date: "2026-12-10" },
  ];
  assert.deepEqual(validateFlightSearch(flight({ tripRoute: "multicity", returnDate: "", legs }), iata), { legs: "legOrder" });
  assert.deepEqual(
    validateFlightSearch(flight({ tripRoute: "multicity", returnDate: "", legs: [legs[0], { origin: "IST", destination: "", date: "2026-12-20" }] }), iata),
    { legs: "legIncomplete" },
  );
});

test("flight + hotel checks: a typed hotel name, a one-way check-out before departure", () => {
  assert.deepEqual(validateFlightSearch(flight({ combo: { ...EMPTY_COMBO, name: "Hilton" } }), iata), { hotel: "pickHotel" });
  assert.deepEqual(
    validateFlightSearch(flight({ tripRoute: "oneway", returnDate: "", combo: EMPTY_COMBO, hotelOut: "2026-12-17" }), iata),
    { hotelOut: "hotelOutBeforeDepart" },
  );
  assert.deepEqual(validateFlightSearch(flight({ mode: "discover", destination: "", budget: "5000", combo: EMPTY_COMBO }), iata), {
    hotelBudget: "required",
  });
});

test("hotel checks: name picked, city picked, dates, budget only for «اقترح لي فندق»", () => {
  assert.deepEqual(validateHotelSearch(hotel({ mode: "known", cityEntry: null })), { hotel: "required" });
  assert.deepEqual(validateHotelSearch(hotel({ mode: "known", hotel: "Hilton", cityEntry: null })), { hotel: "pickHotel" });
  assert.deepEqual(validateHotelSearch(hotel({ cityText: "" , cityEntry: null })), { city: "required" });
  assert.deepEqual(validateHotelSearch(hotel({ cityText: "Medinaa", cityEntry: null })), { city: "pickCity" });
  assert.deepEqual(validateHotelSearch(hotel({ checkIn: "", checkOut: "" })), { departDate: "required", returnDate: "required" });
  assert.deepEqual(validateHotelSearch(hotel()), {});
  assert.deepEqual(validateHotelSearch(hotel({ suggest: true })), { budget: "required" });
  assert.deepEqual(validateHotelSearch(hotel({ suggest: true, budget: "0" })), { budget: "positive" });
  assert.deepEqual(validateHotelSearch(hotel({ suggest: true, v2: false })), {});
});
