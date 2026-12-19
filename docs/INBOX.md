# Sfrtna — INBOX (the e-mail chat reads THIS file only)

The owner runs ONE chat for mail (partners, stores, support tickets) and
other chats for building. The mail chat reads this file, not the whole
project notes; the build chats never handle mail. Opening message:
`محادثة بريد سفرتنا: اربط hsnalmajed/Sfrtna واستنسخه، واقرأ docs/INBOX.md فقط، ثم انتظر رسالتي.`
Recommended model: **Sonnet 5.5** (reading mails, drafting replies, owner
steps). Switch to Opus only if a mail needs code changed — then write the
task under «For the build chat» below instead of coding here.

## How we work here
- **Owner 28 Nov: this chat is for MAIL ONLY.** A mail that needs build work
  (code, site, app, API) → write the task under «For the build chat» here
  (or in START_HERE hand-off), push, and tell the owner in one line:
  «هذا يحتاج محادثة بناء جديدة» + the build opening message + model Opus.
  Owner-side account steps (forms, dashboards, bank) stay in this chat.
- **Reply format for every mail (owner 18 Nov):** 1) مهمة / غير مهمة
  (one line why); 2) if important: the steps, one at a time, with every
  link to open written out; 3) if waiting is needed: say exactly how long
  or which mail to wait for; 4) end with «انتقل للإيميل التالي» when
  nothing is left now. Goal: fast, exact mail triage.
  **Owner 26 Nov: never postpone.** An important mail gets its solution
  steps NOW, starting with the first step in the same reply — no «later»,
  no «when convenient».
- Owner pastes only the relevant lines of a mail (sender, date, the ask) or
  ONE screenshot. Claude: what it means, what to do, a ready reply if one is
  needed (English or Arabic as the thread), and updates the table below.
- Owner steps: one per message, English button names bold on their own line,
  wait for «تم». Never send secrets in chat; never invent figures.
- Every change → this table (status + date + next step), then commit and push
  (`docs/INBOX.md`; partners also in `docs/PARTNERS.md`).
- A mail that needs code (a new partner link, a store fix…) → add a line to
  «For the build chat» with what and why; the owner pastes it there.

## Side chat — Google Play testers (opened 9 Dec)
Goal: production access on Google Play. Refused 8 Dec 18:40 («more testing required»); button re-opens **22 Dec** (14 days from review). Never let opted-in testers drop below 12 (resets the clock).
- Owner pays Testers Community **Starter / Single App $15** (testerscommunity.com): 15 paid testers on real phones, feedback report ~day 7–10. Refund only after a Google rejection after 14 days, claim within 14 days with the rejection mail; or a free 14-day retry. Unclear if «more testing required» counts → ask their support if needed.
- Guide the owner one step a message through their setup (app link / closed-test opt-in link / tester emails or Google Group). App id com.sfrtna.app, track «Alpha» (closed). Do NOT remove existing testers.
- Own testers: WhatsApp message with dated tasks 8–22 Dec sent by owner; feedback via Play «private feedback to developer» + WhatsApp — log each item with date here.
- Re-apply 22 Dec: answer HONESTLY that recruitment = friends/family/colleagues + a paid testing service (Google's own form names this option; hiding it risks the account). Lead with dated feedback → the updates we shipped. Do not paste the provider's pre-filled answers as-is.
- Parallel root fix: one-person LLC (business.sa, ~2k SAR once + ~1.2k/yr + chamber) → free D-U-N-S → Play «Change account type» to organization (no testing rule) + Apple organization.

## Open threads (18 Nov 2026)

| # | With | Ref | Status | Waiting for / next step |
|---|------|-----|--------|-------------------------|
| 1 | Apple — App Review | submission e7a94ba9…, app id 6828197852 | **28 Nov 17:00: APPROVED — version 1.0 (build 63) «eligible for distribution»** (the 27 Nov reply «guide/price comparison, not a travel provider» worked; company/D-U-N-S path NOT needed now — keep as plan B if Apple raises 5.1.1(ix) again). Store link: https://apps.apple.com/app/id6828197852 (live ≤24 h after release). | 29 Nov 14:47: status **Ready for Distribution** (auto-release, nothing to press). Owner: open the store link on iPhone, install, test. Later (before next submission): answer the new Age Rating questions (location sharing/dating) in App Information; China mainland needs AIGC + security filings by 31 Jan 2027 — else remove China from Availability |
| 2 | Google Play — production access | app com.sfrtna.app | **8 Dec 18:40: REFUSED — «more testing required»** (testers not engaged / no feedback-driven updates). Plan: 14 MORE days closed test 8–22 Dec with real engaged testers (≥15, daily use), feedback collected (WhatsApp + Play private feedback, log dates), ≥2 closed-test updates in the period (location fix build + fixes from feedback), then re-apply ~22 Dec with concrete answers | Owner: message testers today; build chat ships Alpha updates; re-apply 22 Dec |
| 3 | Google Play — account | tickets [7-5929000041524], [7-2716000041928] | Identity VERIFIED 13 Nov; ticket 7-2716000041928 CLOSED by Google 16 Nov («ID verification complete, you can publish») | Nothing — only if Google writes again |
| 4 | Partnerize ↔ Expedia | Partnerize #712452 SOLVED 18 Nov 19:07 (Eric) | **Answer:** «sfrtna-aeek» has NO Partnerize console login at all — access exists only on the Expedia Affiliate Hub (accounts.expediagroup.com partner login, link in Eric's mail; it also resets the password). Partnerize console = separate platform → Qatar/Emirates need our OWN Partnerize publisher account (owner said yes 11 Nov) | 1) DONE 18 Nov 22:35: owner is in the Expedia Creator Hub (13 clicks / 28 days, 0 bookings); 2) **19 Nov 03:23 SIGNED UP** own Partnerize account via Qatar's join page (username sfrtna_ksa, almajedhsn@gmail.com, Comparison/Review, address = SPL national address Al Mubarraz 36342) → verify e-mail → Qatar application pending → then Emirates; was: sign up our own Partnerize publisher account (say on sign-up that sfrtna.com also has an Expedia Hub account) → apply Qatar + Emirates |
| 5 | Qatar Airways programme | Partnerize / impact.com / CJ | **Partnerize REJECTED 21 Nov 03:30** (no reason) | Qatar button stays a direct link (no commission); re-apply via impact.com / CJ once active |
| 6 | Emirates programme | Partnerize + TradeTracker (Dubai form 8 Nov 10:58) | No reply yet | Compare replies → route button to the better one |
| 7 | impact.com | owner's Gmail account, sfrtna.com verified | «قيد المراجعة» since 11 Nov | Approved → apply Qatar, Skyscanner, Saudia/flyadeal/Turkish/Almosafer |
| 8 | Admitad (PID2605420) | ad space «Sfrtna» | Build chat fixed the checker 19 Nov (Bot Fight Mode off + no-UA rule, 43d571d) → **«Ad space successfully verified» 19 Nov 16:23**. Approved: Flyfi, Compensair, WoopDrive, Lennuabi. Rejected (before the fix): Mytrip, Kiwi, Gotogate, Omio, Flight Network. Others pending | 20 Nov: if still verified (no orange banner) → re-apply to the 5 rejected (or ask support to re-review) |
| 9 | CJ + Payoneer | Payoneer #261118-013230 (agent Luis) | 18 Nov 19:48 Luis offered MANUAL review: send ID + recent proof of residence → verification team updates name HASSAN ALI AHMED ALMAJED + address. **19 Nov 05:05 owner replied to Luis with ID (both sides) + Al Rajhi statement + SPL National Address PDF, and withdrew the 05:03 close request.** Ticket auto-closes after 5 days without reply | Wait for Payoneer (reminder Fri 20 Nov 18:00) → approved → CJ payment details → activate → Emirates (CJ) **19 Dec: TWO Payoneer registrations exist** — old 108323605 (owner Gmail, name/address ticket) + new 108835634 (info@sfrtna.com, started 5 Dec, stopped at «Info and documents»; reminder mail 12 Dec). Payoneer allows one account per person → keep ONE: check the old one first; if approved/usable → drop the new; if closed/refused → finish the new with ID. **19 Dec 03:09: old 108323605 still «Info and documents», NOT approved, name still wrong «HASSAN AU AHMED ALMAJED».** New 108835634 greets «Hassan Ali Ahmed» (right name) → DECISION: keep NEW (info@sfrtna.com), finish its documents, then ask support to close old 108323605 as a duplicate. **19 Dec 03:27: new account info CONFIRMED (manual entry, name Hassan Ali Ahmed Almajed, address 7340 Ziyad Al Bahili Al Fath Dist / Al Mubarraz 36342, SNB IBAN …4203 SAR personal). LEFT: Documents page → «Visual identity verification» (AU10TIX: ID both sides + selfie; owner has no ID at hand) + «Verify your address» (SPL National Address PDF or SNB statement <6 months). Then support: close old 108323605.** |
| 10 | Travelpayouts | ticket #254780 | Closed. 16 Nov 15:52 Ingmar: Riyadh restrictions still in place, no timeline; they will mail when RUH returns | Their mail only (no reply needed) |
| 11 | RateHawk | partner account «Linked» | Tax form review (Oct) | Confirm; hotel-price API study waits (owner 17 Nov) until notes list is done |
| 12 | Agoda (direct) | application Oct | No reply | Check inbox / reapply |
| 13 | Google Search Console | mail 9 Nov «pages not indexed» | Not studied | Owner pastes the mail lines → find the reason (build chat if code) |
| 14 | SerpApi | free plan 250/month | 101 left, renews 6 Dec (owner: no paid plan) | After 6 Dec: hotel live prices reopen |
| 15 | Our own trip mails | Resend, sfrtna.com | Built; real test not done | Owner: sign in → tick a flight → «احجز» → mail within ~1 h 17 m; check on the phone |

Closed: Stay22 (4 Nov, payout threshold $500 never met).

## For the mail chat 3 Dec 13:40 — DATA APIs to apply for (owner: «start all»)
Goal: a live price for every flight, hotel, activity, eSIM, car. Order:
1. **KAYAK Affiliate Network** — affiliates.kayak.com → sign up, then the API
   form (affiliates.kayak.com/apis): Flights + Hotels + Cars Search APIs (KAYAK
   covers Riyadh; all sellers). Manual approval.
2. **Booking.com** — join the Affiliate Partner Programme, then ask for
   «Managed Affiliate Partner» status + Demand API (needs account manager +
   contract). Fills hotels Agoda's API lacks (Lafif Al-Salam).
3. **Airalo Partner API** — airalo.com/partner-with-us/api-partners (eSIM
   packages with prices for 200+ countries).
4. **Klook** — we are affiliate aid 145685: ask the account manager for the
   Klook API (product search + prices).
5. **DiscoverCars API** — via Travelpayouts support (username/password/token;
   docs api-partner.discovercars.com/help). Car prices.
6. **GetYourGuide Partner API** — partner_id NNJW64J: ask for API access.
Each reply → build chat wires it (keys = Cloudflare Runtime secrets).

## For the mail chat 3 Dec (from the build chat)
Write to Agoda Partners support (CID 1976542), English, owner sends:
1. Lite API (lt_v1) returns no rate — by hotelId or city search — for hotels
   agoda.com sells for the same dates, e.g. Madinah 24–26 Dec 2026, 2 adults:
   6491242, 91305335, 66807787, 99394079, 60937150, 92459428. Why, and how do
   we get them (another endpoint, a setting on our account)?
2. agoda.com shows coupon prices (hotel 2169240: site 84 SAR with «SAR 31»
   coupon; API dailyRate 119.53). Can affiliates get the coupon price/link?
3. Is there a larger API (Content/Search API, 100 ids per call) for us?
4. A partner link with hid (partnersearch.aspx?cid=1976542&hid=…&checkin…,
   pcs=1 too) opens the city LIST with the hotel «selected», not the hotel's
   page. What link format opens the HOTEL PAGE directly with our cid and the
   dates? (The Hotel Data File «url» is the same partnersearch link.)
5. If a visitor from our link installs the Agoda app and books there, is the
   booking credited to us?
Reply → build chat (TEST_PLAN «FULL SUPPLY step 1»).

## For the build chat (paste there)
- **Trip.com API answer (11 Dec, Jiongye, affiliation@trip.com): NO B2B/data API for affiliates** — only links, banners, search boxes, Promotion Center (CPS). So: no Trip.com live prices from Trip.com itself; keep every Trip.com button on our affiliate link (AID 11517619/SID 337178549); its hotel prices only where Google/other sources list Trip.com. Drop «Trip.com API» from FULL SUPPLY plans (also PARTNERS.md). No reply needed.
- **Google Play location policy (mail 3 Dec 22:30), deadline 27 Jan 2027:** apps with ACCESS_FINE_LOCATION need a Play Console declaration. Our only use = map «my location» (MapCanvas getCurrentPosition) → DECISION: remove `ACCESS_FINE_LOCATION` from mobile/android/app/src/main/AndroidManifest.xml, keep COARSE (approx. position is enough for a travel map); ship with the next Android build (before 27 Jan). No declaration needed then.
- **30 Nov 01:20 (mail chat): Klook direct = ACTIVE, aid=145685** (affiliate.klook.com, account accepted at once; type Affiliate, site sfrtna.com). Direct rate **5% flat** on every category (activities, tours, attractions, transport/Wi-Fi, car rentals, hotels, insurance; special activities + gift card 2%; monthly bonus 10–15% above US$50k) vs Travelpayouts Klook **2–5%** → owner rule: direct wins. **For the build chat (Opus):** route every Klook button through the direct link: `https://www.klook.com/…?aid=145685` (must be `www.klook.com`, not `s.klook.com`; strip gclid/utm; optional custom tags in the dashboard link converter) via a new /api/go/klook (add to edge-guard ROUTES), keep Travelpayouts as fallback if the direct URL fails; add row to docs/PARTNERS.md. Apple check: «يوافق» (activities/tours, opens partner site, not regulated air travel). Also: TP shows Klook 5,455 clicks / 0 bookings in Nov (same bot/own-click question as the 26 Nov row).
- **iOS store screenshots (owner 29 Nov 14:50, mail chat):** App Store shows the OLD interface. Build chat (Opus): make new App Store screenshots of the CURRENT site (iPhone 6.9" 1320x2868, 5–8 shots: home, flights results, hotels Agoda, city guide, plan/map; Arabic; real data only, no fake prices — Apple 2.3.3) via ios.yml/ios-shots, + build 64 as version **1.0.1** (screenshots change only with a new version). Then mail chat guides the owner: new version 1.0.1 in App Store Connect, upload shots, answer new Age Rating questions, submit. Apple check: compliant. **+ owner 29 Nov 14:54:** (a) store shows LANGUAGE «EN» only — App Store reads .lproj folders, app has only Base.lproj (Info.plist CFBundleLocalizations ar,en is not enough) → add ar.lproj + en.lproj (InfoPlist.strings) in build 64, CFBundleDevelopmentRegion ar. (b) Subtitle says only flights+hotels; we offer much more → new subtitles (≤30): ar-SA «دليل سفرك: وجهات، مواسم، أسعار», en-US/en-GB «Arabic Travel Guide & Planner»; drop «booking/حجز» wording from description/keywords/promo («From budget to booking») — Apple 5.1.1(ix): we are a guide/comparison, not a seller. Update docs/app-store/listing.json; metadata changes only with version 1.0.1. **+ owner 29 Nov 15:07:** (c) App Store search keywords (the words people type): rewrite keywords for ar-SA/en-US/en-GB (≤100 chars each, comma no spaces, no words already in name/subtitle, no competitor/brand names — Apple 2.3.7) to cover ALL our services (destinations by budget, seasons/weather, visas, currency, attractions, city guide, trip plan, hotels, flight prices, car rental, eSIM, tours); no «حجز/booking». (d) Site → App Store link: every Apple/App Store badge on sfrtna.com → https://apps.apple.com/app/id6828197852 (official badge, AR+EN); add Smart App Banner `<meta name="apple-itunes-app" content="app-id=6828197852, app-argument=<current url>">` in the root layout (Safari on iPhone/iPad shows «Open/Get» automatically). Inside the iOS app (WKWebView ignores the meta) hide any own «download the app» prompt/badge (iosClean). Apple check (a–d): compliant. Verify live on iPhone Safari before closing.
- **Before April 2027 (Apple ITMS-90725, mail 18 Nov 19:10 on build 51):** build the iOS app with the iOS 27 SDK / Xcode 27 (`ios.yml` runner image + xcode-select). Warning only; build 51 is valid.
- **Admitad programmes approved 19 Nov (wire them, route each service to the best payer, keep every company visible):** Flyfi (eSIM), WoopDrive (car rental), Compensair + Lennuabi (flight-delay compensation, next to AirHelp). Rates + rules in PARTNERS.md «Admitad programmes». More approvals will follow by mail.
- **ROOT FIX for Apple — BUILT 18 Nov in the mail chat (owner asked), commit
  0221491:** «iOS clean mode» (`src/lib/iosClean.ts`) + native WebKit rules +
  release gate `scripts/ios-clean-check.mjs`. Owner steps + reply + checklist:
  `docs/app-store/presubmit-checklist.md`, `docs/app-store/reply-2026-11-18.md`.
  Build chat: nothing to do unless the gate turns red. Small later idea: Aviasales opens in USD — try its currency parameter (SAR) in `/api/go/tp?b=aviasales`.
- **DONE 19 Nov (build chat): root cause = Bot Fight Mode challenged Mitgo's no-UA checker (3.126.213.103); fix in PARTNERS «Site verification» → owner adds the custom rule + turns Bot fight mode off, then Verify.** Old note: Admitad/Mitgo verification keeps dropping (18 Nov); 19 Nov 5 programmes rejected within 15 min, likely because of it:** ad space «Sfrtna»
  went Active 15:57 → «Not verified» 16:09. `edge-worker.js` answers «/» with
  the `mitgo-verification` tag only when the UA matches /mitgo|admitad/;
  every other visitor to «/» is redirected to /ar. Read Cloudflare logs /
  Security Events for requests to «/» around 15:40–16:10 KSA 18 Nov to find
  the checker's real UA (and any WAF/bot block), then make «/» always carry
  the tag for it (e.g. widen the match, or put the tag in the «/» redirect
  response body). Then owner presses Verify again.
- **26 Nov (mail chat): Mitgo ticket «Declined requests… re-review» answered 25 Nov 15:09: they give NO reasons, only their help article. 13 declined (Trip.com, Flight Network, Kiwi.com, Infobus, Gotogate, Eurowings, Global YO, Mytrip, VisatoSinga…). No reply needed. Next: re-apply each one from the Admitad programmes page where a join button shows again; keep ad space verified.**
- **26 Nov 04:0x (mail chat) — partner access check (owner's screens):** Admitad Trip.com WW = «Blocked by advertiser», reason «not interested in cooperation» (final there). Travelpayouts: 25 joined (incl. **Kiwi.com 3%**, Klook, Tiqets, Aviasales 40%, GetRentacar, Localrent…); 20 LOCKED for traffic — Booking, **Trip.com 1–5.5%**, Viator, Agoda, Expedia, GetYourGuide, Tripadvisor, DiscoverCars, Traveloka, Omio, 12Go, Hotels.com, Vrbo, Vio, Rakuten… TP rule: «stable monthly traffic for at least three consecutive months» → «Submit for review» NOT pressed (would be refused now). Next: Trip.com's OWN programme (open to everyone, trip.com/partners). **For the build chat:** TP shows 6,572 clicks / 0 bookings in Nov (Klook 3,219, Tiqets 3,104, spike ~14 Nov) — check whether our own checks/bots click partner links (would hurt our standing); TP project «Sfrtna» shows a red «!» warning — owner to open it.
- **26 Nov 04:16: Trip.com OWN affiliate programme — APPLIED, «Account under review» (1–14 business days).** Wait for Trip.com mail; then Bank Details + links. Row in PARTNERS.
- **28 Nov 04:40 owner rule: each company's OWN programme first, networks second** (lesson: Trip.com direct approved in 1 day while TP/Admitad blocked it). Order: 1) Agoda direct (partners.agoda.com, applied Oct — check status), 2) Skyscanner (impact.com, manual review; also asks about flight API), 3) Klook direct (affiliate.klook.com, now via TP), 4) Booking.com = no own programme since 2025, only CJ/Awin by region, 5) flynas/Saudia/flyadeal, KAYAK, DiscoverCars, Omio, 12Go, Hostelworld. Prices/results inside our site need each company's API — granted case by case, ask in each application.
- **4 Dec 00:08: Skyscanner Global affiliate (impact.com, 2747591) DECLINED** — generic list; likely reason = traffic < 5,000 unique visitors/month. Matches Skyscanner support 30 Nov (API needs >100k/month). No action; re-apply once ≥5,000/month (check weekly report); appeal address affiliate@skyscanner.net.
- **7 Dec 14:11: Admitad — NH-Hotels Many GEOs REJECTED («Does not meet the rules»).** Low value: one hotel chain, its hotels already appear via Agoda (direct, commission). No action.
- **30 Nov 10:24: Admitad — Airpaz [CPS] Many Geos REJECTED (no reason).** Low value: Airpaz is itself a ticket reseller (middleman); direct-first rule → no action, no re-apply.
- **28 Nov 05:56: Admitad — Planetofhotels WW REJECTED (no reason).** Low value: it is itself a middleman redirecting to Booking/Expedia/Agoda/Trip.com and pays nothing on Expedia, Trip.com, Agoda, Hotels.com (we have those direct). No action.
- **28 Nov 04:45: Agoda direct = ACTIVE (CID 1976542). Owner added Cloudflare Runtime secret `AGODA_API_KEY`.** Agoda city-search button now via /api/go/agoda (cid). **For the build chat (Opus):** Agoda Affiliate Lite API v2 (doc in Partners › Tools › API; needs hotel/city ids from Tools › Hotel Data File) → Agoda hotels with live prices inside our hotel results; named-hotel Agoda button still via Stay22 Allez → switch to Agoda hotel URL + cid once ids are mapped.
- **27 Nov 04:52: Trip.com affiliate APPROVED — AID 11517619.** Owner: log in to the Affiliate Platform → Bank Details → copy SID/link format. **For the build chat:** route every Trip.com button (hotels, flights, transfers) through the affiliate link. **Format confirmed 27 Nov 16:32:** append `Allianceid=11517619&SID=337178549&trip_sub1=<our tag>&trip_sub3=D21620272` to any trip.com URL (e.g. `https://www.trip.com/?Allianceid=11517619&SID=337178549&trip_sub1=&trip_sub3=D21620272`). trip_sub1 = optional tracking tag (use page/feature name). Language selector on the platform: English (try `locale=ar-XX`/Arabic site param in build chat).
- **30 Nov 00:30 Skyscanner:** impact.com marketplace refused us; asked Skyscanner Partner Support directly — request **#163583** (affiliate invitation + Flights Live Pricing API; 00:32 added Car Hire API + any hotels data feed). Reply arrives by email → mail chat; if they approve the API → build chat.
- **30 Nov 01:01 Trip.com:** owner emailed affiliation@trip.com (AID 11517619 / SID 337178549) for hotel API/data feed, flight search API, car rental/transfer/tours data. Reply → mail chat; API granted → build chat. Dashboard showed **0 clicks** 22–29 Nov → build chat checks /api/go/trip tracking.
