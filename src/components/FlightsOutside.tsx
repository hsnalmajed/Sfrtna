"use client";

import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import { airlineLinks, flightSites } from "@/lib/suppliers";
import { useState } from "react";
import { useFallbackFares, type FallbackFlight, type FallbackRoute } from "@/components/FallbackFlights";

/**
 * Flights in the iPhone app (owner's decision, 18 Nov 2026): the search
 * form stays in the app, the live results and the booking open OUTSIDE it,
 * on the partner's own site, in the Safari sheet (AppDelegate.swift opens
 * every link to another site, and our /api/go/ redirects, there).
 *
 * Why: the partner's widget is a third-party script inside our page, and
 * Apple counts that as tracking without App Tracking Transparency
 * (5.1.2(i), rejection of 18 Nov — see lib/iosClean.ts).
 *
 * Live fares (owner 2 Dec 2026: a friend with tracking refused saw links
 * only, «no flights», while the owner beside him saw flights): the fares
 * come from OUR server (/api/flight-fallback), drawn by our page — no
 * partner script or frame, so nothing for App Tracking Transparency — and
 * each one opens outside, in the Safari sheet. Live prices only, never a
 * kept or guessed one; with none, the sites below as before.
 */
export default function FlightsOutside({
  locale,
  route,
  code,
  currency,
}: {
  locale: Locale;
  route: FallbackRoute;
  /** The trip as flightSearchCode writes it, for the partner's search. */
  code: string | null;
  currency: string;
}) {
  const t = useDictionary().results;
  const fares = useFallbackFares(route, true, currency, locale, false);
  const [limit, setLimit] = useState(6);
  const trip = {
    origin: route.origin,
    destination: route.destination,
    departDate: route.departDate,
    returnDate: route.returnDate,
    adults: route.adults,
    childrenAges: route.childrenAges ?? [],
    children: route.children,
    infants: route.infants,
    currency,
    locale,
    cabin: route.cabin,
  };
  // Aviasales has shown no flights from or to Riyadh since 30 Oct 2026
  // (INBOX row 10): no button that would open an empty search.
  const riyadh = route.origin === "RUH" || route.destination === "RUH";
  const main = code && !riyadh ? `/api/go/tp?b=aviasales&s=${encodeURIComponent(code)}` : null;
  const sites = flightSites(trip);
  const airlines = airlineLinks(trip);
  const pill =
    "rounded-full bg-mist-50 px-4 py-2 text-sm font-bold text-navy-900 ring-1 ring-mist-200 hover:ring-navy-300";

  const list = fares && fares !== "none" ? [...fares.flights].sort((a, b) => a.price - b.price) : [];

  return (
    <section data-flights-outside="" className="rounded-2xl bg-white p-4 ring-1 ring-mist-200 sm:p-5">
      {fares === null && (
        <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-navy-700">
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-sun-400" aria-hidden="true" />
          {t.guideSearchingAny}
        </p>
      )}
      {list.length > 0 && fares && fares !== "none" && (
        <div className="mb-5" data-flights-live="">
          <h2 className="font-display text-lg font-extrabold text-navy-900">{t.outFaresTitle}</h2>
          <p className="mt-0.5 text-xs text-navy-500">
            {t.outFaresAll}
            {fares.roundTrip ? ` · ${t.fallbackRoundTrip}` : ""}
          </p>
          <ul className="mt-3 space-y-2">
            {list.slice(0, limit).map((f, i) => (
              <FareRow key={i} f={f} currency={fares.currency || currency} href={fares.url} t={t} />
            ))}
          </ul>
          {list.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((n) => n + 10)}
              className="mt-3 w-full rounded-xl bg-mist-50 px-4 py-2.5 text-sm font-bold text-navy-900 ring-1 ring-mist-200"
            >
              {t.fallbackMore}
            </button>
          )}
        </div>
      )}
      <h2 className="font-display text-lg font-extrabold text-navy-900">{list.length > 0 ? t.outMoreSites : t.outTitle}</h2>
      {list.length === 0 && <p className="mt-1 text-sm leading-relaxed text-navy-500">{t.outSub}</p>}
      {main && (
        <a
          href={main}
          target="_blank"
          rel="noopener noreferrer"
          data-partner="aviasales"
          data-placement="ios_flights_outside"
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-sun-400 px-4 py-3 text-base font-extrabold text-navy-990 transition hover:bg-sun-300"
        >
          {t.outMain} <span aria-hidden="true">↗</span>
        </a>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {sites.map((o) => (
          <a
            key={o.id}
            href={o.href}
            target="_blank"
            rel="noopener noreferrer"
            data-partner={o.id}
            data-placement="ios_flights_outside"
            className={pill}
          >
            <bdi>{o.name}</bdi> ↗
          </a>
        ))}
      </div>
      {airlines.length > 0 && (
        <>
          <p className="mt-4 text-sm font-bold text-navy-800">{t.fallbackAirlines}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-navy-500">{t.fallbackAirlinesSub}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {airlines.map((o) => (
              <a
                key={o.id}
                href={o.href}
                target="_blank"
                rel="noopener noreferrer"
                data-partner={o.id}
                data-placement="ios_flights_outside"
                className={pill}
              >
                <bdi>{o.name}</bdi> ↗
              </a>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** One live fare: airline, times, stops, length, price; opens outside. */
function FareRow({
  f,
  currency,
  href,
  t,
}: {
  f: FallbackFlight;
  currency: string;
  href: string;
  t: ReturnType<typeof useDictionary>["results"];
}) {
  const first = f.legs[0];
  const last = f.legs[f.legs.length - 1];
  const h = Math.floor(f.minutes / 60);
  const m = Math.round(f.minutes % 60);
  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-mist-200">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-extrabold text-navy-900">
          <bdi>{first?.airline}</bdi>
        </p>
        <p className="mt-0.5 text-xs font-semibold text-navy-600" dir="ltr">
          {first?.depTime} {first?.depCode} → {last?.arrTime} {last?.arrCode}
        </p>
        <p className="mt-0.5 text-xs text-navy-500">
          {f.stops === 0 ? t.fallbackDirect : t.fallbackStops.replace("{n}", String(f.stops))} · {h}
          {t.durHours} {String(m).padStart(2, "0")}
          {t.durMinutes}
        </p>
      </div>
      <div className="shrink-0 text-end">
        <p className="text-base font-black text-navy-950" dir="ltr">
          {Math.round(f.price).toLocaleString("en-US")} {currency}
        </p>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            data-partner="google-flights"
            data-placement="ios_flights_live"
            className="mt-1 inline-block rounded-full bg-sun-400 px-3 py-1 text-xs font-extrabold text-navy-950"
          >
            {t.outFareOpen} ↗
          </a>
        )}
      </div>
    </li>
  );
}
