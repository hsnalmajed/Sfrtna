"use client";

import FavButton from "@/components/member/FavButton";
import { countLabel, nightsLabel } from "@/lib/format";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { HotelResult, HotelSearch } from "@/lib/providers/serpapi";
import { hotelPartnerLinks } from "@/lib/affiliateLinks";
import { tripHotelIdOf } from "@/lib/tripHotel";
import type { Dictionary } from "@/lib/dictionaries";
import { amenityGroupLabel, amenityLabel, amenityLabels, keyAmenities } from "@/lib/hotelAmenities";
import Icon from "@/components/ui/Icon";
import PartnerLink from "@/components/PartnerLink";
import ScrollRow from "@/components/ui/ScrollRow";
import { useDictionary } from "@/lib/dict/context";
import { TRANSPORT_AR, durationLabel, topicLabel } from "@/lib/hotelFacets";
import { sameHotel } from "@/lib/sameHotel";
import { CITY_COORDS } from "@/data/cityCoords";
import { hotelScore, pinScore } from "@/lib/hotelScore";

const HotelMap = dynamic(() => import("@/components/HotelMap"), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-mist-200/70 sm:h-80" />,
});

/**
 * The list's own facts for a hotel, kept for the tab when «اختر» opens its
 * page: the page shows them at once, then the full answer (by the hotel's
 * Google id) replaces them — and they stay if no search is left.
 */
const SNAP = "sfrtna:hotel:";
export function rememberHotel(h: HotelResult) {
  if (!h.token) return;
  try {
    // Its rating as the list showed it travels with it (hotelScore.ts).
    sessionStorage.setItem(SNAP + h.token, JSON.stringify(pinScore(h)));
  } catch {
    /* private mode / full: the page just loads without the preview */
  }
}
function recallHotel(token: string | undefined): HotelResult | null {
  if (!token) return null;
  try {
    const raw = sessionStorage.getItem(SNAP + token);
    const h = raw ? (JSON.parse(raw) as HotelResult) : null;
    return h && typeof h.name === "string" && Array.isArray(h.images) && Array.isArray(h.offers) ? h : null;
  } catch {
    return null;
  }
}

/**
 * The hotel's sellers on its page: the full answer's, plus any site the
 * list priced minutes ago that this answer lacks — the card's «from» price
 * keeps its seller (and its «احجز») on the page. Same site: the newer price.
 */
function withListOffers(page: HotelResult["offers"], list: HotelResult["offers"]): HotelResult["offers"] {
  const have = new Set(page.map((o) => o.source.trim().toLowerCase()));
  return [...page, ...list.filter((o) => !have.has(o.source.trim().toLowerCase()))];
}

function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}

/**
 * One hotel in full: photos, what it offers, and its price on every site.
 *
 * Prices come from Google Hotels (through SerpApi, cached six hours) for
 * EVERY site selling the hotel — owner's decision 13 Oct 2026: partners or
 * not, so the traveller sees the whole market here. Our partners (Booking,
 * Expedia, Agoda, Hotels.com) open through a Stay22 Allez link that lands on
 * this hotel and earns; any other site opens through the page Google gives
 * for it, on this hotel and these dates. The button shows the price —
 * «عرض السعر», never «احجز». Always in view: the cheapest, our partners and
 * well-known names (the hotel's own site, the big agencies); the rest fold
 * under «عرض N مواقع أخرى». Sorted by price, honestly.
 */

export type T = Dictionary["hotelResults"];

/** Google's name for each partner's site → our partner's name in the links. */
const PARTNERS: { match: RegExp; partner: string; label: string }[] = [
  { match: /^booking\.com$/i, partner: "Booking.com", label: "Booking.com" },
  { match: /^expedia/i, partner: "Expedia", label: "Expedia" },
  { match: /^agoda$/i, partner: "Agoda", label: "Agoda" },
  { match: /^hotels\.com$/i, partner: "Hotels.com", label: "Hotels.com" },
  { match: /^trip\.com$/i, partner: "Trip.com", label: "Trip.com" },
];

export interface Common {
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  nights: number;
  locale: "ar" | "en";
  t: T;
  /** The traveller's budget for the stay, 0 when none. */
  budget: number;
  /**
   * Rooms booked (src/lib/rooms.ts): `adults`/`childrenAges` above are then
   * ONE room's share (what the price search asks), `party` the whole party
   * (what partner links carry), and every total is a room's × rooms.
   */
  rooms?: number;
  party?: { adults: number; childrenAges: number[] };
  /** Our own list of the city's hotels for these dates: where a hotel with no price sends the traveller. */
  alternatives?: { href: string; city: string };
}

const nf = (locale: "ar" | "en") => (locale === "ar" ? "ar-SA-u-nu-latn" : "en-US");

/**
 * "1,074 SAR", isolated (FSI…PDI) so that inside an Arabic sentence the
 * amount and its code stay together, in order.
 */
export function money(n: number, locale: "ar" | "en") {
  return `⁨${Math.round(n).toLocaleString(nf(locale))} SAR⁩`;
}

function apiUrl(c: Common, extra: Record<string, string>) {
  const p = new URLSearchParams({ checkIn: c.checkIn, checkOut: c.checkOut, adults: String(c.adults), ...extra });
  if (c.childrenAges.length) p.set("childrenAges", c.childrenAges.join(","));
  if (c.locale === "ar") p.set("lang", "ar");
  return `/api/hotel-prices?${p.toString()}`;
}

async function fetchSearch(url: string): Promise<HotelSearch | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: HotelSearch | null };
    return body.result ?? null;
  } catch {
    return null;
  }
}

/** Every site's offer with a total, cheapest first, each with the link that opens it. */
export interface SiteOffer {
  label: string;
  /** The site's name as the price answer gives it (matches a room's `source`). */
  source: string;
  /** The site offers free cancellation for this stay. */
  freeCancel: boolean;
  /** For the GA4 partner_click event: our partner's name, or the site's. */
  partner: string;
  total: number;
  url: string | null;
  earns: boolean;
  official: boolean;
  known: boolean;
  logo: string;
  /** Agoda direct: its rate is before taxes and fees (labelled, ranked after taxed prices). */
  beforeTax?: boolean;
}

/** Names travellers book with out of habit or trust: always in view. */
const KNOWN = /booking\.com|agoda|expedia|hotels\.com|(^|[^a-z])trip\.com|almosafer|المسافر|wego|tajawal|marriott|hilton|accor|ihg|hyatt|rotana|radisson/i;

/** The whole stay's price from one room's: × the rooms booked. */
export const forRooms = (total: number, c: Pick<Common, "rooms">) => total * Math.max(1, c.rooms ?? 1);

export function siteOffers(hotel: HotelResult, c: Common): SiteOffer[] {
  const links = hotelPartnerLinks({
    query: hotel.name,
    checkIn: c.checkIn,
    checkOut: c.checkOut,
    adults: c.party?.adults ?? c.adults,
    childrenAges: c.party?.childrenAges ?? c.childrenAges,
    rooms: c.rooms,
    isHotel: true,
    area: hotel.address,
    lat: hotel.lat,
    lng: hotel.lng,
    locale: c.locale,
    agodaId: hotel.agodaId,
    tripId: tripHotelIdOf(hotel) ?? hotel.tripId,
  });
  const out: SiteOffer[] = [];
  for (const o of hotel.offers) {
    const taxed = o.total ?? (o.perNight ? o.perNight * c.nights : null);
    const beforeTax = !taxed && o.perNightBeforeTax ? true : false;
    const one = taxed ?? (o.perNightBeforeTax ? o.perNightBeforeTax * c.nights : null);
    if (!one) continue;
    const total = forRooms(one, c);
    const p = PARTNERS.find((x) => x.match.test(o.source));
    const partnerLink = p ? links.find((l) => l.partner === p.partner) : undefined;
    const base = o.official ? `${o.source} · ${c.t.officialSite}` : p?.label ?? o.source;
    out.push({
      source: o.source,
      freeCancel: Boolean(o.freeCancel),
      beforeTax,
      label: beforeTax ? `${base} · ${c.locale === "ar" ? "قبل الضرائب والرسوم" : "before taxes and fees"}` : base,
      partner: p?.partner ?? o.source,
      total,
      url: partnerLink?.url ?? o.link,
      earns: Boolean(partnerLink),
      official: o.official,
      known: Boolean(p) || o.official || KNOWN.test(o.source),
      logo: o.logo ?? "",
    });
  }
  // A price before taxes is never ranked above one with taxes: it would look
  // cheaper than it is. Alone, it still shows (labelled).
  return out.sort((a, b) => Number(Boolean(a.beforeTax)) - Number(Boolean(b.beforeTax)) || a.total - b.total);
}

/** The word for a rating on its own scale (Google out of 5, Agoda out of 10). */
export function ratingWord(r: number, t: T, scale: 5 | 10 = 5) {
  const x = scale === 10 ? r : r * 2;
  if (x >= 9) return t.ratingExcellent;
  if (x >= 8) return t.ratingVeryGood;
  if (x >= 7) return t.ratingGood;
  return "";
}

/**
 * The hotel's one rating (src/lib/hotelScore.ts) on its own scale, with its
 * word, its reviews and its source: the same badge on the card and the page.
 */
export function ScoreBadge({
  hotel,
  t,
  locale,
  size = "md",
}: {
  hotel: Pick<HotelResult, "rating" | "reviews" | "score">;
  t: T;
  locale: "ar" | "en";
  size?: "sm" | "md" | "lg";
}) {
  const s = hotelScore(hotel);
  if (!s) return null;
  const word = ratingWord(s.value, t, s.scale);
  const source = s.source === "google" ? t.scoreGoogle : t.scoreAgoda;
  const box = size === "lg" ? "px-2.5 py-1 text-base" : size === "md" ? "px-2 py-0.5 text-sm" : "px-1.5 py-0.5 text-[13px]";
  const text = size === "lg" ? "text-sm" : "text-[12.5px]";
  return (
    <span
      className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${text}`}
      title={t.scoreAria.replace("{source}", source).replace("{value}", s.value.toFixed(1)).replace("{scale}", String(s.scale))}
      data-score-source={s.source}
    >
      <span className={`rounded-md rounded-es-none bg-navy-700 font-extrabold text-white ${box}`} dir="ltr">
        {s.value.toFixed(1)}
        <span className="text-[0.72em] font-semibold text-white/75">/{s.scale}</span>
      </span>
      {word && <span className="font-bold text-navy-950">{word}</span>}
      {s.count ? <span className="text-navy-500">{t.reviews.replace("{count}", s.count.toLocaleString(nf(locale)))}</span> : null}
      <span className="text-navy-500">· {source}</span>
    </span>
  );
}

/* ───────────────────────────── small pieces ───────────────────────────── */

export function Stars({ count, className = "" }: { count: number | null; className?: string }) {
  if (!count) return null;
  return (
    <span className={`tracking-tight text-sun-500 ${className}`} aria-label={`${count}★`}>
      {"★".repeat(count)}
    </span>
  );
}

/* A photo from Google's hotel listing. Plain <img>: an external CDN the
   image optimiser cannot reach on this deployment. Hidden if it fails. */
export function Photo({ src, alt, className, eager }: { src: string; alt: string; className: string; eager?: boolean }) {
  const [ok, setOk] = useState(true);
  if (!ok) return <NoPhoto className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Google's hotel photo CDN
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      referrerPolicy="no-referrer"
      onError={() => setOk(false)}
      className={`object-cover ${className}`}
    />
  );
}

function NoPhoto({ className }: { className: string }) {
  return (
    <div className={`grid place-items-center bg-gradient-to-br from-navy-800 to-navy-950 ${className}`}>
      <Icon name="hotel" className="h-10 w-10 text-white/25" />
    </div>
  );
}

export function Shimmer({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-xl bg-mist-200/70 ${className}`} />;
}

/* ───────────────────────────── prices ───────────────────────────── */

type RoomOpt = { key: string; source: string; link: string | null; total: number; freeCancel: boolean; cancelUntil: string | null; breakfast: boolean; logo: string };
type RoomRow = { name: string; image: string; guests: number | null; opts: RoomOpt[] };

/** Google's rooms grouped by name, each room's options cheapest first, rooms cheapest first. */
function groupRooms(rooms: NonNullable<HotelResult["rooms"]>, c: Common): RoomRow[] {
  const byName = new Map<string, RoomRow>();
  for (const r of rooms) {
    const row = byName.get(r.name) ?? { name: r.name, image: "", guests: null, opts: [] };
    row.image ||= r.image;
    row.guests ??= r.guests;
    const rates = r.rates?.length ? r.rates : [{ total: r.total, perNight: r.perNight, guests: r.guests, freeCancel: false, cancelUntil: null, cancelUntilTime: null, breakfast: false }];
    rates.forEach((x) => {
      const one = x.total ?? (x.perNight ? x.perNight * c.nights : null);
      if (!one) return;
      // The same site can name one room twice: an option is listed once, under its own key.
      if (row.opts.some((o) => o.source === r.source && o.total === forRooms(one, c) && o.freeCancel === x.freeCancel && o.breakfast === x.breakfast)) return;
      row.opts.push({ key: `${r.source}-${row.opts.length}`, source: r.source, link: r.link, total: forRooms(one, c), freeCancel: x.freeCancel, cancelUntil: x.cancelUntil, breakfast: x.breakfast, logo: r.logo ?? "" });
    });
    byName.set(r.name, row);
  }
  return [...byName.values()]
    .filter((r) => r.opts.length)
    .map((r) => ({ ...r, opts: r.opts.sort((a, b) => a.total - b.total) }))
    .sort((a, b) => a.opts[0].total - b.opts[0].total);
}

const siteKey = (s: string) => s.trim().toLowerCase();

/**
 * The page's one price summary (owner, 10 Dec 2026): the lowest stay on any
 * site, room or hotel price, taxes included first — a price before taxes
 * (Agoda direct) only when no taxed one exists — and how many sites sell it.
 * No seller is named here: the sellers are listed once, in the rooms section.
 */
function stayLowest(rows: RoomRow[], offers: SiteOffer[]) {
  const taxed = [...rows.flatMap((r) => r.opts.map((o) => o.total)), ...offers.filter((o) => !o.beforeTax).map((o) => o.total)];
  const before = offers.filter((o) => o.beforeTax).map((o) => o.total);
  const sites = new Set([...rows.flatMap((r) => r.opts.map((o) => siteKey(o.source))), ...offers.map((o) => siteKey(o.source))]).size;
  if (taxed.length) return { total: Math.min(...taxed), beforeTax: false, sites };
  if (before.length) return { total: Math.min(...before), beforeTax: true, sites };
  return null;
}

/** One seller's line: its logo, price, what it includes and «احجز» to its site. */
function SellerRow({
  logo,
  name,
  total,
  notes,
  url,
  partner,
  first,
  c,
}: {
  logo: string;
  name: string;
  total: number;
  notes: string[];
  url: string | null;
  partner: string;
  first: boolean;
  c: Common;
}) {
  const { t, locale } = c;
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl px-1 py-2.5" data-seller={name}>
      <div className="flex min-w-0 items-center gap-3">
        <SiteLogo src={logo} name={name} />
        <div className="min-w-0">
          <p className="whitespace-nowrap font-display text-lg font-black leading-tight text-navy-950">{money(total, locale)}</p>
          <p className="break-words text-xs font-semibold text-navy-600">
            <bdi>{name}</bdi>
          </p>
          {notes.length > 0 && <p className="mt-0.5 text-[11px] font-bold text-sea-700">{notes.join(" · ")}</p>}
          {c.budget > 0 && (
            <p className={`mt-0.5 text-[11px] font-bold ${total > c.budget ? "text-rose-700" : "text-sea-700"}`}>
              {total > c.budget ? t.overBudget.replace("{amount}", money(total - c.budget, locale)) : `✓ ${t.withinBudget}`}
            </p>
          )}
        </div>
      </div>
      {url && (
        <PartnerLink
          partner={partner}
          href={url}
          className={`inline-flex min-h-11 min-w-[104px] shrink-0 items-center justify-center rounded-full px-5 text-sm font-extrabold transition ${first ? "bg-sun-400 text-navy-950 hover:bg-sun-300" : "bg-mist-200 text-navy-900 hover:bg-mist-300"}`}
        >
          {t.bookShort}
        </PartnerLink>
      )}
    </li>
  );
}

/* ───────────────────────────── one hotel ───────────────────────────── */

function Gallery({ hotel, t }: { hotel: HotelResult; t: T }) {
  const imgs = hotel.images;
  // Which photo is open full screen, or null.
  const [open, setOpen] = useState<number | null>(null);
  const [x0, setX0] = useState<number | null>(null);
  const count = imgs.length;
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + count) % count)), [count]);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      // Arrows follow the page: in Arabic → is "previous".
      const rtl = document.documentElement.dir === "rtl";
      if (e.key === "ArrowRight") step(rtl ? -1 : 1);
      if (e.key === "ArrowLeft") step(rtl ? 1 : -1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, step]);
  if (!count) return <NoPhoto className="aspect-[16/9] w-full rounded-2xl" />;
  const [main, ...rest] = imgs;
  const tile = (i: number, node: React.ReactNode, cls: string) => (
    <button key={i} type="button" onClick={() => setOpen(i)} className={`group relative block min-w-0 overflow-hidden ${cls}`} aria-label={t.photoOf.replace("{n}", String(i + 1)).replace("{count}", String(count))}>
      {node}
    </button>
  );
  const more =
    count > 1 ? (
      <button
        type="button"
        onClick={() => setOpen(0)}
        className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3.5 py-2 text-xs font-extrabold text-navy-950 shadow-md ring-1 ring-black/5 hover:bg-white"
      >
        <span aria-hidden="true">🖼️</span>
        {t.allPhotos.replace("{count}", String(count))}
      </button>
    ) : null;
  return (
    <div>
      {/* Phone (Booking's app): a large photo with one beside it, three under
          them, the last one «+N» when there are more. */}
      <div className="grid grid-cols-3 grid-rows-[9.5rem_5rem] gap-1 overflow-hidden rounded-xl sm:hidden">
        {tile(0, <Photo src={main.full} alt={hotel.name} eager className="h-full w-full" />, `h-full w-full ${rest.length ? "col-span-2" : "col-span-3 row-span-2"}`)}
        {rest.slice(0, 4).map((im, i) =>
          tile(
            i + 1,
            <>
              <Photo src={im.thumb || im.full} alt="" className="h-full w-full" />
              {i === 3 && count > 5 && (
                <span className="absolute inset-0 grid place-items-center bg-navy-950/60 text-base font-extrabold text-white" dir="ltr">
                  +{count - 5}
                </span>
              )}
            </>,
            `h-full w-full ${i === 0 && rest.length < 4 ? "row-span-2" : ""}`
          )
        )}
      </div>
      {/* Wider: a mosaic, the large photo beside four small ones. */}
      <div className="relative hidden h-[400px] grid-cols-4 grid-rows-2 gap-2 sm:grid">
        {tile(
          0,
          <Photo src={main.full} alt={hotel.name} eager className="h-full w-full rounded-2xl transition group-hover:brightness-95" />,
          `h-full w-full rounded-2xl ${rest.length ? "col-span-2 row-span-2" : "col-span-4 row-span-2"}`
        )}
        {rest.slice(0, 4).map((im, i) =>
          tile(
            i + 1,
            <Photo src={im.full} alt="" className="h-full w-full rounded-2xl transition group-hover:brightness-95" />,
            `h-full w-full rounded-2xl ${rest.length < 3 ? "col-span-2" : ""} ${rest.length === 1 ? "row-span-2" : ""}`
          )
        )}
        {more}
      </div>

      {open !== null && (
        <div role="dialog" aria-modal="true" aria-label={hotel.name} className="fixed inset-0 z-[100] flex flex-col bg-navy-950/95 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
            <p className="text-sm font-bold">
              <bdi>{t.photoOf.replace("{n}", String(open + 1)).replace("{count}", String(count))}</bdi>
            </p>
            <button type="button" onClick={() => setOpen(null)} autoFocus className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl hover:bg-white/20" aria-label={t.closePhotos}>
              ✕
            </button>
          </div>
          {/* A fixed frame (owner, 24 Nov: «the photo moves»): every photo fills
              the same box, whatever its size, so nothing jumps while the next
              one loads; a swipe steps like the arrows. */}
          <div
            className="relative min-h-0 flex-1 touch-pan-y overflow-hidden"
            onTouchStart={(e) => setX0(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (x0 == null) return;
              const dx = e.changedTouches[0].clientX - x0;
              setX0(null);
              if (Math.abs(dx) > 40) step((dx < 0 ? 1 : -1) * (document.documentElement.dir === "rtl" ? -1 : 1));
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- remote hotel photos, sized by the browser */}
            <img key={open} src={imgs[open].full} alt={open === 0 ? hotel.name : ""} className="absolute inset-0 h-full w-full object-contain px-2 sm:px-16" />
            {count > 1 && (
              <>
                <button type="button" onClick={() => step(-1)} className="absolute start-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl text-white hover:bg-white/25" aria-label={t.prevPhoto}>
                  <span aria-hidden="true" className="rtl:rotate-180">‹</span>
                </button>
                <button type="button" onClick={() => step(1)} className="absolute end-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl text-white hover:bg-white/25" aria-label={t.nextPhoto}>
                  <span aria-hidden="true" className="rtl:rotate-180">›</span>
                </button>
              </>
            )}
          </div>
          {count > 1 && (
            <ScrollRow tone="dark" className="flex gap-2 px-4 py-3">
              {imgs.map((im, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={t.photoOf.replace("{n}", String(i + 1)).replace("{count}", String(count))}
                  aria-current={i === open}
                  className={`shrink-0 overflow-hidden rounded-lg ring-2 ${i === open ? "ring-sun-400" : "ring-transparent opacity-60 hover:opacity-100"}`}
                >
                  <Photo src={im.thumb} alt="" className="h-14 w-20" />
                </button>
              ))}
            </ScrollRow>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The hotel's page (owner, 10 Dec 2026 — one rating, one price summary, the
 * sellers listed once): name, stars, place and the hotel's one rating; the
 * photos; «يبدأ من» the lowest stay with «اختر الغرفة»; the hotel's facts,
 * facilities and rules in one card; then the rooms, each opening every
 * site's price for it, and under them the sites that price the hotel only.
 */
function HotelDetail({
  hotel,
  c,
  checkedAt,
  centre,
  checking = false,
}: {
  hotel: HotelResult;
  c: Common;
  checkedAt: string;
  /** The city centre, for «N كم من وسط المدينة» and the map. */
  centre?: { lat: number; lon: number };
  /** Showing the list's facts while the full answer loads. */
  checking?: boolean;
}) {
  const { t, locale } = c;
  const [readAll, setReadAll] = useState(false);
  const [allFacilities, setAllFacilities] = useState(false);
  const amenities = amenityLabels(hotel.amenities, locale, 40);
  const key = keyAmenities(hotel.amenities, locale);
  const offers = siteOffers(hotel, c);
  const rows = groupRooms(hotel.rooms ?? [], c);
  const low = stayLowest(rows, offers);
  const score = hotelScore(hotel);
  const hasMap = hotel.lat != null && hotel.lng != null;
  const km = hasMap && centre ? kmBetween(centre, { lat: hotel.lat!, lon: hotel.lng! }) : null;
  const kmText = km == null ? "" : km < 10 ? km.toFixed(1) : String(Math.round(km));
  const nearby = hotel.nearby ?? [];
  // Google's own groups (Internet, Food & drink…), in the page's language;
  // an item with no Arabic name is left out rather than shown in English.
  const groups = (hotel.amenityGroups ?? [])
    .map((g) => ({
      title: amenityGroupLabel(g.title, locale),
      items: g.items
        .filter((x) => x.available)
        .map((x) => ({ name: amenityLabel(x.name, locale) ?? "", label: x.label && /free/i.test(x.label) ? "free" : x.label && /charge|\$/i.test(x.label) ? "extra" : null }))
        .filter((x, i, all) => x.name && all.findIndex((y) => y.name === x.name) === i),
    }))
    .filter((g) => g.items.length)
    // Same group title twice (two unknown ones → «مرافق أخرى»): merge.
    .reduce<{ title: string; items: { name: string; label: string | null }[] }[]>((acc, g) => {
      const same = acc.find((x) => x.title === g.title);
      if (same) same.items.push(...g.items.filter((i) => !same.items.some((y) => y.name === i.name)));
      else acc.push(g);
      return acc;
    }, []);
  const facilityCount = groups.length ? groups.reduce((n, g) => n + g.items.length, 0) : amenities.length;
  const hasTimes = Boolean(hotel.checkInTime || hotel.checkOutTime);
  const hasAbout = Boolean(hotel.description || hasTimes || facilityCount);
  // Google's review details sit under Google's rating only: under Agoda's
  // they would read as a second rating (owner, 10 Dec).
  const googleScore = score?.source !== "agoda";
  const hasReviews = googleScore && Boolean((hotel.topics ?? []).some((x) => x.positive + x.negative > 0) || (hotel.ratingsHist ?? []).some((r) => r.count > 0));
  const nav = [
    { id: "hotel-overview", label: t.navOverview, show: true },
    { id: "hotel-about", label: t.descriptionTitle, show: hasAbout },
    { id: "hotel-rooms", label: rows.length ? t.navRooms : t.navPrices, show: true },
    { id: "hotel-reviews", label: t.navReviews, show: hasReviews },
    { id: "hotel-location", label: t.navLocation, show: nearby.length > 0 || hasMap },
  ].filter((n) => n.show);
  const box = "scroll-mt-32 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6";
  const h3 = "font-display text-lg font-extrabold text-navy-950";
  const mapsHref = hasMap ? `https://www.google.com/maps/search/?api=1&query=${hotel.lat},${hotel.lng}` : "";
  const sitesText = low ? countLabel(low.sites, { one: t.bkSiteOne, two: t.bkSiteTwo, few: t.bkSitesFew, many: t.bkSitesMany }) : "";
  const stayNote = low ? `${nightsLabel(c.nights, t)} · ${low.beforeTax ? t.bkBeforeTax : t.bkTaxes}` : "";
  // To the rooms when the answer has them, else to every site's price.
  const goLabel = rows.length ? t.bkChooseRoom : t.bkSeePrices;
  const spinner = (
    <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-navy-600">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />
      {t.checking}
    </p>
  );
  const timeTile = (icon: string, label: string, time: string) => (
    <div className="flex items-center gap-3 rounded-xl bg-mist-50 p-3.5 ring-1 ring-mist-200">
      <span aria-hidden="true" className="text-xl">{icon}</span>
      <div>
        <dt className="text-xs font-bold text-navy-500">{label}</dt>
        <dd className="font-display text-base font-extrabold text-navy-950">
          <bdi>{time}</bdi>
        </dd>
      </div>
    </div>
  );
  return (
    <div data-hotel-page>
      {/* Jump to a part of the page, as Booking does under its photos. */}
      <nav aria-label={t.navOverview} className="sticky top-16 z-20 -mx-4 mb-4 hidden border-b border-mist-200 bg-mist-50/95 backdrop-blur sm:mx-0 sm:block sm:rounded-xl sm:border sm:bg-white/95">
        <ScrollRow className="flex gap-1 px-4">
          {nav.map((n) => (
            <a key={n.id} href={`#${n.id}`} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-3 text-sm font-bold text-navy-700 hover:text-navy-950">
              {n.label}
            </a>
          ))}
        </ScrollRow>
      </nav>

      {/* 1 · Name, stars, place and the one rating; photos beside the price summary. */}
      <div id="hotel-overview" className="scroll-mt-32">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Stars count={hotel.stars} className="text-sm" />
            <h2 className="font-display text-h3 font-extrabold text-navy-950">
              <bdi>{(locale === "ar" && hotel.nameAr) || hotel.name}</bdi>
            </h2>
            {locale === "ar" && hotel.nameAr && hotel.nameAr !== hotel.name && (
              <p className="text-sm font-semibold text-navy-500" dir="ltr">
                {hotel.name}
              </p>
            )}
            {(hotel.address || km != null) && (
              <p className="mt-1.5 flex items-start gap-1.5 text-sm text-navy-600">
                <Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0 text-navy-400" />
                <span>
                  {hotel.address && <bdi>{hotel.address}</bdi>}
                  {km != null && <span className="whitespace-nowrap font-bold text-navy-700">{hotel.address ? " · " : ""}{t.fromCentreShort.replace("{km}", kmText)}</span>}
                </span>
              </p>
            )}
            {score && (
              <div className="mt-2">
                <ScoreBadge hotel={hotel} t={t} locale={locale} size="lg" />
              </div>
            )}
          </div>
          <FavButton locale={c.locale} fav={{ type: "hotel", name: hotel.name, area: "", label: hotel.nameAr || undefined }} />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <Gallery hotel={hotel} t={t} />
            {key.length > 0 && (
              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5">
                <p className="mb-3 text-sm font-extrabold text-navy-950">{t.highlightsTitle}</p>
                <ScrollRow role="list" outerClassName="-mx-4 sm:mx-0" className="flex gap-2 px-4 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 xl:grid-cols-4">
                  {key.map((k) => (
                    <li
                      key={k.label}
                      className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold ring-1 ${k.free ? "bg-sea-50 text-sea-900 ring-sea-200" : "bg-mist-50 text-navy-800 ring-mist-200"}`}
                    >
                      <span aria-hidden="true" className="text-base">{k.icon}</span>
                      <span className="leading-tight">{k.label}</span>
                    </li>
                  ))}
                </ScrollRow>
              </section>
            )}
          </div>
          {/* The price summary: one figure, no seller named, one button to the
              rooms (phones get the same in the bar at the bottom). */}
          <div className="flex flex-col gap-4 lg:sticky lg:top-36 lg:self-start">
            {low ? (
              <div className="hidden rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:block" data-hotel-summary>
                <p className="text-xs font-bold text-navy-500">{t.startsFrom}</p>
                <p className="font-display text-3xl font-black leading-tight text-navy-950">{money(low.total, locale)}</p>
                <p className="text-xs text-navy-600">{stayNote}</p>
                {low.sites > 1 && <p className="mt-1 text-xs font-bold text-emerald-700">✓ {t.lowestOfSites.replace("{sites}", sitesText)}</p>}
                {hotel.dealPct ? (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-sea-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                    <span aria-hidden="true">🔥</span>
                    {t.dealLess.replace("{pct}", String(hotel.dealPct))}
                  </p>
                ) : null}
                {c.budget > 0 && (
                  <p className={`mt-1 text-xs font-bold ${low.total > c.budget ? "text-rose-700" : "text-emerald-700"}`}>
                    {low.total > c.budget ? t.overBudget.replace("{amount}", money(low.total - c.budget, locale)) : `✓ ${t.withinBudget}`}
                  </p>
                )}
                <a href="#hotel-rooms" className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-sun-500 px-4 text-base font-extrabold text-white transition hover:bg-sun-600">
                  {goLabel}
                </a>
                {checking && spinner}
              </div>
            ) : checking ? (
              <div className="hidden rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:block">{spinner}</div>
            ) : null}
            {hasMap && (
              <div className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                <div className="relative h-44">
                  <HotelMap lat={hotel.lat!} lng={hotel.lng!} centre={centre} attribution={t.mapAttribution} small />
                </div>
                <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-extrabold text-sea-800 hover:underline">
                  <Icon name="pin" className="h-4 w-4" />
                  {t.openInMaps}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Booking: the stay you searched for, under the photos. */}
      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5">
        <div className="grid grid-cols-2 gap-3">
          {[
            [t.bkCheckIn, c.checkIn, hotel.checkInTime],
            [t.bkCheckOut, c.checkOut, hotel.checkOutTime],
          ].map(([label, iso, time]) => (
            <div key={label}>
              <p className="text-xs font-bold text-navy-500">{label}</p>
              <p className="font-display text-base font-extrabold text-navy-600">
                {new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}
              </p>
              {time ? <p className="text-xs text-navy-500"><bdi>{time}</bdi></p> : null}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs font-bold text-navy-500">{t.bkYouSearched}</p>
        <p className="font-display text-base font-extrabold text-navy-600">
          {[
            (c.rooms ?? 1) > 1 ? t.roomsCount.replace("{count}", String(c.rooms)) : t.bkRoomOne,
            countLabel((c.party?.adults ?? c.adults) + (c.party?.childrenAges.length ?? c.childrenAges.length), { one: t.bkGuestOne, two: t.bkGuestTwo, few: t.bkGuestsFew, many: t.bkGuestsMany }),
            nightsLabel(c.nights, t),
          ].join(" · ")}
        </p>
      </section>

      {/* Phones: the price summary as Booking's bar, always in reach, opens the rooms. */}
      {(low || checking) && (
        <div className="fixed inset-x-0 bottom-[var(--app-tabbar,0px)] z-30 border-t border-mist-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_24px_-12px_rgb(10_30_60/0.25)] sm:hidden" data-hotel-bar>
          {low ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-navy-500">{t.startsFrom}</p>
                <p className="font-display text-lg font-black leading-tight text-navy-950">{money(low.total, locale)}</p>
                <p className="truncate text-[11px] text-navy-500">{low.sites > 1 ? t.lowestOfSites.replace("{sites}", sitesText) : stayNote}</p>
              </div>
              <a href="#hotel-rooms" className="flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-sun-500 px-5 text-base font-extrabold text-white active:bg-sun-600">
                {goLabel}
              </a>
            </div>
          ) : (
            spinner
          )}
        </div>
      )}

      <div className="mt-5 flex flex-col gap-5 pb-32 sm:pb-0">
        {/* 2 · About the hotel: its description, its rules, every facility — one card. */}
        {hasAbout && (
          <section id="hotel-about" className={box}>
            <h3 className={h3}>{t.descriptionTitle}</h3>
            {hotel.description && (
              <>
                {locale === "ar" && <p className="mt-1 text-xs font-semibold text-navy-500">{t.descriptionEnglish}</p>}
                <p className={`mt-2 text-sm leading-relaxed text-navy-700 ${readAll ? "" : "line-clamp-4"}`} dir="ltr" lang="en">
                  {hotel.description}
                </p>
                {hotel.description.length > 260 && (
                  <button type="button" onClick={() => setReadAll((v) => !v)} aria-expanded={readAll} className="mt-1 inline-flex min-h-11 items-center text-sm font-extrabold text-sea-800 hover:underline">
                    {readAll ? t.readLess : t.readMore}
                  </button>
                )}
              </>
            )}
            {hasTimes && (
              <div className={hotel.description ? "mt-4 border-t border-mist-100 pt-4" : "mt-3"}>
                <p className="text-sm font-extrabold text-navy-950">{t.policiesTitle}</p>
                <dl className="mt-3 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  {hotel.checkInTime && timeTile("🛎️", t.checkInLabel, hotel.checkInTime)}
                  {hotel.checkOutTime && timeTile("🧳", t.checkOutLabel, hotel.checkOutTime)}
                </dl>
              </div>
            )}
            {facilityCount > 0 && (
              <div className={hotel.description || hasTimes ? "mt-4 border-t border-mist-100 pt-2" : "mt-2"}>
                <button
                  type="button"
                  onClick={() => setAllFacilities((v) => !v)}
                  aria-expanded={allFacilities}
                  className="flex min-h-11 w-full items-center justify-between gap-2 text-sm font-extrabold text-navy-950"
                >
                  <span>{allFacilities ? t.hideAmenities : t.showAllAmenities.replace("{n}", String(facilityCount))}</span>
                  <span aria-hidden="true">{allFacilities ? "▴" : "▾"}</span>
                </button>
                {allFacilities &&
                  (groups.length > 0 ? (
                    <div className="mt-3 columns-1 gap-6 sm:columns-2 lg:columns-3">
                      {groups.map((g) => (
                        <div key={g.title} className="mb-5 break-inside-avoid">
                          <p className="mb-2 text-sm font-extrabold text-navy-950">{g.title}</p>
                          <ul className="space-y-1.5">
                            {g.items.map((x) => (
                              <li key={x.name} className="flex items-start gap-2 text-sm font-semibold text-navy-800">
                                <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-sea-600" />
                                <span>
                                  {x.name}
                                  {x.label && <span className={`ms-1.5 text-xs font-bold ${x.label === "free" ? "text-sea-700" : "text-navy-500"}`}>({x.label === "free" ? t.amenityFree : t.amenityExtra})</span>}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                      {amenities.map((a) => (
                        <li key={a} className="flex items-center gap-2 text-sm font-semibold text-navy-800">
                          <Icon name="check" className="h-4 w-4 shrink-0 text-sea-600" />
                          {a}
                        </li>
                      ))}
                    </ul>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* 3 · Rooms and every site's price, once (owner, 10 Dec: no price above it repeats it). */}
        <section id="hotel-rooms" className={box}>
          <RoomsSection rows={rows} offers={offers} c={c} hotel={hotel} checkedAt={checkedAt} loading={checking ? spinner : null} />
        </section>

        {/* 4 · What guests talk about (under Google's rating only). */}
        {googleScore && <HotelInsights hotel={hotel} locale={locale} part="reviews" />}

        {/* 5 · Around the hotel. */}
        {(nearby.length > 0 || hasMap) && (
          <section id="hotel-location" className={box}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className={h3}>{t.mapTitle}</h3>
              {km != null && <p className="text-sm font-bold text-navy-600">{t.fromCentreShort.replace("{km}", kmText)}</p>}
            </div>
            {hotel.locationRating ? <p className="mt-1 text-sm font-semibold text-navy-600">{t.locationScoreGoogle.replace("{r}", hotel.locationRating.toFixed(1))}</p> : null}
            {nearby.length > 0 ? (
              <NearbyList nearby={nearby} locale={locale} />
            ) : (
              mapsHref && (
                <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-sea-800 hover:underline">
                  <Icon name="pin" className="h-4 w-4" />
                  {t.openInMaps}
                </a>
              )
            )}
          </section>
        )}
        <HotelInsights hotel={hotel} locale={locale} part="facts" />
      </div>
    </div>
  );
}

/**
 * "Dec 5" (Google, English) or "2026-12-05" → the page's own date, in the
 * year of the stay. Null when the date can't be read or is not between
 * today and check-in (a deadline after the stay or already past is a misread,
 * never shown: the line then says «free cancellation» alone).
 */
function cancelDate(d: string, checkIn: string, locale: "ar" | "en"): string | null {
  const ci = new Date(`${checkIn}T00:00:00Z`);
  const fmt = (y: number, m: number, day: number) => {
    const at = new Date(Date.UTC(y, m, day));
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (!Number.isFinite(at.getTime()) || at < today || (Number.isFinite(ci.getTime()) && at > ci)) return null;
    return at.toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  };
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.trim());
  if (iso) return fmt(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const m = /^([A-Za-z]{3})\w*\s+(\d{1,2})$/.exec(d.trim());
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const mi = m ? months.indexOf(m[1].toLowerCase()) : -1;
  if (!m || mi < 0) return null;
  let y = Number.isFinite(ci.getTime()) ? ci.getUTCFullYear() : new Date().getUTCFullYear();
  // Free cancellation ends before the stay: December before a January stay is last year.
  if (Number.isFinite(ci.getTime()) && mi > ci.getUTCMonth()) y -= 1;
  return fmt(y, mi, Number(m[2]));
}

/**
 * The rooms and every seller, in one place (owner, 10 Dec 2026). A card a
 * room — its photo, who it sleeps, what its options include, its lowest
 * price — and «اختر الغرفة», which opens that room with every site's price
 * and «احجز». Under the rooms, the sites that price the hotel but not a room
 * (Agoda direct, TUI, Clicktrip…), each once: a site already selling a room
 * above is not listed again. No rooms in the answer: every site's price.
 */
function RoomsSection({ rows, offers, c, hotel, checkedAt, loading }: { rows: RoomRow[]; offers: SiteOffer[]; c: Common; hotel: HotelResult; checkedAt: string; /** Shown while more sites are still answering: one site alone must not look like all. */ loading?: React.ReactNode }) {
  const { t, locale } = c;
  const [allRooms, setAllRooms] = useState(false);
  const [picked, setPicked] = useState<RoomRow | null>(null);
  const roomSites = new Set(rows.flatMap((r) => r.opts.map((o) => siteKey(o.source))));
  const others = rows.length ? offers.filter((o) => !roomSites.has(siteKey(o.source))) : offers;
  const shown = allRooms ? rows : rows.slice(0, 6);
  const time = new Date(checkedAt).toLocaleTimeString(nf(locale), { hour: "2-digit", minute: "2-digit" });
  const stayText = c.nights === 1 ? t.stayTotalOne : nightsLabel(c.nights, t);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg font-extrabold text-navy-950">{rows.length ? t.roomsPricesTitle : t.pricesTitle}</h3>
        {rows.length > 0 && <p className="text-xs font-bold text-navy-500">{t.roomTypesCount.replace("{n}", String(rows.length))}</p>}
      </div>
      <p className="mb-4 text-sm text-navy-600">{rows.length ? t.roomsPricesSub.replace("{nights}", stayText) : t.allSitesSub}</p>

      {rows.length > 0 && (
        <ul className="space-y-3" data-rooms>
          {shown.map((r) => {
            const low = r.opts[0];
            const sites = new Set(r.opts.map((o) => siteKey(o.source))).size;
            const anyCancel = r.opts.some((o) => o.freeCancel);
            const anyBreakfast = r.opts.some((o) => o.breakfast);
            return (
              <li key={r.name} className="rounded-2xl bg-white p-3 ring-1 ring-mist-300 sm:p-4" data-room={r.name}>
                <div className="flex items-start gap-3">
                  {r.image ? (
                    <Photo src={r.image} alt="" className="h-16 w-16 shrink-0 rounded-lg sm:h-20 sm:w-24" />
                  ) : (
                    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-mist-100 text-xl" aria-hidden="true">🛏️</span>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-display text-base font-extrabold leading-snug text-navy-950" dir="auto">
                      <bdi>{r.name}</bdi>
                    </p>
                    {r.guests ? (
                      <p className="flex items-center gap-1.5 text-[13px] text-navy-800">
                        <span aria-hidden="true">👥</span>
                        {t.roomGuests.replace("{n}", String(r.guests))}
                      </p>
                    ) : null}
                    {(anyCancel || anyBreakfast) && (
                      <ul className="space-y-0.5 text-[13px] font-bold text-emerald-700">
                        {anyCancel && <li>✓ {t.freeCancelOption}</li>}
                        {anyBreakfast && <li>✓ {t.breakfastOption}</li>}
                      </ul>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-mist-200 pt-3">
                  <div>
                    <p className="text-xs text-navy-600">
                      {sites === 1 ? t.roomFromOne.replace("{site}", low.source) : t.roomFrom.replace("{n}", String(sites))} · {stayText}
                    </p>
                    <p className="font-display text-xl font-black leading-tight text-navy-950">{money(low.total, locale)}</p>
                    <p className="text-[11px] text-navy-500">{t.bkTaxes}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPicked(r)}
                    className="flex min-h-11 w-full items-center justify-center rounded-lg bg-sun-500 px-5 text-base font-extrabold text-white transition hover:bg-sun-600 sm:w-48"
                  >
                    {t.bkChooseRoom}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > 6 && (
        <button
          type="button"
          onClick={() => setAllRooms((v) => !v)}
          aria-expanded={allRooms}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-extrabold text-navy-900 ring-1 ring-mist-300 hover:ring-navy-400"
        >
          {allRooms ? t.fewerRoomOptions : t.allRooms.replace("{n}", String(rows.length))}
          <span aria-hidden="true">{allRooms ? "▴" : "▾"}</span>
        </button>
      )}

      {others.length > 0 && (
        <div className={rows.length ? "mt-6 border-t border-mist-200 pt-5" : ""} data-other-sites>
          {rows.length > 0 && (
            <>
              <p className="font-display text-base font-extrabold text-navy-950">{t.otherSitesTitle}</p>
              <p className="mt-0.5 text-xs text-navy-600">{t.otherSitesSub}</p>
            </>
          )}
          <ul className="mt-2 divide-y divide-mist-100">
            {others.map((o, i) => (
              <SellerRow
                key={`${o.source}-${i}`}
                logo={o.logo}
                name={o.label}
                total={o.total}
                notes={o.freeCancel ? [t.freeCancel] : []}
                url={o.url}
                partner={o.partner}
                first={i === 0 && !rows.length}
                c={c}
              />
            ))}
          </ul>
          {!rows.length && <p className="mt-2 text-[11px] leading-relaxed text-navy-500">{t.roomsAtSite}</p>}
        </div>
      )}

      {loading && <div data-sites-loading className="py-3">{loading}</div>}

      {!rows.length && !offers.length && !loading && (
        <div>
          <p className="text-sm font-semibold text-navy-700">{t.noPartnerPrice}</p>
          {c.alternatives && (
            <a
              href={c.alternatives.href}
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sun-400 px-4 text-sm font-extrabold text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300"
            >
              {t.cityAlternatives.replace("{city}", c.alternatives.city)}
              <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
            </a>
          )}
        </div>
      )}

      {(rows.length > 0 || offers.length > 0) && (
        <p className="mt-3 text-[11px] leading-relaxed text-navy-500">
          {c.nights === 1 ? t.stayTotalOne : t.stayTotal.replace("{nights}", nightsLabel(c.nights, t))}
          {(c.rooms ?? 1) > 1 && ` · ${t.roomsPriced.replace(/\{count\}/g, String(c.rooms))}`} · {t.checkedAtAll.replace("{time}", time)}
        </p>
      )}
      {picked && <RoomBooking room={picked} offers={offers} others={others} c={c} hotel={hotel} onClose={() => setPicked(null)} />}
    </div>
  );
}

/** A site's logo as Google shows it, or its first letter on a tile. */
function SiteLogo({ src, name }: { src: string; name: string }) {
  const [ok, setOk] = useState(Boolean(src));
  if (ok && src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the site's small logo from the price answer
      <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setOk(false)} className="h-8 w-8 shrink-0 rounded-lg bg-white object-contain ring-1 ring-mist-200" />
    );
  return (
    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-900 text-sm font-extrabold uppercase text-white">
      {name.trim().charAt(0)}
    </span>
  );
}

/** One line of what a room includes: ✓ said by the sites, ⓘ to check on theirs. */
function BookFact({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-navy-800">
      {ok === true ? (
        <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-sea-600 text-[10px] font-black text-white">✓</span>
      ) : (
        <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center text-sm font-bold text-navy-400">{ok === false ? "✕" : "ⓘ"}</span>
      )}
      <span>{children}</span>
    </li>
  );
}

/**
 * A room's booking details — the same page as a flight's after «اختر»
 * (owner, 8 Nov, «نفس الطيران بالضبط»): close and share on top; on one side
 * the room (what it includes) and the stay as a timeline (check-in, nights,
 * check-out); on the other every site's price for this room, cheapest
 * first, each with «احجز» to that site — all of them, none behind «المزيد»
 * (owner 19 Dec) — then the sites that price the hotel without naming a room.
 */
function RoomBooking({ room, offers, others, c, hotel, onClose }: { room: RoomRow; offers: SiteOffer[]; others: SiteOffer[]; c: Common; hotel: HotelResult; onClose: () => void }) {
  const { t, locale } = c;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  const hotelName = (locale === "ar" && hotel.nameAr) || hotel.name;
  // A partner's room opens through our partner link (lands on the hotel and
  // earns); another site's through Google's link to that room.
  const linkFor = (o: RoomOpt) => {
    const p = PARTNERS.find((x) => x.match.test(o.source));
    const offer = p ? offers.find((x) => x.earns && x.partner === p.partner) : undefined;
    return offer?.url ? { url: offer.url, partner: offer.partner, label: p?.label ?? o.source } : o.link ? { url: o.link, partner: o.source || "hotel", label: o.source } : null;
  };
  // One line an option, cheapest first: a site with a dearer option that
  // includes free cancellation or breakfast shows it on its own line.
  const sellers = room.opts;
  const anyCancel = room.opts.find((o) => o.freeCancel);
  const cancelBy = anyCancel?.cancelUntil ? cancelDate(anyCancel.cancelUntil, c.checkIn, locale) : null;
  const anyBreakfast = room.opts.some((o) => o.breakfast);
  const day =(d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  const party = c.party?.adults ?? c.adults;
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: hotelName, text: `${hotelName} · ${room.name}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* closed the share sheet */
    }
  };
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={t.bookingDetails} data-room-booking>
      <button type="button" aria-label={t.closeMap} onClick={onClose} className="absolute inset-0 bg-navy-950/70 backdrop-blur-[2px]" />
      <div className="relative flex max-h-[94svh] w-full flex-col overflow-hidden rounded-t-3xl bg-mist-100 shadow-2xl sm:max-w-5xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <button type="button" autoFocus onClick={onClose} className="inline-flex min-h-11 items-center gap-2 text-base font-extrabold text-sun-600 hover:text-sun-700">
            <span aria-hidden="true" className="text-xl leading-none">✕</span>
            {t.close}
          </button>
          <button type="button" onClick={share} className="inline-flex min-h-11 items-center gap-2 text-base font-extrabold text-sun-600 hover:text-sun-700">
            {copied ? t.linkCopied : t.share}
            <span aria-hidden="true" className="text-lg leading-none">⇪</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-8">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
            {/* The sites selling this room: cheapest first, each with «احجز». */}
            <div className="order-1 rounded-2xl bg-white p-4 shadow-sm lg:sticky lg:top-0 lg:order-2">
              <p className="mb-1 font-display text-base font-extrabold leading-snug text-navy-950" dir="auto">
                <bdi>{room.name}</bdi>
              </p>
              <ul className="space-y-1">
                {sellers.map((o, i) => {
                  const go = linkFor(o);
                  return (
                    <SellerRow
                      key={o.key}
                      logo={o.logo}
                      name={go?.label || o.source}
                      total={o.total}
                      notes={[o.freeCancel ? t.freeCancel : "", o.breakfast ? t.breakfastIncluded : ""].filter(Boolean)}
                      url={go?.url ?? null}
                      partner={go?.partner ?? o.source}
                      first={i === 0}
                      c={c}
                    />
                  );
                })}
              </ul>
              {others.length > 0 && (
                <div className="mt-3 border-t border-mist-200 pt-3" data-hotel-only-sites>
                  <p className="font-display text-sm font-extrabold text-navy-950">{t.otherSitesTitle}</p>
                  <p className="mt-0.5 text-xs text-navy-600">{t.otherSitesSub}</p>
                  <ul className="mt-1 space-y-1">
                    {others.map((o) => (
                      <SellerRow key={o.source} logo={o.logo} name={o.label} total={o.total} notes={o.freeCancel ? [t.freeCancel] : []} url={o.url} partner={o.partner} first={false} c={c} />
                    ))}
                  </ul>
                </div>
              )}
              <p className="mt-3 border-t border-mist-100 pt-3 text-[11px] leading-relaxed text-navy-500">{t.roomBookingNote}</p>
            </div>

            {/* The room and the stay (the flight page's fare and segments). */}
            <div className="order-2 space-y-5 lg:order-1">
              <div className="rounded-2xl bg-white p-5 shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-extrabold leading-snug text-navy-950" dir="auto">
                      <bdi>{room.name}</bdi>
                    </p>
                    <ul className="mt-3 space-y-2">
                      {room.guests ? <BookFact ok>{t.roomGuests.replace("{n}", String(room.guests))}</BookFact> : null}
                      <BookFact ok={anyCancel ? true : null}>
                        {anyCancel ? (cancelBy ? t.freeCancelUntil.replace("{date}", cancelBy) : t.freeCancel) + ` · ${t.atSomeSites}` : t.cancelAtSite}
                      </BookFact>
                      <BookFact ok={anyBreakfast ? true : null}>{anyBreakfast ? `${t.breakfastIncluded} · ${t.atSomeSites}` : t.breakfastAtSite}</BookFact>
                      <BookFact ok>{t.taxesIncludedLong}</BookFact>
                    </ul>
                  </div>
                  {room.image && <Photo src={room.image} alt="" className="hidden h-24 w-32 shrink-0 rounded-xl sm:block" />}
                </div>
              </div>

              <div>
                <p className="font-display text-lg font-extrabold text-navy-950">
                  <bdi>{hotelName}</bdi>
                </p>
                <p className="text-sm text-navy-600">
                  {c.nights === 1 ? t.stayTotalOne : nightsLabel(c.nights, t)} · {t.guestsCount.replace("{n}", String(party))}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  {hotel.images[0] ? <Photo src={hotel.images[0].thumb} alt="" className="h-11 w-11 shrink-0 rounded-full" /> : null}
                  <div className="min-w-0">
                    <p className="font-extrabold text-navy-950">
                      <bdi>{hotelName}</bdi>
                    </p>
                    {hotel.stars ? <Stars count={hotel.stars} className="text-xs" /> : null}
                  </div>
                </div>
                <ol className="relative mt-4 space-y-5 ps-7">
                  <span aria-hidden="true" className="absolute bottom-3 start-[9px] top-3 w-0.5 bg-mist-300" />
                  <li className="relative">
                    <span aria-hidden="true" className="absolute -start-7 top-1 h-4 w-4 rounded-full border-[3px] border-navy-300 bg-white" />
                    <p className="text-sm font-extrabold text-navy-950">{t.checkInLabel}</p>
                    <p className="text-sm text-navy-700">
                      <bdi>{day(c.checkIn)}</bdi>
                      {hotel.checkInTime && (
                        <>
                          {" · "}
                          <bdi>{hotel.checkInTime}</bdi>
                        </>
                      )}
                    </p>
                    {hotel.address && (
                      <p className="text-xs text-navy-500">
                        <bdi>{hotel.address}</bdi>
                      </p>
                    )}
                  </li>
                  <li className="relative -ms-7 rounded-xl bg-mist-100 px-4 py-2.5 text-sm font-bold text-navy-800">
                    <span aria-hidden="true">🛏️ </span>
                    {c.nights === 1 ? t.stayTotalOne : nightsLabel(c.nights, t)}
                  </li>
                  <li className="relative">
                    <span aria-hidden="true" className="absolute -start-7 top-1 h-4 w-4 rounded-full border-[3px] border-navy-300 bg-white" />
                    <p className="text-sm font-extrabold text-navy-950">{t.checkOutLabel}</p>
                    <p className="text-sm text-navy-700">
                      <bdi>{day(c.checkOut)}</bdi>
                      {hotel.checkOutTime && (
                        <>
                          {" · "}
                          <bdi>{hotel.checkOutTime}</bdi>
                        </>
                      )}
                    </p>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function NearbyList({ nearby, locale }: { nearby: NonNullable<HotelResult["nearby"]>; locale: "ar" | "en" }) {
  const hp = useDictionary().hotelPrefs;
  return (
    <div className="mt-5">
      <p className="text-sm font-extrabold text-navy-950">{hp.nearbyTitle}</p>
      <ul className="mt-2 divide-y divide-mist-200">
        {nearby.map((n) => (
          <li key={n.name} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="flex min-w-0 items-center gap-2 font-bold text-navy-900">
              <Icon name="pin" className="h-4 w-4 shrink-0 text-navy-400" />
              <bdi className="truncate">{n.name}</bdi>
            </span>
            <span className="shrink-0 text-xs font-semibold text-navy-600">
              {n.how
                .map((w) => `${durationLabel(w.duration, locale)} ${locale === "ar" ? TRANSPORT_AR[w.type.toLowerCase()] ?? "" : w.type.toLowerCase()}`.trim())
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What Booking shows under a hotel and Google gives us in the same answer:
 * what guests say per topic, how the ratings spread, what is around the
 * hotel and how long it takes to get there, and what it does not have.
 */
function HotelInsights({ hotel, locale, part }: { hotel: HotelResult; locale: "ar" | "en"; part: "reviews" | "facts" }) {
  const hp = useDictionary().hotelPrefs;
  const topics = (hotel.topics ?? []).filter((x) => x.positive + x.negative > 0);
  const hist = [...(hotel.ratingsHist ?? [])].sort((a, b) => b.stars - a.stars);
  const histTotal = hist.reduce((n, r) => n + r.count, 0);
  const excluded = amenityLabels(hotel.excluded ?? [], locale, 12);
  const essential = locale === "en" ? hotel.essential ?? [] : [];
  if (part === "reviews" ? !topics.length && !histTotal : !excluded.length && !essential.length && !hotel.eco) return null;
  const box = "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6";
  const h3 = "font-display text-lg font-extrabold text-navy-950";
  return (
    <>
      {part === "reviews" && (topics.length > 0 || histTotal > 0) && (
        <section id="hotel-reviews" className={`${box} scroll-mt-32`}>
          <h3 className={h3}>{hp.topicsTitle}</h3>
          {hotel.reviews ? <p className="mt-1 text-xs font-semibold text-navy-500">{hp.topicsSub.replace("{n}", hotel.reviews.toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US"))}</p> : null}
          {topics.length > 0 && (
            <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {topics.map((x) => {
                const share = Math.round((x.positive / (x.positive + x.negative)) * 100);
                return (
                  <li key={x.name}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-bold text-navy-900">
                        <bdi>{topicLabel(x.name, locale)}</bdi>
                      </span>
                      <span className="flex items-baseline gap-2">
                        <span className="text-[11px] font-semibold text-navy-500">{hp.topicMentions.replace("{n}", String(x.total))}</span>
                        <bdi className="font-extrabold text-navy-950" dir="ltr">{share}%</bdi>
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-rose-100" aria-hidden="true">
                      <div className={`h-full rounded-full ${share >= 80 ? "bg-sea-600" : share >= 60 ? "bg-sun-400" : "bg-rose-500"}`} style={{ width: `${share}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {histTotal > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-bold text-navy-900">{hp.histTitle}</p>
              <ul className="space-y-1.5">
                {hist.map((r) => (
                  <li key={r.stars} className="grid grid-cols-[2.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs font-bold text-navy-700">
                    <span dir="ltr">{r.stars} ★</span>
                    <span className="h-2 overflow-hidden rounded-full bg-mist-200" aria-hidden="true">
                      <span className="block h-full rounded-full bg-sun-400" style={{ width: `${(r.count / histTotal) * 100}%` }} />
                    </span>
                    <span className="text-end">{Math.round((r.count / histTotal) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {part === "facts" && (excluded.length > 0 || essential.length > 0 || hotel.eco) && (
        <section className={box}>
          {hotel.eco && <p className="mb-3 inline-flex rounded-full bg-sea-50 px-3 py-1.5 text-xs font-extrabold text-sea-800 ring-1 ring-sea-200">{hp.ecoBadge}</p>}
          {essential.length > 0 && (
            <>
              <h3 className={h3}>{hp.essentialTitle}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {essential.map((e) => (
                  <li key={e} className="rounded-full bg-mist-100 px-3 py-1.5 text-xs font-bold text-navy-800">
                    {e}
                  </li>
                ))}
              </ul>
            </>
          )}
          {excluded.length > 0 && (
            <>
              <h3 className={`${h3} ${essential.length ? "mt-4" : ""}`}>{hp.excludedTitle}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {excluded.map((a) => (
                  <li key={a} className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 ring-1 ring-rose-200">
                    <span aria-hidden="true">✕</span>
                    {a}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}

function DetailSkeleton({ t }: { t: T }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <Shimmer className="h-[260px] w-full sm:h-[400px]" />
        <Shimmer className="h-40 w-full" />
      </div>
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-navy-700">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />
          {t.checking}
        </p>
        <Shimmer className="mb-3 h-24 w-full" />
        <Shimmer className="h-24 w-full" />
      </div>
    </div>
  );
}

/* ───────────────────────────── the view ───────────────────────────── */

export default function HotelPrices(
  props: Common & {
    /** The hotel's name. */
    query: string;
    /** What the price search asks: the name plus where the hotel is, when known. */
    priceQuery?: string;
    /** Shown when nothing could be checked at all: the partner buttons. */
    fallback: React.ReactNode;
    /** Google's id for the hotel, when it was picked from our list («اختر»). */
    token?: string;
    /** Our slug for the hotel's city: the centre for the distance and the map. */
    citySlug?: string;
    /** A hotel chosen from the «more hotels» list: its facts kept under this key. */
    snapKey?: string;
  }
) {
  const { query, priceQuery, fallback, token, citySlug, snapKey, ...c } = props;
  // The list's facts for this hotel (same tab), shown while the answer loads.
  // (This page renders in the browser only: it reads the query string.)
  const snap = useMemo(() => (typeof window === "undefined" ? null : recallHotel(token ?? snapKey)), [token, snapKey]);
  const url = useMemo(() => {
    // By its id: the same search (and cache) as the list's «قارن الأسعار».
    // With its Agoda id when the list knew it: the server adds Agoda's live
    // rate whenever Google's sellers lack Agoda (audit 8 Dec 2026).
    if (token) return apiUrl(c, { q: (priceQuery || query).slice(0, 120), token, ...(snap?.agodaId ? { ag: String(snap.agodaId) } : {}) });
    const p = apiUrl(c, { q: (priceQuery || query).slice(0, 120), one: "1", ...(snap?.agodaId ? { ag: String(snap.agodaId) } : {}) });
    // By name: the hotel at its known place (Google may know it by another name).
    if (snap?.lat == null || snap.lng == null) return p;
    const more = new URLSearchParams({ near: `${snap.lat.toFixed(6)},${snap.lng.toFixed(6)}` });
    for (const n of [snap.nameAr, snap.name].filter((n): n is string => Boolean(n) && n !== query).slice(0, 2)) more.append("alt", n);
    return `${p}&${more.toString()}`;
    // c is rebuilt each render; its fields are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, priceQuery, token, snap, c.checkIn, c.checkOut, c.adults, c.childrenAges]);
  const centre = citySlug ? CITY_COORDS[citySlug] : undefined;

  const [state, setState] = useState<{ url: string; result: HotelSearch | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetchSearch(url).then((result) => {
      if (live) setState({ url, result });
    });
    return () => {
      live = false;
    };
  }, [url]);

  if (!state || state.url !== url) {
    return snap ? <HotelDetail hotel={snap} c={c} checkedAt={new Date().toISOString()} centre={centre} checking /> : <DetailSkeleton t={c.t} />;
  }

  const result = state.result;
  // Asked by name (no Google id): only that hotel, never another one Google
  // answered instead (checked by place against the list's facts, else by name).
  const first = result?.hotels.find((h) => h.name);
  const at = snap?.lat != null && snap.lng != null ? { lat: snap.lat, lng: snap.lng } : null;
  const found = first && (token || sameHotel(first, `${query} ${snap?.name ?? ""}`, at)) ? first : undefined;
  // No search left: the list's own facts and offers (checked minutes ago).
  if (!found && snap) return <HotelDetail hotel={snap} c={c} checkedAt={new Date().toISOString()} centre={centre} />;
  // The rating stays the one the card showed (hotelScore.ts): Google's answer
  // fills the page, never swaps the figure the traveller tapped.
  const hotel = found && snap ? { ...snap, ...found, lat: found.lat ?? snap.lat, lng: found.lng ?? snap.lng, nameAr: found.nameAr || snap.nameAr, images: found.images.length ? found.images : snap.images, agodaId: found.agodaId ?? snap.agodaId, score: hotelScore(snap) ?? hotelScore(found), offers: withListOffers(found.offers, snap.offers) } : found;
  if (!result || !hotel) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5 sm:p-8">
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-mist-100 text-navy-600">
          <Icon name="hotel" className="h-6 w-6" />
        </span>
        <p className="font-display text-lg font-extrabold text-navy-950">{c.t.unavailableTitle}</p>
        <p className="mx-auto mb-5 mt-1.5 max-w-lg text-sm text-navy-600">{c.t.unavailable}</p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-navy-900 px-5 py-3 text-sm font-extrabold text-white"
          >
            {c.t.retry}
          </button>
          {c.alternatives ? (
            <a href={c.alternatives.href} className="rounded-xl bg-sun-400 px-5 py-3 text-sm font-extrabold text-navy-950">
              {c.t.cityAlternatives.replace("{city}", c.alternatives.city)}
            </a>
          ) : (
            fallback
          )}
        </div>
      </div>
    );
  }
  // A name Google read as several hotels: the first is the best match for
  // a name picked from its own suggestions.
  return <HotelDetail hotel={hotel} c={c} checkedAt={result.checkedAt} centre={centre} />;
}
