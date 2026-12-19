/**
 * The service tools bound to the site's own data and endpoints (see tools.ts).
 * The only place the companion's tools meet the site's modules.
 */

import { strictIata } from "@/lib/flights";
import { visaCheckedAt, visaStatusFor } from "@/data/visaStatus";
import { directVisaUrl, officialVisaUrl } from "@/lib/visaProviders";
import type { ToolDeps } from "./tools";

export function siteToolDeps(locale: "ar" | "en"): ToolDeps {
  return {
    locale,
    fetch: (input, init) => fetch(input, init),
    iata: strictIata,
    visaFor: (country) => {
      const s = visaStatusFor(country);
      return s ? { category: s.category, source: s.source, checked: visaCheckedAt(s), ...(s.until ? { until: s.until } : {}) } : null;
    },
    officialVisa: (country) => officialVisaUrl(country),
    agencyVisa: (country) => directVisaUrl(country, locale),
  };
}
