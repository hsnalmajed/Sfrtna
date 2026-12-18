// The control centre's host (admin.sfrtna.com): page, files and API, and the
// round of checks shared by the 10-minute cron and «فحص شامل الآن».
//
// Nothing here is reachable from sfrtna.com, the apps or workers.dev: the
// Worker hands a request to this file only when its hostname is ADMIN_HOST,
// and every request (but robots.txt) must pass Access (admin/access.js).
// No link to it exists on the site.

import { checkAdminRequest } from "./access.js";
import { runChecks } from "./checks.js";
import { channels, notify, renewalMessage, runMessages } from "./alerts.js";
import { ADMIN_CSS, ADMIN_HTML, ADMIN_JS, MANIFEST } from "./ui.js";

const DAY = 86_400_000;
// Owner: the cron runs every 10 minutes; a round older than this means the
// schedule itself stopped.
export const STALE_MS = 25 * 60 * 1000;
export const OPS_CRON = "*/10 * * * *";

export const adminHost = (env) => String(env?.ADMIN_HOST || "admin.sfrtna.com").toLowerCase();

/** Riyadh's date (UTC+3, no daylight saving) — renewal days are counted in it. */
export const riyadhDay = (ms) => new Date(ms + 3 * 3600_000).toISOString().slice(0, 10);

function opsStub(env) {
  const ns = env?.OPS;
  return ns ? ns.get(ns.idFromName("ops")) : null;
}

const SECURITY_HEADERS = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

function respond(body, status, type) {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, "content-type": type } });
}
const json = (data, status = 200) => respond(JSON.stringify(data), status, "application/json; charset=utf-8");

/**
 * One round: run every check, keep it, tell the owner what changed, then
 * renewal reminders. Returns the round, or null when the Ops store is missing.
 * Never throws: a failing store is itself reported (at most every 6 h).
 */
export async function runOps(env, ctx, handler, source = "cron", fetcher) {
  const ops = opsStub(env);
  if (!ops) {
    console.error("ops: no OPS binding");
    return null;
  }
  const start = Date.now();
  let drill = false;
  try {
    drill = await ops.drill();
  } catch {
    /* store down: recordRun below fails too and reports it */
  }
  const checks = await runChecks({ handler, env, ctx, drill });
  const now = Date.now();
  try {
    const decided = await ops.recordRun(checks, source, now, now - start);
    for (const m of runMessages(decided)) {
      const result = await notify(env, m.title, m.lines, fetcher);
      await ops.logAlert(m.kind, m.title, result, Date.now());
    }
    const renewal = renewalMessage(await ops.renewalsDue(riyadhDay(now), now));
    if (renewal) {
      const result = await notify(env, renewal.title, renewal.lines, fetcher);
      await ops.logAlert(renewal.kind, renewal.title, result, Date.now());
    }
    return { checks, decided };
  } catch (err) {
    console.error("ops store failed", String(err?.message || err).slice(0, 300));
    const cache = globalThis.caches?.default;
    const key = new Request("https://sfrtna.com/__ops/store-down-alerted");
    const already = cache ? await cache.match(key).catch(() => null) : null;
    if (!already) {
      await notify(env, "🔴 مخزن مركز التحكم لا يعمل", [`تعذّر حفظ نتائج الفحص: ${String(err?.message || err).slice(0, 160)}`], fetcher);
      if (cache) await cache.put(key, new Response("1", { headers: { "cache-control": "public, max-age=21600" } })).catch(() => {});
    }
    return { checks, decided: null };
  }
}

/** Section 1's verdict and its reasons, from measured rows only. */
export function buildStatus(ov, ch, now) {
  const reasons = [];
  const add = (level, text, source) => reasons.push({ level, text, source });
  const today = riyadhDay(now);
  if (!ov.lastRun) add("warn", "لم يجرِ أي فحص بعد — اضغط «فحص شامل الآن» أو انتظر الجولة الأولى (كل 10 دقائق).", "monitor");
  else if (now - ov.lastRun.at > STALE_MS) add("critical", `الفحص الدوري متوقف: آخر جولة قبل ${Math.round((now - ov.lastRun.at) / 60000)} دقيقة.`, "monitor");
  for (const s of ov.state) {
    if (s.fails >= 2) add(s.critical ? "critical" : "warn", `${s.name}: ${s.detail || "فشل"} (فشل ${s.fails} مرات متتالية)`, "check");
    else if (s.fails === 1) add("warn", `${s.name}: فشل مرة واحدة، ينتظر التأكيد في الجولة التالية — ${s.detail || ""}`.trim(), "check");
    else if (/\(بطيء\)/.test(s.detail || "")) add("warn", `${s.name}: يعمل لكنه بطيء (${Math.round(s.last_ms / 1000)} ثانية في انتظار الرد).`, "check");
  }
  for (const sv of ov.services) {
    if (!sv.renews) continue;
    const days = Math.round((Date.parse(`${sv.renews}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
    if (days < 0) add("warn", `${sv.name}: موعد التجديد (${sv.renews}) مضى — حدّث التاريخ.`, "service");
    else if (days <= 14) add("warn", `${sv.name}: يتجدد بعد ${days} يوم (${sv.renews})، ${sv.renewal === "auto" ? "تلقائياً" : "يدوياً"}.`, "service");
  }
  if (!ch.telegram && !ch.email) add("warn", "لا توجد قناة تنبيه مفعّلة: لن يصلك أي تنبيه خارج اللوحة.", "alerts");
  if (ov.drill) add("warn", "اختبار الفشل المفتعل يعمل الآن — أوقفه بعد وصول التنبيه.", "drill");
  const level = reasons.some((r) => r.level === "critical") ? "critical" : reasons.length ? "warn" : "ok";
  return { level, reasons };
}

/** Midnight in Riyadh (UTC+3) for the day of `ms`, as a time. */
export const riyadhMidnight = (ms) => Date.parse(`${riyadhDay(ms)}T00:00:00Z`) - 3 * 3600_000;

async function overviewPayload(ops, env, viewer) {
  const now = Date.now();
  const [ov, live, errors] = await Promise.all([
    ops.overview(now),
    ops.liveNow(now, riyadhMidnight(now)).catch(() => null),
    ops.errorsSummary(now).catch(() => null),
  ]);
  const ch = channels(env);
  return { ...ov, today: riyadhDay(now), channels: ch, status: buildStatus(ov, ch, now), viewer, staleMinutes: STALE_MS / 60000, live, errors };
}

// The anonymous counts the control centre reads (src/lib/statsShared.ts).
export const PULSE_KINDS = ["visit", "platform", "device", "source", "lang", "page", "search", "dest", "origin", "hotel", "hotel_city", "partner", "partner_page"];
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Sections 2 and 4: visits, platforms, searches, clicks, accounts and the
 * search answers that came back empty. Each part is null when its source
 * cannot be read — never a made-up figure. The anonymous counts are kept by
 * UTC day (Accounts stats); the search answers by Riyadh day (Ops).
 */
async function pulsePayload(ops, env, now) {
  const ns = env?.ACCOUNTS;
  const acct = ns ? ns.get(ns.idFromName("accounts")) : null;
  const utcToday = utcDay(now);
  const [stats, daily, users, answers] = await Promise.all([
    acct ? acct.statsDigest(utcToday, PULSE_KINDS, 10).catch(() => null) : null,
    acct ? acct.statsDaily("visit", utcDay(now - 29 * DAY), utcDay(now + DAY)).catch(() => null) : null,
    acct ? acct.usersSummary(now - 7 * DAY, now - 30 * DAY).catch(() => null) : null,
    ops.answersSummary(riyadhDay(now)).catch(() => null),
  ]);
  return { now, utcToday, today: riyadhDay(now), stats, daily, users, answers };
}

/**
 * «التغطية والمخزون»: what each partner delivered to visitors (ops supply,
 * written by src/lib/supply.ts), Agoda's catalogue as our copy of its file
 * holds it (summary.json, made at release), and the clicks each partner got
 * in 7 days (the anonymous counts, kind «partner»). Every part is null when
 * its source is missing — never a made-up figure.
 */
async function supplyPayload(ops, env, now) {
  const today = riyadhDay(now);
  const from7 = riyadhDay(now - 6 * DAY);
  const [supply, catalog, clicks] = await Promise.all([
    ops.supplySummary(today).catch(() => null),
    env?.ASSETS
      ? env.ASSETS.fetch(new Request("https://assets.local/data/agoda/summary.json"))
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : null,
    (async () => {
      const ns = env?.ACCOUNTS;
      if (!ns) return null;
      const rows = await ns.get(ns.idFromName("accounts")).statsRange(from7, today);
      return Array.isArray(rows) ? rows.filter((r) => r.kind === "partner").sort((a, b) => b.n - a.n) : null;
    })().catch(() => null),
  ]);
  return {
    today,
    from7,
    supply,
    catalog: catalog && catalog.world ? { built: catalog.built, world: catalog.world, ours: catalog.ours } : null,
    clicks,
  };
}

async function readBody(request) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("application/json")) return null;
  const raw = await request.text();
  if (raw.length > 8000) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The admin host: Access first, then the page, its files and the API. */
export async function handleAdmin(request, env, ctx, handler, opts = {}) {
  const url = new URL(request.url);
  if (url.pathname === "/robots.txt") return respond("User-agent: *\nDisallow: /\n", 200, "text/plain; charset=utf-8");

  const verdict = await checkAdminRequest(request, env, opts.fetcher);
  if (!verdict.ok) {
    const isApi = url.pathname.startsWith("/api/");
    if (verdict.why === "not_configured") {
      return isApi
        ? json({ error: "not_configured" }, 503)
        : respond("<!doctype html><meta charset=utf-8><meta name=robots content=noindex><p dir=rtl>مركز التحكم غير مفعّل بعد: ينقص إعداد الحماية.</p>", 503, "text/html; charset=utf-8");
    }
    const status = verdict.why === "no_token" ? 401 : 403;
    return isApi ? json({ error: "unauthorized" }, status) : respond("<!doctype html><meta charset=utf-8><meta name=robots content=noindex><p dir=rtl>غير مصرّح.</p>", status, "text/html; charset=utf-8");
  }

  const method = request.method;
  if (method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) return respond(ADMIN_HTML, 200, "text/html; charset=utf-8");
  if (method === "GET" && url.pathname === "/app.js") return respond(ADMIN_JS, 200, "text/javascript; charset=utf-8");
  if (method === "GET" && url.pathname === "/app.css") return respond(ADMIN_CSS, 200, "text/css; charset=utf-8");
  if (method === "GET" && url.pathname === "/manifest.webmanifest") return respond(MANIFEST, 200, "application/manifest+json; charset=utf-8");
  if (method === "GET" && /^\/icon-(192|512)\.png$/.test(url.pathname)) {
    const size = url.pathname.includes("512") ? 512 : 192;
    const img = env?.ASSETS ? await env.ASSETS.fetch(new Request(`https://sfrtna.com/favicon-${size}.png`)).catch(() => null) : null;
    if (!img || !img.ok) return respond("Not found", 404, "text/plain; charset=utf-8");
    return new Response(img.body, { status: 200, headers: { ...SECURITY_HEADERS, "content-type": "image/png", "cache-control": "private, max-age=86400" } });
  }

  if (!url.pathname.startsWith("/api/")) return respond("Not found", 404, "text/plain; charset=utf-8");

  const ops = opsStub(env);
  if (!ops) return json({ error: "no_store" }, 503);

  if (method === "GET" && url.pathname === "/api/overview") return json(await overviewPayload(ops, env, verdict.email));
  if (method === "GET" && url.pathname === "/api/supply") return json(await supplyPayload(ops, env, Date.now()));
  if (method === "GET" && url.pathname === "/api/pulse") return json(await pulsePayload(ops, env, Date.now()));

  // Changes: JSON from this page only (a custom header and our own origin),
  // so another site cannot make the owner's browser send them.
  if (method !== "GET") {
    const origin = request.headers.get("origin");
    if (request.headers.get("x-sfr-admin") !== "1" || (origin && origin !== `https://${adminHost(env)}`)) return json({ error: "forbidden" }, 403);
  }

  if (method === "POST" && url.pathname === "/api/check-now") {
    if (!(await ops.takeManualSlot(Date.now()))) return json({ error: "too_soon", retryAfter: 30 }, 429);
    await runOps(env, ctx, handler, "manual", opts.fetcher);
    return json(await overviewPayload(ops, env, verdict.email));
  }
  if (method === "POST" && url.pathname === "/api/test-alert") {
    const title = "🧪 تنبيه تجريبي من مركز التحكم";
    const result = await notify(env, title, ["إن وصلتك هذه الرسالة فقناة التنبيه تعمل."], opts.fetcher);
    await ops.logAlert("test", title, result, Date.now());
    return json({ result });
  }
  if (method === "POST" && url.pathname === "/api/drill") {
    const body = await readBody(request);
    if (typeof body?.on !== "boolean") return json({ error: "bad_request" }, 400);
    return json({ drill: await ops.drill(body.on) });
  }
  if (url.pathname === "/api/services" && method === "POST") {
    const row = await ops.serviceSave(null, await readBody(request), Date.now());
    return row ? json({ service: row }, 201) : json({ error: "invalid" }, 400);
  }
  const svc = url.pathname.match(/^\/api\/services\/([A-Za-z0-9_-]{6,20})$/);
  if (svc && method === "PUT") {
    const row = await ops.serviceSave(svc[1], await readBody(request), Date.now());
    return row ? json({ service: row }) : json({ error: "invalid" }, 400);
  }
  if (svc && method === "DELETE") return (await ops.serviceDelete(svc[1])) ? json({ ok: true }) : json({ error: "not_found" }, 404);
  const inc = url.pathname.match(/^\/api\/incidents\/(\d{1,9})\/resolve$/);
  if (inc && method === "POST") return (await ops.resolveIncident(Number(inc[1]), Date.now())) ? json({ ok: true }) : json({ error: "not_found" }, 404);

  return json({ error: "not_found" }, 404);
}
