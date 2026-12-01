// Card-cover candidates from Wikimedia Commons for the cities whose card is
// still a blank tile (owner 30 Nov 2026: Pexels' NAME search returned other
// places; take Commons photos BY LOCATION — the guide sights' own photos and
// the nature/views found around the city — check them by eye, and show the
// author on the card).
//
//   node scripts/photos/commons-covers.mjs <gallery2.json>
//     → scripts/photos/cover-commons-candidates.json  { slug: [{c, w, a, en}] }
//
// gallery2.json = branch photo-review-v2 (git show origin/photo-review-v2:gallery2.json).
// A city already in the file keeps its list (the eye check's numbers refer to
// it); only cities new to the file, or listed with --redo a,b, are (re)filled.
// Sheets: photo-review.yml commons=true → branch cover-commons. Choices:
// scripts/photos/cover-commons-keep.txt, built by gallery-covers.mjs.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const SRC = process.argv[2];
if (!SRC) throw new Error("usage: commons-covers.mjs <gallery2.json> [--redo a,b]");
const OUT = "scripts/photos/cover-commons-candidates.json";
const MAX = 6;
const redoAt = process.argv.indexOf("--redo");
const redo = new Set(redoAt > 0 ? process.argv[redoAt + 1].split(",") : []);

const g2 = JSON.parse(readFileSync(SRC, "utf8"));
const picks = JSON.parse(readFileSync("src/data/photoPicks.json", "utf8"));
const covers = JSON.parse(readFileSync("src/data/cityGalleryCovers.json", "utf8"));
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};

const commons = (list) =>
  (Array.isArray(list) ? list : []).filter((p) => p && p.s === "c" && typeof p.o === "string" && p.w >= 1000);

let added = 0;
for (const [slug, row] of Object.entries(g2)) {
  if (picks[`city:${slug}`]) continue;
  // A Pexels cover passed the eye already: no need.
  if ((covers[slug] ?? []).some((e) => typeof e === "string")) continue;
  if (out[slug]?.length && !redo.has(slug)) continue;
  let gal = [];
  try {
    gal = JSON.parse(readFileSync(`public/data/gallery/${slug}.json`, "utf8"));
  } catch {
    /* no gallery yet */
  }
  // Sights and nature in turn, so the sheet offers both kinds.
  const l = commons([...(row.l ?? []), ...gal.filter((p) => p.k === "l")]);
  const n = commons([...(row.nn ?? []), ...gal.filter((p) => p.k === "n"), ...(row.cv ?? [])]);
  const seen = new Set();
  const list = [];
  for (let i = 0; list.length < MAX && (i < l.length || i < n.length); i++) {
    for (const p of [n[i], l[i]]) {
      if (!p || seen.has(p.o) || list.length >= MAX) continue;
      seen.add(p.o);
      list.push({ c: p.o, w: p.w, a: (p.c ?? "").slice(0, 70), en: p.en ?? "" });
    }
  }
  if (!list.length) continue;
  out[slug] = list;
  added++;
}
writeFileSync(OUT, JSON.stringify(out, null, 0) + "\n");
console.log(`${added} cities (re)filled; ${Object.keys(out).length} in ${OUT}`);
