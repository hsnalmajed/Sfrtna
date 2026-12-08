"use client";

import FavButton from "@/components/member/FavButton";
import { countLabel, nightsLabel } from "@/lib/format";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { HotelResult, HotelSearch } from "@/lib/providers/serpapi";
import { hotelPartnerLinks } from "@/lib/affiliateLinks";
import type { Dictionary } from "@/lib/dictionaries";
import { amenityGroupLabel, amenityLabel, amenityLabels, keyAmenities } from "@/lib/hotelAmenities";
import Icon from "@/components/ui/Icon";
import PartnerLink from "@/components/PartnerLink";
import ScrollRow from "@/components/ui/ScrollRow";
import { useDictionary } from "@/lib/dict/context";
import { TRANSPORT_AR, durationLabel, topicLabel } from "@/lib/hotelFacets";
import { sameHotel } from "@/lib/sameHotel";
import { CITY_COORDS } from "@/data/cityCoords";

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
    sessionStorage.setItem(SNAP + h.token, JSON.stringify(h));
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

export function ratingWord(r: number, t: T) {
  if (r >= 4.5) return t.ratingExcellent;
  if (r >= 4) return t.ratingVeryGood;
  if (r >= 3.5) return t.ratingGood;
  return "";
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

export function Rating({ hotel, c, size = "md" }: { hotel: HotelResult; c: Common; size?: "md" | "lg" }) {
  if (!hotel.rating) return null;
  const word = ratingWord(hotel.rating, c.t);
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`rounded-lg bg-navy-900 font-extrabold text-white ${size === "lg" ? "px-2.5 py-1 text-base" : "px-2 py-0.5 text-sm"}`}
        dir="ltr"
      >
        {hotel.rating.toFixed(1)}
      </span>
      <span className="text-sm font-bold text-navy-900">{word}</span>
      {hotel.reviews ? (
        <span className="text-xs text-navy-500">{c.t.reviews.replace("{count}", hotel.reviews.toLocaleString(nf(c.locale)))}</span>
      ) : null}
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

export function PriceRows({
  hotel,
  c,
  checkedAt,
  compact,
  expanded,
}: {
  hotel: HotelResult;
  c: Common;
  checkedAt: string;
  compact?: boolean;
  /** Every site in view from the start (the hotel page's prices section). */
  expanded?: boolean;
}) {
  const { t, locale } = c;
  const offers = siteOffers(hotel, c);
  // In view: the cheapest, our partners and the well-known names; the rest
  // a tap away. Order stays by price either way.
  const [all, setAll] = useState(Boolean(expanded));
  const pinned = offers.filter((o, i) => i === 0 || o.earns || o.known);
  const shown = all ? offers : pinned;
  const hiddenCount = offers.length - pinned.length;
  const time = new Date(checkedAt).toLocaleTimeString(nf(locale), { hour: "2-digit", minute: "2-digit" });
  if (!offers.length) {
    return (
      <div>
        <p className="text-sm font-semibold text-navy-700">{t.noPartnerPrice}</p>
      </div>
    );
  }
  const strictlyCheapest = offers.length > 1 && offers[0].total < offers[1].total;
  return (
    <div className="space-y-2">
      {shown.map((o, i) => {
        const best = o === offers[0];
        const over = c.budget > 0 ? o.total - c.budget : 0;
        const button = `inline-flex shrink-0 items-center justify-center gap-1 rounded-xl font-extrabold transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
          compact ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm"
        } ${best ? "bg-sun-400 text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300" : "bg-white text-navy-900 ring-1 ring-mist-200 hover:ring-navy-300"}`;
        return (
          <div
            key={`${o.label}-${i}`}
            className={`flex items-center justify-between gap-3 rounded-xl ring-1 ${compact ? "p-2.5" : "p-3.5"} ${
              best ? "bg-sun-50 ring-sun-300" : "bg-mist-50 ring-mist-200"
            }`}
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-navy-800">
                <bdi className="truncate">{o.label}</bdi>
                {best && strictlyCheapest && (
                  <span className="rounded-full bg-sun-400 px-2 py-0.5 text-[11px] font-extrabold text-navy-950">{t.cheapest}</span>
                )}
              </p>
              <p className={`font-display font-extrabold text-navy-950 ${compact ? "text-base" : "text-xl"}`}>{money(o.total, locale)}</p>
              {!compact && c.nights > 1 && (
                <p className="text-xs text-navy-600">{t.perNight.replace("{amount}", money(o.total / c.nights, locale))}</p>
              )}
              {c.budget > 0 && (
                <p className={`mt-0.5 text-xs font-bold ${over > 0 ? "text-rose-700" : "text-sea-700"}`}>
                  {over > 0 ? t.overBudget.replace("{amount}", money(over, locale)) : `✓ ${t.withinBudget}`}
                </p>
              )}
            </div>
            {o.url ? (
              <PartnerLink partner={o.partner} href={o.url} className={button}>
                {t.viewPrice}
                <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>
              </PartnerLink>
            ) : null}
          </div>
        );
      })}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-navy-800 ring-1 ring-mist-200 transition hover:ring-navy-300"
        >
          {all ? t.fewerPartners : t.moreSites.replace("{count}", String(hiddenCount))}
          <span aria-hidden="true">{all ? "▴" : "▾"}</span>
        </button>
      )}
      <p className="text-[11px] leading-relaxed text-navy-500">
        {c.nights === 1 ? t.stayTotalOne : t.stayTotal.replace("{nights}", nightsLabel(c.nights, t))}
        {(c.rooms ?? 1) > 1 && ` · ${t.roomsPriced.replace(/\{count\}/g, String(c.rooms))}`} · {t.checkedAtAll.replace("{time}", time)}
      </p>
    </div>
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
  const amenities = amenityLabels(hotel.amenities, locale, 40);
  const key = keyAmenities(hotel.amenities, locale);
  const offers = siteOffers(hotel, c);
  const best = offers[0];
  const hasMap = hotel.lat != null && hotel.lng != null;
  const km = hasMap && centre ? kmBetween(centre, { lat: hotel.lat!, lon: hotel.lng! }) : null;
  const kmText = km == null ? "" : km < 10 ? km.toFixed(1) : String(Math.round(km));
  const nearby = hotel.nearby ?? [];
  const rooms = hotel.rooms ?? [];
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
  const hasReviews = Boolean((hotel.topics ?? []).some((x) => x.positive + x.negative > 0) || (hotel.ratingsHist ?? []).some((r) => r.count > 0));
  const nav = [
    { id: "hotel-overview", label: t.navOverview, show: true },
    { id: "hotel-prices", label: rooms.length ? t.navRooms : t.navPrices, show: true },
    { id: "hotel-reviews", label: t.navReviews, show: hasReviews },
    { id: "hotel-location", label: t.navLocation, show: nearby.length > 0 || hasMap },
    { id: "hotel-facilities", label: t.navFacilities, show: amenities.length > 0 || groups.length > 0 },
  ].filter((n) => n.show);
  const box = "scroll-mt-32 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6";
  const h3 = "font-display text-lg font-extrabold text-navy-950";
  const arrow = <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span>;
  const mapsHref = hasMap ? `https://www.google.com/maps/search/?api=1&query=${hotel.lat},${hotel.lng}` : "";
  return (
    <div>
      {/* Jump to a part of the page, as Booking does under its photos. */}
      <nav aria-label={t.navOverview} className="sticky top-16 z-20 -mx-4 mb-4 hidden border-b sm:block border-mist-200 bg-mist-50/95 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:bg-white/95">
        <ScrollRow className="flex gap-1 px-4">
          {nav.map((n) => (
            <a key={n.id} href={`#${n.id}`} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-3 text-sm font-bold text-navy-700 hover:text-navy-950">
              {n.label}
            </a>
          ))}
        </ScrollRow>
      </nav>

      {/* 1 · Name, then photos with the side column (rating, map, best price) — Booking's top. */}
      <div id="hotel-overview" className="scroll-mt-32">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Stars count={hotel.stars} className="text-sm" />
            <h2 className="font-display text-h3 font-extrabold text-navy-950">
              <bdi>{(locale === "ar" && hotel.nameAr) || hotel.name}</bdi>
            </h2>
            {locale === "ar" && hotel.nameAr && (
              <p className="text-sm font-semibold text-navy-500" dir="ltr">
                {hotel.name}
              </p>
            )}
            {hotel.address && (
              <p className="mt-1.5 flex items-start gap-1.5 text-sm text-navy-600">
                <Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0 text-navy-400" />
                <bdi>{hotel.address}</bdi>
                {km != null && <span className="whitespace-nowrap font-bold text-navy-700">· {t.fromCentreShort.replace("{km}", kmText)}</span>}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <FavButton locale={c.locale} fav={{ type: "hotel", name: hotel.name, area: "", label: hotel.nameAr || undefined }} />
            {best?.url && (
              <a href="#hotel-prices" className="hidden min-h-11 items-center gap-1.5 rounded-xl bg-sun-400 sm:inline-flex px-5 text-sm font-extrabold text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300">
                {t.bookNow}
              </a>
            )}
          </div>
        </div>

        {/* Phone: photos, price, map, then what the hotel offers. Wide: photos
            and the offers in one column, price and map beside them, same height. */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_1fr]">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <Gallery hotel={hotel} t={t} />
          </div>
            {/* 3 · What the hotel offers, under the photos: it fills the column
                beside the rating and the map (owner, 8 Nov: «الفراغ»). */}
            {(key.length > 0 || hotel.locationRating) && (
              <section className="flex flex-col rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5 lg:order-none lg:col-start-1 lg:row-start-2">
                <p className="mb-3 text-sm font-extrabold text-navy-950">{t.highlightsTitle}</p>
                <ScrollRow
                  role="list"
                  outerClassName="-mx-4 sm:mx-0 sm:flex-1"
                  className="flex gap-2 px-4 pb-1 sm:grid sm:h-full sm:grid-cols-3 sm:content-start sm:overflow-visible sm:px-0 xl:grid-cols-4"
                >
                  {key.map((k) => (
                    <li
                      key={k.label}
                      className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold ring-1 ${k.free ? "bg-sea-50 text-sea-900 ring-sea-200" : "bg-mist-50 text-navy-800 ring-mist-200"}`}
                    >
                      <span aria-hidden="true" className="text-base">{k.icon}</span>
                      <span className="leading-tight">{k.label}</span>
                    </li>
                  ))}
                  {hotel.locationRating ? (
                    <li className="flex min-h-12 shrink-0 items-center gap-2.5 rounded-xl bg-mist-50 px-3 py-2 text-sm font-bold text-navy-800 ring-1 ring-mist-200">
                      <span aria-hidden="true" className="text-base">🗺️</span>
                      <span className="leading-tight">
                        {t.locationLabel}: {hotel.locationRating.toFixed(1)} / 5
                      </span>
                    </li>
                  ) : null}
                </ScrollRow>
                {(hotel.checkInTime || hotel.checkOutTime) && (
                  <p className="mt-3 border-t border-mist-100 pt-3 text-xs font-semibold text-navy-600">
                    {hotel.checkInTime && (
                      <>
                        🛎️ {t.checkInLabel}: <bdi>{hotel.checkInTime}</bdi>
                      </>
                    )}
                    {hotel.checkInTime && hotel.checkOutTime && "  ·  "}
                    {hotel.checkOutTime && (
                      <>
                        🧳 {t.checkOutLabel}: <bdi>{hotel.checkOutTime}</bdi>
                      </>
                    )}
                  </p>
                )}
              </section>
            )}
          <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
              <Rating hotel={hotel} c={c} size="lg" />
              {best && (
                <div className="mt-4 border-t border-mist-100 pt-4">
                  <p className="text-xs font-bold text-navy-500">{t.bestPriceTitle}</p>
                  <p className="mt-0.5 text-sm font-bold text-navy-800">
                    <bdi>{t.atSite.replace("{site}", best.label)}</bdi>
                  </p>
                  <p className="font-display text-2xl font-black text-navy-950">{money(best.total, locale)}</p>
                  {hotel.dealPct ? (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-sea-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                      <span aria-hidden="true">🔥</span>
                      {t.dealLess.replace("{pct}", String(hotel.dealPct))}
                    </p>
                  ) : null}
                  <p className="text-xs text-navy-600">{c.nights === 1 ? t.stayTotalOne : t.stayTotal.replace("{nights}", nightsLabel(c.nights, t))}</p>
                  {hotel.typical && (
                    <p className="mt-1 text-xs font-semibold text-navy-500">
                      {t.typicalRange.replace("{low}", money(hotel.typical.low, locale)).replace("{high}", money(hotel.typical.high, locale))}
                    </p>
                  )}
                  {offers.length > 1 && (
                    <a href="#hotel-prices" className="mt-3 flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-4 text-sm font-extrabold text-white hover:bg-navy-800">
                      {rooms.length ? t.seeRoomsCount.replace("{n}", String(new Set(rooms.map((r) => r.name)).size)) : t.compareSites.replace("{count}", String(offers.length))}
                    </a>
                  )}
                  {checking && (
                    <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-navy-600">
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-navy-200 border-t-sun-500" aria-hidden="true" />
                      {t.checking}
                    </p>
                  )}
                </div>
              )}
            </div>
            {/* 2 · The map, small, beside the photos. */}
            {hasMap && (
              <div className="flex flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                <div className="relative min-h-44 flex-1">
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

      {/* Booking's phone bar: always in reach, opens the rooms. */}
      {best && (
        <div className="fixed inset-x-0 bottom-[var(--app-tabbar,0px)] z-30 border-t border-mist-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_24px_-12px_rgb(10_30_60/0.25)] sm:hidden">
          <p className="mb-1.5 text-xs font-bold text-emerald-700">
            ✓ {t.bkLiveFrom.replace("{sites}", countLabel(offers.length, { one: t.bkSiteOne, two: t.bkSiteTwo, few: t.bkSitesFew, many: t.bkSitesMany }))}
          </p>
          <a href="#hotel-prices" className="flex min-h-12 items-center justify-center rounded-xl bg-sun-500 text-base font-extrabold text-white active:bg-sun-600">
            {t.bkChooseRoom}
          </a>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-5 pb-28 sm:pb-0">
        {/* 4 · The hotel's own description. */}
        {hotel.description && (
          <section className={box}>
            {hotel.description && (
              <>
                <h3 className={h3}>{t.descriptionTitle}</h3>
                {locale === "ar" && <p className="mt-1 text-xs font-semibold text-navy-500">{t.descriptionEnglish}</p>}
                <p className="mt-2 text-sm leading-relaxed text-navy-700" dir="ltr" lang="en">
                  {hotel.description}
                </p>
              </>
            )}
          </section>
        )}

        {/* 5 · Rooms and prices, once (owner, 7 Nov: two price lists confused).
            With Google's rooms: each room at its lowest price and «اختر», which
            opens that room's booking details (every site, «احجز»). Without: the
            hotel's price on every site. */}
        {rooms.length > 0 ? (
          <section id="hotel-prices" className={box}>
            <RoomsTable rooms={rooms} offers={offers} c={c} hotel={hotel} />
          </section>
        ) : (
          <section id="hotel-prices" className={box}>
            <h3 className={h3}>{t.pricesTitle}</h3>
            <p className="mb-4 mt-1 text-sm text-navy-600">{t.allSitesSub}</p>
            <PriceRows hotel={hotel} c={c} checkedAt={checkedAt} expanded />
            {!offers.length && c.alternatives && (
              <a
                href={c.alternatives.href}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sun-400 px-4 text-sm font-extrabold text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300"
              >
                {t.cityAlternatives.replace("{city}", c.alternatives.city)}
                {arrow}
              </a>
            )}
            {best?.url && (
              <PartnerLink
                partner={best.partner}
                href={best.url}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-extrabold text-navy-900 ring-1 ring-mist-300 transition hover:ring-navy-400"
              >
                <span aria-hidden="true">🛏️</span>
                {t.seeRooms}
                <bdi className="font-semibold text-navy-500">({best.label})</bdi>
                {arrow}
              </PartnerLink>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-navy-500">{t.roomsAtSite}</p>
          </section>
        )}

        {/* 6 · What guests talk about. */}
        <HotelInsights hotel={hotel} locale={locale} part="reviews" />

        {/* 7 · Around the hotel. */}
        {(nearby.length > 0 || hasMap) && (
          <section id="hotel-location" className={box}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className={h3}>{t.mapTitle}</h3>
              {km != null && <p className="text-sm font-bold text-navy-600">{t.fromCentreShort.replace("{km}", kmText)}</p>}
            </div>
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

        {/* 8 · Every facility. */}
        {groups.length > 0 ? (
          <section id="hotel-facilities" className={box}>
            <h3 className={h3}>{t.allAmenitiesTitle}</h3>
            <div className="mt-4 columns-1 gap-6 sm:columns-2 lg:columns-3">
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
          </section>
        ) : amenities.length > 0 && (
          <section id="hotel-facilities" className={box}>
            <h3 className={h3}>{t.allAmenitiesTitle}</h3>
            <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {amenities.map((a) => (
                <li key={a} className="flex items-center gap-2 text-sm font-semibold text-navy-800">
                  <Icon name="check" className="h-4 w-4 shrink-0 text-sea-600" />
                  {a}
                </li>
              ))}
            </ul>
          </section>
        )}
        <HotelInsights hotel={hotel} locale={locale} part="facts" />

        {/* 9 · Check-in and check-out (Booking's «house rules», the part we hold). */}
        {(hotel.checkInTime || hotel.checkOutTime) && (
          <section className={box}>
            <h3 className={h3}>{t.checkTimesTitle}</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {hotel.checkInTime && (
                <div className="flex items-center gap-3 rounded-xl bg-mist-50 p-3.5 ring-1 ring-mist-200">
                  <span aria-hidden="true" className="text-xl">🛎️</span>
                  <div>
                    <dt className="text-xs font-bold text-navy-500">{t.checkInLabel}</dt>
                    <dd className="font-display text-base font-extrabold text-navy-950">
                      <bdi>{hotel.checkInTime}</bdi>
                    </dd>
                  </div>
                </div>
              )}
              {hotel.checkOutTime && (
                <div className="flex items-center gap-3 rounded-xl bg-mist-50 p-3.5 ring-1 ring-mist-200">
                  <span aria-hidden="true" className="text-xl">🧳</span>
                  <div>
                    <dt className="text-xs font-bold text-navy-500">{t.checkOutLabel}</dt>
                    <dd className="font-display text-base font-extrabold text-navy-950">
                      <bdi>{hotel.checkOutTime}</bdi>
                    </dd>
                  </div>
                </div>
              )}
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}

/** "Dec 5" (Google, English) → the page's own date, in the year of the stay. */
function cancelDate(d: string, checkIn: string, locale: "ar" | "en"): string {
  const m = /^([A-Za-z]{3})\w*\s+(\d{1,2})$/.exec(d.trim());
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const mi = m ? months.indexOf(m[1].toLowerCase()) : -1;
  if (!m || mi < 0) return d;
  const ci = new Date(`${checkIn}T00:00:00Z`);
  let y = Number.isFinite(ci.getTime()) ? ci.getUTCFullYear() : new Date().getUTCFullYear();
  // Free cancellation ends before the stay: December before a January stay is last year.
  if (Number.isFinite(ci.getTime()) && mi > ci.getUTCMonth()) y -= 1;
  return new Date(Date.UTC(y, mi, Number(m[2]))).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

type RoomOpt = { key: string; source: string; link: string | null; total: number; freeCancel: boolean; cancelUntil: string | null; breakfast: boolean; logo: string };
type RoomRow = { name: string; image: string; guests: number | null; opts: RoomOpt[] };

/**
 * Rooms as Booking lists them (owner, 7 Nov): one line a room — its photo,
 * who it sleeps, what its cheapest option includes, the lowest price on
 * any site — and «اختر». «اختر» opens the room's booking details, like a
 * flight's: the stay, then every site's price for that room with what it
 * includes and «احجز», which goes to that site.
 */
function RoomsTable({ rooms, offers, c, hotel }: { rooms: NonNullable<HotelResult["rooms"]>; offers: SiteOffer[]; c: Common; hotel: HotelResult }) {
  const hotelPhoto = hotel.images[0]?.thumb ?? "";
  const { t, locale } = c;
  const [allRooms, setAllRooms] = useState(false);
  const [picked, setPicked] = useState<RoomRow | null>(null);
  const byName = new Map<string, RoomRow>();
  for (const r of rooms) {
    const row = byName.get(r.name) ?? { name: r.name, image: "", guests: null, opts: [] };
    row.image ||= r.image;
    row.guests ??= r.guests;
    const rates = r.rates?.length ? r.rates : [{ total: r.total, perNight: r.perNight, guests: r.guests, freeCancel: false, cancelUntil: null, cancelUntilTime: null, breakfast: false }];
    rates.forEach((x, i) => {
      const one = x.total ?? (x.perNight ? x.perNight * c.nights : null);
      if (!one) return;
      row.opts.push({ key: `${r.source}-${i}`, source: r.source, link: r.link, total: forRooms(one, c), freeCancel: x.freeCancel, cancelUntil: x.cancelUntil, breakfast: x.breakfast, logo: r.logo ?? "" });
    });
    byName.set(r.name, row);
  }
  const rows = [...byName.values()]
    .filter((r) => r.opts.length)
    .map((r) => ({ ...r, opts: r.opts.sort((a, b) => a.total - b.total) }))
    .sort((a, b) => a.opts[0].total - b.opts[0].total);
  if (!rows.length) return null;
  // Some sites (TUI, Clicktrip…) give the hotel's price but not the room
  // (owner, 8 Nov: «833 في الأعلى و956 في الأسفل»). Their offers are one more
  // row, «أي غرفة», so the page's lowest price is in this list too, and the
  // order stays by price; «اختر» there shows every site's price for the hotel.
  const anyRoom: RoomRow | null = offers.length
    ? {
        name: t.anyRoomTitle,
        image: hotelPhoto,
        guests: null,
        opts: offers.map((o, i) => ({ key: `any-${i}`, source: o.label, link: o.url, total: o.total, freeCancel: false, cancelUntil: null, breakfast: false, logo: o.logo })),
      }
    : null;
  const all = (anyRoom ? [...rows, anyRoom] : rows).sort((a, b) => a.opts[0].total - b.opts[0].total);
  const shown = allRooms ? all : all.slice(0, 6);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg font-extrabold text-navy-950">{t.roomsTitle}</h3>
        <p className="text-xs font-bold text-navy-500">{t.roomTypesCount.replace("{n}", String(rows.length))}</p>
      </div>
      <p className="mb-4 text-sm text-navy-600">{t.roomsSub.replace("{nights}", c.nights === 1 ? t.stayTotalOne : nightsLabel(c.nights, t))}</p>
      {/* Booking's rooms: a card per room, its option box with ✓ lines, the
          price for the stay and «اختر» → the sites that sell it. */}
      <ul className="space-y-3">
        {shown.map((r) => {
          const low = r.opts[0];
          const sites = new Set(r.opts.map((o) => o.source)).size;
          const anyCancel = r.opts.some((o) => o.freeCancel);
          const anyBreakfast = r.opts.some((o) => o.breakfast);
          const isAny = r === anyRoom;
          return (
            <li key={r.name} className="rounded-2xl bg-white p-3 ring-1 ring-mist-300 sm:p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-display text-base font-extrabold leading-snug text-navy-500" dir="auto">
                    <bdi>{r.name}</bdi>
                  </p>
                  {isAny && <p className="text-xs leading-snug text-navy-600">{t.anyRoomSub}</p>}
                  {r.guests ? (
                    <p className="flex items-center gap-1.5 text-[13px] text-navy-800">
                      <span aria-hidden="true">👥</span>
                      {t.roomGuests.replace("{n}", String(r.guests))}
                    </p>
                  ) : null}
                </div>
                {r.image ? (
                  <Photo src={r.image} alt="" className="h-16 w-16 shrink-0 rounded-lg sm:h-20 sm:w-24" />
                ) : (
                  <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-mist-100 text-xl" aria-hidden="true">🛏️</span>
                )}
              </div>
              <div className="mt-3 rounded-xl p-3 ring-1 ring-mist-300">
                {(anyCancel || anyBreakfast) && (
                  <ul className="mb-2 space-y-0.5 text-[13px] font-bold text-emerald-700">
                    {anyCancel && <li>✓ {t.freeCancelOption}</li>}
                    {anyBreakfast && <li>✓ {t.breakfastOption}</li>}
                  </ul>
                )}
                <p className="text-xs text-navy-600">
                  {sites === 1 ? t.roomFromOne.replace("{site}", low.source) : t.roomFrom.replace("{n}", String(sites))} · {c.nights === 1 ? t.stayTotalOne : nightsLabel(c.nights, t)}
                </p>
                <p className="font-display text-xl font-black leading-tight text-navy-950">{money(low.total, locale)}</p>
                <p className="text-[11px] text-navy-500">{t.bkTaxes}</p>
                <button
                  type="button"
                  onClick={() => setPicked(r)}
                  className="mt-2.5 flex min-h-11 w-full items-center justify-center rounded-lg bg-sun-500 text-base font-extrabold text-white transition hover:bg-sun-600 sm:ms-auto sm:w-48"
                >
                  {t.choose}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {all.length > 6 && (
        <button
          type="button"
          onClick={() => setAllRooms((v) => !v)}
          aria-expanded={allRooms}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-extrabold text-navy-900 ring-1 ring-mist-300 hover:ring-navy-400"
        >
          {allRooms ? t.fewerRoomOptions : t.allRooms.replace("{n}", String(all.length))}
          <span aria-hidden="true">{allRooms ? "▴" : "▾"}</span>
        </button>
      )}
      {picked && <RoomBooking room={picked} offers={offers} c={c} hotel={hotel} anyRoom={picked === anyRoom} onClose={() => setPicked(null)} />}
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
 * check-out); on the other every site's price, cheapest first, each with
 * its button to that site, six and «المزيد».
 */
function RoomBooking({ room, offers, c, hotel, anyRoom, onClose }: { room: RoomRow; offers: SiteOffer[]; c: Common; hotel: HotelResult; anyRoom: boolean; onClose: () => void }) {
  const { t, locale } = c;
  const [more, setMore] = useState(false);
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
  const sellers = room.opts.slice(0, 20);
  const shown = more ? sellers : sellers.slice(0, 6);
  const anyCancel = room.opts.find((o) => o.freeCancel);
  const anyBreakfast = room.opts.some((o) => o.breakfast);
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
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
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={t.bookingDetails}>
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
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
            {/* The sites: cheapest first, each with its button (the flight page's sellers). */}
            <div className="order-1 rounded-2xl bg-white p-4 shadow-sm lg:sticky lg:top-0 lg:order-2">
              <ul className="space-y-1">
                {shown.map((o, i) => {
                  const go = linkFor(o);
                  return (
                    <li key={o.key} className="flex items-center justify-between gap-3 rounded-xl px-1 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <SiteLogo src={o.logo} name={go?.label || o.source} />
                        <div className="min-w-0">
                          <p className="whitespace-nowrap font-display text-lg font-black leading-tight text-navy-950">{money(o.total, locale)}</p>
                          <p className="truncate text-xs font-semibold text-navy-600">
                            <bdi>{go?.label || o.source}</bdi>
                          </p>
                          {(o.freeCancel || o.breakfast) && (
                            <p className="mt-0.5 text-[11px] font-bold text-sea-700">
                              {[o.freeCancel ? t.freeCancel : "", o.breakfast ? t.breakfastIncluded : ""].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>
                      {go && (
                        <PartnerLink
                          partner={go.partner}
                          href={go.url}
                          className={`inline-flex min-h-10 min-w-[104px] shrink-0 items-center justify-center rounded-full px-5 text-sm font-extrabold transition ${i === 0 ? "bg-sun-400 text-navy-950 hover:bg-sun-300" : "bg-mist-200 text-navy-900 hover:bg-mist-300"}`}
                        >
                          {t.bookShort}
                        </PartnerLink>
                      )}
                    </li>
                  );
                })}
              </ul>
              {sellers.length > 6 && (
                <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="mt-1 inline-flex min-h-10 items-center gap-1.5 px-1 text-sm font-extrabold text-navy-900 hover:underline">
                  {more ? t.fewer : t.moreSellers.replace("{n}", String(sellers.length - 6))}
                  <span aria-hidden="true">{more ? "⌃" : "⌄"}</span>
                </button>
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
                      {anyRoom && <BookFact ok={null}>{t.anyRoomSub}</BookFact>}
                      {!anyRoom && (
                        <BookFact ok={anyCancel ? true : null}>
                          {anyCancel ? (anyCancel.cancelUntil ? t.freeCancelUntil.replace("{date}", cancelDate(anyCancel.cancelUntil, c.checkIn, locale)) : t.freeCancel) + ` · ${t.atSomeSites}` : t.cancelAtSite}
                        </BookFact>
                      )}
                      {!anyRoom && <BookFact ok={anyBreakfast ? true : null}>{anyBreakfast ? `${t.breakfastIncluded} · ${t.atSomeSites}` : t.breakfastAtSite}</BookFact>}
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
  const hotel = found && snap ? { ...snap, ...found, lat: found.lat ?? snap.lat, lng: found.lng ?? snap.lng, nameAr: found.nameAr || snap.nameAr, images: found.images.length ? found.images : snap.images, agodaId: found.agodaId ?? snap.agodaId } : found;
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
