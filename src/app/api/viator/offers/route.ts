import { NextResponse } from "next/server";
import { recordAnswer } from "@/lib/opsRecord";
import { COUNTRY_CITIES } from "@/lib/cities";
import { CITY_COORDS } from "@/data/cityCoords";
import { viatorConfigured, viatorDebug, viatorDestinationFor, viatorOffers } from "@/lib/viator";
import { activityRows, recordSupply } from "@/lib/supply";
import { wegotripTours } from "@/lib/wegotrip";
import { mergeTours, toursNaming } from "@/lib/tourMerge";

export const dynamic = "force-dynamic";

const NAME_EN: Record<string, string> = Object.fromEntries(Object.values(COUNTRY_CITIES).flatMap((l) => l.map((c) => [c.slug, c.nameEn])));

/**
 * Tours and tickets for one of our cities, or for one place in it (?q=Hagia
 * Sophia): Viator's and WeGoTrip's as one list, each with its live price. Asked for by the page in the browser, not written
 * into the HTML: Viator's own content must not be indexed (its licence), and
 * every /api answer carries X-Robots-Tag: noindex.
 */
export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const slug = sp.get("city") ?? "";
  const q = (sp.get("q") ?? "").replace(/[<>]/g, "").trim().slice(0, 80) || undefined;
  // A city's whole list (no top N); one place: its own few.
  const n = Math.min(q ? 12 : 500, Math.max(1, Number(sp.get("n")) || 6));
  const at = CITY_COORDS[slug];
  const name = NAME_EN[slug];
  if (!at || !name) return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  const fromViator = async () => {
    const dest = viatorConfigured() ? await viatorDestinationFor(slug, name, at.lat, at.lon) : null;
    return { dest, list: dest ? await viatorOffers(dest, q, n) : [] };
  };
  if (sp.get("debug") === "1") {
    const { dest, list } = await fromViator();
    return NextResponse.json({ dest, offers: list.length, wegotrip: (await wegotripTours(slug)).length, debug: await viatorDebug() });
  }
  const [{ list: viator }, wegotrip] = await Promise.all([fromViator(), wegotripTours(slug)]);
  const others = q ? toursNaming(wegotrip, q, name) : wegotrip;
  const offers = mergeTours(viator, others).slice(0, n);
  // Control centre: this answer, empty or not (src/lib/opsRecord.ts).
  recordAnswer(request, "activity", slug, offers.length);
  // Control centre: the activities each seller priced for this visitor (src/lib/supply.ts).
  recordSupply(request, [...activityRows("Viator", offers.filter((o) => !o.seller), slug), ...activityRows("WeGoTrip", offers.filter((o) => o.seller === "WeGoTrip"), slug)]);
  return NextResponse.json({ ok: true, offers }, { headers: { "Cache-Control": "public, max-age=600" } });
}
