# Sfrtna — supplier research (flights gap first)

Date of every check: **2026-12-04**. "Verified" = read on the provider's own page (URL given).
"Verified (index)" = the official page refused a direct fetch (403/timeout) and the claim was
read from the search engine's copy of that same official URL. "Unverified" = only third-party
sources (blogs, aggregators, networks' public listings) or not found; treat as a lead.
Not sent, not signed up, no accounts created.

## 0. Supply plan — owner's order (5 Dec 2026, firm)

Owner: «a subscription is not the solution; acceptable only when a direct link
is impossible. Agoda and Trip.com came with no subscription. Order: (1) the
airline / hotel itself, (2) the known sites (Wego, Skyscanner…), (3) sites that
resell other sites' prices.» Paid scraping/data APIs (Scrapingdog, SerpApi,
DataForSEO) are tier 3: gap filler only while tiers 1–2 answer, each spend
approved by the owner. Rule for every new source: it joins the parallel merge
(`src/lib/flightMerge.ts` / hotel list), counts and cheapest price compared
with the source's own site in `docs/TEST_PLAN.md`.

**Tier 1 — the company itself (no fee).**
| Product | Route found (5 Dec) | Gives prices to us? | Action |
|---|---|---|---|
| Airlines (Saudia, flynas, flyadeal, Emirates, Qatar, Etihad, Turkish…) | Own affiliate programmes = links only (§2). Saudia/flynas sell through NDC to agencies (Almosafer, Travelport) and partner Wego for metasearch. | **No public fare API for a site that does not sell.** | Owner emails each airline's e-commerce/distribution team (draft D): «metasearch fare feed or live API with deeplink?» Join the link programmes (Partnerize, TradeTracker, Admitad, Awin) for commission. |
| Airlines via their GDS channel | **Amadeus MetaConnect Network**: airlines and travel media «connect in an affiliate network model», results for 100+ airlines, CPC/CPA revenue. KAYAK uses Amadeus. | **Yes — airlines' own fares, if accepted.** Criteria not published. | Draft E SENT by owner 5 Dec (amadeus.com «Contact Sales Metasearch» form, product «Amadeus Meta Connect»); wait for reply (mail chat). Highest-value tier-1 lead for flights. Verified: amadeus.com/en/portfolio/metasearch-travel-media/metaconnect-network |
| Hotel chains (Marriott, Hilton, IHG, Accor, Rotana…) | Affiliate programmes (Marriott on Partnerize, Accor via Kwanko/CJ) = referral links, ~3–6%. Chain rates reach metasearch through connectivity providers, not a public feed. | **No** (links only). | Join programmes for commission on the «official site» offer Google already prices for us. Verified: marriott.com/marriott/affiliateprogramfaq.mi ; all.accor.com/affiliate |

**Tier 2 — known sites with an official API (no fee, approval needed).**
| Source | Status | Next step (owner) |
|---|---|---|
| Agoda Lite API (hotels) | LIVE | — |
| Trip.com (flights, hotels) | Links LIVE; data asked 30 Nov | Follow up the affiliation@trip.com thread |
| **Wego Affiliate API** (flights + hotels, GCC sellers incl. Saudia/flynas partnership) | Draft A sent by owner 5 Dec to affiliates@wego.com | Wait for reply (mail chat) |
| KAYAK / momondo Flights + Hotels Search API | Draft C (flights + hotels Sandbox) sent by owner 5 Dec to partnerships@kayak.com | Wait for reply (mail chat) |
| **Booking.com Demand API** | Needs *Managed* Affiliate Partner + contract; live prices, redirect URL, no caching | Join Booking affiliate, ask account manager for Demand API |
| Expedia Travel Redirect API | New applications paused | Join Expedia affiliate now (links), ask to be notified |
| RateHawk Affiliate API | Thread open | Ask: displayable prices + redirect |
| Almosafer / Rehlat / Wingie | No public programme; draft B sent by owner 5 Dec to support@almosafer.com (forward to partnerships) | Wait; LinkedIn to partnerships manager if no reply in a week |
| Skyscanner API / Aviasales real-time | >100k / ≥50k MAU | Re-apply at that traffic |

**Tier 3 — paid resellers of others' prices (last).** DataForSEO (prepaid,
Google Hotels incl. hotels' official sites), Scrapingdog (Google Flights,
Skyscanner), SerpApi (free allowance). Kept only for routes/cities where
tiers 1–2 give nothing; site-terms risk of scraping not reviewed. **No paid
plan is bought before tier 1–2 replies, unless the owner decides a gap
cannot wait.**

## 1. Flights — live price APIs (for a redirect-only metasearch)

| Supplier | Capability | Coverage | Access requirements | Cost / commission | Technical | Fit | Status |
|---|---|---|---|---|---|---|---|
| **Wego Affiliate (Marketplace) API** | Live flight metasearch: POST search → poll results (chunks), fares per seller with `handoffUrl` deeplink; trip details endpoint. Hotels API too. | Wego's seller set (OTAs + airlines); strong in GCC. SAR/`ar` not stated in docs (any `currencyCode`/`locale` param). | "Please contact us to get API Credentials." Policy: Search-to-Click ratio ≥ 5%; real end users only (no bots); only Wego deeplinks in results. No traffic minimum stated. | Programme page: hotels **3%** of booking incl. tax; flights "varies by provider". API revenue terms are in an API Agreement PDF (link on page; PDF did not load — SSL error). | Bearer token (client credentials). Search limit **500 calls/h** regular key, **50/h** test key; raised on request if ratio ≥5%. Poll 0.5–4 s backoff, stop after 3 equal counts (~7 polls). | **High** — only live multi-seller flight API found with no traffic threshold; GCC-native. | Verified: developers.wego.com/docs/affiliate/get-started ; developers.wego.com/docs/affiliate/guides/flights ; company.wego.com/affiliate-program |
| Wego Agents API (agents.wego.com) | Same live flights/hotels via `/v1`, MCP server, CLI. | Same as Wego. `ar` locale, any ISO currency. | OAuth2 **user** login (PKCE, loopback redirect) — built for a person's AI agent, not a site backend. | Not stated. "Booking stays on Wego … We never take a charge." | createFlightSearch 10/min, 100/h, 500/day per user; 300 req/60 s general. | **Low** — per-user auth; no commercial/affiliate terms found. Do not use for the site without Wego's written OK. | Verified: agents.wego.com/llms-full.txt |
| **KAYAK Flights Search API** (KAYAK Affiliate Network; Cheapflights/momondo same group) | Live flights (poll model), also Price Insights, Cars Search, Inline/CompareTo Ads APIs. | KAYAK's sellers. Markets/KSA not stated. | Contact form (company, website, project) + option for **free Sandbox access**; partnerships@kayak.com. Eligibility not published. | Not published ("monetize … flights, hotels, cars"). | Not published. | **High** if approved (already applied). | Verified: affiliates.kayak.com/apis/flights ; developers.kayak.com/flights-search-api |
| Expedia **Travel Redirect API** (Flight + Lodging Listings) | Search Expedia inventory on our site, show prices, redirect via `WebSearchResult` deeplink; Lodging up to 1,000 offers/response. | Flights: Expedia brand only; lodging: Expedia, Hotels.com, Vrbo; limited points of sale (list not read). | "**we have paused all new API applications**". | Not stated on page. | Expedia API key; separate rate-limit page. | **High when reopened**, n/a now. | Verified: developers.expediagroup.com/travel-redirect-api/api |
| Skyscanner Travel API | Flights Live Prices, Indicative, Autosuggest, Geo. | Global. | "Established businesses with a large audience (**>100k monthly traffic**)"; not eligible: start-ups without a robust plan, low-traffic sites. | Not stated. | — | **Low** now (re-apply >100k). | Verified: skyscannerpartnersupport.zendesk.com/hc/en-us/articles/10881149122717 |
| Travelpayouts **Aviasales Flight Search API** (real-time) | Live search incl. multi-city. | Aviasales sellers; RUH weakness observed by project (not verifiable publicly). | **≥ 50,000 MAU**, traffic screenshots, "we do not make exceptions"; pre-launch projects refused. | Commission via TP flights programme. | New version from 1 Nov 2025: 100 req/h per user IP; result links valid 15 min. Data API = cache (2–7 days, pages disagree). | **Low** now (threshold); Data API not a live source. | Verified (index): support.travelpayouts.com/hc/en-us/articles/210995808 ; …/203956163 |
| Kiwi.com Tequila | Search/booking API, deeplinks. | Global incl. virtual interlining. | "Any new partnerships on the Tequila platform will be on an **invitation only** basis" (30 May 2024). | — | — | **Low** (keep Kiwi deeplinks via TP). | Verified: media.kiwi.com/articles-and-interviews/better-for-business-kiwi-com-takes-a-new-approach-to-partnerships/ |
| Duffel | Flight offers + booking (NDC/LCC). | Many airlines. | Self-serve. **Services Agreement 2.5(d) prohibits use "for metasearch purposes"** and use "to display or redirect users to third-party search results". | $3/order + 1% managed content + **$0.005/search beyond 1,500:1** search-to-book; 2% FX. | Search cap / suspension if ratio exceeded (cl. 2.3, 9.2(b)). | **Not allowed** for Sfrtna (no booking, redirect model). | Verified: duffel.com/pricing ; duffel.com/services-agreement |
| Amadeus Self-Service | — | — | Self-service portal closed (reported 17 Jul 2026); Amadeus says "Enterprise Portal and Enterprise APIs remain fully available" (request-based, contract). | — | — | **Excluded** (confirmed). | Verified: amadeus.com/en/industry-messaging/statement-regarding-amadeus-for-developers-portal ; closure date Unverified (phocuswire.com) |
| Travelfusion | tfFlight API: 400+ LCCs, 70+ NDC carriers; customers include "Meta-Search companies". | Global LCC/NDC. Gulf LCC coverage not stated. | Contact / "Join Today"; commercial contract. | Not public. | — | **Low–Med** — booking-oriented supplier; ask only if Wego/KAYAK fail. | Verified: corporate.travelfusion.com |
| Mystifly | Consolidator: NDC + LCC + GDS in one API; shopping/booking. | "Hundreds of airlines, 80+ countries". | For agencies/OTAs selling air. | Not public. | — | **Low** — selling/ticketing model. | Verified: mystifly.com |
| TBO | B2B flights/hotels API. | Has KSA offices. | Agency registration with business licence + deposit/credit (third-party guide). | Not public. | — | **Low** — booking/agency model. | Unverified (phptravels.com) |
| Sabre Dev Studio | GDS APIs. | Global GDS. | Agency **PCC** + Sabre contract for production. | Contract. | — | **Low**. | Verified: developer.sabre.com/guides/travel-agency/quickstart/quick-start-checklist |
| Travelport (JSON/Universal API) | GDS/NDC APIs. | Global. | Accredited agency + contract; 30-day trial creds without contract. | Contract. | OAuth 2-legged, 24 h token. | **Low**. | Verified (index): support.travelport.com/webhelp/uapi/Content/New_Customer_Path/NewCustomer_Overview.htm |
| Google Flights | No public API (QPX Express closed 10 Apr 2018). Partner programme = airlines/OTAs supplying feeds or live API **to** Google. | — | Invite/NDA partners who sell. | — | — | **Low** (we don't sell). | Verified (index): developers.google.com/travel/flights |

## 2. Airline affiliate programmes (Saudi-relevant)

No airline below publishes a public fare-search API for affiliates (none found). Links = deeplink + commission.

| Supplier | Capability | Coverage | Access requirements | Cost / commission | Technical | Fit | Status |
|---|---|---|---|---|---|---|---|
| Emirates | Affiliate links/feeds via networks | Global; TradeTracker UK + AE campaigns, Partnerize | Network application | Default **1.25% of base fare** (excl. YQ/taxes), increased level **2.5%** on selected markets | Network tracking, ~30-day cookie (Unverified) | **Med** — big from KSA | Verified (network doc, undated): static.tradetracker.net/gb/public_general/emirates_affiliate_programme_commission_structure.pdf |
| Qatar Airways | Global Affiliate Programme, "available on a variety of networks" | Global incl. `ar` pages | Sign up via network of choice; on-hold bookings excluded | "Competitive commission" — rate not public | — | **Med** | Verified (index): qatarairways.com/ar/affiliates.html (direct fetch 403); Admitad listing exists (admitad.com/store/offers/qatar-airways-affiliate-program) |
| Etihad | Programme managed by DigitasLBi (Publicis) on **Partnerize** | Global, country pages | Partnerize review "after a few days" | **1.2%** standard, **1%** in a subnetwork (Romania page) | Last-click within cookie | **Med** | Verified (index): etihad.com/en-ae/about-us/affiliate-programme (direct fetch timed out) |
| Oman Air | Global Affiliate Program on **Awin** | Global | Awin (already applying) | Not read | Awin | **Med** — add to Awin request | Unverified: ui.awin.com/merchant-profile/120011 (login) |
| flynas | Admitad "Flynas WW" (Admitad case study: flynas' first affiliate programme) | WW | Admitad (already applying) | Shown to logged-in publishers only | Admitad | **High** (KSA LCC) | Unverified rate; programme existence: admitad.com/casestudies/flynas-saudi-arabian-airline/ |
| Turkish Airlines | Reported on CJ | Global | CJ | 1%–5% (conflicting) | — | Med | Unverified |
| flydubai | Reported on several networks (CJ, Tradedoubler, Involve Asia) | Global | Network | 0.8%–1.2% (conflicting; some listings closed) | — | Med | Unverified |
| Jazeera Airways | Admitad "Many GEOs" | GCC | Admitad | Not read | — | Med | Unverified: admitad.com/store/offers/jazeera-airways-many-geos |
| Saudia, flyadeal, Air Arabia, EgyptAir, Pegasus | No affiliate programme found | — | Direct link only (current policy) | — | — | Link only | Not found (2026-12-04) |

## 3. Regional OTAs

| Supplier | Capability | Coverage | Access requirements | Cost / commission | Technical | Fit | Status |
|---|---|---|---|---|---|---|---|
| Wego | See §1 (API) + non-API programme on **Admitad** | GCC/global | API: email; non-API: Admitad | Hotels 3%; flights per provider | — | **High** | Verified: company.wego.com/affiliate-program |
| Almosafer (Seera; absorbed Tajawal's UAE services, Dec 2021) | Flights, hotels; first HHR distribution partner (Jan 2024) | KSA/GCC | No live public programme found; Kwanko + Admitad listings shown "closed" | 5–10% claimed by aggregator (unreliable) | — | **High** value, direct ask | Unverified (affi.io; zawya.com) |
| Rehlat | Flights/hotels | KW, SA, AE, EG, BH, OM | Cuelinks campaign paused; Admitad Rehlat Hotels closed | Dynamic / unknown | — | Med, direct ask | Unverified |
| Cleartrip ME | Flights/hotels (owns Flyin) | AE/SA | FlexOffers ME campaign closed; India networks active | AED-EPC only (aggregator) | — | Low–Med | Unverified |
| Wingie / Enuygun | Flights | TR/GCC | No programme found | — | — | Direct ask | Not found |
| Holiday Factory, Musafir | — | — | No programme found | — | — | — | Not found |

## 4. Hotels beyond Agoda / Booking

| Supplier | Capability | Coverage | Access requirements | Cost / commission | Technical | Fit | Status |
|---|---|---|---|---|---|---|---|
| **Expedia Group Affiliate (Travel Creator) Program** | Deeplinks, widgets, embedded search; Expedia, **Hotels.com, Vrbo**; stays, flights, cars, activities | Global | Free ("Join for free") | **Up to 4%** per eligible booking; rates per product after login; paid on completed stays; **7-day cookie** (help centre) | APIs listed as a tool, no detail | **High** — adds Hotels.com + Vrbo links today | Verified: partner.expediagroup.com/en-gb/solutions/explore-our-affiliate-program ; help.creator.expediagroup.com (index) |
| Expedia Rapid | Full booking API (lodging, cars, flights, activities) | Global | Partner contract; we'd have to book | — | — | **Low** (booking) | Verified: developers.expediagroup.com/docs/products/rapid |
| Trip.com Affiliate | Links + (reported) data feed/API | Global | Free portal | Hotel **5% / 6% / 7%** (0–199 / 200–999 / 1000+ bookings/mo); intl flight **0.5% / 0.8%**; F+H 2–2.5%; train 2%; tours 4% (attractions 1.5%); cars 5%; transfers 5%; cruise 5% — "subject to change" | Paid USD/HKD bank transfer, completed trips only | **High** (in use; ask for feed/API) | Verified: trip.com/ask/questions/trip.com-affliate-program.html (Awin default differs: hotels 5.5%, flights 1%) |
| RateHawk (ETG) | Affiliate referral links/widgets **and** Affiliate API (JSON) | 2.5M+ properties | Ask account manager, state website + target customers; test key → **certification** → production key; limit increases need "reasonable necessity and the number of completed bookings" | Affiliate 5% (2021 release — Unverified current) | HTTP Basic (key id + token) | **Med** — confirm the affiliate API returns displayable prices + redirect, not booking | Verified: help.ratehawk.com/en/articles/9324649-affiliate-api |
| Hotelbeds (HBX) | Booking, Content, **Cache API** (price/availability download) | 300k hotels | Free evaluation key; profile → certification → live "real bookings" | Net rates (B2B) | — | **Low** (booking model) | Verified: developer.hotelbeds.com |
| WebBeds | B2B bedbank | Global, strong ME | Travel-trade only | Net rates | — | Low | Unverified |
| Google Hotel free booking links | Hotels/travel companies with **their own rates** appear free in Google Hotels via Hotel Center | Global | Hotel Center account + rate feed | Free | — | **Low** (we have no rates to supply) | Verified (index): support.google.com/hotelprices/answer/10472393 |
| Vrbo / Hotels.com | Via Expedia Group programme above | — | — | — | — | High (via Expedia) | Verified (Expedia page) |
| Gathern (KSA licensed P2P stays) / Almatar | — | KSA | No affiliate programme found | — | — | Med value; direct ask (Gathern) | Not found |

## 5. Activities, rail, ground transport, eSIM

| Supplier | Capability | Coverage | Access requirements | Cost / commission | Technical | Fit | Status |
|---|---|---|---|---|---|---|---|
| **Headout** | 10,000+ experiences, 80+ countries; widgets/links/API; prices shown in portal (AED for Dubai) | Strong UAE | Free, "no minimum bookings"; partnerships@headout.com | Per booking, higher with volume (rate not public) | Affiliate API (products/cities); terms from 27 Nov 2024 | **High** for step 4 (Dubai/AlUla) | Verified: partner.headout.com/affiliate |
| **Civitatis** | Tours, feed + API on request | Global (Spanish-led) | Free | **8–10%** by monthly volume; €1/participant free tours; **30-day cookie** | Paid monthly after activity, bank or PayPal (use bank) | Med–High | Verified: civitatis.com/en/affiliates/landing-frequently-asked-questions |
| Tiqets | Attractions tickets; API Program for OTAs | Global | Free, sign-up form | "Above market standard" (not public) | API docs linked | Med | Verified: tiqets.com/en/partner-program/ |
| TUI Musement | Partner API v3 (catalog, availability, carts) | Global | **Signed contract** → api-distribution@tui.com for application value | 7–10% on networks (Unverified) | OAuth2 client credentials; sandbox + prod | Med | Verified (index): partner-api.musement.com/reference |
| Klook | Affiliate (in use, aid 145685); partner API is a separate application tier | Asia/ME | Applied | — | — | High (in use) | Official API docs not found — Unverified |
| 12Go | Buses/trains/ferries (Asia, Europe); deeplinks, feed, API for established sites | Asia-heavy | Free; API on request with project description | **50% revenue share**, 30-day cookie | — | Med (Asia trips) | Verified (index): agent.12go.asia |
| Omio | Trains/buses/flights Europe; affiliate + Meta Search API (B2B page) | Europe | Programme via own page / Impact / TP | Depends on market + ROI; paid 30–60 days after invoice | API ≥1M MAU claim Unverified | Med | Verified (index): omio.co.uk/affiliate |
| Trainline | Rail EU/UK | Europe | **Partnerize**, fee-free | Partnerize network rates (not public) | — | Low–Med | Verified (index): thetrainline.com/about-us/partnerships/affiliates |
| Rail Europe | Rail EU | Europe | Via Travelpayouts | 1–4% (conflicting) | — | Low–Med | Unverified |
| Saudi Arabia Railways / Haramain HSR | Tickets only at sar.hhr.sa / stations | KSA | **No affiliate or public API found**; distribution deals only with Almosafer (2024), flynas (2025), Saudia, Kuwait Airways | — | Official link only | Link only (or via Almosafer if it opens a programme) | Verified: flynas.com/en/media-center/news-updates/flynas-inks-partnership-with-the-haramain-high-speed-railway/ ; zawya.com (Almosafer) |
| Uber | Deep links `https://m.uber.com/ul/?action=setPickup&pickup[...]&dropoff[...]` | Incl. KSA | None | No affiliate (no revenue) | Dropoff needs nickname/address; attribution not available when app not installed | Med (UX: "ride from airport") | Verified (index): developer.uber.com/docs/deep-linking |
| Careem | — | GCC | No public developer/deep-link docs or affiliate; only network CPI install offers (closed) | — | — | Low | Unverified |
| **DiscoverCars** | Car hire; **XML API** for OTAs | Global incl. KSA | Free; API conditions not on page | **70% of DiscoverCars' profit** + 30% of Full Coverage revenue; **365-day** click tracking | Paid monthly, PayPal or wire | **High** (applied; TP route lists 60%/25% — check which pays more) | Verified: discovercars.com/affiliate |
| Rentalcars.com | Car hire | Global | Network (Awin/CJ, conflicting) | ~6% (conflicting) | — | Med | Unverified |
| Localrent | Local car hire | No KSA/UAE presence | Via TP | 50% of Localrent margin | — | Low | Unverified (travelpayouts.com) |
| Invygo | Car rental/subscription | KSA, UAE, Qatar | Affiliate page exists (invygo.com/en-sa/affiliates) | Not read (403) | — | Med (local KSA supply) | Unverified |
| Yelo / Key (KSA rental) | — | KSA | Not found in this pass | — | — | Direct ask | Not found |
| Welcome Pickups | Airport transfers | Global (no KSA confirmed) | Tapfiliate (welcome.tapfiliate.com) | 8–9%, 45-day cookie (TP listing) | — | Med | Unverified |
| Kiwitaxi | Transfers | Global | Webmaster programme | Partner gets **50% of Kiwitaxi's commission** (~€6 avg) | — | Med | Verified (index): kiwitaxi.com/en/agency/faq |
| GetTransfer | Transfers | Global | Via TP | Not found | — | Low–Med | Unverified |
| **Airalo** | eSIM affiliate (links, codes); separate Reseller / Partner API | Global | Impact sign-up | **10% of final sale value** (after discounts) | Dashboard; affiliate API not offered | High (in use via TP; compare TP rate) | Verified: partners.airalo.com/solutions/affiliates |
| Holafly | eSIM | Global | Own programme | **10%** per sale | Coupon-based tracking | Med | Verified (index): esim.holafly.com/affiliate-program/ |
| Saily (Nord) | eSIM | Global | Own + Awin/Tradedoubler | **15%** per new user (official); 10% on some networks | — | Med–High | Verified (index): saily.com/affiliate/ |
| Yesim | eSIM | Global | Own programme | **From 10%**, new users only | % or fixed EUR | Med | Verified (index): yesim.app/affiliates |
| Nusuk (Umrah/Hajj) | Government platform | KSA | Official link only | — | — | Link only | Policy (no research needed) |

## 6. Free / non-commission data sources

| Source | Capability | Coverage | Access | Cost / licence | Technical | Fit | Status |
|---|---|---|---|---|---|---|---|
| **Frankfurter** | FX rates, history | 219 currencies, **SAR included** (54 providers) | No key | Free, **commercial use allowed**, no attribution stated | Rate-limited, no quotas | **High** — can replace open.er-api (see note) | Verified: frankfurter.dev/docs/ ; frankfurter.dev/currencies/ |
| open.er-api.com (exchangerate-api open tier) — **in use** (`src/lib/rates.ts`) | Daily FX | 160+ | No key | Free, commercial OK, **attribution link to exchangerate-api.com REQUIRED** on pages using the rates; no redistribution | 429 for 20 min when limited | **Compliance gap**: no attribution found in `src/` (only a code comment). Add link or switch to Frankfurter (also fits "never name data sources" rule). | Verified: exchangerate-api.com/docs/free |
| **OurAirports** | Airports, runways, countries, regions CSV | Global | Download | **Public domain**, nightly refresh | CSV on GitHub | High (airport names/coords) | Verified: ourairports.com/data/ |
| Open-Meteo | Weather/climate API | Global | No key | **Free tier non-commercial only**; CC-BY 4.0; <10k calls/day | Paid plans for commercial | **Low** unless paid (not used in code today) | Verified: open-meteo.com/en/terms |
| Nager.Date | Public holidays | **No SA, no AE** (EG, TR yes) | — | Open source | — | Low for KSA | Verified: nagerholidays.com/country |

## Top 8 recommendations (ranked by value to the flight/hotel supply gap)

1. **Wego Affiliate API (flights + hotels)** — the only live multi-seller flight API found with no traffic
   threshold; GCC sellers; 500 searches/h is enough for launch. *Next:* owner emails Wego affiliates
   (draft A). Ask: credentials + API Agreement; revenue model for API traffic (per handoff click vs per
   booking) and any fee; SAR + Arabic; seller count on RUH/JED/DMM routes; may results be cached
   (minutes) and merged with other sources on one page; is the 5% search-to-click ratio measured per day.
2. **KAYAK Flights Search API** — already applied. *Next:* owner replies to the same thread asking for
   the **free Sandbox** now (offered on the form), production criteria, KSA point of sale, revenue model.
3. **Saudi OTA direct (Almosafer first)** — biggest KSA seller set; network listings are closed, so only a
   direct deal works. *Next:* owner sends draft B to Almosafer partnerships (also ask: HHR train links,
   data feed or price API). Same email adapted to Rehlat and Wingie.
4. **Expedia Group Affiliate (Travel Creator)** — free, up to 4%, adds **Hotels.com + Vrbo + Expedia**
   sellers to hotel lists now. *Next:* owner joins; ask support to be notified when Travel Redirect API
   (Flight + Lodging Listings, up to 1,000 offers/call) reopens applications.
5. **Airline programmes on networks** — Emirates (TradeTracker/Partnerize, 1.25–2.5% base fare), Etihad
   (Partnerize, 1.2%), Qatar Airways (official multi-network), Oman Air (Awin), Jazeera (Admitad),
   flynas (Admitad, pending). *Next:* owner opens **Partnerize** + **TradeTracker** publisher accounts;
   add Oman Air + Trip.com to the pending Awin request. Links only — no fare data.
6. **Trip.com data** — hotel 5–7%, already live. *Next:* in the existing affiliation@trip.com thread ask
   for the affiliate hotel data feed (Awin profile says one exists) and any flight price feed.
7. **RateHawk Affiliate API** — exists, via account manager, certification required. *Next:* in the
   pending RateHawk thread ask: does the affiliate API return displayable prices with a redirect link
   (no booking on our side), and the current affiliate rate.
8. **Activities step 4: Headout + Civitatis (+ Tiqets)** — free, no minimums; Headout strong in UAE,
   Civitatis 8–10% with API on request. *Next:* owner joins both; ask each for API/feed with prices.
   Quick data win alongside: switch FX to **Frankfurter** (or add the required exchangerate-api link).

**Do not pursue now:** Duffel (metasearch use prohibited in its agreement), Tequila (invite-only),
Skyscanner (>100k), Aviasales real-time (≥50k MAU), GDS/consolidators (agency + booking model),
Open-Meteo free tier (non-commercial). **Risk to review:** the current Scrapingdog route scrapes
Google Flights / Skyscanner pages; their site terms were not checked in this pass — ask the owner
whether to keep it as a stop-gap until Wego/KAYAK answer, rather than buying the paid plan first.

## Draft partnership inquiries (drafts only — not sent)

### A. Wego — Affiliate API access
To: Wego affiliates team (address from company.wego.com/affiliate-program)
Subject: API partner request — Sfrtna, Arabic travel comparison for Saudi and Gulf travellers

Hello Wego Affiliates team,

Sfrtna (sfrtna.com, iOS and Android apps) is an Arabic-first travel comparison site for Saudi and Gulf
travellers. We never book or take payment: every result sends the traveller to the seller.

We would like to become a Wego API partner and use the Marketplace flights and hotels APIs, showing
Wego fares with your handoff links. Could you share:
1. API credentials (test key first) and the API Agreement;
2. how API partners are paid (per handoff click or per booking) and whether any fee applies;
3. support for SAR prices and Arabic (`ar`) content;
4. whether short caching (a few minutes) and showing Wego fares next to other partners on one
   results page are allowed.

We will keep all searches from real users and follow the 5% search-to-click policy. Happy to share
traffic figures and screenshots of the integration before go-live.

Kind regards,
[Name], Sfrtna

### B. Almosafer — affiliate / data partnership
To: Almosafer partnerships
Subject: Partnership request — Sfrtna travel comparison (flights, hotels, Haramain train)

Hello Almosafer team,

Sfrtna (sfrtna.com) is an Arabic travel comparison site and app for Saudi and Gulf travellers. We do
not sell travel: our "book" buttons send the traveller to the seller's own site.

Many of our visitors fly from Riyadh, Jeddah and Dammam, and we would like Almosafer to appear in our
flight and hotel results. Could you tell us:
1. whether Almosafer has an affiliate programme (own or via a network) and its terms;
2. whether a price feed or search API is available to affiliate partners, so your live fares can be
   shown in our results with a tracked link;
3. whether Haramain train tickets can be linked through Almosafer.

We would be glad to arrange a short call.

Kind regards,
[Name], Sfrtna

### C. KAYAK — Flights Search API (follow-up to the existing application)
To: partnerships@kayak.com
Subject: Flights Search API — Sandbox request (Sfrtna, Saudi Arabia)

Hello KAYAK Partnerships team,

Following our application, we would like to start with the free Sandbox for the Flights Search API.
Sfrtna (sfrtna.com) is an Arabic travel comparison site for Saudi and Gulf travellers; we never book,
every result links to the seller.

Could you confirm:
1. Sandbox access for our team;
2. the criteria and timeline for production access;
3. support for Saudi Arabia as point of sale, SAR prices and Arabic;
4. the revenue model for API traffic and any caching or display rules.

Kind regards,
[Name], Sfrtna

### D. Airlines — metasearch fare feed (Saudia, flynas, flyadeal, Emirates, Qatar, Etihad, Turkish)

Subject: Metasearch partnership — live fares and deeplinks (Sfrtna, Saudi Arabia)

Hello [Airline] e-commerce / distribution team,

Sfrtna (sfrtna.com, iOS and Android apps) is an Arabic travel comparison site for Saudi and Gulf
travellers. We never sell or book: every fare links to the seller's own booking page.

We would like to show [Airline]'s own fares, with a deeplink to your website, next to other sellers.
Could you tell us:
1. whether you offer metasearch partners a live fare API or fare feed (directly or through a channel
   such as Amadeus MetaConnect, Sabre or an NDC aggregator), and its conditions;
2. the deeplink format to open a selected itinerary on your site, and any affiliate or CPC/CPA terms;
3. display rules (SAR, Arabic, caching, branding).

Kind regards,
[Name], Sfrtna

### E. Amadeus — MetaConnect Network (airlines' own fares)

Subject: MetaConnect Network — travel media partner enquiry (Sfrtna, Saudi Arabia)

Hello Amadeus MetaConnect team,

Sfrtna (sfrtna.com, iOS and Android apps) is an Arabic flight and hotel comparison site for Saudi and
Gulf travellers; we never book, every result links to the seller.

We are interested in joining the MetaConnect Network as a travel media partner, to show airlines' own
fares with deeplinks. Could you share:
1. the eligibility criteria for travel media partners (traffic, company, markets);
2. the commercial model (CPC/CPA, fees, minimums) and which airlines serving Saudi Arabia take part;
3. technical access (API, sandbox, rate limits), SAR and Arabic support, and display/caching rules.

Kind regards,
[Name], Sfrtna
