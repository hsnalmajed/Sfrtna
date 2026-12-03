import { NextRequest, NextResponse } from "next/server";
import { agodaAffiliateUrl } from "@/lib/affiliateLinks";
import { agodaWorldDetails } from "@/lib/providers/agoda";
import { goLanding } from "@/lib/goLanding";

export const dynamic = "force-dynamic";

/**
 * The way out to Agoda: /api/go/agoda?landing=<an agoda.com page>
 * redirects to that page with our Agoda affiliate tag (cid).
 *
 * Why a redirect and not the tagged link itself: Stay22's LinkSwap, which the
 * site loads, rewrites agoda.com links it finds on the page into its own, so a
 * booking would pay through Stay22 and Stay22 would keep a share. It leaves
 * links to our own domain alone (same as /api/go/expedia).
 *
 * Only www.agoda.com pages are accepted: anything else gets a 400, so this can
 * never be used to send someone to another site.
 */
export async function GET(req: NextRequest) {
  const landing = goLanding(req.nextUrl.searchParams);
  let url: URL;
  try {
    url = new URL(landing);
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  if (url.protocol !== "https:" || url.hostname !== "www.agoda.com") {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  // A search link for one hotel (partnersearch.aspx?hid=…, ours or the API's)
  // lands on Agoda's LIST of the city with that hotel «selected» — the
  // traveller has to find it again (owner 3 Dec). Agoda's own page for the
  // hotel, from its Hotel Data File, with the same dates and party instead.
  const page = await hotelPage(url);
  return NextResponse.redirect(agodaAffiliateUrl((page ?? url).toString()), {
    status: 302,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

/** Agoda's page for the hotel in a partnersearch link, same dates and party (null: unknown). */
async function hotelPage(url: URL): Promise<URL | null> {
  if (!/partnersearch\.aspx$/i.test(url.pathname)) return null;
  const get = (...names: string[]) => {
    for (const [k, v] of url.searchParams) if (names.includes(k.toLowerCase())) return v;
    return "";
  };
  const hid = Math.floor(Number(get("hid")));
  if (!(hid > 0)) return null;
  const path = (await agodaWorldDetails(hid).catch(() => null))?.u;
  if (!path || !/^\/[\w./%-]+\.html$/.test(path)) return null;
  const checkIn = get("checkin");
  const checkOut = get("checkout");
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
  const out = new URL(`https://www.agoda.com${path}`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(checkIn) && nights >= 1) {
    out.searchParams.set("checkIn", checkIn);
    out.searchParams.set("los", String(nights));
  }
  out.searchParams.set("adults", get("numberofadults", "adults") || "2");
  out.searchParams.set("rooms", get("rooms") || "1");
  const kids = get("numberofchildren", "children");
  out.searchParams.set("children", kids || "0");
  const ages = get("childages", "childrenages");
  if (ages) out.searchParams.set("childAges", ages);
  out.searchParams.set("currency", get("currency") || "SAR");
  return out;
}
