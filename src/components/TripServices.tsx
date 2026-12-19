"use client";

import { useState } from "react";
import EsimOffers from "@/components/EsimOffers";
import ViatorOffers from "@/components/ViatorOffers";
import { useDictionary } from "@/lib/dict/context";
import { servicesFor, type ServiceKind } from "@/lib/tripEssentials";
import type { Locale } from "@/lib/types";

const ICON: Record<ServiceKind, string> = { activity: "🎟️", esim: "📶", transfer: "🚖" };

/**
 * Everything around the trip that we can show WITH a live price (owner 19 Dec
 * 2026: no site is shown without one): tours and tickets, eSIM plans and
 * airport transfers, each offer with its own button. A need with no price
 * for this city is not drawn at all; a partner joins the day its prices do
 * (docs/PARTNERS.md).
 */
export default function TripServices({
  locale,
  countryCode,
  citySlug,
  cityName,
  only,
  except,
  bare = false,
  tabs = false,
  dates,
}: {
  locale: Locale;
  countryCode: string;
  citySlug: string;
  cityName: string;
  /** Only these needs (the plan's other cities: activity). */
  only?: ServiceKind[];
  /** Every need but these (the city page's «خدمات رحلتك» tab: all but activity). */
  except?: ServiceKind[];
  /** Inside a tab: no heading of its own. */
  bare?: boolean;
  /** One need at a time, as small tabs (the plan's «قبل أن تسافر», owner 8 Dec). */
  tabs?: boolean;
  /** The trip's dates, when known: eSIM plans that last it come first. */
  dates?: { from: string; to: string };
}) {
  const t = useDictionary().attractions;
  const [empty, setEmpty] = useState<ServiceKind[]>([]);
  const [picked, setPicked] = useState<ServiceKind | null>(null);
  const title: Record<ServiceKind, string> = { activity: t.serviceActivity, esim: t.serviceEsim, transfer: t.serviceTransfer };
  const kinds = servicesFor(countryCode).filter((k) => (!only || only.includes(k)) && (!except || !except.includes(k)) && !empty.includes(k));
  const drop = (k: ServiceKind) => setEmpty((e) => (e.includes(k) ? e : [...e, k]));
  const span = dates ? Math.round((Date.parse(dates.to) - Date.parse(dates.from)) / 86_400_000) + 1 : 0;

  const offers = (k: ServiceKind) =>
    k === "esim" ? (
      <EsimOffers key={`${k}-${countryCode}`} locale={locale} country={countryCode} days={span > 0 ? span : undefined} onEmpty={() => drop(k)} />
    ) : (
      <ViatorOffers key={`${k}-${citySlug}`} locale={locale} city={citySlug} q={k === "transfer" ? "airport transfer" : undefined} n={4} compact hideEmpty onEmpty={() => drop(k)} />
    );

  if (!kinds.length) return <p className="mt-3 text-sm font-semibold text-navy-600">{t.noServices}</p>;

  if (tabs) {
    const on = picked && kinds.includes(picked) ? picked : kinds[0];
    const panel = `svc-${citySlug}-panel`;
    return (
      <div className="mt-3">
        <div role="tablist" className="grid grid-cols-3 gap-1.5">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`svc-${citySlug}-${k}`}
              aria-selected={k === on}
              aria-controls={panel}
              onClick={() => setPicked(k)}
              className={`flex min-h-[3.75rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-center text-[11px] font-bold leading-tight ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                k === on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-200 hover:ring-navy-300"
              }`}
            >
              <span aria-hidden="true" className="text-base leading-none">
                {ICON[k]}
              </span>
              <span className="break-words">{title[k]}</span>
            </button>
          ))}
        </div>
        <div role="tabpanel" id={panel} aria-labelledby={`svc-${citySlug}-${on}`} className="mt-2.5 rounded-2xl bg-mist-50/70 p-3 ring-1 ring-mist-200">
          {offers(on)}
        </div>
      </div>
    );
  }

  return (
    <section className={bare ? "" : "mb-8"} aria-labelledby={bare ? undefined : "trip-services"}>
      {!bare && (
        <>
          <h2 id="trip-services" className="font-display text-lg font-extrabold text-navy-950 sm:text-xl">
            {t.servicesTitle.replace("{city}", cityName)}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-navy-500 sm:text-sm">{t.servicesSub}</p>
        </>
      )}
      <div className="mt-3 space-y-3">
        {kinds.map((k) => (
          <div key={k} data-service={k} className="rounded-2xl bg-mist-50/70 p-3 ring-1 ring-mist-200 sm:p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-navy-900">
              <span aria-hidden="true">{ICON[k]}</span> {title[k]}
            </h3>
            {offers(k)}
          </div>
        ))}
      </div>
    </section>
  );
}
