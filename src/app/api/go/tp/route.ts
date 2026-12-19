import { NextRequest, NextResponse } from "next/server";
import { cachedJson } from "@/lib/edgeCache";
import { partnerSearchUrl, type ActivityPartner } from "@/lib/activityLinks";
import { BRANDS, brandPage, type PlaceBrand } from "@/lib/tripEssentials";
import { travelpayoutsMarker } from "@/lib/providers/travelpayouts";
import { tpSubId } from "@/lib/tpSubId";
import { ESIM_ID } from "@/lib/airaloFeed";
import { WEGOTRIP_PATH } from "@/lib/wegotrip";

export const dynamic = "force-dynamic";

/**
 * Our way out to Travelpayouts partners, through our affiliate link:
 *
 *   /api/go/tp?b=<klook|tiqets>&q=<what to search>   the partner's search
 *   /api/go/tp?b=aviasales&s=<flight search code>   Aviasales' flight search
 *   /api/go/tp?b=<brand>&c=<country code>&p=<city slug>
 *       a page checked for that place, or the partner's own home when it is
 *       itself a search (see tripEssentials.ts)
 *   /api/go/tp?b=airalo&c=<country>&e=<plan>        that eSIM plan's page
 *   /api/go/tp?b=wegotrip&g=<city>/<tour>           that tour's page
 *
 * Travelpayouts makes the link (POST /links/v1/create, our server token);
 * each one is kept at the edge for 30 days, so a popular search asks once.
 * Should Travelpayouts refuse or be down, the visitor still lands on the
 * partner's search — without our tag, never on an error page.
 *
 * Only a partner from the lists, with a search or a place we hold a checked
 * page for (tripEssentials.ts), is accepted — never a free URL — so this can
 * never send anyone to a page we did not choose.
 */

/** Our Travelpayouts project ("Sfrtna"), subscribed to these brands. */
const TP_PROJECT = 577683;
const SEARCH_BRANDS = new Set<string>(["klook", "tiqets"]);
const PAGE_BRANDS = new Set<string>(Object.keys(BRANDS));

interface CreateResponse {
  result?: { links?: { url?: string; code?: string; partner_url?: string }[] };
}

const kindOf = (brand: string) => (PAGE_BRANDS.has(brand) ? BRANDS[brand as PlaceBrand].kind : undefined);

async function partnerLink(url: string, subId: string): Promise<string | null> {
  const token = process.env.TRAVELPAYOUTS_TOKEN;
  if (!token) return null;
  // v2 key: the sub_id is part of the link (old entries all said «activities»).
  const hit = await cachedJson<{ url: string }>(`tp-link2:${subId}:${url}`, 30 * 86_400, async () => {
    try {
      const res = await fetch("https://api.travelpayouts.com/links/v1/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Access-Token": token },
        body: JSON.stringify({
          trs: TP_PROJECT,
          marker: Number(travelpayoutsMarker()),
          shorten: false,
          links: [{ url, sub_id: subId }],
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as CreateResponse;
      const link = body.result?.links?.[0];
      return link?.code === "success" && link.partner_url ? { url: link.partner_url } : null;
    } catch {
      return null;
    }
  });
  return hit?.url ?? null;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const brand = sp.get("b") || "";
  let plain: string | null = null;
  if (SEARCH_BRANDS.has(brand)) {
    const q = (sp.get("q") || "").trim();
    if (q && q.length <= 120) plain = partnerSearchUrl(brand as ActivityPartner, q);
  } else if (PAGE_BRANDS.has(brand)) {
    plain = brandPage(brand as PlaceBrand, {
      country: (sp.get("c") || "").toUpperCase(),
      city: sp.get("p") || "",
    });
    // One plan or one tour (both listed with their price): its own page, on
    // the partner's own host — only the path's last part comes from the link.
    const plan = sp.get("e") || "";
    if (brand === "airalo" && plan) plain = plain && ESIM_ID.test(plan) ? `${plain}/${encodeURIComponent(plan)}` : null;
    const tour = sp.get("g") || "";
    if (brand === "wegotrip" && tour) plain = WEGOTRIP_PATH.test(tour) ? `https://wegotrip.com/${tour}/` : null;
  } else if (brand === "aviasales") {
    // The flight search on the partner's own site, for the trip as
    // flightSearchCode writes it ("RUH1612IST2312c211"). Used by the iPhone
    // app, where the widget does not run in our page (lib/iosClean.ts).
    const code = sp.get("s") || "";
    if (/^[A-Z]{3}\d{4}[A-Z]{3}(\d{4})?[wcf]?\d{1,3}$/.test(code)) plain = `https://www.aviasales.com/search/${code}`;
  } else if (brand === "kiwi") {
    // Kiwi.com's flight search for the trip (suppliers.ts kiwiUrl).
    const code = (k: string) => (/^[A-Z]{3}$/.test(sp.get(k) || "") ? (sp.get(k) as string) : "");
    const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(sp.get(k) || "") ? (sp.get(k) as string) : "");
    const count = (k: string, max: number) => Math.min(max, Math.max(0, Number(sp.get(k)) || 0));
    const from = code("from");
    const to = code("to");
    const d = date("d");
    if (from && to && d && from !== to) {
      const u = new URL("https://www.kiwi.com/deep");
      u.searchParams.set("from", from);
      u.searchParams.set("to", to);
      u.searchParams.set("departure", d);
      const r = date("r");
      if (r) u.searchParams.set("return", r);
      u.searchParams.set("adults", String(Math.max(1, count("a", 9))));
      u.searchParams.set("children", String(count("c", 8)));
      u.searchParams.set("infants", String(count("i", 4)));
      const cur = sp.get("cur") || "";
      if (/^[A-Z]{3}$/.test(cur)) u.searchParams.set("currency", cur.toLowerCase());
      u.searchParams.set("lang", sp.get("l") === "en" ? "en" : "ar");
      plain = u.toString();
    }
  }
  if (!plain) return NextResponse.json({ error: "bad request" }, { status: 400 });
  // Without Travelpayouts' answer, the partner still gets our marker.
  const fallback = brand === "aviasales" ? `${plain}?marker=${travelpayoutsMarker()}` : plain;
  const target = (await partnerLink(plain, tpSubId(brand, kindOf))) ?? fallback;
  return NextResponse.redirect(target, {
    status: 302,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
