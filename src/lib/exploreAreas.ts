// "Suggest a destination" prices places with Google Travel Explore. One ask
// with no area returns only Google's own pick of popular places — from
// Madinah on 20–25 Dec 2026, 74 of our 443 cities had a fare and 369 were
// left without one (Nice, Lyon, Marseille among them), however cheap they
// were. Asking once more per region of the world (SerpApi's
// `arrival_area_id`, a Google location kgmid) lists the places of each
// region, so every city of ours that Google can price gets its fare.
//
// The ids are the regions' Freebase ids, read from Wikidata (P646) on
// 8 Dec 2026: Europe Q46, Asia Q48, Middle East Q7204, Africa Q15,
// North America Q49, South America Q18, Oceania Q538.

import type { Continent } from "@/lib/countries";

export interface ExploreArea {
  name: string;
  kgmid: string;
  /** Our continents the region's places belong to. */
  continents: Continent[];
}

export const EXPLORE_AREAS: ExploreArea[] = [
  { name: "Europe", kgmid: "/m/02j9z", continents: ["europe"] },
  { name: "Asia", kgmid: "/m/0j0k", continents: ["asia"] },
  { name: "Middle East", kgmid: "/m/04wsz", continents: ["asia", "africa"] },
  { name: "Africa", kgmid: "/m/0dg3n1", continents: ["africa"] },
  { name: "North America", kgmid: "/m/059g4", continents: ["northAmerica"] },
  { name: "South America", kgmid: "/m/06n3y", continents: ["southAmerica"] },
  { name: "Oceania", kgmid: "/m/05nrg", continents: ["oceania"] },
];

/** The regions worth asking for: those holding a continent the traveller kept (all when none). */
export function areasFor(continents: Continent[] | undefined): ExploreArea[] {
  if (!continents?.length) return EXPLORE_AREAS;
  return EXPLORE_AREAS.filter((a) => a.continents.some((c) => continents.includes(c)));
}

/** Several answers as one: the cheapest fare to each airport. Null only when every ask failed. */
export function mergeCheapest<T extends { airport: string; price: number }>(lists: (T[] | null)[]): T[] | null {
  if (lists.every((l) => l === null)) return null;
  const best = new Map<string, T>();
  for (const list of lists)
    for (const f of list ?? []) {
      const prev = best.get(f.airport);
      if (!prev || f.price < prev.price) best.set(f.airport, f);
    }
  return [...best.values()];
}
