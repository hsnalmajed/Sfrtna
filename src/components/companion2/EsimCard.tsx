"use client";

import Link from "next/link";
import EsimOffers from "@/components/EsimOffers";
import { useDictionary } from "@/lib/dict/context";
import type { Trip, TripPlaces2 } from "@/lib/companion2/trip";
import { tripCountry } from "@/lib/companion2/trip";
import type { Locale } from "@/lib/types";
import { CardFrame, ExitCapture, btnLine } from "./LiveCards";
import { TOOL_ICON, fill, placeOf, toolWord } from "./parts";
import { servicesHref } from "./ServiceLinkCard";

/**
 * eSIM in the conversation: the country's plans with live prices, each with
 * its own «احجز» (owner 19 Dec 2026: nothing without a price). No place yet:
 * the city is asked first.
 */
export default function EsimCard({
  trip,
  locale,
  places,
  cityAsk,
  onOut,
  onViewAll,
}: {
  trip: Trip;
  locale: Locale;
  places: TripPlaces2;
  /** The city question, drawn by the conversation (its own step input). */
  cityAsk: React.ReactNode;
  onOut: (label: string, href: string) => void;
  onViewAll: (href: string) => void;
}) {
  const d = useDictionary();
  const t = d.companion2;
  const place = placeOf(trip);
  const country = tripCountry(trip, places);
  const all = servicesHref(locale, trip);
  const span = trip.dates?.depart && trip.dates.ret ? Math.round((Date.parse(trip.dates.ret) - Date.parse(trip.dates.depart)) / 86_400_000) + 1 : 0;
  return (
    <CardFrame
      icon={TOOL_ICON.esim}
      title={toolWord("esim", d)}
      sub={place ? fill(t.serviceFor, { place }) : undefined}
      foot={
        <Link target="_blank" rel="noopener noreferrer" href={all} onClick={() => onViewAll(all)} className={`${btnLine} w-full`} data-c2-service-open="esim">
          {t.viewAllServices}
        </Link>
      }
    >
      <div className="p-3.5" data-c2-service="esim">
        {country ? (
          <ExitCapture onOut={(_label, href) => onOut(`${toolWord("esim", d)} · Airalo`, href)}>
            <EsimOffers key={country.code} locale={locale} country={country.code} days={span > 0 ? span : undefined} placement="companion" emptyText={<p className="text-[14px] font-semibold text-navy-700">{t.noLive}</p>} />
          </ExitCapture>
        ) : (
          <div className="space-y-2">
            <p className="text-[14px] font-bold text-navy-900">{t.pickCityFirst}</p>
            {cityAsk}
          </div>
        )}
      </div>
    </CardFrame>
  );
}
