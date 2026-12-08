import { normalizeSearch } from "./search.ts";

/** One row of an Agoda tile file: [id, cityId, lat, lng, name, stars]. */
export type AgodaRow = readonly [number, number, number, number, string, number];

export interface AgodaMatch {
  hotelId: number;
  cityId: number;
  /**
   * Every Agoda listing that matches the same hotel, best first (hotelId is
   * the first). Agoda often lists one hotel twice («Araek Taiba Hotel»
   * 74517244 + 31470589): only one may have rooms for given dates, so rates
   * are asked for all and the priced one is used (audit 8 Dec 2026).
   */
  ids: number[];
}

/** Words that say "a place to stay", not which one. */
const GENERIC = new Set(
  "hotel hotels suites suite resort spa apartments apartment residence residences inn the and by of at a al el".split(" ")
);
const words = (s: string) =>
  new Set(
    normalizeSearch(s)
      .split(/[^a-z0-9؀-ۿ]+/)
      .filter((w) => w.length > 1 && !GENERIC.has(w))
  );

/** Distance in km between (a, b) and (c, d) = (lat, lng) pairs. */
export function agodaKm(a: number, b: number, c: number, d: number) {
  const p = Math.PI / 180;
  const x = (d - b) * p * Math.cos(((a + c) * p) / 2);
  return 6371 * Math.hypot(x, (c - a) * p);
}

/**
 * Words that name the PLACE, not the hotel: those in many hotel names of the
 * same tile («madinah» 8.6% of 24_39, «dubai» 20% of 25_55, «riyadh»,
 * «istanbul», «marina», «burj»…). Measured from the tile itself, so it holds
 * for every city without a hand list (audit 8 Dec 2026: Google's «Madinah
 * Hilton» took «Shaza Regency Plaza Al Madinah», 210 m away, as its Agoda
 * twin through the word «madinah» alone — Shaza's price and page went to the
 * wrong hotel). A word in ≥ 2% of the rows and in ≥ 10 rows.
 */
const commonCache = new WeakMap<readonly AgodaRow[], Set<string>>();
export function placeWords(rows: readonly AgodaRow[]): Set<string> {
  const hit = commonCache.get(rows);
  if (hit) return hit;
  const df = new Map<string, number>();
  for (const r of rows) for (const w of words(r[4])) df.set(w, (df.get(w) ?? 0) + 1);
  const min = Math.max(10, rows.length * 0.02);
  const out = new Set([...df].filter(([, n]) => n >= min).map(([w]) => w));
  commonCache.set(rows, out);
  return out;
}

/**
 * Every Agoda row that is the same hotel, best first: within 300 m and at
 * least half of the shorter name's DISTINCTIVE words shared (place words do
 * not count, see placeWords), or within 60 m and one distinctive word shared.
 * A name with no distinctive word at all («Hotel Madinah») matches only
 * within 60 m on its full words. No match → null (never a guess at a
 * neighbour).
 */
export function matchAgodaRows(h: { name: string; lat: number; lng: number }, rows: readonly AgodaRow[]): AgodaMatch | null {
  const place = placeWords(rows);
  const all = words(h.name);
  const mine = new Set([...all].filter((w) => !place.has(w)));
  const found: { id: number; city: number; score: number }[] = [];
  for (const [id, city, la, lo, name] of rows) {
    if (Math.abs(la - h.lat) > 0.003 || Math.abs(lo - h.lng) > 0.004) continue;
    const d = agodaKm(h.lat, h.lng, la, lo);
    if (d > 0.3) continue;
    const theirsAll = words(name);
    const theirs = new Set([...theirsAll].filter((w) => !place.has(w)));
    let shared = 0;
    for (const w of mine) if (theirs.has(w)) shared++;
    const need = Math.min(mine.size, theirs.size);
    let ok = (need > 0 && shared / need >= 0.5) || (d <= 0.06 && shared >= 1);
    let score = shared / Math.max(1, need) - d;
    if (!ok && need === 0 && d <= 0.06) {
      let any = 0;
      for (const w of all) if (theirsAll.has(w)) any++;
      ok = any >= 1;
      score = any / Math.max(1, Math.min(all.size, theirsAll.size)) - d;
    }
    if (!ok || score <= 0) continue;
    found.push({ id, city, score });
  }
  if (!found.length) return null;
  found.sort((a, b) => b.score - a.score);
  return { hotelId: found[0].id, cityId: found[0].city, ids: found.map((f) => f.id) };
}

/**
 * Is Agoda hotel `id` (one the page already knows, from Agoda's own file)
 * within 350 m of this place? Google often names the hotel otherwise
 * («LVIV Hotel 7» = Agoda «Lafif Hotel Al-Khaldia»), so a name match would
 * miss it and Agoda's price would be lost (audit 8 Dec 2026).
 */
export function agodaIdNear(id: number, at: { lat: number; lng: number }, rows: readonly AgodaRow[] | null | undefined): boolean {
  const row = rows?.find((r) => r[0] === id);
  return Boolean(row && agodaKm(at.lat, at.lng, row[2], row[3]) <= 0.35);
}

/**
 * Which of a hotel's Agoda listings to show (audit 8 Dec 2026). Agoda often
 * lists one hotel twice, and only one listing may have rooms for the dates;
 * every listing that is the same hotel is asked, and the cheapest priced one
 * is used — its price and its link. Nothing is invented: no priced listing →
 * undefined (no Agoda offer for these dates).
 */
export function pricedListing<R extends { hotelId: number; dailyRate: number }>(ids: readonly number[], rates: readonly R[] | null | undefined): R | undefined {
  let best: R | undefined;
  for (const r of rates ?? []) {
    if (!ids.includes(r.hotelId) || !(Number.isFinite(r.dailyRate) && r.dailyRate > 0)) continue;
    if (!best || r.dailyRate < best.dailyRate) best = r;
  }
  return best;
}

/** The ids to ask for one hotel: the page's own id first (when it is at the hotel's place), then every name/place match. */
export function listingIds(fromPage: number | undefined, matched: readonly number[] | undefined): number[] {
  return [...new Set([...(fromPage ? [fromPage] : []), ...(matched ?? [])])].filter((n) => Number.isInteger(n) && n > 0);
}
