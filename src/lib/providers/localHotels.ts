import { agodaWordKey } from "@/lib/agodaWords";
import { COUNTRY_CITIES, type CityEntry } from "@/lib/cities";
import { COUNTRIES } from "@/lib/countries";
import { normalizeSearch } from "@/lib/search";
import {
  arabicHotelName,
  dictionaryForms,
  isGeneric,
  joinPhrases,
  shardKey,
  stem,
  wordForms,
  words,
  type StoredHotel,
} from "@/lib/hotelIndex";

/**
 * Hotel names from our own stored files (see src/lib/hotelIndex.ts): no
 * outside call, no allowance, no waiting. Reads one to four small files per
 * search through the Worker's asset binding.
 */

export interface LocalHotel {
  name: string;
  /** "Istanbul, Turkey" — carried to the price search. */
  area: string;
  nameAr?: string;
  /** «مكة، السعودية» — the area for the Arabic page. */
  areaAr?: string;
  stars?: number;
}

export interface GuessedCity {
  slug: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

interface CityInfo extends GuessedCity {
  countryEn: string;
  countryAr: string;
  /** Folded names to recognise in a query: English, Arabic, Arabic without ال. */
  keys: string[][];
}

let citiesCache: Map<string, CityInfo> | null = null;

function cities(): Map<string, CityInfo> {
  if (citiesCache) return citiesCache;
  const map = new Map<string, CityInfo>();
  for (const [code, list] of Object.entries(COUNTRY_CITIES)) {
    const country = COUNTRIES.find((c) => c.code === code);
    const countryEn = country?.nameEn ?? code;
    const countryAr = country?.nameAr ?? "";
    for (const c of list as CityEntry[]) {
      const variants = new Set<string>();
      for (const n of [c.nameEn, c.nameAr]) {
        const w = words(n);
        variants.add(w.join(" "));
        variants.add(w.map(stem).join(" "));
        // «مكة المكرمة», «المدينة المنورة»: the epithet is usually left out.
        if (w.length === 2 && /^ال[\u0600-\u06FF]{3,}$/.test(w[1])) {
          variants.add(w[0]);
          variants.add(stem(w[0]));
        }
      }
      map.set(c.slug, {
        slug: c.slug,
        code,
        nameAr: c.nameAr,
        nameEn: c.nameEn,
        countryEn,
        countryAr,
        keys: [...variants].filter(Boolean).map((v) => v.split(" ")),
      });
    }
  }
  citiesCache = map;
  return map;
}

/**
 * The city named in the query, and the query's other words. The last word may
 * be half-typed («هيلتون اسطن»): three letters that begin a city's name count.
 */
function splitCity(ws: string[]): { city: CityInfo | null; rest: string[] } {
  let best: { city: CityInfo; at: number; len: number; chars: number } | null = null;
  const stems = ws.map(stem);
  for (const city of cities().values()) {
    for (const key of city.keys) {
      for (let at = 0; at + key.length <= ws.length; at++) {
        const ok = key.every((k, j) => {
          const w = ws[at + j];
          const s = stems[at + j];
          const last = at + j === ws.length - 1 && j === key.length - 1;
          return w === k || s === k || (last && w.length >= 3 && k.startsWith(w));
        });
        const chars = key.join(" ").length;
        if (ok && (!best || chars > best.chars)) best = { city, at, len: key.length, chars };
      }
    }
  }
  if (!best) return { city: null, rest: ws };
  return { city: best.city, rest: [...ws.slice(0, best.at), ...ws.slice(best.at + best.len)] };
}

type AssetsBinding = { fetch: (input: Request | string) => Promise<Response> };

async function readData<T>(path: string): Promise<T | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    let assets: AssetsBinding | undefined;
    try {
      assets = (getCloudflareContext().env as unknown as { ASSETS?: AssetsBinding }).ASSETS;
    } catch {
      assets = undefined;
    }
    if (!assets) {
      if (process.env.NODE_ENV === "production" && !process.env.SFRTNA_LOCAL_PLACES) return null;
      const { readFile } = await import("node:fs/promises");
      const text = await readFile(`${process.cwd()}/public/data/${path}`, "utf8").catch(() => null);
      return text ? (JSON.parse(text) as T) : null;
    }
    const res = await assets.fetch(new Request(`https://assets.local/data/${path}`));
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

let cityWordsCache: Map<string, string> | null = null;
/** Our cities' English names (folded) → Arabic, for arabicHotelName. */
function cityWords(): Map<string, string> {
  if (cityWordsCache) return cityWordsCache;
  const m = new Map<string, string>();
  for (const c of cities().values()) m.set(words(c.nameEn).join(" "), c.nameAr);
  return (cityWordsCache = m);
}

/** A Latin hotel name written in Arabic when every word of it is known, else null. */
export function arabicNameFor(latin: string): string | null {
  return arabicHotelName(latin, cityWords());
}

function toLocal(h: StoredHotel): LocalHotel {
  const city = cities().get(h[0]);
  // A stored Arabic name first; else the local name when it is Arabic; else
  // the name written in Arabic when every word of it is known.
  const nameAr = h[2] || (/[\u0600-\u06FF]/.test(h[4]) ? h[4] : "") || (/[\u0600-\u06FF]/.test(h[1]) ? h[1] : "") || arabicHotelName(h[1], cityWords()) || undefined;
  return {
    name: h[1],
    // Agoda's hotels in places we don't list carry their own «City, Country».
    area: city ? `${city.nameEn}, ${city.countryEn}` : String((h as unknown[])[5] ?? ""),
    areaAr: city ? `${city.nameAr}${city.countryAr ? `، ${city.countryAr}` : ""}` : undefined,
    nameAr,
    stars: h[3] || undefined,
  };
}

/** Does any form of a typed word appear in the hotel (its names or its city)? */
function matches(forms: string[], hotelWords: string[], hotelText: string): boolean {
  return forms.some((f) =>
    f.includes(" ") ? hotelText.includes(f) : hotelWords.some((w) => w.startsWith(f))
  );
}

/**
 * `near` is the visitor's country (Cloudflare knows it): with no city typed,
 * «هيلتون» lists that country's Hiltons before Baku's.
 */
export async function localHotels(
  q: string,
  near = "SA"
): Promise<{ items: LocalHotel[]; city: GuessedCity | null; rest: string }> {
  const { city, rest } = splitCity(words(q));
  // For an outside search: the hotel words, chains in their Latin spelling
  // («ماريوت» → marriott), generic words left out.
  const restText = rest
    .filter((w) => !isGeneric(w))
    .map((w) => dictionaryForms(w)[0] ?? dictionaryForms(stem(w))[0] ?? w)
    .join(" ");
  const guessed: GuessedCity | null = city
    ? { slug: city.slug, code: city.code, nameAr: city.nameAr, nameEn: city.nameEn }
    : null;
  const terms = joinPhrases(rest)
    .filter((w) => !isGeneric(w))
    .map((w) => {
      const forms = w.includes(" ") ? [w, ...dictionaryForms(w), ...dictionaryForms(w).map((f) => f.replace(/\s+/g, ""))] : wordForms(w);
      return { word: w, forms: [...new Set(forms)].filter((f) => f.length >= 2) };
    })
    .filter((t) => t.forms.length);

  // Only a city («ابها فندق», "hotels in Jeddah"): its best hotels.
  if (!terms.length) {
    if (!city) return { items: [], city: null, rest: restText };
    const list = (await readData<StoredHotel[]>(`hotels/${city.slug}.json`)) ?? [];
    return { items: list.slice(0, 8).map(toLocal), city: guessed, rest: restText };
  }

  // The longest word picks the files: it is the one fewest hotels share.
  const lead = [...terms].sort((a, b) => stem(b.word).length - stem(a.word).length)[0];
  const keys = [...new Set(lead.forms.map((f) => shardKey(f.split(" ")[0])).filter((k): k is string => Boolean(k)))].slice(0, 4);
  // Agoda's hotels too (Agoda Partners' hotel file, Arabic + English names):
  // three-letter files, so ~446k hotels stay quick to read.
  const agodaKeys = [...new Set(lead.forms.map((f) => agodaWordKey(f.split(" ")[0])).filter((k): k is string => Boolean(k)))].slice(0, 3);
  const lists = await Promise.all([
    ...keys.map((k) => readData<StoredHotel[]>(`hotel-words/${k}.json`)),
    ...agodaKeys.map((k) => readData<StoredHotel[]>(`agoda/words/${k}.json`)),
  ]);

  const seen = new Set<string>();
  const found: { h: StoredHotel; exact: number; opens: number; home: number }[] = [];
  for (const list of lists) {
    for (const h of list ?? []) {
      if (city && h[0] !== city.slug) continue;
      // Neighbouring cities' circles overlap (Doha and Al Wakrah): one row per name.
      // One row per name and city: OpenStreetMap and Agoda often both hold it.
      const id = `${h[0]}|${normalizeSearch(h[1])}`;
      if (seen.has(id)) continue;
      const c = cities().get(h[0]);
      const text = normalizeSearch([h[1], h[2], h[4], c?.nameEn, c?.nameAr].filter(Boolean).join(" "));
      const hw = words(text).map(stem);
      if (!terms.every((t) => matches(t.forms, hw, text))) continue;
      seen.add(id);
      // Whole words first; the typed word itself (or its first spelling,
      // «سماء» → samaa) before a looser one (sama).
      const exact =
        terms.filter((t) => t.forms.some((f) => hw.includes(f))).length * 2 +
        terms.filter((t) => t.forms.slice(0, 2).some((f) => hw.includes(f))).length;
      // The chain's own hotels before "… by Hilton": a typed word that opens the name.
      const first = words(h[1]).map(stem)[0] ?? "";
      const opens = terms.some((t) => t.forms.some((f) => first.startsWith(f.split(" ")[0]))) ? 1 : 0;
      found.push({ h, exact, opens, home: c?.code === near ? 1 : 0 });
    }
  }
  found.sort(
    (a, b) =>
      b.exact - a.exact ||
      b.home - a.home ||
      b.opens - a.opens ||
      b.h[3] - a.h[3] ||
      a.h[1].length - b.h[1].length
  );
  return { items: found.slice(0, 10).map((f) => toLocal(f.h)), city: guessed, rest: restText };
}
