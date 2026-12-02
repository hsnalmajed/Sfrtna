// Fails the build when edge-guard.js and the /api route files disagree.
//
// On 7 Oct 2026 the guard listed /api/discover and /api/multicity as GET
// while their pages send POST, so every "suggest a destination" and every
// multi-city search was refused with 405 and showed "no results". This
// check makes that mistake impossible to deploy:
//   - every method the guard allows must be one the route file exports;
//   - every method a route file exports must be allowed by the guard
//     (or the route must be listed below as deliberately closed).
//
//   node scripts/check-guard.mjs     (also runs before every `npm run build`)

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ROUTES, refuseRobotExit } from "../edge-guard.js";

/** Routes whose code is kept but which the guard closes on purpose (404). None today. */
const CLOSED = new Set([]);

const API = join(process.cwd(), "src/app/api");
const problems = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name === "route.ts" || name === "route.js") check(p);
  }
}

function check(file) {
  const path = "/api/" + relative(API, file).replace(/\\/g, "/").replace(/\/route\.(ts|js)$/, "");
  const src = readFileSync(file, "utf8");
  const exported = new Set(
    [...src.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1])
  );
  for (const m of src.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) exported.add(m[1]);
  const rule = ROUTES[path];
  if (!rule) {
    if (!CLOSED.has(path)) problems.push(`${path}: route file exists but edge-guard.js has no rule for it (it would answer 404)`);
    return;
  }
  for (const m of rule.methods) {
    if (!exported.has(m)) problems.push(`${path}: guard allows ${m}, the route exports ${[...exported].join(", ") || "nothing"}`);
  }
  for (const m of exported) {
    if (!rule.methods.includes(m)) problems.push(`${path}: route exports ${m}, the guard refuses it (405)`);
  }
}

walk(API);
for (const path of Object.keys(ROUTES)) {
  const base = join(API, path.replace(/^\/api\//, ""));
  let found = false;
  for (const f of ["route.ts", "route.js"]) {
    try {
      statSync(join(base, f));
      found = true;
    } catch {
      /* not this one */
    }
  }
  if (!found) problems.push(`${path}: guard has a rule but there is no route file`);
}

// Partner exits (/api/go/*): a person's tap goes on, robots do not
// (edge-guard.js refuseRobotExit). Each case: headers → expected status.
{
  const CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
  const IOS_APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const cases = [
    ["Chrome tap", { "user-agent": CHROME, "sec-fetch-mode": "navigate", "sec-fetch-site": "same-origin" }, null],
    ["old browser tap (referrer only)", { "user-agent": CHROME, referer: "https://sfrtna.com/ar/city/istanbul" }, null],
    ["iPhone app tap (stamped, no referrer)", { "user-agent": IOS_APP }, null, `&tap=${Date.now().toString(36)}`],
    ["iPhone app, no stamp", { "user-agent": IOS_APP }, 200],
    ["link fetched on its own (robot as browser)", { "user-agent": CHROME, "sec-fetch-mode": "navigate", "sec-fetch-site": "none" }, 200],
    ["old stamp (30 days)", { "user-agent": CHROME, "sec-fetch-site": "none" }, 200, `&tap=${(Date.now() - 30 * 86400e3).toString(36)}`],
    ["site check with token", { "user-agent": "x", "x-sfrtna-smoke": "t0k" }, null],
    ["prefetch", { "user-agent": CHROME, "sec-purpose": "prefetch" }, 204],
    ["no user agent", {}, 403],
    ["Googlebot", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, 403],
    ["curl", { "user-agent": "curl/8.5.0" }, 403],
    ["WhatsApp preview", { "user-agent": "WhatsApp/2.23.20.0" }, 403],
    ["script fetch in a browser", { "user-agent": CHROME, "sec-fetch-mode": "cors" }, 403],
    ["wrong token", { "user-agent": "python-requests/2.31", "x-sfrtna-smoke": "nope" }, 403],
  ];
  for (const [name, headers, want, extra = ""] of cases) {
    const res = refuseRobotExit(new Request(`https://sfrtna.com/api/go/klook?q=x${extra}`, { headers }), { SMOKE_TOKEN: "t0k" });
    const got = res ? res.status : null;
    if (got !== want) problems.push(`partner exit filter, ${name}: expected ${want ?? "pass"}, got ${got ?? "pass"}`);
  }
}

if (problems.length) {
  console.error("edge-guard.js does not match the /api routes:\n  " + problems.join("\n  "));
  process.exit(1);
}
console.log(`edge-guard.js matches all ${Object.keys(ROUTES).length} /api routes.`);
