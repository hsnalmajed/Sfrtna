import assert from "node:assert/strict";
import { test } from "node:test";
import { tripHotelId, tripHotelIdOf, tripHotelLanding } from "./tripHotel.ts";

const REDIRECT = "https://sa.trip.com/hotels/redirect?hotelid=4978346&city=220&adult=2&Allianceid=15214&Sid=1349490";
const AD = "https://google.com.sa/aclk?sa=l&ai=abc&hotelid=99";

test("the hotel's id comes from trip.com addresses only", () => {
  assert.equal(tripHotelId(REDIRECT), 4978346);
  assert.equal(tripHotelId("https://www.trip.com/hotels/detail/?hotelId=12"), 12);
  assert.equal(tripHotelId(AD), null);
  assert.equal(tripHotelId("https://clicktrip.com/hotels/details/x?hotelid=5"), null);
  assert.equal(tripHotelId("https://trip.com.evil.io/hotels/redirect?hotelid=5"), null);
  assert.equal(tripHotelId("https://www.trip.com/hotels/list?keyword=Istanbul"), null);
  assert.equal(tripHotelId(null), null);
});

test("an ad link in the offers is passed over for a room's own address", () => {
  assert.equal(tripHotelIdOf({ offers: [{ link: AD }, { link: null }], rooms: [{ link: REDIRECT }] }), 4978346);
  assert.equal(tripHotelIdOf({ offers: [{ link: AD }] }), null);
});

test("the page keeps the stay, rooms and children's ages, and nobody else's tag", () => {
  const u = new URL(tripHotelLanding(4978346, { checkIn: "2027-01-12", checkOut: "2027-01-15", adults: 3, childrenAges: [7, 4], rooms: 2 }));
  assert.equal(u.hostname, "www.trip.com");
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    hotelId: "4978346", checkIn: "2027-01-12", checkOut: "2027-01-15", adult: "3", children: "2", ages: "7,4", crn: "2", curr: "SAR",
  });
});
