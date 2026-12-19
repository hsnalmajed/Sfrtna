import { NextRequest, NextResponse } from "next/server";
import { esimPlans } from "@/lib/airalo";
import { fetchRates, rateBetween } from "@/lib/rates";
import { recordSupply } from "@/lib/supply";

export const dynamic = "force-dynamic";

/**
 * A country's eSIM plans with the seller's live prices (USD, its own
 * currency) and today's riyal rate for the «≈» beside them.
 *   /api/esims?c=TR
 */
export async function GET(req: NextRequest) {
  const c = (req.nextUrl.searchParams.get("c") || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  const [plans, rates] = await Promise.all([esimPlans(c), fetchRates()]);
  if (!plans) return NextResponse.json({ ok: false, reason: "unavailable" }, { headers: { "Cache-Control": "no-store" } });
  recordSupply(req, plans.map((p) => ["esim", "Airalo", `${c}:${p.id}`, c]));
  return NextResponse.json(
    { ok: true, plans, sar: rates ? rateBetween("USD", "SAR", rates) : null },
    { headers: { "Cache-Control": "public, max-age=600" } }
  );
}
