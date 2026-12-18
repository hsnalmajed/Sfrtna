"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDictionary } from "@/lib/dict/context";
import ScrollRow from "@/components/ui/ScrollRow";
import { usePriceMode } from "@/lib/priceMode";
import { ScoreBadge, rememberHotel } from "@/components/HotelPrices";
import { agodaScore } from "@/lib/hotelScore";
import { normalizeSearch } from "@/lib/search";
import { agodaGoUrl } from "@/lib/affiliateLinks";
import { fits } from "@/lib/budgetStrict";
import { useResultParams } from "@/lib/resultParams";
import type { HotelResult } from "@/lib/providers/serpapi";

/**
 * EVERY Agoda hotel of the city, EVERY one asked for its live rate (owner
 * 3 Dec «everything, priced, no cap»): the whole list in one answer
 * (/api/agoda-hotels?all=1), then Agoda's rate for all of them, 150 at a
 * time (/api/agoda-rates), most-reviewed first. Sorted by price by default;
 * a hotel with no room for these dates is never dropped, it goes last.
 * Cards are drawn as the traveller scrolls (no «show more» wall).
 * The price is per night BEFORE taxes and fees, as agoda.com shows it.
 *
 * Bug 3 Dec (owner: «لفيف الخالدية» missing, Madinah): only the 30 most
 * reviewed hotels were priced and shown; a new hotel with 8 reviews sat on
 * page 20+ behind hundreds of unpriced ones.
 */

export interface AgodaCard {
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
  perNight: number | null;
  crossedOut: number | null;
  breakfast: boolean;
  room: string | null;
  url: string;
}
type Row = [number, string, string, number, number, number, number, number, string, string, number | null];
interface AllAnswer {
  total: number;
  matching: number;
  photoBase: string;
  rows: Row[];
  landing: string;
}
type Rate = [number, number, number, number, string, string?];
/** Agoda's city search: [id, name, stars, score/10, reviews, photo URL, perNight, crossedOut|0, breakfast]. */
type Swept = [number, string, number, number, number, string, number, number, number, string?];

const fmt = (n: number, locale: "ar" | "en") => `⁨${Math.round(n).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} SAR⁩`;
const popular = (h: { rating: number | null; reviews: number }) => (h.reviews > 0 ? (h.rating || 6) * Math.log10(h.reviews + 1) : 0);
// Hotels per rate call: fewer calls keep a busy page under the per-visitor limit.
const PART = 300;
const NO_SWEEP: { base: string; hotels: Swept[]; done: boolean } = { base: "", hotels: [], done: false };
const STEP = 40;
const GENERIC = new Set(["فندق", "hotel", "هوتيل", "the"].map((w) => normalizeSearch(w)));
const words = (q: string) => {
  const all = normalizeSearch(q).split(" ").filter(Boolean);
  const named = all.filter((w) => !GENERIC.has(w));
  return named.length ? named : all;
};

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
  exclude,
  pinName,
  maxPerNight = 0,
}: {
  /** With a budget: only hotels priced at or under this a night a room (0 = no budget). */
  maxPerNight?: number;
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
  /** Every rate answered: whether any hotel has a live price. */
  onFirstPage?: (priced: boolean) => void;
  /** Link to a hotel's «price on every site» page (English name, shown name). */
  compare?: (name: string, label: string, agodaId?: number) => string;
  /** Agoda ids already shown in the list above (every site's prices): not repeated. */
  exclude?: ReadonlySet<number>;
  /** A hotel searched for by name: its matches lead this list. */
  pinName?: string;
}) {
  const t = useDictionary().hotelResults;
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"price" | "popular" | "rating" | "stars" | "near">("price");
  // 0 = the city itself; else everything within that many km (countryside, resorts).
  const [radius, setRadius] = useState(0);

  const { base, all, r, swept, gone } = useAgodaCity({ citySlug, agodaCityId, checkIn, checkOut, adults, childrenAges, rooms, radius, onFirstPage });
  // Cards drawn so far, per search (a new city/date starts again at STEP).
  const [lim, setLim] = useState<{ base: string; n: number }>({ base: "", n: STEP });
  const limit = lim.base === base ? lim.n : STEP;
  const setLimit = useCallback(
    (f: number | ((n: number) => number)) =>
      setLim((l) => {
        const cur = l.base === base ? l.n : STEP;
        return { base, n: typeof f === "function" ? f(cur) : f };
      }),
    [base],
  );

  // Debounced name search (on the list we hold: no new request).
  useEffect(() => {
    const id = setTimeout(() => setQuery(typed.trim()), 250);
    return () => clearTimeout(id);
  }, [typed]);


  const mode = usePriceMode();

  const cards = useMemo(() => {
    const ws = query ? words(query) : [];
    const out = agodaCityCards(all, r?.got, swept.hotels).filter((h) => {
      if (exclude?.has(h.id)) return false;
      if (minStars && !((h.stars ?? 0) >= minStars)) return false;
      // Strict (owner, 8 Dec): with a budget, nothing over it and nothing unpriced.
      if (maxPerNight > 0 && !fits(h.perNight, maxPerNight)) return false;
      if (!ws.length) return true;
      const hay = `${normalizeSearch(h.name)} ${normalizeSearch(h.nameAr ?? "")}`;
      return ws.every((w) => hay.includes(w));
    });
    const pin = pinName ? words(pinName) : [];
    const pinned = (h: AgodaCard) => {
      if (!pin.length) return 0;
      const hay = `${normalizeSearch(h.name)} ${normalizeSearch(h.nameAr ?? "")}`;
      return pin.every((w) => hay.includes(w)) ? 1 : 0;
    };
    const priced = (h: AgodaCard) => (h.perNight != null ? 1 : 0);
    const by: Record<typeof sort, (a: AgodaCard, b: AgodaCard) => number> = {
      price: (a, b) => (a.perNight ?? 0) - (b.perNight ?? 0) || popular(b) - popular(a),
      popular: (a, b) => popular(b) - popular(a),
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews,
      stars: (a, b) => (b.stars ?? 0) - (a.stars ?? 0) || popular(b) - popular(a),
      near: (a, b) => (a.km ?? 0) - (b.km ?? 0),
    };
    // The searched hotel first; then hotels with a price; a hotel with no
    // room for these dates last, never dropped.
    return out.sort((a, b) => pinned(b) - pinned(a) || priced(b) - priced(a) || by[sort](a, b));
  }, [all, r, swept, query, minStars, exclude, pinName, sort, maxPerNight]);

  // Draw more cards as the traveller nears the end (nothing hidden behind a
  // button). A state ref: the marker appears only once every price is in.
  const [tail, setTail] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!tail) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setLimit((n) => n + STEP), { rootMargin: "1200px 0px" });
    io.observe(tail);
    return () => io.disconnect();
  }, [tail, limit, setLimit]);

  if (gone) return null;
  const done = r?.done ?? false;
  const nf = locale === "ar" ? "ar-SA-u-nu-latn" : "en-US";
  const pricedCount = cards.filter((h) => h.perNight != null).length;
  // The whole stay (owner's choice at the top): nights × rooms, as the list above.
  const nights = Math.max(1, Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000) || 1);
  const stay = mode === "stay" && nights > 1 ? { nights, rooms: Math.max(1, rooms) } : null;
  const shown = done ? cards.slice(0, limit) : [];

  return (
    <section className={lead ? "" : "mt-10"} aria-labelledby="agoda-all" data-agoda-total={all?.matching ?? ""} data-agoda-priced={done ? pricedCount : ""}>
      <h2 id="agoda-all" className="font-display text-xl font-extrabold text-navy-950">
        {radius ? t.agodaTitleAround.replace("{n}", String(radius)).replace("{city}", cityName) : t.agodaTitle.replace("{city}", cityName)}
      </h2>
      {all && (
        <p className="mt-1 text-sm text-navy-600">
          {t.agodaSub.replace("{n}", cards.length.toLocaleString(nf))}
          {done && pricedCount > 0 && <> · <strong className="text-navy-800">{t.agodaPriced.replace("{p}", pricedCount.toLocaleString(nf))}</strong></>}
        </p>
      )}
      <p className="mt-3 text-xs font-bold text-navy-700">{t.agodaAround}</p>
      <ScrollRow className="mt-1 flex gap-2 pb-1" aria-label={t.agodaAround}>
        {[0, 10, 25, 50, 100].map((km) => (
          <button
            key={km}
            type="button"
            aria-pressed={radius === km}
            onClick={() => {
              setRadius(km);
              if (!km && sort === "near") setSort("price");
            }}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-bold ${radius === km ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-800 hover:bg-navy-50"}`}
          >
            {km ? t.agodaWithin.replace("{n}", String(km)) : t.agodaInCity}
          </button>
        ))}
      </ScrollRow>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setLimit(STEP);
          }}
          placeholder={t.agodaSearch}
          aria-label={t.agodaSearch}
          className="min-h-11 flex-1 rounded-xl border border-navy-200 bg-white px-4 text-sm text-navy-950 outline-none focus:border-navy-500"
        />
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as typeof sort);
            setLimit(STEP);
          }}
          aria-label={t.agodaSortPrice}
          className="min-h-11 rounded-xl border border-navy-200 bg-white px-3 text-sm font-bold text-navy-900"
        >
          <option value="price">{t.agodaSortPrice}</option>
          <option value="popular">{t.agodaSortPopular}</option>
          <option value="rating">{t.agodaSortRating}</option>
          <option value="stars">{t.agodaSortStars}</option>
          {radius > 0 && <option value="near">{t.agodaSortNear}</option>}
        </select>
      </div>
      {done && r && !r.ok && <p className="mt-3 rounded-xl bg-sun-50 px-4 py-2 text-sm text-navy-800">{t.agodaRatesDown}</p>}
      {done && all && cards.length === 0 && <p className="mt-4 text-sm text-navy-600">{t.agodaNone}</p>}
      <ul className="mt-4 grid gap-3">
        {shown.map((h) => (
          <AgodaRow key={h.id} h={h} locale={locale} t={t} compare={compare} stay={stay} />
        ))}
      </ul>
      {!done && (
        <p className="mt-3 text-center text-sm text-navy-600" aria-live="polite">
          {all && r ? t.agodaProgress.replace("{d}", r.asked.toLocaleString(nf)).replace("{n}", all.rows.length.toLocaleString(nf)) : t.agodaLoading}
        </p>
      )}
      {done && shown.length < cards.length && (
        <div ref={setTail} className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setLimit((n) => n + STEP * 5)}
            className="flex min-h-11 items-center rounded-xl bg-navy-900 px-6 text-sm font-extrabold text-white hover:bg-navy-800"
          >
            {t.agodaMore.replace("{n}", (cards.length - shown.length).toLocaleString(nf))}
          </button>
        </div>
      )}
    </section>
  );
}


/**
 * Agoda's whole city for these dates: every hotel (our copy of Agoda's file),
 * Agoda's live rate for EVERY one (150 a call, most reviewed first), and
 * Agoda's own city search (hotels the file lacks). Shared by the merged hotel
 * list (HotelList) and AgodaCatalog.
 */
export function useAgodaCity({
  citySlug,
  agodaCityId,
  checkIn,
  checkOut,
  adults,
  childrenAges,
  rooms,
  radius = 0,
  onFirstPage,
  off = false,
}: {
  citySlug?: string;
  agodaCityId?: number;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  rooms: number;
  radius?: number;
  onFirstPage?: (priced: boolean) => void;
  /** Ask nothing (no city to ask for). */
  off?: boolean;
}) {
  const base = useMemo(() => {
    if (off || (!citySlug && !agodaCityId)) return "";
    const p = new URLSearchParams({ checkIn, checkOut, adults: String(adults), rooms: String(rooms), all: "1" });
    if (citySlug) p.set("city", citySlug);
    else if (agodaCityId) p.set("cid", String(agodaCityId));
    if (radius) p.set("radius", String(radius));
    if (childrenAges.length) p.set("childrenAges", childrenAges.join(","));
    return `/api/agoda-hotels?${p.toString()}`;
  }, [off, citySlug, agodaCityId, checkIn, checkOut, adults, rooms, childrenAges, radius]);

  const [list, setList] = useState<{ base: string; all: AllAnswer | null; gone: boolean } | null>(null);
  const [rates, setRates] = useState<{ base: string; got: Map<number, Rate>; asked: number; done: boolean; ok: boolean }>({
    base: "",
    got: new Map(),
    asked: 0,
    done: false,
    ok: true,
  });
  const [swept, setSwept] = useState<{ base: string; hotels: Swept[]; done: boolean }>({ base: "", hotels: [], done: false });

  // The whole list, then every hotel's rate, most reviewed first.
  const onDone = useRef(onFirstPage);
  useEffect(() => {
    onDone.current = onFirstPage;
  }, [onFirstPage]);
  useEffect(() => {
    let live = true;
    if (!base) return;
    void (async () => {
      const b = (await fetch(base)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)) as { result?: AllAnswer | null } | null;
      if (!live) return;
      const all = b?.result ?? null;
      setList({ base, all, gone: !all });
      // Agoda's own city search, side by side: every hotel it sells for these
      // dates, those missing from our copy of its file included.
      setSwept({ base, hotels: [], done: false });
      const sq = new URLSearchParams({ checkIn, checkOut, adults: String(adults) });
      if (citySlug) sq.set("city", citySlug);
      else if (agodaCityId) sq.set("cid", String(agodaCityId));
      if (childrenAges.length) sq.set("childrenAges", childrenAges.join(","));
      const sweep =
        radius > 0
          ? Promise.resolve()
          : fetch(`/api/agoda-sweep?${sq.toString()}`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
              .then((j: { hotels?: Swept[] } | null) => {
                if (live) setSwept({ base, hotels: j?.hotels ?? [], done: true });
              });
      if (!all) {
        onDone.current?.(false);
        return;
      }
      const ids = [...all.rows].sort((a, c) => popular({ rating: c[4], reviews: c[5] }) - popular({ rating: a[4], reviews: a[5] })).map((r) => r[0]);
      const parts: number[][] = [];
      for (let i = 0; i < ids.length; i += PART) parts.push(ids.slice(i, i + PART));
      const got = new Map<number, Rate>();
      let asked = 0;
      let ok = false;
      setRates({ base, got, asked: 0, done: !parts.length, ok: true });
      const q = new URLSearchParams({ checkIn, checkOut, adults: String(adults) });
      if (childrenAges.length) q.set("childrenAges", childrenAges.join(","));
      // Which city these hotels are in: the control centre counts Agoda's
      // priced hotels per city (src/lib/supply.ts); the rates are the same.
      if (citySlug) q.set("city", citySlug);
      const ask = async (part: number[]) => {
        for (let attempt = 0; attempt < 3 && live; attempt++) {
          const r = await fetch(`/api/agoda-rates?${q.toString()}&ids=${part.join(",")}`).catch(() => null);
          if (r?.status === 429) {
            await new Promise((res) => setTimeout(res, 4000));
            continue;
          }
          const j = (r?.ok ? await r.json().catch(() => null) : null) as { ok: boolean; rates: Rate[] } | null;
          if (j) {
            ok ||= j.ok;
            for (const x of j.rates) got.set(x[0], x);
            return;
          }
        }
      };
      let next = 0;
      const worker = async () => {
        while (live && next < parts.length) {
          const part = parts[next++];
          await ask(part);
          asked += part.length;
          if (live) setRates({ base, got: new Map(got), asked, done: false, ok: true });
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, parts.length) }, worker));
      await sweep;
      if (!live) return;
      setRates({ base, got: new Map(got), asked: ids.length, done: true, ok });
      setSwept((s) => (s.base === base ? { ...s, done: true } : s));
      onDone.current?.(got.size > 0);
    })();
    return () => {
      live = false;
    };
    // childrenAges/adults/dates are inside `base`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);
  const current = list?.base === base ? list : null;
  const r = rates.base === base ? rates : null;
  return {
    base,
    all: current?.all ?? null,
    r,
    swept: swept.base === base ? swept : NO_SWEEP,
    gone: current?.gone ?? false,
    done: r?.done ?? false,
  };
}

/** The city's Agoda hotels that have a live rate, for the main list (HotelList `agoda`). */
export function useAgodaForList(
  opts: Parameters<typeof useAgodaCity>[0] & { minStars?: number; maxPerNight?: number },
): { cards: AgodaCard[]; every: AgodaCard[]; done: boolean; asked: number; total: number } {
  const { minStars = 0, maxPerNight = 0, ...rest } = opts;
  const { all, r, swept, base, gone, done } = useAgodaCity(rest);
  const hotels = swept.hotels;
  // Every hotel of the city, priced or not (the searched hotel is found here
  // even when no site has a room for these dates).
  const every = useMemo(() => agodaCityCards(all, r?.got, hotels), [all, r, hotels]);
  const cards = useMemo(
    () =>
      every.filter(
        (h) => h.perNight != null && (!minStars || (h.stars ?? 0) >= minStars) && (!maxPerNight || h.perNight <= maxPerNight),
      ),
    [every, minStars, maxPerNight],
  );
  return { cards, every, done: !base || gone || done, asked: r?.asked ?? 0, total: all?.rows.length ?? 0 };
}

/** Every Agoda hotel of the city as cards (rate from the hotel-id ask, else Agoda's city search). */
export function agodaCityCards(all: AllAnswer | null, got: Map<number, Rate> | undefined, swept: Swept[]): AgodaCard[] {
  if (!all) return [];
  const sw = new Map(swept.map((h) => [h[0], h]));
  // Agoda's own link for the hotel and dates when its rate came with one (its
  // page), else our search link for it.
  const landing = (id: number, own?: string) =>
    agodaGoUrl(own && own.startsWith("https://www.agoda.com/") ? own : all.landing.replace("hid=0", `hid=${id}`));
  const out: AgodaCard[] = [];
  for (const x of all.rows) {
    const s = sw.get(x[0]);
    sw.delete(x[0]);
    const rate: Rate | undefined = got?.get(x[0]) ?? (s ? [s[0], s[6], s[7], s[8], "", s[9]] : undefined);
    out.push({
      id: x[0],
      name: x[1],
      nameAr: x[2] || null,
      stars: x[3] || null,
      rating: x[4] || null,
      reviews: x[5] || 0,
      lat: x[6],
      lng: x[7],
      photo: x[8] ? `${all.photoBase}${x[8]}?s=400x300` : "",
      type: x[9],
      km: x[10],
      perNight: rate ? rate[1] : null,
      crossedOut: rate && rate[2] ? rate[2] : null,
      breakfast: rate ? rate[3] === 1 : false,
      room: rate?.[4] || null,
      url: landing(x[0], rate?.[5]),
    });
  }
  for (const h of sw.values())
    out.push({
      id: h[0],
      name: h[1],
      nameAr: null,
      stars: h[2] || null,
      rating: h[3] || null,
      reviews: h[4] || 0,
      lat: 0,
      lng: 0,
      photo: h[5],
      type: "",
      km: null,
      perNight: h[6],
      crossedOut: h[7] || null,
      breakfast: h[8] === 1,
      room: null,
      url: landing(h[0], h[9]),
    });
  return out;
}

type T = ReturnType<typeof useDictionary>["hotelResults"];

function AgodaRow({
  h,
  locale,
  t,
  compare,
  stay,
}: {
  h: AgodaCard;
  locale: "ar" | "en";
  t: T;
  compare?: (name: string, label: string, agodaId?: number) => string;
  /** Whole-stay prices: nights × rooms (null = a night). */
  stay: { nights: number; rooms: number } | null;
}) {
  const times = stay ? stay.nights * stay.rooms : 1;
  // Inside «رفيق السفر»: a new tab, the conversation stays.
  const { embedded } = useResultParams();
  const name = locale === "ar" && h.nameAr ? h.nameAr : h.name;
  const other = locale === "ar" && h.nameAr && h.nameAr !== h.name ? h.name : null;
  const nf = locale === "ar" ? "ar-SA-u-nu-latn" : "en-US";
  // Agoda's own score, out of 10 and named (src/lib/hotelScore.ts); its page
  // shows the same. `rating` (out of 5) is for sorting only.
  const score = h.rating ? Math.round((h.rating / 2) * 10) / 10 : null;
  const agScore = agodaScore(h.rating, h.reviews);
  const href = compare ? compare(h.name, name, h.id) : h.url;
  // The hotel's page opens at once with these facts (and Agoda's price as one
  // of the sellers) while every site's prices load.
  const choose = () => {
    const snap: HotelResult = {
      name: h.name,
      nameAr: h.nameAr ?? undefined,
      token: `ag${h.id}`,
      stars: h.stars ? Math.round(h.stars) : null,
      rating: score,
      reviews: h.reviews || null,
      score: agScore,
      perNight: null,
      total: null,
      offers: h.perNight != null ? [{ source: "Agoda", perNight: null, total: null, perNightBeforeTax: Math.round(h.perNight), official: false, link: h.url }] : [],
      images: h.photo ? [{ thumb: h.photo, full: h.photo.replace("?s=400x300", "?s=1024x768") }] : [],
      address: "",
      amenities: h.breakfast ? ["Breakfast"] : [],
      description: "",
      locationRating: null,
      checkInTime: "",
      checkOutTime: "",
      lat: h.lat || null,
      lng: h.lng || null,
      agodaId: h.id,
    } as HotelResult;
    rememberHotel(snap);
  };
  return (
    <li className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm">
      <a href={href} onClick={choose} {...(embedded ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="flex gap-3 p-3 hover:bg-navy-50/40">
        {h.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- hotel photo CDN, sized by the browser
          <img src={h.photo} alt={name} loading="lazy" className="h-28 w-28 shrink-0 rounded-xl object-cover sm:h-36 sm:w-48" />
        ) : (
          <div className="h-28 w-28 shrink-0 rounded-xl bg-navy-50 sm:h-36 sm:w-48" />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="font-extrabold leading-snug text-navy-950">{name}</h3>
          {other && <p className="truncate text-xs text-navy-500" dir="ltr">{other}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-700">
            {h.stars ? <span className="text-sun-500" aria-label={`${h.stars}★`}>{"★".repeat(Math.round(h.stars))}</span> : null}
            <ScoreBadge hotel={{ rating: null, reviews: null, score: agScore }} t={t} locale={locale} size="sm" />
          </div>
          <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-navy-700">
            {h.km != null && <li>📍 {t.agodaKm.replace("{n}", h.km.toLocaleString(nf))}</li>}
            {h.breakfast && <li className="font-bold text-emerald-700">✓ {t.agodaBreakfast}</li>}
            {h.room && <li className="truncate text-navy-500">{h.room}</li>}
          </ul>
          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            {h.perNight != null ? (
              <p className="text-sm leading-tight">
                {h.crossedOut && <s className="me-1 text-xs text-navy-400">{fmt(h.crossedOut * times, locale)}</s>}
                <strong className="text-lg font-extrabold text-navy-950">{fmt(h.perNight * times, locale)}</strong>
                <span className="block text-[11px] text-navy-600">{stay ? t.agodaStay : t.agodaPerNight}</span>
              </p>
            ) : (
              <span />
            )}
            <span className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-sun-400 px-5 text-sm font-extrabold text-navy-950">{t.choose}</span>
          </div>
        </div>
      </a>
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
  compare?: (name: string, label: string, agodaId?: number) => string;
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
        .then((b: { result?: { hotels: AgodaCard[] } | null } | null) => b?.result?.hotels ?? [])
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
            locale={locale}
            t={t}
            compare={compare}
            stay={null}
          />
        ))}
      </ul>
    </section>
  );
}
