// A card photo for every city that has no hand-chosen one (photoPicks.json)
// yet, taken from its own city gallery — photos already checked by eye for
// the gallery (scripts/photos/gallery*-drop.txt). Owner 30 Nov: 313 of 676
// city cards were a blank navy tile because the hand-pick round covered the
// first cities only and the automatic search (photos.yml) is off.
//
// Pexels photos (no credit line needed on a card; Unsplash and others
// keep their credit in the gallery viewer). Views first («v»), up to three,
// rotated weekly like the picks. pickedPhoto() still wins wherever a hand
// pick exists, so a later pick replaces this with no change here.
//
//   node scripts/photos/gallery-covers.mjs   → src/data/cityGalleryCovers.json
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const DIR = "public/data/gallery";
// Only cities with no hand pick: the file is bundled into the Worker, keep it small.
const picks = JSON.parse(readFileSync("src/data/photoPicks.json", "utf8"));
// Only what was checked by eye (owner 30 Nov: «are the photos of the city?»
// — many were not): scripts/photos/cover-keep.txt.
const keep = new Map();
for (const line of readFileSync("scripts/photos/cover-keep.txt", "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const [slug, ...idx] = t.split(/\s+/);
  keep.set(slug, idx.map(Number));
}
const out = {};
for (const f of readdirSync(DIR).sort()) {
  if (!f.endsWith(".json") || picks[`city:${f.slice(0, -5)}`]) continue;
  let list;
  try {
    list = JSON.parse(readFileSync(`${DIR}/${f}`, "utf8"));
  } catch {
    continue;
  }
  if (!Array.isArray(list)) continue;
  const pexels = list.filter((p) => p && p.s === "p" && typeof p.o === "string" && p.o.startsWith("https://images.pexels.com/"));
  const views = pexels.filter((p) => p.k === "v");
  const pick = (views.length ? views : pexels).slice(0, 3).map((p) => p.o);
  const slug = f.slice(0, -5);
  const chosen = (keep.get(slug) ?? []).map((i) => pick[i - 1]).filter(Boolean);
  if (chosen.length) out[slug] = [...new Set(chosen)];
}
// Commons covers (owner 30 Nov): for the cities still without one, the photos
// kept by eye in cover-commons-keep.txt, with their author for the card.
const cand = JSON.parse(readFileSync("scripts/photos/cover-commons-candidates.json", "utf8"));
let commons = 0;
for (const line of readFileSync("scripts/photos/cover-commons-keep.txt", "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const [slug, ...idx] = t.split(/\s+/);
  if (out[slug] || picks[`city:${slug}`]) continue;
  const chosen = idx
    .filter((i) => /^\d+$/.test(i))
    .map((i) => cand[slug]?.[Number(i) - 1])
    // CC BY needs the author on the card: a file with no author named is not used.
    .filter((p) => p && / · /.test(p.a) && !/^no machine-readable/i.test(p.a))
    .map((p) => ({ c: p.c, w: p.w, a: p.a }));
  if (chosen.length) {
    out[slug] = chosen;
    commons++;
  }
}
console.log(`${commons} of them from Commons`);
writeFileSync("src/data/cityGalleryCovers.json", JSON.stringify(out, null, 0) + "\n");
console.log(`${Object.keys(out).length} cities with a gallery cover`);
