/**
 * One list from several answers for the same search (Google Flights «top» +
 * «by price», Skyscanner): the same itinerary appears once, at its lowest live
 * price, and every seller any answer named is kept with its own price. An
 * itinerary only one answer has is kept. Nothing is invented: every price is
 * one an input gave. Cheapest first.
 *
 * Same itinerary = the same airports at the same minutes on the same days,
 * out and (when given) back. Flight numbers are not compared: one source
 * writes «TK 145», another «TK145», another none.
 */
export interface MergeLeg {
  depCode?: string;
  arrCode?: string;
  depDate: string;
  depTime: string;
  arrTime?: string;
  flightNumber?: string;
}
export interface MergeSeller {
  name: string;
  price: number;
}
export interface MergeFlight {
  price: number;
  legs: MergeLeg[];
  back?: { legs: MergeLeg[] };
  best?: boolean;
  sellers?: MergeSeller[];
}

const legKey = (l: MergeLeg) => `${(l.depCode ?? "").toUpperCase()}${l.depDate}T${l.depTime}>${(l.arrCode ?? "").toUpperCase()}${l.arrTime ?? ""}`;

export function itineraryKey(f: MergeFlight): string {
  return f.legs.map(legKey).join("|") + (f.back?.legs.length ? `~${f.back.legs.map(legKey).join("|")}` : "");
}

function sellersOf<S extends MergeSeller>(a?: S[], b?: S[]): S[] | undefined {
  if (!a?.length && !b?.length) return a ?? b;
  const byName = new Map<string, S>();
  for (const s of [...(a ?? []), ...(b ?? [])]) {
    const k = s.name.trim().toLowerCase();
    const had = byName.get(k);
    if (!had || s.price < had.price) byName.set(k, s);
  }
  return [...byName.values()].sort((x, y) => x.price - y.price);
}

export function mergeFlights<T extends MergeFlight>(...lists: T[][]): T[] {
  const byKey = new Map<string, T>();
  for (const list of lists) {
    for (const f of list) {
      if (!Number.isFinite(f.price) || f.price <= 0 || f.legs.length === 0) continue;
      const k = itineraryKey(f);
      const had = byKey.get(k);
      if (!had) {
        byKey.set(k, f);
        continue;
      }
      const cheaper = f.price < had.price ? f : had;
      byKey.set(k, {
        ...cheaper,
        best: Boolean(f.best || had.best),
        sellers: sellersOf(had.sellers, f.sellers) as T["sellers"],
      });
    }
  }
  return [...byKey.values()].sort((a, b) => a.price - b.price);
}
