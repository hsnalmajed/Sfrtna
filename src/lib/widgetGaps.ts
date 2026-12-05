/**
 * Airports the flight partner's widget has no fares for. A search touching
 * one of them asks the other live sources at once instead of waiting 10 s
 * for a widget that will draw nothing (audit 4 Dec 2026: RUH→IST, economy
 * and business, first price at 20–30 s; the widget logged «Request timed
 * out» and drew no ticket). Recorded since 3 Dec: the partner's data lacks
 * Riyadh. Add an airport only with that kind of evidence.
 */
export const WIDGET_GAP_AIRPORTS: ReadonlySet<string> = new Set(["RUH"]);

export function widgetLacksRoute(route: { origin: string; destination: string } | null | undefined): boolean {
  if (!route) return false;
  return WIDGET_GAP_AIRPORTS.has(route.origin.toUpperCase()) || WIDGET_GAP_AIRPORTS.has(route.destination.toUpperCase());
}
