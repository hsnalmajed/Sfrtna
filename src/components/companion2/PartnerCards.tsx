"use client";

import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { Trip, TripPlaces2 } from "@/lib/companion2/trip";
import { getTripServices } from "@/lib/companion2/tools";
import { siteToolDeps } from "@/lib/companion2/siteTools";
import type { Tool } from "@/lib/companion2/journey";
import PartnerLink from "@/components/PartnerLink";
import { CardFrame, btnLine } from "./LiveCards";
import { TOOL_ICON, fill, placeOf, toolWord } from "./parts";
import { servicesHref } from "./ServiceLinkCard";

const ICON: Record<string, string> = { esim: "📶", transfer: "🚖", car: "🚗", luggage: "🧳", compensation: "🛬", activity: "🎟️" };

/**
 * eSIM, car hire, luggage storage, flight compensation (owner 16 Dec): every
 * partner we have for the trip's city, in the conversation — no price of
 * ours (none is live), said plainly; each opens the partner in a new tab
 * through our own exit (/api/go/…, our tag), remembered for «حجزت؟». With no
 * city yet, the city is asked first; «عرض كل خدمات الرحلة» opens our page.
 */
export default function PartnerCards({
  tool,
  needs,
  trip,
  locale,
  places,
  cityAsk,
  onOut,
  onViewAll,
}: {
  tool: Tool;
  needs: string[];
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
  const ta = d.attractions;
  const place = placeOf(trip);
  const city = trip.city;
  const names = city ? places.hotelCity(city).cityEntry : null;
  const airport = city ? places.airportOfCity(city)?.code : undefined;
  const res = city
    ? getTripServices(
        {
          country: city.country,
          city: city.slug,
          cityNameEn: names?.nameEn ?? city.slug,
          airport,
          dates: trip.dates?.depart && trip.dates.ret ? { from: trip.dates.depart, to: trip.dates.ret } : undefined,
        },
        siteToolDeps(locale),
        needs,
      )
    : null;
  const label: Record<string, string> = {
    esim: ta.serviceEsim,
    transfer: ta.serviceTransfer,
    car: ta.serviceCar,
    luggage: ta.serviceLuggage,
    compensation: ta.serviceCompensation,
    activity: ta.serviceActivity,
  };
  const all = city ? servicesHref(locale, trip) : `/${locale}/services`;
  return (
    <CardFrame
      icon={TOOL_ICON[tool]}
      title={toolWord(tool, d)}
      sub={place ? fill(t.serviceFor, { place }) : undefined}
      foot={
        <Link target="_blank" rel="noopener noreferrer" href={all} onClick={() => onViewAll(all)} className={`${btnLine} w-full`} data-c2-service-open={tool}>
          {t.viewAllServices}
        </Link>
      }
    >
      <div className="space-y-3 p-3.5" data-c2-service={tool} data-c2-partners={res?.kind === "partners" ? res.groups.reduce((n, g) => n + g.links.length, 0) : 0}>
        {!city ? (
          <div className="space-y-2">
            <p className="text-[14px] font-bold text-navy-900">{t.pickCityFirst}</p>
            {cityAsk}
          </div>
        ) : res?.kind === "partners" ? (
          <>
            <p className="rounded-xl bg-sun-50 px-3 py-2 text-[12.5px] font-semibold leading-relaxed text-sun-900 ring-1 ring-sun-200" data-c2-no-price>
              {t.noPriceNote}
            </p>
            {res.groups.map((g) => (
              <div key={g.need} data-c2-need={g.need}>
                <p className="mb-1.5 text-[13.5px] font-extrabold text-navy-900">
                  <span aria-hidden="true">{ICON[g.need] ?? "•"}</span> {label[g.need] ?? g.need}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {g.links.map((l) => (
                    <PartnerLink
                      key={`${g.need}-${l.partner}`}
                      partner={l.partner}
                      href={l.href}
                      data-product={g.need}
                      data-placement="companion"
                      onClick={() => onOut(`${label[g.need] ?? g.need} · ${l.name}`, l.href)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-white px-3 text-[13px] font-bold text-navy-900 ring-1 ring-mist-300 hover:ring-sea-300"
                    >
                      <span dir="ltr">{l.name}</span>
                      <span aria-hidden="true" className="text-sea-600">
                        {locale === "ar" ? "↖" : "↗"}
                      </span>
                    </PartnerLink>
                  ))}
                </div>
              </div>
            ))}
          </>
        ) : (
          <p className="text-[14px] text-navy-700">{t.noLive}</p>
        )}
      </div>
    </CardFrame>
  );
}
