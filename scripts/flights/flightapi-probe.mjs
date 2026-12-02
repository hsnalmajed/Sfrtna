// One FlightAPI.io round-trip search, outlined (owner 2 Dec: compare its
// sellers per flight with Skyscanner via Scrapingdog). Own check only; the
// key never leaves the GitHub secret. 2 credits a run.
//   FLIGHTAPI_KEY=… node scripts/flights/flightapi-probe.mjs DMM JED 2026-12-10 2026-12-12 2 1 SAR
const [from = "DMM", to = "JED", d1 = "2026-12-10", d2 = "2026-12-12", ad = "2", ch = "1", cur = "SAR"] = process.argv.slice(2);
const key = process.env.FLIGHTAPI_KEY;
if (!key) throw new Error("no FLIGHTAPI_KEY");
const url = `https://api.flightapi.io/roundtrip/${key}/${from}/${to}/${d1}/${d2}/${ad}/${ch}/0/Economy/${cur}`;
const t0 = Date.now();
const res = await fetch(url);
const text = await res.text();
console.log(`PROBE ${from}-${to} ${d1}→${d2} ${ad}ad+${ch}ch: http ${res.status} ${Date.now() - t0} ms, ${text.length} bytes`);
let j;
try {
  j = JSON.parse(text);
} catch {
  console.log("PROBE not json:", text.slice(0, 300).replace(key, "KEY"));
  process.exit(0);
}
console.log("PROBE keys:", Object.entries(j).map(([k, v]) => (Array.isArray(v) ? `${k}[${v.length}]` : k)).join(","));
const agents = new Map((j.agents ?? []).map((a) => [a.id, a.name]));
const carriers = new Map((j.carriers ?? []).map((c) => [c.id, c.name]));
const its = j.itineraries ?? [];
const sellers = new Map();
let cheapest = Infinity;
let opts = 0;
for (const it of its) {
  for (const po of it.pricing_options ?? []) {
    opts++;
    const price = po.price?.amount ?? po.price;
    if (typeof price === "number") cheapest = Math.min(cheapest, price);
    for (const id of po.agent_ids ?? []) {
      const n = agents.get(id) ?? id;
      const s = sellers.get(n) ?? { n: 0, min: Infinity };
      s.n++;
      if (typeof price === "number") s.min = Math.min(s.min, price);
      sellers.set(n, s);
    }
  }
}
const list = [...sellers].sort((a, b) => a[1].min - b[1].min).map(([n, s]) => `${n} x${s.n} min ${Math.round(s.min)}`);
console.log(`PROBE itineraries=${its.length} pricing_options=${opts} cheapest=${Math.round(cheapest)} carriers=${[...carriers.values()].slice(0, 8).join(", ")}`);
console.log(`PROBE sellers(${list.length})= ${list.join("; ")}`);
const first = its[0]?.pricing_options?.[0];
if (first) console.log("PROBE sample option keys:", Object.keys(first).join(","), "| item keys:", Object.keys(first.items?.[0] ?? {}).join(","));
