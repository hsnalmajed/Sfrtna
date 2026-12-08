// A budget is a ceiling (owner, 8 Dec 2026, critical fix 2): with a budget,
// nothing priced above it is shown — not behind a button, not labelled
// «over» — and nothing without a price, since an unpriced result cannot be
// said to fit. Used on the server (what /api/discover answers) and again on
// each results page, so a stale or cached answer cannot slip one through.

/** A price fits when the budget is unset (≤ 0), or the price is known and no higher. */
export function fits(price: number | null | undefined, budget: number): boolean {
  if (!(budget > 0)) return true;
  return typeof price === "number" && Number.isFinite(price) && price > 0 && price <= budget;
}

/** One suggested destination: the flight against the budget, the hotel (when asked) against its own. */
export function suggestionFits(
  s: { totalPrice: number; stay?: { total: number } },
  budget: number,
  hotelBudget = 0
): boolean {
  if (!fits(s.totalPrice, budget)) return false;
  if (hotelBudget > 0 && !fits(s.stay?.total, hotelBudget)) return false;
  return true;
}

/** One route of several countries: every flight priced, the whole within the budget, the hotels within theirs. */
export function routeFits(
  r: { totalPrice: number; partlyPriced?: boolean; hotelTotal?: number },
  budget: number,
  hotelBudget = 0
): boolean {
  if (r.partlyPriced) return false;
  if (!fits(r.totalPrice, budget)) return false;
  if (hotelBudget > 0 && !fits(r.hotelTotal, hotelBudget)) return false;
  return true;
}
