"use client";

import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import { useState } from "react";
import FlightRecovery, { useFallbackFares, type FallbackFlight, type FallbackRoute } from "@/components/FallbackFlights";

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
  currency,
}: {
  locale: Locale;
  route: FallbackRoute;
  currency: string;
}) {
  const t = useDictionary().results;
  const fares = useFallbackFares(route, true, currency, locale, false);
  const [limit, setLimit] = useState(6);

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
      {/* Owner 5 Dec 2026: no unpriced site or airline buttons, priced fares
          only; with none, the same recovery as the web page. */}
      {fares === "none" && <FlightRecovery />}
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
