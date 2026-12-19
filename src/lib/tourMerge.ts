import type { ViatorTour } from "./viator";

const words = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && w !== "the" && w !== "and");

/** Tours that name the place asked for («Hagia Sophia Istanbul» in Istanbul): every word but the city's own. */
export function toursNaming(tours: ViatorTour[], q: string, cityName: string): ViatorTour[] {
  const city = new Set(words(cityName));
  const want = words(q).filter((w) => !city.has(w));
  if (!want.length) return [];
  return tours.filter((t) => {
    const has = new Set(words(t.title));
    return want.every((w) => has.has(w));
  });
}

/** Two sellers' lists as one: each keeps its own order, the better-reviewed next tour goes first. */
export function mergeTours(a: ViatorTour[], b: ViatorTour[]): ViatorTour[] {
  const out: ViatorTour[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const takeB = i >= a.length || (j < b.length && (b[j].reviewCount ?? 0) > (a[i].reviewCount ?? 0));
    out.push(takeB ? b[j++] : a[i++]);
  }
  return out;
}
