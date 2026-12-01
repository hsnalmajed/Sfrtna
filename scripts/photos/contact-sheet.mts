// Contact sheets of every country's and city's stored photos, for a person
// (or Claude) to look at before the owner does: is each one the place's
// landmark or nature, with no people, no view from above, no plane?
//
//   npx tsx scripts/photos/contact-sheet.mts   → photo-review/sheet-NN.jpg + index.json
//
// Run by .github/workflows/photo-review.yml (the workspace cannot reach
// Pexels); the sheets are pushed to the branch `photo-review`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { COUNTRY_CITIES } from "@/lib/cities";
import { findCountry } from "@/lib/countries";
import { cityPhotoQueries, countryPhotoQueries } from "@/lib/photoSubjects";
import { subjectKey, type StoredPhoto } from "@/lib/pexels";
import { commonsUrl } from "@/lib/gallery";

const stored = JSON.parse(readFileSync("public/data/photos.json", "utf8")) as Record<string, StoredPhoto>;
type Row = { label: string; urls: string[] };
const rows: Row[] = [];
// --covers: the card photos taken from city galleries (cityGalleryCovers.json,
// scripts/photos/gallery-covers.mjs), to check each is of its own city.
const COVERS = process.argv.includes("--covers");
const covers = COVERS ? (JSON.parse(readFileSync("src/data/cityGalleryCovers.json", "utf8")) as Record<string, string[]>) : {};
// --commons: Commons cover candidates of the cities still blank
// (scripts/photos/commons-covers.mjs), numbered 1–6 for cover-commons-keep.txt.
const COMMONS = process.argv.includes("--commons");
if (COMMONS) {
  const cand = JSON.parse(readFileSync("scripts/photos/cover-commons-candidates.json", "utf8")) as Record<string, { c: string; w: number }[]>;
  const keep = readFileSync("scripts/photos/cover-commons-keep.txt", "utf8");
  const done = new Set(keep.split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => l.trim().split(/\s+/)[0]));
  for (const [slug, list] of Object.entries(cand)) {
    if (!done.has(slug)) rows.push({ label: slug, urls: list.map((p) => commonsUrl(p.c, 330, p.w)) });
  }
}
for (const [code, list] of Object.entries(COVERS || COMMONS ? {} : COUNTRY_CITIES)) {
  const cq = countryPhotoQueries(code);
  const rec = stored[subjectKey(cq)];
  rows.push({ label: `${code} ${findCountry(code)?.nameEn}`, urls: (Array.isArray(rec) ? rec : rec ? [rec] : []).map((r) => r.o) });
  for (const c of list) {
    const r2 = stored[subjectKey(cityPhotoQueries(code, c.slug, c.nameEn))];
    rows.push({ label: `  ${c.slug}`, urls: (Array.isArray(r2) ? r2 : r2 ? [r2] : []).map((r) => r.o) });
  }
}

for (const [code, list] of Object.entries(COVERS ? COUNTRY_CITIES : {})) {
  for (const c of list) if (covers[c.slug]) rows.push({ label: `${code} ${c.nameEn}`, urls: covers[c.slug] });
}

const W = COMMONS ? 200 : 150, H = COMMONS ? 133 : 100, LABEL = 150, PER_SHEET = COMMONS ? 12 : 30, COLS = COMMONS ? 1 : 2, PER_ROW = COMMONS ? 6 : 3;
const esc = (s: string) => s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]!);
async function thumb(url: string): Promise<Buffer | null> {
  const wiki = url.includes("wikimedia.org");
  // Wikimedia refuses fast runs of thumbnails (1 Dec: most of a sheet blank): pace and retry.
  for (let attempt = 0; attempt < (wiki ? 5 : 1); attempt++) {
    try {
      if (wiki) await new Promise((r) => setTimeout(r, attempt ? 4000 * attempt : 700));
      const res = await fetch(wiki ? url : `${url}?auto=compress&w=300`, {
        headers: { "User-Agent": "SfrtnaPhotoReview/1.0 (https://sfrtna.com; noreply@anthropic.com)" },
      });
      if (!res.ok) {
        if (wiki && (res.status === 429 || res.status >= 500)) continue;
        if (wiki) console.log(`thumb ${res.status} ${url}`);
        return null;
      }
      return await sharp(Buffer.from(await res.arrayBuffer())).resize(W, H, { fit: "cover" }).jpeg().toBuffer();
    } catch {
      /* try again */
    }
  }
  console.log(`thumb failed ${url}`);
  return null;
}
mkdirSync("photo-review", { recursive: true });
const index: { sheet: number; labels: string[] }[] = [];
for (let s = 0; s * PER_SHEET < rows.length; s++) {
  const part = rows.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
  const rowsPerCol = Math.ceil(part.length / COLS);
  const cellW = LABEL + PER_ROW * (W + 4) + 20;
  const width = COLS * cellW, height = rowsPerCol * (H + 6) + 6;
  const layers: { input: Buffer; left: number; top: number }[] = [];
  let svg = "";
  let nums = "";
  for (let i = 0; i < part.length; i++) {
    const col = Math.floor(i / rowsPerCol), row = i % rowsPerCol;
    const x = col * cellW, y = row * (H + 6) + 6;
    svg += `<text x="${x + 4}" y="${y + 20}" font-size="15" font-family="sans-serif" fill="${part[i].urls.length ? "#000" : "#c00"}">${esc(part[i].label)}${part[i].urls.length ? "" : " (NONE)"}</text>`;
    for (let j = 0; j < Math.min(PER_ROW, part[i].urls.length); j++) {
      const t = await thumb(part[i].urls[j]);
      if (t) layers.push({ input: t, left: x + LABEL + j * (W + 4), top: y });
      if (COMMONS) nums += `<text x="${x + LABEL + j * (W + 4) + 4}" y="${y + 22}" font-size="20" font-weight="bold" font-family="sans-serif" fill="#ff0" stroke="#000" stroke-width="1">${j + 1}</text>`;
    }
  }
  layers.unshift({ input: Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`), left: 0, top: 0 });
  if (nums) layers.push({ input: Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${nums}</svg>`), left: 0, top: 0 });
  await sharp({ create: { width, height, channels: 3, background: "#fff" } }).composite(layers).jpeg({ quality: 70 }).toFile(`photo-review/sheet-${String(s + 1).padStart(2, "0")}.jpg`);
  index.push({ sheet: s + 1, labels: part.map((p) => p.label.trim()) });
}
writeFileSync("photo-review/index.json", JSON.stringify(index, null, 1));
console.log(`rows ${rows.length}, none ${rows.filter((r) => !r.urls.length).length}, sheets ${index.length}`);
