"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import { shiftedSearchUrl } from "@/lib/shiftSearch";

export interface FallbackRoute {
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string;
  adults: number;
  children: number;
  /** The children's ages, for sites that ask for them (KAYAK, Expedia). */
  childrenAges?: number[];
  infants: number;
  /** economy | comfort | business | first (the form's choice). */
  cabin?: string;
}

export interface FallbackLeg {
  depDate: string;
  arrDate: string;
  depTime: string;
  depCode: string;
  arrTime: string;
  arrCode: string;
  minutes: number;
  airline: string;
  logo: string;
  flightNumber: string;
}
export interface FallbackSeller {
  name: string;
  /** Live, for the whole party. */
  price: number;
  href: string;
  airline: boolean;
}
export interface FallbackFlight {
  price: number;
  minutes: number;
  stops: number;
  layovers: { code: string; minutes: number }[];
  legs: FallbackLeg[];
  best: boolean;
  /** The way back, when the source gives the whole round trip. */
  back?: { minutes: number; stops: number; layovers: { code: string; minutes: number }[]; legs: FallbackLeg[] };
  /** Every seller and its price, cheapest first. */
  sellers?: FallbackSeller[];
}
export interface FallbackAnswer {
  flights: FallbackFlight[];
  url: string;
  roundTrip: boolean;
  currency: string;
}

/**
 * The second source of flights (owner, 13 Oct 2026): when the flight
 * partner's search cannot be reached, or has nothing for the route (Riyadh
 * since 30 Oct), live fares from Google Flights. `null` while asking,
 * "none" when there is nothing live to show. The results page draws these
 * fares with the same cards, tabs and filters as the partner's (owner,
 * 13 Nov: the plain list on the phone was not acceptable).
 */
export function useFallbackFares(
  route: FallbackRoute | undefined,
  enabled: boolean,
  currency: string,
  locale: Locale,
  directOnly: boolean,
  /**
   * What is asked: «fares» = the quick answer (a price a flight); «sellers» =
   * every seller of every flight, for a visitor whose flights come from us
   * alone; «merge» = the same beside the partner's own list, under its
   * smaller daily cap.
   */
  want: "fares" | "sellers" | "merge" = "fares"
): FallbackAnswer | null | "none" {
  const [answer, setAnswer] = useState<FallbackAnswer | null | "none">(null);
  const key = route
    ? [route.origin, route.destination, route.departDate, route.returnDate, route.adults, route.children, route.infants, route.cabin ?? ""].join("|")
    : "";
  useEffect(() => {
    if (!enabled || !route) return;
    let live = true;
    const qs = new URLSearchParams({
      origin: route.origin,
      destination: route.destination,
      departDate: route.departDate,
      returnDate: route.returnDate,
      adults: String(route.adults),
      children: String(route.children),
      infants: String(route.infants),
      currency,
      locale,
      directOnly: String(directOnly),
    });
    if (route.cabin && route.cabin !== "economy") qs.set("cabin", route.cabin);
    if (want !== "fares") qs.set(want, "1");
    if (route.childrenAges?.length) qs.set("ages", route.childrenAges.join(","));
    // One more try before «none» (owner 2 Dec: a friend got links only while
    // the owner, beside him, got flights): a source can miss one answer. The
    // sellers too (19 Dec, RUH→IST: empty first, 16 sellers a minute later).
    const ask = (): Promise<FallbackAnswer | "none"> =>
      // Never wait for ever. The sellers' source may be asked up to three
      // times by the server (agencies still quoting), so it gets longer.
      fetch(`/api/flight-fallback?${qs}`, { signal: AbortSignal.timeout(want === "fares" ? 45_000 : 65_000) })
        .then(async (r): Promise<FallbackAnswer | "none"> => {
          if (r.status !== 200) return "none";
          const a = (await r.json()) as FallbackAnswer;
          return a.flights?.length ? a : "none";
        })
        .catch((): "none" => "none");
    ask()
      .then((a) => (a !== "none" || !live || want === "merge" ? a : new Promise<FallbackAnswer | "none">((ok) => setTimeout(() => ok(ask()), 2500))))
      .then((a) => live && setAnswer(a));
    return () => {
      live = false;
    };
    // route is read through `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, currency, locale, directOnly, want]);
  return answer;
}

/**
 * No live fare from any source. Owner, 5 Dec 2026 (permanent, CLAUDE.md
 * «Core product requirement»): never a list of other booking sites in place
 * of prices, and nobody is sent elsewhere because we found none. The
 * traveller stays in Sfrtna: try again, the same trip a day earlier or
 * later, or change the search. (Until 5 Dec this showed 7 sites and up to 8
 * airlines as unpriced buttons.)
 */
export default function FlightRecovery({ editHref }: { editHref?: string }) {
  const t = useDictionary().results;
  const [shift, setShift] = useState<{ earlier: string | null; later: string | null }>({ earlier: null, later: null });
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShift({
      earlier: shiftedSearchUrl(window.location.href, -1, today),
      later: shiftedSearchUrl(window.location.href, 1, today),
    });
  }, []);
  const btn = "rounded-full px-4 py-2 text-sm font-extrabold";
  return (
    <div data-flight-recovery="" role="status" className="mb-5 rounded-2xl bg-white p-5 text-center ring-1 ring-mist-200">
      <p className="text-base font-extrabold text-navy-900">{t.recoveryTitle}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-navy-600">{t.recoveryBody}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => window.location.reload()} className={`${btn} bg-sun-400 text-navy-950 hover:bg-sun-300`}>
          {t.fallbackRetry}
        </button>
        {shift.earlier && (
          <a href={shift.earlier} className={`${btn} bg-mist-50 text-navy-900 ring-1 ring-mist-200`}>
            {t.recoveryEarlier}
          </a>
        )}
        {shift.later && (
          <a href={shift.later} className={`${btn} bg-mist-50 text-navy-900 ring-1 ring-mist-200`}>
            {t.recoveryLater}
          </a>
        )}
        {/* The home form with this very search filled in. */}
        {editHref && (
          <a href={editHref} className={`${btn} bg-navy-900 text-white`}>
            ✎ {t.editTheSearch}
          </a>
        )}
      </div>
    </div>
  );
}
