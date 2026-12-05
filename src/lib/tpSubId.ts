/**
 * The section a Travelpayouts click came from, sent as the link's sub_id so
 * the partner report can tell commission apart by section. Every link said
 * «activities» until the 4 Dec 2026 audit — eSIM, transfers, cars, luggage
 * and flights included.
 *
 * `kindOf` gives a place brand's kind (esim, transfer, car, luggage,
 * activity, compensation; tripEssentials.ts BRANDS), or undefined.
 */
export function tpSubId(brand: string, kindOf: (brand: string) => string | undefined): string {
  if (brand === "aviasales" || brand === "kiwi") return "flights";
  return kindOf(brand) ?? "activities";
}
