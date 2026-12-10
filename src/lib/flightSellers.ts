import { flightSites, type FlightTrip } from "@/lib/suppliers";

/** Sellers (as Skyscanner names them) we have a flight programme with → our link's id in flightSites. */
export const OUR_FLIGHT_SELLERS: [string, string][] = [
  ["Trip.com", "trip-com-flights"],
  ["Expedia", "expedia-flights"],
  ["Kiwi.com", "kiwi-flights"],
];

/**
 * A seller we have a programme with: its button goes through our link (the
 * same trip on its site), so the booking pays us; the rest go straight.
 */
export function ourSellerLinks(trip: FlightTrip): Map<string, string> {
  const sites = flightSites(trip);
  const ours = new Map<string, string>();
  for (const [name, id] of OUR_FLIGHT_SELLERS) {
    const site = sites.find((o) => o.id === id);
    if (site) ours.set(name, site.href);
  }
  return ours;
}
