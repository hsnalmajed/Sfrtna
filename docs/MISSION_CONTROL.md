# مركز التحكم (admin.sfrtna.com) — the owner's brief and what is left

Owner's brief (17 Dec 2026), kept here so each new chat starts from it.
Batch 1 + «التغطية والمخزون» are LIVE (START_HERE hand-off 17 Dec).
**Owner 18 Dec: «ابدأ بالكل»** = batches 2, 3, 4 approved, in this order.

## Rules that bind every batch (owner, firm)
- **Zero fake data.** Every number shows its source: `تلقائي API` /
  `تتبّع داخلي` / `إدخال يدوي` / `ملف الشريك`. Not measured → «—» or
  «غير مقاس», never an estimate. A partner with no API key shows
  «بانتظار مفتاح API» with its REAL click counts only.
- A separate admin web page only (admin.sfrtna.com, PWA). **No admin screen
  in the apps.** No link to it on the site.
- Every admin API checked server-side (Access JWT, admin/access.js); noindex.
- Keys only in Cloudflare/GitHub secrets, never in the UI or chat; the owner
  sets every secret himself.
- **Site and app speed are a red line:** tracking is fire-and-forget
  (sendBeacon / ctx.waitUntil), never awaited by a visitor's request.
- The repository is PUBLIC: no earnings or private numbers in GitHub logs.
- Apple check before each batch (we add nothing to the app UI: «يوافق»).
- Done = real counters verified, 401/403 tested, Playwright on mobile, live
  check after the owner-approved deploy.

## Owner steps still open (one per message)
1. Telegram bot: @BotFather → /newbot → token → Cloudflare Worker `sfrtna`
   Runtime **secrets** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (chat id: the
   owner sends any message to the bot, then Claude explains how to read the id
   from https://api.telegram.org/bot<token>/getUpdates — the owner opens it,
   Claude never sees the token). Optional `ALERT_EMAIL_TO`.
2. Live drill: «تشغيل فشل مفتعل» → alert on Telegram + email within ~20 min
   → turn off → «عاد للعمل». Then «إرسال تنبيه تجريبي».

## Batch 2 — users, searches, errors (sections 2 and 4)
- KPIs: visitors (web/app, iOS/Android), signed-up users, active now (last
  5 min), searches by kind, searches with NO result, clicks to partners,
  funnel search → results → partner click; today / 7 / 30 days, each with
  its source. Base: the existing anonymous stats (Accounts DO, `/api/stats`,
  `STAT_KINDS` in src/lib/statsShared.ts, `countStat` in src/lib/analytics.ts)
  — extend, do not duplicate. «Active now» needs a new light beacon.
- Search intelligence: top destinations / origins / hotel cities, searches
  that returned nothing (record on the server when a route answers empty).
- Error feed: visitor + app JS errors and failing /api answers, sampled and
  rate-limited, stored in Ops (kept short), shown in section 6 with counts;
  error-rate spike → alert (same 2-rounds rule).
- Any new /api route → `ROUTES` in edge-guard.js.

## Batch 3 — partners and earnings (section 3)
- Per partner: clicks (ours), bookings / commission pending and confirmed,
  wallet balance and payout threshold — ONLY from the partner's own reporting
  API (e.g. Travelpayouts statistics API with the existing token; check each
  partner's docs first: Agoda, Trip.com, Klook, Viator, Stay22, GYG…).
  Without an API: «بانتظار مفتاح API» + our real clicks; never typed-in
  earnings presented as synced (manual entry allowed only labelled
  «إدخال يدوي»). List which keys the owner must add, one step a message.
- Sync on a cron (not on page load), stored in Ops; numbers never leave
  admin.sfrtna.com.

## Batch 4 — usage and renewals (section 5)
- Live quota bars per service where an API gives usage (SerpApi account,
  DataForSEO balance, Scrapingdog credits, AI caps, Workers usage…), alert at
  ≥85%; services without a usage API stay «إدخال يدوي».
- Uptime polish: 24 h / 30 d per check, incident history.
