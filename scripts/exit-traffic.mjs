// Where did a partner's «visitors» come from on a given day? (owner 1 Dec:
// GetYourGuide showed 1,598 visitors on 14 Nov and 1,742 on 30 Nov, 0 bookings.)
// Prints, per day: our own visits, partner clicks we counted (all, and the
// one asked for), and — when the Cloudflare token can read the zone — the
// requests to /api/go/<partner> by user agent, country and status.
// Counts only; nothing is written. Usage: node scripts/exit-traffic.mjs [partner] [go-path] [days]
const PARTNER = process.argv[2] || "getyourguide";
const GO = process.argv[3] || "/api/go/gyg";
const DAYS = Number(process.argv[4] || 21);
const BASE = "https://sfrtna.almajedhsn.workers.dev";
const headers = { "x-sfrtna-smoke": process.env.SMOKE_TOKEN || "", "user-agent": "Mozilla/5.0 sfrtna-check" };

async function summary(days) {
  const r = await fetch(`${BASE}/api/stats/summary?days=${days}`, { headers });
  if (!r.ok) throw new Error(`summary ${r.status}`);
  return r.json();
}
const pick = (rows, kind, key) =>
  rows.filter((r) => r.kind === kind && (key == null || r.key === key)).reduce((a, r) => a + (r.n || 0), 0);

// The summary counts from (today - days) to now, so the difference between
// two neighbouring windows is one day's count.
const wins = [];
for (let d = 1; d <= DAYS + 1; d++) wins.push(await summary(d));
const daily = new Map((wins[wins.length - 1].daily || []).map((r) => [r.day, r.n]));
console.log(`CHECK day        visits  partner-clicks  ${PARTNER}  (top partner keys that day)`);
for (let i = 1; i < wins.length; i++) {
  const cur = wins[i].current;
  const prev = wins[i - 1].current;
  const day = wins[i].from;
  const keys = new Map();
  for (const r of cur.filter((r) => r.kind === "partner")) keys.set(r.key, (keys.get(r.key) || 0) + r.n);
  for (const r of prev.filter((r) => r.kind === "partner")) keys.set(r.key, (keys.get(r.key) || 0) - r.n);
  const top = [...keys].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k}:${n}`).join(" ");
  console.log(
    `CHECK ${day}  ${String(daily.get(day) ?? "-").padStart(6)}  ${String(pick(cur, "partner") - pick(prev, "partner")).padStart(14)}  ${String(pick(cur, "partner", PARTNER) - pick(prev, "partner", PARTNER)).padStart(5)}  ${top}`
  );
}

// Cloudflare: requests to the exit path by user agent / country / status.
const token = process.env.CF_API_TOKEN;
if (token) {
  const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const z = await fetch("https://api.cloudflare.com/client/v4/zones?name=sfrtna.com", { headers: auth }).then((r) => r.json()).catch(() => null);
  const zone = z?.result?.[0]?.id;
  if (!zone) console.log(`CHECK cloudflare: zone not readable (${(z?.errors || []).map((e) => e.message).join("; ") || "no zone"})`);
  else {
    const from = new Date(Date.now() - (DAYS - 1) * 86400e3).toISOString().slice(0, 10);
    const query = `query($z: String!, $from: Date!, $p: String!) { viewer { zones(filter: { zoneTag: $z }) {
      httpRequestsAdaptiveGroups(limit: 200, orderBy: [count_DESC], filter: { date_geq: $from, clientRequestPath_like: $p }) {
        count dimensions { date userAgent clientCountryName edgeResponseStatus clientRequestHTTPHost } } } } }`;
    const body = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ query, variables: { z: zone, from, p: `${GO}%` } }),
    }).then((r) => r.json());
    const rows = body?.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups;
    if (!rows) console.log(`CHECK cloudflare: ${(body.errors || []).map((e) => e.message).join("; ")}`);
    else for (const r of rows.slice(0, 60)) {
      const d = r.dimensions;
      console.log(`CHECK cf ${d.date} ${String(r.count).padStart(5)} ${d.edgeResponseStatus} ${d.clientCountryName} ${d.clientRequestHTTPHost} ${String(d.userAgent).slice(0, 110)}`);
    }
  }
}
