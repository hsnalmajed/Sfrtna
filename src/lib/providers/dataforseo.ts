import { kmApart, sameHotel } from "@/lib/sameHotel";
import { headers } from "next/headers";
import { cachedJson } from "@/lib/edgeCache";
import { CITY_COORDS } from "@/data/cityCoords";
import { tripCityFrom } from "@/lib/tripCity";
import type { HotelOffer, HotelResult, HotelRoom, HotelSearch } from "@/lib/providers/serpapi";

/**
 * Hotel prices from Google Hotels through DataForSEO (owner, 24 Nov 2026:
 * "show every hotel, commission or not, but never without its price").
 *
 * Same data as our SerpApi source, paid per request instead of a 250-a-month
 * free plan: a city list is one "Hotel Searches" request (billed per block
 * of 18 hotels), one hotel's prices at every site is one "Hotel Info"
 * request. Read from DataForSEO's own docs on 24 Nov 2026:
 *  - auth: HTTP Basic, login + password (Cloudflare secrets
 *    DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD, never in code);
 *  - hotel_searches/live: location_coordinate "lat,lng" or location_code,
 *    keyword, check_in/check_out, adults, children [ages], currency, depth
 *    (≤140), stars, min_rating, max_price, free_cancellation,
 *    is_vacation_rentals; item price = per night;
 *  - hotel_info/live/advanced: hotel_identifier → prices.items[] (title,
 *    domain, price, url, official_site, free_cancellation_until, offers[]
 *    with room title, price, max_visitors, offer_images), reviews (value,
 *    votes_count, mentions, rating_distribution), overview_images,
 *    amenities, address, check-in/out times, location.
 *
 * The account is prepaid, so spending can never pass what was deposited;
 * every answer is cached six hours, and our own checks never spend.
 * A hotel with no price is dropped: nothing is shown without its price.
 */

const BASE = "https://api.dataforseo.com/v3/business_data/google";
/** Saudi Arabia in Google's location list: our travellers' market. */
const MARKET = 2682;
/** First list: three billing blocks of 18 hotels. "More" doubles it. */
const FIRST_DEPTH = 54;
const MAX_DEPTH = 140;

function auth(): string {
  const login = process.env.DATAFORSEO_LOGIN || "";
  const pass = process.env.DATAFORSEO_PASSWORD || "";
  return login && pass ? `Basic ${btoa(`${login}:${pass}`)}` : "";
}

export function dfsConfigured(): boolean {
  return Boolean(auth());
}

/** Our own site checks read the cache only (same rule as serpapi.ts). */
async function isOwnCheck(): Promise<boolean> {
  const token = process.env.SMOKE_TOKEN;
  if (!token) return false;
  try {
    const h = await headers();
    return h.get("x-sfrtna-smoke") === token && h.get("x-sfrtna-spend") !== "1";
  } catch {
    return false;
  }
}

/** The last refusal from DataForSEO, for the site check only (never shown to visitors). */
let lastError = "";
export function dfsLastError(): string {
  return lastError;
}

async function post(path: string, task: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const a = auth();
  if (!a || (await isOwnCheck())) return null;
  try {
    const res = await fetch(`${BASE}/${path}`, {
      method: "POST",
      headers: { Authorization: a, "Content-Type": "application/json" },
      body: JSON.stringify([task]),
    });
    if (!res.ok) {
      lastError = `http ${res.status}`;
      return null;
    }
    const body = (await res.json()) as { status_code?: number; status_message?: string; tasks?: { status_code?: number; status_message?: string; result?: Record<string, unknown>[] }[] };
    const t = body.tasks?.[0];
    if (!t || t.status_code !== 20000) {
      lastError = `${t?.status_code ?? body.status_code ?? "?"} ${t?.status_message ?? body.status_message ?? ""}`.slice(0, 200);
      return null;
    }
    lastError = "";
    return t.result?.[0] ?? null;
  } catch (e) {
    lastError = `fetch ${String(e).slice(0, 120)}`;
    return null;
  }
}

const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null);
const str = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const https = (u: unknown) => (typeof u === "string" && /^https:\/\//.test(u) ? u : "");

interface DfsOffer {
  title?: string;
  price?: number;
  url?: string;
  max_visitors?: number;
  offer_images?: string[];
  free_cancellation_until?: string | null;
}
interface DfsPriceItem {
  title?: string;
  domain?: string;
  price?: number;
  url?: string;
  official_site?: boolean;
  free_cancellation_until?: string | null;
  offers?: DfsOffer[] | null;
}
interface DfsHotel {
  hotel_identifier?: string;
  title?: string;
  stars?: number;
  address?: string;
  full_address?: string;
  about?: { description?: string };
  check_in_time?: { hour?: number; minute?: number };
  check_out_time?: { hour?: number; minute?: number };
  amenities?: { amenity_label?: string; is_available?: boolean }[];
  popular_amenities?: { amenity_label?: string; is_available?: boolean }[];
  location?: { latitude?: number; longitude?: number; overall_score?: number };
  reviews?: {
    value?: number;
    votes_count?: number;
    mentions?: { title?: string; positive_count?: number; negative_count?: number; total_count?: number }[] | null;
    rating_distribution?: Record<string, number> | null;
  };
  overview_images?: string[];
  prices?: { price?: number; items?: DfsPriceItem[] | null };
}

const clock = (t?: { hour?: number; minute?: number }) =>
  typeof t?.hour === "number" ? `${String(t.hour).padStart(2, "0")}:${String(t.minute ?? 0).padStart(2, "0")}` : "";

/** "2026-12-08 00:00:00 +00:00" → { date: "2026-12-08" } (the page words it). */
const cancelDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/** Sites our own programme links open (HotelPrices PARTNERS), with or without a link in the answer. */
const OWN_LINK = /^(booking\.com|expedia.*|agoda|hotels\.com|trip\.com)$/i;

/** The site's page for the hotel, or its first room's when only rooms carry a link. */
const siteLink = (p: DfsPriceItem) => https(p.url) || (p.offers ?? []).map((o) => https(o.url)).find(Boolean) || "";

function hotelOf(h: DfsHotel): HotelResult {
  // A price nobody can press is no offer (owner 19 Dec: every site, each with its price and «احجز»).
  const items = (h.prices?.items ?? []).filter((p) => num(p.price) && (siteLink(p) || OWN_LINK.test(str(p.title, 60) || str(p.domain, 60))));
  const offers: HotelOffer[] = items
    .map((p) => {
      const perNight = num(p.price);
      return {
        source: str(p.title, 60) || str(p.domain, 60),
        perNight,
        // Google gives a price a night only; no total is worked out here.
        total: null,
        perNightBeforeTax: null,
        official: p.official_site === true,
        link: siteLink(p) || null,
        freeCancel: Boolean(cancelDate(p.free_cancellation_until)),
      };
    })
    .filter((o) => o.source && o.perNight !== null)
    .sort((a, b) => (a.perNight ?? 0) - (b.perNight ?? 0))
    // Google lists a site again under its paid ad (seen 24 Nov: Booking.com,
    // Expedia twice): one row per site, its lowest price.
    .filter((o, i, all) => all.findIndex((x) => x.source.toLowerCase() === o.source.toLowerCase()) === i);
  const rooms: HotelRoom[] = [];
  for (const p of items) {
    for (const o of p.offers ?? []) {
      const perNight = num(o.price);
      if (!perNight || !str(o.title)) continue;
      const until = cancelDate(o.free_cancellation_until);
      rooms.push({
        name: str(o.title, 80),
        source: str(p.title, 60) || str(p.domain, 60),
        image: https(o.offer_images?.[0]),
        guests: num(o.max_visitors),
        perNight,
        total: null,
        link: https(o.url) || https(p.url) || null,
        rates: [{ total: null, perNight, guests: num(o.max_visitors), freeCancel: Boolean(until), cancelUntil: until, cancelUntilTime: null, breakfast: false }],
      });
    }
  }
  const listPrice = num(h.prices?.price);
  const perNight = offers[0]?.perNight ?? listPrice;
  const dist = h.reviews?.rating_distribution ?? null;
  const amen = [...(h.popular_amenities ?? []), ...(h.amenities ?? [])]
    .filter((a) => a.is_available !== false)
    .map((a) => str(a.amenity_label, 60))
    .filter(Boolean);
  return {
    ...(rooms.length ? { rooms: rooms.sort((a, b) => (a.perNight ?? 0) - (b.perNight ?? 0)).slice(0, 200) } : {}),
    name: str(h.title, 160),
    token: str(h.hotel_identifier, 300) || null,
    stars: num(h.stars),
    rating: typeof h.reviews?.value === "number" ? h.reviews.value : null,
    reviews: num(h.reviews?.votes_count),
    perNight,
    total: null,
    offers,
    images: (h.overview_images ?? []).map(https).filter(Boolean).slice(0, 8).map((u) => ({ thumb: u, full: u })),
    address: str(h.full_address || h.address, 200),
    amenities: [...new Set(amen)].slice(0, 40),
    description: str(h.about?.description, 600),
    locationRating: typeof h.location?.overall_score === "number" ? h.location.overall_score : null,
    checkInTime: clock(h.check_in_time),
    checkOutTime: clock(h.check_out_time),
    lat: typeof h.location?.latitude === "number" ? h.location.latitude : null,
    lng: typeof h.location?.longitude === "number" ? h.location.longitude : null,
    ratingsHist: dist
      ? [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: Math.max(0, Math.round(Number(dist[String(s)]) || 0)) })).filter((r) => r.count > 0)
      : undefined,
    topics: (h.reviews?.mentions ?? [])
      .map((m) => ({ name: str(m.title, 40), total: num(m.total_count) ?? 0, positive: num(m.positive_count) ?? 0, negative: num(m.negative_count) ?? 0 }))
      .filter((m) => m.name && m.total > 0)
      .slice(0, 12),
  };
}

/** Our city for a query like "Istanbul" or "hotels in Istanbul": its centre. */
function cityPoint(q: string): string | null {
  const name = q.replace(/^hotels?\s+in\s+/i, "").replace(/^فنادق\s+/, "").split(/[,،]/)[0].trim();
  const c = tripCityFrom(name);
  const p = c ? CITY_COORDS[c.slug] : undefined;
  return p ? `${p.lat},${p.lon}` : null;
}

export async function dfsHotelPrices(q: {
  q: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges?: number[];
  currency?: string;
  token?: string;
  minStars?: number;
  maxPerNight?: number;
  rating?: number;
  freeCancel?: boolean;
  rentals?: boolean;
  page?: string;
  one?: boolean;
  /** One hotel whose place we know (Agoda's file): the answer must be AT it. */
  near?: { lat: number; lng: number };
  /** Other names to try for that hotel (Arabic, Agoda's own). */
  alt?: string[];
  /** Agoda's id of that hotel: Google's id learnt from any earlier list. */
  agodaId?: number;
  /** By token: keep the hotel's facts and photos when no site prices it. */
  facts?: boolean;
  /** Site check only: "kw" = market code + keyword instead of the point. */
  mkt?: "kw" | "both";
}): Promise<HotelSearch | null> {
  const currency = (q.currency || "SAR").toUpperCase();
  const ages = (q.childrenAges ?? []).map((a) => Math.min(17, Math.max(0, Math.round(a)))).slice(0, 5);
  const adults = Math.max(1, Math.min(6 - ages.length, q.adults));
  const party = { check_in: q.checkIn, check_out: q.checkOut, adults, ...(ages.length ? { children: ages } : {}), currency, language_code: "en" };

  // One hotel: every site's price for it.
  if (q.token) {
    const key = `dfs-hotel1:${q.token}:${q.checkIn}:${q.checkOut}:${adults}:${ages.join(",")}:${currency}${q.facts ? ":f" : ""}`;
    return cachedJson<HotelSearch>(key, 6 * 3600, async () => {
      const r = await post("hotel_info/live/advanced", { hotel_identifier: q.token, location_code: MARKET, ...party });
      if (!r) return null;
      const h = hotelOf(r as DfsHotel);
      if (!h.name || (h.perNight === null && !q.facts)) return null;
      return { kind: "hotel", currency, hotels: [h], checkedAt: new Date().toISOString(), nextPage: null };
    });
  }

  // One hotel whose place we know (Agoda's file): Google often knows it by
  // another name («Lafif Apartments Al-Salam» = «كمباوند لفيف - Lafif
  // Compound»). Its Google id is found ONCE by place and kept 30 days (it does
  // not change with dates); then its page for these dates: every site's price,
  // and its photos and facts even when no site sells these dates.
  if (q.one && q.near && !q.token) {
    const at = q.near;
    const names = [q.q, ...(q.alt ?? [])].join(" ");
    const place = `${at.lat.toFixed(4)},${at.lng.toFixed(4)}`;
    // Only the hotel's Google id is taken from these lists. Its row in a list
    // carries one site or none (list mode), so answering with it showed «Agoda
    // only» on a hotel four sites sell (Araek Taiba 21–24 Dec: 0 sites on the
    // first search, 4 on the next) — the page is always asked (audit 8 Dec).
    const nearest = (lists: (HotelSearch | null)[]) => {
      let best: { h: HotelResult; d: number } | undefined;
      for (const l of lists) {
        for (const h of l?.hotels ?? []) {
          if (!h.token || h.lat == null || h.lng == null) continue;
          const d = kmApart(at, { lat: h.lat, lng: h.lng });
          if ((d <= 0.12 || (d <= 0.35 && sameHotel(h, names, null))) && (!best || d < best.d)) best = { h, d };
        }
      }
      return best?.h.token ?? "";
    };
    // A point search covers the whole nearest city («the search will occur in
    // the nearest settlement», DataForSEO docs), so 18 hotels of a city of
    // hundreds rarely held a small hotel: 54 (three billing units of 18).
    const POINT_DEPTH = 54;
    const findBy = async (checkIn: string, checkOut: string) => {
      const d = { ...q, checkIn, checkOut, one: false, near: undefined, alt: undefined, page: undefined, token: undefined };
      const pt = { check_in: checkIn, check_out: checkOut, adults, ...(ages.length ? { children: ages } : {}), currency, language_code: "en" };
      const lists = await Promise.all([
        ...[q.q, ...(q.alt ?? [])].map((name) => dfsHotelPrices({ ...d, q: name }).catch(() => null)),
        cachedJson<HotelSearch>(`dfs-near3:${place}:${checkIn}:${checkOut}:${adults}:${ages.join(",")}:${currency}`, 6 * 3600, async () => {
          const r = await post("hotel_searches/live", { location_coordinate: `${at.lat},${at.lng}`, ...pt, depth: POINT_DEPTH });
          const hs = ((r?.items as DfsHotel[] | undefined) ?? []).map((h) => hotelOf(h)).filter((h) => h.name);
          return hs.length ? { kind: "list", currency, hotels: hs, checkedAt: new Date().toISOString(), nextPage: null } : null;
        }).catch(() => null),
      ]);
      // answered = Google gave the hotels around this place (the point list):
      // only then is «not found» a fact worth remembering.
      return { token: nearest(lists), answered: lists[lists.length - 1] !== null };
    };
    // Known already: from any Google list that held it (its Agoda id), or
    // an earlier search of this place. Then one request, not a search.
    const known = await Promise.all([
      // v2 keys (8 Dec 2026): v1 held wrong pairs from the loose match (Shaza → Madinah Hilton).
      q.agodaId ? cachedJson<{ token: string }>(`dfs-ag2g2:${q.agodaId}`, 30 * 86400, async () => null) : null,
      cachedJson<{ token: string }>(`dfs-place2:${place}`, 30 * 86400, async () => null),
    ]);
    let token = known[0]?.token || known[1]?.token || "";
    if (!token) {
      const miss = await cachedJson<{ token: string }>(`dfs-place0:${place}:${q.checkIn}`, 86400, async () => {
        // These dates and three weeks on (Google lists only hotels it can
        // sell) at the same time: the first that finds it wins (was one
        // after the other: ~50 s).
        const later = new Date(Date.parse(q.checkIn) + 21 * 86_400_000).toISOString().slice(0, 10);
        const next = new Date(Date.parse(later) + 86_400_000).toISOString().slice(0, 10);
        const tries = [findBy(q.checkIn, q.checkOut), findBy(later, next)];
        let answered = 0;
        const t = await new Promise<string>((resolve) => {
          let left = tries.length;
          for (const p of tries)
            p.then((x) => {
              if (x.answered) answered++;
              if (x.token) resolve(x.token);
              else if (--left === 0) resolve("");
            }).catch(() => --left === 0 && resolve(""));
        });
        // A failed or refused search is not «this hotel is not on Google»: a
        // miss is kept for the day only when both searches answered (audit
        // 8 Dec: a passing error hid the hotel's every site for 24 h).
        if (!t && answered < tries.length) return null;
        if (t) await cachedJson<{ token: string }>(`dfs-place2:${place}`, 30 * 86400, async () => ({ token: t }));
        // Weekly report: first-time hotel lookups (owner 3 Dec: switch to the
        // monthly pre-fill once they pass ~375 a month).
        void import("@/lib/accounts")
          .then(async ({ accounts }) => (await accounts())?.statsAdd([["hotel_learn", t ? "found" : "missing"]]))
          .catch(() => undefined);
        return { token: t };
      });
      token = miss?.token ?? "";
    }
    if (!token) return null;
    return await dfsHotelPrices({ ...q, one: false, near: undefined, alt: undefined, page: undefined, token, facts: true });
  }

  // A city's list, or a named hotel's search (then its own page, when asked).
  // "More" token: d<depth>s<hotels already shown>.
  const pm = q.page ? /^d(\d{2,3})s(\d{1,3})$/.exec(q.page) : null;
  const depth = pm ? Math.min(MAX_DEPTH, Math.max(FIRST_DEPTH, Number(pm[1]))) : FIRST_DEPTH;
  const shown = pm ? Math.min(depth, Number(pm[2])) : 0;
  const point = cityPoint(q.q);
  const stars = q.minStars && q.minStars >= 2 && q.minStars <= 5 ? [2, 3, 4, 5].filter((s) => s >= (q.minStars as number)) : [];
  const minRating = q.rating === 9 ? 4.5 : q.rating === 8 ? 4 : q.rating === 7 ? 3.5 : 0;
  const maxPrice = q.maxPerNight && q.maxPerNight > 0 ? Math.round(q.maxPerNight) : 0;
  const key = `dfs-hotels3:${q.q.toLowerCase()}:${q.checkIn}:${q.checkOut}:${adults}:${ages.join(",")}:${currency}:${depth}:${stars.join("")}:${minRating}:${maxPrice}:${q.freeCancel ? 1 : 0}:${q.rentals ? 1 : 0}${q.mkt ? `:${q.mkt}` : ""}`;
  // The Saudi market + the city's name (25 Nov 2026): a point answers with
  // prices BEFORE taxes (Madinah list 16–20 % under each hotel page), even
  // with the market code beside it; market + keyword = the page's price,
  // taxes in (Golden Tulip 484, Pullman 749, Al Saha 876, two runs).
  // "both" stays for site checks only.
  const where =
    q.mkt === "both" && point
      ? { location_coordinate: point, location_code: MARKET }
      : { location_code: MARKET, keyword: q.q, search_this_area: false };
  const list = await cachedJson<HotelSearch>(key, 6 * 3600, async () => {
    const r = await post("hotel_searches/live", {
      ...where,
      ...party,
      depth,
      ...(stars.length ? { stars } : {}),
      ...(minRating ? { min_rating: minRating } : {}),
      ...(maxPrice ? { max_price: maxPrice } : {}),
      ...(q.freeCancel ? { free_cancellation: true } : {}),
      ...(q.rentals ? { is_vacation_rentals: true } : {}),
    });
    if (!r) return null;
    const items = (r.items as DfsHotel[] | undefined) ?? [];
    const hotels = items.map((h) => hotelOf(h)).filter((h) => h.name && h.perNight !== null);
    if (!hotels.length) return null;
    const more = items.length >= depth && depth < MAX_DEPTH ? `d${Math.min(MAX_DEPTH, depth * 2)}s${depth}` : null;
    return { kind: "list", currency, hotels, checkedAt: new Date().toISOString(), nextPage: more };
  });
  if (!list) return null;
  // "More" asks a deeper list: the page shows only the hotels it has not shown.
  const page = list && shown ? { ...list, hotels: list.hotels.slice(shown) } : list;
  if (!page) return null;
  if (q.one && !point) {
    const top = page.hotels.find((h) => h.token);
    if (top?.token) return (await dfsHotelPrices({ ...q, one: false, page: undefined, token: top.token })) ?? page;
  }
  return page;
}
