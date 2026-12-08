// Every seller of a searched hotel, on the given Worker (audit 8 Dec 2026:
// «Lafif Al-Khaldia 7–10 shows 9 sites without Agoda; 7–8 and 8–10 show
// Agoda»). Asks /api/hotel-prices the way the hotel page does (one=1 with the
// hotel's Agoda id + place), for a stay and its two halves, and prints each
// answer's sellers. Lines start with SUPPLY. No key is printed.
//   BASE=https://sfrtna-staging.almajedhsn.workers.dev SMOKE_TOKEN=… node scripts/hotel-supply-probe.mjs
const BASE = process.env.BASE || "https://sfrtna-staging.almajedhsn.workers.dev";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 sfrtna-site-check";
const headers = {
  "User-Agent": UA,
  "x-sfrtna-smoke": process.env.SMOKE_TOKEN || "",
  // Checks read the cache only unless they ask to spend (dataforseo.ts
  // isOwnCheck): this probe must reach the live sources (9 lookups, < $1).
  "x-sfrtna-spend": "1",
  Origin: BASE,
  Referer: `${BASE}/ar/hotel`,
  "Sec-Fetch-Site": "same-origin",
  "Sec-Fetch-Mode": "cors",
  Accept: "application/json",
};
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
// Hotels from the owner's report and the audit (Agoda ids + places from Agoda's file).
const HOTELS = [
  { q: "Lafif Hotel Al-Khaldia Medina, Saudi Arabia", ag: 91948701, near: "24.4625,39.65666" },
  { q: "Araek Taiba Hotel Medina, Saudi Arabia", ag: 74517244, near: "24.46974,39.6047" },
  { q: "Shaza Regency Plaza Al Madinah Medina, Saudi Arabia", ag: 63274755, near: "24.47367,39.61014" },
  // By name alone (a hotel not in Agoda's file): the older path.
  { q: "Shaza Regency Plaza Al Madinah Medina, Saudi Arabia" },
];
const stays = (a) => [
  [day(a), day(a + 3)],
  [day(a), day(a + 1)],
  [day(a + 1), day(a + 3)],
];
async function ask(h, checkIn, checkOut) {
  const p = new URLSearchParams({ q: h.q, one: "1", checkIn, checkOut, adults: "2" });
  if (h.ag) p.set("ag", String(h.ag));
  if (h.near) p.set("near", h.near);
  const t = Date.now();
  const r = await fetch(`${BASE}/api/hotel-prices?${p}`, { headers }).then((x) => x.json()).catch((e) => ({ error: String(e) }));
  const x = r?.result?.hotels?.[0];
  const sellers = (x?.offers ?? []).map((o) => `${o.source} ${o.total ?? o.perNight ?? (o.perNightBeforeTax != null ? `${o.perNightBeforeTax}*` : "?")}`);
  console.log(`SUPPLY ${h.q.split(" ").slice(0, 3).join(" ")}${h.near ? "" : " (name only)"} ${checkIn}→${checkOut}: ${Math.round((Date.now() - t) / 1000)}s; hotel «${x?.name ?? "none"}»; agodaId ${x?.agodaId ?? "null"}; ${sellers.length} sites: ${sellers.join(" | ") || (r?.error ? `error ${String(r.error).slice(0, 160)}` : "none")}${r?.check ? ` [via ${r.check.via}; dfs ${r.check.dfsOn ? "on" : "off"}${r.check.dfsError ? ` «${String(r.check.dfsError).slice(0, 120)}»` : ""}]` : ""}`);
}
// DAYS_OUT: run 9 (8 Dec) asked days 30–31 without spending, and a place
// with no answer is remembered a day (dfs-place0) — so this asks 33+.
for (const a of [Number(process.env.DAYS_OUT) || 36]) for (const h of HOTELS) for (const [i, o] of stays(a)) await ask(h, i, o);
console.log("SUPPLY (* = Agoda per night before taxes)");
