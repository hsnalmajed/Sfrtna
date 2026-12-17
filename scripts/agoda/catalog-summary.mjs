// The size of Agoda's catalogue as our copy of its Hotel Data File holds it,
// for the control centre's «التغطية والمخزون» (admin.sfrtna.com). Run by
// release.yml right after the Agoda bundles are unpacked:
//
//   node scripts/agoda/catalog-summary.mjs public/data/agoda
//
// Reads c/<n>.json ({agodaCityId: [name, nameAr, country, countryAr, lat,
// lng, hotels, tiles, ourSlug]}) and ours.json ({ourSlug: [agodaCityIds]})
// from scripts/agoda/build-world.py, and writes summary.json:
//   { built, world: { hotels, cities }, ours: { cities, mapped, hotels },
//     byCity: { ourSlug: hotels } }
// Counts only what the files hold: nothing is estimated. Missing files →
// no summary (the control centre then says the catalogue is not loaded).
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, "c")) || !existsSync(join(dir, "ours.json"))) {
  console.log("Agoda summary: no world bundle here, skipped");
  process.exit(0);
}

const cities = new Map();
for (const f of readdirSync(join(dir, "c"))) {
  if (!f.endsWith(".json")) continue;
  const part = JSON.parse(readFileSync(join(dir, "c", f), "utf8"));
  for (const [id, row] of Object.entries(part)) cities.set(Number(id), Number(row?.[6]) || 0);
}
const ours = JSON.parse(readFileSync(join(dir, "ours.json"), "utf8"));

let world = 0;
for (const n of cities.values()) world += n;
const byCity = {};
const counted = new Set(); // an Agoda city two of ours share is counted once
let oursHotels = 0;
let mapped = 0;
for (const [slug, ids] of Object.entries(ours)) {
  const list = (Array.isArray(ids) ? ids : [ids]).map(Number);
  if (!list.length) continue;
  mapped++;
  byCity[slug] = list.reduce((sum, id) => sum + (cities.get(id) ?? 0), 0);
  for (const id of list) {
    if (counted.has(id)) continue;
    counted.add(id);
    oursHotels += cities.get(id) ?? 0;
  }
}

const summary = {
  built: new Date().toISOString().slice(0, 10),
  world: { hotels: world, cities: cities.size },
  ours: { mapped, hotels: oursHotels },
  byCity,
};
writeFileSync(join(dir, "summary.json"), JSON.stringify(summary));
console.log(`Agoda summary: ${world} hotels in ${cities.size} cities; ${mapped} of our cities hold ${oursHotels}`);
