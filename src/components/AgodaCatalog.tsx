"use client";

import { useEffect, useMemo, useState } from "react";
import { useDictionary } from "@/lib/dict/context";
import ScrollRow from "@/components/ui/ScrollRow";

/**
 * Every Agoda hotel of the city (Agoda Partners, direct): our copy of Agoda's
 * hotel file for the list, photos and details; Agoda's live rate for the page
 * shown. 30 at a time with «show more», searchable by Arabic or English name.
 * The price is per night BEFORE taxes and fees, as agoda.com shows it, and is
 * labelled so; the button says «عرض السعر», never «احجز».
 */

interface AgodaCard {
  id: number;
  name: string;
  nameAr: string | null;
  stars: number | null;
  rating: number | null;
  reviews: number;
  lat: number;
  lng: number;
  photo: string;
  type: string;
  km: number | null;
  shard: number;
  perNight: number | null;
  crossedOut: number | null;
  breakfast: boolean;
  room: string | null;
  url: string;
}
interface AgodaPage {
  total: number;
  matching: number;
  page: number;
  pageSize: number;
  ratesOk: boolean;
  hotels: AgodaCard[];
}
interface AgodaInfo {
  photos: string[];
  address: string;
  addressAr: string;
  overview: string;
  overviewAr: string;
  checkIn: string;
  checkOut: string;
  rooms: number | null;
}

const fmt = (n: number, locale: "ar" | "en") => `⁨${Math.round(n).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} SAR⁩`;

export default function AgodaCatalog({
  citySlug,
  agodaCityId,
  cityName,
  checkIn,
  checkOut,
  adults,
  childrenAges,
  rooms,
  minStars = 0,
  locale,
  lead = false,
  onFirstPage,
  compare,
}: {
  /** One of our cities… */
  citySlug?: string;
  /** …or one of Agoda's (a place we don't cover yet). */
  agodaCityId?: number;
  cityName: string;
  checkIn: string;
  checkOut: string;
  /** One room's share (what the rate is asked for). */
  adults: number;
  childrenAges: number[];
  rooms: number;
  /** The search form's «stars» filter. */
  minStars?: number;
  locale: "ar" | "en";
  /** The list leads the page (no top margin). */
  lead?: boolean;
  /** First page answered: whether any hotel has a live price (else the page asks Google). */
  onFirstPage?: (priced: boolean) => void;
  /** Link to a hotel's «price on every site» page (English name, shown name). */
  compare?: (name: string, label: string) => string;
}) {
  const t = useDictionary().hotelResults;
  const [query, setQuery] = useState("");
  const [typed, setTyped] = useState("");
  const [sort, setSort] = useState<"popular" | "rating" | "stars" | "near">("popular");
  // 0 = the city itself; else everything within that many km (countryside, resorts).
  const [radius, setRadius] = useState(0);
  // One search = city, dates, party, name and sort; its pages accumulate.
  const base = useMemo(() => {
    const p = new URLSearchParams({ checkIn, checkOut, adults: String(adults), rooms: String(rooms), sort });
    if (citySlug) p.set("city", citySlug);
    else if (agodaCityId) p.set("cid", String(agodaCityId));
    if (radius) p.set("radius", String(radius));
    if (minStars) p.set("minStars", String(minStars));
    if (childrenAges.length) p.set("childrenAges", childrenAges.join(","));
    if (query) p.set("q", query);
    return `/api/agoda-hotels?${p.toString()}`;
  }, [citySlug, agodaCityId, checkIn, checkOut, adults, rooms, childrenAges, query, sort, radius, minStars]);
  const [state, setState] = useState<{ base: string; pages: AgodaPage[]; gone: boolean; busy: boolean }>({ base: "", pages: [], gone: false, busy: false });

  // Debounced name search.
  useEffect(() => {
    const id = setTimeout(() => setQuery(typed.trim()), 350);
    return () => clearTimeout(id);
  }, [typed]);

  useEffect(() => {
    let live = true;
    fetch(`${base}&page=0`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { result?: AgodaPage | null } | null) => {
        if (!live) return;
        setState({ base, pages: b?.result ? [b.result] : [], gone: !b?.result, busy: false });
        onFirstPage?.(Boolean(b?.result?.hotels.some((h) => h.perNight != null)));
      })
      .catch(() => {
        if (!live) return;
        setState({ base, pages: [], gone: true, busy: false });
        onFirstPage?.(false);
      });
    return () => {
      live = false;
    };
  }, [base, onFirstPage]);

  const current = state.base === base ? state : null;
  const loading = !current || current.busy;
  const more = async (page: number) => {
    setState((s) => ({ ...s, busy: true }));
    try {
      const b = (await fetch(`${base}&page=${page}`).then((r) => r.json())) as { result?: AgodaPage | null };
      setState((s) => (s.base === base && b.result ? { ...s, pages: [...s.pages, b.result], busy: false } : { ...s, busy: false }));
    } catch {
      setState((s) => ({ ...s, busy: false }));
    }
  };

  const gone = current?.gone ?? false;
  const pages = current?.pages ?? state.pages;
  if (gone) return null;
  const first = pages[0];
  const last = pages[pages.length - 1];
  const shown = pages.flatMap((p) => p.hotels);
  const left = last ? last.matching - (last.page + 1) * last.pageSize : 0;

  return (
    <section className={lead ? "" : "mt-10"} aria-labelledby="agoda-all">
      <h2 id="agoda-all" className="font-display text-xl font-extrabold text-navy-950">
        {radius ? t.agodaTitleAround.replace("{n}", String(radius)).replace("{city}", cityName) : t.agodaTitle.replace("{city}", cityName)}
      </h2>
      {first && (
        <p className="mt-1 text-sm text-navy-600">{t.agodaSub.replace("{n}", first.total.toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US"))}</p>
      )}
      <p className="mt-3 text-xs font-bold text-navy-700">{t.agodaAround}</p>
      <ScrollRow className="mt-1 flex gap-2 pb-1" aria-label={t.agodaAround}>
        {[0, 10, 25, 50, 100].map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={radius === r}
            onClick={() => {
              setRadius(r);
              if (!r && sort === "near") setSort("popular");
            }}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-bold ${radius === r ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-800 hover:bg-navy-50"}`}
          >
            {r ? t.agodaWithin.replace("{n}", String(r)) : t.agodaInCity}
          </button>
        ))}
      </ScrollRow>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={t.agodaSearch}
          aria-label={t.agodaSearch}
          className="min-h-11 flex-1 rounded-xl border border-navy-200 bg-white px-4 text-sm text-navy-950 outline-none focus:border-navy-500"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label={t.agodaSortPopular}
          className="min-h-11 rounded-xl border border-navy-200 bg-white px-3 text-sm font-bold text-navy-900"
        >
          <option value="popular">{t.agodaSortPopular}</option>
          <option value="rating">{t.agodaSortRating}</option>
          <option value="stars">{t.agodaSortStars}</option>
          {radius > 0 && <option value="near">{t.agodaSortNear}</option>}
        </select>
      </div>
      {first && !first.ratesOk && <p className="mt-3 rounded-xl bg-sun-50 px-4 py-2 text-sm text-navy-800">{t.agodaRatesDown}</p>}
      {first && first.matching === 0 && <p className="mt-4 text-sm text-navy-600">{t.agodaNone}</p>}
      <ul className="mt-4 grid gap-3">
        {shown.map((h) => (
          <AgodaRow key={h.id} h={h} citySlug={citySlug ?? ""} locale={locale} t={t} compare={compare} />
        ))}
      </ul>
      {loading && <p className="mt-3 text-center text-sm text-navy-600">{t.agodaLoading}</p>}
      {!loading && last && left > 0 && (
        <button
          type="button"
          onClick={() => void more(last.page + 1)}
          className="mx-auto mt-4 flex min-h-11 items-center rounded-xl bg-navy-900 px-6 text-sm font-extrabold text-white hover:bg-navy-800"
        >
          {t.agodaMore.replace("{n}", left.toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US"))}
        </button>
      )}
    </section>
  );
}

type T = ReturnType<typeof useDictionary>["hotelResults"];

function AgodaRow({ h, citySlug, locale, t, compare }: { h: AgodaCard; citySlug: string; locale: "ar" | "en"; t: T; compare?: (name: string, label: string) => string }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<AgodaInfo | null>(null);
  const name = locale === "ar" && h.nameAr ? h.nameAr : h.name;
  const other = locale === "ar" && h.nameAr && h.nameAr !== h.name ? h.name : null;
  const map = `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}`;

  const toggle = async () => {
    setOpen((o) => !o);
    if (info) return;
    try {
      const p = new URLSearchParams({ id: String(h.id) });
      if (h.shard >= 0 && citySlug) {
        p.set("city", citySlug);
        p.set("shard", String(h.shard));
      }
      const res = await fetch(`/api/agoda-hotel?${p.toString()}`);
      const json = (await res.json()) as { result?: AgodaInfo | null };
      if (json.result) setInfo(json.result);
    } catch {
      /* details stay closed-empty; the Agoda button still works */
    }
  };

  return (
    <li className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm">
      <div className="flex gap-3 p-3">
        {h.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- Agoda's hotel photo CDN, sized by the browser
          <img src={h.photo} alt={name} loading="lazy" className="h-28 w-28 shrink-0 rounded-xl object-cover sm:h-32 sm:w-44" />
        ) : (
          <div className="h-28 w-28 shrink-0 rounded-xl bg-navy-50 sm:h-32 sm:w-44" />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="font-extrabold leading-snug text-navy-950">{name}</h3>
          {other && <p className="truncate text-xs text-navy-500" dir="ltr">{other}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-700">
            {h.stars ? <span className="text-sun-500" aria-label={`${h.stars}★`}>{"★".repeat(Math.round(h.stars))}</span> : null}
            {h.rating ? (
              <span className="rounded-md bg-navy-900 px-1.5 py-0.5 font-bold text-white">{h.rating.toFixed(1)}</span>
            ) : null}
            {h.reviews ? <span>{t.agodaReviews.replace("{n}", h.reviews.toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US"))}</span> : null}
            {h.type && <span className="text-navy-500">{h.type}</span>}
            {h.km !== null && h.km !== undefined && (
              <span className="text-navy-500">📍 {t.agodaKm.replace("{n}", h.km.toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US"))}</span>
            )}
          </div>
          <div className="mt-2">
            {h.perNight !== null ? (
              <p className="text-sm">
                {h.crossedOut && <s className="me-1 text-xs text-navy-400">{fmt(h.crossedOut, locale)}</s>}
                <strong className="text-lg font-extrabold text-navy-950">{fmt(h.perNight, locale)}</strong>{" "}
                <span className="text-xs text-navy-600">{t.agodaPerNight}</span>
                {h.breakfast && <span className="ms-2 text-xs font-bold text-emerald-700">{t.agodaBreakfast}</span>}
              </p>
            ) : (
              <p className="text-xs text-navy-500">{t.agodaNoRoom}</p>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-navy-50 px-3 py-2">
        <a
          href={h.url}
          target="_blank"
          rel="noopener nofollow sponsored"
          className="inline-flex min-h-11 items-center rounded-xl bg-sun-400 px-4 text-sm font-extrabold text-navy-950 hover:bg-sun-300"
        >
          {h.perNight !== null ? t.agodaView : t.agodaCheck}
        </a>
        {/* The same hotel's price on every site that sells it (one more
            search, only when asked): the traveller compares, not one site. */}
        {compare && (
          <a href={compare(h.name, name)} className="inline-flex min-h-11 items-center rounded-xl bg-navy-900 px-4 text-sm font-extrabold text-white hover:bg-navy-800">
            {t.agodaCompare}
          </a>
        )}
        <button type="button" onClick={() => void toggle()} aria-expanded={open} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-navy-800 hover:bg-navy-50">
          {open ? t.agodaHide : t.agodaDetails}
        </button>
        <a href={map} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-navy-800 hover:bg-navy-50">
          📍 {t.agodaMap}
        </a>
      </div>
      {open && info && (
        <div className="border-t border-navy-50 p-3 text-sm text-navy-800">
          {(h.photo || info.photos.length > 0) && (
            <ScrollRow className="flex gap-2 pb-2">
              {[...(h.photo ? [h.photo.replace("?s=400x300", "?s=1024x768")] : []), ...info.photos].filter((v, i, a) => a.indexOf(v) === i).map((src) => (
                // eslint-disable-next-line @next/next/no-img-element -- Agoda's hotel photo CDN
                <img key={src} src={src} alt={name} loading="lazy" className="h-40 w-60 shrink-0 rounded-xl object-cover" />
              ))}
            </ScrollRow>
          )}
          {(locale === "ar" ? info.addressAr || info.address : info.address) && (
            <p className="mt-1 text-navy-700">📍 {locale === "ar" ? info.addressAr || info.address : info.address}</p>
          )}
          {(info.checkIn || info.checkOut) && (
            <p className="mt-1 text-navy-700">{t.agodaInOut.replace("{in}", info.checkIn || "—").replace("{out}", info.checkOut || "—")}</p>
          )}
          {info.rooms ? <p className="mt-1 text-navy-700">{t.agodaRooms.replace("{n}", String(info.rooms))}</p> : null}
          {(locale === "ar" ? info.overviewAr || info.overview : info.overview) && (
            <p className="mt-2 leading-relaxed" dir={locale === "ar" && info.overviewAr ? "rtl" : "auto"}>
              {locale === "ar" ? info.overviewAr || info.overview : info.overview}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

const TWIN_SKIP = new Set(["hotel", "hotels", "the", "and", "inn", "suites", "apartments", "resort", "residence", "al"]);
const kmApart = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

/**
 * A hotel searched for by name: its card from Agoda (live rate, Agoda
 * button) at the top of the page. Google's list can miss the hotel or come
 * without its price (Lafif Al-Khaldia, Madinah, 29 Nov) while Agoda has
 * both. Up to three matches (Agoda lists some hotels twice under two
 * spellings, one often without an Arabic name); nothing is shown when Agoda has none.
 */
export function AgodaPinned({
  name,
  citySlug,
  checkIn,
  checkOut,
  adults,
  childrenAges,
  rooms,
  locale,
  onFound,
  compare,
}: {
  name: string;
  citySlug: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  rooms: number;
  locale: "ar" | "en";
  onFound?: (found: boolean) => void;
  compare?: (name: string, label: string) => string;
}) {
  const t = useDictionary().hotelResults;
  const url = useMemo(() => {
    const p = new URLSearchParams({
      city: citySlug,
      checkIn,
      checkOut,
      adults: String(adults),
      rooms: String(rooms),
      sort: "popular",
      q: name,
      page: "0",
    });
    if (childrenAges.length) p.set("childrenAges", childrenAges.join(","));
    return `/api/agoda-hotels?${p.toString()}`;
  }, [name, citySlug, checkIn, checkOut, adults, childrenAges, rooms]);
  const [got, setGot] = useState<{ url: string; hotels: AgodaCard[] } | null>(
    null,
  );

  useEffect(() => {
    let live = true;
    const page = (u: string) =>
      fetch(u)
        .then((r) => (r.ok ? r.json() : null))
        .then((b: { result?: AgodaPage | null } | null) => b?.result?.hotels ?? [])
        .catch(() => [] as AgodaCard[]);
    void (async () => {
      const hits = await page(url);
      // Agoda lists some hotels twice, the second often with an English name
      // only («Lafif Hotel Al-Khaldia» + «Lafif Hotel Al-Khaldya», 230 m
      // apart), so an Arabic search finds one. Twins = the same first
      // distinctive English word within 1 km of the first match.
      const top = hits[0];
      const word = top?.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .find((w) => w.length > 2 && !TWIN_SKIP.has(w));
      let twins: AgodaCard[] = [];
      if (top && word) {
        const u = new URL(url, "https://x");
        u.searchParams.set("q", word);
        twins = (await page(`${u.pathname}${u.search}`)).filter(
          (h) => !hits.some((x) => x.id === h.id) && kmApart(h, top) <= 1,
        );
      }
      if (!live) return;
      // Priced first; at most three.
      const hs = [...hits.slice(0, 2), ...twins]
        .sort((a, c) => Number(c.perNight != null) - Number(a.perNight != null))
        .slice(0, 3);
      setGot({ url, hotels: hs });
      onFound?.(hs.some((h) => h.perNight != null));
    })();
    return () => {
      live = false;
    };
  }, [url, onFound]);

  const hotels = got?.url === url ? got.hotels : [];
  if (!hotels.length) return null;
  return (
    <section
      aria-label={t.agodaPinned}
      className="mb-6 rounded-2xl bg-navy-50 p-3 ring-2 ring-navy-500"
    >
      <p className="px-1 pb-2 text-[11px] font-extrabold text-navy-600">
        {t.agodaPinned}
      </p>
      <ul className="grid gap-3">
        {hotels.map((h) => (
          <AgodaRow
            key={h.id}
            h={h}
            citySlug={citySlug}
            locale={locale}
            t={t}
            compare={compare}
          />
        ))}
      </ul>
    </section>
  );
}
