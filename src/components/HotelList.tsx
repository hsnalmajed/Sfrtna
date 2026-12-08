"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AgodaCard } from "@/components/AgodaCatalog";
import { normalizeSearch } from "@/lib/search";
import { sameHotel } from "@/lib/sameHotel";
import { usePriceMode } from "@/lib/priceMode";
import { usePathname, useSearchParams } from "next/navigation";
import type { HotelResult, HotelSearch } from "@/lib/providers/serpapi";
import { keyAmenities } from "@/lib/hotelAmenities";
import { CITY_COORDS } from "@/data/cityCoords";
import Icon from "@/components/ui/Icon";
import FilterPill, { BAR_BUTTON } from "@/components/ui/FilterPill";
import FilterSheet, { type SheetGroup } from "@/components/ui/FilterSheet";
import FilterSidebar from "@/components/ui/FilterSidebar";
import BudgetSlider from "@/components/ui/BudgetSlider";
import ScrollRow from "@/components/ui/ScrollRow";
import FavButton from "@/components/member/FavButton";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { MapHotel } from "@/components/HotelsMap";

const HotelsMap = dynamic(() => import("@/components/HotelsMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-mist-200/70" />,
});
import {
  FACILITIES,
  NEAR_BANDS,
  NO_FACETS,
  RATING_FLOORS_5,
  activeCount,
  brandOf,
  hasFacility,
  passes,
  priceBands,
  type FacetInput,
  type Facets,
  type Facility,
} from "@/lib/hotelFacets";
import { Photo, Shimmer, Stars, money, forRooms, ratingWord, rememberHotel, type Common } from "@/components/HotelPrices";
import { AMENITY_CODE, BREAKFAST_CODE, NO_HOTEL_PREFS, PLACE_TYPE_CODE, type HotelPrefs } from "@/lib/hotelPrefs";
import { useDictionary } from "@/lib/dict/context";
import { countLabel, nightsLabel } from "@/lib/format";
import { track } from "@/lib/analytics";
import { fits } from "@/lib/budgetStrict";

/**
 * «اقترح لي فندق»: a city's hotels as cards, like the flight cards — photo,
 * stars, rating, distance from the centre, check-in/out, the main amenities,
 * free breakfast, and the lowest price for the whole stay. «عرض السعر في كل
 * المواقع» opens that hotel's price on every site (one more search, only
 * when asked), the same rows as a named hotel's page.
 *
 * One Google Hotels search for the list (SerpApi, cached six hours, paced
 * on the free allowance). When none can be made — `onUnavailable` — the
 * page shows our partners' own hotel list instead.
 */

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}

// Google writes "Free breakfast" when it is included and "Breakfast ($)"
// when it is paid: only the first counts.
// One empty list for every render: a new [] each render made `heldIds` new,
// `onShown` set the page's state, the page re-rendered this list… forever
// (3 Dec: ~8 renders a second, the app frozen — back, tabs, taps dead).
const NO_HOTELS: HotelResult[] = [];
const EMPTY_LIST: HotelSearch = { kind: "list", currency: "SAR", hotels: NO_HOTELS, checkedAt: "" };
const hasBreakfast = (h: HotelResult) => h.amenities.some((a) => /free breakfast/i.test(a));

/**
 * The stay's cheapest price on any site, taxes included (one room): the
 * hotel's own figure or any site's offer, whichever is lower — the card says
 * «أرخص من N مواقع», so it must be the lowest (LVIV/Lafif 3 Dec: card 1,648,
 * Wego 1,418 on its page).
 */
function cheapestStay(h: HotelResult, nights: number, guests = 1): number | null {
  const n = Math.max(1, nights);
  const stay = (t: number | null | undefined, p: number | null | undefined) => t ?? (p ? p * n : null);
  const all = [
    stay(h.total, h.perNight),
    ...h.offers.map((o) => stay(o.total, o.perNight)),
    // A site's rooms (the hotel's own answer): the cheapest room is the hotel's price.
    ...(h.rooms ?? [])
      .filter((r) => r.guests == null || r.guests >= guests)
      .flatMap((r) => [stay(r.total, r.perNight), ...(r.rates ?? []).filter((x) => x.guests == null || x.guests >= guests).map((x) => stay(x.total, x.perNight))]),
  ].filter(
    (v): v is number => v != null && v > 0,
  );
  return all.length ? Math.min(...all) : null;
}

/** An Agoda hotel with Agoda's live rate, as one more card of the same list. */
function fromAgoda(h: AgodaCard, nights: number, soldOut = false): HotelResult | null {
  if (h.perNight == null && !soldOut) return null;
  return {
    name: h.name,
    nameAr: h.nameAr ?? undefined,
    // Its page opens from this snapshot (rememberHotel) while every site's prices load.
    token: `ag${h.id}`,
    stars: h.stars ? Math.round(h.stars) : null,
    // Same scale as Google's cards (out of 5): Agoda scores out of 10.
    rating: h.rating ? Math.round((h.rating / 2) * 10) / 10 : null,
    reviews: h.reviews || null,
    perNight: h.perNight,
    total: h.perNight != null ? h.perNight * Math.max(1, nights) : null,
    offers: h.perNight != null ? [{ source: "Agoda", perNight: null, total: null, perNightBeforeTax: Math.round(h.perNight), official: false, link: h.url }] : [],
    images: h.photo ? [{ thumb: h.photo, full: h.photo.replace("?s=400x300", "?s=1024x768") }] : [],
    address: "",
    amenities: h.breakfast ? ["Free breakfast"] : [],
    description: "",
    locationRating: null,
    checkInTime: "",
    checkOutTime: "",
    lat: h.lat || null,
    lng: h.lng || null,
    agodaId: h.id,
    beforeTax: true,
  } as HotelResult;
}
/** An Agoda card given the photos of its details file. */
function withPhotos(h: HotelResult | null, p: { id: number; photos: string[] }): HotelResult | undefined {
  if (!h) return undefined;
  if (h.images.length || !p.photos.length || p.id !== h.agodaId) return h;
  return { ...h, images: p.photos.map((u) => ({ thumb: u.replace("1024x768", "400x300"), full: u })) };
}
const searchWords = (q: string) => {
  const skip = new Set(["فندق", "hotel", "هوتيل", "the"].map((w) => normalizeSearch(w)));
  const all = normalizeSearch(q).split(" ").filter(Boolean);
  const named = all.filter((w) => !skip.has(w));
  return named.length ? named : all;
};

export default function HotelList({
  cityQuery,
  citySlug,
  cityName,
  minStars,
  maxPerNight,
  breakfast,
  prefs = NO_HOTEL_PREFS,
  c,
  onUnavailable,
  pinned,
  onShown,
  agoda,
}: {
  /**
   * Agoda's whole city with live rates (useAgodaCity): every priced hotel the
   * list above lacks joins the SAME list, one card style, sorted together
   * (owner 3 Dec: one list, every hotel, its cheapest price).
   */
  agoda?: { cards: AgodaCard[]; every?: AgodaCard[]; done: boolean; asked: number; total: number };
  /** The Agoda ids of the hotels this list holds (the list under it skips them). */
  onShown?: (ids: number[]) => void;
  /**
   * The hotel the traveller searched for by name (Booking): shown first and
   * framed apart, the others measured from it.
   */
  pinned?: { name: string; label: string; token?: string | null; href: string; priceQuery?: string };
  /** What Google is asked: "Istanbul, Türkiye". */
  cityQuery: string;
  citySlug?: string;
  cityName: string;
  minStars: number;
  maxPerNight: number;
  breakfast: boolean;
  /** Kind of place, facilities, rating, free cancellation — applied by Google itself. */
  prefs?: HotelPrefs;
  c: Common;
  onUnavailable: () => void;
}) {
  // «اختر»: the hotel's own page, same dates and party, with the way back
  // to this list (and the list's facts, so it opens at once).
  const sp = useSearchParams();
  const pathname = usePathname();
  const pageHref = useCallback(
    (h: HotelResult) => {
      const p = new URLSearchParams(sp.toString());
      for (const k of ["city", "label", "minStars", "breakfast", "page"]) p.delete(k);
      p.set("hmode", "known");
      // Straight to the hotel's page (a named search without it opens the list first).
      p.set("open", "1");
      p.set("hotel", h.name);
      if (c.locale === "ar" && h.nameAr) p.set("label", h.nameAr);
      if (h.token && !h.beforeTax) p.set("token", h.token);
      if (h.beforeTax && h.agodaId) p.set("ag", String(h.agodaId));
      p.set("hotelArea", cityQuery);
      p.set("areaLabel", cityName);
      if (citySlug) p.set("hcity", citySlug);
      p.set("back", `${pathname}?${sp.toString()}`);
      return `${pathname}?${p.toString()}`;
    },
    [sp, pathname, cityQuery, cityName, citySlug, c.locale]
  );
  const { t, locale } = c;
  const hp = useDictionary().hotelPrefs;
  type Sort = "best" | "cheapest" | "expensive" | "rating" | "stars" | "reviews" | "near";
  // Cheapest first (owner 3 Dec), unless the traveller chose a place to be near.
  // A hotel searched by name: «best» = the hotels most like it (Booking's
  // «similar»: same stars, rating, price, nearby). A city: cheapest first.
  const [sort, setSort] = useState<Sort>(prefs.nearTo ? "near" : pinned ? "best" : "cheapest");
  // Cards drawn so far: more as the traveller scrolls (no wall of hundreds at once).
  const [limit, setLimit] = useState(30);
  const [tail, setTail] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!tail) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setLimit((n) => n + 30), { rootMargin: "1200px 0px" });
    io.observe(tail);
    return () => io.disconnect();
  }, [tail, limit]);
  // Booking-style: the price for the whole stay, or a night.
  // Night or whole stay: chosen once at the top of the page (priceMode.ts).
  const perNight = usePriceMode() === "night";
  // Booking-style filters on the list we hold: instant, no extra search.
  const [facets, setFacets] = useState<Facets>(NO_FACETS);
  // The list on a full-screen map (Booking's «Show on map»).
  const [mapOpen, setMapOpen] = useState(false);
  useEffect(() => {
    if (!mapOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMapOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [mapOpen]);
  const prefsKey = `${prefs.place}|${prefs.amenities.join(",")}|${prefs.rating}|${prefs.freeCancel ? 1 : 0}|${breakfast ? 1 : 0}`;
  const url = useMemo(() => {
    const p = new URLSearchParams({ q: `hotels in ${cityQuery}`.slice(0, 120), checkIn: c.checkIn, checkOut: c.checkOut, adults: String(c.adults) });
    if (c.childrenAges.length) p.set("childrenAges", c.childrenAges.join(","));
    if (minStars >= 2) p.set("minStars", String(minStars));
    if (maxPerNight > 0) p.set("maxPerNight", String(Math.round(maxPerNight)));
    const [place, amen, rating, fc, bf] = prefsKey.split("|");
    const type = PLACE_TYPE_CODE[place as HotelPrefs["place"]];
    if (type) p.set("types", String(type));
    if (place === "rental") p.set("vr", "1");
    const codes = amen ? amen.split(",").map((a) => AMENITY_CODE[a as keyof typeof AMENITY_CODE]) : [];
    if (bf === "1") codes.push(BREAKFAST_CODE);
    if (codes.length) p.set("amen", codes.join(","));
    if (rating !== "0") p.set("rating", rating);
    if (fc === "1") p.set("fc", "1");
    if (locale === "ar") p.set("lang", "ar");
    return `/api/hotel-prices?${p.toString()}`;
  }, [cityQuery, c.checkIn, c.checkOut, c.adults, c.childrenAges, minStars, maxPerNight, prefsKey, locale]);

  const [state, setState] = useState<{ url: string; result: HotelSearch | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { result?: HotelSearch | null } | null) => live && setState({ url, result: b?.result ?? null }))
      .catch(() => live && setState({ url, result: null }));
    return () => {
      live = false;
    };
  }, [url]);

  // Further pages, each one more search, only when asked.
  const [more, setMore] = useState<{ url: string; hotels: HotelResult[]; next: string | null; busy: boolean; ended: boolean }>({
    url: "",
    hotels: [],
    next: null,
    busy: false,
    ended: false,
  });
  const extra = more.url === url ? more : { url, hotels: NO_HOTELS, next: null, busy: false, ended: false };

  const googleResult = state?.url === url ? state.result : undefined;
  // Google's every-site list takes 30–40 s; Agoda's city is in hand in a few
  // seconds. The list (and the searched hotel) shows at once, Google's hotels
  // join it when they arrive (owner 3 Dec: «it appeared after 30 s»).
  const googlePending = googleResult === undefined;
  const result = googleResult ?? ((agoda?.every?.length ?? 0) > 0 ? EMPTY_LIST : undefined);
  const failed = googleResult === null || (googleResult && googleResult.kind !== "list");
  useEffect(() => {
    if (!failed) return;
    // Google down: our partners' list leads instead (the page shows it).
    onUnavailable();
    track("service_failure", { service: "hotel_list", reason: result === null ? "no_answer" : "not_a_list" });
  }, [failed, onUnavailable, result]);

  const heldIds = useMemo(
    // Only hotels this list really shows (named, with a price here): one it
    // drops for having no price must stay in the list below (Agoda's own
    // price) — bug 2 Dec: «لفيف الخالدية» (Madinah) vanished from both lists.
    () =>
      result && result.kind === "list"
        ? [...result.hotels, ...extra.hotels]
            .filter((h) => h.name && (h.total || h.perNight))
            .map((h) => h.agodaId ?? 0)
            .filter((n) => n > 0)
        : [],
    [result, extra.hotels],
  );
  useEffect(() => {
    onShown?.(heldIds);
  }, [heldIds, onShown]);

  // The searched hotel when the city's list lacks it (Google names Lafif
  // Al-Khaldia «LVIV Hotel 7»): its own prices on every site — the same
  // answer its page uses — so its card shows the cheapest price. No price
  // anywhere → no card (owner 3 Dec: a price or nothing, never «no price yet»).
  // Where Agoda's file puts the searched hotel, and its other names: Google
  // may know it by another name («Lafif Apartments Al-Salam» = «Lafif
  // Compound»), so the answer is the hotel AT that place (server side).
  const agodaListed = !agoda || agoda.total > 0 || agoda.done;
  const agodaEvery = agoda?.every;
  const pinPlace = useMemo(() => {
    if (!pinned || !agodaEvery?.length) return null;
    const words = searchWords(pinned.label || pinned.name);
    if (!words.length) return null;
    const a = agodaEvery.find((x) => {
      const hay = `${normalizeSearch(x.name)} ${normalizeSearch(x.nameAr ?? "")}`;
      return words.every((w) => hay.includes(w));
    });
    return a && a.lat ? { id: a.id, lat: a.lat, lng: a.lng, names: [a.nameAr, a.name].filter((n): n is string => Boolean(n)) } : null;
  }, [pinned, agodaEvery]);
  // The city's list already holds it (Google's name differs, Agoda's id is
  // the same): shown from there at once, no search of its own.
  const pinAgId = pinPlace?.id ?? 0;
  const listHasPin = useMemo(() => {
    if (!pinned || !result || result.kind !== "list") return false;
    const n = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    return [...result.hotels, ...extra.hotels].some(
      (h) => (pinned.token && h.token === pinned.token) || n(h.name) === n(pinned.name) || (pinAgId > 0 && h.agodaId === pinAgId && Boolean(h.total || h.perNight)),
    );
  }, [pinned, result, extra.hotels, pinAgId]);
  const pinUrl = useMemo(() => {
    if (!pinned || !result || listHasPin || !agodaListed) return "";
    const q = (pinned.priceQuery || pinned.name).slice(0, 120);
    const p = new URLSearchParams({ checkIn: c.checkIn, checkOut: c.checkOut, adults: String(c.adults), q });
    if (pinned.token) p.set("token", pinned.token);
    else {
      p.set("one", "1");
      if (pinPlace) {
        p.set("ag", String(pinPlace.id));
        p.set("near", `${pinPlace.lat.toFixed(6)},${pinPlace.lng.toFixed(6)}`);
        for (const n of pinPlace.names.filter((n) => n !== pinned.name).slice(0, 2)) p.append("alt", n);
      }
    }
    if (c.childrenAges.length) p.set("childrenAges", c.childrenAges.join(","));
    if (locale === "ar") p.set("lang", "ar");
    return `/api/hotel-prices?${p.toString()}`;
  }, [pinned, result, listHasPin, agodaListed, pinPlace, c.checkIn, c.checkOut, c.adults, c.childrenAges, locale]);
  const [pinOwn, setPinOwn] = useState<{ url: string; hotel: HotelResult | null } | null>(null);
  useEffect(() => {
    if (!pinUrl) return;
    let live = true;
    fetch(pinUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { result?: HotelSearch | null } | null) => {
        const h = b?.result?.hotels?.[0] ?? null;
        if (live) setPinOwn({ url: pinUrl, hotel: h });
      })
      .catch(() => live && setPinOwn({ url: pinUrl, hotel: null }));
    return () => {
      live = false;
    };
  }, [pinUrl]);

  // The searched hotel's photos from Agoda's file when its list row has none.
  const pinAgodaId = useMemo(() => {
    if (!pinned || !agodaEvery?.length) return 0;
    const words = searchWords(pinned.label || pinned.name);
    const a = words.length ? agodaEvery.find((x) => words.every((w) => `${normalizeSearch(x.name)} ${normalizeSearch(x.nameAr ?? "")}`.includes(w))) : undefined;
    return a && !a.photo ? a.id : 0;
  }, [pinned, agodaEvery]);
  const [pinPhotos, setPinPhotos] = useState<{ id: number; photos: string[] }>({ id: 0, photos: [] });
  useEffect(() => {
    if (!pinAgodaId) return;
    let live = true;
    fetch(`/api/agoda-hotel?id=${pinAgodaId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { result?: { photos?: string[] } | null } | null) => live && setPinPhotos({ id: pinAgodaId, photos: (b?.result?.photos ?? []).slice(0, 8) }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [pinAgodaId]);

  const nextToken = extra.hotels.length ? extra.next : result?.nextPage ?? null;
  const loadMore = () => {
    if (!nextToken || extra.busy) return;
    setMore({ ...extra, busy: true });
    fetch(`${url}&page=${encodeURIComponent(nextToken)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { result?: HotelSearch | null } | null) => {
        const r = b?.result;
        setMore({
          url,
          hotels: [...extra.hotels, ...(r?.hotels ?? [])],
          next: r?.nextPage ?? null,
          busy: false,
          ended: !r,
        });
      })
      .catch(() => setMore({ ...extra, busy: false, ended: true }));
  };

  if (result === undefined) {
    return (
      <div className="space-y-3" aria-busy="true">
        <p className="flex items-center gap-2 text-sm font-semibold text-navy-700">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />
          {t.listChecking.replace("{city}", cityName)}
        </p>
        {[0, 1, 2].map((i) => (
          <Shimmer key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }
  if (failed || !result) return null;

  // Distances from the place the traveller chose («قريب من»), else the centre.
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const isPinned = (h: HotelResult) =>
    Boolean(pinned) &&
    ((pinned?.token && h.token === pinned.token) || norm(h.name) === norm(pinned?.name ?? "") || (pinAgId > 0 && h.agodaId === pinAgId && Boolean(h.total || h.perNight)));
  // Agoda's priced hotels that Google's list lacks: the same list, same cards.
  const held = new Set(heldIds);
  const agodaHotels = (agoda?.cards ?? [])
    .filter((a) => !held.has(a.id))
    .map((a) => fromAgoda(a, c.nights))
    .filter((h): h is HotelResult => h !== null);
  const pinWords = pinned ? searchWords(pinned.label || pinned.name) : [];
  const agodaIsPin = (h: HotelResult) =>
    pinWords.length > 0 && pinWords.every((w) => `${normalizeSearch(h.name)} ${normalizeSearch(h.nameAr ?? "")}`.includes(w));
  // The searched hotel in Agoda's whole city (priced or not): its place checks Google's answer.
  const agodaPin = pinned ? (agoda?.every ?? []).map((a) => ({ a, h: fromAgoda(a, c.nights) })).find(({ a }) => {
    const hay = `${normalizeSearch(a.name)} ${normalizeSearch(a.nameAr ?? "")}`;
    return pinWords.length > 0 && pinWords.every((w) => hay.includes(w));
  }) : undefined;
  const agodaAt = agodaPin && agodaPin.a.lat ? { lat: agodaPin.a.lat, lng: agodaPin.a.lng } : null;
  const ownRaw = pinOwn?.url === pinUrl ? pinOwn.hotel : null;
  const own = ownRaw && pinned && sameHotel(ownRaw, `${pinned.name} ${agodaPin?.a.name ?? ""}`, agodaAt) ? ownRaw : null;
  const listRaw = pinned ? [...result.hotels, ...extra.hotels].find(isPinned) : undefined;
  // Under the name searched for (Google may call it «Lafif Compound»).
  const listPin = listRaw && pinned ? { ...listRaw, nameAr: pinned.label || listRaw.nameAr } : undefined;
  const ownPriced = Boolean(own && (own.total || own.perNight || own.offers.some((o) => o.perNight || o.total || o.perNightBeforeTax)));
  const ownCard = own && pinned ? { ...own, nameAr: pinned.label || own.nameAr, token: own.token ?? pinned.token ?? null, agodaId: own.agodaId ?? agodaPin?.a.id ?? null } : undefined;
  const pinHotel = pinned
    ? listPin ??
      // Shown under the name searched for (Google may know it by another: «LVIV Hotel 7»).
      // Its Agoda id too (Google's name «LVIV Hotel 7» matched none): Agoda's
      // button is then our own link to its Agoda page, not Google's/Stay22's.
      (ownCard && ownPriced ? ownCard : undefined) ??
      agodaHotels.find(agodaIsPin) ??
      // No live price from our sources for these dates: the hotel is still
      // shown with its photos, rating and facts (Google's page of it, else
      // Agoda's file) — never hidden (Booking sold Lafif Al-Salam 17–20 Dec
      // while Agoda and Google had nothing).
      ownCard ??
      (agodaPin ? withPhotos(fromAgoda(agodaPin.a, c.nights, true), pinPhotos) : undefined)
    : undefined;
  // One card for the searched hotel: its Agoda twin is not listed again.
  const pinAgoda = pinHotel?.agodaId ?? null;
  const pinKey = pinHotel ? pinHotel.token || pinHotel.name : "";
  const pinAt = pinHotel?.lat != null && pinHotel.lng != null ? { lat: pinHotel.lat, lon: pinHotel.lng } : undefined;
  const centre = prefs.nearTo ? { lat: prefs.nearTo.y, lon: prefs.nearTo.x } : pinAt ?? (citySlug ? CITY_COORDS[citySlug] : undefined);
  const fromName = prefs.nearTo?.n ?? (pinAt && pinHotel ? (locale === "ar" && pinHotel.nameAr) || pinHotel.name : null);
  const seen = new Set<string>();
  let hotels = [...result.hotels, ...extra.hotels, ...agodaHotels].filter((h) => {
    const key = h.token || h.name;
    if (!h.name || !(h.total || h.perNight) || seen.has(key)) return false;
    if (pinHotel && (key === pinKey || (h.beforeTax && (h.agodaId === pinAgoda || agodaIsPin(h))))) return false;
    seen.add(key);
    return true;
  });
  let note = "";
  if (breakfast) {
    const withBreakfast = hotels.filter(hasBreakfast);
    if (withBreakfast.length) hotels = withBreakfast;
    else note = t.listNoBreakfast;
  }
  // «قريب من المركز» (owner, 27 Oct: preferences as on Booking): only hotels
  // whose position we know and that are within the chosen distance.
  if (prefs.near && centre) {
    const near = hotels.filter((h) => h.lat != null && h.lng != null && km(centre, { lat: h.lat, lon: h.lng }) <= prefs.near);
    if (near.length) hotels = near;
    else {
      note = [note, t.listNoNear.replace("{km}", String(prefs.near))].filter(Boolean).join(" ");
      const d = (h: HotelResult) => (h.lat != null && h.lng != null ? km(centre, { lat: h.lat, lon: h.lng }) : Infinity);
      hotels = [...hotels].sort((a, b) => d(a) - d(b));
    }
  }
  // Strict (owner, 8 Dec): with a budget, only hotels whose whole stay (as
  // the card prices it) is known and within it — none over, none unpriced.
  // The hotel searched for by name stays: it is the answer asked for.
  if (c.budget > 0) {
    hotels = hotels.filter((h) => {
      const one = cheapestStay(h, c.nights, c.adults + c.childrenAges.length);
      return one !== null && fits(forRooms(one, c), c.budget);
    });
  }
  if (!hotels.length && !pinHotel && googlePending) {
    return (
      <div className="space-y-3" aria-busy="true">
        <p className="flex items-center gap-2 text-sm font-semibold text-navy-700">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />
          {t.listChecking.replace("{city}", cityName)}
        </p>
        {[0, 1, 2].map((i) => (
          <Shimmer key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }
  if (!hotels.length && !pinHotel) {
    return <p className="rounded-2xl bg-white p-6 text-center text-sm font-semibold text-navy-700 shadow-sm ring-1 ring-black/5">{t.listEmpty}</p>;
  }
  const dist = (h: HotelResult) => (centre && h.lat != null && h.lng != null ? km(centre, { lat: h.lat, lon: h.lng }) : Infinity);
  const price = (h: HotelResult) => forRooms(cheapestStay(h, c.nights, c.adults + c.childrenAges.length) ?? Infinity, c);

  // Facets: every option shows how many hotels it would keep, given the
  // other filters already chosen (as Booking counts them).
  const inputs: FacetInput[] = hotels.map((h) => ({ hotel: h, perNight: price(h) / Math.max(1, c.nights), km: dist(h) }));
  const bands = priceBands(inputs.map((x) => x.perNight));
  const count = (skip: keyof Facets, test: (x: FacetInput) => boolean) =>
    inputs.filter((x) => passes(x, facets, bands, skip) && test(x)).length;
  const fx = hp.facets;
  hotels = inputs.filter((x) => passes(x, facets, bands)).map((x) => x.hotel);
  const set = (patch: Partial<Facets>) => {
    setFacets((f) => ({ ...f, ...patch }));
    track("hotel_filter", { filter: Object.keys(patch)[0] });
  };
  const amount = (n: number) => money(n, locale);
  const priceOpts = bands.map((top, i) => {
    const low = i > 0 ? bands[i - 1] : 0;
    return {
      value: Number.isFinite(top) ? top : -1,
      label: !Number.isFinite(top) ? fx.priceOver.replace("{a}", amount(low)) : i === 0 ? fx.priceUpTo.replace("{b}", amount(top)) : fx.priceBetween.replace("{a}", amount(low)).replace("{b}", amount(top)),
      count: count("price", (x) => x.perNight > low && x.perNight <= top),
    };
  });
  const brandCounts = new Map<string, number>();
  for (const x of inputs) {
    const b = brandOf(x.hotel.name);
    if (b && passes(x, facets, bands, "brands")) brandCounts.set(b, (brandCounts.get(b) ?? 0) + 1);
  }
  for (const b of facets.brands) if (!brandCounts.has(b)) brandCounts.set(b, 0);
  const facilityOpts = FACILITIES.map((f) => ({ value: f, label: fx.facility[f], count: count("facilities", (x) => hasFacility(x.hotel, f) && facets.facilities.every((g) => hasFacility(x.hotel, g))) })).filter(
    (o) => o.count > 0 || facets.facilities.includes(o.value)
  );
  const starOpts = [5, 4, 3, 2].map((n) => ({ value: n, label: fx.starsN.replace("{n}", String(n)), count: count("stars", (x) => x.hotel.stars === n) })).filter((o) => o.count > 0 || facets.stars.includes(o.value));
  const anyEco = inputs.some((x) => x.hotel.eco);
  // Every group in one sheet behind «الفلاتر» (Booking's phone layout); the
  // chosen ones stay in sight as chips that remove themselves on a tap.
  const groups: SheetGroup[] = [
    ...(priceOpts.length
      ? [{ key: "price", title: fx.price, icon: "💰", multi: true, options: priceOpts, value: facets.price.map((p) => (Number.isFinite(p) ? p : -1)), onChange: (v: (string | number)[]) => set({ price: v.map((n) => (n === -1 ? Infinity : Number(n))) }) }]
      : []),
    {
      key: "rating",
      title: fx.rating,
      icon: "⭐",
      options: RATING_FLOORS_5.map((r) => ({ value: r, label: fx.ratingFloor.replace("{r}", String(r)), count: count("rating", (x) => (x.hotel.rating ?? 0) >= r) })),
      value: facets.rating,
      onChange: (v) => set({ rating: v.map(Number) }),
    },
    ...(starOpts.length ? [{ key: "stars", title: fx.stars, icon: "🏨", multi: true, options: starOpts, value: facets.stars, onChange: (v: (string | number)[]) => set({ stars: v.map(Number) }) }] : []),
    ...(facilityOpts.length
      ? [{ key: "facilities", title: fx.facilities, icon: "🛎️", multi: true, options: facilityOpts, value: facets.facilities, onChange: (v: (string | number)[]) => set({ facilities: v as Facility[] }) }]
      : []),
    ...(centre
      ? [
          {
            key: "near",
            title: fromName ? fx.nearFromPlace.replace("{place}", fromName) : fx.near,
            icon: "📍",
            options: NEAR_BANDS.map((k) => ({ value: k, label: fx.nearBand.replace("{km}", String(k)), count: count("near", (x) => x.km <= k) })),
            value: facets.near ? [facets.near] : [],
            onChange: (v: (string | number)[]) => set({ near: v.length ? Number(v[0]) : 0 }),
          },
        ]
      : []),
    ...(brandCounts.size
      ? [
          {
            key: "brands",
            title: fx.brands,
            icon: "🏷️",
            multi: true,
            options: [...brandCounts].sort((a, b) => b[1] - a[1]).map(([b, n]) => ({ value: b, label: b, count: n })),
            value: facets.brands,
            onChange: (v: (string | number)[]) => set({ brands: v.map(String) }),
          },
        ]
      : []),
    ...(anyEco ? [{ key: "eco", title: fx.eco, icon: "🌿", options: [{ value: 1, label: fx.eco, count: count("eco", (x) => Boolean(x.hotel.eco)) }], value: facets.eco ? [1] : [], onChange: (v: (string | number)[]) => set({ eco: v.length > 0 }) }] : []),
  ];
  const chosen = [
    ...(facets.range
      ? [{ key: "range", label: t.rangeChip.replace("{a}", amount(facets.range[0])).replace("{b}", amount(facets.range[1])), drop: () => set({ range: null }) }]
      : []),
    ...groups.flatMap((g) =>
      g.value.map((v) => ({
        key: `${g.key}:${v}`,
        label: g.options.find((o) => o.value === v)?.label ?? String(v),
        drop: () => g.onChange(g.value.filter((x) => x !== v)),
      }))
    ),
  ];
  // The list's hotels on the map: every one we know the place of, each pin its price.
  const mapHotels: MapHotel[] = hotels
    .filter((h) => h.lat != null && h.lng != null)
    .map((h) => {
      const pn = price(h) / Math.max(1, c.nights);
      return {
        key: h.token || h.name,
        lat: h.lat as number,
        lng: h.lng as number,
        price: Number.isFinite(pn) ? amount(perNight && c.nights > 1 ? pn : price(h)) : "",
        name: (locale === "ar" && h.nameAr) || h.name,
        sub: [h.stars ? "★".repeat(h.stars) : "", h.rating ? `${h.rating.toFixed(1)} / 5` : ""].filter(Boolean).join("  ·  "),
        href: pageHref(h),
        thumb: h.images[0]?.thumb,
      };
    });
  const byKey = new Map(hotels.map((h) => [h.token || h.name, h]));
  const mapCard =
    mapHotels.length > 1 ? (
      <button
        type="button"
        onClick={() => setMapOpen(true)}
        className="group relative block h-32 w-full overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5"
      >
        <span className="pointer-events-none absolute inset-0">
          <HotelsMap hotels={mapHotels} centre={centre} attribution={t.mapAttribution} compact choose={t.choose} />
        </span>
        <span className="absolute inset-x-0 bottom-3 z-[500] flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-4 py-2 text-sm font-extrabold text-white shadow-md transition group-hover:bg-navy-800">
            <Icon name="pin" className="h-4 w-4" />
            {t.showOnMap}
          </span>
        </span>
      </button>
    ) : null;
  const budgetShown = inputs.filter((x) => Number.isFinite(x.perNight)).length >= 4;
  const budget = (
    <BudgetSlider
      title={t.budgetNight}
      all={inputs.map((x) => x.perNight)}
      kept={inputs.filter((x) => passes(x, facets, bands, "range")).map((x) => x.perNight)}
      value={facets.range}
      onChange={(range) => set({ range })}
      format={amount}
      resultLabel={(n) => t.budgetKeeps.replace("{n}", String(n))}
    />
  );
  // Phone and tablet: one button and a sheet. Wide screen (lg): the same groups
  // as a column beside the list, on the reading-start side (right in Arabic), as
  // Booking lays it out — the button is hidden there so the two never double.
  // Phone (owner, 7 Nov «الفلاتر خارج»): the most used filters as one-tap
  // chips under the bar, not only inside the sheet.
  const quick = groups.flatMap((g) => {
    const take =
      g.key === "facilities" ? g.options.filter((o) => (o.count ?? 0) > 0).slice(0, 6)
      : g.key === "stars" ? g.options.filter((o) => Number(o.value) >= 4 && (o.count ?? 0) > 0)
      : g.key === "rating" || g.key === "near" ? g.options.filter((o) => (o.count ?? 0) > 0).slice(0, 1)
      : g.key === "eco" ? g.options
      : [];
    return take.map((o) => {
      const on = g.value.includes(o.value);
      return {
        key: `${g.key}:${o.value}`,
        label: g.key === "stars" ? `${o.label} ★` : o.label,
        icon: g.key === "facilities" ? "" : g.icon,
        on,
        toggle: () => g.onChange(on ? g.value.filter((v) => v !== o.value) : g.multi ? [...g.value, o.value] : [o.value]),
      };
    });
  });
  const quickRow =
    quick.length > 0 ? (
      <ScrollRow className="-mx-4 flex gap-2 px-4 pb-1 lg:hidden">
        {quick.map((q) => (
          <button
            key={q.key}
            type="button"
            aria-pressed={q.on}
            onClick={q.toggle}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-sm font-bold ring-1 transition ${q.on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-300 hover:ring-navy-400"}`}
          >
            {q.on && <Icon name="check" className="h-3.5 w-3.5" />}
            {q.icon && <span aria-hidden="true">{q.icon}</span>}
            {q.label}
          </button>
        ))}
      </ScrollRow>
    ) : null;
  const filterBar = (
    <div className="lg:hidden">
      <FilterSheet
        label={fx.button}
        groups={budgetShown ? groups.filter((g) => g.key !== "price") : groups}
        top={budget}
        extraActive={facets.range ? 1 : 0}
        results={fx.showResults.replace("{n}", String(hotels.length))}
        onClear={() => setFacets(NO_FACETS)}
      />
    </div>
  );
  const layout = (main: ReactNode) => (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <aside className="hidden space-y-3 lg:sticky lg:top-24 lg:block">
        {mapCard}
        <FilterSidebar
          label={fx.button}
          groups={budgetShown ? groups.filter((g) => g.key !== "price") : groups}
          onClear={() => setFacets(NO_FACETS)}
          top={budget}
          extraActive={facets.range ? 1 : 0}
        />
      </aside>
      <div className="min-w-0">{main}</div>
    </div>
  );
  const chips =
    chosen.length > 0 ? (
      <ul className="flex flex-wrap gap-1.5">
        {chosen.map((ch) => (
          <li key={ch.key}>
            <button type="button" onClick={ch.drop} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-navy-900 px-3 text-xs font-bold text-white">
              {ch.label}
              <span aria-hidden="true">✕</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setFacets(NO_FACETS)} className="min-h-8 rounded-full px-2 text-xs font-extrabold text-sea-800 hover:underline">
            {fx.clear}
          </button>
        </li>
      </ul>
    ) : null;
  if (!hotels.length) {
    return layout(
      <div className="space-y-3">
        <div className="flex items-center gap-2">{filterBar}</div>
        {quickRow}
        {chips}
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5">
          <p className="text-sm font-semibold text-navy-700">{fx.none}</p>
          <button type="button" onClick={() => setFacets(NO_FACETS)} className="mt-3 min-h-10 rounded-full bg-sun-400 px-5 text-sm font-extrabold text-navy-950">
            {fx.clear}
          </button>
        </div>
      </div>
    );
  }
  // The most expensive first, hotels with no price at the end.
  const priceDown = (h: HotelResult) => (Number.isFinite(price(h)) ? price(h) : -1);
  if (sort === "best" && pinHotel) {
    const p0 = price(pinHotel);
    const like = (h: HotelResult) =>
      Math.abs((h.stars ?? 3) - (pinHotel.stars ?? 3)) * 1.2 +
      Math.abs((h.rating ?? 3.8) - (pinHotel.rating ?? 3.8)) * 1.6 +
      (Number.isFinite(p0) && Number.isFinite(price(h)) ? Math.abs(Math.log(price(h) / p0)) * 2.5 : 1.5) +
      (Number.isFinite(dist(h)) ? Math.min(dist(h), 15) / 4 : 1.5);
    hotels = [...hotels].sort((a, b) => like(a) - like(b));
  } else if (sort !== "best") {
    hotels = [...hotels].sort((a, b) =>
      sort === "cheapest"
        ? price(a) - price(b)
        : sort === "expensive"
          ? priceDown(b) - priceDown(a)
          : sort === "stars"
            ? (b.stars ?? 0) - (a.stars ?? 0) || (b.rating ?? 0) - (a.rating ?? 0)
            : sort === "rating"
          ? (b.rating ?? 0) - (a.rating ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0)
          : sort === "reviews"
            ? (b.reviews ?? 0) - (a.reviews ?? 0)
            : dist(a) - dist(b)
    );
  }
  const sorts: [Sort, string][] = [
    ["best", hp.sortBest],
    ["cheapest", hp.sortCheapest],
    ["expensive", hp.sortExpensive],
    ["rating", hp.sortRating],
    ["stars", hp.sortStars],
    ["reviews", hp.sortReviews],
    ...(centre ? ([["near", hp.sortNear]] as [Sort, string][]) : []),
  ];
  return layout(
    <div className="space-y-3">
      {/* Booking's bar: three equal buttons (sort · filter · map) that stay in
          view on phones; wide screens keep the side column. */}
      <div className="sticky top-16 z-20 -mx-4 border-y border-mist-200 bg-white lg:hidden">
        <div className="flex divide-x divide-mist-200 rtl:divide-x-reverse">
          <FilterPill<Sort>
            label={hp.sortLabel}
            options={sorts.map(([value, label]) => ({ value, label }))}
            value={sort}
            onChange={(v) => setSort(v === "all" ? "best" : v)}
            locale={c.locale}
            bar={{ label: t.bkSort, on: sort !== "best" }}
          />
          <FilterSheet
            bar
            label={t.bkFilter}
            groups={budgetShown ? groups.filter((g) => g.key !== "price") : groups}
            top={budget}
            extraActive={facets.range ? 1 : 0}
            results={fx.showResults.replace("{n}", String(hotels.length))}
            onClear={() => setFacets(NO_FACETS)}
          />
          {mapHotels.length > 1 && (
            <button type="button" onClick={() => setMapOpen(true)} className={BAR_BUTTON}>
              <Icon name="pin" className="h-4 w-4" />
              {t.bkMap}
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-navy-600">
          <b className="text-navy-950">
            {t.bkFound
              .replace("{city}", cityName)
              .replace("{count}", (activeCount(facets) || agodaHotels.length ? hotels.length + (pinHotel ? 1 : 0) : result?.total || hotels.length).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US"))}
          </b>
        </p>
        <div className="ms-auto hidden lg:block">
          <FilterPill<Sort>
            icon="↕️"
            label={hp.sortLabel}
            options={sorts.map(([value, label]) => ({ value, label }))}
            value={sort}
            onChange={(v) => setSort(v === "all" ? "best" : v)}
            locale={c.locale}
          />
        </div>
      </div>
      {quickRow}
      {chips}
      {note && <p className="text-sm font-semibold text-navy-700">{note}</p>}
      {(googlePending || (agoda && !agoda.done)) && (
        <p className="flex items-center gap-2 text-xs font-semibold text-navy-600" aria-live="polite">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />
          {t.listMoreSites}
        </p>
      )}
      {(pinHotel ? [pinHotel, ...hotels] : hotels).slice(0, limit).map((h) => {
        const d = centre && h.lat != null && h.lng != null ? km(centre, { lat: h.lat, lon: h.lng }) : null;
        const own = pinHotel ? h === pinHotel : false;
        return (
          <HotelCard
            key={h.token || h.name}
            hotel={h}
            c={c}
            pinned={own}
            distance={own && pinAt && !prefs.nearTo ? null : d}
            distanceText={fromName ? t.bkNearHotel.replace("{hotel}", fromName) : t.fromCentreShort}
            perNight={perNight}
            locale={locale}
            href={pageHref(h)}
          />
        );
      })}
      {hotels.length + (pinHotel ? 1 : 0) > limit && (
        <div ref={setTail} className="flex justify-center">
          <button type="button" onClick={() => setLimit((n) => n + 150)} className="min-h-11 rounded-xl bg-white px-5 text-sm font-extrabold text-navy-900 ring-1 ring-mist-200 hover:ring-navy-300">
            {t.moreHotels.replace("{count}", String(Math.min(limit, hotels.length)))}
          </button>
        </div>
      )}
      {hotels.length + (pinHotel ? 1 : 0) <= limit && nextToken && !extra.ended && (
        <button
          type="button"
          onClick={loadMore}
          disabled={extra.busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-extrabold text-navy-900 ring-1 ring-mist-200 transition hover:ring-navy-300 disabled:opacity-60"
        >
          {extra.busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />}
          {result?.total ? t.moreHotelsOf.replace("{count}", String(hotels.length)).replace("{total}", result.total.toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")) : t.moreHotels.replace("{count}", String(hotels.length))}
        </button>
      )}
      {extra.ended && <p className="text-center text-xs font-semibold text-navy-600">{t.moreHotelsLater}</p>}
      {mapOpen && (
        <div role="dialog" aria-modal="true" aria-label={t.mapOfHotels.replace("{city}", cityName)} className="fixed inset-0 z-[100] flex flex-col bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-mist-200 px-4 py-3">
            <p className="font-display text-base font-extrabold text-navy-950">{t.mapOfHotels.replace("{city}", cityName)}</p>
            <button type="button" autoFocus onClick={() => setMapOpen(false)} className="grid h-11 w-11 place-items-center rounded-full bg-mist-100 text-lg text-navy-900 hover:bg-mist-200" aria-label={t.closeMap}>
              ✕
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <HotelsMap
              hotels={mapHotels}
              centre={centre}
              attribution={t.mapAttribution}
              choose={t.choose}
              onChoose={(k) => {
                const h = byKey.get(k);
                if (h) rememberHotel(h);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function HotelCard({
  hotel,
  c,
  distance,
  distanceText,
  locale,
  perNight = false,
  href,
  pinned = false,
}: {
  /** The hotel's own page. */
  href: string;
  perNight?: boolean;
  hotel: HotelResult;
  c: Common;
  distance: number | null;
  /** "{km} كم من …" with the km left as {km}. */
  distanceText: string;
  locale: "ar" | "en";
  /** The hotel the traveller searched for: first, framed apart (Booking). */
  pinned?: boolean;
}) {
  const { t } = c;
  const hp = useDictionary().hotelPrefs;
  const one = cheapestStay(hotel, c.nights, c.adults + c.childrenAges.length);
  const total = one === null ? null : forRooms(one, c);
  const name = (locale === "ar" && hotel.nameAr) || hotel.name;
  const choose = () => {
    rememberHotel(hotel);
    track("hotel_select", { hotel: hotel.name, pinned: pinned ? 1 : 0 });
  };
  const nightly = perNight && c.nights > 1;
  const shownPrice = total == null ? null : nightly ? total / c.nights : total;
  const word = hotel.rating ? ratingWord(hotel.rating, t) : "";
  const kmText = distance == null ? "" : distance < 10 ? distance.toFixed(1) : String(Math.round(distance));
  const facts = keyAmenities(hotel.amenities, locale).slice(0, 3).map((k) => k.label);
  const sites = new Set(hotel.offers.map((o) => o.source)).size;
  const guests = (c.party?.adults ?? c.adults * (c.rooms ?? 1)) + (c.party?.childrenAges.length ?? c.childrenAges.length * (c.rooms ?? 1));
  const stayLine = `${nightsLabel(c.nights, t)}، ${countLabel(guests, { one: t.bkGuestOne, two: t.bkGuestTwo, few: t.bkGuestsFew, many: t.bkGuestsMany })}`;
  const sitesText = countLabel(sites, { one: t.bkSiteOne, two: t.bkSiteTwo, few: t.bkSitesFew, many: t.bkSitesMany });
  const nf = locale === "ar" ? "ar-SA-u-nu-latn" : "en-US";
  const score = hotel.rating ? (
    <span className="grid h-8 min-w-8 shrink-0 place-items-center rounded-md rounded-es-none bg-navy-700 px-1.5 text-sm font-bold text-white sm:h-10 sm:min-w-10 sm:text-base" dir="ltr">
      {hotel.rating.toFixed(1)}
    </span>
  ) : null;
  return (
    <article
      aria-label={pinned ? `${t.bkSearched}: ${name}` : undefined}
      className={`relative overflow-hidden rounded-2xl transition ${
        pinned ? "bg-navy-50 ring-2 ring-navy-500" : "bg-white ring-1 ring-mist-300 hover:shadow-[0_10px_28px_-14px_rgb(10_30_60/0.35)] hover:ring-navy-300"
      }`}
    >
      {/* Booking: the whole card opens the hotel. */}
      <Link href={href} onClick={choose} tabIndex={-1} aria-hidden="true" className="absolute inset-0 z-0" />
      {/* The content is drawn over that link: taps pass through it (owner
          8 Dec: «only the photo opens the hotel»); the photo, the name and
          the button take their own taps (pointer-events-auto). */}
      <div className="pointer-events-none relative flex gap-3 p-2.5 sm:gap-4 sm:p-3">
        <CardPhotos hotel={hotel} href={href} onOpen={choose} t={t} locale={locale} />
        <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="font-display text-[15.5px] font-extrabold leading-snug text-navy-950 sm:text-lg sm:text-navy-600">
              <Link href={href} onClick={choose} className="pointer-events-auto relative z-[1] decoration-2 underline-offset-4 hover:underline">
                <bdi>{name}</bdi>
              </Link>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Stars count={hotel.stars} className="text-xs" />
              {hotel.eco && <span className="rounded bg-sea-50 px-1.5 py-0.5 text-[10px] font-extrabold text-sea-800 ring-1 ring-sea-200">{hp.ecoBadge}</span>}
            </div>
            {hotel.rating ? (
              <p className="flex items-center gap-1.5 text-[13px] sm:hidden">
                {score}
                <span className="font-bold text-navy-950">{word}</span>
                {hotel.reviews ? <span className="text-navy-500">· {t.reviews.replace("{count}", hotel.reviews.toLocaleString(nf))}</span> : null}
              </p>
            ) : null}
            {distance != null && (
              <p className="flex items-center gap-1 text-[12.5px] text-navy-700">
                <Icon name="pin" className="h-3.5 w-3.5 shrink-0 text-navy-500" />
                <span>{distanceText.replace("{km}", kmText)}</span>
              </p>
            )}
            {facts.length > 0 && <p className="truncate text-[12.5px] text-navy-600">{facts.join(" · ")}</p>}
            {hotel.dealPct ? (
              <span className="inline-block rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                {t.dealLess.replace("{pct}", String(hotel.dealPct))}
              </span>
            ) : null}
          </div>

          <div className="mt-auto flex flex-col items-end text-end sm:mt-0 sm:w-52 sm:shrink-0 sm:border-s sm:border-mist-200 sm:ps-4">
            {hotel.rating ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span>
                  <span className="block text-sm font-extrabold text-navy-950">{word}</span>
                  {hotel.reviews ? <span className="block text-[11px] text-navy-500">{t.reviews.replace("{count}", hotel.reviews.toLocaleString(nf))}</span> : null}
                </span>
                {score}
              </div>
            ) : null}
            {hotel.locationRating ? <p className="mt-1 hidden text-xs text-navy-600 sm:block">{hp.locationScore.replace("{r}", hotel.locationRating.toFixed(1))}</p> : null}
            {shownPrice != null ? (
              <div className="mt-2 sm:mt-auto">
                <p className="text-[11.5px] text-navy-500">{nightly ? t.lowestNight : stayLine}</p>
                <p className="font-display text-xl font-black leading-tight text-navy-950 sm:text-2xl">{money(shownPrice, locale)}</p>
                <p className="text-[11px] text-navy-500">
                  {hotel.beforeTax ? t.bkBeforeTax : t.bkTaxes}
                  {sites > 1 ? ` · ${t.bkCheapestOf.replace("{sites}", sitesText)}` : ""}
                </p>
                {c.budget > 0 && total != null && (
                  <p className={`text-[11px] font-bold ${total > c.budget ? "text-rose-700" : "text-emerald-700"}`}>
                    {total > c.budget ? t.overBudget.replace("{amount}", money(total - c.budget, locale)) : `✓ ${t.withinBudget}`}
                  </p>
                )}
              </div>
            ) : null}
            <Link
              href={href}
              onClick={choose}
              className="pointer-events-auto relative z-[1] mt-2 hidden min-h-10 w-full items-center justify-center gap-1 rounded-lg bg-sun-500 px-4 text-sm font-extrabold text-white transition hover:bg-sun-600 sm:inline-flex"
            >
              {t.bkSeePrices}
              <span aria-hidden="true">{locale === "ar" ? "‹" : "›"}</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * The card's photo (Booking): one photo beside the hotel on phones, a tap
 * opens its page; wider screens step through the photos with arrows.
 */
function CardPhotos({ hotel, href, onOpen, t, locale }: { hotel: HotelResult; href: string; onOpen: () => void; t: Common["t"]; locale: "ar" | "en" }) {
  const imgs = hotel.images;
  const [i, setI] = useState(0);
  const box = "pointer-events-auto relative z-[1] w-[118px] shrink-0 self-stretch overflow-hidden rounded-xl bg-mist-100 min-h-[170px] sm:w-[200px] sm:min-h-[200px] lg:w-[220px]";
  const fav = (
    <span className="absolute start-1.5 top-1.5 z-[1]">
      <FavButton locale={locale} fav={{ type: "hotel", name: hotel.name, area: "", label: hotel.nameAr || undefined }} />
    </span>
  );
  if (!imgs.length) return <div className={`${box} bg-gradient-to-br from-navy-700 to-navy-950`}>{fav}</div>;
  const n = imgs.length;
  const go = (d: number) => setI((v) => (v + d + n) % n);
  return (
    <div className={`group ${box}`}>
      <Link href={href} onClick={onOpen} tabIndex={-1} aria-hidden="true" className="absolute inset-0">
        <Photo key={i} src={imgs[i].full || imgs[i].thumb} alt="" className="h-full w-full" />
      </Link>
      {fav}
      {n > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label={t.prevPhoto} className="absolute start-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-lg font-bold text-navy-900 shadow opacity-0 transition group-hover:opacity-100 sm:grid">
            <span aria-hidden="true" className="rtl:rotate-180">‹</span>
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t.nextPhoto} className="absolute end-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-lg font-bold text-navy-900 shadow opacity-0 transition group-hover:opacity-100 sm:grid">
            <span aria-hidden="true" className="rtl:rotate-180">›</span>
          </button>
        </>
      )}
    </div>
  );
}
