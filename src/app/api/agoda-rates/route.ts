import { NextRequest, NextResponse } from "next/server";
import { parseChildrenAges } from "@/lib/searchParamsUtil";
import { agodaConfigured, agodaRatesMany } from "@/lib/providers/agoda";
import { agodaRows, recordSupply } from "@/lib/supply";

export const dynamic = "force-dynamic";

/**
 * Agoda's live rate for a part of a city's hotels (owner 3 Dec «everything,
 * priced»: every hotel of the city is asked, not only the page shown):
 *
 *   /api/agoda-rates?ids=1,2,3…(≤300)&checkIn=…&checkOut=…&adults=2[&childrenAges=7]
 *
 * → { rates: [[id, perNight, crossedOut|0, breakfast 0|1, room], …], ok }
 * Per night BEFORE taxes and fees, as agoda.com shows it. A hotel missing from
 * `rates` has no room at Agoda for these dates.
 */
const MAX = 300;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ids = (sp.get("ids") || "")
    .split(",")
    .map((s) => Math.floor(Number(s)))
    .filter((n) => Number.isFinite(n) && n > 0 && n < 1e10);
  const checkIn = sp.get("checkIn") || "";
  const checkOut = sp.get("checkOut") || "";
  const adults = Math.min(9, Math.max(1, Number(sp.get("adults")) || 2));
  const childrenAges = parseChildrenAges(sp.get("childrenAges")).slice(0, 6);
  const today = new Date().toISOString().slice(0, 10);
  const yearOut = new Date(Date.now() + 330 * 86_400_000).toISOString().slice(0, 10);
  const okDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d <= yearOut;
  const nights = (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000;
  if (!ids.length || ids.length > MAX || !okDate(checkIn) || !okDate(checkOut) || !(nights >= 1 && nights <= 30)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const got = agodaConfigured() ? await agodaRatesMany(ids, { checkIn, checkOut, adults, childrenAges }) : null;
  const want = new Set(ids);
  const rates = (got ?? [])
    .filter((r) => want.has(r.hotelId))
    .map((r) => [
      r.hotelId,
      Math.round(r.dailyRate * 100) / 100,
      r.crossedOutRate && r.crossedOutRate > r.dailyRate ? Math.round(r.crossedOutRate * 100) / 100 : 0,
      r.includeBreakfast ? 1 : 0,
      r.roomtypeName || "",
      // Agoda's own link to THIS hotel for these dates (its page, not a list).
      r.landingURL,
    ]);
  // Control centre: the hotels Agoda priced for this visitor (src/lib/supply.ts).
  // The page sends its city when it knows it (city=<our slug>).
  const city = sp.get("city") || "";
  recordSupply(req, agodaRows(rates.map((r) => r[0] as number), /^[a-z0-9-]{2,60}$/.test(city) ? city : ""));
  return NextResponse.json({ ok: got !== null, rates }, { headers: { "Cache-Control": "no-store" } });
}
