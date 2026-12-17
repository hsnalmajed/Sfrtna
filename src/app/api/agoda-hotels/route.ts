import { NextRequest, NextResponse } from "next/server";
import { parseChildrenAges } from "@/lib/searchParamsUtil";
import { normalizeSearch } from "@/lib/search";
import { CITY_COORDS } from "@/data/cityCoords";
import { agodaRows, recordSupply } from "@/lib/supply";
import {
  agodaArea,
  agodaCity,
  agodaCityList,
  agodaConfigured,
  agodaHotelRates,
  agodaIdsOfOurCity,
  agodaPhoto,
} from "@/lib/providers/agoda";
import { agodaGoUrl, agodaHotelLanding } from "@/lib/affiliateLinks";

export const dynamic = "force-dynamic";

/**
 * Agoda's hotels of an area, a page at a time, each with Agoda's live rate
 * for these dates (Agoda Partners, direct):
 *
 *   /api/agoda-hotels?city=<our slug> | cid=<Agoda city id>
 *     &checkIn=…&checkOut=…&adults=2[&childrenAges=7][&rooms=1]
 *     [&radius=10|25|50|100]   everything within that many km of the centre
 *                              (countryside, resorts) instead of the city
 *     [&page=0][&q=<name, Arabic or English>][&minStars=4]
 *     [&sort=popular|rating|stars|near]
 *
 * Data: every Agoda hotel in the world (agoda-world.yml: g/ tiles, c/ cities);
 * until that ships, our cities' lists (agoda-data.yml: city/<slug>.json).
 * Rates are asked live for the page shown (30 hotels, one Agoda call), per
 * night BEFORE taxes and fees — what agoda.com itself shows — and labelled so.
 */
const PAGE = 30;
const RADII = [10, 25, 50, 100];

type Row = {
  id: number;
  name: string;
  nameAr: string;
  stars: number;
  rating: number;
  reviews: number;
  lat: number;
  lng: number;
  photo: string;
  type: string;
  km: number | null;
  shard: number;
};

/** Good AND well known first: rating × log(reviews), so 4.9 with 2,500 reviews is not on top. */
const score = (r: Row) => (r.reviews > 0 ? (r.rating || 6) * Math.log10(r.reviews + 1) : 0);

const GENERIC = new Set(["فندق", "hotel", "هوتيل", "the"].map((w) => normalizeSearch(w)));

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = sp.get("city") || "";
  const cid = Math.floor(Number(sp.get("cid")) || 0);
  const checkIn = sp.get("checkIn") || "";
  const checkOut = sp.get("checkOut") || "";
  const adults = Math.min(9, Math.max(1, Number(sp.get("adults")) || 2));
  const childrenAges = parseChildrenAges(sp.get("childrenAges")).slice(0, 6);
  const rooms = Math.min(8, Math.max(1, Number(sp.get("rooms")) || 1));
  const page = Math.min(2000, Math.max(0, Math.floor(Number(sp.get("page")) || 0)));
  const minStars = Math.min(5, Math.max(0, Number(sp.get("minStars")) || 0));
  const radius = RADII.includes(Number(sp.get("radius"))) ? Number(sp.get("radius")) : 0;
  const sort = sp.get("sort") || "popular";
  const q = normalizeSearch((sp.get("q") || "").slice(0, 80));
  const today = new Date().toISOString().slice(0, 10);
  const yearOut = new Date(Date.now() + 330 * 86_400_000).toISOString().slice(0, 10);
  const okDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d <= yearOut;
  const nights = (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000;
  const okArea = (slug && /^[a-z0-9-]{2,60}$/.test(slug)) || (!slug && cid > 0);
  if (!okArea || !okDate(checkIn) || !okDate(checkOut) || !(nights >= 1 && nights <= 30)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  // The area: its centre, Agoda's city ids, the tiles to read.
  let rows: Row[] | null = null;
  let world = false;
  const ours = slug ? CITY_COORDS[slug] : undefined;
  const ids = slug ? await agodaIdsOfOurCity(slug) : [cid];
  if (ids) {
    const recs = (await Promise.all(ids.slice(0, 6).map((id) => agodaCity(id)))).filter((r) => r !== null);
    const center = ours ? { lat: ours.lat, lng: ours.lon } : recs[0] ? { lat: recs[0][4], lng: recs[0][5] } : null;
    if (center) {
      const area = await agodaArea({ center, cityIds: ids, tiles: recs.flatMap((r) => r[7]), radius, ourCity: Boolean(ours) });
      if (area) {
        world = true;
        rows = area.map((r) => ({
          id: r[0], name: r[1], nameAr: r[2], stars: r[3], rating: r[4], reviews: r[5], lat: r[6], lng: r[7],
          photo: r[8], type: r[9], km: r.km ?? null, shard: -1,
        }));
      }
    }
  }
  // Before the world data ships: our cities' own lists.
  if (!rows && slug && !radius) {
    const list = await agodaCityList(slug);
    if (list) {
      rows = list.map((r) => ({
        id: r[0], name: r[1], nameAr: r[2], stars: r[3], rating: r[4], reviews: r[5], lat: r[6], lng: r[7],
        photo: r[8], type: r[9], km: null, shard: r[10],
      }));
    }
  }
  if (!rows) return NextResponse.json({ result: null }, { headers: { "Cache-Control": "no-store" } });

  const total = rows.length;
  if (minStars) rows = rows.filter((r) => r.stars >= minStars);
  if (q) {
    // «فندق» / «hotel» say nothing about which hotel and are missing from
    // many names («فندق X» typed, Agoda has «X»): not required.
    const all = q.split(" ").filter(Boolean);
    const named = all.filter((w) => !GENERIC.has(w));
    const words = named.length ? named : all;
    rows = rows.filter((r) => {
      const hay = `${normalizeSearch(r.name)} ${normalizeSearch(r.nameAr)}`;
      return words.every((w) => hay.includes(w));
    });
  }
  if (sort === "rating") rows.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
  else if (sort === "stars") rows.sort((a, b) => b.stars - a.stars || score(b) - score(a));
  else if (sort === "near") rows.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  else rows.sort((a, b) => score(b) - score(a));

  // Every hotel of the area at once, without rates (owner 3 Dec «everything,
  // priced, no page limit»): the page asks /api/agoda-rates for all of them
  // and sorts by price. Rows: [id, name, nameAr, stars, rating/10, reviews,
  // lat, lng, photo path, type, km|null].
  if (sp.get("all") === "1") {
    return NextResponse.json(
      {
        result: {
          total,
          matching: rows.length,
          world,
          radius,
          photoBase: agodaPhoto("x", "400x300").replace(/x\?s=.*$/, ""),
          rows: rows.map((r) => [r.id, r.name, r.nameAr, r.stars, r.rating, r.reviews, r.lat, r.lng, r.photo, r.type, radius > 0 ? r.km : null]),
          landing: agodaHotelLanding(0, { checkIn, checkOut, adults: adults * rooms, childrenAges, rooms }),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
  const rates =
    agodaConfigured() && slice.length
      ? await agodaHotelRates(slice.map((r) => r.id), { checkIn, checkOut, adults, childrenAges })
      : null;
  const byId = new Map((rates ?? []).map((r) => [r.hotelId, r]));
  const hotels = slice.map((r) => {
    const rate = byId.get(r.id);
    const landing = agodaHotelLanding(r.id, { checkIn, checkOut, adults: adults * rooms, childrenAges, rooms });
    return {
      id: r.id,
      name: r.name,
      nameAr: r.nameAr || null,
      stars: r.stars || null,
      rating: r.rating || null,
      reviews: r.reviews || 0,
      lat: r.lat,
      lng: r.lng,
      // Distance only when the traveller asked «within N km»: an Agoda city's own
      // centre is the middle of its hotels, which can be far from the real one.
      km: radius > 0 ? r.km : null,
      photo: agodaPhoto(r.photo, "400x300"),
      type: r.type,
      shard: r.shard,
      // Per night before taxes and fees, as agoda.com shows it; null = no room
      // for these dates at Agoda (the hotel still opens there).
      perNight: rate ? Math.round(rate.dailyRate * 100) / 100 : null,
      crossedOut: rate?.crossedOutRate && rate.crossedOutRate > rate.dailyRate ? rate.crossedOutRate : null,
      breakfast: rate?.includeBreakfast ?? false,
      room: rate?.roomtypeName || null,
      url: agodaGoUrl(landing),
    };
  });
  // Control centre: the hotels Agoda priced for this visitor (src/lib/supply.ts).
  recordSupply(req, agodaRows(hotels.filter((h) => h.perNight).map((h) => h.id), slug || (cid ? `cid:${cid}` : "")));
  return NextResponse.json(
    {
      result: { total, matching: rows.length, page, pageSize: PAGE, ratesOk: rates !== null, currency: "SAR", world, radius, hotels },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
