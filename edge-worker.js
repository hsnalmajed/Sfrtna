// The site's Worker: OpenNext's Next.js handler, with pages kept at the edge.
//
// Every page here was rendered on each request — 0.4 s for a plain page and
// about 2 s for the seasons and visa pages, on every visit and every click
// inside the site (the in-app navigations ask the server too). Nothing on
// these pages depends on who is asking: no accounts, no cookies read. So a
// rendered page is kept in Cloudflare's own edge cache (no binding needed)
// for ten minutes, and the next visitor in that data centre gets it at once.
//
// What is kept: GET requests for pages and for the in-app navigation data
// (RSC), status 200, no Set-Cookie. What is not: /api (live prices, rates
// and the rest keep their own caching), Next's static files (served from
// assets already), and anything else. The RSC headers that change the
// answer are part of the key, so one navigation is never served another's.
//
// /api never reaches the cache: edge-guard.js checks who is asking first.
//
// Freshness (8 Oct 2026, the app felt slow): a page younger than FRESH
// seconds is served as is; an older one is still served at once, and a new
// copy is rendered in the background for the next visitor (stale while
// revalidate), for up to KEEP seconds. With little traffic, a ten-minute
// lifetime meant nearly every tap waited on a fresh render. The key carries
// the deployment's version id, so a new deploy never serves pages that point
// at the previous build's scripts. What a stale page can lag by is bounded
// by FRESH plus one visit: the month's season list on the 1st, a visa edit.
//
// Browsers and the app's WebView get "no-cache": they ask every time (the
// edge answers at once) and never hold a page past a deploy.

import handler from "./.open-next/worker.js";
import { guardApi, markApiResponse } from "./edge-guard.js";
import { OPS_CRON, adminHost, handleAdmin, runOps } from "./admin/router.js";

// The site-wide counter behind the HERE daily cap (src/lib/providers/hereQuota.ts).
export { HereQuota } from "./here-quota.js";
// Accounts and saved plans (src/lib/accounts.ts).
export { Accounts } from "./accounts.js";
// The owner's control centre memory: checks, incidents, subscriptions (ops.js).
export { Ops } from "./ops.js";

const FRESH_SECONDS = 3600;
const KEEP_SECONDS = 7 * 24 * 3600;

// Headers Next varies RSC responses by (see its Vary header).
const KEY_HEADERS = [
  "rsc",
  "next-router-state-tree",
  "next-router-prefetch",
  "next-router-segment-prefetch",
  "next-url",
];

function cacheable(request, url) {
  if (request.method !== "GET") return false;
  const p = url.pathname;
  if (p.startsWith("/api/") || p.startsWith("/_next/") || p.startsWith("/__")) return false;
  if (request.headers.has("next-action")) return false;
  return true;
}

async function keyFor(request, url, env) {
  const version = env?.CF_VERSION_METADATA?.id ?? "";
  const parts = `v=${version}&` + KEY_HEADERS.map((h) => `${h}=${request.headers.get(h) ?? ""}`).join("&");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts));
  const hash = [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = new URL(url.toString());
  key.searchParams.set("__sfr_edge", hash);
  return new Request(key.toString(), { method: "GET" });
}

function storable(response) {
  const type = response.headers.get("content-type") || "";
  return (
    response.status === 200 &&
    !response.headers.has("set-cookie") &&
    (type.includes("text/html") || type.includes("text/x-component"))
  );
}

async function store(cache, key, response) {
  const stored = new Response(response.body, response);
  stored.headers.set("cache-control", `public, max-age=${KEEP_SECONDS}`);
  stored.headers.set("x-sfr-stored", String(Date.now()));
  await cache.put(key, stored);
}

async function refresh(cache, key, request, env, ctx) {
  const url = new URL(request.url);
  const response = await withRealStatus(request, url, await handler.fetch(new Request(request), env, ctx));
  if (storable(response)) await store(cache, key, response);
}

// The real status of a page that turned out not to exist (22 Oct 2026).
//
// Every page sits under src/app/[locale]/loading.tsx, so Next starts
// streaming — and commits to "200 OK" — before a page can find out that its
// country or city does not exist. Its notFound() then arrives mid-stream: the
// visitor sees the 404 page, but the status stays 200 with a noindex tag.
// Google lists those as "Soft 404" (19 in Search Console on 22 Oct), and the
// edge cache used to keep them as ordinary pages.
//
// For addresses that can be missing (anything below a section root: a
// country, a city, a renamed page), the page is read whole here first; if
// Next's not-found signal is in it (the NEXT_HTTP_ERROR_FALLBACK;404 digest
// it streams in place of the page — the not-found page itself is drawn in
// the browser), the answer is a real 404 and it is never stored. The section roots and the homepage
// cannot be missing and keep streaming as before. Visitors on a cached page
// are not affected; only the first render of such an address waits for the
// whole page instead of the first bytes.
const SECTION_ROOTS = new Set([
  "attractions", "maps", "seasons", "visa", "currency", "services", "budget",
  "itinerary", "about", "privacy", "terms", "account",
  "results", "discover-results", "hotel-results", "multicity-results",
]);

function mayBeMissing(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length <= 1) return false; // "/" redirects; /ar, /en are the homepages; /xx is a real 404 already.
  return !(parts.length === 2 && (parts[0] === "ar" || parts[0] === "en") && SECTION_ROOTS.has(parts[1]));
}

async function withRealStatus(request, url, response) {
  if (response.status !== 200 || request.method !== "GET" || request.headers.has("rsc")) return response;
  if (!(response.headers.get("content-type") || "").includes("text/html")) return response;
  if (!mayBeMissing(url.pathname)) return response;
  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  if (!html.includes("NEXT_HTTP_ERROR_FALLBACK;404")) {
    return new Response(html, { status: 200, statusText: response.statusText, headers });
  }
  headers.set("x-robots-tag", "noindex");
  headers.set("cache-control", "no-store");
  return new Response(html, { status: 404, statusText: "Not Found", headers });
}

/**
 * Control centre (batch 2): an answer of ours that failed on the server
 * (HTTP 5xx) goes into the error log — the status and the path, never the
 * query or the visitor. Written after the answer, never waited for.
 */
function noteServerError(env, ctx, src, url, status) {
  if (status < 500) return;
  const ns = env?.OPS;
  if (!ns || !ctx?.waitUntil) return;
  const path = url.pathname.replace(/\d{5,}/g, "#").slice(0, 100);
  ctx.waitUntil(ns.get(ns.idFromName("ops")).errorAdd(Date.now(), [[src, `HTTP ${status}`, path]]).catch(() => {}));
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // The owner's control centre (admin/router.js): its own hostname, behind
    // Cloudflare Access, checked again in the Worker. Nothing of the site is
    // served there, and nothing of it on any other hostname.
    if (url.hostname === adminHost(env)) return handleAdmin(request, env, ctx, handler);
    // One address per page: http:// and www. are sent to https://sfrtna.com
    // (Search Console 22 Oct 2026 listed http://sfrtna.com/… and
    // http://www.sfrtna.com/… as separate pages). Other hosts (localhost,
    // workers.dev below) are left alone.
    if (
      (url.hostname === "sfrtna.com" && url.protocol === "http:") ||
      url.hostname === "www.sfrtna.com"
    ) {
      return Response.redirect(`https://sfrtna.com${url.pathname}${url.search}`, 301);
    }
    // The Worker's own address (*.workers.dev) is not behind the zone's bot
    // protection, so left open it is a side door around everything the
    // site's Cloudflare settings refuse — and a second copy of every page for
    // search engines. Everyone is sent to sfrtna.com, except the site check
    // (scripts/smoke.mjs) carrying the SMOKE_TOKEN secret.
    if (url.hostname.endsWith(".workers.dev")) {
      const token = env?.SMOKE_TOKEN;
      if (!token || request.headers.get("x-sfrtna-smoke") !== token) {
        return Response.redirect(`https://sfrtna.com${url.pathname}${url.search}`, 301);
      }
      // The hourly GitHub monitor asks whether the 10-minute checks still run
      // (a stopped schedule cannot report itself). Times and counts only.
      if (url.pathname === "/__ops/heartbeat") {
        const ns = env?.OPS;
        const beat = ns ? await ns.get(ns.idFromName("ops")).heartbeat().catch(() => null) : null;
        return new Response(JSON.stringify(beat ?? { error: "no_store" }), {
          status: beat ? 200 : 503,
          headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" },
        });
      }
    }
    // impact.com site ownership (owner's partner account, 11 Nov 2026). Their
    // checker (user agent "Impact-SiteVerifier") asks for
    // /impact<id>.html and for "/", which redirects visitors to /ar — so
    // both answer it directly with the tag. Cloudflare's own logs showed the
    // file request falling into a 404. Nothing secret: the id is public.
    const impactId = "4d08b9a4-c1a9-4ff0-a924-85e8c56453bb";
    if (
      url.pathname === `/impact${impactId}.html` ||
      (url.pathname === "/" && (request.headers.get("user-agent") || "").includes("Impact-SiteVerifier"))
    ) {
      const tag = `<meta name="impact-site-verification" content="${impactId}" value="${impactId}">`;
      return new Response(
        `<!doctype html><html><head>${tag}<meta name="robots" content="noindex"></head><body>Impact-Site-Verification: ${impactId}</body></html>`,
        { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex", "cache-control": "no-store" } },
      );
    }
    // Admitad (Mitgo) site ownership (owner's publisher account, 11 Nov 2026):
    // meta tag on the home page. "/" redirects visitors to /ar, so the
    // checker gets the tag here, at "/" itself, with a 200. The tag is also
    // in [locale]/layout.
    // Found 19 Nov in Cloudflare's Security Events: the checker that
    // re-tests the ad space (18 Nov 15:22–16:52 KSA, every ~2 min) sends NO
    // user agent at all, from one AWS Frankfurt address (3.126.213.103,
    // HTTP/1.1, GET "/") — so the old name match never fired, and Bot Fight
    // Mode answered all of them with a 403 challenge before this Worker ran.
    // Bot Fight Mode cannot be skipped on the Free plan (and the dashboard no
    // longer offers IP Access rules to a zone that has none), so it is OFF;
    // a custom rule challenges an empty user agent everywhere except "/"
    // (PARTNERS.md «Site verification»). Here an empty user agent counts as
    // the checker. Browsers and search
    // engines always send one, so they still get the redirect.
    const mitgoId = "abfa1f5d-e91a-4cb7-bd94-599367568a79";
    const ua = (request.headers.get("user-agent") || "").trim();
    if (url.pathname === "/" && (ua === "" || /mitgo|admitad/i.test(ua))) {
      return new Response(
        `<!doctype html><html><head><meta name="mitgo-verification" content="${mitgoId}" /><meta name="robots" content="noindex"><title>Sfrtna</title></head><body><a href="https://sfrtna.com/ar">Sfrtna</a></body></html>`,
        { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex", "cache-control": "no-store" } },
      );
    }
    // Stored data files (public/data, e.g. each city's places) are for the
    // server only — it reads them through env.ASSETS. Never served outside.
    if (url.pathname === "/data" || url.pathname.startsWith("/data/")) {
      return new Response("Not found", { status: 404, headers: { "x-robots-tag": "noindex, nofollow" } });
    }
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const refused = await guardApi(request, url, env);
      if (refused) return refused;
      const answer = await handler.fetch(request, env, ctx);
      noteServerError(env, ctx, "api", url, answer.status);
      return markApiResponse(answer);
    }
    const cache = globalThis.caches?.default;
    if (!cache || !cacheable(request, url)) {
      const answer = await withRealStatus(request, url, await handler.fetch(request, env, ctx));
      noteServerError(env, ctx, "page", url, answer.status);
      return answer;
    }

    let key;
    try {
      key = await keyFor(request, url, env);
      const hit = await cache.match(key);
      if (hit) {
        const age = (Date.now() - Number(hit.headers.get("x-sfr-stored") || 0)) / 1000;
        // Older than FRESH: still answer now, and render a new copy for the
        // next visitor while this one is already reading.
        if (age > FRESH_SECONDS) ctx.waitUntil(refresh(cache, key, request, env, ctx).catch(() => {}));
        const res = new Response(hit.body, hit);
        res.headers.set("x-sfr-edge", age > FRESH_SECONDS ? "STALE" : "HIT");
        res.headers.set("cache-control", "private, no-cache");
        res.headers.delete("x-sfr-stored");
        return res;
      }
    } catch {
      // A cache that fails is only a slower page.
    }

    const response = await withRealStatus(request, url, await handler.fetch(request, env, ctx));
    noteServerError(env, ctx, "page", url, response.status);
    if (key && storable(response)) {
      ctx.waitUntil(store(cache, key, response.clone()).catch(() => {}));
      const res = new Response(response.body, response);
      res.headers.set("x-sfr-edge", "MISS");
      return res;
    }
    return response;
  },
};

// Hourly cron (wrangler.jsonc triggers): the trip emails that are due
// (src/lib/tripMails.ts). Handed to Next's own route, which holds the mail
// texts and links; the request never leaves the Worker and carries the
// site-check key the route asks for.
//
// Every 10 minutes (OPS_CRON): the control centre's free checks, alerts and
// renewal reminders (admin/router.js runOps). Each cron is told apart by
// controller.cron (Cloudflare docs, «Handle multiple cron triggers»).
worker.scheduled = async function scheduled(controller, env, ctx) {
  if (controller?.cron === OPS_CRON) {
    await runOps(env, ctx, handler, "cron");
    return;
  }
  const token = env?.SMOKE_TOKEN;
  if (!token) return;
  const request = new Request("https://sfrtna.com/api/trip-mail/run", {
    method: "POST",
    headers: { "x-sfrtna-smoke": token },
  });
  const res = await handler.fetch(request, env, ctx);
  if (!res.ok) console.error("trip mail cron", res.status, (await res.text()).slice(0, 300));
};

export default worker;
