# Sfrtna — test plan (every section, before "ready")

Owner's rule (13 Oct): test every scenario, small and large, on the site AND
the phone layout AND the app, before saying a section is ready. Record the
result and the time for each line. A section is done only when every line
passes; screenshots (desktop + 390 px phone) go to the owner with the report.

How to test (see PROJECT_NOTES "Testing note"):
- The Chrome test window must be **visible** (a hidden tab throttles timers to
  once a minute — timings and screenshots are then wrong).
- Phone width: the window is maximized and can't be resized, so load the page
  in a same-origin `<iframe>` 390 × 844 and screenshot it.
- Timings: a probe started right after navigation records, every 250 ms:
  first partner card, first card of ours, search done.
- Automated: `scripts/e2e.mjs` (GitHub, after each deploy + every 6 h).

## Section 1 — flight search

Route used unless said: RUH → IST, 1 adult, SAR. Dates 30–45 days ahead.

| # | Scenario | Expected | Result |
|---|---|---|---|
| 1.1 | Round trip, budget 8,000, no preferences | Pick card ≤ 20 s, plane bar until done, "remaining budget" correct (budget − price) | ✅ 13 Oct: partner 9.6 s, pick 18 s, done 36 s; remaining = budget − price |
| 1.2 | Round trip, budget 8,000, direct | Every card ours shows «مباشرة»; tab and list too | ✅ 13 Oct: all direct (Turkish/Pegasus) |
| 1.3 | Round trip, budget 8,000, bags | Every card shows «الأمتعة مشمولة» | ✅ 13 Oct (with 1.4) |
| 1.4 | Round trip, budget 8,000, direct + bags | Both on every card; no early "nothing matches" while matches are still loading | ✅ 13 Oct after fix (early question waited for 100 flights; showed at 6 s before) |
| 1.5 | Round trip, budget 300 (too low) | "None within budget" card on the page at once with cheapest found and how much over; dialog at the end; time noted | ✅ 13 Oct: card 7.4 s (cheapest 786 → 747 as it ran), dialog 23.9 s |
| 1.6 | Round trip, no budget | Our cards, title «أفضل رحلة لتواريخك», no budget lines | ✅ 13 Oct after fix (labels said «ضمن ميزانيتك» without a budget) |
| 1.7 | One way, budget 3,000 | Pick card, one leg only on cards | ✅ 13 Oct (RUH → JED one leg) |
| 1.8 | One way, no budget, direct | All shown direct | ✅ 13 Oct: 11 direct of 200, all shown direct |
| 1.9 | Route with no direct flight (RUH → LIS), direct | Question on the page after ≥ 100 flights, dialog at the end, «نعم» shows others with the amber line, «لا» goes to the form filled in | ✅ 13 Oct: dialog at end, «نعم» shows others + amber line |
| 1.10 | Multi-city 3 flights, budget 9,000 | 3 tabs; tab 1 live; «احجز» on tab 1 saves the fare; tab 2 shows "picked X · left Y" and its budget = 9,000 − X | ✅ 13 Oct: tab 1 picked 373 → tab 2 budget 8,627, after 1,115 pick 7,512 left |
| 1.11 | Multi-city form | Flight 2 can't be dated before flight 1; changing flight 1 later clears an earlier flight 2; calendar names the flight | ✅ 13 Oct by hand + e2e: days before flight 1 blocked; calendar names the flight |
| 1.12 | Old /multicity-results link | Forwards to tab 1 with all answers | ✅ 13 Oct + e2e |
| 1.13 | Discover round trip / one way / flight+hotel / hotel only | Destinations listed; «اعرض السعر الحي» carries budget + preferences | ✅ 13 Oct after fix: hotel-only cards lead with the hotel; budget label per type |
| 1.14 | Discover routes (2 and 3 countries) | Each flight button opens the multi-city tabs with the whole budget | ✅ 13 Oct + e2e: 72 flight links with legs + budget |
| 1.15 | Children + infant (2 adults, 1 child, 1 infant) | Widget code `…211`; card says 4 travellers | ✅ 13 Oct: code …211, «4 مسافرين» |
| 1.16 | Past date in the link | "Date passed" notice, no search | ✅ 13 Oct after fix (hotel offer was shown for past dates) |
| 1.17 | Price check | Our card price = the partner's price on its offer page (no click recorded as a booking: compare the widget card) | ✅ 13 Oct: card 747 SAR = cheapest offer (Turna.com 747) on the partner panel |
| 1.18 | Edit search | Opens the form with every answer filled (round trip, one way, multi-city legs) | ✅ 13 Oct after fix: every answer filled; now lands on the form |
| 1.19 | English page | Same as 1.1 and 1.10, left-to-right, English labels | ✅ 13 Oct after fix: times/days/cities/waits were Arabic in English cards |
| 1.20 | Domestic (RUH → JED) | No visa line, no currency line | ✅ 13 Oct: no visa, no currency |
| 1.21 | Phone 390 px | Header: trip card + one swipe line; tabs one line each; cards readable; nothing cut | ✅ 13 Oct after fixes: short date range, travellers as number, card 471 → ~385 px, price beside button |
| 1.22 | App (UA SfrtnaApp/Android, `html.in-app`) | Same as 1.21 with the tab bar; nothing hidden behind it | ✅ 13 Oct: same as 1.21 with tab bar |

Fixes found by this run (13 Oct): early preferences question; return date
cut on phones; emoji flags shown as letters (4 places); footer called
prices estimates; no-budget wording; edit search landed on the hero;
multi-city tab 2 currency in Turkish lira; hotel offer on a past date;
English cards in Arabic; discover hotel-only led with flights; flight
card too tall on phones.

Automated (GitHub, 49f1e12): API check 18/18 ✓, browser 7/7 ✓ — the flight
widget returns no flights on the workers.dev address (domain-bound), so
flight answers are tested by hand on sfrtna.com (above).

## Section 2 — hotel results (13 Oct, owner's decisions of the afternoon)

| # | Scenario | Expected | Result |
|---|---|---|---|
| 2.1 | «اقترح لي فندق» Istanbul, 20–23 Nov, 2 adults | Our cards (no English widget): photo, stars, rating + reviews, km from centre, check-in/out, amenities, lowest price for the stay | ✅ 13 Oct live: 20 cards, e.g. Skalion 0.9 km, 793 SAR |
| 2.2 | «الأسعار في كل المواقع» on a card | Every site's price, cheapest first; cheapest + partners + known names in view, rest folded; button «عرض السعر» | ✅ 13 Oct: 12 sites, KAYAK 793 → Expedia/Hotels.com 1,196, «عرض 8 مواقع أخرى» |
| 2.3 | A non-partner site's button | Lands on the same hotel, same dates, same guests | ✅ 13 Oct: KAYAK → Skalion Hotel, 20–23 Nov, 2 adults |
| 2.4 | A partner's button (Expedia/Hotels.com/Booking/Agoda) | Stay22 Allez → the hotel itself | ✅ 6 Oct (unchanged links); re-check by owner |
| 2.5 | Free breakfast badge | Only for "Free breakfast", not "Breakfast ($)" | ✅ fixed after the live run (paid breakfast showed the badge) |
| 2.6 | Clicktrip.com etc. | Not pinned as a "known name" | ✅ fixed (matched "trip.com") |
| 2.7 | Free allowance paced out | One line + partners' widget, no number | not tested live (needs the allowance used up) |
| 2.8 | Named hotel («لدي فندق محدد») | Same every-site rows on its page | to test by owner |
| 2.9 | Phone 390 px / app | Card stacks (photo on top), buttons reachable | to test by owner (phone screenshot) |
| 2.10 | Coverage (owner: "only 20 hotels?") | Never fewer than the partners' full list | ✅ 13 Oct after fix: our 20 cards + «عرض المزيد» (page 2 = 20, 16 new; token «CBI=» was refused by a too-strict check — fixed) + the partners' full city list under them, always |

## Section 5 — destinations page (13 Oct)

| # | Scenario | Expected | Result |
|---|---|---|---|
| 5.1 | City page (Istanbul) | One row: المعالم (count) · الخريطة · خطة سياحية · الأنشطة والتذاكر · خدمات رحلتك · download GPX/KML | ✅ 13 Oct live: all six in one row |
| 5.2 | «خدمات رحلتك» tab | eSIM, transfer, car, luggage — every partner | ✅ 4 rows (Airalo/Yesim/Saily · Kiwitaxi/Welcome Pickups/intui/GetTransfer · Localrent/GetRentacar/Economybookings/QEEQ/Auto Europe · Radical Storage) |
| 5.3 | «الأنشطة والتذاكر» tab | Activity partners (+ tours when any) | ✅ GetYourGuide, Tiqets, Klook, KKday, WeGoTrip |
| 5.4 | Phone 390 px | Row scrolls sideways, sticky under the header | ✅ 13 Oct iframe 390 px: row one line, scrolls |
| 5.5 | «خطة سياحية» tab | Scrolls to the planner | to test by owner (needs a visible window) |
| 5.6 | App (html.in-app) | Same as 5.4 with the tab bar | to test by owner |

## Section 6 — travel tools (13 Oct)

| # | Scenario | Expected | Result |
|---|---|---|---|
| 6.1 | /ar/services, type «تركيا» | Lists Turkish cities; pick one → services | to test by owner (typing) |
| 6.2 | /ar/services?code=TR&city=istanbul | Every service row | ✅ 13 Oct live: 5 rows, all partners |
| 6.3 | Menu, footer, app «المزيد», home tools | «خدمات رحلتك» link everywhere | ✅ menu + footer seen live |

## Section 3 — trip plan, one engine (13 Oct)

| # | Scenario | Expected | Result |
|---|---|---|---|
| 3.1 | Travel tools → «خطتك السياحية» | City (picked) + the site's calendar + «أنشئ لي خطة» / «أختار بنفسي» | ✅ 13 Oct live: fields and both buttons |
| 3.2 | Istanbul 20–23 Nov, «أنشئ لي خطة», «بدون تفضيل» | 4 days, real named places, near each other per day, no cost | ✅ 13 Oct live: 16 places in 4 days (Taksim/Galata day, Sultanahmet day …) |
| 3.3 | Dates carried from the address | Calendar shows 20 → 23 Nov | ✅ |
| 3.4 | Meals per day | 2 nearest restaurants, halal tag when known | ⏳ restaurants are being collected (workflow «Restaurants», ~3 h); re-test after |
| 3.5 | PDF / Google Maps file | Print to PDF, KML download | ✅ buttons present (unchanged); PDF to test by owner |
| 3.6 | Save to account | — | ⏳ needs accounts (Google/Apple/email) — owner decision on the storage |
| 3.7 | Phone / app | Sheet as bottom sheet, calendar usable | to test by owner |

## Phone speed (14 Oct, workflow `mobile-speed.yml`, Lighthouse mobile)

Simulated runs on GitHub swing by seconds (same page 2.2 s / 5.4 s); judge
on the applied-throttling run (Chrome really slowed to phone CPU + 4G) and
the median of three. Before = old report (13 Oct), after = 14 Oct 01:00.

| Page | LCP before (1 run) | LCP after, applied throttling | Median of 3 simulated (runs) |
|---|---|---|---|
| /ar | 2.4–6.3 s, TBT up to 2.5 s | 2.3 s, TBT 440 ms | 2.8 s (2.3 / 2.8 / 5.4) |
| /ar/attractions | 5.7 s | 2.3 s | 2.2 s (2.1 / 2.2 / 2.2) |
| /ar/attractions/TR/istanbul | 2.1 s | 2.1 s | 3.5 s (2.0 / 3.5 / 4.3) |
| /ar/seasons | 5.0 s | 2.2 s | 2.5 s (2.5 / 2.5 / 2.7) |
| /ar/services | 2.3 s | 2.0 s | 3.5 s (2.0 / 3.5 / 4.7) |
| /ar/itinerary | 4.7 s | 3.0 s | 4.9 s (2.3 / 4.9 / 5.6) |
| /ar/visa | 5.9 s | 2.7 s | 5.1 s (2.5 / 5.1 / 5.4) |
| /en/visa | — | 2.5 s | 4.7 s (2.2 / 4.7 / 4.8) |

/ar/seasons, 14 Oct (packed months): HTML 725 → 217 KB raw, 64 → 51 KB gz
(local build). Same text before/after in month view, 6 month windows and the
Istanbul year view (ar + en, 390 px), no page errors. Lighthouse re-run on the
deploy (33c8fac, 14 Oct), applied throttling: /ar 2.1 s, attractions 1.9 s,
Istanbul 1.9 s, seasons 2.0 s (was 2.2), services 1.9 s, itinerary 2.0 s
(was 3.0), /ar/visa 1.9 s (was 2.7), /en/visa 1.9 s — every page under 2.5 s.
`mobile-taps.yml` on the same deploy: passed.

Also checked: local build — 11 pages hydrate at 390 px with no errors, only
the page's language in its HTML, no dictionary text in any JS chunk; home
«تصفّح كل وجهات أكتوبر (78)» opens all 78; e2e 7/8 locally (route
suggestions need fare data), live site check: API ✓, browser ✓ except the
stale calendar test (fixed). `mobile-taps.yml` on the new code: 28 page
checks, no errors; "no effect" only on already-selected items (active tab,
chosen amount, current language).

## Climate data published (14 Oct, afternoon)

| # | Check | Result |
|---|---|---|
| C.1 | Accuracy test (leave-own-station-out, ±2 °C) | ✅ highs 91 % calibrated / 88 % regional; lows 85 / 84 % |
| C.2 | Season tests (`npm run test:seasons`) | ✅ 25/25 |
| C.3 | Old 144 cities: months keeping their class | ✅ 92.2 %; 1 two-class jump (Al Wakrah Oct, 35.1 → 37 °C) |
| C.4 | Gabala (lone-station bug) | ✅ Jan 4.2 / Jul 28.5 °C (was 9.3 / 32.7) |
| C.5 | 68 newly rated cities read by hand for impossible values | ✅ one found (Valletta July 27.5 °C) → withheld |
| C.6 | Local build at 390 px: /ar/seasons, Gabala year view, home | ✅ October 110 cities, no page errors |

## Owner's notes of 20 Oct — live checks (sfrtna.com, after each deploy)

| # | Scenario | Result |
|---|---|---|
| 20.1 | Flight filters RUH→IST 24 Nov–1 Dec: stops / features / outbound+return time / airlines / booking sites, counts per option | ✅ stops «مباشر» 32/200, all cards direct; time 18–24 → 22; airlines with "from" price; 18 booking sites with each one's cheapest |
| 20.2 | Booking-site filter drives the partner's own filter | ✅ Qatar → 31 flights, + Lufthansa → 33, «إلغاء الفلاتر» → 200 (after a sync fix: one click per second, kept in sync while chosen) |
| 20.3 | Night flights definition | ✅ fixed: in the air 1–5 am or an overnight stop (was any 0–6 am departure/arrival → 14/200) |
| 20.4 | Discover RUH 10–17 Dec, 6,000, kinds beach+city | ✅ 32 cards; continent pill (آسيا 20 · أوروبا 3 · أفريقيا 9), Asia → 20, + beaches → 11 |
| 20.5 | Named hotel (Hilton Riyadh Olaya, 24–27 Nov) | ✅ Arabic title «هيلتون الرياض العليا», cheapest Booking 2,974 + «احجز الآن», «قارن الأسعار في 8 مواقع» each with price + button; key features row; no «ابحث لدى بقية شركائنا» |
| 20.6 | Hotel name search Arabic | ✅ «هيلتون الرياض» → Arabic names + Arabic area («الرياض، السعودية»); names with no known Arabic stay in their own spelling |
| 20.7 | Flight + hotel (RUH→IST, 2 adults, flight 6,000, hotel 4,000, 4★, breakfast) | ✅ two budgets bar, flight results, «فندقك في إسطنبول» 18 cards all 4★ + free breakfast, ≤ budget |
| 20.8 | Home: combo choice, 390 px | ✅ form, hotel block, both budget hints readable (224 / 192 px fields) |
| 20.9 | App (html.in-app, 390 px): home photo top 62 svh, navy below, Book tab | ✅ no white area; Book now opens the flight form directly (next deploy) |
| 20.10 | Built-in browser on the owner's PC: flight partner did not load → fallback card shown | note: same network issue as 13 Oct; Chrome loads it |
| 20.11 | Not tested live | install banner (no store link yet — hidden by design), first-launch intro (needs the app), photos (Pexels resets 25 Oct) |

## Whole-site phone audit (20 Oct, `ux-audit.yml` → branch `ux-audit-results`)

26 pages × iPhone 13 + Pixel 7 × browser + app (app user agent), screenshot each.

| Check | Run 1 | Run 3 (after fixes) |
|---|---|---|
| Sideways scroll / off-screen | 0 | 0 |
| Blurry photos (real pixels vs screen) | every photo hero ×2.6–4 | 0 (portrait crops `public/hero/<id>-p<w>.webp`) |
| Dead ends (no price, "search elsewhere") | flight fallback, hotel page, discover unpriced | 0 |
| Tap targets < 32 px | chips, switches, currency, maps, counters | map pin 28 px, map chips 32 px → fixed after run 3 |
| Empty screens | seasons (app), account (app) | account only (sign-in methods) |
| Page errors | 0 | 0 |


## Accounts and membership — 21 Oct (local workerd + Playwright, 390 px, signed-in session seeded)

| Check | Result |
|---|---|
| ♡ signed out on city page → sheet with the six benefits + «أنشئ حسابك مجاناً» | ✓ |
| ♡ signed in → toast «حُفظت في مفضلتك ✓», aria-pressed, item stored | ✓ |
| Trip saved (API), «حسابي»: رحلاتي, countdown, checklist; ticking «الفندق» persists | ✓ |
| Profile (JED, direct, 4★) saved; home flight form opens with JED (beats the nearest-airport guess) | ✓ |
| Home «رحلتك القادمة إلى إسطنبول» card, next step + «رحلاتي» (phone layout fixed) | ✓ |
| App hand-off: /ar/account/app?c= → «المتابعة إلى التطبيق باسم …» → sfrtna://auth?code=…&lang=ar | ✓ |
| App context: /ar/account?app_code= + verifier → signed in; same code again → 400 | ✓ |
| More sheet (app UA): language first, then sign-in with subtitle | ✓ |
| DO unit run: wrong verifier, reuse, 20-search cap, delete account removes items | ✓ |
| Not testable here: native Custom Tab + deep link on a phone (needs the new APK), silent Google (needs Android OAuth client), email codes (needs RESEND_API_KEY) | owner |

## Suppliers directory — 8 Nov 2026 (links checked by hand in Chrome)

Trip used: RUH → IST, 10–17 Dec 2026, 2 adults + 1 child (7). Each URL shape
in `src/lib/suppliers.ts` was opened and the site's own search box read back:

| Site | Route | Dates | Party | Result |
|---|---|---|---|---|
| Google Flights (`hl=en`, q in words) | ✓ | ✓ | 3 | ✓ (`hl=ar` → empty form ✗, fixed) |
| Google Flights + «on flynas/Saudia» | ✓ | ✓ | 3 | airline chip set ✓ |
| Almosafer `/RUH-IST/d1/d2/Economy/2Adult/1Child` | ✓ | ✓ | 3 | ✓ (shape from its own form) |
| Trip.com `showfarefirst` | ✓ | ✓ | 3 | ✓ |
| KAYAK flights `/children-7` | ✓ | ✓ | 3 | ✓ |
| Expedia `Flights-Search` | ✓ | ✓ | 3 | ✓ |
| KAYAK hotels `Istanbul,Turkey/…/1children-7` | ✓ | ✓ | 3 | ✓ |
| Google Hotels (q in words) | ✓ | ✓ | — | party not read from q |
| KAYAK cars `/IST/d1/d2` | ✓ | ✓ | — | ✓ («Turkey» text → Turkey NC ✗, so airport code) |

Not linked (domain refused by the checking browser, shape unproven): Wego,
Momondo, Kiwi.com, Klook, Airbnb. Skyscanner kept as before (page opened,
not readable).

### Airlines' own booking links — round 1 (8 Nov 2026, Chrome)

Same trip. Rule: an airline gets its own link only if the link opens its
results with route + dates + party; else it keeps Google Flights «on X».

| Airline | Shape tried | Result | Decision |
|---|---|---|---|
| flynas | `booking.flynas.com/#/booking/search-redirect?origin&destination&currency&departureDate&returnDate&flightMode=round\|oneway&adultCount&childCount&infantCount&culture&locationsource=SA` (names read from flynas.com's own `flight-search-js`) | today's date (DMM→MED 8 Nov) → results with 2 ad + 1 ch ✓; ANY future date (DMM→MED, JED→SAW, RUH→IST/SAW, 10–17 Dec; RUH→JED 20–25 Nov) → «Invalid departure date» ✗ | keep Google |
| Saudia | Search on saudia.com (RUH→IST 10–17 Dec, 2 ad + 1 ch) → results at `saudia.com/en-SA/booking` with NO search data in the URL (state in session storage; last search also in localStorage `LASTTWORECENTSEARCH`). Bundles (Angular/Sitecore JSS) read no origin/date/pax from the URL; the only meta flow is `GOOGLE_WEGO` (order made by Google's own integration, not a public link) | same URL in a fresh tab → bounced to home ✗. Search itself works: 12 results, 2 non-stop (10:30, 14:20) | keep Google |
| Qatar Airways | `qatarairways.com/app/booking/flight-selection?widget=QR&searchType=F&addTaxToFare=Y&minPurTime=0&selLang=ar\|en&tripType=R\|O&fromStation&toStation&departing&returning&bookingClass=E&adults&children&infants&ofw=0&teenager=0&flexibleDate=off&allowRedemption=N` (copied from the URL its own widget opened) | fresh tab: RUH→IST RT 10–17 Dec 2+1 en → 15 results ✓; JED→IST RT 12–20 Dec 2+1 **ar** → 15 results ✓; DMM→LHR **OW** 15 Dec 1 ad + 1 inf ar → 15 results ✓ | **own link** (`OWN_SITE` in suppliers.ts) |
| flyadeal | flyadeal.com Angular app (`main.*.js`): `/search-flight` reads only login/pnr flags from the query; the search lives in session storage `flightSearch`, then `/select-flight` | no URL form of a search ✗ (and the search hung on its loader 30 s in Chrome, 8 Nov) | keep Google |

### Airlines' own booking links — round 2 (8 Nov 2026, Chrome)

| Airline | Shape tried | Result | Decision |
|---|---|---|---|
| Emirates | `www.emirates.com/booking/search-results/?pub=/sa/arabic\|/sa/english&seldcity1&selacity1&selddate1=10 Dec 26&seladate1=17 Dec 26&seladults&selchildren&selinfants&selcabinclass=0` (names read from its own `searchResultsPayloadTransformer`; no `seladate1` = one way) | fresh tab: RUH→IST RT 2+1 ar → «العودة · 3 من المسافرين», 22 options, lowest total SAR 4,546 = the site's own search (22 options, SAR 4,546) ✓; DMM→LHR OW 1 + infant en → «One way · 2 passengers» ✓ | **OWN LINK** |
| Etihad | `digital.etihad.com/book/search?LANGUAGE&CHANNEL=DESKTOP&B_LOCATION&E_LOCATION&TRIP_TYPE=R\|O&CABIN=E&TRAVELERS=ADT,ADT,CHD&TRIP_FLOW_TYPE=AVAILABILITY&SITE_EDITION=EN-SA&DATE_1=202612100000&DATE_2=…` (shape = its own `OneAUrlStaticParams`) | first cold visit → bot-check page «Pardon Our Interruption» ✗; after etihad.com set its cookies → results RUH→IST 10–17 Dec, 3 guests ✓ | keep Google (a traveller arriving cold would hit the bot check); re-test cold later |

### Airlines' own booking links — round 3 (8 Nov 2026, Chrome)

| Airline | Shape tried | Result | Decision |
|---|---|---|---|
| flydubai | `flights2.flydubai.com/{en\|ar}/results/{rt\|ow}/a2c1i0/RUH_IST/20261210_20261217?cabinClass=Economy&isOriginMetro=false&isDestMetro=false&pm=cash` (the URL its own search lands on) | new tab: RUH→IST RT 2+1 en → same party and dates, lowest total SAR 7,815, first options SAR 996 / 1,950 = the site's own search (owner's screenshot, 3 outbound options); DMM→DXB OW 1 + infant ar → «2 مسافرين» ✓. Tested in a browser that had already visited flydubai.com, so a truly cold visit is not proven | **OWN LINK** |
| Turkish Airlines | RUH→IST 10–17 Dec 2+1 through its own form | results URL = `availability-international/?cId=<session id>`, carries no route, dates or party ✗ | keep Google |
| Gulf Air | `flights.gulfair.com/flights?adt=2&cabin_class=A&chd=1&departure_date=20261210&destination=IST&flight_type=return&inf=0&locale=en&origin=RUH&return_date=20261217&tnn=0` (the URL its own search lands on) | Chrome tool refuses gulfair.com; in the built-in browser its own search → URL carries the full trip, but the page = bot check «Pardon Our Interruption» (HTTP 405, CAPTCHA). CAPTCHA not solved there. Owner's normal browser 9 Nov: same URL → results RUH→IST, Thu 10 – Thu 17 Dec, 3 passengers, first option SAR 4,417.50 economy, no bot check ✓. One-way and Arabic untested | **OWN LINK, round trip only** (one-way keeps Google; page in English) |

| Kuwait Airways | Its own form, DMM→IST RT 2+1 (its calendar opened on May 2027 and would not go back, so 15–21 May 2027 was used) | results URL = `digital.kuwaitairways.com/booking/availability/0`, carries no route, dates or party ✗ | keep Google |

### Airlines' own booking links — round 4 (9 Nov 2026, Chrome)

| Airline | Shape tried | Result | Decision |
|---|---|---|---|
| Oman Air | Its own form, RUH→IST RT (10 Dec–14 Jan, 1 adult: the calendar jumped when picking the return; the shape was the question) | results URL = `book.omanair.com/flights/outbound`, carries no route, dates or party ✗ | keep Google |
| Royal Jordanian | Its own form, RUH→IST RT 9–16 Dec 2+1 (9 Dec = a misclick) → results OK; URL = `booking.rj.com/plnext/royaljordanianB2CDX/Override.action` with site settings only, no route, dates or party. Hand-built link with the usual Amadeus names (`B_LOCATION_1`, `E_LOCATION_1`, `B_DATE_1`, `TRAVELLER_TYPE_n`…), new tab, 2 tries | tab went back to New Tab both times ✗ | keep Google |
| Pegasus | Guessed link `web.flypgs.com/booking?…` RUH→SAW RT 2+1 | blank page after 10 s; a guess, so no conclusion | retest through its own form (it flies SAW, not IST) |
| Pegasus (retest) | Its own form RUH→SAW RT 10–17 Dec 2+1 → `web.flypgs.com/booking?language&adultCount&childCount&arrivalPort&departurePort&currency&dateOption=1&departureDate&returnDate`. Same link typed by hand: RT 2+1 ar SAR → route, dates, 2 adults + 1 child ✓; DMM→SAW OW + infantCount=1 ar SAR → route, date, SAR 677 ✓ (infant count not seen on the page) | **OWN LINK**; IST → SAW in code |
| EgyptAir | Its own form RUH→IST RT 10–17 Dec 2+1 → results OK, 10 Dec from SAR 3,619.50; URL = `onlinebooking.egyptair.com/plnext/egyptAirDX/Override.action#/FPOW`, no route, dates or party (the page passes a brief bot-check «Pardon Our Interruption»). Hand-built Amadeus link (SITE=BAYLBNEW) RUH→IST looked right, but a second link JED→CAI OW ar showed the SAME RUH→IST page: the session answered, not the link ✗ | keep Google |
| Etihad (retest) | Round-2 link, owner's normal browser, private window, 9 Nov 12:42: RUH→IST 10–17 Dec, Guests 3, fares from SAR 2,866 ✓ no bot check | **OWN LINK**, round trip, English, no infants (one-way, ar, infants untested) |


Notes: flynas flies to SAW, not IST (a link would also need the airport
swap). The redirect must be a fresh page load (a hash change from inside
booking.flynas.com is ignored). Still to test:
Emirates, Etihad, flydubai, Gulf Air, Turkish, Kuwait, Oman Air, RJ,
EgyptAir, Pegasus. Saudia notice seen 8 Nov (owner's business call, not
code): «Riyadh flights update» — Saudia flights to/from Riyadh currently
operate via Al-Qassim (ELQ) and Dammam (DMM) with a Saudia bus to/from
Riyadh; its results show the airport and bus times. Test: a session-only
site (results URL carries nothing) = keep Google; check by opening the
results URL in a fresh tab. Tip: read the site's own search script for the
redirect URL (as done for flynas) instead of guessing names.

## Plan depth round 1 — closed 18 Nov 2026 (`node scripts/coverage/depth.mjs`)

| Measure | 17 Nov before | 18 Nov after |
|---|---|---|
| Cities with no smart plan (guide < 6) | 45 | **0** |
| Cities with guide < 15 | 102 | 12 (small capitals / islands: Port Moresby 11, Gaborone 10, Suva 10…) |
| Guide places with an Arabic name | 7,713 / 19,700 | 9,482 / 21,685 (names backlog via daily runs) |
| Halal-tagged restaurants | 885 (181 cities none) | same — fills as scheduled restaurant runs refresh |

Spot-check (data, written places / with Arabic name): Bali 39/39, Cappadocia
39/39, Ella 28/28, Langkawi 25/25, Hong Kong 41/41. Found: the area itself as
a stop (Ella «Sri Lanka», Langkawi «Langkawi», Hong Kong «Hong Kong Island")
→ `scripts/guide/selfPlace.ts`, 35 entries removed in 33 cities; Bled Island
and Malacca Island (sights) kept; Victoria Falls kept. Labuan Bajo writer
timed out twice (first model hangs when its day is spent) → a timeout now
hands the batch to the next model; 13 places written.

## «خريطتي» (G) — 18 Nov 2026

Local (next dev + Chrome, iPhone 13, marks seeded): world / Türkiye zoom /
cities view / share picture 1080×1350 checked by eye; no console errors.
`ux-audit.yml` run 44202962790 (iPhone 13 + Pixel 7, web + app): page loads;
only finding = taps < 44 px (continent chips, country rows, ticks) → fixed.
Not testable here: signed-in save (account DO) — owner checks on the phone.

## Round 2 «مدن أكثر» batch 3 — published 18 Nov 2026

- Live cities 365 → **413** (133 countries; `python3 scripts/coverage/check.py`:
  centre/airport/places/hotels 413/413, climate 410/413 = madeira, kazbegi,
  valletta withheld as before). Release 44388721046 green (attempt 2; attempt
  1 = two external «fetch failed», all other checks passed).
- Added per country: LK +5 (4 → 9), SA +9, TR +5, GE +3, AZ +3, MY +2, ID +3,
  TH +3, EG +3, AE +2, JO +2, OM +2, HU +1, UZ +1, FR +1, IT +2.
- Waiting (8 of 56): negombo (hotel names: Overpass failed twice; re-run
  dispatched); climate-withheld uzungol, mestia, jajce, konjic,
  genting-highlands, zell-am-see, hallstatt.
- Climate accuracy after adding 25 test cities (leave-own-station-out):
  highs station-calibrated MAE 0.82 °C, 92% within ±2 °C (was 91%); regional
  87% (was 88%); lows unchanged (84%).
- Rain fixed on the live site: Lahore 2,038 → 699 mm/yr, Guatemala City
  3,414 → 1,317 (station tables rejected, `data/station_rejects.json`).
- Depth right after publish (`node scripts/coverage/depth.mjs`): the 48 new
  cities have guide 0 / no smart plan until guide run 44388736207 (task deep)
  finishes — re-measure then.
- **19 Nov re-measure (after guide 44388736207 + reruns):** live 414
  (Negombo published, 8ed58c9). No smart plan: 5 → **1** (umluj — open data
  holds 3 places; nothing invented). Fixes: al-baha writer timeout → rerun;
  bolu, qusar, negombo deep rerun; marsa-alam + umluj wider area (resort
  strips: places 50 / 35 km, `STORED_RADIUS_BY`) → marsa-alam places 2 → 22,
  plan ready. Restaurants: 53 of 56 had files; negombo, gudauri, ipoh run
  dispatched (missing only). Jajce: neighbour cell set (+331 m) → waits for
  the owner's PC download (1d_BETTER_CELLS.bat).
- **Jajce published 19 Nov** (live 415, climate 412/415): cell 44.4/17.2
  (+331 m), station-calibrated July high 27.0 / low 12.4 °C.

## Hotel price source: DataForSEO (24 Nov 2026)

Live on production (`dfs-check.yml`, run 45465466635), 17–20 Dec 2026, 2 adults, SAR:

| Check | Ours (DataForSEO) | Source (Google Hotels in Chrome, gl=sa) |
| --- | --- | --- |
| Riyadh list | 60 hotels first page (+ «more» to 140); before: ~20, paced shut till 6 Dec | 2,005 results for Riyadh |
| Istanbul list | 60 hotels | — |
| Crowne Plaza Riyadh Palace, sites | 16 rows (dupes removed after this run) | «All options» list |
| Official site | 280 /night | 280 |
| Vio.com / Etrip.net / goseek.com | 241 / 241 / 241 | 241 / 241 / 241 |
| Agoda / Booking.com / Expedia.com / Hotels.com | 280 each | 280 each |

Prices match the source site by site. Rooms 30, review topics 12, photos 8.
Gaps: list rows carry one price (the hotel page carries every site);
some hotels lack an address in Hotel Info (Somerset Maslak Istanbul).

### Before / after, Madinah (25 Nov 2026, `dfs-check.yml` compare mode, runs 45586715227 + 45586932807)

Same moment, 17–20 Dec 2026, 2 adults, SAR. OLD = SerpApi (forced by probe), NEW = DataForSEO.

| Check | OLD | NEW |
| --- | --- | --- |
| Hotels in the first list | 20 (Google says 3,539 in total) | 56–58 (+ «more» to 140) |
| Hotels found in both lists | 27–29 | |
| Pullman Zamzam: sites with a price | 22 | 21 |
| Pullman Zamzam: Booking / Agoda / official | 756 / 756 / 756 | 756 / 756 / 756 |
| Pullman Zamzam: cheapest site | 731 (Vio.com, dealbase) | 749 (Qantas Hotels) |
| Al Saha: sites / cheapest | 3 / 861 (Expedia.mx) | 3 / 876 (Clicktrip) |
| Golden Tulip Al Ansar: sites | 2 (Booking 484, Travelmyth 527) | 1 (Booking 484) |

Sites per hotel ≈ the same (same Google data); NEW lists Saudi-market sites (Wego,
KAYAK.sa, HotelsCombined ar), OLD UK ones (.co.uk). **BUG found (both sources):
the LIST price is ~16–20 % under the hotel page's** (Pullman list 625 vs page 749;
Golden Tulip 405 vs 484; Al Saha 740 vs 876; OLD Pullman 606 vs 731) — ratio ≈ Saudi
VAT 15 % + municipality fee → list = before taxes, page = with taxes, yet the card
says «شامل الضرائب». Also «Noon» (rental) list 153 vs page 352.
**ROOT CAUSE + FIX (run 45593447300):** the list was located by point only
(no market) → prices before taxes. Same list with the Saudi market code 2682:
Golden Tulip 484 = page 484, Pullman 749 = page 749, Al Saha 876 = page 876.
Point + market code was NOT stable (run 45595603981: 405 / 626 / 740 again);
market + keyword matched the page in both runs → list = market 2682 + city
keyword (cache key dfs-hotels3).
**LIVE CONFIRMED (run 45598041023):** Madinah 60 hotels; list = page: Golden
Tulip 484/484, Pullman 748/749, Al Saha 876/876; Riyadh 60 hotels, Holiday Inn
Malaz 261, Ramada King Fahd 293 (= OLD list). Left: Crowne Plaza Riyadh list
280 while its page's cheapest site is 263 (Vio.com) — the list shows Google's
featured price, not always the cheapest site.

## Flight source #2 — Scrapingdog (25 Nov 2026)
`flight-source-check.yml`, production, 17→24 Dec, 2 adults + 1 child, SAR.
- RUH-IST: Scrapingdog answered (form us/en; sa/ar and sa/en → http 400
  «Something went wrong»): 9 options, cheapest 3,054 (flynas XY 299 non-stop)
  = SerpApi same moment 3,054 (8 options). Airlines: Flynas, Saudia, Turkish,
  flydubai. Names come in English; times unpadded → padded in code.
- DMM-CMB: all three forms → 400 at that moment → SerpApi answered (9
  options, cheapest 6,464 Air India). Re-check: may be Scrapingdog flakiness.
- Not yet compared with Skyscanner / Wego (next: 10 routes + 10 hotels).
- **Skyscanner via Scrapingdog (probe, 25 Nov 20:5x, same dates/passengers):**
  RUH-IST 2nd call = 1,089 itineraries (84 direct), 16 airlines, 23 sellers,
  cheapest 3,002 SAR (Alrehlat; Wingie 3,006; Google/SerpApi 3,054, 9 options).
  1st call (cold) = 60 itineraries, cheapest 3,100: answers grow while
  Skyscanner's quotes come in (35 quote requests) → build = 2 calls (cold +
  ~seconds later). DMM-CMB = 10 itineraries, 8 of 29 quotes in (cold).
  Sellers RUH-IST (lowest): Alrehlat, Wingie, AkbarTravels, Trip.com, flynas,
  UBFly, Flightnetwork, Mytrip, Gotogate, Rehlat, Kiwi, Almosafer,
  TravelWings, Saudia, Expedia, Booking.com, Turkish, Gulf Air, Qatar,
  EgyptAir, Etihad, Oman Air, flyadeal. Seller links = Skyscanner redirect
  (no commission for us) → route each seller via its own programme.

### Which sites already give a LIVE hotel price (25 Nov 2026, `dfs-check.yml` sources=true, run 45683444957)

15 cities (Riyadh, Jeddah, Madinah, Makkah, Dubai, Doha, Kuwait City, Manama,
Muscat, Cairo, Istanbul, Trabzon, Kuala Lumpur, Bangkok, Bali) × list + 6 hotel
pages, 17–20 Dec, 2 adults (run hit the 10-min job limit before Tokyo…Rome).
Sites per city 8 (Riyadh) – 33 (Dubai). Seen with a price: Booking, Agoda,
Expedia, Hotels.com, Trip.com, Vrbo, KAYAK.sa, HotelsCombined ar, Skyscanner,
Wego, rehlat.com.sa, klook, Traveloka, Tiket.com, Hostelworld, Otelz.com,
obilet.com, ENUYGUN, Jolly Tur, Oteldeniste, Kiwi.com, Vio.com, Bluepillow,
HomeToGo, Halalbooking, Walmisk, hotels' own sites (IHG, Hilton, Marriott…).
NOT seen in any city: Almosafer, almatar, Flyin, Musafir, HolidayMe, dnata,
Gathern, ZenHotels, Etstur, Tatilsepeti, Tatilbudur, Cleartrip, MakeMyTrip, OYO,
Airbnb. Owner's study file (104 platforms, «Global_Hotel_Flight_Platforms_
Database_v2.xlsx») = leads, not verified (no source per row; e.g. Rehlat's
Cuelinks campaign is paused; Almosafer showed no programme on its own site).
Study file v3 (25 Nov 22:45): «المصدر» column = domain names only, same note on
every row, no page per claim. Spot checks: Almosafer hotels + flights on
Admitad = «Closed» (affi.io); Flyin SA EG on Admitad = «Closed»; Rehlat on
Cuelinks = paused; Airbnb programme ended 31 Mar 2021 (file correct).

## Agoda direct — 28 Nov 2026 (dates +21/+23 days, 2 adults, SAR)
- Count: Riyadh — ours 2,109 Agoda hotels (all inventory) vs agoda.com 1,311
  «places» available for those dates; Dubai 5,654, Makkah 687, Madinah 842.
- Price: Meral Crown — API 146.87 SAR/night; agoda.com 131–132 SAR/night
  shown with an extra Agoda coupon (logged-out, «SAR 30 saved»). agoda.com
  labels room prices «لليلة قبل الضرائب والرسوم» → we show Agoda's rate with
  the same label, never mixed with other sites' tax-included totals.
- Live (agoda-probe.yml): rates for 21–29 of each 30 shown; details 5 photos +
  Arabic overview; search «ميرال» / "Meral Crown" / «هيلتون دبي» find the hotels.

## Hotels: partners first, Google second (owner 29 Nov 2026)
- City search: Agoda's list (our copy of Agoda's file + live rate per page) leads; Google's list is asked only when Agoda's first page has no live price (or the city has no Agoda hotels).
- Named hotel: Agoda card first (AgodaPinned, twin listings ≤1 km); Google's list only when Agoda has no price for it.
- Checked 29 Nov: Madinah «فندق لفيف الخالدية» → Agoda id 91948701, 300.57 SAR/night before taxes (6–12 Dec, 2 adults); agoda.com app showed 246 SAR with an app-only «VIP Deal». Pai: 266 Agoda hotels, live rates.

## Flights: Skyscanner sellers merged for «Allow» visitors (2 Dec 2026)
- Path: results page, partner list settled → `/api/flight-fallback?merge=1`
  (Skyscanner only, own cap SKYSCANNER_MERGE_DAILY=10 inside SKYSCANNER_DAILY).
  Same flight = each way's airports + dep/arr minute + stops; partner card
  keeps price/bag/«احجز», gains «كل الأسعار»; flights the partner lacks added
  (hidden while a booking site is chosen). Page shows
  `data-sky-merge="<sky flights>:<matched>:<added>"` on the results section.
- Prices are Skyscanner's live quotes for the whole party (same as sky=1).
- Check: `flight-source-check.yml` probe=merge (spends 1 call). 2 Dec 17:20:
  Scrapingdog answered 400 «Something went wrong» twice while the raw probe
  answered (126 itineraries) → one retry added (6ae1fc3).
- 2 Dec 18:40 after 8626041 (child age fix): probe=merge DMM-JED → 120
  flights, 7 sellers, cheapest 1,591 SAR (Scrapingdog Google path: 1,824).
  Real cause of the 400s = child age 0 from an empty ages field.

## FULL SUPPLY step 1 — every Agoda hotel priced (3 Dec 2026, 24–26 Dec, 2 adults, SAR)
Commits 25c95d2 (all rows + /api/agoda-rates for every hotel, price sort, no 30-cap),
ab sweep (/api/agoda-sweep: Agoda City Search paged by price), observer fix.
Ours = Agoda list on sfrtna.com (rows of our copy of Agoda's file + sweep extras);
priced = has an Agoda live rate. The every-site list above adds ~50–60 Google-priced hotels.

| City | agoda.com «مكان إقامة» | ours listed | ours priced | before (3 Dec) |
|---|---|---|---|---|
| Madinah | 454 (344 in price sort) | 844 | 298 | 20 priced of first 30 |
| Makkah | 389 | 717 | 297 | 30/page |
| Riyadh | 1,315 | 2,181 | 729 | 30/page |
| Istanbul | 3,144 | 4,004 | 2,446 | 30/page |
| Dubai | 8,390 | 5,905 | 2,003 | 30/page |

- «لفيف الخالدية» (91948701): now in the list, 394.49/night (789 stay), #115 by price.
- Madinah, agoda.com's 95 cheapest: 78 were in our file (17 missing, e.g. Rotana
  Al Maskan 6491242, Rekaz Diamond 36159519 → sweep adds those Agoda's API sells);
  the Lite API prices 68/95 (by id) — 27 (Rotana Al Maskan, Diyar Al Safa…) get NO
  rate from the API (by id or city search) though agoda.com sells them. → ask Agoda.
- Price gap: agoda.com applies an on-site coupon (ALEAIRY 3: site 84 SAR «SAR 31
  coupon, -75%», API 119.53). API dailyRate = before coupon. → ask Agoda.
- Dubai gap: agoda.com counts homes/apartments that are not in the affiliate file
  nor returned by the API.

## «رفيق السفر» phase 1 — preview `?companion=1` (9 Dec 2026, branch claude/travel-companion-design)
Nothing priced by the companion itself: it opens the existing results pages (`cmp=1`).
Dev server (`next dev`), Chrome via Playwright, dates in Dec 2026.

| Check | Result |
|---|---|
| Forms refactor: 8 search addresses + 2 empty-submit errors, before vs after | identical |
| Unit tests (`npm run check`) | 93 pass, 0 fail |
| Flights return RUH→IST, direct only (360 ar / 390 en / 1280 ar) | results link OK, page 200 |
| Change origin to JED after finishing | destination + dates kept, link updated |
| Hotels in Madinah, budget 2000 | `/hotel-results?…city=Medina…budget=2000…&cmp=1` |
| Flight + hotel one way RUH→DXB, check-out asked, 4★ | `hco=` + `hs=4` in link |
| Several cities RUH→IST→CDG | `legs=` with both flights |
| Named hotel «Hilton Riyadh» (live suggestions) | `hmode=known&hotel=Hilton Riyadh Olaya…` |
| Refresh mid-conversation | answers back; address = `?c=<10 chars>` only |
| Home tab: off by default, on with `?companion=1`, off with `?companion=0`; never the opening tab | OK (5 tabs fit at 360, none cut) |
| Return pill on hotel results (`cmp=1`) and flight results (mark in `#` fragment) | shown, back to the same conversation; none without the mark |
| Sideways movement / cut text in the conversation | 0 / none |
| e2e (`scripts/e2e.mjs`, 4 companion checks, local) | 4 passed |

## «رفيق السفر» journey — branch claude/companion-journey (15 Dec 2026, local)

| Check | Result |
|---|---|
| Start screen: groups / services | 3 / 14 (احجز 3 · خطّط 5 · جهّز 6) |
| Flights roundtrip «عندي وجهة» | asked origin → destination → dates → travellers → budget (تخطَّ) → prefs (تخطَّ); hand-off RUH→IST, cmp=1 |
| Flights «اقترح لي» → «اختر هذه الوجهة» → flights | then asked only budget + prefs; trip city = إسطنبول; link destination IST |
| Hotels by city → list in the chat → back from a hotel | «حجزت؟» once; yes → ✓ فنادق; next = flights first; «انتهيت» → summary «حجزت ✓»; finished after reload; reopen |
| eSIM tile | card → /ar/services |
| iPhone app UA | no partner flight script on the conversation |
| Layout gate (360/390/1280 · ar/en · ×1/×1.15/×1.3 · iOS/Android UA) | 56 screens, 0 sideways / past-edge / cut / errors (after the dock fix) |
| Live comparison chat vs page — hotels Madinah (merged + LIVE 15 Dec, release green) | sfrtna.com, 23–26 Dec, 2 adults: the same API requests (hotel list, Agoda city list + sweep), 30 of 30 first cards the same hotels in the same order; every chat card opens `/ar/hotel-results` (hotel page) |
| Live comparison — suggest MED 5000, flights RUH→IST | **not yet run** (suggest: same component as the page; flights: the chat hands off to the same /results page) |
| Live e2e, companion (sfrtna.com, 15 Dec) | 26/26 after fixing the «?companion=0» check: the button hides 0.3–0.5 s after the page's load event, which came 2–12 s in (live, 390 px) — the check now waits for the load, then 10 s; 8/8 live |

## «احجز» = every site that sells the flight (19 Dec, branch claude/all-sellers)

Owner 19 Dec: the card shows the cheapest price; «احجز» lists every site that
sells that flight, each with its live price and button; none without a price.

- Checked (local dev, test fares): 360/390 ar, 360 ar ×1.3, 1280 en, refused
  tracking: quick fares first, sellers join; 11 sellers listed (the refused one
  left out), 0 sideways, 0 cut, 0 targets under 44 px, Escape closes, page scrolls again.
- Partner cards (stand-in widget): its offers + the other sellers in one list,
  its window unseen while read; no offers → button opens its own window.
- Live (Chrome, sfrtna.com, JED→IST 20–27 Jan, reading code only): 2.4–6.8 s a
  flight; sellers per flight 1, 6, 3, 3, 1 (Mytrip, Flightnetwork, Wingie,
  Gotogate, Vayama, Trip.com, Kiwi). One card said 1,366 while its only seller
  now asked 1,505: the list shows the seller's price.
- Direct links used when a source names the airline with its price (economy):
  Emirates, flydubai, Pegasus, Qatar Airways, Etihad, Gulf Air, Almosafer.
- TO CHECK LIVE after deploy: RUH→IST shows sellers (needs the price keys),
  each of the 7 direct links opens the same trip at the same price; days'
  calls against SKYSCANNER_DAILY (28).

## Hotels: «احجز» = every site (19 Dec 2026, branch `claude/all-sellers`)

- Room window: every site's price for the room (was 6 then «المزيد», cut at
  20), then the sites that price the hotel without naming a room, each with
  its price and «احجز». The page's list of other sites: all of them (was 8).
- An offer without a price is not counted on the card; an offer without a
  link is not shown. While sites still answer, the list says so.
- Fixed: the window moved sideways on phones (30 px at 360, 86 px at ×1.3
  text); a site naming one room twice broke React keys (a row could vanish).
- Checked on production answers of Rove Downtown 12–14 Jan 2027 (16 sites)
  and the same answer grown to 52 sites: 360/390 ar, 390 ar ×1.3, iOS app UA,
  1280 en. Every row has its button, card price = page price, 0 sideways.

## Services: nothing without a price (19 Dec 2026, branch `claude/all-sellers`)

- Airalo: the 11 fixed-data Turkey plans in its price file = its page (same
  dollar prices, Chrome). WeGoTrip: Paris tour 12486 = its page (16.57 EUR).
- Local: npm run check parts 216 + 8 pass, eslint and tsc clean, next build OK;
  e2e companion 23 of 24 — «companion agent: flights in the chat…» times out
  locally before its eSIM step (waits for the flight page in the frame), so run
  on staging; its eSIM step walked on its own: plans priced, new tab, «حجزت؟».
- Screens 360/390 ar, 390 ar ×1.3, 390/1280 en, 1280 ar: 0 sideways, 0 cut.
  City with nothing priced (Havana): said plainly.
- TO CHECK LIVE: plan + tour links keep their page with our tag (two new Site
  check lines); airport transfers (Viator has no key locally).
