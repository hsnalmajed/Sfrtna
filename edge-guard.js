// Who may call /api, and how often.
//
// Every /api route answers the site's own pages: fares under the date
// picker, a hotel's prices, the suggest-a-destination list, an itinerary.
// Left open, the same routes are a ready-made feed for anyone who wants our
// data in bulk — and three of them spend money or a monthly allowance on
// each call (SerpApi hotel prices, the Anthropic itinerary, the Overpass and
// Travelpayouts fan-out behind discover). So before Next sees an /api
// request, the edge checks three things:
//
//   1. The route is one the site actually uses; anything else answers 404.
//   2. The request comes from one of our own pages. Browsers say so
//      themselves (Sec-Fetch-Site, then Origin, then Referer); a script
//      that sends none of them is turned away. The redirect out to Expedia
//      is a link, so any click may use it; the two owner status pages may
//      also be opened by typing their address.
//   3. The same address is not asking faster than a person could. Two
//      Cloudflare rate-limit bindings (wrangler.jsonc), counted per IP per
//      Cloudflare location: a generous one for every route, a tighter one
//      for the routes that cost. Generous because mobile carriers put many
//      people behind one address.
//
// A header can be forged, so this does not stop a determined scraper on its
// own — it removes the easy path, and Cloudflare's bot settings and these
// limits handle the rest. If a binding is missing (local preview) the limit
// is skipped rather than the site broken.

/** @typedef {"page" | "link" | "owner"} Caller */
/** @typedef {{ methods: string[], caller: Caller, heavy?: boolean }} Rule */

/** @type {Record<string, Rule>} */
export const ROUTES = {
  "/api/day-fares": { methods: ["GET"], caller: "page" },
  "/api/destination-photos": { methods: ["GET"], caller: "page" },
  "/api/hotel-suggest": { methods: ["GET"], caller: "page" },
  "/api/anchors": { methods: ["GET"], caller: "page" },
  "/api/rates": { methods: ["GET"], caller: "page" },
  "/api/season-reasons": { methods: ["GET"], caller: "page" },
  "/api/origin": { methods: ["GET"], caller: "page" },
  // Both are sent as POST by their results pages (the search is in the
  // body). Listing them as GET answered every search with 405 — "no
  // destinations" and "no routes" for every visitor — from 7 Oct until
  // this was caught; scripts/check-guard.mjs now compares this table with
  // the route files on every build.
  "/api/discover": { methods: ["POST"], caller: "page", heavy: true },
  "/api/multicity": { methods: ["POST"], caller: "page", heavy: true },
  "/api/country-places": { methods: ["GET"], caller: "page", heavy: true },
  "/api/hotel-prices": { methods: ["GET"], caller: "page", heavy: true },
  "/api/agoda-hotels": { methods: ["GET"], caller: "page", heavy: true },
  "/api/agoda-rates": { methods: ["GET"], caller: "page" },
  "/api/agoda-sweep": { methods: ["GET"], caller: "page", heavy: true },
  "/api/agoda-hotel": { methods: ["GET"], caller: "page" },
  "/api/agoda-cities": { methods: ["GET"], caller: "page" },
  // Live fares when the flight partner cannot be reached (results page).
  "/api/flight-fallback": { methods: ["GET"], caller: "page", heavy: true },
  "/api/itinerary": { methods: ["POST"], caller: "page", heavy: true },
  "/api/ai/plan": { methods: ["POST"], caller: "page", heavy: true },
  "/api/ai/status": { methods: ["GET"], caller: "page" },
  "/api/ai/understand": { methods: ["POST"], caller: "page", heavy: true },
  "/api/budget-estimate": { methods: ["POST"], caller: "page", heavy: true },
  "/api/viator/offers": { methods: ["GET"], caller: "page" },
  // A country's eSIM plans with the seller's live prices.
  "/api/esims": { methods: ["GET"], caller: "page" },
  // «رفيق السفر» → «مواسم السفر»: the month's destinations (stored data, no partner call).
  "/api/companion/seasons": { methods: ["GET"], caller: "page" },
  // «رفيق السفر»: a typed request read by the AI (after consent; capped 300/day, 6,000/month).
  "/api/companion/understand": { methods: ["POST"], caller: "page", heavy: true },
  "/api/companion/agent": { methods: ["POST"], caller: "page", heavy: true },
  "/api/go/expedia": { methods: ["GET"], caller: "link" },
  "/api/go/gyg": { methods: ["GET"], caller: "link" },
  "/api/go/tp": { methods: ["GET"], caller: "link" },
  "/api/go/trip": { methods: ["GET"], caller: "link" },
  "/api/go/agoda": { methods: ["GET"], caller: "link" },
  "/api/go/klook": { methods: ["GET"], caller: "link" },
  // Accounts (accounts.js). Sign-in routes are counted as heavy: they send
  // email or check a token, and are what a guessing script would hammer.
  "/api/auth/me": { methods: ["GET"], caller: "page" },
  "/api/auth/email-code": { methods: ["POST"], caller: "page", heavy: true },
  "/api/auth/email-verify": { methods: ["POST"], caller: "page", heavy: true },
  "/api/auth/google": { methods: ["POST"], caller: "page", heavy: true },
  // Google's redirect sign-in: the start is a link, the answer a form POST
  // from accounts.google.com.
  "/api/auth/google/start": { methods: ["GET"], caller: "link", heavy: true },
  "/api/auth/google/return": { methods: ["POST"], caller: "link", heavy: true },
  "/api/auth/apple": { methods: ["POST"], caller: "page", heavy: true },
  "/api/auth/signout": { methods: ["POST"], caller: "page" },
  "/api/auth/delete": { methods: ["POST"], caller: "page", heavy: true },
  "/api/auth/app-code": { methods: ["POST"], caller: "page", heavy: true },
  "/api/auth/app-exchange": { methods: ["POST"], caller: "page", heavy: true },
  "/api/me/items": { methods: ["GET", "POST"], caller: "page" },
  "/api/me/items/delete": { methods: ["POST"], caller: "page" },
  "/api/me/consent": { methods: ["GET", "POST"], caller: "page" },
  // Trip emails (src/lib/tripMails.ts). The run answers only the site-check
  // key (the Worker's hourly cron calls it from inside, edge-worker.js);
  // unsubscribe is opened from a mail and posted by the mail app's own
  // button, so neither comes from our pages — the token in it is the key.
  "/api/trip-mail/run": { methods: ["POST"], caller: "link", heavy: true },
  "/api/unsub": { methods: ["GET", "POST"], caller: "link", heavy: true },
  "/api/plans": { methods: ["GET", "POST"], caller: "page" },
  "/api/plans/delete": { methods: ["POST"], caller: "page" },
  "/api/plans/mail": { methods: ["POST"], caller: "page", heavy: true },
  // «شاركنا رأيك» (src/lib/feedback.ts). The recent list answers only the
  // site-check key, checked in the route itself.
  "/api/feedback": { methods: ["POST"], caller: "page", heavy: true },
  "/api/feedback/recent": { methods: ["GET"], caller: "link" },
  // «لوحة سفرتنا»: anonymous daily counts from pages; summary + earnings
  // answer only the site-check key (the weekly report).
  "/api/stats": { methods: ["POST"], caller: "page" },
  "/api/stats/summary": { methods: ["GET"], caller: "link" },
  "/api/admin/earnings": { methods: ["GET"], caller: "link" },
  "/api/health": { methods: ["GET"], caller: "owner", heavy: true },
  "/api/serp-status": { methods: ["GET"], caller: "owner" },
};

function sameOrigin(value, origin) {
  try {
    return new URL(value).origin === origin;
  } catch {
    return false;
  }
}

/** Did one of our own pages make this request? */
function fromOurPage(request, origin) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const o = request.headers.get("origin");
  if (o) return o === origin;
  const ref = request.headers.get("referer");
  if (ref) return sameOrigin(ref, origin);
  return false;
}

/** Our page, or the address typed into the browser's own bar. */
function fromOurPageOrTyped(request, origin) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "none") return request.headers.get("sec-fetch-mode") === "navigate";
  return fromOurPage(request, origin);
}

function deny(status, error, extra = {}) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      ...extra,
    },
  });
}

/**
 * The ways out to partners (/api/go/*) redirect to the partner with our tag,
 * and the partner counts each one as OUR click. In Nov 2026 Travelpayouts
 * showed 5,455 Klook clicks and 0 bookings: robots that ignore robots.txt,
 * mail link scanners and link previews were "clicking" for us, and a
 * partner reads many clicks with no bookings as invalid traffic. So only a
 * person's own tap is sent on:
 *   - a prefetch or prerender (Sec-Purpose / Purpose) → 204, nothing sent;
 *   - no user agent, one that is not a browser's ("Mozilla/…"), or a known
 *     robot, scanner or preview fetcher → 403;
 *   - a browser that says it is NOT opening a page (Sec-Fetch-Mode other
 *     than "navigate": a script's fetch, an image, a frame) → 403.
 * A browser without Sec-Fetch headers (older ones) still goes through. The
 * site check carrying SMOKE_TOKEN is let through so it can read the tag.
 * Returns null for a real visit, else the answer to give.
 */
const NOT_A_PERSON =
  /bot\b|bot\/|crawl|spider|slurp|scrap|preview|curl|wget|python|httpx|aiohttp|java\/|okhttp|go-http|node-fetch|axios|undici|headless|phantom|puppeteer|playwright|selenium|lighthouse|facebookexternalhit|whatsapp|telegram|discord|slack|skype|linkedin|pinterest|embedly|uptime|monitor|validator|proofpoint|mimecast|barracuda|safelinks|urlscan|virustotal|bitdefender|trendmicro/i;

export function refuseRobotExit(request, env) {
  const token = env?.SMOKE_TOKEN;
  if (token && request.headers.get("x-sfrtna-smoke") === token) return null;
  const purpose = `${request.headers.get("sec-purpose") || ""} ${request.headers.get("purpose") || ""}`;
  if (/prefetch|prerender/i.test(purpose)) {
    return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  }
  const ua = (request.headers.get("user-agent") || "").trim();
  if (!ua.startsWith("Mozilla/") || NOT_A_PERSON.test(ua)) return deny(403, "forbidden", { "x-sfr-exit": "robot" });
  const mode = request.headers.get("sec-fetch-mode");
  if (mode && mode !== "navigate") return deny(403, "forbidden", { "x-sfr-exit": "not-a-tap" });
  // A tap from our pages: the browser says so, our page is the referrer, or
  // the link carries the time of the tap (ExitStamp.tsx; the iPhone app's
  // Safari sheet sends no referrer). Anything else is a link someone or
  // something fetched on its own (robots that dress as browsers sent ~1,700
  // such «visitors» to GetYourGuide on 14 and 30 Nov): it gets a «continue»
  // page, so a person still goes on with one tap and the partner sees no robot.
  const url = new URL(request.url);
  if (fromOurPage(request, url.origin) || freshTap(url.searchParams.get("tap"))) return null;
  return continuePage();
}

/** The stamp is the tap's time (base 36); visitors' clocks can be off by days. */
function freshTap(v) {
  const t = v && /^[0-9a-z]{6,12}$/.test(v) ? parseInt(v, 36) : NaN;
  return Number.isFinite(t) && Math.abs(Date.now() - t) < 7 * 86400e3;
}

function continuePage() {
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>سفرتنا</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#f6f7f9;color:#101828}main{text-align:center;padding:24px}button{font:inherit;font-size:17px;padding:12px 28px;border:0;border-radius:10px;background:#0b3b60;color:#fff;cursor:pointer}p{color:#475467}</style></head>
<body><main><p>سننقلك إلى موقع الشريك · Continue to the partner's site</p><button id="go" type="button">متابعة · Continue</button></main>
<script>document.getElementById("go").onclick=function(){var u=new URL(location.href);u.searchParams.set("tap",Date.now().toString(36));location.replace(u.toString())}</script></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-sfr-exit": "continue",
    },
  });
}

async function overLimit(binding, key) {
  if (!binding || typeof binding.limit !== "function") return false;
  try {
    const { success } = await binding.limit({ key });
    return !success;
  } catch {
    return false; // A limiter that fails must not take the site down with it.
  }
}

/**
 * null → let the request through; a Response → answer with it instead.
 * @param {Request} request
 * @param {URL} url
 * @param {{ API_LIMIT?: { limit: Function }, API_LIMIT_HEAVY?: { limit: Function }, SMOKE_TOKEN?: string }} env
 */
export async function guardApi(request, url, env) {
  const path = url.pathname.replace(/\/+$/, "");
  const rule = ROUTES[path];
  if (!rule) return deny(404, "not_found");

  const method = request.method === "HEAD" ? "GET" : request.method;
  if (method === "OPTIONS") return deny(405, "method_not_allowed");
  if (!rule.methods.includes(method)) {
    return deny(405, "method_not_allowed", { allow: rule.methods.join(", ") });
  }

  const allowed =
    rule.caller === "link" ||
    (rule.caller === "owner" ? fromOurPageOrTyped(request, url.origin) : fromOurPage(request, url.origin));
  if (!allowed) return deny(403, "forbidden");
  if (path.startsWith("/api/go/")) {
    const robot = refuseRobotExit(request, env);
    if (robot) return robot;
  }

  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (await overLimit(env?.API_LIMIT, ip)) return deny(429, "too_many_requests", { "retry-after": "60" });
  if (rule.heavy && (await overLimit(env?.API_LIMIT_HEAVY, ip))) {
    return deny(429, "too_many_requests", { "retry-after": "60" });
  }
  return null;
}

/** Nothing under /api belongs in a search index. */
export function markApiResponse(response) {
  const res = new Response(response.body, response);
  res.headers.set("x-robots-tag", "noindex, nofollow");
  return res;
}
