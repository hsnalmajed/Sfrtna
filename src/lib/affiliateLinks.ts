import { goParam } from "@/lib/goLanding";
import { tripHotelLanding } from "@/lib/tripHotel";
import { zenhotelsCityUrl } from "./zenhotels";

/**
 * Where a traveller actually goes to pay.
 *
 * Sfrtna never takes a booking or a payment — it compares, and then hands
 * over. That handover is the entire business model, and for a while it did
 * not exist: the button said "view details & book", the details page had no
 * booking control on it, and this module sat in the tree with nothing
 * importing it. A metasearch site with no way out to a partner is a
 * catalogue.
 *
 * Two rules the links below follow:
 *
 *  - **Only real, public URL shapes.** Booking.com's `searchresults.html`
 *    and Expedia's `Hotel-Search` are documented, stable entry points. Nothing here invents a deep link to a
 *    specific offer, because we cannot know the partner still has it — the
 *    link opens *their* search for the same trip, and the UI says so.
 *  - **The partner sets the price.** Every caller of this module has to
 *    print that alongside the button. Our number came from a different
 *    source and may be minutes or days old.
 *
 * The partner ids are public tags that travel in the query string of a URL
 * the visitor's own browser opens — they are not secrets. Only partners that
 * pay us are linked (10 Oct 2026: Almosafer, Skyscanner, airline sites and
 * Hotellook removed — no account with them, or closed).
 */

/**
 * Expedia Group affiliate (Travel Creator Program, paid through Partnerize).
 * `camref` is our account's public tracking tag and `creativeref` the link
 * type the Link builder issued with it — both ride in the visible URL, so
 * they are not secrets. Expedia's own wrapper takes any expedia.com page as
 * `landingPage`, which lets every search on the site build its own link.
 */
const EXPEDIA_CAMREF = "1011l6tt7K";
const EXPEDIA_CREATIVEREF = "1100l68075";

export function expediaAffiliateUrl(landingPage: string): string {
  const u = new URL("https://expedia.com/affiliate");
  u.searchParams.set("siteid", "1");
  u.searchParams.set("landingPage", landingPage);
  u.searchParams.set("camref", EXPEDIA_CAMREF);
  u.searchParams.set("creativeref", EXPEDIA_CREATIVEREF);
  return u.toString();
}

/**
 * Trip.com's own affiliate programme (approved 27 Nov 2026): any trip.com
 * page becomes a paid link by adding our Alliance ID and site ID — the
 * format its link tool issued. Both ride in the visible URL, so they are not
 * secrets. `trip_sub1` names the button that sent the visitor (flights,
 * hotels), so the platform's reports show which one books.
 */
const TRIP_ALLIANCE_ID = "11517619";
const TRIP_SID = "337178549";
const TRIP_SUB3 = "D21620272";

export function tripComAffiliateUrl(landingPage: string, sub = ""): string {
  const u = new URL(landingPage);
  u.searchParams.set("Allianceid", TRIP_ALLIANCE_ID);
  u.searchParams.set("SID", TRIP_SID);
  u.searchParams.set("trip_sub1", sub.replace(/[^a-z0-9_-]/gi, "").slice(0, 40));
  u.searchParams.set("trip_sub3", TRIP_SUB3);
  return u.toString();
}

/** A trip.com page through our redirect, which adds the tag (see /api/go/trip). */
export function tripComGoUrl(landingPage: string, sub: string): string {
  // Address base64-encoded: LinkSwap rewrites any link that shows a partner's address.
  return `/api/go/trip?s=${encodeURIComponent(sub)}&l=${goParam(landingPage)}`;
}

/**
 * Agoda's own affiliate programme (Agoda Partners, site «Approval Site»):
 * `cid` on any agoda.com page credits the booking to us. Public in the URL,
 * not a secret (the API key is, and lives in Runtime secrets).
 */
const AGODA_CID = "1976542";

export function agodaAffiliateUrl(landingPage: string): string {
  const u = new URL(landingPage);
  u.searchParams.set("cid", AGODA_CID);
  return u.toString();
}

/**
 * Our way out to an Agoda page. The Agoda address rides base64-encoded (`l=`),
 * never readable: Stay22's LinkSwap, loaded on our pages, rewrote any link
 * whose address showed «www.agoda.com» — even inside our /api/go/agoda?landing=
 * — into its own (another cid, Agoda's city list): the booking paid Stay22,
 * and the traveller had to find the hotel again (3 Dec).
 */
export function agodaGoUrl(landing: string): string {
  return `/api/go/agoda?l=${goParam(landing)}`;
}

/**
 * Agoda's page for one hotel (its Agoda id) and these dates; our cid is
 * added by /api/go/agoda. Lands on the hotel itself, no search in between.
 */
export function agodaHotelLanding(
  hotelId: number,
  q: { checkIn: string; checkOut: string; adults: number; childrenAges: number[]; rooms?: number }
): string {
  const u = new URL("https://www.agoda.com/partners/partnersearch.aspx");
  u.searchParams.set("hid", String(hotelId));
  u.searchParams.set("checkin", q.checkIn);
  u.searchParams.set("checkout", q.checkOut);
  u.searchParams.set("NumberofAdults", String(Math.max(1, q.adults)));
  u.searchParams.set("NumberofChildren", String(q.childrenAges.length));
  if (q.childrenAges.length) u.searchParams.set("childages", q.childrenAges.join(","));
  u.searchParams.set("Rooms", String(Math.max(1, q.rooms ?? 1)));
  u.searchParams.set("currency", "SAR");
  return u.toString();
}

export interface BookingHandoff {
  /** The partner's own name, shown to the traveller before they leave. */
  partner: string;
  url: string;
}

/**
 * One named hotel at a booking site, through Stay22's Allez links.
 *
 * A plain search link by the hotel's name is no good here: Stay22's
 * LinkSwap rewrites it into a search around the hotel's address, so Booking
 * opened 665 hotels near it (reported 6 Oct 2026), and Expedia's own name
 * filter found no match for "Swissôtel". Allez, given the name and the
 * map position, resolves the hotel itself (checked the same day): Booking
 * opens its search on that hotel (dest_type=hotel, listed first), Agoda
 * and Expedia open with it selected. It pays through our Stay22 account.
 */
export type AllezProvider = "booking" | "expedia" | "agoda" | "hotelscom";
const STAY22_AID = "sfrtna";

export function hotelAllezUrl(
  provider: AllezProvider,
  h: {
    /** The hotel's name; left out for a whole-city search (address only). */
    name?: string;
    /** A partner search URL to carry with its filters (Allez `link`). */
    link?: string;
    campaign?: string;
    /** Where it is, as text — used when the coordinates are not known. */
    area?: string;
    lat?: number | null;
    lng?: number | null;
    checkIn: string;
    checkOut: string;
    adults: number;
    childrenAges: number[];
    rooms?: number;
    locale?: "ar" | "en";
  }
): string {
  const u = new URL(`https://www.stay22.com/allez/${provider}`);
  const p = u.searchParams;
  p.set("aid", STAY22_AID);
  if (h.name) p.set("hotelname", h.name);
  if (h.link) p.set("link", h.link);
  if (typeof h.lat === "number" && typeof h.lng === "number") {
    p.set("lat", h.lat.toFixed(5));
    p.set("lng", h.lng.toFixed(5));
  }
  if (h.area) p.set("address", h.area);
  p.set("checkin", h.checkIn);
  p.set("checkout", h.checkOut);
  p.set("adults", String(Math.max(1, h.adults)));
  if (h.rooms && h.rooms > 1) p.set("rooms", String(h.rooms));
  if (h.childrenAges.length) {
    p.set("children", String(h.childrenAges.length));
    p.set("childrenAges", h.childrenAges.map((a) => Math.min(17, Math.max(0, Math.round(a)))).join(","));
  }
  p.set("currency", "SAR");
  p.set("lang", h.locale ?? "ar");
  p.set("campaign", h.campaign ?? "hotel_page");
  return u.toString();
}

export interface HotelSearchQuery {
  /** A hotel's name, or a city — Booking's free-text search takes either. */
  query: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  minStars?: number;
  breakfast?: boolean;
  stay?: "room" | "apartment";
  /** True when `query` names one hotel rather than a city. */
  isHotel?: boolean;
  /** For a named hotel: where it is, so partner links land on it. For a
   *  city search: "City, Country" in English (Allez wants both). */
  area?: string;
  lat?: number | null;
  lng?: number | null;
  /** The traveller's language, for partners whose page can follow it. */
  locale?: "ar" | "en";
  /** Rooms booked (1 when not said); adults and children are the whole party. */
  rooms?: number;
  /** A named hotel's Agoda id (our index of Agoda's hotel file), when matched. */
  agodaId?: number | null;
  /** A named hotel on Trip.com: opens its own page there. */
  tripId?: number | null;
}

/** The party spread over the rooms, the first rooms taking the extra: [adults per room], [room of each child]. */
function perRoom(adults: number, childrenAges: number[], rooms: number) {
  const r = Math.max(1, Math.min(rooms, adults));
  const a = Array.from({ length: r }, (_, i) => Math.floor(adults / r) + (i < adults % r ? 1 : 0));
  const kids = childrenAges.map((age, i) => ({ room: (i % r) + 1, age }));
  return { r, a, kids };
}

/**
 * The hotel planner's own search, carried to partners.
 *
 * The hotel page (/hotel-results) has no prices of its own: Hotellook, the
 * source it was meant to have, closed in October 2025, and nothing replaces
 * it yet. So its whole job is the handover, and the handover should carry
 * everything the traveller told us — not just the city and the dates.
 *
 * Booking.com's search takes the stars, breakfast and stay type as filters
 * in `nflt` (class, mealplan=1, ht_id 204 hotels / 201 apartments), and the
 * children with their ages. The budget is not sent: Booking reads a price
 * filter as a nightly band in its own currency list, and a wrong band would
 * silently hide hotels the traveller can afford.
 */
export function hotelPartnerLinks(q: HotelSearchQuery): BookingHandoff[] {
  const rooms = perRoom(Math.max(1, q.adults), q.childrenAges, q.rooms ?? 1);
  const booking = new URL("https://www.booking.com/searchresults.html");
  booking.searchParams.set("ss", q.query);
  booking.searchParams.set("checkin", q.checkIn);
  booking.searchParams.set("checkout", q.checkOut);
  booking.searchParams.set("group_adults", String(Math.max(1, q.adults)));
  booking.searchParams.set("no_rooms", String(rooms.r));
  booking.searchParams.set("group_children", String(q.childrenAges.length));
  for (const age of q.childrenAges) booking.searchParams.append("age", String(age));

  const filters: string[] = [];
  if (q.minStars && q.minStars > 0) {
    for (let s = q.minStars; s <= 5; s++) filters.push(`class=${s}`);
  }
  if (q.breakfast) filters.push("mealplan=1");
  if (q.stay === "room") filters.push("ht_id=204");
  if (q.stay === "apartment") filters.push("ht_id=201");
  if (filters.length) booking.searchParams.set("nflt", filters.join(";"));

  // Expedia's hotel search: rooms=1 and children as "1_<age>" per child,
  // the shape its own search form writes.
  const expedia = new URL("https://www.expedia.com/Hotel-Search");
  expedia.searchParams.set("destination", q.query);
  expedia.searchParams.set("startDate", q.checkIn);
  expedia.searchParams.set("endDate", q.checkOut);
  // Several rooms: adults per room, comma-separated; a child's prefix is its room.
  expedia.searchParams.set("adults", rooms.a.join(","));
  expedia.searchParams.set("rooms", String(rooms.r));
  // A hotel's name alone lands on its city's full list; the name filter
  // narrows that list to the hotel itself (checked on expedia.com).
  if (q.isHotel) expedia.searchParams.set("hotelName", q.query);
  if (q.childrenAges.length) {
    expedia.searchParams.set("children", rooms.kids.map((k) => `${k.room}_${k.age}`).join(","));
  }

  // ZenHotels (RateHawk) only links cities it has a confirmed page for; a
  // hotel's name alone cannot be turned into its URL.
  const zen = q.isHotel
    ? null
    : zenhotelsCityUrl({
        city: q.query,
        checkIn: q.checkIn,
        checkOut: q.checkOut,
        adults: q.adults,
        childrenAges: q.childrenAges,
        locale: q.locale ?? "ar",
      });

  // Agoda (cid) and Trip.com (Allianceid): our own affiliate links, through
  // /api/go/agoda and /api/go/trip (below).
  const agoda = new URL("https://www.agoda.com/search");
  agoda.searchParams.set("textToSearch", q.query);
  agoda.searchParams.set("checkIn", q.checkIn);
  agoda.searchParams.set("checkOut", q.checkOut);
  agoda.searchParams.set("rooms", String(rooms.r));
  agoda.searchParams.set("adults", String(Math.max(1, q.adults)));
  if (q.childrenAges.length) {
    agoda.searchParams.set("children", String(q.childrenAges.length));
    agoda.searchParams.set("childAges", q.childrenAges.join(","));
  }
  const trip = new URL("https://www.trip.com/hotels/list");
  trip.searchParams.set("keyword", q.query);
  trip.searchParams.set("checkin", q.checkIn);
  trip.searchParams.set("checkout", q.checkOut);
  trip.searchParams.set("adult", String(Math.max(1, q.adults)));
  if (rooms.r > 1) trip.searchParams.set("room", String(rooms.r));
  if (q.childrenAges.length) {
    trip.searchParams.set("children", String(q.childrenAges.length));
    trip.searchParams.set("ages", q.childrenAges.join(","));
  }

  // A named hotel: every site through Allez, which lands on the hotel
  // itself (see hotelAllezUrl). Trip.com has no Allez link: its own page for
  // the hotel, when its id is known (a search by name there finds nothing).
  if (q.isHotel) {
    const h = {
      name: q.query,
      area: q.area,
      lat: q.lat,
      lng: q.lng,
      checkIn: q.checkIn,
      checkOut: q.checkOut,
      adults: q.adults,
      childrenAges: q.childrenAges,
      rooms: rooms.r,
      locale: q.locale,
    };
    return [
      { partner: "Booking.com", url: hotelAllezUrl("booking", h) },
      { partner: "Expedia", url: hotelAllezUrl("expedia", h) },
      // Agoda direct when we know the hotel's Agoda id: its own page + our cid.
      {
        partner: "Agoda",
        url: q.agodaId
          ? agodaGoUrl(agodaHotelLanding(q.agodaId, { ...q, rooms: rooms.r }))
          : hotelAllezUrl("agoda", h),
      },
      { partner: "Hotels.com", url: hotelAllezUrl("hotelscom", h) },
      ...(q.tripId ? [{ partner: "Trip.com", url: tripComGoUrl(tripHotelLanding(q.tripId, { ...q, rooms: rooms.r }), "hotel") }] : []),
    ];
  }

  // A city search: Booking and Hotels.com through Allez too, so the tag is
  // set on our server and does not depend on LinkSwap loading in the browser
  // (a click before it loads, or an ad blocker, left the link untagged).
  // Allez needs a place: the city and country in English (`area`), or the
  // typed text. Booking's filters (stars, breakfast, stay type) ride along as
  // the original search in Allez's `link`. Expedia, Agoda and Trip.com go
  // through our own redirects (/api/go/expedia, /api/go/agoda, /api/go/trip),
  // which LinkSwap leaves alone.
  const city = {
    area: q.area || q.query,
    checkIn: q.checkIn,
    checkOut: q.checkOut,
    adults: q.adults,
    childrenAges: q.childrenAges,
    rooms: rooms.r,
    locale: q.locale,
    campaign: "hotel_city",
  };
  const bookingUrl = hotelAllezUrl("booking", { ...city, link: filters.length ? booking.toString() : undefined });
  const hotelsComUrl = hotelAllezUrl("hotelscom", city);

  return [
    { partner: "Booking.com", url: bookingUrl },
    // Through our own redirect, which adds the affiliate tag: a direct
    // Expedia link would be rewritten by Stay22 (see /api/go/expedia).
    { partner: "Expedia", url: `/api/go/expedia?l=${goParam(expedia.toString())}` },
    // Our own Agoda link (cid), through our redirect so LinkSwap leaves it.
    { partner: "Agoda", url: agodaGoUrl(agoda.toString()) },
    { partner: "Hotels.com", url: hotelsComUrl },
    { partner: "Trip.com", url: tripComGoUrl(trip.toString(), "hotels") },
    ...(zen ? [{ partner: "ZenHotels", url: zen }] : []),
  ];
}

/**
 * Klook's own affiliate programme (affiliate.klook.com, accepted 30 Nov 2026,
 * 5% flat — more than its Travelpayouts offer, so direct wins). `aid` on any
 * www.klook.com page credits the booking to us (not s.klook.com). Public in
 * the URL, not a secret. Tracking and ad-click tags are dropped so the
 * booking is credited to our aid alone.
 */
export const KLOOK_AID = "145685";

export function klookAffiliateUrl(landingPage: string): string {
  const u = new URL(landingPage);
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|gclid$|fbclid$|msclkid$|aid$|aff_)/i.test(k)) u.searchParams.delete(k);
  }
  u.searchParams.set("aid", KLOOK_AID);
  return u.toString();
}
