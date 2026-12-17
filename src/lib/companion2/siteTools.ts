/**
 * The service tools bound to the site's own data and endpoints (see tools.ts).
 * The only place the companion's tools meet the site's modules.
 */

import { strictIata } from "@/lib/flights";
import { COMPENSATION_LINK, servicesFor } from "@/lib/tripEssentials";
import { carHireSites } from "@/lib/suppliers";
import { visaCheckedAt, visaStatusFor } from "@/data/visaStatus";
import { directVisaUrl, officialVisaUrl } from "@/lib/visaProviders";
import type { ToolDeps } from "./tools";

export function siteToolDeps(locale: "ar" | "en"): ToolDeps {
  return {
    locale,
    fetch: (input, init) => fetch(input, init),
    iata: strictIata,
    servicesFor: (country, city, cityNameEn) => servicesFor(country, city, cityNameEn).map((g) => ({ kind: g.kind, links: g.links })),
    carHire: (airport, from, to) => carHireSites(airport, from, to).map((c) => ({ partner: c.id, name: c.name, href: c.href })),
    compensation: COMPENSATION_LINK,
    visaFor: (country) => {
      const s = visaStatusFor(country);
      return s ? { category: s.category, source: s.source, checked: visaCheckedAt(s), ...(s.until ? { until: s.until } : {}) } : null;
    },
    officialVisa: (country) => officialVisaUrl(country),
    agencyVisa: (country) => directVisaUrl(country, locale),
  };
}
