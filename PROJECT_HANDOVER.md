# Sfrtna (سفرتنا) — Project Handover to Claude Code

Written 4 Dec 2026 (Asia/Riyadh) at the owner's request, when development
moved from the claude.ai cloud session to Claude Code. **This file adds no
code change.** It only describes the state of the repository at commit
`c9bf7c9` on `main`.

## Evidence labels used in this file

- **[VERIFIED]**: checked in the 4 Dec session with a command, test, workflow
  result or live check. The method is named.
- **[RECORDED]**: written in the project's own notes (`docs/START_HERE.md`,
  `docs/PROJECT_NOTES.md`, `docs/TEST_PLAN.md`, `docs/PARTNERS.md`,
  `docs/INBOX.md`) by earlier sessions, but **not re-checked for this
  handover**. Treat these as probable, not proven.
- **[UNVERIFIED]**: a claim or assumption that nobody has tested, or that
  depends on the owner or a third party.

---

## 0. Where everything is (start here)

| Item | Value | Label |
|---|---|---|
| GitHub repository | `https://github.com/hsnalmajed/Sfrtna`, **public**, default branch `main` | [VERIFIED] GitHub API |
| Branch with live code | `main`; every push to `main` deploys production in about 5 min (`release.yml`) | [VERIFIED] workflow triggers |
| Latest commit (current version) | `c9bf7c9` "Travellers sheet: taps inside no longer close it; cabin reaches every flight source; one hotel-out error" | [VERIFIED] `git log` |
| Uncommitted changes | **None**: working tree clean, local `main` = `origin/main` (0 ahead, 0 behind) | [VERIFIED] `git status`, `git rev-list` |
| This handover file | On branch **`handover`** only (not merged to `main`, so no deploy) | [VERIFIED] |
| Old working folder | `/home/claude/sfrtna`, inside the temporary claude.ai cloud container. It is **not on the owner's computer** and disappears with that session. GitHub is the only lasting copy. | [VERIFIED] |
| Production site | `https://sfrtna.com` (Cloudflare Workers, worker name `sfrtna`) | [RECORDED] |
| Check host | `https://sfrtna.almajedhsn.workers.dev` (CI checks use it with `SMOKE_TOKEN`) | [RECORDED] |
| package name / version | `itravel` 0.1.0 (the name is historical) | [VERIFIED] package.json |

### How to open the project in Claude Code (owner's computer)

```bash
git clone https://github.com/hsnalmajed/Sfrtna.git sfrtna
cd sfrtna
git fetch origin handover
git checkout main                              # the live code
git show origin/handover:PROJECT_HANDOVER.md > PROJECT_HANDOVER.md   # read-only copy, or merge the branch
npm ci
npx next typegen        # once per clone
npx tsc --noEmit        # must be clean
npm run dev             # local site on http://localhost:3000/ar
claude                  # start Claude Code in this folder
```

`CLAUDE.md` auto-loads `AGENTS.md` and `docs/START_HERE.md`. Read those two
first, then this file. Open `docs/PROJECT_NOTES.md` (≈125 KB) **only by
section**, using grep on a heading.

**Local secrets:** the app needs runtime variables that are **not in git**:
Cloudflare Runtime secrets/vars plus GitHub Actions secrets. To run partner
features locally, create `.dev.vars` / `.env.local` with your own values. See
§6 for the variable **names**. Never commit them. Without keys, the site runs
but partner prices are empty.

---

## 1. Vision, objectives, business model [RECORDED]

- **What it is:** an Arabic-first (Arabic + English) **travel guide and price
  comparison**:
  - flights, hotels, flight+hotel;
  - "suggest me a destination" trip planning, including multi-country routes;
  - city guides, best-season data, activities, and trip services (eSIM,
    transfers, cars, insurance).
- **Not a booking site.** Sfrtna never sells tickets or takes payment. Each
  "book/choose" button sends the traveller to the partner's own site. This
  matters for Apple 5.1.1(ix) and 3.1.1.
- **Revenue:** partner commission only, from affiliate links. **No ads, ever**
  (site and apps).
- **Ambition (owner, firm):** be better than booking on the partners'
  own sites:
  - every hotel, flight, activity and service that exists for the search;
  - every price live;
  - no "top N" caps;
  - the most sellers per item;
  - prices never higher than the market.
- **Audience:** Saudi / Gulf travellers first; currency SAR by default.

## 2. Owner's approved rules and decisions (binding) [RECORDED]

These are the full rules in `docs/START_HERE.md` ("Owner's standing rules").
The most important:

1. **Prices:**
   - every price = the partner's **live** price, or no number;
   - no "from/يبدأ من", no estimates, no cached fares shown as prices.
2. **Everything, priced (3 Dec):**
   - show every hotel, flight, activity and company, with or without
     commission;
   - commission decides only which link a button uses, never whether
     something is shown;
   - an unpriced result is a gap to fix, not a reason to drop it.
3. **Direct first (28 Nov):**
   - connect to each company directly (own affiliate programme + its
     data/API);
   - networks only when direct is impossible;
   - with several programmes, route to the one that pays most and fall back
     to the next. Register: `docs/PARTNERS.md`.
4. **Apple check before every change:** the iOS app loads sfrtna.com, so
   every site change ships into the approved app. Check App Store Review
   Guidelines 5.1.1(ix), 5.1.2 (ATT: partner prices only after "Allow"),
   3.1.1, 4.2 and 2.3 **before** building.
5. **Security and data:**
   - no secrets in code or chat;
   - never name data sources or tools to visitors;
   - every new `/api` route must be added to `ROUTES` in `edge-guard.js`
     (`scripts/check-guard.mjs` fails the build otherwise).
6. **Never delete a file** unless the owner asks.
7. **PayPal is locked:** never a payout method.
8. **Before "done":**
   - `npx tsc --noEmit`;
   - `npx eslint <files> --max-warnings=0`;
   - a live check (Site check / ux-audit).
9. **Commits:** author `Claude <noreply@anthropic.com>` + Co-Authored-By
   trailer. A push to `main` deploys.
10. **Communication:**
    - Arabic, short, a decision instead of a list of proposals;
    - owner steps one per message, with English button names on their own
      line in bold.
11. **Owner 4 Dec (this transition):**
    - don't push to `main` without the owner's approval in the new setup;
    - professional QA before claiming anything works.

Recent product decisions [RECORDED]:
- **Hotels:**
  - the every-site list leads; Agoda's priced hotels are merged into the
    same list, cheapest first;
  - a toggle shows the price for the whole stay or per night;
  - pre-filling Google hotel ids is **not now** (on-demand ≈ $0.08 per new
    hotel; switch when more than ~375 new hotels/month, weekly report row
    «فنادق جديدة بحث عنها العملاء»).
- **Search forms v2** (Wego-style) **approved and on for all** (4 Dec):
  - one form with a «اقترح لي وجهة» switch;
  - travellers + cabin bottom sheet;
  - «التفضيلات» fold;
  - hotel «اقترح لي فندق» switch.
  - The old layout is still in code behind `?form=1`; delete it once the
    owner rates the new one.
- **Several-countries suggestion:**
  - the number of countries is derived from the nights (`floor(nights/3)`,
    2–4, the user may lower it);
  - every hop is ≤ 2,500 km;
  - nights are weighted by city size;
  - flight+hotel prices an Agoda hotel per stop against the hotel budget.
- **Wording:** keep «الحجز/احجز» on the site (Apple approved it).

## 3. Architecture and stack

| Layer | Detail | Label |
|---|---|---|
| Framework | Next.js **16.3.1** (App Router; read `node_modules/next/dist/docs/` before new APIs, as it differs from older Next), React 19.2.8, TypeScript 5, Tailwind 4 | [VERIFIED] package.json |
| Hosting | Cloudflare **Workers (Paid plan)** via `@opennextjs/cloudflare` ^1.20; `wrangler.jsonc` (rate-limit bindings API_LIMIT 120/min, API_LIMIT_HEAVY 20/min; Durable Objects `HereQuota`, `Accounts`) | [VERIFIED] files |
| Edge protection | `edge-guard.js` (route whitelist, bot refusal on `/api/go/*` exits, prefetch → 204), `edge-worker.js` | [RECORDED] |
| Cache | `src/lib/edgeCache.ts` `cachedJson(key, ttl, loader)`; null results are not cached | [RECORDED] |
| Big data | Served as static ASSETS under `public/data/*`, **never imported into Worker code** (JSON > ~1 MB → error 1102; `check-bundle-json.mjs`). Agoda bundles (≈1.27 M hotels, ~55k files) come from GitHub releases `agoda-data` / `agoda-world`, unpacked by `release.yml`, not in git | [RECORDED] |
| Build gates | `prebuild`: check-guard, check-client-words (no source names to visitors), check-bundle-json, check-rails | [VERIFIED] package.json |
| i18n | `src/lib/dict/ar.ts`, `en.ts`; routes `/[locale]/…` | [VERIFIED] |
| Mobile apps | Capacitor shells loading sfrtna.com: `mobile/android` (`com.sfrtna.app`, `android.yml`), `mobile/ios` (`ios.yml`, `ios-store.yml` uploads to App Store Connect) | [RECORDED] |
| CI | 48 GitHub workflows (data builds, photo pipelines, checks, reports, app builds). `gh` in the old cloud session had REST only (no GraphQL) | [VERIFIED] count |

Key source areas:
- **Search forms:** `src/components/TripPlanner.tsx`, `HotelPlanner.tsx`,
  `SearchV2.tsx`, `TravelersPicker.tsx`, `src/lib/formV2.ts`.
- **Results pages:** `src/app/[locale]/results`, `hotel-results`,
  `discover-results`.
- **Providers:** `src/lib/providers/*`; route engine
  `src/lib/routeSuggest.ts`.

## 4. Environments

- **Production:** sfrtna.com plus workers.dev; deploy = push to `main` →
  `release.yml` (last release **success** 4 Dec 13:23 UTC) [VERIFIED].
- **No staging site.** Previews are the `?form=` flags or local `next dev`
  [RECORDED].
- **Apps:**
  - iOS 1.0 approved 28 Nov; 1.0.1 submitted 29 Nov;
  - 1.0.2 build 68 uploaded, **owner must submit it for review**;
  - Android: closed testing since 23 Nov, **apply for production on 7 Dec**.
  - [RECORDED] (store status not re-checked).

## 5. Features and their real status

| Feature | Status | Label |
|---|---|---|
| Flight search (TP/Aviasales widget + fallbacks) | Works, **but Aviasales lacks Riyadh (RUH)**. Fallback chain: Scrapingdog→Skyscanner (all sellers, cap 28/day), Scrapingdog→Google Flights, SerpApi Google Flights. Results take ~38–48 s | [RECORDED] |
| Cabin class in fallback flights | Fixed in `c9bf7c9` (was always economy) | [VERIFIED] code + tsc/eslint; **live fares by cabin not yet observed** |
| Travellers/cabin sheet (+/−, cabin) | Fixed in `c9bf7c9` (taps closed the sheet) | [VERIFIED] local Playwright; **live tap not verified** (Chrome tab did not hydrate) → owner phone check pending |
| Form → results parameters (flights known/oneway/first, suggest multi-country, hotels named/suggest, combo oneway/multicity) | Correct parameters reach results | [VERIFIED] local Playwright, 4 Dec |
| Hotel results: one list, Agoda + Google every-site, prefs (stars, rooms, budget, place kind, amenities, rating, free cancel, near/nearTo) | Built; prefs read by `readHotelPrefs`/HotelList | [VERIFIED] code read; [RECORDED] live behaviour |
| Searched hotel by name (place match, 30-day cache) | Built; first search ~15–50 s, then fast. Timing of a never-searched hotel live **not measured** | [RECORDED] / [UNVERIFIED] |
| Agoda: affiliate CID 1976542, Lite API rates, 1.27 M hotel catalogue | Live. API gives no rate for ~28% of what agoda.com sells; on-site coupons are missing | [RECORDED] |
| Suggest destination / several countries (2–4 stops, hotel per stop) | Built; route-probe gives 24 routes in every case (last run success 4 Dec) | [VERIFIED] workflow result; quality [RECORDED] |
| City pages (679 cities), seasons, guides, photos with credits | Live; nature photos for ~470 cities still to collect and eye-check | [RECORDED] |
| Activities (Viator up to 500 per city, Klook direct, GYG) | Viator priced; Klook/GYG **unpriced** (need data APIs) | [RECORDED] |
| Services (eSIM, cars, transfers, insurance, luggage) | Links only; Viator transfers priced; the rest **unpriced** | [RECORDED] |
| Exit links `/api/go/*` (Agoda, Trip.com, Klook, Kiwi via TP, Expedia) | Carry our affiliate ids; robot clicks refused; landing in `?l=` base64 | [RECORDED] |
| Accounts / «رحلتي» / Google sign-in | Exists | [RECORDED], not re-tested |
| Weekly / status / health reports by email (Resend) | Running (Status report success 4 Dec) | [VERIFIED] workflow result |

## 6. Suppliers, partners, APIs (names only, no values)

The full register is `docs/PARTNERS.md`. Status [RECORDED]:
- **Active affiliate:**
  - Agoda (direct);
  - Trip.com (Allianceid/SID);
  - Klook (direct, aid in code);
  - Travelpayouts (Aviasales, Kiwi, eSIM brands…);
  - Stay22;
  - Viator;
  - GetYourGuide (via TP).
- **Data sources:**
  - DataForSEO (Google Hotels, prepaid balance);
  - Scrapingdog (Skyscanner and Google Flights; free credits reset 1 Jan;
    **key should be rotated**);
  - SerpApi (free tier, renews 6 Dec);
  - Agoda Lite API;
  - Viator API;
  - HERE;
  - Pexels / Unsplash (Demo 50/h) / Wikimedia Commons;
  - OpenStreetMap / Overpass;
  - ERA5 / WMO climate;
  - Gemini / OpenAI / Anthropic (text generation).
- **Applied or waiting (owner actions):**
  - Skyscanner (refused until >100k monthly visits);
  - Wego affiliates;
  - KAYAK search API;
  - Awin (eDreams/Mytrip/Gotogate);
  - Admitad (flynas);
  - Booking.com Affiliate + Demand API;
  - Airalo, DiscoverCars, Klook and GYG data APIs;
  - RateHawk, Hotelbeds;
  - Trip.com data API.

Environment variable / secret **names** used by code and workflows (values
live in Cloudflare Runtime vars/secrets and GitHub Actions secrets, never in
git) [VERIFIED by grep]:

- **Partners and data:**
  - `AGODA_API_KEY(_2,_3)`, `AGODA_HOTEL_FILE_URL`;
  - `DATAFORSEO_LOGIN/PASSWORD`, `SCRAPINGDOG_KEY`, `SERPAPI_KEY`,
    `FLIGHTAPI_KEY`;
  - `VIATOR_API_KEY`, `VIATOR_ENV`;
  - `TRAVELPAYOUTS_TOKEN`, `NEXT_PUBLIC_TRAVELPAYOUTS_MARKER`;
  - `HERE_API_KEY`, `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`;
  - `GEMINI_API_KEY/MODEL`, `OPENAI_API_KEY/MODEL`, `ANTHROPIC_API_KEY/MODEL`.
- **Mail and sign-in:** `RESEND_API_KEY`, `EMAIL_FROM`, `GOOGLE_CLIENT_ID`.
- **Deploy and CI:** `CLOUDFLARE_ACCOUNT_ID/API_TOKEN` (also `CF_*`),
  `SMOKE_TOKEN`.
- **Apple:** `APPLE_*`, `ASC_*`.
- **Android:** `SFRTNA_UPLOAD_KEYSTORE_BASE64`, `SFRTNA_KEY*`.
- **Caps and switches:** `KLOOK_DIRECT`, `SKYSCANNER_DAILY`,
  `SKYSCANNER_MERGE_DAILY`, `RESEND_DAILY_BUDGET`, `TRIP_MAIL_DAILY_CAP`.

## 7. Known technical and functional problems

- **Flights:** [RECORDED]
  - the primary source (Aviasales) lacks RUH;
  - fallback is slow (~40 s) and capped (Skyscanner 28 calls/day).
  - Owner decision pending: Scrapingdog paid plan ($40/month recommended) or
    another live source (Wego / Kiwi Tequila / Duffel).
- **Hotels:**
  - the Google every-site list takes 30–40 s (DataForSEO);
  - some hotels are sold only on Booking (e.g. Lafif Al-Salam 17–20 Dec),
    so there is no price without the Booking Demand API;
  - Agoda API is missing about 28% of rates.
  - [RECORDED]
- **`Agoda data` workflow FAILED on 4 Dec 03:14 UTC:** not investigated yet
  [VERIFIED failure, cause unknown].
- **Multi-country routes from Riyadh:** the first and last flights are often
  "unpriced" (live search on tap) [RECORDED].
- **Repository is public:** confirm no secret was ever committed. A full
  history secret scan (e.g. gitleaks) has **not been run** [UNVERIFIED].
- **The Scrapingdog key** should be regenerated (it was used in tests) — owner
  action [RECORDED].

## 8. Design / customer-experience deficiencies

- **Owner complaints (4 Dec):** [RECORDED]
  - features "shipped broken" (the travellers sheet);
  - first redesign "too long";
  - «اقترح لي فندق» was removed by mistake (restored).
- **Missing prices** for activities (Klook/GYG), eSIM, cars and luggage:
  pages show buttons only [RECORDED].
- **Long waits** for flight and hotel results with little feedback
  [RECORDED].
- **Sideways page movement on phones:** fixed in CSS 3 Dec, not phone-checked
  [UNVERIFIED].
- **Owner phone checks still waiting:** «خريطتي», Booking-style hotels, home
  hero, plan map [RECORDED].

## 9. Previous unsuccessful solutions and recurring mistakes (learn from these)

1. **Declaring "done" without testing the real interaction:**
   - the portal sheet's outside-click handler closed on every inside tap;
   - typecheck and lint passed, but nobody tapped + / −;
   - **rule:** run Playwright on every changed control (tap, type, submit)
     on a mobile viewport before pushing.
2. **Removing features while redesigning** («اقترح لي فندق»); and the combo
   flight+hotel lacked one-way and multi-city routes.
   - **Rule:** list every field and option of the old form and check each
     one exists in the new form.
3. **Relying on middlemen first** (Aviasales) led to the Riyadh gap
   (owner: "a failure, not a detail").
4. **Showing only one partner's hotels** (Agoda-only list, 29 Nov), then
   reversed on 2 Dec.
5. **Only the first 30 hotels priced:** hidden cheap hotels, e.g. Lafif
   (fixed 3 Dec).
6. **Render loop** (`new []` each render, then onShown, then setState):
   the app froze on 3 Dec.
7. **Stay22 LinkSwap rewrote our Agoda links** with their CID. Fixed by
   encoding landings in `?l=`.
8. **Empty `?ages=` read as child age 0:** every search with children failed
   on Skyscanner.
9. **Token waste:** loading the 125 KB notes into every message delayed the
   project by about a month. Keep START_HERE short.
10. **Results ignoring an input:** the cabin was not sent to the fallback
    sources until `c9bf7c9`.
    - **Rule:** for every form field, trace it from the URL to every
      provider request and every cache key.

## 10. Pending tasks (ordered)

**Owner actions:**
1. Phone check of the travellers sheet (+/−, cabin) after `c9bf7c9`.
2. Submit iOS 1.0.2 (build 68) for review.
3. Google Play «Apply for production» on 7 Dec.
4. Decide on the flights source: Scrapingdog Lite $40/month or another.
5. Sign-ups and applications:
   - KAYAK affiliate + Search API;
   - Awin (eDreams/Mytrip/Gotogate/Kiwi);
   - Admitad (flynas);
   - Booking.com Affiliate + Demand API;
   - data APIs: Airalo, DiscoverCars, Klook, GYG;
   - Agoda support questions (`docs/INBOX.md` «For the mail chat 3 Dec»).
6. Rotate the Scrapingdog key → Cloudflare Runtime secret.

**Engineering (Claude Code):**
1. Verify live:
   - the travellers sheet;
   - a Business-cabin search shows business fares;
   - a never-searched hotel's time-to-card (Lafif Al-Aridh 12–14 Dec).
2. Investigate the `Agoda data` workflow failure (4 Dec).
3. FULL SUPPLY step 2: every product of current partners:
   - Agoda flights/activities;
   - Trip.com trains/cars/transfers/tours;
   - Klook;
   - TP brands.
   Record them in PARTNERS.md and wire each into its section.
4. FULL SUPPLY step 3: flights with every seller for all visitors, compared
   with Skyscanner/Wego.
5. FULL SUPPLY step 4: one priced activities list (Klook+GYG+Viator+Trip.com).
6. Several-countries suggestion:
   - live fare per shown route (not the month's cheapest);
   - hotel price per city in the route total.
7. Speed up the hotel every-site list (30–40 s).
8. Finish the traveller walk-through: city page, plan, account, each partner
   button keeps our tag.
9. Photos:
   - nature photos for ~470 cities (`gallery-nature.yml`, then eye-check);
   - Unsplash eye-check batches.
10. Remove the old form layout (`?form=1`) once the owner rates the new one.
11. Agoda cities wave 2 (GB 122, IT 221), then the rest of `gap.tsv`.
12. Run a git-history secret scan (the repo is public).
13. Travel insurance (owner, 4 Dec): keep the current rule (no insurance
    comparison for Saudi residents; partner link only, see `CLAUDE.md`).
    In the audit, check where insurance appears on the site and in the apps,
    the Saudi regulatory requirements (insurance regulator, from official
    sources), and propose compliant improvements for the owner to decide.

## 11. Commercial objectives / monetization opportunities [RECORDED]

- **Commission per partner**, with the best-paying programme per company and
  fallback. Rates and conditions are in `docs/PARTNERS.md`.
- **Unused revenue:**
  - partners' other products (Agoda flights/activities, Trip.com
    trains/cars/transfers/tours);
  - airline and OTA sellers without routing (Almosafer, Rehlat, Wingie: ask
    directly; Mytrip/Gotogate: Awin; flynas: Admitad);
  - cars, eSIM and insurance with prices.
- **Growth gates:**
  - Skyscanner API needs >100k monthly visits;
  - Unsplash Production after launch;
  - Booking Demand API needs an accepted Booking affiliate.
- **Payouts:** see PARTNERS.md «Payout identity». **No PayPal.**

## 12. Testing status

- **Last results [VERIFIED, GitHub Actions, 4 Dec unless noted]:**
  - success: Release, Site check, Route probe, Monitor, Status report,
    Gallery Unsplash, Places, Agoda world;
  - success on 3 Dec: UX audit, Mobile taps;
  - **FAILURE: Agoda data.**
- **Local Playwright form tests (4 Dec) [VERIFIED]:**
  - flights round trip (pax, ages, infants, budget, direct, cabin);
  - flights one-way first class;
  - suggest multi-country with and without budget;
  - hotels named, by city, suggest (with city, budget, free cancel);
  - combo one-way (error once, then success);
  - combo multicity;
  - travellers sheet stays open and updates.
- **Not tested / unknown:**
  - live phone taps of the new sheet;
  - fares actually changing by cabin;
  - Android/iOS app behaviour after the latest site changes;
  - accounts / sign-in flows;
  - a full regression across all 679 city pages (only sampled by ux-audit);
  - performance budgets (only `mobile-speed.yml` exists; last result not
    checked).
- **How to check:**
  - local: `npx tsc --noEmit`, `npx eslint <files> --max-warnings=0`,
    `npm run test:seasons`;
  - CI: dispatch `smoke.yml` (Site check), `ux-audit.yml`,
    `mobile-taps.yml` or `route-probe.yml` with
    `gh api -X POST repos/hsnalmajed/Sfrtna/actions/workflows/<file>.yml/dispatches -f ref=main`.
  - Test plans and counts vs partner sites: `docs/TEST_PLAN.md`.

## 13. Document map

| File | Use |
|---|---|
| `docs/START_HERE.md` | Short current state + rules (auto-loaded) |
| `docs/PROJECT_NOTES.md` | Full history by section (grep, never read whole) |
| `docs/PARTNERS.md` | Partner/programme register, rates, payout identity |
| `docs/INBOX.md` | Partner mail threads, items for the build/mail chats |
| `docs/TEST_PLAN.md` | Release checks, counts vs partners |
| `docs/PLAY_STORE.md`, `docs/app-store/`, `docs/play-store/` | Store listings and assets |
| `docs/AUDIT_2026-11-17.md`, `docs/HANDOFF_NEW_CHAT.md` | Older audit and hand-off (historical) |
