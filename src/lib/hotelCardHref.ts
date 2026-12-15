/**
 * «اختر» on a hotel card: the hotel's own page (/{locale}/hotel-results with
 * hmode=known&open=1), same dates and party, the list's facts so it opens at
 * once, and the way back to the list. Always that page, whatever list the
 * card sits in: on the flight + hotel results page the card used to rebuild
 * the flight results' own path, which does not open a hotel.
 */
export function hotelCardHref(
  locale: string,
  sp: URLSearchParams,
  h: { name: string; nameAr?: string | null; token?: string | null; beforeTax?: boolean; agodaId?: number | null },
  o: { cityQuery: string; cityName: string; citySlug?: string; embedded: boolean; back: string }
): string {
  const p = new URLSearchParams(sp.toString());
  for (const k of ["city", "label", "minStars", "breakfast", "page"]) p.delete(k);
  p.set("hmode", "known");
  // Straight to the hotel's page (a named search without it opens the list first).
  p.set("open", "1");
  p.set("hotel", h.name);
  if (locale === "ar" && h.nameAr) p.set("label", h.nameAr);
  if (h.token && !h.beforeTax) p.set("token", h.token);
  if (h.beforeTax && h.agodaId) p.set("ag", String(h.agodaId));
  p.set("hotelArea", o.cityQuery);
  p.set("areaLabel", o.cityName);
  if (o.citySlug) p.set("hcity", o.citySlug);
  // From the conversation: the hotel page leads back to it (and shows ReturnPill).
  if (o.embedded) p.set("cmp", "1");
  p.set("back", o.back);
  return `/${locale}/hotel-results?${p.toString()}`;
}
