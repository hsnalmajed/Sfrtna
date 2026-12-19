// What each partner actually delivered to visitors, for the control centre's
// «التغطية والمخزون» (owner 17 Dec 2026: «how many hotels / flights /
// activities from each partner»). Written on the server at the moment one of
// our routes answers a real search — never from the browser, so nobody can
// inflate it — and only items with a LIVE price (owner rule: a price is the
// partner's live price or nothing).
//
// Fire-and-forget: the visitor's answer never waits for it (ctx.waitUntil),
// and any failure is swallowed. Our own checks (smoke token) are not counted.
// Stored by the Ops Durable Object (ops.js supplyAdd): one row per day,
// category, partner and DIFFERENT item, so a hotel seen in ten searches
// counts once.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { FallbackFlight, HotelResult } from "@/lib/providers/serpapi";
import type { ViatorTour } from "@/lib/viator";

export type SupplyCat = "hotel" | "flight" | "airline" | "activity" | "esim";
export type SupplyRow = [cat: SupplyCat, partner: string, item: string, scope: string];

interface OpsStub {
  supplyAdd(day: string, rows: SupplyRow[]): Promise<unknown>;
}
interface OpsNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): OpsStub;
}

/** The Riyadh calendar day (UTC+3), as the control centre counts days. */
export const riyadhDay = (ms = Date.now()): string => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 10);

function isOwnCheck(req: Request): boolean {
  const smoke = process.env.SMOKE_TOKEN;
  return Boolean(smoke && req.headers.get("x-sfrtna-smoke") === smoke);
}

/** Records rows without delaying the answer. Safe outside Cloudflare (does nothing). */
export function recordSupply(req: Request, rows: SupplyRow[]): void {
  if (!rows.length || isOwnCheck(req)) return;
  try {
    const { env, ctx } = getCloudflareContext();
    const ns = (env as unknown as { OPS?: OpsNamespace }).OPS;
    if (!ns) return;
    const write = ns
      .get(ns.idFromName("ops"))
      .supplyAdd(riyadhDay(), rows)
      .catch(() => undefined);
    ctx.waitUntil(write);
  } catch {
    // `next dev`, or no request context: nothing to record.
  }
}

/** A partner name as the table shows it: Agoda always «Agoda», others as the source wrote them. */
export function partnerName(source: string): string {
  const s = source.replace(/\s+/g, " ").trim().slice(0, 60);
  return /^agoda(\.com)?$/i.test(s) ? "Agoda" : s;
}

const priced = (...n: (number | null | undefined)[]) => n.some((x) => typeof x === "number" && x > 0);

/**
 * Hotels from a hotel list or one hotel's page: every site that gave a live
 * price, one row per (site, hotel). A hotel is keyed by its Agoda id when
 * known (so Agoda's own list and Google's list count it once), else Google's
 * id, else its name.
 */
export function hotelRows(hotels: HotelResult[], scope: string): SupplyRow[] {
  const rows: SupplyRow[] = [];
  for (const h of hotels) {
    const key = h.agodaId ? `a:${h.agodaId}` : h.token ? `g:${h.token}` : `n:${h.name.toLowerCase().slice(0, 120)}`;
    const seen = new Set<string>();
    for (const o of h.offers) {
      if (!o.source || !priced(o.perNight, o.total, o.perNightBeforeTax)) continue;
      const p = partnerName(o.source);
      if (seen.has(p)) continue;
      seen.add(p);
      rows.push(["hotel", p, key, scope]);
    }
  }
  return rows;
}

/** Agoda's own city list: each hotel Agoda priced (Lite API rates). */
export function agodaRows(hotelIds: number[], scope: string): SupplyRow[] {
  return hotelIds.map((id) => ["hotel", "Agoda", `a:${id}`, scope] as SupplyRow);
}

/** One itinerary, whichever source found it: its flights and dates. */
function itineraryKey(f: FallbackFlight): string {
  const legs = [...f.legs, ...(f.back?.legs ?? [])];
  return legs.map((l) => `${l.flightNumber || l.airline}@${l.depDate}`).join("|").slice(0, 160);
}

/**
 * Flights shown with a live price: one row per (seller, itinerary) and per
 * (airline, itinerary). A flight with no seller list carries the price the
 * source itself gave (`source`: «Google Flights»).
 */
export function flightRows(flights: FallbackFlight[], scope: string, source: string): SupplyRow[] {
  const rows: SupplyRow[] = [];
  for (const f of flights) {
    if (!priced(f.price) || !f.legs.length) continue;
    const key = itineraryKey(f);
    const sellers = (f.sellers ?? []).filter((s) => s.name && priced(s.price));
    const names = new Set(sellers.length ? sellers.map((s) => partnerName(s.name)) : [source]);
    for (const n of names) rows.push(["flight", n, key, scope]);
    const airlines = new Set([...f.legs, ...(f.back?.legs ?? [])].map((l) => l.airline.trim()).filter(Boolean));
    for (const a of airlines) rows.push(["airline", a.slice(0, 60), key, scope]);
  }
  return rows;
}

/** Activities with a live price. */
export function activityRows(partner: string, tours: ViatorTour[], scope: string): SupplyRow[] {
  return tours.filter((t) => t.code && priced(t.priceFrom)).map((t) => ["activity", partner, t.code, scope] as SupplyRow);
}
