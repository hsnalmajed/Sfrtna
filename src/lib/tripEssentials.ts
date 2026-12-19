import pages from "@/data/partnerPages.json";

/**
 * The partners around the trip that /api/go/tp can open, and which needs the
 * site shows. Owner 19 Dec 2026: no site is shown without a live price, so
 * most of BRANDS is NOT on any page today — only Airalo (src/lib/airalo.ts)
 * and WeGoTrip (src/lib/wegotrip.ts) give us theirs. The others' exits stay
 * for links already sent by mail, and each returns to the pages the day its
 * prices do (docs/PARTNERS.md).
 *
 * Two kinds of link:
 *  - a page for this very place (a city's airport transfers, a country's
 *    eSIM), only when scripts/partners/check-pages.ts found it exists
 *    (src/data/partnerPages.json) — never a guessed address;
 *  - the partner's own home, for partners that are themselves a search
 *    (car-rental and transfer comparison sites, eSIM stores): the traveller
 *    picks the place there.
 * Every link goes through our redirect (/api/go/tp, /api/go/gyg), which looks
 * the page up again by key — never a free URL.
 */

/** The needs shown: each has a partner with a live price. */
export type ServiceKind = "activity" | "esim" | "transfer";
/** What a brand sells (its sub_id in our partner report). */
type BrandKind = ServiceKind | "car" | "luggage" | "compensation";
export type PlaceBrand =
  | "airalo"
  | "yesim"
  | "saily"
  | "kiwitaxi"
  | "welcomepickups"
  | "intui"
  | "gettransfer"
  | "localrent"
  | "getrentacar"
  | "economybookings"
  | "qeeq"
  | "autoeurope"
  | "radicalstorage"
  | "gocity"
  | "kkday"
  | "wegotrip"
  | "airhelp";

interface BrandInfo {
  name: string;
  kind: BrandKind;
  /** Checked page per country or per city (partnerPages.json). */
  scope?: "country" | "city";
  /** The partner's own home, when it is itself a search. */
  home?: string;
}

export const BRANDS: Record<PlaceBrand, BrandInfo> = {
  airalo: { name: "Airalo", kind: "esim", scope: "country" },
  yesim: { name: "Yesim", kind: "esim", home: "https://yesim.app/" },
  // GigSky dropped 10 Oct: Travelpayouts would not make a link for its web
  // store (app links only), so a visit would not be ours.
  saily: { name: "Saily", kind: "esim", home: "https://saily.com/" },
  kiwitaxi: { name: "Kiwitaxi", kind: "transfer", scope: "city" },
  welcomepickups: { name: "Welcome Pickups", kind: "transfer", scope: "city" },
  intui: { name: "intui.travel", kind: "transfer", home: "https://intui.travel/" },
  gettransfer: { name: "GetTransfer", kind: "transfer", home: "https://gettransfer.com/" },
  localrent: { name: "Localrent", kind: "car", scope: "city" },
  getrentacar: { name: "GetRentacar", kind: "car", home: "https://getrentacar.com/" },
  economybookings: { name: "Economybookings", kind: "car", home: "https://www.economybookings.com/" },
  qeeq: { name: "QEEQ", kind: "car", home: "https://www.qeeq.com/" },
  // The program is Auto Europe's EU/UK site; links to .com were not tracked.
  autoeurope: { name: "Auto Europe", kind: "car", home: "https://www.autoeurope.eu/" },
  radicalstorage: { name: "Radical Storage", kind: "luggage", scope: "city" },
  gocity: { name: "Go City", kind: "activity", scope: "city" },
  kkday: { name: "KKday", kind: "activity", home: "https://www.kkday.com/en" },
  wegotrip: { name: "WeGoTrip", kind: "activity", home: "https://wegotrip.com/en/" },
  airhelp: { name: "AirHelp", kind: "compensation", home: "https://www.airhelp.com/" },
};

interface Pages {
  countries: Record<string, Partial<Record<PlaceBrand, string>>>;
  cities: Record<string, Partial<Record<PlaceBrand, string>>>;
}
const PAGES = pages as unknown as Pages;

/** The checked page for this place, or the partner's home, or null. */
export function brandPage(brand: PlaceBrand, place: { country?: string; city?: string }): string | null {
  const b = BRANDS[brand];
  if (!b) return null;
  const checked =
    b.scope === "country"
      ? place.country && PAGES.countries[place.country]?.[brand]
      : b.scope === "city"
        ? place.city && PAGES.cities[place.city]?.[brand]
        : undefined;
  return checked || b.home || null;
}

/** The needs we can price in this country: tours and transfers (the answer says if the city has none), eSIM where the seller covers it. */
export function servicesFor(country: string): ServiceKind[] {
  return ["activity", ...(brandPage("airalo", { country }) ? (["esim"] as const) : []), "transfer"];
}
