import { NextResponse } from "next/server";
import { COUNTRY_CITIES } from "@/lib/cities";
import { CONTINENTS, findCountry, type Continent } from "@/lib/countries";
import { seasonRecord } from "@/lib/travelSeason/site";
import { SEASON_KINDS, seasonKindsOf, type SeasonKind } from "@/lib/travelSeason/kinds";

export const dynamic = "force-dynamic";

/** One destination at its best in the month asked (what «رفيق السفر» draws as a card). */
export interface SeasonPick {
  code: string;
  slug: string;
  name: string;
  country: string;
  cls: "EXCELLENT" | "VERY_GOOD";
  season: string;
  icon: string;
  high: number | null;
  low: number | null;
  highlight: string;
  highlightIcon: string;
}

const csv = <T extends string>(v: string | null, allowed: readonly T[]): T[] =>
  (v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x): x is T => (allowed as readonly string[]).includes(x));

/**
 * «رفيق السفر» → «مواسم السفر»: every destination rated ممتاز or جيد جدًا in
 * a month — the same records and the same rule as the «متى أسافر؟» page by
 * month (src/components/CitySeasons.tsx: those two classes, best score
 * first), narrowed by continent and season kind. Never cut to a top N.
 */
export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const month = Number(sp.get("m"));
  if (!Number.isInteger(month) || month < 1 || month > 12) return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  const ar = sp.get("l") !== "en";
  const continents = csv<Continent>(sp.get("c"), CONTINENTS);
  const kinds = csv<SeasonKind>(sp.get("k"), SEASON_KINDS);
  const picks: (SeasonPick & { score: number })[] = [];
  for (const [code, cities] of Object.entries(COUNTRY_CITIES)) {
    const country = findCountry(code);
    if (!country || (continents.length && !continents.includes(country.continent))) continue;
    for (const c of cities) {
      const r = seasonRecord(c.slug, month);
      if (!r || (r.classification !== "EXCELLENT" && r.classification !== "VERY_GOOD")) continue;
      if (kinds.length && !seasonKindsOf(r.seasonNameEn).some((k) => kinds.includes(k))) continue;
      picks.push({
        code,
        slug: c.slug,
        name: ar ? c.nameAr : c.nameEn,
        country: ar ? country.nameAr : country.nameEn,
        cls: r.classification,
        season: (ar ? r.seasonNameAr : r.seasonNameEn) ?? "",
        icon: r.seasonIcon ?? "",
        high: r.averageHighC ?? null,
        low: r.averageLowC ?? null,
        highlight: (ar ? r.highlightAr : r.highlightEn) ?? "",
        highlightIcon: r.highlightIcon ?? "",
        score: r.finalScore ?? 0,
      });
    }
  }
  picks.sort((a, b) => b.score - a.score);
  const items: SeasonPick[] = picks.map((p) => {
    const { score, ...pick } = p;
    void score;
    return pick;
  });
  return NextResponse.json({ ok: true, month, items }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
