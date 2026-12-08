import { normalizeSearch } from "./search.ts";

/** km between two points. */
export const kmApart = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

const SKIP = new Set(
  [
    "hotel", "hotels", "apartments", "apartment", "suites", "suite", "residence", "inn", "al", "the", "and", "فندق", "شقق", "أجنحة", "اجنحة", "للشقق", "الفندقية", "المخدومة", "للوحدات", "السكنية",
    // Words many hotels share, which say nothing about WHICH hotel (audit
    // 8 Dec 2026: «Shaza Regency Plaza Al Madinah» was taken for «Madinah
    // Hilton» 210 m away through «madinah»).
    "plaza", "grand", "royal", "palace", "tower", "towers", "city", "view", "central", "center", "centre", "international", "house", "home", "homes", "stay", "room", "rooms", "studio", "luxury", "near", "haram", "mosque", "masjid", "prophet", "nabawi",
    // Place names: the city or country a hotel is in is part of many names
    // and of the area our searches send («… Medina, Saudi Arabia»).
    "madinah", "medina", "madina", "munawwarah", "munawara", "monawara", "almonawara", "makkah", "mecca", "makka", "mukarramah", "jeddah", "jedda", "riyadh", "dammam", "khobar", "taif", "abha", "tabuk", "dubai", "abu", "dhabi", "sharjah", "doha", "kuwait", "manama", "muscat", "cairo", "istanbul", "trabzon", "baku", "tbilisi", "kuala", "lumpur", "london", "paris",
    "saudi", "arabia", "arab", "emirates", "uae", "qatar", "bahrain", "oman", "egypt", "turkey", "türkiye", "azerbaijan", "georgia", "malaysia",
    "المدينة", "المنورة", "مكة", "المكرمة", "جدة", "الرياض", "الدمام", "الخبر", "الطائف", "دبي", "الدوحة", "إسطنبول", "اسطنبول", "السعودية",
  ].map((w) => normalizeSearch(w)),
);

/** Same place on its own (no shared word): Google's name for the hotel may be another («LVIV Hotel 7»). */
const SAME_PLACE_KM = 0.12;

/**
 * Is a search engine's answer for a hotel searched by name really that hotel?
 * Google often answers ANOTHER hotel nearby («Lafif Apartments Al-Salam» →
 * «أزار للشقق الفندقية», 3 Dec): a wrong hotel's price or page must never
 * appear under the searched name. Same place (≤ 120 m from where we know the
 * hotel is), or a distinctive word of the searched name in its name (and
 * not more than 2 km away when we know the place). Place and common words
 * never count (SKIP). Was ≤ 350 m by place alone until 8 Dec 2026: in
 * Madinah's centre that took a neighbour 210 m away.
 */
export function sameHotel(
  found: { name: string; nameAr?: string | null; lat: number | null; lng: number | null },
  searched: string,
  at: { lat: number; lng: number } | null,
): boolean {
  const d = at && at.lat && found.lat != null && found.lng != null ? kmApart(at, { lat: found.lat, lng: found.lng }) : null;
  if (d != null && d <= SAME_PLACE_KM) return true;
  if (d != null && d > 2) return false;
  const words = normalizeSearch(searched)
    .split(" ")
    .filter((w) => w.length > 2 && !SKIP.has(w));
  const hay = `${normalizeSearch(found.name)} ${normalizeSearch(found.nameAr ?? "")}`;
  return words.length > 0 && words.some((w) => hay.includes(w));
}
