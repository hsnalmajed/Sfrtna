/** «رفيق السفر» v2 — the site's own places for the trip model (v1's, plus each country's currency). */

import { tripPlaces } from "@/lib/companion/places";
import { currencyForCountry } from "@/lib/currencies";
import type { TripPlaces2 } from "./trip";

const cache: Partial<Record<"ar" | "en", TripPlaces2>> = {};

export function tripPlaces2(locale: "ar" | "en"): TripPlaces2 {
  return (cache[locale] ??= { ...tripPlaces(locale), currencyOf: (c) => currencyForCountry(c)?.code ?? null });
}
