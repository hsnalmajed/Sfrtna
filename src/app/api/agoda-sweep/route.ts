import { NextRequest, NextResponse } from "next/server";
import { parseChildrenAges } from "@/lib/searchParamsUtil";
import { agodaCitySweep, agodaConfigured, agodaIdsOfOurCity } from "@/lib/providers/agoda";
import { agodaRows, recordSupply } from "@/lib/supply";

export const dynamic = "force-dynamic";

/**
 * Every hotel Agoda sells in the city for these dates, straight from Agoda's
 * city search (paged by price), with its rate — the hotels our copy of
 * Agoda's file lacks included:
 *
 *   /api/agoda-sweep?city=<our slug>|cid=<Agoda city>&checkIn=…&checkOut=…&adults=2[&childrenAges=7]
 *
 * → { ok, hotels: [[id, name, stars, score/10, reviews, photo URL, perNight, crossedOut|0, breakfast 0|1], …] }
 * Per night BEFORE taxes and fees, as agoda.com shows it.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = sp.get("city") || "";
  const cid = Math.floor(Number(sp.get("cid")) || 0);
  const checkIn = sp.get("checkIn") || "";
  const checkOut = sp.get("checkOut") || "";
  const adults = Math.min(9, Math.max(1, Number(sp.get("adults")) || 2));
  const childrenAges = parseChildrenAges(sp.get("childrenAges")).slice(0, 6);
  const today = new Date().toISOString().slice(0, 10);
  const yearOut = new Date(Date.now() + 330 * 86_400_000).toISOString().slice(0, 10);
  const okDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d <= yearOut;
  const nights = (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000;
  const okArea = (slug && /^[a-z0-9-]{2,60}$/.test(slug)) || (!slug && cid > 0);
  if (!okArea || !okDate(checkIn) || !okDate(checkOut) || !(nights >= 1 && nights <= 30)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const ids = slug ? ((await agodaIdsOfOurCity(slug)) ?? []) : [cid];
  if (!ids.length || !agodaConfigured()) return NextResponse.json({ ok: false, hotels: [] }, { headers: { "Cache-Control": "no-store" } });
  const q = { checkIn, checkOut, adults, childrenAges };
  const lists = await Promise.all(ids.slice(0, 4).map((id) => agodaCitySweep(id, q)));
  const seen = new Set<number>();
  const hotels = lists
    .flatMap((l) => l ?? [])
    .filter((r) => !seen.has(r.hotelId) && Boolean(seen.add(r.hotelId)))
    .map((r) => [
      r.hotelId,
      r.hotelName,
      r.starRating ?? 0,
      r.reviewScore ?? 0,
      r.reviewCount ?? 0,
      r.imageURL,
      Math.round(r.dailyRate * 100) / 100,
      r.crossedOutRate && r.crossedOutRate > r.dailyRate ? Math.round(r.crossedOutRate * 100) / 100 : 0,
      r.includeBreakfast ? 1 : 0,
      r.landingURL,
    ]);
  // Control centre: the hotels Agoda priced for this visitor (src/lib/supply.ts).
  recordSupply(req, agodaRows(hotels.map((h) => h[0] as number), slug || `cid:${cid}`));
  return NextResponse.json({ ok: lists.some((l) => l !== null), hotels }, { headers: { "Cache-Control": "no-store" } });
}
