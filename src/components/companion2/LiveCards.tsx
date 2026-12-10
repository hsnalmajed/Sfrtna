"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { useFallbackFares, type FallbackFlight, type FallbackRoute } from "@/components/FallbackFlights";
import { ourSellerLinks } from "@/lib/flightSellers";
import type { FlightSearch } from "@/lib/searchUrls";
import Icon from "@/components/ui/Icon";

const nf = (locale: Locale) => (locale === "ar" ? "ar-SA-u-nu-latn" : "en-US");
const money = (n: number, cur: string, locale: Locale) => `${Math.round(n).toLocaleString(nf(locale))} ${cur}`;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

/** How long a live search has been running: the wait is shown as it is (prices can take ~40 s). */
function useSeconds(running: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    const id = setInterval(() => setN(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [running]);
  return running ? n : 0;
}

function Waiting({ label }: { label: string }) {
  const s = useSeconds(true);
  return (
    <div className="space-y-2 p-3" aria-live="polite" data-c2-loading>
      <p className="flex items-center gap-2 text-[13px] font-semibold text-navy-600">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-sun-400" />
        {label}
        {s > 2 && <span className="tabular-nums text-navy-400">{s}s</span>}
      </p>
      {[0, 1].map((i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-mist-100" />
      ))}
    </div>
  );
}

/** The card's frame: a title row, the rows, then one footer row of actions. */
export function CardFrame({ icon, title, sub, children, foot }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; sub?: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-[0_6px_24px_-16px_rgba(4,24,47,0.45)] ring-1 ring-mist-200" data-c2-card>
      <header className="flex items-center gap-2.5 border-b border-mist-100 px-3.5 py-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-50 text-navy-700">
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-extrabold leading-tight text-navy-900">{title}</h3>
          {sub && <p className="truncate text-[12px] text-navy-500">{sub}</p>}
        </div>
      </header>
      {children}
      {foot && <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-mist-100 bg-mist-50/60 px-3.5 py-2.5">{foot}</footer>}
    </section>
  );
}

const btnSun = "inline-flex min-h-[44px] items-center justify-center rounded-xl bg-sun-400 px-4 text-[14px] font-bold text-navy-990 hover:bg-sun-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50";
const btnLine = "inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-[14px] font-semibold text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-300/50";
export { btnSun, btnLine };

function hm(min: number, t: { dur: string }) {
  return fill(t.dur, { h: Math.floor(min / 60), m: min % 60 });
}

/**
 * «طيران»: the cheapest live flights for the trip, in the conversation (the
 * same source and sellers as the results page's second source). «احجز» =
 * the cheapest seller (through our link where we have a programme);
 * «كل الرحلات» = the results page with every flight and filter.
 */
export function FlightsCard({
  search,
  resultsHref,
  locale,
  onOpen,
}: {
  search: FlightSearch;
  resultsHref: string;
  locale: Locale;
  onOpen: (href: string, ours: boolean) => void;
}) {
  const t = useDictionary().companion2;
  const p = search.travelers;
  const route: FallbackRoute = {
    origin: search.origin,
    destination: search.destination,
    departDate: search.departDate,
    returnDate: search.returnDate,
    adults: p.adults,
    children: p.childrenAges.length,
    childrenAges: p.childrenAges,
    infants: p.infants,
    cabin: search.cabin,
  };
  const currency = search.currency || "SAR";
  const answer = useFallbackFares(route, true, currency, locale, search.directOnly);
  // Cheap (a few links built from the trip): no memo needed.
  const ours = ourSellerLinks({ ...route, childrenAges: p.childrenAges, currency, locale });
  const top: FallbackFlight[] = answer && answer !== "none" ? [...answer.flights].sort((a, b) => a.price - b.price).slice(0, 3) : [];
  const sub = `${search.origin} ${search.returnDate ? "⇄" : "←"} ${search.destination}`;

  return (
    <CardFrame
      icon="plane"
      title={t.flightsTitle}
      sub={sub}
      foot={
        <>
          <span className="text-[12px] text-navy-500">{answer && answer !== "none" ? t.forParty : ""}</span>
          <Link href={resultsHref} onClick={() => onOpen(resultsHref, true)} className={btnLine} data-c2-all="flights">
            {t.allFlights}
          </Link>
        </>
      }
    >
      {answer === null && <Waiting label={t.loadingLive} />}
      {answer === "none" && <p className="p-3.5 text-[13.5px] text-navy-600" data-c2-nolive>{t.noLive}</p>}
      {top.length > 0 && answer && answer !== "none" && (
        <ul className="divide-y divide-mist-100">
          {top.map((f, i) => {
            const first = f.legs[0];
            const last = f.legs[f.legs.length - 1];
            const sellers = (f.sellers ?? []).map((x) => ({ ...x, href: ours.get(x.name) ?? x.href, ours: ours.has(x.name) }));
            const href = sellers[0]?.href || answer.url;
            const stops = Math.max(f.stops, f.layovers.length);
            return (
              <li key={i} className="flex items-center gap-3 px-3.5 py-3" data-c2-flight>
                {first?.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- airline logo CDN
                  <img src={first.logo} alt="" className="h-8 w-8 shrink-0 rounded-md object-contain" loading="lazy" />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy-50 text-navy-600">
                    <Icon name="plane" className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-navy-900">
                    <span dir="ltr" className="tabular-nums">
                      {first?.depTime}–{last?.arrTime}
                    </span>{" "}
                    <span className="font-semibold text-navy-600">{first?.airline}</span>
                  </p>
                  <p className="text-[12px] text-navy-500">
                    {stops === 0 ? t.direct : fill(t.stopsN, { n: stops })} · {hm(f.minutes, t)}
                    {sellers.length > 1 ? ` · ${fill(t.sellersN, { n: sellers.length })}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-end">
                  <p className="whitespace-nowrap font-display text-[15.5px] font-extrabold text-navy-900">{money(f.price, answer.currency, locale)}</p>
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener sponsored"
                      onClick={() => onOpen(href, false)}
                      className={`${btnSun} mt-1 min-h-[40px] px-3 text-[13px]`}
                      data-c2-book="flight"
                    >
                      {t.book}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </CardFrame>
  );
}

interface AgodaHotel {
  id: number;
  name: string;
  nameAr: string | null;
  stars: number | null;
  rating: number | null;
  reviews: number;
  photo: string;
  perNight: number | null;
  breakfast: boolean;
}

/**
 * «فنادق»: hotels of the city with their live rate for the trip's nights
 * (Agoda Partners, the same call as the results page; before taxes, said so).
 * «اختر» opens that hotel's own page on our site with every site's price.
 */
export function HotelsCard({
  citySlug,
  cityEn,
  cityLabel,
  checkIn,
  checkOut,
  adults,
  childrenAges,
  infants,
  rooms,
  resultsHref,
  locale,
  onOpen,
}: {
  citySlug: string;
  cityEn: string;
  cityLabel: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  infants: number;
  rooms: number;
  resultsHref: string;
  locale: Locale;
  onOpen: (href: string, ours: boolean) => void;
}) {
  const t = useDictionary().companion2;
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
  const ages = childrenAges.join(",");
  const query = new URLSearchParams({ city: citySlug, checkIn, checkOut, adults: String(adults), rooms: String(rooms), sort: "popular", ...(ages ? { childrenAges: ages } : {}) }).toString();
  // Each answer is kept with the search it answers: other dates or travellers show «loading», never the old prices.
  const [answer, setAnswer] = useState<{ q: string; rows: AgodaHotel[] | "none" } | null>(null);
  const rows = answer?.q === query ? answer.rows : null;
  useEffect(() => {
    const ctl = new AbortController();
    let gone = false;
    // Never wait for ever (older iPhones lack AbortSignal.any): one controller, one timer.
    const timer = setTimeout(() => ctl.abort(), 30_000);
    fetch(`/api/agoda-hotels?${query}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { result?: { hotels?: AgodaHotel[] } | null } | null) => {
        const priced = (j?.result?.hotels ?? []).filter((h) => typeof h.perNight === "number" && h.perNight > 0);
        if (!gone) setAnswer({ q: query, rows: priced.length ? priced.sort((a, b) => (a.perNight ?? 0) - (b.perNight ?? 0)).slice(0, 3) : "none" });
      })
      // Left (a new search or the card closed): nothing to say. Timed out or failed: no live price.
      .catch(() => !gone && setAnswer({ q: query, rows: "none" }))
      .finally(() => clearTimeout(timer));
    return () => {
      gone = true;
      clearTimeout(timer);
      ctl.abort();
    };
  }, [query]);

  const hotelHref = (h: AgodaHotel) => {
    const shown = locale === "ar" && h.nameAr ? h.nameAr : h.name;
    const p = new URLSearchParams({ hmode: "known", hotel: h.name, label: shown, hotelArea: cityEn, areaLabel: cityLabel, open: "1", hcity: citySlug, ag: String(h.id), checkIn, checkOut, adults: String(adults), childrenAges: ages, infants: String(infants) });
    if (rooms > 1) p.set("rooms", String(rooms));
    return `/${locale}/hotel-results?${p.toString()}`;
  };

  return (
    <CardFrame
      icon="hotel"
      title={t.hotelsTitle}
      sub={cityLabel}
      foot={
        <>
          <span className="text-[12px] text-navy-500">{rows && rows !== "none" ? fill(t.nightsBeforeTax, { n: nights }) : ""}</span>
          <Link href={resultsHref} onClick={() => onOpen(resultsHref, true)} className={btnLine} data-c2-all="hotels">
            {t.allHotels}
          </Link>
        </>
      }
    >
      {rows === null && <Waiting label={t.loadingLive} />}
      {rows === "none" && <p className="p-3.5 text-[13.5px] text-navy-600" data-c2-nolive>{t.noLive}</p>}
      {rows && rows !== "none" && (
        <ul className="divide-y divide-mist-100">
          {rows.map((h) => {
            const href = hotelHref(h);
            const name = locale === "ar" && h.nameAr ? h.nameAr : h.name;
            return (
              <li key={h.id} data-c2-hotel>
                <Link href={href} onClick={() => onOpen(href, true)} className="flex items-center gap-3 px-3.5 py-3 hover:bg-navy-50/40">
                  {h.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- hotel photo CDN, sized by the browser
                    <img src={h.photo} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-500">
                      <Icon name="hotel" className="h-6 w-6" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[14px] font-bold leading-snug text-navy-900">{name}</p>
                    <p className="text-[12px] text-navy-500">
                      {h.stars ? `${"★".repeat(Math.round(h.stars))} ` : ""}
                      {h.rating ? `· ${h.rating.toLocaleString(nf(locale))}/10` : ""}
                      {h.breakfast ? " · ☕" : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className="whitespace-nowrap font-display text-[15.5px] font-extrabold text-navy-900">{money((h.perNight ?? 0) * nights * rooms, "SAR", locale)}</p>
                    <span className={`${btnSun} mt-1 min-h-[40px] px-3 text-[13px]`}>{t.choose}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </CardFrame>
  );
}

/** A service whose answer is a results page of its own (a named hotel, a suggestion, several cities). */
export function ResultsCard({
  icon,
  title,
  lines,
  href,
  onOpen,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  title: string;
  lines: string[];
  href: string;
  onOpen: (href: string, ours: boolean) => void;
}) {
  const t = useDictionary().companion2;
  return (
    <CardFrame
      icon={icon}
      title={title}
      sub={t.readyFor}
      foot={
        <Link href={href} onClick={() => onOpen(href, true)} className={`${btnSun} w-full`} data-c2-results>
          {t.openResults}
        </Link>
      }
    >
      <ul className="flex flex-wrap gap-1.5 px-3.5 py-3">
        {lines.filter(Boolean).map((l) => (
          <li key={l} className="rounded-full bg-navy-50 px-2.5 py-1 text-[12.5px] font-semibold text-navy-700">
            {l}
          </li>
        ))}
      </ul>
    </CardFrame>
  );
}
