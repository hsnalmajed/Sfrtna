# Sfrtna — Professional audit (baseline 4 Dec 2026)

Persistent audit record. Next sessions: read **§9 Roadmap** and **§10 Resume**
only; do not redo §2–§3 unless code changed in that area.

Evidence labels: **Verified** (observed this session: command, file:line,
live URL), **Inferred** (reasoned from verified facts), **Unverified**
(could not be confirmed), **Recorded** (from project notes, not re-checked).

## 1. Scope and environment

- Branch `claude/professional-audit` (base `a75cbdc`, = `origin/main` `c9bf7c9`
  + 2 doc commits). Nothing pushed, nothing deployed.
- Live target: `https://sfrtna.com` (production), checked 4 Dec 2026 ~14:00–15:30
  Riyadh, mobile viewport 375×812 (also 320 and EN).
- Local: `next dev` on Windows (Node 24.21), no partner keys (prices empty locally).
- Tools: Playwright MCP (live + local), tsc, ESLint, node:test, custom
  git-history secret scanner, GitHub public REST API, WebSearch.
- Not available: `gh` CLI (not installed → workflow logs need auth, read job
  steps via public API only), gitleaks/trufflehog, Lighthouse, analytics.

## 2. Baseline vs final checks

| Gate | Baseline (a75cbdc) | Final (this branch) |
|---|---|---|
| `npx tsc --noEmit` | ✅ 0 errors (14 s) | ✅ 0 errors |
| `npx eslint . --max-warnings=0` | ❌ 1 error (`AccountLink.tsx:68` rules-of-hooks) + 1 warning (`scripts/world/build-world.mjs:23`) | ✅ 0 / 0 |
| Unit tests | ✅ 26/26 (`test:seasons`, only 2 test files in repo) | ✅ 30/30 (`npm run test:unit`, + `src/data/visaStatus.test.ts`) |
| prebuild gates (guard 55 routes, client-words, bundle-json 713 KB, rails) | ✅ | ✅ |
| Secret scan, full history (1,878 commits, all refs, 12 rule types) | ✅ 0 findings | — |
| Internal links (274 unique from 10 seed pages, live) | ❌ 1 broken (`/ar/destinations` 404) | ✅ fixed in code |
| Live journeys | see §3 | local re-test §4 |

New one-command gate: `npm run check` (typecheck + unit tests + 4 prebuild gates).

## 3. Findings

### P0 — legal / accuracy / core flow

**F1 — Visa status kept "visa-free" after its source's end date. FIXED.**
Verified: `src/data/visaStatus.ts` `visaStatusFor` applied `then` but ignored
`until`. CN and AL carry `until: "2026-12-31"` with no successor → from
1 Jan 2027 the site would still say «بدون تأشيرة» with no backing source.
Also a `then` entry lost the parent's `checked` date (Montenegro shows
«تحقّقنا منه في 2026-09-26» instead of 13 Oct). Root cause: expiry field
never read. Fix: expired `until` → `undefined` (pages fall back to official
links); `then` inherits `checked`. Regression tests: `visaStatus.test.ts`.
Live check: `/ar/visa/ME` correctly shows «تأشيرة مسبقة» (then-entry, from 1 Nov).

**F2 — Policy conflict: visa outcome shown site-wide. NEEDS OWNER DECISION.**
Verified live: home cards («✅ بدون تأشيرة» Dubai, Doha…), flight results
(«✅ بدون تأشيرة» for Turkey), seasons, visa directory; 10 code sites use
`dict.visa.statusFree`/`cardVisaFree`. Repo `CLAUDE.md` (4 Dec) says «Never
state a visa outcome… Visa pages only link to official sources». The data is
sourced and dated (`visaStatus.ts`, 100 entries, each with official URL +
quote), and pages warn «تأكّد قبل الحجز». Either the rule or the feature must
change; Claude did not change an approved feature.
**DECIDED 9 Dec (owner): keep the visa type from the sourced data + where to
apply (official sites and agencies such as Direct); CLAUDE.md rule amended.**

**F3 — Flight supply is thin and slow (commercial core). NEEDS OWNER DECISION.**
Verified live, RUH→IST 17–24 Dec, 2 adults + child (7), Business:
form → URL carries `adults=2&childrenAges=7&cabin=business` ✅; fallback
request carries `cabin=business&ages=7` ✅; fares are business-level
(14,399 SAR for 3, round trip) ✅. But: **9 itineraries in total**, **0
«كل الأسعار» seller lists**, first prices ≈ 20 s, partner widget logs
«Request timed out». Root cause (Recorded, consistent with this run):
Aviasales lacks RUH; Skyscanner-via-Scrapingdog capped (28/day) → Google
Flights fallback. This is the owner's own benchmark («I would book on my
partners' sites») and remains unmet for Riyadh departures.

### P1 — UX / reliability / security

**F4 — Mobile search form hid key values. FIXED.** Verified live at 375 px:
date halves showed «الخميس، …» (day number cut), travellers «بالغان · اقت…»
(cabin cut), hotels «… · غر…» (rooms cut), budget caption «الـ…». Root
cause: `truncate` on weekday-first dates (`DateRangeInput.tsx`), one-line
summary (`TravelersPicker.tsx`), fixed 51 px currency box beside the caption
(`PlannerFields.tsx`). Fix: «17 ديسمبر · الخميس» (weekday is what gets cut),
people on line 1 + cabin/rooms on line 2, compact currency select with icon.
Verified locally at 375/320 px AR and 375 px EN: no clipped amount, caption,
travellers; currency change works (SAR→USD). One regression introduced and
caught during the work (amount «5,0») and removed before commit.

**F5 — Broken link on the plan page. FIXED.** Verified: «أنشئ خطة من
اختياري» → `/${locale}/destinations` (route never existed; live 404 + RSC
prefetch errors on `/ar/itinerary`, `/ar/budget`). Now → `/attractions`
(pick a city; its page holds the pick mode). Click verified locally.

**F6 — «Agoda data» monthly workflow broken since 29 Nov. FIXED (needs merge
+ manual run).** Verified: run 47257723092 (4 Dec 03:14, schedule) failed in
«Build bundle» after 85 s; last success 28 Nov. Root cause (Verified by code):
`434867d` rewrote `scripts/agoda/build-words.ts` to read the world layout
(`out/c/`, `out/g/`), but `agoda-data.yml` still ran it after
`build-bundle.py`, which writes `tiles/ city/ hotel/`. `words/`+`cityidx/`
already ship in `agoda-world.tar.zst`, unpacked after it by `release.yml` into
the same folder → step removed. Impact until fixed: Agoda city bundle frozen
at 28 Nov data.

**F7 — No security headers on the live site. FIXED (no CSP).** Verified:
response headers had no HSTS, X-Content-Type-Options, X-Frame-Options,
Referrer-Policy; `X-Powered-By` exposed. Added in `next.config.ts`
(`poweredByHeader:false` + 5 headers); verified locally; flights widget still
mounts. CSP deliberately not added (partner scripts from many hosts → needs a
report-only round).

**F8 — «نصيحة سريعة» sheet covers the primary action. FIXED (timing).**
Verified live: it appeared over «ابحث» while filling the hotel form and over
the first hotel results. Root cause: `FirstTips.tsx` fired on a 1.5 s timer
regardless of activity. Now it waits until no field is focused and 4 s pass
with no tap/key/input. Verified locally (replay event): 0/8 checks while
typing, shown 5.6 s after the last keystroke. The card itself (owner's
feature, 23 Oct) is unchanged; it can still appear over results when the
visitor is idle — moving it inline is a design choice for the owner.

### P2 — quality / accessibility / maintainability

- **F9 Test coverage very low (Verified):** 2 unit-test files for a large app;
  journeys rely on CI workflows against production. Added `test:unit`,
  `typecheck`, `check` scripts + visa tests. Next: unit tests for
  `flightSearchCode.ts`, `priceMode.ts`, `sameHotel.ts`, `goLanding.ts`,
  `routeSuggest` hop limits; a local Playwright mobile journey spec.
- **F10 ESLint error (Verified, FIXED):** `AccountLink.tsx` called
  `useDictionary()` after early returns (rules-of-hooks).
- **F11 Airport/city autocomplete a11y (Verified):** suggestions are plain
  buttons — no `role=combobox/listbox/option`, no `aria-activedescendant`;
  no «all airports» city option (Istanbul = IST + SAW listed separately,
  competitors offer «Istanbul (any)»).
- **F12 WITHDRAWN (false positive):** the 3 `/api/auth/me` calls came from 3
  page loads; a clean load makes exactly 1 (Verified live on `/ar` and
  `/ar/hotel-results`; `useAccount.ts` already shares one request).
- **F13 `.dev.vars` not git-ignored (Verified, FIXED).**
- **F14 `/ar/my-map` had no `<h1>` for signed-out visitors (Verified, FIXED):**
  `MapGate.tsx` heading promoted to `h1`; verified locally.
- **F15 Results pages kept the home `<title>` (Verified, FIXED):** client
  pages can't export metadata → `layout.tsx` per results folder +
  `src/lib/resultsMetadata.ts`: «نتائج الطيران / الفنادق / …» + `noindex,
  follow`. Verified locally (AR + EN). Route-specific titles would need the
  pages to set `document.title` from their params (later).
- **F16 Home marquee duplicates cards in an `aria-hidden` group that still
  contains buttons (Verified in snapshot; focusability Inferred)** — add
  `inert` or `tabIndex=-1` to the clone.
- **F17 320 px (Verified):** route tabs row overflows («تعدد وجهات» cut);
  date placeholder «اختر الـ…».
- **F18 Some Arabic hotel lists show English names (Verified, e.g. «Al Eairy
  Furnished Apt»)** — use Agoda AR name when present (176k exist).
- **F19 GitHub Actions on Node 20 deprecation (Verified annotation)** —
  bump `actions/checkout`/`setup-node` majors.

### P3 — later
CSP report-only → enforce; HSTS `includeSubDomains`/preload after subdomain
review; gitleaks in CI (custom scan only today); HTML payload 300–550 KB per
page (Verified) — trim RSC payload of home/attractions.

## 4. Improvements implemented (this branch)

| # | Change | Files | Verification |
|---|---|---|---|
| F1 | Visa expiry enforced, `checked` inherited | `src/data/visaStatus.ts`, `src/data/visaStatus.test.ts` | 4 new tests pass; tsc |
| F4 | Mobile form values readable | `DateRangeInput.tsx`, `TravelersPicker.tsx`, `PlannerFields.tsx` | Playwright local 375/320 AR + 375 EN, clip checks + screenshots |
| F5 | Plan link → `/attractions` | `ItineraryStart.tsx` | local click → 200 |
| F6 | Agoda data workflow step removed | `.github/workflows/agoda-data.yml` | code trace; **run after merge** |
| F7 | Security headers, no X-Powered-By | `next.config.ts` | local response headers; widget mounts |
| F10 | Hook order | `AccountLink.tsx` | eslint 0 |
| F13 | `.dev.vars*` ignored | `.gitignore` | — |
| gates | `test:unit`, `typecheck`, `check` | `package.json` | `npm run test:unit` 30/30 |
| lint | unused import | `scripts/world/build-world.mjs` | eslint 0 |
| F8 | Tips card waits for a pause | `FirstTips.tsx` | Playwright: 0/8 while typing, shown after 5.6 s idle |
| F14 | `h1` on «خريطتي» (signed out) | `visited/MapGate.tsx` | local DOM check |
| F15 | Results titles + noindex | `[locale]/{results,hotel-results,discover-results,multicity-results}/layout.tsx`, `lib/resultsMetadata.ts`, dict `results.meta*` | local AR/EN titles |

Final gates (this branch, after all fixes): `npm run check` ✅ (tsc 0,
30/30 tests, 4 prebuild gates) · `npx eslint . --max-warnings=0` ✅ 0/0.
Independent code review: not run (changes small, low-risk, each verified in
the browser); run `/code-review` before merging if wanted.

Not yet verified live (needs owner-approved deploy): F4, F5, F7 on sfrtna.com
and in the iOS/Android shells.

Apple check (owner rule): all changes are layout/text/headers — **يوافق**
(no booking, payment, tracking or metadata change).

## 5. Research results (primary sources unless noted, read 4 Dec 2026)

| Topic | Finding | Status |
|---|---|---|
| Amadeus Self-Service APIs | Self-service portal decommissioned; only Enterprise APIs remain ([Amadeus statement](https://amadeus.com/en/industry-messaging/statement-regarding-amadeus-for-developers-portal); date 17 Jul 2026 per [PhocusWire](https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers)) | Verified (primary: closure; date: trade press). Do not pursue. |
| Wego | API partners via affiliates@wego.com, keys on request ([Wego](https://company.wego.com/wego-shares-innovative-technology-with-new-apis/)); commission/API fee figures conflict across directories | Fees Unverified — ask in the existing Wego thread |
| Travel insurance (KSA) | Comparing coverage + prices and completing purchase = «Insurance Aggregation», needs licence, min. capital 500,000 SAR ([SAMA Rulebook](https://rulebook.sama.gov.sa/en/entiresection/7902)); IA now publishes the licence form ([IA](https://www.ia.gov.sa/en/regulations-and-licenses/apply-for-licenses)) | Verified. Current rule (link only, no comparison) is correct. Site today shows insurance only as a Schengen visa document (`src/lib/visaDocuments.ts`). |
| Competitor benchmark (Wego, Skyscanner, Almosafer, Google Flights) | Not run live this session | Unverified — roadmap R2 |

## 6. Production-readiness checklist

| Item | Result |
|---|---|
| Build passes | Not checked locally (`next build`/opennext not run; release.yml green 4 Dec — Recorded) |
| Type-check | Pass |
| Lint | Pass (whole repo, 0 warnings) |
| Unit tests | Pass (30) — coverage low |
| No secrets in repo/history | Pass (custom scan, 1,878 commits) |
| Env/secrets documented | Pass (names in PROJECT_HANDOVER §6) |
| Error monitoring | Partial (monitor/health workflows; no client error tracking) |
| SEO basics | Pass on 19 pages (title, description, canonical, 3 hreflang) · Fail: results titles, my-map h1 |
| Accessibility AA basics | Partial (no unnamed controls/images on 19 pages; combobox ARIA missing; aria-hidden clones) |
| Security headers | Fail live → fixed on branch |
| Performance budget | Not defined; live load 0.44–0.98 s HTML, 300–550 KB |
| Rollback path | Pass (git + release.yml redeploy) |
| Deploy pipeline | Recorded green; Agoda data workflow failing → fixed on branch |

## 7. Unresolved limitations

- Not tested: sign-in/accounts, «رحلتي» save, combo flight+hotel and
  multi-city submits (tested locally on 4 Dec by the previous session —
  Recorded), every partner exit tag, hotel page details, the apps.
- Fare/count comparison against Skyscanner/Wego not done (bot checks;
  needs owner's browser or partner data).
- Workflow log text unavailable (no `gh` auth); F6 root cause is from code.

## 8. Required owner actions

1. **Decide F2:** keep visa badges (then amend the CLAUDE.md rule) or remove
   them (show only «تحقّق من المصادر الرسمية»).
2. **Approve merge/deploy** of this branch; then run «Agoda data» by hand.
3. **Decide F3 flights source.** Phase 2 changes the advice: send the Wego
   API request and the KAYAK sandbox follow-up first (drafts in
   SUPPLIER_RESEARCH.md); Scrapingdog Lite ($40/month) only as a stop-gap.
4. Phone check after deploy: flight form dates/travellers/budget at your size.

## 9. Roadmap (priority order; keep full scope)

- **R1 (P0/P1, next session):** F16 inert clone; F11 combobox ARIA + «all
  airports»; F17 320 px route tabs; F18 Arabic hotel names; live
  verification of this branch after deploy (F4, F5, F7, F8, F14, F15).
- **R2 Supply & benchmark:** flights seller coverage vs Skyscanner/Wego for
  10 routes from RUH/JED/DMM (counts, cheapest, time-to-first-price) into
  TEST_PLAN; hotels counts vs agoda.com/booking.com for 5 cities.
- **R3 Tests:** unit tests for pure libs (F9 list); a Playwright mobile
  journey spec in the repo (flights, hotels, combo, suggest) runnable
  locally and in CI; gitleaks job.
- **R4 Performance:** HTML/RSC payload budget (< 200 KB home), image sizes,
  results time-to-first-price telemetry.
- **R5 Security:** CSP report-only → enforce; Node 20 actions bump.
- **R6 Commercial (owner order, START_HERE):** FULL SUPPLY steps 2–4
  (partner products, flight sellers for all, one priced activities list).

## 10. Phase 2 — core product and commercial value (4–5 Dec 2026)

All fixes below are **local, on this branch, not deployed**. "Live" = read
on sfrtna.com (production, old code); "local" = `next dev` on this branch.

### 10.1 Flights — why results are few, and latency

| Check (RUH→IST 17–24 Dec) | Google Flights (browser) | Sfrtna live | Cause |
|---|---|---|---|
| Economy, 1 adult: itineraries | ~84, cheapest SAR 1,168 | 9 (3 + «عرض باقي (6)»), cheapest 1,168 | Scrapingdog's Google Flights endpoint returns best 3 + other 6; it documents no `show_hidden` (Verified, its docs) |
| Business, 3 adults | 9, cheapest 14,375 | 9, cheapest 14,399 | same |
| Time to first price | — | 30.4 s | 10 s wait for the partner widget (no RUH fares) + source time |

Fixed (local): `widgetGaps.ts` — RUH searches ask the live sources at once
(fallback request at 3.1 s locally vs ~10 s); SerpApi `show_hidden=true`
(documented; cache v3); `Server-Timing: s1/s2/s3;dur=` on
/api/flight-fallback to measure each source live after deploy.
**Not fixable without the owner:** the 9-itinerary ceiling (paid source or a
flights API — see 10.4). Prices were never padded or duplicated.

### 10.2 Functional journeys (mobile 390 px unless noted)

| Journey | Where | Result |
|---|---|---|
| Flight+hotel (combo) RUH→IST, 2 adults | local | Pass: form → /results `combo=1`, flight + «فندقك في إسطنبول» sections, links when no keys |
| Multi-city RUH→IST→DXB | local | Pass: «من 2» auto-filled from leg 1, legs list, «الرحلة التالية» → leg=1 |
| «رحلتي» | local | Pass: last search kept (5 steps, 0/5), AR + EN |
| Account sign-in | live | Pass: email-code form; invalid email blocked in the browser, no request sent. Google button not seen in the test browser (Unverified) |
| Pages: account, my-trip (AR/EN), attractions, itinerary, budget, currency, visa, maps | local | 200, no page errors, no sideways scroll |
| Partner exits (19 kinds) | live | 302 with our ids; **defect: every Travelpayouts link sub_id=activities** → fixed (local): sub_id per section (flights, esim, transfer, car, luggage, activity…) + test |
| **Cabin on site links** | local | **Defect: every booking-site link opened economy.** Fixed: Google Flights, Trip.com, KAYAK, Expedia and airline buttons keep the cabin; each word checked in a browser (Google business/first; Trip.com c/f/s; KAYAK business/premium; Expedia business/first/premium). Unchecked pairs keep the site default |
| Hotel exits agoda/trip/expedia `?l=` | code | `goParam` builds from `URL.toString()` (ASCII) — no live tap (would spend a paid hotel search) |

Not tested: Google sign-in, a signed-in save, hotel page room list (needs
paid data), apps.

### 10.3 Findings added in Phase 2

- **P1 Popunder:** a Booking.com tab (affiliate_id 1607597, not ours) opened
  by itself once during a JED results test; not in our code, not reproduced
  (0 `window.open`). Likely the partner widget's hotel popunder. Conflicts
  with «no ads». Owner: check the White Label settings for pop-ups.
- **P1 Licence:** `src/lib/rates.ts` uses open.er-api.com, whose free terms
  require a visible link to exchangerate-api.com; none in `src/` (Verified by
  grep). Options: switch to Frankfurter (free, commercial, no attribution —
  research, not yet tried) or add the link. Owner decision (sources are not
  named to visitors).
- **P2 Copy:** results header says «المطابقة لميزانيتك» when no budget was set.
- **P2 Home (mobile):** the search form is below the fold — default tab is
  «الوجهات», and «احجز» shows recent searches first. Wego, Skyscanner and
  Almosafer open on the form. Recommendation only (owner decisions of
  13 Oct–21 Nov shape this page).
- **Visa (F2) recommendation:** keep the feature, change the wording from an
  outcome («✅ بدون تأشيرة») to a dated, sourced line, e.g. «لا تأشيرة مسبقة
  حسب IATA — آخر مراجعة 4 ديسمبر · تأكّد من المصدر الرسمي», linking IATA /
  MOFA. Owner decides; the CLAUDE.md rule is not overridden here.
- **Agoda data (F6) evidence:** `build-words.ts` reads `<out>/c` and
  `<out>/g` (lines 20, 55); `build-bundle.py` writes only `tiles/`, `city/`,
  `hotel/` → ENOENT. Running it needs `tsx` (not installed locally; not
  downloaded). A real run needs merge + manual dispatch.
- **CSP inventory** (requests seen on home, services live; results, hotels
  local): scripts `www.googletagmanager.com`, `tpwgt.com`,
  `scripts.stay22.com`, blob:; connect `*.google-analytics.com`,
  `*.apistp.com`, `avsplow.com`, `www.stay22.com`; img `images.pexels.com`,
  `*.tripadvisor.com`, `flagcdn.com`, `img.avs.io` (+ our image hosts); fonts
  `fonts.googleapis.com`, `fonts.gstatic.com`. Draft (report-only first):
  `default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://tpwgt.com https://scripts.stay22.com blob:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.apistp.com https://avsplow.com https://*.stay22.com; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; frame-ancestors 'self'; base-uri 'self'; object-src 'none'`.
  Not added: needs a report endpoint and a crawl of every page type first.

### 10.4 Suppliers (full table + 3 unsent drafts: `docs/SUPPLIER_RESEARCH.md`)

Ranked: (1) **Wego Affiliate API**: live multi-seller flights, no traffic
minimum, 500 searches/h; terms on request. (2) **KAYAK** Flights Search API:
free sandbox on the form (already applied). (3) **Almosafer** direct (network
listings closed). (4) **Expedia Group affiliate**: free, up to 4%, adds
Hotels.com + Vrbo. (5) Airline programmes: Emirates 1.25–2.5% base fare,
Etihad 1.2% (Partnerize), Qatar, Oman Air (Awin), flynas/Jazeera (Admitad).
(6) Trip.com feed. (7) RateHawk affiliate API. (8) Headout + Civitatis for
activities.
Excluded by their own terms: Duffel (no metasearch, cl. 2.5(d)), Kiwi
Tequila (invite only), Skyscanner (>100k/month), Aviasales live (≥50k MAU),
Amadeus self-service (closed), GDS/consolidators (booking model).
Unchecked risk: Scrapingdog scrapes Google/Skyscanner pages; their terms were
not reviewed. Ask Wego/KAYAK before buying the paid plan.
Insurance: unchanged (no comparison; Schengen document link only).

### 10.5 Fixed 5 Dec (local, not deployed)

- **Popunder → fixed.** Source verified: Stay22's `letmeallez.js` (the
  LinkSwap script on results pages) carries «Nova», which opens a partner
  page in a new tab / 1×1 window («undertab», «overpop», «underpop»). Its
  code skips all three when listed in `params.nova.disabledMediums`;
  `Stay22LinkSwap.tsx` now sets them. Local: script loaded, setting kept
  after its defaults merge, 0 new pages after taps. The partner widget
  (tpwgt main.js) has no `window.open`/popunder code.
- **Currency licence → fixed.** open.er-api.com removed; rates from the
  fawazahmed0 currency API (CC0, LICENSE read 5 Dec), jsDelivr then its
  official pages.dev mirror; a table without SAR is refused.
  `src/lib/rates.test.ts` (3 tests). Local /currency: 1 USD = 3.75 SAR.

## 11. Next steps (exact order)

**Fixed 5 Dec (local):** (a) release #680 (dispatch on this branch, input
`production` default true, no branch condition) deployed an unmerged branch →
default false + production steps only on `refs/heads/main`. (b) e2e: no
priced flight / no answer / first answer > 90 s now FAIL (were notes); the
discover waiver removed — the gate stays shut while staging lacks provider
keys (owner: check sfrtna-staging Runtime secrets SCRAPINGDOG_KEY,
SERPAPI_KEY, DataForSEO, Agoda). (c) flight-fallback: Skyscanner + Google in
parallel, merged (`flightMerge.ts`, sellers kept); SerpApi last. Open: visual
regression (budget label alignment), Cloudflare Workers Builds settings
(owner: confirm branch builds never deploy production).

**Owner 5 Dec (start the next session HERE, before the gates):**
(a) a named hotel search takes >40 s — measure live (Server-Timing on
/api/hotel-prices one=1, agoda-hotels) and make the Agoda card + price
appear in <5 s, Google prices joining later. Code read 5 Dec
(`HotelList.tsx`): the searched hotel's card waits on three things in a
row — (1) Agoda's whole city list `every` (`result` = EMPTY_LIST only once it
arrives, l.279), (2) Agoda live rates for that list (`agodaIsPin` card gets
its price from there), (3) only then `pinUrl` → `/api/hotel-prices?one=1`
(l.334–350), which for a never-searched hotel learns its Google id by place
(~50 s per 3 Dec notes; cached 30 d). Fix direction: ask the searched hotel's
own Agoda rate (`/api/agoda-rates` with its id alone) and `one=1` at once from
the suggestion's Agoda id, in parallel with the city list — not after it;
measure each step live first (Server-Timing).
CORRECTION after a closer read: `pinUrl` waits only for step (1); rates run
alongside. LIVE 5 Dec (sfrtna.com, 390 px, «Hilton Riyadh Hotel &
Residences» 20–22 Dec): agoda-hotels at 4.2 s, agoda-rates 5.4 s, a Hilton
card with a price at 5.8 s (crude text check — confirm it is the searched
one). So a hotel Agoda prices is ~6 s; the >40 s case = a hotel Agoda has NO
rate for → waits on `one=1` (Google learning). Next: reproduce with such a
hotel (Lafif Al-Aridh 12–14 Dec), read its Server-Timing, fix server side; (b) Agoda's 1.27M hotels are
in the data but many show no price (Lite API no rate ~28%) — find why per
city and close it; (c) every product of partners we already have, PRICED
only (Agoda flights/activities, Trip.com trains/cars/transfers/tours):
check each programme for a price API/feed, wire the priced ones; (d) look
wide — every site that allows its prices to be shown (with or without
commission), not only the known list; add rows to SUPPLIER_RESEARCH §0.

**Feature «رفيق السفر» (Travel Companion; name = owner 5 Dec, echoes «سفرتنا»), owner 5 Dec — after (a)–(b) above
(owner 5 Dec, later: BUILD IT NOW on the current engines, in parallel with
(a)–(b) — it reuses them, so their fixes improve it; start it in the first
Tuesday session, its own session/branch; phase 2 AI cost still needs approval):**
AI LAYER (owner 5 Dec: «AI in everything»): server route (new /api route →
edge-guard ROUTES) calling Claude with TOOLS = our own engines (flight-fallback,
hotel lists/prices, plan, budget, activities); the model only reads/writes
search steps and explains choices — every price/availability comes from a
tool, never from the model; Arabic first; travel-only; consent before first
use (Apple 5.1.2(i)); per-conversation cost measured, owner approves spend
(read the claude-api skill for current models/pricing before choosing).
Not «first» — Expedia, KAYAK, Booking already have AI planners; our edge =
Arabic/Gulf + live multi-seller prices + one flow.
OWNER REQUIREMENTS (5 Dec, firm — «better than what I described»): every
choice everywhere, no fixed option (lesson: the budget advisor offers ONLY
return trips — a bug to fix too: add one-way + multi-city there); explore ALL
destinations that fit (budget, dates, kind, season, from the traveller's
airport) with live prices; flights → pick → hotels for the same city/dates →
pick → day plan (for flights-only, hotels-only or both) → activities and
services in full detail, each priced → summary; smooth, one flow, the
traveller can rely on it end to end. Before building: list every option
each existing tool offers (planner, budget, hotels, plan, services) and make
sure the companion offers all of them.
ACCEPTANCE (owner 5 Dec, firm: «precise, distinctive, professional, complete;
I will not spend time finding errors»): the owner sees it ONLY after —
(1) an e2e test for EVERY path: flights / hotels / both × destination known
/ suggested × one-way / return / multi-city × budget known / «help me» ×
adults / children / infants, on staging with live prices; (2) layout gate
360/390/desktop, AR/EN: no sideways scroll, no overlap, no shift, every
control tapped; (3) 0 console errors, 0 failed requests; (4) every price on
screen = live partner price, every exit priced; (5) back/refresh/share keep
the trip; (6) an independent code review + a written walk-through with
screenshots in TEST_PLAN. Any failure = not shown.
one guided journey from start to end instead of separate tools. Steps on ONE
page, each answer prefills the next: what (flights / hotels / both) → where
(known, or «suggest» by kind/season/budget) → when + flexibility → who
(travellers, cabin) → trip type (one way / return / multi-city) → budget
(known, or «help me»: computed from LIVE prices only, never estimates) →
live flight results → pick → hotels for those exact dates/city → pick → day
plan (existing plan engine) → services (transfers, eSIM, activities — priced
only) → one summary of the trip with each priced offer's partner button.
Reuse existing engines (TripPlanner, HotelPlanner, plan, budget advisor);
state in the URL so back/refresh/share keep the trip. Phase 1 = guided
steps, no AI cost. Phase 2 = free-text box («أبغى أسبوع في تركيا مع
عائلتي بـ 15 ألف») that an LLM turns into the same steps (owner approves the
API cost first; Claude Haiku/Sonnet). Top menu: first item, highlighted.
Apple check: **يوافق** with conditions — guide/comparison only, every
«احجز» leaves to the partner (5.1.1(ix)); before any AI phase, explicit
consent that trip details go to an AI provider (5.1.2(i)), answers limited
to travel, no invented prices/visa outcomes; native build not needed (web).

**Working method (owner, 5 Dec, firm):** every session starts with the
automated gates below; a defect class found once gets a gate, never a
one-off fix. Order of the next sessions:
1. **Gate «no unpriced exit»** in e2e: on results, hotel, services, city
   and activities pages, every `/api/go/*` or partner link must sit in a
   card with a live price; else FAIL. Remaining offenders (5 Dec grep):
   `TripServices.tsx` (services, 18 buttons), `CityPlacesExplorer.tsx`,
   `HotelPrices.tsx` (check its «other sites» row), `Stay22HotelMap.tsx`.
   Remove each unpriced exit; a product with no priced source is hidden,
   not linked.
2. **Gate «layout»** (mobile 360/390 + desktop, AR/EN): no sideways scroll,
   no overlapping boxes, labels of one form row on one baseline, no layout
   shift after load (CLS), every button/field reachable; screenshots kept
   per release for comparison.
3. **Supply** in the owner's order (5 Dec, `docs/SUPPLIER_RESEARCH.md` §0):
   tier 1 the airline/hotel itself (Amadeus MetaConnect for airlines' own
   fares, airline asks), tier 2 official APIs (Wego, KAYAK, Booking Demand,
   Trip.com, RateHawk, Almosafer), tier 3 paid scraping only for gaps, each
   spend approved. Klook/GYG APIs too; each new source joins the parallel merge (`flightMerge.ts`) /
   hotel list with counts vs the partner site in TEST_PLAN.

**Priority 0 (owner, 5 Dec — permanent, CLAUDE.md «Core product
requirement»): a real price comparison, not a directory.** Known gaps against
it, for the next session (Opus), in this order:
- **G1 Flights — DONE 5 Dec (local, not deployed):** the no-price state
  showed 7 site + up to 8 airline buttons, all unpriced. Now
  `FlightRecovery` (FallbackFlights.tsx): retry, same search ±1 day
  (`src/lib/shiftSearch.ts` + 3 tests, never a past date), «عدّل البحث» to
  the filled form; 0 external links. Checked locally on 390 px (RUH→IST
  business: panel, +1 day → 18–25 Dec with cabin kept, edit → form filled).
  `FlightsOutside.tsx` (unused) has no directory either. Still to do: the
  same rule for hotels/activities/services empty states (G3–G5).
- **G2 Flights supply — step 1 BUILT 5 Dec (local, OFF):** `sdFlights` asks
  the same search again with `sort_by=2` (price; Scrapingdog docs) and merges
  (`src/lib/flightMerge.ts`, 2 tests: same flight numbers + times once, at the
  lowest price). +5 credits/search → only with Runtime var
  `SD_PRICE_SORT=on`. After deploy: run flight-source-check RUH→IST with it
  on, compare count/cheapest vs 9/1,168; keep on only if it adds flights.
  Next unused capability: `booking_token` = every seller's price per flight
  (Google booking options) → «كل الأسعار» for Google-sourced cards.
  9-itinerary ceiling (§10.1). Send Wego API + KAYAK
  sandbox drafts (`docs/SUPPLIER_RESEARCH.md`); integrate the first that
  answers; every seller with its price and link.
- **G3 Services page:** 18 partner buttons, few prices (eSIM, cars,
  transfers, luggage). List per product which partner API gives prices
  (Airalo, DiscoverCars, Klook, GYG — INBOX «3 Dec 13:40»); unpriced buttons
  leave comparison sections.
- **G4 Hotels:** sellers per hotel in the list (~1 offer) vs the hotel page;
  Expedia Group affiliate (Hotels.com, Vrbo), Trip.com feed, RateHawk API.
- **G5 Activities:** one priced list (Viator live; Klook, GYG, Headout,
  Civitatis need APIs).
- Each step: counts and prices vs the partner's own site in TEST_PLAN.

Then, unchanged:

1. Owner: `git push -u origin claude/professional-audit`, open the PR, approve
   merge to `main` (= deploy). Nothing here is deployed.
2. After deploy, live checks: results page RUH→IST — `Server-Timing` header
   on /api/flight-fallback, first price time; a business search → site links
   open business; /currency shows a rate; one JED results visit with taps →
   no new tab; Travelpayouts dashboard shows sub_id by section next day.
3. Owner: run «Agoda data» workflow by hand (F6 fix).
4. Owner decisions: F2 visa wording (§10.3), F3 flights source — send the Wego
   and KAYAK drafts (`docs/SUPPLIER_RESEARCH.md`) before any paid plan.
5. Claude next session (Opus): §9 R1 (F16, F11, F17, F18); then CSP
   report-only (§10.3 draft) with a report endpoint in edge-guard ROUTES.

## 12. Resume

`git switch claude/professional-audit` → `npm run check` → §11.
Live audit scripts used: Playwright snippets (crawl, link check, journeys) —
re-create from §3 descriptions; screenshots in `.playwright-mcp/` (ignored).

**5 Dec, VERIFIED locally (Playwright):** budget caption fix in `PlannerFields.tsx` (flat
BudgetInput: currency box absolute, caption row = caption height). Local
Playwright could not reach the form (opened by the bottom «احجز» button, not
/ar#plan). FIRST next session: open the form at 360/390 AR/EN, compare
caption tops of «الميزانية» vs «العودة» (must be equal), tap the currency box,
screenshot; then add this check to the layout gate.

**FIRST in the next session (owner approved 5 Dec, before any feature):**
(1) verify the budget caption fix (above); (2) `.claude/launch.json` for the
dev server; (3) `docs/VERIFY.md`: how to open every page/form (the booking
form = bottom «احجز» button) and what to measure; (4) e2e layout gate:
caption tops equal per row, no sideways scroll, no overlap, 0 console
errors, no unpriced exit — 360/390/desktop, AR/EN, release fails otherwise;
(5) CLAUDE.md rule: never «done» without a measurement or screenshot; say
«not tested» plainly. Then hotels (a)–(b) and رفيق السفر in parallel.
  Result: caption tops equal — AR 390 «المسافرون والدرجة» 1023.6 = «الميزانية» 1023.6; AR 360 1033.0 = 1033.0; EN 390 «Travellers & cabin» 1079.3 = «Budget» 1079.3; currency box tapped → USD; no sideways scroll. Not yet on staging/production (needs merge).

**Critical fix 1 — hotel sellers disappearing (8 Dec, 45d3108, branch only).**
Causes found on sfrtna.com: (1) the page's Agoda id was never used — Google
names hotels otherwise (Lafif Al-Khaldia = «LVIV Hotel 7»), the name match
failed, agodaId=null → no Agoda offer on some dates; (2) Agoda twins (Araek
Taiba 74517244 priced, 31470589 not) — the wrong twin was asked; (3) a
hotel's first lookup answered with its list row (0–1 sites) instead of its
page (Araek: 0 sites, then 4 on the next search). Fixed: `ag=` sent on both
paths and trusted within 350 m (`agodaIdAt`), every twin asked
(`matchAgodaRows` ids → `pricedListing`, `agodaRatesMany`), list-row answer
removed (dataforseo `one`). Unit tests `src/lib/agodaPick.test.ts` (9, real
tile rows); 53/53 unit, tsc, eslint clean. Staging deployed (Release #690);
LIVE CHECK BLOCKED: `scripts/hotel-supply-probe.mjs` (Hotel probe #8) got no
answer at all on staging — sfrtna-staging has no DATAFORSEO_LOGIN /
DATAFORSEO_PASSWORD / AGODA_API_KEY_2 (owner sets them, then re-run Hotel
probe on this branch). Extra cost: one DataForSEO hotel page per first-time
hotel lookup (was answered from the list row).
**8 Dec — staging LIVE probe (Hotel probe #10, keys set by owner, 10–13 Jan
2027 + halves):** Araek Taiba FIXED — first lookup 5/5/7 sites, Agoda on all
three (was 0 then 4). Shaza Regency (name only, no Agoda place) 10–11 = 11
sites, 10–13 and 11–13 = NOTHING → name path still loses the hotel by date.
Lafif Al-Khaldia (ag+near, empty staging cache) = nothing on all three:
Google's listing («LVIV Hotel 7», 15 m away) is not found by name nor by the
depth-18 point search; production works only because its token is cached.
And when Google finds no hotel the route returns null, so Agoda's own price
is not shown either. NEXT (root): (1) result never empty when Agoda prices
the hotel; (2) Google id by place robust (wider point search) and the name
path through the same place rule; (3) a transient failure must not be kept a
day as «missing» (dfs-place0). Note: checks spend only with x-sfrtna-spend:1.
**8 Dec — critical fix 1 second round (a9e8665, staging Release #691,
Hotel probe #11, 13–16 Jan 2027 + halves):** Lafif Al-Khaldia now FOUND
(Google «LVIV Hotel 7», point depth 54): 8 / 8 / 7 sites, Agoda on all
(577–581). Araek Taiba 5 / 4 / 4 sites, Agoda on all. Shaza Regency (by
place, as the page asks) 14–16 = 12 sites incl. Agoda; 13–16 and 13–14 = the
hotel with NO seller — Google's page AND Agoda's API both had nothing for
the night of 13 Jan (run #10: nights 11–12 Jan the same) → sold-out nights,
not a lost seller (not checked on agoda.com by eye). By name only: same
pattern. Probe spend < $2 of DataForSEO. Production unchanged until merge.
**8 Dec — phone check (Hotel probe #15, staging Release #696 = 2ae42e2,
390 px AR, 15–18 Jan 2027; shots: branch `hotel-shots`, log.txt):** searched
hotel → card tapped on its text side → hotel page. Lafif «أسعار حية من 8
مواقع» (Google «LVIV Hotel 7»); Araek «من 4 مواقع» (cheapest Agoda 3,135 SAR
taxed); Shaza 11 sites named on the page. No sideways scroll, 0 page errors,
list ready in 2–4 s, page in 4 s. **Problem 7 FIXED (2ae42e2):** the card's
whole-card link lay under its content (HotelList.tsx), so only photo/name/
button opened the hotel; content now passes taps through. Before the fix the
same tap timed out (#13). Not on production until merge.
**8 Dec — MERGED and LIVE (owner «ادمج وانشر»):** merge 9d2dadd → Release
#697 held at «Search pages on staging»: the e2e smoke token makes every
flight source read its cache only (isOwnCheck), so staging always showed the
recovery panel and the 5 Dec rule called it a provider failure (not missing
keys). Owner chose: gate spends nothing + daily real search. 70ab326:
/api/flight-fallback adds `x-sfr-check: cache-only` to an empty answer of an
own page check (visitors unchanged; tested on next dev: visitor 204 without
it, own check 204 + it, wrong token without it, spend → JSON); e2e passes the
recovery panel ONLY when every price answer said cache-only; monitor.mjs
«flight-prices» = one spending RUH→IST search a day on production, mail at
once on failure. Release #698 green to production; monitor 08:24 UTC: 46
priced flights, cheapest 459 SAR (via SerpApi — Scrapingdog gave nothing on
that run). **Live check sfrtna.com (390 px, 15–18 Jan 2027) found a WRONG
HOTEL:** «Shaza Regency Plaza Al Madinah» opened Google's «Madinah Hilton»
(210 m away; distinct hotels per OTA listings) — so the Shaza results of
probes #11/#15 above were Hilton's. Root: «madinah» counted as a name word
(agodaPick twin rule took Shaza as Hilton's twin, its priced listing became
Hilton's agodaId; sameHotel accepted ≤ 350 m by place alone). cbca341:
place words measured per Agoda tile (≥ 2% and ≥ 10 names), sameHotel 120 m
+ city/country/common words skipped, cache keys dfs-ag2g2 / dfs-place2 (old
30-day pairs dropped); tests on the real 24_39 tile. Release #700 live,
re-checked: Shaza → its own page (King Faisal Rd), 7 sites; Lafif 10 sites;
Araek 4 sites incl. Agoda; card tap opens each; no sideways scroll, 0 page
errors. First open after the key change took 13–30 s (ids re-learnt once).
