// Live exchange rates.
//
// A note on where these come from, because it matters and it isn't what you
// might expect: Google has no public exchange-rate API, and scraping its
// results page would be both against its terms and something that silently
// breaks the first time the page's markup changes. On a commercial site,
// numbers a traveller might act on cannot rest on a scraper.
//
// So the rate shown is fetched from a real rates feed, and the interface puts
// a one-click link next to it that runs the same conversion on Google — the
// visitor gets the live figure here and can confirm it against Google without
// typing anything.
//
// One feed, two addresses: Fawaz Ahmed's currency API (200+ currencies, SAR
// included), on jsDelivr and on its official Cloudflare Pages mirror. The
// mirror is a fallback, not a blend: mixing sources would produce a number
// neither published.
//
// Licence (5 Dec 2026 audit): the data is CC0 1.0 — public domain, no
// attribution (github.com/fawazahmed0/exchange-api LICENSE, read 5 Dec).
// open.er-api.com was dropped: its free terms require a visible link to
// exchangerate-api.com on every page using the rates, and we name no data
// source to visitors.
//
// It quotes mid-market reference rates. That is *not* the rate a bank or an
// exchange counter gives a traveller — they add a margin — and the interface
// says so rather than letting someone budget off a number they won't get.

export interface Rates {
  /** Every rate is quoted per 1 unit of this. */
  base: string;
  /** Currency code (upper case) to units per 1 base. */
  rates: Record<string, number>;
  /** ISO timestamp of the feed's own last update, not of our fetch. */
  updatedAt: string;
  /** Host the numbers came from, shown to the reader. */
  source: string;
}

const BASE = "USD";

export const RATE_FEEDS = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
  "https://latest.currency-api.pages.dev/v1/currencies/usd.json",
] as const;

/** The feed's answer as our table, or null when it is not one we can use. */
export function parseCurrencyApi(data: unknown): Rates | null {
  const d = data as { date?: unknown; usd?: unknown } | null;
  if (!d || typeof d.usd !== "object" || d.usd === null) return null;
  // This feed keys currencies in lower case; ours are upper.
  const rates: Record<string, number> = {};
  for (const [code, value] of Object.entries(d.usd as Record<string, unknown>)) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) rates[code.toUpperCase()] = value;
  }
  // A table without the riyal is not one this site can quote from.
  if (!rates.SAR) return null;
  const day = typeof d.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : null;
  return {
    base: BASE,
    rates,
    updatedAt: day ? new Date(`${day}T00:00:00Z`).toISOString() : new Date().toISOString(),
    source: "currency-api",
  };
}

async function fromCurrencyApi(url: string): Promise<Rates | null> {
  try {
    // Rates move slowly and the feed publishes daily; an hour keeps the page
    // fast without ever showing something meaningfully stale.
    const res = await fetch(url, { headers: { Accept: "application/json" }, next: { revalidate: 3600 } });
    if (!res.ok) return null;
    return parseCurrencyApi(await res.json());
  } catch {
    return null;
  }
}

/**
 * The current rates table, or null if both feeds are unreachable.
 *
 * Null is a real answer here, not a failure to handle: the page shows that it
 * can't quote a rate right now and still offers the Google link. Falling back
 * to a hard-coded table would mean printing a number that was true months ago
 * as though it were today's.
 */
export async function fetchRates(): Promise<Rates | null> {
  for (const url of RATE_FEEDS) {
    const rates = await fromCurrencyApi(url);
    if (rates) return rates;
  }
  return null;
}

/**
 * `amount` in `from`, expressed in `to`.
 *
 * Both currencies are quoted against the same base, so the cross rate is one
 * divided by the other. Returns null when either currency is missing from the
 * feed — better an honest "unavailable" than a conversion through a rate we
 * don't have.
 */
export function convert(
  amount: number,
  from: string,
  to: string,
  rates: Rates
): number | null {
  const rate = rateBetween(from, to, rates);
  if (rate === null) return null;
  return amount * rate;
}

/** Units of `to` for one unit of `from`. */
export function rateBetween(from: string, to: string, rates: Rates): number | null {
  if (from === to) return 1;
  const fromRate = from === rates.base ? 1 : rates.rates[from];
  const toRate = to === rates.base ? 1 : rates.rates[to];
  if (!fromRate || !toRate) return null;
  return toRate / fromRate;
}

/**
 * A Google search that runs this exact conversion, so the visitor can check
 * our number against theirs in one tap.
 */
export function googleRateUrl(amount: number, from: string, to: string): string {
  const query = `${amount} ${from} to ${to}`;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}
