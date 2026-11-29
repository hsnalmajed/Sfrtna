import { NextRequest, NextResponse } from "next/server";
import { partnerSearchUrl } from "@/lib/activityLinks";
import { klookAffiliateUrl } from "@/lib/affiliateLinks";

export const dynamic = "force-dynamic";

/**
 * The way out to Klook, through Klook's OWN affiliate programme (aid 145685,
 * 5% flat — more than Travelpayouts' 2–5%, so direct first):
 *
 *   /api/go/klook?q=<what to search>   Klook's search, tagged with our aid
 *
 * A redirect, not the tagged link in the page: Stay22's LinkSwap rewrites
 * partner links it finds on the page, and the visitor's browser only ever
 * sees a link to sfrtna.com.
 *
 * Fallback: should the direct link break (Klook changes its tag, the account
 * is paused), set the Runtime variable KLOOK_DIRECT=off and every Klook button
 * goes through Travelpayouts again (/api/go/tp?b=klook) with no code change.
 *
 * Only a search is accepted — never a free URL — so this can never send
 * anyone to a page we did not choose.
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q || q.length > 120) return NextResponse.json({ error: "bad request" }, { status: 400 });
  let target: string;
  if (process.env.KLOOK_DIRECT === "off") {
    target = new URL(`/api/go/tp?b=klook&q=${encodeURIComponent(q)}`, req.nextUrl.origin).toString();
  } else {
    target = klookAffiliateUrl(partnerSearchUrl("klook", q));
  }
  return NextResponse.redirect(target, {
    status: 302,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
