/**
 * Agoda search files (run by agoda-data.yml after build-world.py):
 *   words/<key>.json    every hotel under each non-generic word of its English
 *                       and Arabic names, as hotel-name search rows:
 *                       [ourSlug | "a<agodaCityId>", name, nameAr, stars, "", area]
 *                       (area = "City, Country" for Agoda cities we don't have)
 *   cityidx/<key>.json  every Agoda city under each word of its names:
 *                       [cityId, name, nameAr, country, countryAr, hotels, ourSlug]
 * Key = agodaWordKey (first three letters as code points).
 *
 *   npx --yes tsx@4 scripts/agoda/build-words.ts <out>
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { indexWords, words } from "../../src/lib/hotelIndex";
import { agodaWordKey } from "../../src/lib/agodaWords";

const out = process.argv[2];
type CityRec = [string, string, string, string, number, number, number, string[], string];
const cities = new Map<number, CityRec>();
for (const f of readdirSync(`${out}/c`)) {
  const m = JSON.parse(readFileSync(`${out}/c/${f}`, "utf8")) as Record<string, CityRec>;
  for (const [id, rec] of Object.entries(m)) cities.set(Number(id), rec);
}

function write(dir: string, map: Map<string, unknown[]>) {
  mkdirSync(`${out}/${dir}`, { recursive: true });
  let biggest = 0;
  for (const [k, list] of map) {
    const text = JSON.stringify(list);
    biggest = Math.max(biggest, text.length);
    writeFileSync(`${out}/${dir}/${k}.json`, text);
  }
  return `${map.size} files, biggest ${(biggest / 1e6).toFixed(1)} MB`;
}

const cityIdx = new Map<string, unknown[]>();
for (const [id, [name, nameAr, country, countryAr, , , hotels, , slug]] of cities) {
  const keys = new Set(words(`${name} ${nameAr}`).map((w) => agodaWordKey(w)).filter((k): k is string => Boolean(k)));
  for (const k of keys) {
    const list = cityIdx.get(k) ?? [];
    list.push([id, name, nameAr, country, countryAr, hotels, slug]);
    cityIdx.set(k, list);
  }
}
for (const list of cityIdx.values()) list.sort((a, b) => (b as number[])[5] - (a as number[])[5]);

// Words held by more than COMMON hotels («شقة», «مربع»…) find nothing useful on
// their own and make files too big to serve (25 MB limit): left out; the
// query's other words still find those hotels.
const COMMON = 6000;
type Row = [number, string, string, number, number, number, number, number, string, string, number];
const tileFiles = readdirSync(`${out}/g`);
const count = new Map<string, number>();
for (const f of tileFiles) {
  for (const r of JSON.parse(readFileSync(`${out}/g/${f}`, "utf8")) as Row[])
    for (const w of indexWords(r[1], r[2] || "")) count.set(w, (count.get(w) ?? 0) + 1);
}
const common = new Set([...count].filter(([, n]) => n > COMMON).map(([w]) => w));
count.clear();
const wordIdx = new Map<string, unknown[]>();
let hotels = 0;
for (const f of tileFiles) {
  const rows = JSON.parse(readFileSync(`${out}/g/${f}`, "utf8")) as Row[];
  for (const r of rows) {
    hotels++;
    const c = cities.get(r[10]);
    const slug = c?.[8] || `a${r[10]}`;
    const area = c && !c[8] ? [c[0], c[2]].filter(Boolean).join(", ") : "";
    const row = [slug, r[1], r[2] || "", Math.round(r[3]) || 0, "", area];
    for (const w of indexWords(r[1], r[2] || "")) {
      if (common.has(w)) continue;
      const k = agodaWordKey(w);
      if (!k) continue;
      const list = wordIdx.get(k) ?? [];
      list.push(row);
      wordIdx.set(k, list);
    }
  }
}
console.log(`AGODA common words left out (> ${COMMON} hotels): ${common.size}: ${[...common].slice(0, 40).join(" ")}`);
console.log(`AGODA cityidx: ${cities.size} cities, ${write("cityidx", cityIdx)}`);
console.log(`AGODA words: ${hotels} hotels, ${write("words", wordIdx)}`);
