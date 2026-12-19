// Our cities that WeGoTrip sells tours in → its city id
// (src/data/wegotripCities.json). Same English name AND same country, or
// nothing: no nearest-city guess.
//
//   npx tsx scripts/partners/wegotrip-cities.mts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { COUNTRY_CITIES } from "../../src/lib/cities";
import { COUNTRIES } from "../../src/lib/countries";

const API = "https://app.wegotrip.com/api/v2/cities/?lang=en&page=";
type City = { id: number; name: string; itemsCount: number; country: string };
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const get = async (n: number) => {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(API + n, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (r?.ok) return ((await r.json()) as { data: { pages: number; results: City[] } }).data;
  }
  throw new Error(`page ${n}`);
};

const first = await get(1);
const all = [...first.results];
for (let n = 2; n <= first.pages; n += 5) all.push(...(await Promise.all(Array.from({ length: Math.min(5, first.pages - n + 1) }, (_, i) => get(n + i)))).flatMap((p) => p.results));

const COUNTRY: Record<string, string> = { "united states": "US", "united kingdom": "GB", "czech republic": "CZ", czechia: "CZ", turkey: "TR", "united arab emirates": "AE", "south korea": "KR", "the netherlands": "NL", russia: "RU" };
for (const c of COUNTRIES) COUNTRY[norm(c.nameEn)] ??= c.code;
/** The same city under the name it uses there. */
const ALIAS: Record<string, string> = { palma: "palma", seville: "sevilla" };
// Two towns of one name in a country: the one with more tours wins (written last).
const byKey = new Map(all.filter((c) => c.itemsCount > 0).sort((a, b) => a.itemsCount - b.itemsCount).map((c) => [`${COUNTRY[norm(c.country)] ?? c.country}:${norm(c.name)}`, c.id]));
const cities: Record<string, number> = {};
for (const [code, list] of Object.entries(COUNTRY_CITIES)) for (const c of list) {
  const id = byKey.get(`${code}:${ALIAS[c.slug] ?? norm(c.nameEn)}`);
  if (id) cities[c.slug] = id;
}
writeFileSync(join(process.cwd(), "src/data/wegotripCities.json"), `${JSON.stringify({ checked: new Date().toISOString().slice(0, 10), cities }, null, 1)}\n`);
const ours = new Set(Object.values(cities));
console.log(`${all.length} cities there, ${Object.keys(cities).length} of ours`);
console.log("big ones not ours:", all.filter((c) => !ours.has(c.id) && c.itemsCount >= 8).map((c) => `${c.name}/${c.country}:${c.itemsCount}`).join(", "));
