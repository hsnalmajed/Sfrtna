import { cachedJson } from "@/lib/edgeCache";
import { agodaIdNear, agodaKm as km, matchAgodaRows, type AgodaMatch } from "@/lib/agodaPick";
import type { RouteHotel } from "@/lib/types";

/**
 * Agoda, direct (Agoda Partners, CID 1976542): its Affiliate Lite API
 * (Long Tail Search, v2 PDF of 28 Nov 2026) and our index of its hotel ids.
 *
 *   Search: POST http://affiliateapi7643.agoda.com/affiliateservice/lt_v1
 *   Authorization "<siteId>:<apiKey>" (key = Runtime secret AGODA_API_KEY),
 *   body {criteria: {hotelId: [...] | cityId, checkInDate, checkOutDate,
 *   additional: {currency, language, occupancy, ...}}}. Answer: results[]
 *   with dailyRate (per night, BEFORE taxes — Agoda's "sell exclusive"),
 *   crossedOutRate, landingURL (the hotel on agoda.com for these dates)…
 *
 *   Ids: public/data/agoda/tiles/<lat>_<lng>.json, built from Agoda's Hotel
 *   Data File by scripts/agoda/build-index.py — every Agoda hotel in the
 *   1-degree squares around our cities as [hotelId, cityId, lat, lng, name,
 *   stars]. Served to our own server only, through ASSETS.
 */

const SITE_ID = "1976542";
const ENDPOINT = "http://affiliateapi7643.agoda.com/affiliateservice/lt_v1";

let lastError = "";
export const agodaLastError = () => lastError;
export const agodaConfigured = () => Boolean(process.env.AGODA_API_KEY || process.env.AGODA_API_KEY_2 || process.env.AGODA_API_KEY_3);
/** The Partners page lists two keys for our one site: we keep them all (_2, _3 = the two lines of the page) and use the one Agoda accepts. */
const keys = () => [process.env.AGODA_API_KEY, process.env.AGODA_API_KEY_2, process.env.AGODA_API_KEY_3].map((k) => (k || "").trim().replace(/^["']|["']$/g, "").replace(/^\d+:/, ""))
    .filter(Boolean);
/** Site check only: per key, its length and Agoda's answer (never the key). */
const tried: string[] = [];
export const agodaKeyReport = () => ({ set: [process.env.AGODA_API_KEY, process.env.AGODA_API_KEY_2, process.env.AGODA_API_KEY_3].map((k) => (k ? k.trim().length : 0)), tried: tried.slice(-6) });
let goodKey = 0;
export const agodaKeyInUse = () => (keys().length ? goodKey + 1 : 0);

type Tile = [number, number, number, number, string, number][];
type AssetsBinding = { fetch: (input: Request | string) => Promise<Response> };

/** One file of our Agoda bundle (public/data/agoda/<path>), through ASSETS. */
async function readAgodaFile<T>(path: string): Promise<T | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    let assets: AssetsBinding | undefined;
    try {
      assets = (getCloudflareContext().env as unknown as { ASSETS?: AssetsBinding }).ASSETS;
    } catch {
      assets = undefined;
    }
    if (!assets) {
      if (process.env.NODE_ENV === "production") return null;
      const { readFile } = await import("node:fs/promises");
      const text = await readFile(`${process.cwd()}/public/data/agoda/${path}`, "utf8").catch(() => null);
      return text ? (JSON.parse(text) as T) : null;
    }
    const res = await assets.fetch(new Request(`https://assets.local/data/agoda/${path}`));
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function readTile(key: string): Promise<Tile> {
  if (!/^-?\d{1,3}_-?\d{1,3}$/.test(key)) return [];
  return (await readAgodaFile<Tile>(`tiles/${key}.json`)) ?? [];
}

/**
 * Every Agoda hotel of one of our cities (build-bundle.py), most reviewed
 * first: [id, name, nameAr, stars, rating/10, reviews, lat, lng, photo, type, shard].
 */
export type AgodaListRow = [number, string, string, number, number, number, number, number, string, string, number];
export async function agodaCityList(slug: string): Promise<AgodaListRow[] | null> {
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  return readAgodaFile<AgodaListRow[]>(`city/${slug}.json`);
}

export interface AgodaDetails {
  photos?: string[];
  addr?: string;
  addrAr?: string;
  ov?: string;
  ovAr?: string;
  in?: string;
  out?: string;
  rooms?: number;
  opened?: string;
  renov?: string;
  chain?: string;
  brand?: string;
}
export async function agodaHotelDetails(slug: string, shard: number, id: number): Promise<AgodaDetails | null> {
  if (!/^[a-z0-9-]{2,60}$/.test(slug) || !(shard >= 0 && shard < 1000)) return null;
  const file = await readAgodaFile<Record<string, AgodaDetails>>(`hotel/${slug}/${Math.floor(shard)}.json`);
  return file?.[String(id)] ?? null;
}

/** A photo path from the bundle → Agoda's image server (https). */
export const agodaPhoto = (path: string, size = "800x600") => (path ? `https://pix8.agoda.net/hotelImages/${path}?s=${size}` : "");

export type { AgodaMatch };

/**
 * Is Agoda hotel `id` at this place (≤ 350 m)? For an id the page already
 * knows (it came from Agoda's own file): Google often names the hotel
 * otherwise («LVIV Hotel 7» = Agoda «Lafif Hotel Al-Khaldia»), so a name
 * match would miss it and Agoda's price would be lost (audit 8 Dec 2026).
 */
export async function agodaIdAt(id: number, at: { lat: number | null; lng: number | null }): Promise<boolean> {
  if (!(Number.isInteger(id) && id > 0) || at.lat == null || at.lng == null) return false;
  return agodaIdNear(id, { lat: at.lat, lng: at.lng }, await readTile(`${Math.floor(at.lat)}_${Math.floor(at.lng)}`));
}

/**
 * Agoda's own row for hotel `id` at this place (≤ 350 m) and every other
 * listing of the same hotel (twins), or null: what the page needs when
 * Google cannot find the hotel at all, so Agoda's price still shows.
 */
export async function agodaHotelAt(id: number, at: { lat: number; lng: number }): Promise<{ row: Tile[number]; ids: number[] } | null> {
  if (!(Number.isInteger(id) && id > 0)) return null;
  const rows = await readTile(`${Math.floor(at.lat)}_${Math.floor(at.lng)}`);
  if (!rows || !agodaIdNear(id, at, rows)) return null;
  const row = rows.find((r) => r[0] === id) as Tile[number];
  const twins = matchAgodaRows({ name: row[4], lat: row[2], lng: row[3] }, rows)?.ids ?? [];
  return { row, ids: [id, ...twins.filter((t) => t !== id)] };
}

/**
 * The Agoda id of each hotel we already show, by place and name: within
 * 300 m and at least half of the shorter name's words shared, or within
 * 60 m and one word shared. No match → no id (never a guess at a neighbour).
 */
export async function agodaIdsFor(hotels: { name: string; lat: number | null; lng: number | null }[]) {
  const keys = new Set<string>();
  for (const h of hotels) if (h.lat != null && h.lng != null) keys.add(`${Math.floor(h.lat)}_${Math.floor(h.lng)}`);
  const tiles = new Map<string, Tile>();
  await Promise.all([...keys].slice(0, 6).map(async (k) => tiles.set(k, await readTile(k))));
  return hotels.map((h): AgodaMatch | null => {
    if (h.lat == null || h.lng == null) return null;
    const tile = tiles.get(`${Math.floor(h.lat)}_${Math.floor(h.lng)}`);
    if (!tile?.length) return null;
    return matchAgodaRows({ name: h.name, lat: h.lat, lng: h.lng }, tile);
  });
}

export interface AgodaRate {
  hotelId: number;
  hotelName: string;
  /** Per night, before taxes (Agoda's dailyRate). */
  dailyRate: number;
  crossedOutRate: number | null;
  currency: string;
  landingURL: string;
  includeBreakfast: boolean;
  freeWifi: boolean;
  starRating: number | null;
  reviewScore: number | null;
  reviewCount: number | null;
  imageURL: string;
  roomtypeName: string;
}

export interface AgodaQuery {
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenAges: number[];
  currency?: string;
  language?: string;
}

async function search(criteria: Record<string, unknown>, q: AgodaQuery): Promise<AgodaRate[] | null> {
  const all = keys();
  if (!all.length) return null;
  const body = {
    criteria: {
      ...criteria,
      checkInDate: q.checkIn,
      checkOutDate: q.checkOut,
      additional: {
        ...((criteria.additional as object) || {}),
        currency: q.currency || "SAR",
        language: q.language || "en-us",
        discountOnly: false,
        occupancy: {
          numberOfAdult: Math.max(1, q.adults),
          numberOfChildren: q.childrenAges.length,
          ...(q.childrenAges.length ? { childrenAges: q.childrenAges } : {}),
        },
      },
    },
  };
  try {
    let res: Response | null = null;
    let text = "";
    // The key that worked last first; on 401 (key refused) the other one.
    for (const i of [goodKey, ...all.keys()].filter((v, j, a) => v < all.length && a.indexOf(v) === j)) {
      res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Encoding": "gzip,deflate",
          Authorization: `${SITE_ID}:${all[i]}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      text = await res.text();
      tried.push(`#${i + 1}:${res.status}`);
      if (res.status !== 401) {
        goodKey = i;
        break;
      }
    }
    if (!res || !res.ok) {
      lastError = `http ${res?.status}: ${text.slice(0, 160)}`;
      return null;
    }
    const json = JSON.parse(text) as { results?: Record<string, unknown>[]; error?: { id?: number; message?: string } };
    if (json.error) {
      // 911 = "No search result": an honest empty answer, not a failure.
      if (json.error.id === 911) return [];
      lastError = `error ${json.error.id}: ${json.error.message}`;
      return null;
    }
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return (json.results || [])
      .map((r) => ({
        hotelId: Number(r.hotelId),
        hotelName: String(r.hotelName || ""),
        dailyRate: num(r.dailyRate) ?? 0,
        crossedOutRate: num(r.crossedOutRate),
        currency: String(r.currency || ""),
        landingURL: String(r.landingURL || ""),
        includeBreakfast: r.includeBreakfast === true,
        freeWifi: r.freeWifi === true,
        starRating: num(r.starRating),
        reviewScore: num(r.reviewScore),
        reviewCount: num(r.reviewCount),
        imageURL: String(r.imageURL || "").replace(/^http:/, "https:"),
        roomtypeName: String(r.roomtypeName || ""),
      }))
      .filter((r) => r.hotelId > 0 && r.dailyRate > 0 && /^https:\/\/www\.agoda\.com\//.test(r.landingURL));
  } catch (e) {
    lastError = `fetch: ${String(e).slice(0, 160)}`;
    return null;
  }
}

const cacheKey = (kind: string, ids: string, q: AgodaQuery) =>
  `agoda:${kind}:${ids}:${q.checkIn}:${q.checkOut}:${q.adults}:${q.childrenAges.join(".")}:${q.currency || "SAR"}`;

/** Live rates for these Agoda hotels (30 min cache). */
export async function agodaHotelRates(ids: number[], q: AgodaQuery): Promise<AgodaRate[] | null> {
  const list = [...new Set(ids)].slice(0, 30);
  if (!list.length || !agodaConfigured()) return null;
  return cachedJson(cacheKey("h", list.join(","), q), 1800, () => ratesSplit(list, q));
}

/**
 * Live rates for MANY hotels (a whole city, a part at a time): batches of 30
 * (Agoda's page), five at once, each batch cached 30 min. null only when
 * every batch failed (Agoda down); a failed batch is asked once more.
 */
export async function agodaRatesMany(ids: number[], q: AgodaQuery): Promise<AgodaRate[] | null> {
  const list = [...new Set(ids)].filter((n) => n > 0);
  if (!list.length || !agodaConfigured()) return null;
  const batches: number[][] = [];
  for (let i = 0; i < list.length; i += 30) batches.push(list.slice(i, i + 30));
  const out: AgodaRate[] = [];
  let ok = 0;
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const b = batches[next++];
      const got = (await agodaHotelRates(b, q)) ?? (await agodaHotelRates(b, q));
      if (got) {
        ok++;
        out.push(...got);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, batches.length) }, worker));
  return ok ? out : null;
}

/**
 * EVERY hotel Agoda sells in one of its cities for these dates, with its rate
 * — including hotels missing from Agoda's monthly Hotel Data File (3 Dec:
 * 17 of the 95 cheapest Madinah hotels on agoda.com, Rotana Al Maskan among
 * them, were not in the file). City Search gives 30 at a time, so it is paged
 * by price: sortBy PriceAsc inside a price band, the next call starting at
 * the last price; bands run side by side. 30 min cache.
 */
export async function agodaCitySweep(cityId: number, q: AgodaQuery): Promise<AgodaRate[] | null> {
  if (!(cityId > 0) || !agodaConfigured()) return null;
  return cachedJson(cacheKey("sweep", String(cityId), q), 1800, async () => {
    const EDGES = [0, 120, 180, 250, 350, 500, 750, 1200, 2500, 100000];
    const found = new Map<number, AgodaRate>();
    let calls = 0;
    let failed = 0;
    const band = async (lo: number, hi: number) => {
      let min = lo;
      while (calls < 240) {
        calls++;
        const got = await search({ cityId, additional: { sortBy: "PriceAsc", maxResult: 30, dailyRate: { minimum: min, maximum: hi } } }, q);
        if (got === null) {
          failed++;
          return;
        }
        for (const r of got) if (!found.has(r.hotelId)) found.set(r.hotelId, r);
        if (got.length < 30) return;
        const last = Math.max(...got.map((r) => r.dailyRate));
        // 30 hotels at one price: step past it (rare; Agoda prices have halalas).
        min = last > min ? last : min + 0.01;
        if (min >= hi) return;
      }
    };
    await Promise.all(EDGES.slice(0, -1).map((lo, i) => band(lo, EDGES[i + 1])));
    return failed === EDGES.length - 1 ? null : [...found.values()];
  });
}

/**
 * One listing Agoda no longer sells (a twin, a closed hotel) can make the
 * whole batch answer «no result» (911): Lafif Al-Khaldia had its rate alone
 * and none beside two such ids (29 Nov). An empty batch is asked again in
 * halves, three levels at most (≤ 15 calls for a page of 30; single
 * hotels for a few ids) — only when the whole batch came back empty.
 */
async function ratesSplit(ids: number[], q: AgodaQuery, depth = 0): Promise<AgodaRate[] | null> {
  const got = await search({ hotelId: ids }, q);
  if (got === null || got.length || ids.length < 2 || depth >= 3) return got;
  const mid = Math.ceil(ids.length / 2);
  const [a, b] = await Promise.all([ratesSplit(ids.slice(0, mid), q, depth + 1), ratesSplit(ids.slice(mid), q, depth + 1)]);
  return a === null && b === null ? null : [...(a ?? []), ...(b ?? [])];
}

/** A city's hotels at Agoda (at most 30, Agoda's limit), 30 min cache. */
export async function agodaCityRates(cityId: number, q: AgodaQuery, sortBy = "Recommended"): Promise<AgodaRate[] | null> {
  if (!(cityId > 0) || !agodaConfigured()) return null;
  return cachedJson(cacheKey(`c${sortBy}`, String(cityId), q), 1800, () =>
    search({ cityId, additional: { sortBy, maxResult: 30 } }, q)
  );
}

/**
 * One good-value hotel in an Agoda city for these dates (a stop of a
 * several-country trip): the cheapest at the stars asked (3★ when none) with
 * guests' rating ≥ 7/10; else the cheapest Agoda recommends. Live rate, per
 * night per room BEFORE taxes. 30 min cache.
 */
export async function agodaCityPick(cityId: number, q: AgodaQuery, minStars = 0): Promise<AgodaRate | null> {
  if (!(cityId > 0) || !agodaConfigured()) return null;
  const stars = minStars || 3;
  // Rated by enough guests (a «10/10» from three reviews is no signal).
  const ok = (r: AgodaRate) => (r.starRating ?? 0) >= stars && (r.reviewScore ?? 0) >= 7 && (r.reviewCount ?? 0) >= 20;
  const cheap = await cachedJson(cacheKey("pick", String(cityId), q), 1800, () => search({ cityId, additional: { sortBy: "PriceAsc", maxResult: 30 } }, q));
  const hit = (cheap ?? []).filter(ok).sort((a, b) => a.dailyRate - b.dailyRate)[0];
  if (hit) return hit;
  const rec = await agodaCityRates(cityId, q);
  return (rec ?? []).filter(ok).sort((a, b) => a.dailyRate - b.dailyRate)[0] ?? (rec ?? []).sort((a, b) => a.dailyRate - b.dailyRate)[0] ?? null;
}

/**
 * One good-value hotel for a stay in one of our cities (agodaCityPick on
 * the city's first Agoda id): the whole stay = per night × nights × rooms,
 * before taxes. Null when Agoda has no id or no room for these dates.
 */
export async function stayInOurCity(
  slug: string | undefined,
  stay: { checkIn: string; nights: number; rooms: number; adults: number; childrenAges: number[]; currency: string; minStars: number }
): Promise<RouteHotel | null> {
  if (!slug || stay.nights < 1) return null;
  const ids = await agodaIdsOfOurCity(slug).catch(() => null);
  const cid = ids?.[0];
  if (!cid) return null;
  const rooms = Math.max(1, stay.rooms);
  const checkOut = new Date(Date.parse(`${stay.checkIn}T00:00:00Z`) + stay.nights * 86_400_000).toISOString().slice(0, 10);
  const rate = await agodaCityPick(
    cid,
    { checkIn: stay.checkIn, checkOut, adults: Math.max(1, Math.ceil(stay.adults / rooms)), childrenAges: stay.childrenAges, currency: stay.currency.toUpperCase() },
    stay.minStars
  ).catch(() => null);
  if (!rate || !(rate.dailyRate > 0)) return null;
  return {
    name: rate.hotelName,
    stars: rate.starRating,
    rating: rate.reviewScore,
    photo: rate.imageURL,
    perNight: Math.round(rate.dailyRate),
    total: Math.round(rate.dailyRate * stay.nights * rooms),
    landing: rate.landingURL,
  };
}

/* ------------------------------------------------------------------ */
/* Every Agoda hotel in the world (agoda-world.yml → g/ d/ c/ cityidx/) */
/* ------------------------------------------------------------------ */

/** [id, name, nameAr, stars, rating/10, reviews, lat, lng, photo, type, agodaCityId] */
export type AgodaWorldRow = [number, string, string, number, number, number, number, number, string, string, number];
/** [name, nameAr, country, countryAr, lat, lng, hotels, tiles, ourSlug] */
export type AgodaCityRec = [string, string, string, string, number, number, number, string[], string];

const tileCache = new Map<string, AgodaWorldRow[]>();
async function worldTile(key: string): Promise<AgodaWorldRow[]> {
  if (!/^-?\d{1,3}_-?\d{1,3}$/.test(key)) return [];
  const hit = tileCache.get(key);
  if (hit) return hit;
  const rows = (await readAgodaFile<AgodaWorldRow[]>(`g/${key}.json`)) ?? [];
  if (tileCache.size > 24) tileCache.delete(tileCache.keys().next().value as string);
  tileCache.set(key, rows);
  return rows;
}

export async function agodaCity(cid: number): Promise<AgodaCityRec | null> {
  if (!(cid > 0)) return null;
  const bucket = await readAgodaFile<Record<string, AgodaCityRec>>(`c/${cid % 512}.json`);
  return bucket?.[String(cid)] ?? null;
}

/** Agoda's own city ids for one of our cities (null when the world data is missing). */
export async function agodaIdsOfOurCity(slug: string): Promise<number[] | null> {
  const ours = await readAgodaFile<Record<string, number[]>>("ours.json");
  return ours ? (ours[slug] ?? []) : null;
}

/** [cityId, name, nameAr, country, countryAr, hotels, ourSlug] — Agoda cities by a word of their name. */
export type AgodaCityHit = [number, string, string, string, string, number, string];
export async function agodaCitiesByWord(key: string): Promise<AgodaCityHit[]> {
  if (!/^[0-9a-f]{1,5}(-[0-9a-f]{1,5}){0,2}$/.test(key)) return [];
  return (await readAgodaFile<AgodaCityHit[]>(`cityidx/${key}.json`)) ?? [];
}

export const kmBetween = km;

/**
 * The hotels of an area: one of Agoda's cities (+ ours: within 8 km of our
 * centre), or everything within `radius` km of the centre (countryside,
 * resorts). Each with its distance from the centre.
 */
export async function agodaArea(opts: {
  center: { lat: number; lng: number };
  cityIds: number[];
  tiles: string[];
  radius: number;
  ourCity: boolean;
}): Promise<(AgodaWorldRow & { km?: number })[] | null> {
  const { center, cityIds, radius, ourCity } = opts;
  const keys = new Set<string>();
  if (radius > 0) {
    const dLat = radius / 111;
    const dLng = radius / (111 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
    for (let la = Math.floor(center.lat - dLat); la <= Math.floor(center.lat + dLat); la++)
      for (let lo = Math.floor(center.lng - dLng); lo <= Math.floor(center.lng + dLng); lo++) keys.add(`${la}_${lo}`);
  } else {
    for (const t of opts.tiles) keys.add(t);
    if (ourCity)
      for (const dy of [-0.1, 0, 0.1]) for (const dx of [-0.1, 0, 0.1]) keys.add(`${Math.floor(center.lat + dy)}_${Math.floor(center.lng + dx)}`);
  }
  const list = [...keys].slice(0, 16);
  const tiles = await Promise.all(list.map(worldTile));
  if (!tiles.some((t) => t.length)) return null;
  const ids = new Set(cityIds);
  const out: (AgodaWorldRow & { km?: number })[] = [];
  for (const rows of tiles)
    for (const r of rows) {
      const d = km(center.lat, center.lng, r[6], r[7]);
      const inside = radius > 0 ? d <= radius : ids.has(r[10]) || (ourCity && d <= 8);
      if (!inside) continue;
      const row = r.slice() as AgodaWorldRow & { km?: number };
      row.km = Math.round(d * 10) / 10;
      out.push(row);
    }
  return out;
}

export interface AgodaWorldDetails {
  p?: string[];
  a?: string;
  o?: string;
  oe?: string;
  i?: string;
  x?: string;
  r?: number;
  c?: string;
  /** Agoda's own page for the hotel (path, e.g. «/lafif-hotel/hotel/medina-sa.html»). */
  u?: string;
}
export async function agodaWorldDetails(id: number): Promise<AgodaWorldDetails | null> {
  if (!(id > 0)) return null;
  const file = await readAgodaFile<Record<string, AgodaWorldDetails>>(`d/${id % 4096}.json`);
  return file?.[String(id)] ?? null;
}
