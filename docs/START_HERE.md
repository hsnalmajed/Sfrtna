# Sfrtna — START HERE (short, loaded every turn)

Keep this file SHORT (target < 150 lines, < 12 KB). It is imported by
CLAUDE.md, so every line here is paid for on every single message.
Full history = `docs/PROJECT_NOTES.md` (≈125 KB, NOT auto-loaded): open only
the section a task needs, with Grep on a heading or keyword, never whole.

## Token plan (owner, 3 Nov 2026 — "token use delayed the project a month")

Root cause found 3 Nov: CLAUDE.md imported the whole PROJECT_NOTES.md
(≈50k tokens) into EVERY message of EVERY conversation, before any work.
Rules from now on:
1. **This file is the only auto-loaded note.** New facts go to
   PROJECT_NOTES.md (archive, by section); only the current state and the
   next step go here. Replace old hand-offs here, never stack them.
2. **One conversation = one section.** When a section closes (or the chat
   gets long: ~40 tool calls / many big outputs), Claude updates the
   hand-off below, pushes, and tells the owner to open a new chat.
3. **Opening message for a new chat (owner copies it):**
   `أكمل مشروع سفرتنا: اربط hsnalmajed/Sfrtna واستنسخه، واقرأ docs/START_HERE.md فقط، وابدأ من "الخطوة التالية".`
   (No need to ask Claude to read PROJECT_NOTES.md in full.)
4. **Claude's working habits:** Grep/Read with offset instead of whole
   files; pipe command output through `tail`/`grep`/`head`; read GitHub
   workflow results as annotations or report branches, not full logs; wait
   for workflows with one sleeping loop, not repeated polls; no browser
   screenshots unless needed (ask the owner for a phone screenshot); batch
   fixes, one test round, one report.
5. **Owner's habits that save tokens:** one clear request per message;
   paste only the relevant lines of an email/error (not the whole mail);
   one screenshot of the exact screen, not several; say «تم» for owner
   steps (no need to re-explain).
6. **Model choice (owner picks in the model menu before sending):** Claude
   ends every hand-off with the recommended model for the next chat:
   - **Sonnet 5.5** — owner step-by-step guidance (store consoles, partner
     dashboards, settings), small text/style fixes, answering questions,
     running/reading the routine checks.
   - **Opus 5.5** — root-cause debugging, multi-file features, data
     pipelines, anything where a wrong fix breaks other pages.
   - Haiku 5.5 — not for this project's code (too risky); fine for a
     one-line question.

## Two kinds of chats (owner 18 Nov)
- **Mail chat** (partners, stores, tickets): reads `docs/INBOX.md` only —
  opening: `محادثة بريد سفرتنا: اربط hsnalmajed/Sfrtna واستنسخه، واقرأ docs/INBOX.md فقط، ثم انتظر رسالتي.` (Sonnet).
- **Build chat** (improvements, additions, fixes): the opening message above,
  starts from «الخطوة التالية» (Opus). It does not handle mail; mail that
  needs code arrives via INBOX «For the build chat».

## Owner's standing rules (must follow)

- Always reply in **Arabic**. Act as developer, reviewer, CX expert, designer.
- **Owner 25 Nov: SHORT, useful replies** — long text distracts. A clear
  decision, not a list of proposals, when he asks for a root solution.
- Owner steps: ONE step per message; every English word to click/type on its
  own line, **bold**; never chain screens with arrows; never mix English
  button names inside an Arabic sentence. Wait for «تم».
- Every price = the partner's live price, or no number. No «يبدأ من», no
  estimates, no cached fares presented as prices.
- Never fewer options or a wrong price than the market; compare counts and
  prices with the source before release (write both in docs/TEST_PLAN.md).
- No invented data, no Wikipedia text, no secrets/keys in code or chat; never
  delete a file unless the owner asks. Secrets = Cloudflare Runtime vars /
  GitHub secrets. Never name data sources/tools to visitors.
- **EVERYTHING, PRICED (owner 3 Dec 00:07, firm, overrides any older
  limit):** every hotel, flight, activity and service that exists for the
  search — no cap on count («even 100 million»), no page limit that hides
  results, no «top N». Every company, WITH OR WITHOUT commission, appears
  with its live price. Commission only decides which link a button uses,
  never whether something is shown. A result without a price is a gap to
  fix, never a reason to drop it.
- No ads, ever (site and apps). Income = partner commission only.
- **Commission check (owner 8 Nov 10:45, corrected):** show EVERY company
  we can link to, with or without commission, and keep showing its live
  price when we have one. For each, check if it pays commission (own
  programme or any network): yes → route its button through that
  programme; no → keep it as it is (link + price). A company on several
  networks → connect them all, route to the one that pays most, fall back
  to the next if one fails (down, empty, error). Never hide a company
  for paying nothing. **Register: `docs/PARTNERS.md`** — each supplier's
  programme, rate, conditions to join, whether we meet them, status. Not
  met yet → note what is missing, apply once met. Update it with every
  partner change.
- **DIRECT FIRST (owner 28 Nov, firm):** for flights, hotels, prices and every service, study the market site by site and connect to each company DIRECTLY (own affiliate programme + its data/API for results and prices in our site). A middleman network only when a direct link is impossible. Direct = more value, safety, trust, and no gaps like Aviasales missing Riyadh. Relying on middlemen first was a failure, not a detail.
- **APPLE CHECK BEFORE EVERY CHANGE (owner 29 Nov; iOS 1.0 APPROVED 28 Nov):** the iOS app loads sfrtna.com, so every site change ships into the approved app. Before building ANY feature, check it against the App Store Review Guidelines (esp. 5.1.1(ix) regulated air travel: we are a guide/price comparison, never sell or book tickets in-app; 5.1.2 ATT: partner prices only after Allow; 3.1.1 no in-app digital payments; 4.2 real value, not a bare web wrapper; 2.3 accurate metadata). Tell the owner «يوافق» or «يخالف + why + safe alternative» BEFORE coding; a violating feature is not built. Native changes (icon, name, permissions, plugins) need a new build + review.
- **Airlines and ticket sites (owner 9 Nov):** direct link to the company
  first; then any commission route, only if trusted. A site that won't open
  or shows a bot check in Chrome → try another browser, then the owner's
  normal browser. Every trusted airline or ticket site gets linked with its
  price, commission or not.
- Protect data from scraping in every feature: any new /api route must be
  added to `ROUTES` in `edge-guard.js` (else 404; `check-guard.mjs` fails the
  build on mismatch).
- Before "done": `npx next typegen` (once per clone) → `npx tsc --noEmit` →
  `npx eslint <files> --max-warnings=0` → check live (Site check / ux-audit).
- Commits: author `Claude <noreply@anthropic.com>`, trailers
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` + the session
  line given by the session. Push to `main` deploys in ~5 min. Push rejected
  → tell the owner and stop.
- One section at a time to 100%; collect all issues, fix together, re-test,
  then report. Ask the owner only business decisions.

## Stack essentials

Next.js 16 (read `node_modules/next/dist/docs/` before new APIs) on
Cloudflare Workers via opennext, **Workers Paid** since 27 Oct. Edge cache
`src/lib/edgeCache.ts`. Big data files are served through ASSETS
(`public/data/*`), **never imported into Worker code** (JSON > ~1 MB → 1102
outage; `check-bundle-json.mjs`). Container can't reach sfrtna.com: checks run
on GitHub against `sfrtna.almajedhsn.workers.dev` with `SMOKE_TOKEN`.
`gh` works through the REST API only (`gh api …`; GraphQL is blocked), e.g.
dispatch: `gh api -X POST repos/hsnalmajed/sfrtna/actions/workflows/<f>.yml/dispatches -f ref=main`.
Checks: `smoke.yml` (Site check: check + pages/e2e), `ux-audit.yml`
(→ branch `ux-audit-results`), `mobile-taps.yml`, `route-probe.yml`
(→ branch `route-probe`), `health-report.yml`, `monitor.yml`, `ios.yml` (→ `ios-shots`).
Apps: Capacitor shells loading sfrtna.com — Android `com.sfrtna.app`
(`android.yml`), iOS `mobile/ios` (`ios.yml`, uploads to App Store Connect).

## Where things are in PROJECT_NOTES.md (grep the heading)

Flights / Hotels / Measurement / Protection / Android app / Photos /
Discover / Partner audit / Trip services / Hotel names / Owner's notes of
13 Oct (section plan) / Coverage / Owner's notes of 20 Oct / Accounts /
City guide / Viator / Search Console / Status email / Feedback / Dashboard /
«رحلتي» / Google Play account / Workers Paid / Hotels like Booking /
iPhone app.

## ▶ Hand-off (29 Nov 2026) — current state
Old hand-offs (15–26 Nov, every detail) = PROJECT_NOTES «Archived hand-offs»;
grep a keyword there, never read it whole.

**FIRST — iOS 1.0.1 (29 Nov) BUILT, waiting for the owner.** Build **64** =
1.0.1 uploaded (ar.lproj + en.lproj, region ar). New store images (current
site, live data, ATT prompt no longer over them: CI-only `-sfrAttAllow`,
`-sfrDo scroll:<css>`) = `docs/app-store/screenshots` ar/en 1–8 (home,
flights, hotels, city, plan, map, discover, seasons), made by
`scripts/ios/store-art.py <shots dir>` (LATIN_FONTS = @fontsource/inter
files). listing.json 1.0.1: subtitles, keywords (≤100), What's New, no
booking wording. Site LIVE (checked by `app-links-check.yml`): Smart App
Banner meta on every page, footer = Apple's official badge
(`apple-badges.yml` → public/badges) → id6828197852, no store buttons in
the apps, no 2nd install bar in iPhone Safari. **29 Nov 16:50: `ios-store.yml` DONE** — version 1.0.1 created in App Store
Connect: texts, subtitles, keywords, age rating, category, 9 images per
language (+ «خريطتي», art order = SHOTS list in store-art.py), build 64
attached. **SUBMITTED 29 Nov 16:57 → Waiting for Review.** **Left (owner):** Safari banner checked by
owner ✔. Site «الحجز»/«احجز» wording KEPT (owner 29 Nov: Apple approved it).

**NOW (owner 28 Nov) — finish AGODA 100%, then the next company the same way
(direct first; order in INBOX «28 Nov 04:40»).** Done 28 Nov: Agoda Partners
ACTIVE, CID 1976542, Runtime secret `AGODA_API_KEY` set by owner, city hotel
button → /api/go/agoda (cid, smoke check green), bank submitted (1–2 days).
Trip.com done too: flights + hotels via /api/go/trip (AID 11517619/SID 337178549).
**Agoda API build 28 Nov (cbfa929…):** Hotel Data File → GitHub secret
`AGODA_HOTEL_FILE_URL`; `agoda-data.yml` builds `public/data/agoda/tiles`
(790,501 hotels around our cities, [id, cityId, lat, lng, name, stars]) +
`cities.json` (408/415; none: Russia, Cuba) via `scripts/agoda/build-index.py`.
`src/lib/providers/agoda.ts`: id match by place+name (probe: 53–57 of 60
hotels in Riyadh/Jeddah/Dubai/Istanbul) → `agodaId` on each hotel → named-hotel
Agoda button = /api/go/agoda on its own page (LIVE). Lite API client: endpoint
http://affiliateapi7643.agoda.com/affiliateservice/lt_v1, header
«siteId:key»; dailyRate = per night BEFORE taxes; city search max 30.
**API LIVE 28 Nov 06:55 (9883b19):** keys = Runtime secrets AGODA_API_KEY_2/_3
(old AGODA_API_KEY kept); the Partners copy button gives «siteId:key», the
code drops the prefix. Probe (`agoda-probe.yml`, 21 days out, 2 nights):
53–57/60 hotels matched, 23–28 with Agoda rates (SAR) per city; DataForSEO's
Google list had NO Agoda offer for any of them → Agoda prices are new.
Rates are shown NOWHERE yet (site check only, `agoda=1`).
**28 Nov 13:40 — ALL AGODA HOTELS LIVE (5062f3c, release green):**
`agoda-data.yml` (monthly) builds EN+AR bundle → GitHub release «agoda-data»
(77 MB zst, 620 MB, ~8.5k files), `release.yml` unpacks it into
public/data/agoda/ (NOT in git except tiles/). 445,929 hotels / 408 cities,
176k Arabic names from Agoda. `/api/agoda-hotels` (city list, 30/page, live
rates, q= AR/EN name, sort) + `/api/agoda-hotel` (photos, overview AR/EN,
address) → `AgodaCatalog` on hotel results (cards, show more, details,
Google Maps link, «عرض السعر في أجودا»). Price = per night before taxes and
fees (agoda.com shows the same; TEST_PLAN). Name search reads
`agoda/words/<3-letter key>` too (localHotels). Probe: `agoda-probe.yml`.
**29 Nov 03:30 — EVERY AGODA HOTEL LIVE (951fade, release green):**
`agoda-world.yml` (monthly; input words_only = rebuild search files only)
→ `build-world.py` + `build-words.ts` → release asset agoda-world.tar.zst
(268 MB; 1.6 GB, ~55k files: g/ tiles, d/ details, c/ cities, cityidx/,
words/ ≤20 MB each, ours.json). 1,272,786 hotels, 49,436 Agoda cities.
`/api/agoda-hotels` city=<ours>|cid=<Agoda> + radius 10/25/50/100 km
(countryside), sort popular = rating×log(reviews) | rating | stars | near;
`/api/agoda-cities?q=` (city box offers Agoda places after ours → results
?acid=); hotel-name search covers the world. Site assets now ~71.6k files
(Workers paid limit 100k; 25 MiB/file). Gap report: Sheet «مدن أجودا غير
المغطاة في سفرتنا» https://claude.ai/artifact/H236Td8v2MEvgAH1oFHSpB
(1,208 Agoda cities ≥100 hotels we lack; full list = release gap.tsv).
**AGODA CITIES WAVE 1 (29 Nov, owner «add Agoda's missing cities under their
countries, more than I ask») — 261 LIVE.** `scripts/geo/batch4.json`
= 264 cities (TR 31, MY 48, ID 62, TH 71, AT 18, CH 16, MA 9, EG 6, GE 3):
Agoda cities we lack, ≥30 hotels (≥50 ID/MY/TH), >12 km from ours, suburbs/
regions dropped, AR names by hand; trip types in destinationTypes v1.5.
Staging now: Agoda id + hotels' centre (geocode >25 km off → Agoda centre,
flagged; `keepGeocode` = 13 towns where Agoda's «city» is a province).
Started 29 Nov ~11:50 (Riyadh): places.yml + hotels.yml (staged, missing_only),
climate-stations ✔, climate-power ✔ (264 ids → branch climate-power).
**«How to get there» LIVE for all 690 (415 + staged):** `near_airports.py`
(Geo stage) → `src/data/cityNearAirports.ts` (gateway first + nearest real
airport, AR names: `scripts/geo/airport_names_ar.json`); city page facts
🛬/🛫 open the planner with that airport. publish_staged now refuses a far
gateway without an AR name.
**29 Nov 18:30 — 186 OF THE 264 LIVE (6a1ad05, release + Site check green):
415 → 601 cities.** Climate merged (old normals kept as built, new added).
21 cross-border gateways fixed by hand (batch4 `gateways`), `reviewed` =
flags settled by hand. 89 airports added (names: airport_names_ar.json).
Named-hotel search: Agoda card + live rate on top (AgodaPinned, twin
listings ≤1 km), Agoda list under it; empty Agoda batch re-asked in halves.
**29 Nov 21:50 — 261 OF 264 LIVE (58c9301, release + Site check green):
601 → 676 cities.** **30 Nov 14:00 — WAVE 1 DONE, 679 live (7fb0fb7):**
teluk-intan/satun = failed Overpass fetch, re-run; sematan = OSM 0 hotels,
Agoda 80 → publish_staged counts batch «agoda» ≥30 hotels as hotels.
agoda-world rebuilt → ours.json maps 671/679 (was 408; the 261 had only
hotels ≤8 km of centre); gap ≥100 hotels now 1,088. Stray staged, climate
WITHHELD on purpose (ERA5 cell height off, need official station normals):
uzungol, mestia, konjic, genting-highlands, zell-am-see, hallstatt, pohnpei.
**Owner 29 Nov decisions (built, LIVE):** hotels = partners first (Agoda
list leads; Google only when Agoda has no price); Agoda cards «قارن السعر
في كل المواقع» → hotel's every-site page. **Next asked:** Agoda activities
as an extra link (no commission per TP page — confirm in Agoda dashboard);
eSIM: stay on Travelpayouts — move to Airalo direct ONLY if its rate beats TP's (owner 29 Nov 22:34; compare rates first); then Trip.com data/API, RateHawk
API (partners' prices in the same card).
(2) guide.yml deep, restaurants, photos, partner-pages for the new cities.
(3) wave 2: GB 122 + IT 221 (≥30), then the rest of gap.tsv; plan steps 3
(open-jaw by land) and 5 (car/train/bus partners DIRECT).
**30 Nov 01:00 — partners asked for DATA (replies → mail chat):** Skyscanner
partner support #163583 (impact.com marketplace refused us; asked a direct
affiliate invitation + Flights Live Pricing + Car Hire API + hotels feed);
Trip.com affiliation@trip.com (hotel/flight API, cars/transfers/tours).
Trip.com dashboard 0 clicks 22–29 Nov — link code checked OK
(Allianceid/SID/trip_sub1 on /api/go/trip); check our own click counts.
Small fixes: «Shangri-La Chongqing» name search; Agoda rate in Google cards.
**Flights fix (owner 30 Nov: our fares dearer than Skyscanner/Wego):** WEGO
DIRECT — owner emails affiliates@wego.com 30 Nov (Metasearch API flights→hotels,
SAR, direct account; ask criteria/fees); reply → mail chat. Then: airlines. Skyscanner: WAIT until >100k monthly visits (API criterion; reply 30 Nov, PARTNERS.md).
**30 Nov 01:40 — KLOOK DIRECT LIVE:** every Klook button → `/api/go/klook`
(www.klook.com …&aid=145685, utm/gclid dropped); fallback = Runtime var
`KLOOK_DIRECT=off` → TP again. Site check tests both. **30 Nov 02:20 — NO ROBOT CLICKS:** edge-guard
`refuseRobotExit` on every /api/go/*: prefetch → 204; no/odd UA, robots,
mail scanners, link previews, script fetches → 403 (x-sfr-exit header);
SMOKE_TOKEN passes; cases tested in check-guard.mjs. Site check no longer
calls stay22.com/allez (source check instead) → no check clicks a partner.
Watch TP/Klook/Stay22 clicks drop next days.
**CITY CARD PHOTOS (owner 30 Nov: many navy tiles):** cause = card photo comes
only from hand picks (photoPicks.json, 360 cities); photos.yml DISABLED since
27 Oct → 313/676 cards blank. Fallback `galleryCoverPhoto` = Pexels views
from the city's gallery, ONLY those checked by eye in
`scripts/photos/cover-keep.txt` (sheets: photo-review.yml covers=true →
branch cover-review). Many wave-1 galleries hold OTHER places' photos
(Kobuleti=Rhodes, Banjarmasin=Colombo, Phang Nga=Chonburi…) → 110 cities
filled, **203 still blank** → photo-candidates run + eye picks into
scripts/photos/picks.txt; and clean those galleries.
**Owner 30 Nov decision basis:** root cause = NAME search (Pexels) returns other
places. For the 203: Wikimedia Commons by LOCATION (geosearch within the
city, `scripts/photos/extra-sources.ts` has Commons + Openverse clients) →
eye check → covers with a small «📷 author» credit on the card (CC BY).
**CITY GALLERY = A VARIED FIRST LOOK (owner 30 Nov 14:44, decided):** every
city's gallery mixes معالم + طبيعة + جمال المدينة, interleaved (first 6
photos = all three kinds), target ~40, eye-checked. All BY LOCATION:
landmarks = Commons photo of each guide sight (gallery2 landmarks; the 264
new cities have NO guide yet → run guide.yml for them first); nature = NEW
kind: Commons photos of the parks/beaches/peaks/waterfalls/lakes in our
places + OSM natural= within the city area; city views = Commons geosearch
(skyline/streets/old town) + Pexels/Unsplash only those passing the eye.
Apple: يوافق (photos + author credit). **BUILT 30 Nov 15:30:** viewer
(CityPhotos) = 3 tabs المعالم/الطبيعة/المناظر, grid takes l,n,v in turn;
build keeps k:"n" (views ≤40, nature ≤25, sights ≤25; no gallery lost a
photo). `gallery2.ts nature` (Commons BY LOCATION: centre + 8 guide nature/
views/beach places; was only cities with <8 sights) → row.nn; `nsheets` →
`gallery-nature.yml` (input max, 250/run, ~25 s/city) → branch
**nature-sheets** n-<slug>.jpg. Shown ONLY once listed in
`scripts/photos/nature-drop.txt` (tags n#; «slug *» none fit). First run
dispatched 15:30 (250 cities); dispatch again (max 250) until log says
«left 0». guide.yml dispatched 14:55 for the 78 live cities with no guide.
**30 Nov 17:40 (owner):** ONE gallery, no tabs (kinds still mixed l,n,v).
`scripts/photos/signature.json` = what a city is known for (Commons
«Category:X» or «search:words», files first in nature): al-ahsa = palms
(owner: «known for palms, photos show mountains»); add more cities' signatures
while eye-checking. al-ahsa re-collect queued (gallery-nature only=al-ahsa
redo). All 679 have a guide now.
**1 Dec — EVERY CITY CARD HAS A PHOTO (679/679, 65cfc0c):** 209 blank
cities got Commons covers with «📷 author · licence» on the card (credit in
the address #fragment, `Photo` draws it). Flow: `commons-covers.mjs
<gallery2.json> [--redo a,b]` → cover-commons-candidates.json → photo-review
commons=true → branch cover-commons (numbered sheets) → eye picks in
`cover-commons-keep.txt` → gallery-covers.mjs. Small towns: gallery-nature
`loose=true` (any wide Commons photo → row.cv) + `signature.json` (what a
town is known for). Commons answers now retried (throttling gave «0»).
**NEXT (photos):** nature for the other ~470 cities (gallery-nature max 250,
no only), eye-check nature-sheets → nature-drop.txt; al-ahsa palms sheet.
**iOS 1.0.2 (1 Dec) — build 68 uploaded + version filled (ios-store.yml):**
Safari sheet bar never folds (partner pages drew ✕/share under the clock),
Apple rating card (RatePrompt in SceneDelegate: 4th visit ≥1 h apart, 3 days,
once a version). Owner submits for review in App Store Connect.
**2 Dec — iPhone, tracking refused = EVERY SELLER LIVE:** results page
FlightResultsGuide `noPartner` → /api/flight-fallback?sky=1 → `skyFlights`
(Scrapingdog → Skyscanner: both ways + every seller, price = whole party;
asks twice when agencies still quoting; cap Runtime var SKYSCANNER_DAILY,
default 28 calls/day, then Google Flights; 20 min cache; seller names → stats
kind «seller»). Cards: «احجز» = cheapest seller, «كل الأسعار» list; Trip.com
+ Expedia via our links (OUR_FLIGHT_SELLERS). Check: flight-source-check
probe=sky1 (pax input). Scrapingdog credits 4,200 (free offer, resets 1 Jan).
FlightAPI.io tested: partial (10 itineraries, 2 sellers) → not used.
**2 Dec 17:30 — (1)+(2) BUILT (f26d3b5, 6cd896b, 6ae1fc3):** «Allow»
visitors: once the partner's list settles → `/api/flight-fallback?merge=1`
(Skyscanner only; own cap Runtime var SKYSCANNER_MERGE_DAILY, default 10,
inside SKYSCANNER_DAILY 28) → partner cards keep price/bag/«احجز» and gain
«كل الأسعار» (same flight = airports + dep/arr minute + stops); flights the
partner lacks are added (not while a booking site is chosen). Seller links no
longer press the partner's button. Debug attr `data-sky-merge="sky:matched:added"`
on the results section. Weekly report: «بائعو تذاكر الطيران» (stats «seller»)
+ Skyscanner usage row. Check: flight-source-check probe=merge (own check
prints the reason + error text). **Root bug fixed (8626041):** an empty
?ages= was read as child age 0 → Scrapingdog 400 for EVERY search with
children (iPhone refusers too fell to Google); babies <2 → Skyscanner skipped
(it takes ages 2–17 only). probe=merge DMM-JED 17–24 Dec 2ad+1ch: 120 flights,
7 sellers (Rehlat, Kiwi, Wingie, flynas, Expedia, Almosafer, flyadeal),
cheapest 1,591 SAR (sd/Google 1,824). Today's cap used by these tests.
**VERIFY FIRST next chat:** a real results page (Chrome, sfrtna.com, with
children) shows data-sky-merge with matched>0 and «كل الأسعار» on cards.
**2 Dec 21:30 — (3) started:** KIWI.COM ROUTED (db2f8fc): every flight
site list + seller button → `/api/go/tp?b=kiwi` (kiwi.com/deep), Site check
✓ «carries our tag» (tp.media). Programmes researched → PARTNERS.md seller
table: Mytrip/Gotogate = **Awin**, flynas = **Admitad**, Almosafer/Rehlat/
Wingie = ask directly (mail chat), flyadeal/Saudia = none.
**Left (owner, Sonnet chat, one step a message):** Awin publisher account →
Mytrip + Gotogate; Admitad → flynas; then route each (OUR_FLIGHT_SELLERS);
rotate the Scrapingdog key (then Cloudflare Runtime secret).
**GYG SPIKES SOLVED (f8bb0e6, release green):** `exit-traffic.yml` showed
0 GYG clicks of ours on 14/30 Nov but 1.6k exits — robots with browser UAs
(14 Nov Mac Firefox 151 US/DE/FR; 30 Nov old Chrome 118–121 PK/BD/IN/AR; the
30 Nov «3,263 visits» = same wave). Every /api/go/* now goes on only for a
tap from our pages (Sec-Fetch-Site same-origin, our referrer, or `tap=`
stamp from `ExitStamp.tsx` — the iPhone Safari sheet has no referrer);
else a noindex «متابعة» page with one button. Tests in check-guard.mjs.
Re-run exit-traffic.yml in a week: exits ≈ our clicks.
**HOTELS FIXED (owner 2 Dec, angry: «Agoda only, bad buttons») — 72481cc,
release green:** the 29 Nov «Agoda first» order is REVERSED. City + named
hotel search: the every-site list (HotelList, agreed Booking card: distance,
facilities, sites count, «اختر») leads; the city's other hotels follow in
AgodaCatalog, NOT repeated (`onShown` ids), card = photo, ★, rating /5,
reviews, km, breakfast, room, price, one «اختر» → hotel page (`ag=` param +
rememberHotel snap). Removed: «لا غرف متاحة في أجودا», «افتح في أجودا»,
«قارن السعر في كل المواقع», details/map links on cards. Agoda live rate =
one more seller in lists + hotel page where Google lacks Agoda (before tax,
labelled, ranked after taxed prices). dfs-check sources 2 Dec: Madinah 51
hotels/20 sites, Riyadh 60/9, 23 sites in all (Booking, Agoda, Trip.com,
Expedia, Hotels.com, Vio, Wego, Skyscanner, official sites…).
**Price shown (owner 2 Dec, ee703b1 LIVE):** top of hotel results =
«عرض السعر: للإقامة كاملة / لليلة» (`src/lib/priceMode.ts`, localStorage,
default whole stay); HotelList + AgodaCatalog (nights × rooms) follow it.
**Owner's rule (2 Dec): every supplier's price on every hotel, never one
partner alone; card details on the card, photos/rooms/map on the hotel page.**
NEXT hotels: more sellers per hotel in the LIST (list mode gives ~1 offer
per hotel; hotel page gives all) — Trip.com/RateHawk/Hotelbeds APIs (mail
chat replies), Stay22 prices.
**Best months (owner 30 Nov):** city page + seasons page show «أفضل وقت» AND
«ممتاز» months (EXCELLENT + VERY_GOOD), each month by name, 13px. Settled.

**NOW — Unsplash in the city galleries (BUILT 26 Nov, 6d27623 + 9c7948d).**
`gallery2.ts unsplash` (one «City Country» search a city, ≤20 kept: those
naming the city first («Al Ula» = «AlUla»), then unnamed ones (Unsplash's
captions rarely name it), never one naming another country, no people/food/
insides; log lists reasons; `uv`=3 rows only), `usheets`, `uping`. `gallery-unsplash.yml` hourly
:47 (≤38 searches + ≤8 pings; Demo key 50/h; ~11 runs for 415 cities):
candidates → `photo-review-v2` gallery2.json `row.u`; sheets →
branch **`unsplash-sheets`** `u-<slug>.jpg`. A city shows Unsplash ONLY once
listed in `scripts/photos/unsplash-drop.txt` (eye check, tags u#; format in
the file); then the next run publishes (after each sight's own photos, ≤15)
and pings. Viewer: «📷 name · Unsplash» with referral tags.
**26 Nov: first 35 cities eye-checked + LIVE (9ef4914, release green):** 264
Unsplash photos in 31 galleries; none fit al-wakrah (= Doha), al-ahsa, taif,
umluj — small Saudi cities' searches return Madinah/Makkah, so «unnamed»
results need the eye. Built galleries pushed straight from the chat (build
needs no key); pings (≤8/run) catch up in later runs.
**NEXT (Opus):** review each new batch: `git fetch --depth 1 origin
+unsplash-sheets:refs/remotes/origin/unsplash-sheets` (the + matters:
photo-review-v2 is force-pushed, so always fetch with +), read the sheets of
cities not yet in unsplash-drop.txt, append lines with a keep-list script
(see 26 Nov commit), build from photo-review-v2's gallery2.json, push
gallery + drop file. If no run in 2 h, dispatch gallery-unsplash.yml.
**Unsplash Production: NOT now (owner 30 Nov)** — Demo 50/h is enough until
launch; apply later (screenshot of the credit line) → 1,000/h.
Then Pixabay API, Saudi Tourism media bank (ask permission).

**Open, in owner's order (details: PROJECT_NOTES archive):**
- Apple: DONE — iOS app approved and LIVE on the App Store (owner 30 Nov).
- Flights: Skyscanner via Scrapingdog as flight source #1 (spec: archive
  «KEY FINDING … Skyscanner Search»); no paid plan before launch; owner to
  regenerate the Scrapingdog key after the build is checked.
- Hotels: site-by-site study of owner's file v3 (ask him to attach
  «Global_Hotel_Flight_Platforms_Database_v3.xlsx»), doc «دراسة مواقع
  الفنادق المحلية» https://claude.ai/artifact/BBaHrWVqm8pef81eAevLsj.
  DataForSEO live (balance ~$55); RateHawk reply → INBOX.
- Play: 12+ testers since 23 Nov → «Apply for production» on **7 Dec**
  (Sonnet chat).
- SerpApi free allowance renews 6 Dec; no paid plan (owner).
- Owner phone checks waiting for the final test round («خريطتي», hotels
  Booking-style, home hero, plan map).
- Release gate: green again (26 Nov 01:30).

PayPal LOCKED → never a payout method. Payouts: docs/PARTNERS.md «Payout identity».
**OWNER 3 Dec 00:04 — ROOT PROBLEM (firm): «I would book on my partners'
sites, not mine: fewer hotels, hotels with no price, few sellers, higher
fares, partners' other products unused.» NEXT SECTION = «FULL SUPPLY», in
this order, each to 100% with counts vs the partner's own site in TEST_PLAN:
1. HOTELS = AGODA'S WHOLE CATALOGUE, PRICED: one merged list (Agoda every
   hotel of the city + Google every-site), sorted by price; Agoda live rate
   asked for EVERY hotel of the city (Lite API by hotel ids, in batches,
   cached), not 30/page; a hotel with no price anywhere goes LAST, never
   dropped; check: Madinah/Makkah/Riyadh/Dubai/Istanbul hotel counts =
   agoda.com counts for the same dates. Bug fixed 3 Dec (2daf1f7): a hotel
   the every-site list dropped vanished from both lists.
2. EVERY PRODUCT OF EVERY PARTNER WE ALREADY HAVE: Agoda (flights,
   activities, packages deep links), Trip.com (flights, trains, tours,
   cars, transfers via Allianceid/SID), Klook, Travelpayouts brands — audit
   each dashboard, list products in PARTNERS.md, wire each into its section.
3. FLIGHTS = every seller for everyone: Skyscanner sellers merge for all
   visitors (cap 28/day too low → owner decision: Scrapingdog paid plan or
   another live source); fares + durations compared with Skyscanner/Wego.
4. ACTIVITIES: Klook + GYG + Viator + Trip.com tours + Agoda activities in
   one list, priced.
**3 Dec 01:30 — FULL SUPPLY step 1 BUILT (25c95d2 + sweep + scroll fix), NOT 100%:**
Lafif root cause = Agoda list sorted by reviews, only the shown 30 priced (new
hotel with 8 reviews on page ~20) — every city. Now: `/api/agoda-hotels?all=1`
(every row) + `/api/agoda-rates` (150 ids/call, batches of 30, 30 min cache) +
`/api/agoda-sweep` (City Search paged by price: hotels missing from Agoda's
file) → AgodaCatalog sorts by price, no-room hotels last, cards drawn on scroll,
searched hotel pinned. Counts vs agoda.com = TEST_PLAN «FULL SUPPLY step 1».
GAPS (need Agoda, mail chat): Lite API gives no rate for ~28% of what agoda.com
sells (Rotana Al Maskan…), and agoda.com prices carry an on-site coupon the API
lacks. **3 Dec 02:40 — ONE LIST (c6f2cb6, d819b35, LIVE, checked on Lafif 3–7 Dec):**
Agoda's priced hotels join HotelList (same card/filters/map, cheapest first,
drawn on scroll; `useAgodaForList` in AgodaCatalog.tsx); AgodaCatalog only when
Google's list is down. Card price = lowest of hotel figure / every offer /
every room fitting the party (`cheapestStay`) = the hotel page's best price
(Lafif card 1,464 = page 1,464). Searched hotel: its own every-site price
(first Agoda's while that loads ~30–60 s), shown under the searched name; no
price anywhere → no card. «لم يصلنا سعره» removed. Madinah named search: 305.
OPEN: Google list takes 30–40 s (DataForSEO) — speed it up.
**3 Dec 03:30 — ROOT CAUSE «59 hotels» (d157f0a):** suggestions send the area
as «Medina, Saudi Arabia»; findHotelCity matched bare names only → no Agoda,
no searched card on EVERY named search from the box. `findAreaCity` (whole,
then each part). Lafif Al-Salam 3–7 Dec: now 310 hotels, it first.
Google's name search answers OTHER hotels (Lafif Al-Salam → «أزار») →
`src/lib/sameHotel.ts` (≤350 m of Agoda's listing, or a name word ≤2 km) in
list + hotel page. GAP: Booking sells Lafif Al-Salam 17–20 Dec (997 SAR) while
Agoda API + Google have nothing → card without price. FIX = Booking.com
DIRECT data (Demand API via Booking Affiliate Partner) — owner applies.
**3 Dec 05:00 — APP FREEZE + PARTNER CLICKS FIXED (0c9df04, 58abf70, a680b60):**
HotelList made a new [] each render → onShown → page state → loop (~8
renders/s forever: back/tabs/taps dead) → NO_HOTELS + same-ids guard (0 long
tasks after load). List shows Agoda + searched hotel in ~7 s, Google joins
later; under a searched hotel «best» = similar (stars/rating/price/km); cards
= next/link (hotel page in 0.5 s). LinkSwap (Stay22) was rewriting our
/api/go/agoda?landing=…agoda.com… into Stay22's (cid 1951235) — every exit now
`?l=<base64url>` (src/lib/goLanding.ts; agoda/trip/expedia); Agoda now lands with
OUR cid 1976542 on the city list with the hotel selected first (Agoda's
partner link can't open the hotel page; asked in INBOX). Sideways scroll:
globals.css (vertical scrollers clip sideways). Map = 284 priced pins (works).
**3 Dec 06:30 — FULL AUDIT started (owner: «every tab, button, partner, site;
add more booking sites + commission list; find and fix»):** ux-audit (no
sideways page on 108 shots), mobile-taps (1 page error fixed: /api/auth/me 429
→ methods.google crash, f3c61de), traveller walk-through: FLIGHTS RUH→IST
showed NOTHING for ever (TP widget polls, draws 0, never settles; fallback only
when widget missing) → fallback after 10 s (34b09bb+); /api/flight-fallback
hung (no timeouts) → 18/20/45 s limits (c95024e). Prices now ~38–48 s (slow:
Scrapingdog/Google). WHY TP finds 0 for RUH: Aviasales lacks Riyadh (known).
**NEXT (new chat, Opus):** continue the walk-through: attractions/activities,
services (eSIM, transfers, cars, insurance), itinerary, city pages, account;
tap every partner button (exit lands on the right item with OUR tag); then
the SITES STUDY: every booking site per product (flights, hotels, activities,
cars, transfers, eSIM, trains, buses) → Docs artifact table: site, product,
API/data, programme (own/network), rate, conditions, met?, status; wire each
site we can price. Flights first source must change (Aviasales lacks RUH):
owner decision Scrapingdog paid plan vs Wego/Kiwi Tequila/Duffel.
**3 Dec 10:30 — walk-through (cont.):** Activities tab (attractions page)
had Viator's top 12 only → every tour up to 500 (paged 50), drawn 24 at a time,
1 h cache, pid P00315885 checked (e2e2687). Services page: 18 partner buttons,
NO prices → Viator transfer + tour prices added under «التوصيل» / «الجولات»
(TripServices). STILL UNPRICED: eSIM (Airalo/Yesim via TP), cars (Localrent/
DiscoverCars…), luggage, Klook/GYG tours — need each partner's data API
(owner applies: Airalo Partner API, Klook Affiliate API, GYG Partner API,
DiscoverCars API). Flights: first source must change (Aviasales lacks RUH).
**3 Dec 14:30 — SEARCHED HOTEL BY PLACE (5e8c8a0+):** Google knows many
hotels by other names (Agoda «Lafif Apartments Al-Salam» = Google «كمباوند
لفيف - Lafif Compound»; «Lafif Al-Khaldia» = «LVIV Hotel 7»). hotel-prices
one=1 takes near=<Agoda lat,lng> + alt=<other names>: nearest hotel ≤120 m
(≤350 m with a name word) from name, alt names, then a point search → its
every-site prices. Lafif Al-Salam 15–16 Dec: Expedia 293, Tripening 293,
Wego 294 = Google Maps. 17–20 Dec: Google has none (Booking only → Booking
Demand API). Data APIs to apply for: INBOX «3 Dec 13:40».
**3 Dec 16:40 — searched hotel's Google id by PLACE, kept 30 days:** first
search ~50 s (learns it; sold-out dates → looks 3 weeks on), then cached:
card = photos + rating + taxed price (Lafif Al-Salam 3–7 Dec: 1,244 SAR,
4.6/524), hotel page opens in 0.3 s. Agoda's file has NO photos for some
hotels (54310141) → Google's photos used.
**3 Dec 17:10 — searched hotel FAST (deployed, NOT yet timed live: Chrome
disconnected):** city list match by Agoda id (instant); every Google list
stores agodaId→Google id (`dfs-ag2g:<id>`, 30 d); first-time search runs the
dates + 3-weeks-on at once, point depth 18, list answer returned at once.
VERIFY: a never-searched hotel (Lafif Al-Aridh 12–14 Dec) card time.
**OWNER DECISION 3 Dec 17:25 — hotel PRE-FILL: NOT NOW.** Both ways spend
the same prepaid DataForSEO balance. Pre-fill (monthly, standard queue
$0.0008/SERP) ≈ $30/month whether used or not → searched hotel 5–10 s;
on-demand (now) ≈ $0.08 per first-time hotel (then 30 d cache) → 15–20 s
once per hotel. Break-even ≈ 375 new hotels/month. Weekly report row
«فنادق جديدة بحث عنها العملاء» (stats kind `hotel_learn`): switch to pre-fill
(top cities first) once it passes ~375/month.
**PENDING LIST (owner 3 Dec 17:28: «record all, we return after an improvement
he will describe»), in order:**
Owner (updated 5 Dec): (1) **Payoneer**: «Complete account setup» with ID card
→ approval → USD receiving details into CJ payment (Claude names each field)
→ CJ «ACTIVATE ACCOUNT» → apply Booking.com MEA (4347392) + Qatar
(PARTNERS.md «5 Dec»); later ask Booking for Managed Affiliate + Demand API;
(2) replies to the 4 price-API requests sent 5 Dec (Wego, KAYAK sandbox,
Amadeus MetaConnect, Almosafer) → mail chat; Almosafer: LinkedIn if no reply
by 12 Dec; (3) Awin publisher → eDreams, Mytrip, Gotogate, Kiwi;
(4) data APIs: Airalo, DiscoverCars (via TP), Klook (aid 145685), GYG
(INBOX «3 Dec 13:40»); (5) paid flight plan only if tiers 1–2 fail
(SUPPLIER_RESEARCH §0); (6) Agoda questions (mail chat, INBOX «For the mail
chat 3 Dec»).
Claude: (1) time a never-searched hotel live (Lafif Al-Aridh 12–14 Dec) once
Chrome is back; (2) finish the traveller walk-through: city page, plan,
account, every partner button keeps OUR tag; (3) FULL SUPPLY step 2: every
product of partners we have (Agoda flights/activities, Trip.com trains/cars/
transfers/tours); (4) step 4: one priced activities list (Klook+GYG+Viator+
Trip.com); (5) phone check that sideways page movement is gone.
**4 Dec — SEARCH FORMS v2 BUILT, PREVIEW ONLY (19d5302, release green):**
`?form=2` (stored in localStorage; `?form=1` back) → `useFormV2` (src/lib/
formV2.ts, DEFAULT_V2=false). TripPlanner (flights + combo) and HotelPlanner
draw a new layout from the SAME state/validate/submit; pieces in
src/components/SearchV2.tsx. One form + «✨ اقترح لي وجهة» switch; icons in
fields; cabin + combo rooms inside TravelersPicker; before search only:
direct (flights), trip kind + folded continent/season (suggest), folded
near-to/kind/free-cancel (hotels by city); the rest = results filters.
Hotels by city: budget OPTIONAL (both layouts, live). 4 Dec 07:00 redone
Wego-style (e5876b7: one card, hairline rows, travellers|budget halves,
switch for «اقترح لي وجهة», ONE «التفضيلات» fold). **APPROVED + ON FOR ALL
4 Dec 07:25 (5120ed5, release + search-pages gate green).** Old layout
still in code behind ?form=1 — delete once the owner rates it. Agoda data
workflow failed 4 Dec (017014f) — look.
**4 Dec 14:30 — suggest + several countries (cd9d3bd, release green):**
form row «عدد الدول» (− n +): ours = floor(nights/3) in 2..4, never above,
fewer allowed, <4 nights refused; engine 4 stops (MAX_CITIES 18) and every
hop ≤ 2,500 km (discoverPool lat/lng from CITY_COORDS). Also live 4 Dec:
travellers/cabin SHEET (Wego), «اقترح لي فندق» switch (budget required,
hsug=1), flight+hotel every route (hco = hotel check-out; multi-city hotel
per city until next flight). NEXT for routes: hotel price per city in the
route total (flight+hotel), nights weighted by city (min 2), live fare per
shown route instead of the month's cheapest.
**4 Dec 15:50 — several countries, professional (e36070a, 7622cba, e04d9ad):**
nights ≥2 a stop, rest by city size (Agoda hotels, log) ×1.4 for liked kinds;
flight+hotel: live Agoda hotel per stop (agodaCityPick: stars asked/3★,
≥7/10, ≥20 reviews, cheapest; ×nights×rooms, before tax) + hotel total vs
hotel budget on the route card. ROOT BUG FOUND: from Riyadh EVERY route
search gave 0 (no RUH fare from home nor back: partner lacks RUH; SerpApi
explore -1) → those two flights now «unpriced» (live search on tap).
route-probe «hotels3»: 24 routes in every case (2/3/4 stops, every
continent, flight+hotel 3 stops: hotels 6,792 SAR fit).
**8 Dec — PROFESSIONAL AUDIT MERGED + LIVE (9d2dadd, release #700 cbca341):**
critical fix 1 (hotel sellers never lost; Shaza no longer opens Madinah
Hilton: place words never match hotels), whole hotel card taps, staging
flight gate = no-spend check (x-sfr-check: cache-only) + monitor's DAILY
real flight search on production (RUH→IST, mails on failure). Details:
PROJECT_AUDIT §12. Owner's 8 Dec list: 3 LIVE (668196b): at 360 px «SAR»
covered «الميزانية» — caption + 11px code side by side, real <select>
unseen over the code. **4/5/6 LIVE 8 Dec (bbf98f9, release green) =
«critical fix 2»:** suggest asks Google Explore per REGION too
(`src/lib/exploreAreas.ts`, arrival_area_id, cheapest per airport) → MED
5000 20–25 Dec: 119 within (was 61), FR = CDG/MRS/NCE/BOD; ONE strict rule
`src/lib/budgetStrict.ts` in API + pages (flights, hotels, flight+hotel with
live Agoda stay per city, routes): over budget or unpriced = never shown;
«وجهات أخرى لتواريخك» + over lists removed; flight widget tickets hidden when
a budget is set (guide shows the fitting ones). Cost: ~8 SerpApi searches per
new suggest (6 h cache) → free plan won't last: owner decision on paid plan.
**8–11 LIVE 8 Dec (4f78b31, release green) = «critical fix 3»:** Android's
text size setting (≤1.3×) cut form text at 360 px → `Halves` (SearchV2)
stacks by itself (flex-wrap, 8em of its own font), captions wrap (no
truncate), RouteSwitch wraps, chosen airport = city+code over airport name
(AirportInput `twoLine`); live scan 360/390 × 1/1.15/1.3: 0 cut. Prefs
order: continent first; combo continent→stars; hotels stars→breakfast
(new in v2). Plan «قبل أن تسافر» = `ServiceTabs` tiles (one need at a time,
Viator prices inside), route cities folded, tips accordion (full in
print/PDF). City plan card 328→184 px. Not checked on a real Android phone.
**«قبل أن تقرر» tiles LIVE 9 Dec (efb1de83):** phones = two small facts a row
(`CountryQuickFacts` phoneRows; `wide` facts = best months, currency take a
full row); desktop unchanged. City 523→313 px, country 351→271 (360 px);
×1.3 text: 0 cut, no holes. Desktop city: 1 empty cell (old, 6 facts/4 cols).
**DESTINATIONS REDESIGN LIVE 9 Dec (e78f529f):** country = visa/cities/currency
on a glass plate in the hero (`CountryHeroFacts`), no «قبل أن تقرر»; city =
«معلومات عن الوجهة» 5 tabs, one answer at a time (`CityInfoTabs`); sections
= 4 tiles (`CityPlacesView`): المعالم (قائمة|خريطة, kinds + الأبرز/الكل as
filters) · الأنشطة · الخدمات · خطتك السياحية (planner always mounted,
`showCard`/`showList`; `src/lib/citySection.ts` event). #trip-plan, ?plan=1,
?view=plan → plan tab; ?view=map, /maps/… → map. CountryQuickFacts +
VisaQuickCard now unused (kept). Live Playwright 360/390/1280 ×1.3: all pass.
**Round 2 LIVE 9 Dec (265f9c1b + 7c51a2f2):** country facts = ONE row of 3
chips (visa→requirements, cities→#cities, riyal rate→converter;
TripCurrencyInline `chip`, 52 px at 360). City tabs: مدة الطيران / موسم
المدينة / عدد المعالم. المعالم = `PlaceFilters` first (kinds | الأبرز/الكل,
one line) → قائمة|خريطة + search → places; ONE filter for list AND map
(`filterPlaces`, MapCanvas `visibleKeys` hides the map's own kinds/search).
**«رفيق السفر» (owner 9 Dec, APPROVED design):** spec
`docs/superpowers/specs/2026-12-09-travel-companion-design.md`, phase 1 plan
`docs/superpowers/plans/2026-12-09-travel-companion-phase1.md` (branch
`claude/travel-companion-design`). Guided companion, every service its own
scenario, AI only reads typed text, live prices only, unpriced services
hidden, preview `?companion=1`. F2 DECIDED: visa type from visaStatus.ts +
where to apply (official + Direct); CLAUDE.md visa rule amended.
**PHASE 1 BUILT 9 Dec (branch `claude/travel-companion-design`, NOT merged):**
`src/lib/searchUrls.ts` (forms' URL builders, forms use them — same URLs, 10
cases checked), `src/lib/companion/` (scenarios, state kept in localStorage
`sfr-companion:<id>`, address only `?c=<10>`; 30 days, newest 5; past dates
asked again), `/[locale]/companion` (noindex), home tab (web, first, gold
ring, never default) + app-only card at the top of the home panel, pill back
on results (`cmp=1`, flights: in `#`). All behind `?companion=1` (key
`sfr-companion`, DEFAULT off). Independent review: no critical; important
fixes done (one currency `tripCurrency`, past dates, multi-city kept on
origin change, 44 px taps, airport answers only on a list pick `onPick`).
Checks: npm run check 95/0, e2e companion 4/4 (local), walks 360/390/1280
ar+en. **ENTRY = FLOATING BUTTON (owner 9 Dec, picked from 2 mockups; home
card + home tab REMOVED):** `CompanionFab` (layout, preview only): gold pill
at the START edge (right in ar), «رفيق السفر / خطّط رحلتك خطوة بخطوة»,
folds to a compass circle after 160 px scroll, pulses 3× once a visit;
«رأيك» keeps the END edge; in the app both rise over the bottom bar. Hidden
on /companion, results pages (ReturnPill there), my-map, maps. Checked
(Playwright, local dev): 360/390 ar, 390 en, app UA — no overlap with «رأيك»
or the bar, no cut text, tap → /companion; e2e companion flow via the
button ✓. **WAITING: owner reviews preview (sfrtna.com/ar?companion=1 after
merge), approves merge.** In the apps the preview cannot be switched on (no
deep links) → button shows there only after merge + DEFAULT_COMPANION=true.
**Owner 9 Dec: NO launch until all 14 services are built and tested**, then
DEFAULT_COMPANION=true for everyone (owner approves merge).
**PHASE 2 BUILT 9 Dec (same branch, plan `docs/superpowers/plans/2026-12-09-travel-companion-phase2.md`):**
7 tiles: + «اقترح لي وجهة» (→ /discover-results, flight budget required,
+hotel budget `hb` with combo, several countries ≥4 nights, `stops`),
«اقترح لي فندق» (→ hotel-results hsug=1, budget required), «ميزانية رحلتي»
(answered in the chat, `BudgetAnswer`: consent card `sfr-ai-consent` before
the AI daily costs; «ابحث بهذه الميزانية» → combo/named hotel with live
figures +10 %). `budgetEstimate.ts` = LIVE ONLY (owner Q1: no seen fares,
no stored ranges/costs), + one-way, multi-city (every leg priced or none),
named hotel. Checks: tsc, eslint, npm run check 104/0, Playwright 390 ar,
360 en, 360 app UA (0 sideways, 0 cut, 0 errors), 3 new e2e checks (no
price spent). Locally no price keys → «لا يوجد سعر حي الآن» (correct).
**PHASE 3 BUILT 9 Dec (same branch, NOT merged; plan
`docs/superpowers/plans/2026-12-09-travel-companion-phase3.md`):** 13 tiles
in 3 groups (احجز / اقترح لي / جهّز رحلتك) + a typed box read ON THE DEVICE
(`understand.ts`, no AI: «خطة 4 أيام في إسطنبول» → plan with the city).
Answered in the chat: الخطة السياحية (`/api/ai/plan` `guideOnly` = our guide
only, never the AI; SmartPlanView), الأنشطة (Viator, budget via live rate),
خدمات السفر (only priced = airport transfer, Q2), مواسم السفر (new
`/api/companion/seasons`, in edge-guard), التأشيرة (F2: visaStatus.ts +
source + «تأكّد», IATA/MOFA/portal/Direct; other passports → official
sources only), العملة (/api/rates; no rate → said). Follow-ups «ماذا بعد
لرحلتك؟» carry city + dates + travellers (`followups.ts`). Measurement: stats
companion_start/step/handoff/followup → weekly report «رفيق السفر». Prayer
row in SmartPlanView: 5 across, 3+2 when narrow (was cut at ×1.3).
Checks: tsc, eslint, npm run check 114/0, e2e companion 13/13 (local),
layout gate 360/390/1280 ar+en ×1/×1.3 + iOS/Android UA: 0 sideways, 0 cut,
0 errors (left: 36 px buttons inside the plan sheet, same as the city page).
**PHASE 4 BUILT 9 Dec (same branch, NOT merged; plan
`docs/superpowers/plans/2026-12-09-travel-companion-phase4.md`, Apple: يوافق):**
(1) typed text the device can't read → consent card (own key
`sfr-ai-consent-text`; helpers `src/lib/companion/aiConsent.ts`, budget card
uses them too) → NEW `POST /api/companion/understand` (edge-guard, heavy;
always HTTP 200; 1-day edge cache; `AI_CAPS.companion` 300/day 6,000/month;
`aiJson` low effort, no search, 20 s; tokens logged «companion ai usage») →
fields only, cleaned on the server (`cleanAiAnswer`: our airports/countries,
future dates ≤400 d) and again on the page (`fromAiReading` → `answer()`).
Off / cap / error → «لم أفهم» + tiles. Stats `companion_ai` → weekly report.
Privacy page: section «الذكاء الاصطناعي» (#ai, updated 2026-12-09).
(2) «ملخص رحلتك» (`summary.ts`, `TripSummary`): city, dates, travellers, each
finished service (results link again until its day passes), follow-ups
taken — state `trail`/`fu`/`trip`. No prices, no picks: the flight widget
(shadow root) and partner pages report nothing; recording «احجز» picks on
results pages = later, owner decides. Checks: tsc, eslint, npm run check
123/0, node --test companion 46/0, e2e companion 15/15 (local, no AI call),
walk 360/390 ar+en ×1/×1.3 + iOS/Android UA: 10/10 clean (44 px taps).
**NOT verified: a real AI reading + its cost** (no key locally) → on
staging after merge: type «ابي اسافر مع زوجتي لدبي بعد العيد» etc., read the
Worker log «companion ai usage» → tokens × price → tell the owner.
**LAUNCHED 10 Dec (owner: merge + on for everyone, c73ddba8 + 32f5eb57,
release green):** `DEFAULT_COMPANION=true` (key `sfr-companion-on`;
`?companion=0` hides it on one device) → floating button on site + apps
(checked live: web, iOS/Android UA). **Production has NO AI key** (`/api/ai/
status` ai:false; OpenAI account 0 credit; NEW key «Sfrtna» created 10 Dec with a hard monthly limit, kept by the owner, NOT linked on purpose) → AI
features off: companion free text = device reader only, no consent card
while off (status checked once a visit); plan AI + budget daily costs off too.
To turn on: owner tops up OpenAI, creates a key, Cloudflare sfrtna Runtime
secret `OPENAI_API_KEY` (caps 300/6,000 already in code) → then test one
typed request live + read «companion ai usage» tokens. Owner asked 10 Dec
why OpenAI not Gemini: his 21 Oct decision (Gemini paid tier not open to
individuals in KSA then) — recheck if he wants to switch. Still open: consent
card on the live /budget and plan pages (spec §7.4).
**«رفيق السفر» v2 = THE JOURNEY (owner 15 Dec, MERGED 15 Dec from branch
`claude/companion-journey` (owner approved); **DEFAULT on site + apps since 15 Dec (owner)**,
v1 = `?v=1` (its saved chats + way back keep working)).** Design `docs/superpowers/specs/2026-12-15-companion-journey-design.md`,
plan `docs/superpowers/plans/2026-12-15-companion-journey.md`. Start screen = every
service in 3 groups (احجز 3 · خطّط 5 · جهّز 6; `START_GROUPS` in
`src/lib/companion2/journey.ts`). Flights/hotels/combo open with the forms' first
choices (route; عندي وجهة / اقترح لي; فندق باسمه / مدينة / اقترح), then the forms'
questions, optional ones asked with «تخطَّ». Lists INSIDE the chat = the site's own
page bodies (`HotelResultsBody`, `DiscoverResultsBody` via `useResultParams`):
«اختر هذه الوجهة» → the trip's city → flights/hotels ask only what is left. Flights =
hand-off card to /results (cmp=1, widget never in the chat). eSIM/car = card →
/services. Destinations = continent → country → city in the chat. Leaving to book
→ on return «حجزت؟» once (yes → ✓ in the trip bar) → «التالي لرحلتك» (after a
flight: hotel, plan, transfer, eSIM…; after a hotel: flights first) → «انتهيت»
closes the trip (kept, «أعد فتح الرحلة»). Floating button / results pill → «أكمل
رحلتك إلى …» when a v2 trip is open. Stats: companion_next/_booked/_finish/_resume
(weekly report). Fixed on the way: stats keys lost «:» (now «.»); in the app the
dock covered the last question (overflow-clip); a hotel tapped in the flight + hotel list reopened the flight results (also on main; now src/lib/hotelCardHref.ts). Checks (local): unit 166/0,
npm run check (171/0), e2e companion 26/26 (7 new «companion journey»), layout gate
`scripts/companion/journey-layout.mjs` 7 runs / 56 screens, 0 problems.
LIVE 15 Dec: Madinah hotels chat = page (same requests, 30/30 same order; TEST_PLAN); not yet: suggest/flights live compare (was: needs the site with price keys:
owner approval). **16 Dec: v2 IS THE DEFAULT** on site + apps (ec2c9acb; v1 at `?v=1`),
live e2e 26/26. Owner's diagrams for rebuilding the companion exactly as he wants =
`docs/COMPANION_DIAGRAMS.docx` (17 diagrams, untracked; redraw from his notes).
**17 Dec — COMPANION AS A GUIDED AGENT (owner spec 16 Dec, plan approved «ابدأ بالخطة»),
branch `claude/companion-agent` (46de9631 layers + b8d53d97 screens), MERGED + LIVE 17 Dec
(owner «ادمج وانشر»; 12e88ae3 + fix 4b3270aa, Release green; live e2e companion 28/28 on
sfrtna.com). Fix on the way: the flight sheet missed a seller tapped before the widget's
`load` → now watched from DOMContentLoaded; e2e `pickDay` (days only, next month).**
4 layers in `src/lib/companion2/`: `context.ts` (TripContext), `flows.ts` (14 flows,
FLOWS), `tools.ts` + `siteTools.ts` (ServiceTools, deps injected, LLM-ready manifest),
`orchestrator.ts` (guided now, llm ready). Plan «تخصيص أدق» (start/move/spend/food).
Screens: flights = our /results in a sheet (`FlightSheet`, `?embed=1` → html.embed hides
site chrome; seller tap → clicked_partner), eSIM/car/luggage/compensation =
`PartnerCards` (no price, said), combo tabs, «عرض الكل» everywhere, sticky trip bar,
«من رحلتك» strip, profile prefill, arrival without id → newest open trip
(`latestActiveConv`), kept 365 d / 30 trips, signed in → `saveTrip` on finish/new/«نعم».
Checks (local dev): tsc, eslint, npm run check 182/0, e2e companion 26/27 + 2 new
«companion agent» (full chain) ✓, journey-layout 56 screens 0 problems. The failing
one = v1 «suggest a destination (several countries…)» — fails on production too (old).
**NEXT:** owner's phone check of the flights sheet with live prices (widget inside the
frame); flights in chat are the page in a sheet, not 3–5 parsed cards.
**10 Dec — HOTEL JOURNEY REDESIGN, MERGED + LIVE (owner approved; 9d8a8f0a,
Release green; live journey on sfrtna.com 360/390 ar + 1280 en × 3 hotels:
9/9 same rating + same price card↔page, 0 repeats, 0 errors):** one rating = `src/lib/hotelScore.ts`
(Google /5 first, Agoda /10 only when Google has none, own scale + source
named, never ÷2; settled in the list, kept in the hotel's snapshot → page shows
the card's figure); `ScoreBadge` on cards, page, map, Agoda fallback list.
Location score moved to «الموقع»; Google's review bars hidden under an Agoda
rating. Hotel page: «يبدأ من» = one figure (lowest taxed room/site price, Agoda
before-tax only when nothing taxed) + «اختر الغرفة» (phone bar / desktop
sticky card), NO seller named above the rooms (old «أفضل سعر عند…» box and
«احجز الآن» removed). «عن الفندق» = description (4 lines + «اقرأ المزيد») +
check-in/out + all facilities folded. «الغرف والأسعار»: room cards → sheet
with that room's sellers + «احجز»; under them «أسعار الفندق في مواقع أخرى» =
only sites with no room price (old «أي غرفة» row removed). Card: one feature
line (free cancellation from DataForSEO `free_cancellation_until` per site,
else free breakfast). Page keeps list sellers the full answer lacks
(`withListOffers`). Cancel dates outside today..check-in are not shown.
Links: `siteOffers`/`linkFor` unchanged. Check: `scripts/hotel-journey-shots.mjs`
(local build + production /api; 360/390/1280 ar, 390/1280 en × Shaza,
Rove Downtown, an Agoda-only Madinah hotel): rating card = page 15/15, price
card = page 15/15 (an earlier run: Rove's Agoda twin card before Google's list
came = 1,051 before tax, page = taxed 1,174; list price without sellers, e.g.
Caladium 324 vs page 372, is Google's own list figure), 0 duplicate sellers, 0 partner links above rooms, 0 sideways, exits
captured (Stay22 aid=sfrtna, /api/go/agoda). **Open:** owner's own phone
check; matching by place (≤120 m) can still give a neighbour's prices
(«اية المدينة» once showed Saba Furnished Apartments) — review sameHotel.
**4 Dec (Claude Code) — PROFESSIONAL AUDIT on branch `claude/professional-audit`
(merged 8 Dec):** record + roadmap = `docs/PROJECT_AUDIT.md`
(read §8–§10 only). Fixed there: visa `until` expiry, phone form cut values,
404 plan link, Agoda data workflow (failing since 29 Nov), security headers,
tips card mid-task, results titles. Owner decisions waiting: visa badges vs
the «never state a visa outcome» rule (F2), flights source (F3), merge.
Phase 2 (5 Dec, same branch, §10): RUH skips the widget wait, cabin kept on
every site link, Travelpayouts sub_id per section; supplier study =
`docs/SUPPLIER_RESEARCH.md` (Wego API first; drafts unsent).
**17 Dec — MISSION CONTROL batch 1 BUILT (branch `claude/mission-control`, NOT
merged; owner approved plan + «ابدأ الدفعة 1»):** admin.sfrtna.com, its own host,
never on the site/apps. Files: `ops.js` (Durable Object `Ops`, migration ops-v1:
runs/results 35 d, state, incidents, services, reminders, alerts), `admin/access.js`
(Access JWT checked by WebCrypto in the Worker — ctx.access is NOT given to Workers
with Static Assets; fails closed 503 without ACCESS_TEAM_DOMAIN + ACCESS_AUD;
optional ADMIN_EMAILS), `admin/checks.js` (14 FREE checks, no paid search),
`admin/alerts.js` (Telegram TELEGRAM_BOT_TOKEN/CHAT_ID + Resend to ALERT_EMAIL_TO
or info@sfrtna.com; alert after 2 fails in a row, daily reminder, «عاد للعمل»;
renewals 14/7/3 d), `admin/router.js` + `admin/ui.js` (sections 1, 5, 6; PWA; CSP
self only). Cron `*/10 * * * *` in wrangler.jsonc; monitor.mjs «ops-cron» watches it
via workers.dev `/__ops/heartbeat`. Tests: `npm run test:admin` (JWT cases), local
workerd harness (scratch, not in git): 401/403 cases, forced failure → alert after 2
rounds → recovery, CRUD, renewal, drill, UI 375 px + desktop. **Owner steps after
merge:** custom domain admin.sfrtna.com on Worker sfrtna → Access app (one-time PIN,
owner's email) → Runtime vars ACCESS_TEAM_DOMAIN, ACCESS_AUD → Telegram bot secrets.
Then live: forced failure via «تشغيل فشل مفتعل». Next: batch 2 (tracking).
**17 Dec — LIVE + owner steps done:** admin.sfrtna.com on Worker sfrtna, Access
app «admin» (policy «Owner only», sign-in with Cloudflare), Runtime SECRETS
ACCESS_TEAM_DOMAIN/ACCESS_AUD (Text vars are wiped by each wrangler deploy). Owner
signed in, 33 rounds green. «0 ms» fixed (da92bda5: Worker clock moves only on I/O
→ «—»). Left: Telegram bot secrets, live forced-failure test.
**«التغطية والمخزون» LIVE 17 Dec (918d4156, Release green; check fix cc65171b green
on re-run — the first run failed on the flaky e2e «companion agent» seller tap):**
city check now /ar/attractions/TR/istanbul; every page check fails on Next's
«NEXT_HTTP_ERROR_FALLBACK;404» marker (a streamed notFound() keeps 200 in the Worker).
`src/lib/supply.ts` records, server-side as routes answer real searches (smoke
excluded, waitUntil), each DIFFERENT priced item per partner/day → Ops table
`supply` (35 d): hotels per site (hotel-prices, agoda-hotels/-rates/-sweep; Agoda
keyed a:<id>), flight sellers + airlines (flight-fallback), Viator activities.
TP widget flights = not measured (partner frame). Agoda catalogue =
`public/data/agoda/summary.json` from `scripts/agoda/catalog-summary.mjs` (release).
Admin `/api/supply` + section; clicks per partner 7 d (stats «partner»).

**18 Dec — OWNER «ابدأ بالكل»: control centre batches 2, 3, 4 APPROVED.**
Brief, rules and what each batch holds = `docs/MISSION_CONTROL.md` (read it
whole, it is short). Order: owner's Telegram steps + live drill (in that file),
then batch 2 → 3 → 4, each on its own branch, merged only on the owner's word.

**18 Dec — BATCH 2 LIVE (merge d7acde96, Release green 00:23Z; live: pages 200,
privacy text, admin API → Access, a real Chrome tab sent `{"live":1}` once a
minute). Built on branch `claude/mission-control-batch2`:**
sections 2 (KPIs: pages open now, visits/searches/clicks 1/7/30 d, accounts,
funnel, 30-day visits bars, platforms web/iOS/Android, device, source, lang),
4 (searches by kind, top destinations/origins/hotel cities/hotels, «البحث بلا
نتائج» = our routes' empty answers per kind + places) and the error log in 6
(browser/app errors + server 5xx, check «error-rate»: ≥10 server or ≥30 client
in the last complete 10 min, 2 rounds → alert). Files: ops.js (tables live,
answers, errlog), accounts.js (statsDigest, usersSummary), src/lib/pulse.ts
(ping once a minute while visible, no id; reportError ≤3/page), opsRecord.ts,
/api/stats (live, e), edge-worker noteServerError, admin /api/pulse. Privacy
text updated (18 Dec). Checks: npm run check 194+8/0, eslint, workerd harness
(401/403, counts, invalid rows refused), admin page 375 px: 0 sideways, 0 small
taps, 0 console errors. NOT verified: the ping/errors from a real browser
(sfrtna.com only) → after merge, read the live tile and error log.

**18 Dec — COMPANION REDESIGN (phases 1–3) LIVE (owner «ادمج وانشر»; 22a789e8, Release green):**
every service step by step like the forms (answers as lines with «تعديل», one card a step, big buttons);
flights = cards in the chat (hidden /results?embed=1&feed=1 feeds them), «احجز» + every link in the chat
opens a new tab; «هل أتممت حجز …؟» per service; «أكمل رحلتك إلى …» after each. Gates:
scripts/companion/flight-layout.mjs + services-layout.mjs (paid APIs cut off). Known limit: iOS app opens
our own target=_blank pages in the main webview (native createWebViewWith) — conversation kept, needs a
native change to stay. Owner phone check pending.
**19 Dec — «LINK EVERY SITE» started (owner approved; target 409 sites, 29
visible today, 380 left).** Rule for every product: card = cheapest price;
«احجز» = every site with its live price + button; none unpriced. Phase 1
flights merged (582db869): FlightSellersSheet, src/lib/sellerList.ts,
flightSellers.ts (own-site links for 6 airlines + Almosafer), sellers asked
for everyone (`sellers=1`). Checks + what to verify live: TEST_PLAN last
section. NEXT: same window for hotels, then services (unpriced ones hidden).

**19 Dec — OWNER: no paid data plan now** (few visitors): finish linking every
site first, then one speed test and a pay / do not pay list. Flights: the
sellers source is capped at 28 calls a day (7–28 searches); past it a new
search shows Google alone. Hotels «احجز» = every site: LIVE 19 Dec.
**19 Dec — SERVICES: NOTHING WITHOUT A PRICE (branch `claude/all-sellers`,
waiting for the owner's «انشر»).** 17 partners hidden everywhere (+ Klook tours,
KAYAK cars); car hire, luggage and flight compensation left the pages and
«رفيق السفر» (13 tiles) until a partner gives live prices. Back WITH prices:
Airalo (`airalo.ts`, its public price file, 6 h; `/api/esims`, EsimOffers) and
WeGoTrip (`wegotrip.ts`, 161 cities, one list with Viator). Count now: 12 shown
with a price, 397 left of 409. NEXT: intui transfers (API key: owner asks
Travelpayouts support), then phase 2. Register: PARTNERS.md «19 Dec».
**الخطوة التالية: Opus 5.5** — control centre (docs/MISSION_CONTROL.md):
Telegram step 1 (owner); then batch 3. After it: Sonnet mail chat first: ask Agoda Partners
support (INBOX «For the mail chat 3 Dec»); then FULL SUPPLY step 2 (every
product of every partner), 3 (flights: owner decision on Scrapingdog plan), 4.
