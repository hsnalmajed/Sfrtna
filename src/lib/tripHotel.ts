/**
 * Trip.com's own page for a hotel (owner 18 Dec 2026). The price list gives
 * Trip.com's offers with someone else's affiliate number in the address, or
 * as an ad link; our button opens the same hotel on trip.com through
 * /api/go/trip, which adds ours. Checked 18 Dec: the page opens on the hotel,
 * the dates, the rooms and the children's ages, at the listed price. A search
 * by hotel or city NAME there finds 0 properties: never link to one.
 */

/** The hotel's Trip.com id, read from a trip.com address only. */
export function tripHotelId(link: string | null | undefined): number | null {
  if (!link) return null;
  try {
    const u = new URL(link);
    if (!/(^|\.)trip\.com$/i.test(u.hostname) || !/\/hotels\//i.test(u.pathname)) return null;
    for (const [k, v] of u.searchParams) {
      if (k.toLowerCase() === "hotelid" && /^[1-9]\d{0,11}$/.test(v)) return Number(v);
    }
  } catch {
    // Not an address.
  }
  return null;
}

/** The first Trip.com id any of a hotel's offers or rooms carries. */
export function tripHotelIdOf(h: { offers?: { link?: string | null }[]; rooms?: { link?: string | null }[] }): number | null {
  for (const o of [...(h.offers ?? []), ...(h.rooms ?? [])]) {
    const id = tripHotelId(o.link);
    if (id) return id;
  }
  return null;
}

/** That hotel's page for this stay and party (the whole party, all rooms). */
export function tripHotelLanding(
  id: number,
  q: { checkIn: string; checkOut: string; adults: number; childrenAges: number[]; rooms?: number; currency?: string }
): string {
  const u = new URL("https://www.trip.com/hotels/detail/");
  u.searchParams.set("hotelId", String(id));
  u.searchParams.set("checkIn", q.checkIn);
  u.searchParams.set("checkOut", q.checkOut);
  u.searchParams.set("adult", String(Math.max(1, q.adults)));
  u.searchParams.set("children", String(q.childrenAges.length));
  if (q.childrenAges.length) u.searchParams.set("ages", q.childrenAges.join(","));
  u.searchParams.set("crn", String(Math.max(1, q.rooms ?? 1)));
  u.searchParams.set("curr", q.currency ?? "SAR");
  return u.toString();
}
