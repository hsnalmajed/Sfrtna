import PartnerLink from "@/components/PartnerLink";
import ServiceTabs from "@/components/ServiceTabs";
import ViatorOffers from "@/components/ViatorOffers";
import { COMPENSATION_LINK, servicesFor, type ServiceKind } from "@/lib/tripEssentials";
import type { Locale } from "@/lib/types";
import { CITY_AIRPORTS } from "@/data/cityAirports";
import { carHireSites } from "@/lib/suppliers";

/**
 * Everything around the trip in one compact panel — tours and tickets, mobile
 * data, airport transfers, car rental, luggage storage — one row per need,
 * with every partner for it as a button (see tripEssentials.ts). On a phone
 * each row is one line that scrolls sideways, so the panel stays short.
 */
export default function TripServices({
  locale,
  countryCode,
  citySlug,
  cityName,
  cityNameEn,
  withCompensation = false,
  only,
  except,
  bare = false,
  tabs = false,
  dates,
  t,
}: {
  locale: Locale;
  countryCode: string;
  citySlug: string;
  cityName: string;
  cityNameEn: string;
  /** Flight results: a row for claiming compensation on a late flight. */
  withCompensation?: boolean;
  /** Only these needs (the city page's «الأنشطة» tab: activity). */
  only?: ServiceKind[];
  /** Every need but these (its «خدمات رحلتك» tab: all but activity). */
  except?: ServiceKind[];
  /** Inside a tab: no heading of its own. */
  bare?: boolean;
  /** One need at a time, as small tabs (the plan's «قبل أن تسافر»). */
  tabs?: boolean;
  /** The trip's dates, when known: suppliers that take them open filled in. */
  dates?: { from: string; to: string };
  t: {
    servicesTitle: string;
    servicesSub: string;
    serviceActivity: string;
    serviceEsim: string;
    serviceTransfer: string;
    serviceCar: string;
    serviceLuggage: string;
    serviceCompensation: string;
  };
}) {
  const groups = servicesFor(countryCode, citySlug, cityNameEn).filter(
    (g) => (!only || only.includes(g.kind)) && (!except || !except.includes(g.kind))
  );
  const rows: { key: string; icon: string; title: string; links: { partner: string; name: string; href: string }[] }[] =
    groups.map((g) => ({ key: g.kind, ...LABEL(g.kind, t), links: g.links }));
  // Suppliers directory (8 Nov): car hire at the city's airport for these dates.
  const airport = CITY_AIRPORTS[citySlug]?.iata ?? "";
  const cars = dates ? carHireSites(airport, dates.from, dates.to) : [];
  if (cars.length && (!only || only.includes("car")) && (!except || !except.includes("car"))) {
    const extra = cars.map((c) => ({ partner: c.id, name: c.name, href: c.href }));
    const row = rows.find((r) => r.key === "car");
    if (row) row.links = [...row.links, ...extra];
    else rows.push({ key: "car", ...LABEL("car", t), links: extra });
  }
  if (withCompensation) rows.push({ key: "compensation", icon: "🛬", title: t.serviceCompensation, links: [COMPENSATION_LINK] });
  if (!rows.length) return null;

  // The plan's «قبل أن تسافر»: one need at a time, as tabs (owner 8 Dec).
  if (tabs) return <ServiceTabs rows={rows} locale={locale} citySlug={citySlug} />;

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
      <div className="mt-3 divide-y divide-mist-100 overflow-hidden rounded-2xl bg-white ring-1 ring-black/5 shadow-sm">
        {rows.map((r) => (
          <div key={r.key} className="flex items-start gap-2 px-3 py-2.5 sm:items-center sm:gap-3 sm:px-4">
            <div className="flex min-h-[1.875rem] w-[6.5rem] shrink-0 items-center gap-1.5 sm:w-44">
              <span className="text-base" aria-hidden="true">
                {r.icon}
              </span>
              <span className="text-xs font-bold leading-tight text-navy-900 sm:text-sm">{r.title}</span>
            </div>
            {/* Every partner in view, on two lines if needed — never hidden off
                the side of a phone (owner, 22 Oct: «4 transfer sites, the
                visitor sees 2»). */}
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {r.links.map((l) => (
                <PartnerLink
                  key={l.partner}
                  partner={l.partner}
                  href={l.href}
                  data-product={r.key}
                  data-placement="trip_services"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-mist-50 px-3 py-1.5 text-xs font-bold text-navy-900 ring-1 ring-mist-200 transition hover:bg-white hover:ring-sea-300"
                >
                  <span dir="ltr">{l.name}</span>
                  <span aria-hidden="true" className="text-sea-600">
                    {locale === "ar" ? "↖" : "↗"}
                  </span>
                </PartnerLink>
              ))}
              {/* Live prices where our direct partner sells this need (owner 3 Dec:
                  «everything priced»): airport transfers and tours from Viator. */}
              {(r.key === "transfer" || r.key === "activity") && (
                <div className="mt-2 w-full">
                  <ViatorOffers locale={locale} city={citySlug} q={r.key === "transfer" ? "airport transfer" : undefined} n={4} compact hideEmpty />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function LABEL(kind: ServiceKind, t: Record<string, string>): { icon: string; title: string } {
  switch (kind) {
    case "activity":
      return { icon: "🎟️", title: t.serviceActivity };
    case "esim":
      return { icon: "📶", title: t.serviceEsim };
    case "transfer":
      return { icon: "🚖", title: t.serviceTransfer };
    case "car":
      return { icon: "🚗", title: t.serviceCar };
    case "luggage":
      return { icon: "🧳", title: t.serviceLuggage };
  }
}
