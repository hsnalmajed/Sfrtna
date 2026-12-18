import { cachedJson } from "@/lib/edgeCache";
import { recordAnswer } from "@/lib/opsRecord";
import { NextRequest, NextResponse } from "next/server";
import { hotelPrices } from "@/lib/providers/serpapi";
import { dfsConfigured, dfsHotelPrices, dfsLastError } from "@/lib/providers/dataforseo";
import { parseChildrenAges } from "@/lib/searchParamsUtil";
import { arabicNameFor } from "@/lib/providers/localHotels";
import { agodaGoUrl } from "@/lib/affiliateLinks";
import { tripHotelIdOf } from "@/lib/tripHotel";
import { agodaConfigured, agodaHotelAt, agodaHotelRates, agodaIdAt, agodaIdsFor, agodaLastError, agodaKeyInUse, agodaKeyReport, agodaRatesMany } from "@/lib/providers/agoda";
import { listingIds, pricedListing } from "@/lib/agodaPick";
import { hotelRows, recordSupply } from "@/lib/supply";

export const dynamic = "force-dynamic";

/**
 * Each booking site's price for a hotel (or a city's hotels), from Google
 * Hotels via SerpApi:
 *
 *   /api/hotel-prices?q=Swissotel+Istanbul&checkIn=2026-11-10&checkOut=2026-11-13&adults=2[&childrenAges=7]
 *   [&token=<one hotel from a list>][&minStars=4][&maxPerNight=600][&page=<nextPage of a list>]
 *
 * Dates from today to about a year ahead, at most 30 nights, so a malformed
 * request never spends a search. Every answer is cached six hours and the
 * month's allowance is paced (see serpapi.ts).
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") || "").trim().slice(0, 120);
  const checkIn = sp.get("checkIn") || "";
  const checkOut = sp.get("checkOut") || "";
  const adults = Math.min(9, Math.max(1, Number(sp.get("adults")) || 2));
  const childrenAges = parseChildrenAges(sp.get("childrenAges")).slice(0, 6);
  const tokenRaw = sp.get("token") || "";
  const token = /^[A-Za-z0-9_=-]{8,300}$/.test(tokenRaw) ? tokenRaw : undefined;
  const pageRaw = sp.get("page") || "";
  const page = /^[A-Za-z0-9_=+/-]{2,300}$/.test(pageRaw) ? pageRaw : undefined;
  if (pageRaw && !page) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const minStars = Math.min(5, Math.max(0, Number(sp.get("minStars")) || 0));
  const maxPerNight = Math.min(100_000, Math.max(0, Number(sp.get("maxPerNight")) || 0));
  const today = new Date().toISOString().slice(0, 10);
  const yearOut = new Date(Date.now() + 330 * 86_400_000).toISOString().slice(0, 10);
  const okDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d <= yearOut;
  const nights = (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000;
  if (q.length < 2 || !okDate(checkIn) || !okDate(checkOut) || !(nights >= 1 && nights <= 30)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  if (tokenRaw && !token) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const one = sp.get("one") === "1";
  // The searched hotel's known place (Agoda's file) + its other names.
  const nm = /^(-?\d{1,2}\.\d{2,7}),(-?\d{1,3}\.\d{2,7})$/.exec(sp.get("near") || "");
  const near = one && nm ? { lat: Number(nm[1]), lng: Number(nm[2]) } : undefined;
  const agRaw = Number(sp.get("ag"));
  // The hotel's Agoda id as the page knows it (from Agoda's own file). Used
  // for the Google lookup by place, and — once checked to be at the answered
  // hotel's place — as that hotel's Agoda listing (audit 8 Dec 2026).
  const agPage = (one || token) && Number.isInteger(agRaw) && agRaw > 0 && agRaw < 1_000_000_000 ? agRaw : undefined;
  const agodaIdQ = near ? agPage : undefined;
  const alt = near ? sp.getAll("alt").map((a) => a.trim().slice(0, 120)).filter((a) => a.length >= 2).slice(0, 2) : undefined;
  const list = (name: string) =>
    (sp.get(name) || "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0 && n < 100)
      .slice(0, 10);
  const smoke = process.env.SMOKE_TOKEN;
  const probe = Boolean(sp.get("probe") === "1" && smoke && req.headers.get("x-sfrtna-smoke") === smoke);
  const types = list("types");
  const amenities = list("amen");
  const rating = Number(sp.get("rating")) || 0;
  const freeCancel = sp.get("fc") === "1";
  const rentals = sp.get("vr") === "1";
  // DataForSEO first when its account is set (24 Nov 2026): the same Google
  // Hotels data, paid per search, so the list no longer shuts for the month.
  // Its tokens (hotel ids, "more" pages) only work there; SerpApi's only on
  // SerpApi. Filters only Google's own codes can express (property types,
  // amenities) and the site check's probe stay on SerpApi.
  const serpToken = Boolean(token && /^Ch[A-Za-z0-9_-]+$/.test(token) === false) || Boolean(page && !/^d\d{2,3}s\d{1,3}$/.test(page));
  const mktRaw = sp.get("mkt");
  const mkt = smoke && req.headers.get("x-sfrtna-smoke") === smoke && (mktRaw === "kw" || mktRaw === "both") ? mktRaw : undefined;
  const useDfs = dfsConfigured() && !probe && !types.length && !amenities.length && !serpToken;
  const dfs = useDfs
    ? await dfsHotelPrices({ q, checkIn, checkOut, adults, childrenAges, token, minStars, maxPerNight, page, one, near, alt, agodaId: agodaIdQ, rating, freeCancel, rentals, mkt })
    : null;
  let result =
    dfs ??
    (page && /^d\d{2,3}s\d{1,3}$/.test(page)
      ? null
      : await hotelPrices({ q, checkIn, checkOut, adults, childrenAges, token, minStars, maxPerNight, page, one, probe, types, amenities, rating, freeCancel, rentals }));
  // Google could not find the hotel (it knows it by another name: «LVIV
  // Hotel 7» = Agoda «Lafif Hotel Al-Khaldia»), yet Agoda sells it: the page
  // still gets Agoda's live price, never an empty answer (audit 8 Dec 2026).
  // Only Agoda's own hotel at the page's place, only a live price.
  let agodaOnly = false;
  if (!result?.hotels.length && one && near && agPage && agodaConfigured()) {
    const own = await agodaHotelAt(agPage, near).catch(() => null);
    const live = own ? await agodaRatesMany(own.ids, { checkIn, checkOut, adults, childrenAges }).catch(() => null) : null;
    const r = own ? pricedListing(own.ids, live) : undefined;
    if (own && r) {
      const [, , lat, lng, name, stars] = own.row;
      const night = Math.round(r.dailyRate);
      agodaOnly = true;
      result = {
        kind: "hotel",
        currency: "SAR",
        checkedAt: new Date().toISOString(),
        nextPage: null,
        hotels: [
          {
            name,
            token: null,
            stars: stars > 0 ? stars : null,
            rating: null,
            reviews: null,
            perNight: null,
            total: null,
            offers: [{ source: "Agoda", perNight: null, total: null, perNightBeforeTax: night, official: false, link: r.landingURL ? agodaGoUrl(r.landingURL) : null }],
            images: [],
            address: "",
            amenities: [],
            description: "",
            locationRating: null,
            checkInTime: "",
            checkOutTime: "",
            lat,
            lng,
            agodaId: r.hotelId,
            beforeTax: true,
          },
        ],
      };
    }
  }
  // The Arabic page shows Arabic names where every word is known (chains,
  // cities, «فندق»…); the hotel's own name stays for the booking sites.
  if (result && sp.get("lang") === "ar") {
    for (const h of result.hotels) h.nameAr = arabicNameFor(h.name) ?? undefined;
  }
  // Agoda direct: each shown hotel's Agoda id (our index of Agoda's hotel
  // file), so its Agoda button lands on the hotel itself with our cid.
  const smokeOk = Boolean(smoke && req.headers.get("x-sfrtna-smoke") === smoke);
  let agoda: Record<string, unknown> | undefined;
  if (result?.hotels.length && !agodaOnly) {
    const ids = await agodaIdsFor(result.hotels);
    // Every Agoda listing of each hotel. One hotel asked by the page with its
    // Agoda id: that id first, when it is at the answered hotel's place —
    // Google may name the hotel otherwise («LVIV Hotel 7» = Agoda «Lafif
    // Hotel Al-Khaldia»), and a name match alone missed it, so Agoda's price
    // vanished whenever Google's own list had no Agoda (audit 8 Dec 2026).
    const single = result.hotels.length === 1 && Boolean(one || token);
    const pageId = single && agPage && (await agodaIdAt(agPage, result.hotels[0])) ? agPage : undefined;
    const listings = result.hotels.map((h, i) => listingIds(i === 0 ? pageId : undefined, ids[i]?.ids));
    result.hotels.forEach((h, i) => (h.agodaId = listings[i][0] ?? null));
    // Remember each Agoda id's Google id (30 days): a later search of that
    // hotel by name (Google often calls it otherwise) opens in one request.
    if (dfs) {
      await Promise.all(
        result.hotels
          .filter((h) => h.agodaId && h.token && /^Ch/.test(h.token))
          .slice(0, 60)
          .map((h) => cachedJson(`dfs-ag2g2:${h.agodaId}`, 30 * 86400, async () => ({ token: h.token as string })).catch(() => null)),
      );
    }
    // Agoda direct as one more seller of each hotel (owner 2 Dec: every
    // supplier's price, not one): its live rate where Google's list has no
    // Agoda offer. Agoda's rate is per night BEFORE taxes, so it goes in
    // perNightBeforeTax only; the page labels it and never ranks it above a
    // price with taxes (HotelPrices siteOffers).
    // Every listing of every hotel is asked (was the first 30 hotels' first
    // listing only: agodaHotelRates stops at 30 ids), in Agoda's batches.
    if (agodaConfigured()) {
      const want = result.hotels.map((h, i) => ({ h, ids: listings[i] })).filter(({ h, ids }) => ids.length > 0 && !h.offers.some((o) => /agoda/i.test(o.source)));
      const live = want.length
        ? await agodaRatesMany(want.flatMap((w) => w.ids), { checkIn, checkOut, adults, childrenAges }).catch(() => null)
        : null;
      for (const { h, ids: mine } of want) {
        const r = pricedListing(mine, live);
        if (!r) continue;
        // The priced listing: its button lands where the rooms are.
        h.agodaId = r.hotelId;
        h.offers.push({ source: "Agoda", perNight: null, total: null, perNightBeforeTax: Math.round(r.dailyRate), official: false, link: r.landingURL ? agodaGoUrl(r.landingURL) : null });
      }
    }
    // Site check only, for now: Agoda's live rate beside Google's Agoda price
    // for the same hotels, to learn how they compare (Agoda's dailyRate is
    // before taxes) before any Agoda number is shown to travellers.
    if (smokeOk && sp.get("agoda") === "1") {
      const matched = result.hotels.filter((h) => h.agodaId);
      const rates = agodaConfigured()
        ? await agodaHotelRates(matched.map((h) => h.agodaId as number), { checkIn, checkOut, adults, childrenAges })
        : null;
      agoda = {
        on: agodaConfigured(),
        key: agodaKeyInUse(),
        keys: agodaKeyReport(),
        matched: `${matched.length}/${result.hotels.length}`,
        rates: rates?.length ?? null,
        error: agodaLastError(),
        sample: matched.slice(0, 12).map((h) => {
          const r = rates?.find((x) => x.hotelId === h.agodaId);
          const g = h.offers.find((o) => /^agoda$/i.test(o.source));
          return { name: h.name, id: h.agodaId, agodaName: r?.hotelName, dailyRate: r?.dailyRate, crossed: r?.crossedOutRate, cur: r?.currency, room: r?.roomtypeName, googleAgodaNight: g?.perNight, googleAgodaBeforeTax: g?.perNightBeforeTax };
        }),
      };
    }
  }
  // One hotel: its Trip.com id, kept 90 days. Trip.com's offer sometimes comes
  // as an ad link without the id, and its button then left without our tag.
  if (result?.hotels.length === 1 && result.hotels[0].token) {
    const h = result.hotels[0];
    const key = `trip-id:${h.token}`;
    const seen = tripHotelIdOf(h);
    const kept = await cachedJson<{ id: number }>(key, 90 * 86400, async () => (seen ? { id: seen } : null)).catch(() => null);
    h.tripId = seen ?? kept?.id ?? null;
  }
  // Control centre: every site that priced each hotel for this visitor (src/lib/supply.ts).
  if (result?.hotels.length) recordSupply(req, hotelRows(result.hotels, q.slice(0, 40)));
  // Control centre: a city or name search (first page), empty or not (src/lib/opsRecord.ts).
  if (!one && !token && !page) recordAnswer(req, "hotel", q, result?.hotels.length ?? 0);
  // Site check only: which source answered, and DataForSEO's refusal if any.
  const check = smokeOk ? { via: agodaOnly ? "agoda" : dfs ? "dfs" : result ? "serp" : "none", dfsOn: dfsConfigured(), dfsError: dfsLastError(), agoda } : undefined;
  return NextResponse.json({ result, ...(check ? { check } : {}) }, { headers: { "Cache-Control": "no-store" } });
}
