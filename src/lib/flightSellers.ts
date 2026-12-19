import { airlineOwnSite, flightSites, type FlightTrip } from "@/lib/suppliers";
import { joinSellers, sellerKey, type SellerRow } from "@/lib/sellerList";

/** Sellers (as Skyscanner names them) we have a flight programme with → our link's id in flightSites. */
export const OUR_FLIGHT_SELLERS: [string, string][] = [
  ["Trip.com", "trip-com-flights"],
  ["Expedia", "expedia-flights"],
  ["Kiwi.com", "kiwi-flights"],
];

/**
 * Where a seller's button goes (owner, DIRECT FIRST):
 *  1. a company we have a programme with → our link, the same trip on its site;
 *  2. an airline or Almosafer whose own results page we can open on this very
 *     trip → straight to that site, no middle page;
 *  3. anyone else → the link the source gave for this flight.
 * The price is always the one the source gave for that seller.
 */
export function sellerRouter(trip: FlightTrip): (x: { name: string; href: string }) => { href: string; ours: boolean } {
  const sites = flightSites(trip);
  const ours = new Map<string, string>();
  for (const [name, id] of OUR_FLIGHT_SELLERS) {
    const site = sites.find((o) => o.id === id);
    if (site) ours.set(sellerKey(name), site.href);
  }
  // Almosafer's results link carries economy and no baby (its own form's path).
  const economy = !trip.cabin || trip.cabin === "economy";
  const almosafer = economy && trip.infants === 0 ? sites.find((o) => o.id === "almosafer")?.href : undefined;
  return ({ name, href }) => {
    const k = sellerKey(name);
    const own = ours.get(k);
    if (own) return { href: own, ours: true };
    return { href: (k === "almosafer" ? almosafer : airlineOwnSite(name, trip)) ?? href, ours: false };
  };
}

/** A source's sellers, each button routed, refused and unpriced ones out, cheapest first. */
export function routeSellers(list: { name: string; price: number; href: string; airline: boolean }[], route: ReturnType<typeof sellerRouter>): SellerRow[] {
  return joinSellers(list.map((x) => ({ ...x, ...route(x) })));
}
