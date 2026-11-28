import { NextRequest, NextResponse } from "next/server";
import { words } from "@/lib/hotelIndex";
import { normalizeSearch } from "@/lib/search";
import { agodaWordKey } from "@/lib/agodaWords";
import { agodaCitiesByWord } from "@/lib/providers/agoda";

export const dynamic = "force-dynamic";

/**
 * Agoda's cities by name, Arabic or English, for the hotel city box — the
 * places we don't list ourselves (villages, islands, resort towns):
 *   /api/agoda-cities?q=باروس → { items: [{ id, name, nameAr, country, countryAr, hotels }] }
 * Our own cities are left out (the box lists them itself). 2–60 characters.
 */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  const ws = words(q);
  if (q.length < 2 || q.length > 60 || !ws.length) {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }
  const lead = [...ws].sort((a, b) => b.length - a.length)[0];
  const key = agodaWordKey(lead);
  const hits = key ? await agodaCitiesByWord(key) : [];
  const items = hits
    .filter((h) => !h[6])
    .filter((h) => {
      const name = words(`${h[1]} ${h[2]}`);
      const country = normalizeSearch(`${h[3]} ${h[4]}`);
      // Every typed word opens a word of the name (or names the country).
      return ws.every((w) => name.some((n) => n.startsWith(w) || n.startsWith(w.replace(/^ال/, ""))) || country.includes(w));
    })
    .slice(0, 8)
    .map(([id, name, nameAr, country, countryAr, hotels]) => ({ id, name, nameAr, country, countryAr, hotels }));
  return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
