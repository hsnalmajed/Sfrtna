/**
 * The sellers of one flight, as «احجز» lists them (owner 19 Dec 2026): every
 * site that sells it, each with its live price and its own button, cheapest
 * first; none without a price; none the owner refused.
 *
 * No imports: run as it is by node's tests.
 */
export interface SellerRow {
  name: string;
  /** Live, for the whole party, in the search's currency. */
  price: number;
  href: string;
  airline: boolean;
  /** The button goes through our programme with that company. */
  ours: boolean;
}

/** Left out by the owner's decision after the trust study (docs/SITES_STUDY.md, 19 Dec 2026). */
const REFUSED = new Set(["travelwings", "ubfly"]);

/** «Trip.com», «trip.com» → «trip»; «Etihad Airways» → «etihad»: one company, whatever the source calls it. */
export function sellerKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\.(com|net|sa|ae)$/, "")
    .replace(/\s+(airlines?|airways|air\s?lines)$/, "")
    .replace(/[\s._-]+/g, "");
}

export function sellerAllowed(name: string): boolean {
  return !REFUSED.has(sellerKey(name));
}

/**
 * Several answers for the same flight as one list: each company once, at its
 * lowest price (equal price: the link that pays us), unpriced and refused
 * ones left out, cheapest first.
 */
export function joinSellers(...lists: SellerRow[][]): SellerRow[] {
  const byKey = new Map<string, SellerRow>();
  for (const x of lists.flat()) {
    if (!(x.price > 0) || !Number.isFinite(x.price) || !x.href || !sellerAllowed(x.name)) continue;
    const k = sellerKey(x.name);
    const had = byKey.get(k);
    if (!had || x.price < had.price || (x.price === had.price && x.ours && !had.ours)) {
      byKey.set(k, { ...x, airline: x.airline || Boolean(had?.airline) });
    }
  }
  return [...byKey.values()].sort((a, b) => a.price - b.price);
}
