/**
 * One list from several answers for the same search (e.g. Google Flights
 * «top flights» + «sorted by price»): the same itinerary — same flight
 * numbers on the same days at the same times — appears once, at its lowest
 * live price; an itinerary only one answer has is kept. Nothing is invented:
 * every entry is one of the inputs. Cheapest first.
 */
export interface MergeLeg {
  flightNumber: string;
  depDate: string;
  depTime: string;
}
export interface MergeFlight {
  price: number;
  legs: MergeLeg[];
  best?: boolean;
}

export function itineraryKey(f: MergeFlight): string {
  return f.legs.map((l) => `${l.flightNumber.replace(/\s+/g, "").toUpperCase()}@${l.depDate}T${l.depTime}`).join("|");
}

export function mergeFlights<T extends MergeFlight>(...lists: T[][]): T[] {
  const byKey = new Map<string, T>();
  for (const list of lists) {
    for (const f of list) {
      if (!Number.isFinite(f.price) || f.price <= 0 || f.legs.length === 0) continue;
      const k = itineraryKey(f);
      const had = byKey.get(k);
      if (!had) byKey.set(k, f);
      else if (f.price < had.price) byKey.set(k, { ...f, best: Boolean(f.best || had.best) });
      else if (f.best && !had.best) byKey.set(k, { ...had, best: true });
    }
  }
  return [...byKey.values()].sort((a, b) => a.price - b.price);
}
