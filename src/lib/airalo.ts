import pages from "@/data/partnerPages.json";
import { parsePlan, type EsimPlan } from "@/lib/airaloFeed";
import { cachedJson } from "@/lib/edgeCache";

/**
 * Airalo's eSIM plans with their live prices, from the price feed Airalo
 * publishes for its partners (one file, every country). Checked 19 Dec 2026:
 * the feed's prices for Turkey are the same as on the country's page.
 *
 * The file is 16 MB, so it is read as it arrives and only the few fields we
 * show are kept (about 200 KB); kept six hours at the edge.
 */

const FEED = "https://www.airalo.com/products.xml";
const TTL = 6 * 3600;

type Feed = Record<string, EsimPlan[]>;

async function readFeed(): Promise<Feed | null> {
  try {
    const res = await fetch(FEED, { signal: AbortSignal.timeout(25_000) });
    if (!res.ok || !res.body) return null;
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    const out: Feed = {};
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += value;
      let end: number;
      let from = 0;
      while ((end = buf.indexOf("</item>", from)) >= 0) {
        const p = parsePlan(buf.slice(from, end));
        if (p) (out[p.page] ??= []).push(p.plan);
        from = end + 7;
      }
      if (from) buf = buf.slice(from);
    }
    for (const list of Object.values(out)) list.sort((a, b) => a.usd - b.usd || b.days - a.days);
    // A file cut short is not a price list: better nothing than half the plans.
    return buf.includes("</rss>") && Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

const countryPage = (country: string): string | null => {
  const url = (pages.countries as Record<string, { airalo?: string }>)[country]?.airalo;
  return url ? (url.split("/").pop() ?? null) : null;
};

/** Is there an eSIM page for this country at all? (No request.) */
export const hasEsim = (country: string): boolean => Boolean(countryPage(country));

/** The country's plans, cheapest first; null when the feed cannot be read now. */
export async function esimPlans(country: string): Promise<EsimPlan[] | null> {
  const page = countryPage(country);
  if (!page) return [];
  const feed = await cachedJson<Feed>("airalo-feed:v1", TTL, readFeed);
  return feed ? (feed[page] ?? []) : null;
}
