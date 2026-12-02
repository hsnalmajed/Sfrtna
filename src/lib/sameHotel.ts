import { normalizeSearch } from "@/lib/search";

/** km between two points. */
export const kmApart = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

const SKIP = new Set(
  ["hotel", "hotels", "apartments", "apartment", "suites", "suite", "residence", "inn", "al", "the", "and", "فندق", "شقق", "أجنحة", "اجنحة", "للشقق", "الفندقية", "المخدومة", "للوحدات", "السكنية"].map((w) => normalizeSearch(w)),
);

/**
 * Is a search engine's answer for a hotel searched by name really that hotel?
 * Google often answers ANOTHER hotel nearby («Lafif Apartments Al-Salam» →
 * «أزار للشقق الفندقية», 3 Dec): a wrong hotel's price or page must never
 * appear under the searched name. Same place (≤ 350 m from where we know the
 * hotel is), or a distinctive word of the searched name in its name (and
 * not more than 2 km away when we know the place).
 */
export function sameHotel(
  found: { name: string; nameAr?: string | null; lat: number | null; lng: number | null },
  searched: string,
  at: { lat: number; lng: number } | null,
): boolean {
  const d = at && at.lat && found.lat != null && found.lng != null ? kmApart(at, { lat: found.lat, lng: found.lng }) : null;
  if (d != null && d <= 0.35) return true;
  if (d != null && d > 2) return false;
  const words = normalizeSearch(searched)
    .split(" ")
    .filter((w) => w.length > 2 && !SKIP.has(w));
  const hay = `${normalizeSearch(found.name)} ${normalizeSearch(found.nameAr ?? "")}`;
  return words.length > 0 && words.some((w) => hay.includes(w));
}
