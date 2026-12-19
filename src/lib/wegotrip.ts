import cities from "@/data/wegotripCities.json";
import { cachedJson } from "@/lib/edgeCache";
import type { ViatorTour } from "@/lib/viator";

/**
 * WeGoTrip's audio tours and tickets with live prices, from its partner API.
 * Our city → its city is settled beforehand by name AND country
 * (scripts/partners/wegotrip-cities.mts), never guessed while answering.
 */

const API = "https://app.wegotrip.com/api/v2";

/** The path of a tour's page, as /api/go/tp accepts it: «paris-d2988507/<tour>-p12486». */
export const WEGOTRIP_PATH = /^[a-z0-9-]{1,80}-d\d{1,9}\/[a-z0-9-]{1,160}-p\d{1,9}$/;

interface Raw {
  id?: number;
  title?: string;
  slug?: string;
  preview?: string;
  price?: number;
  currencyCode?: string;
  rating?: number | null;
  ratingsCount?: number;
  durationMax?: number;
  category?: string;
  city?: { id?: number; slug?: string };
  tags?: { available?: boolean };
}
interface Page {
  data?: { pages?: number; results?: Raw[] };
}

function toTour(p: Raw): ViatorTour | null {
  const path = `${p.city?.slug}-d${p.city?.id}/${p.slug}-p${p.id}`;
  if (!p.title || !WEGOTRIP_PATH.test(path) || p.tags?.available === false) return null;
  if (typeof p.price !== "number" || p.price <= 0 || p.currencyCode !== "USD") return null;
  return {
    code: `wgt-${p.id}`,
    title: p.title,
    description: p.category ?? "",
    photo: p.preview?.startsWith("https://") ? p.preview : undefined,
    priceFrom: p.price,
    currency: "USD",
    rating: typeof p.rating === "number" && p.ratingsCount ? p.rating : undefined,
    reviewCount: p.ratingsCount || undefined,
    durationMinutes: p.durationMax || undefined,
    url: `/api/go/tp?b=wegotrip&g=${path}`,
    seller: "WeGoTrip",
  };
}

async function page(city: number, n: number): Promise<Page | null> {
  try {
    const res = await fetch(`${API}/products/popular/?lang=en&city=${city}&currency=USD&page=${n}`, { signal: AbortSignal.timeout(8000) });
    return res.ok ? ((await res.json()) as Page) : null;
  } catch {
    return null;
  }
}

/** Every tour of the city that has a price; one hour at the edge. A failed page is not cached as «fewer tours». */
export async function wegotripTours(slug: string): Promise<ViatorTour[]> {
  const city = (cities.cities as Record<string, number>)[slug];
  if (!city) return [];
  return (
    (await cachedJson<ViatorTour[]>(`wegotrip:v1:${city}`, 3600, async () => {
      const first = await page(city, 1);
      if (!first?.data?.results) return null;
      const rest = await Promise.all(Array.from({ length: Math.min(19, (first.data.pages ?? 1) - 1) }, (_, i) => page(city, i + 2)));
      if (rest.some((r) => !r?.data?.results)) return null;
      const raw = [first, ...rest].flatMap((r) => r?.data?.results ?? []);
      const seen = new Set<string>();
      return raw.map(toTour).filter((t): t is ViatorTour => t !== null && !seen.has(t.code) && Boolean(seen.add(t.code)));
    })) ?? []
  );
}
