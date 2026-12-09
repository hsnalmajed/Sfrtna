# «رفيق السفر» — phase 4 plan (owner 9 Dec: AI caps approved, «ابدأ المرحلة 4»)

Design: `docs/superpowers/specs/2026-12-09-travel-companion-design.md` §6 row
14, §7.4 (AI — understanding typed text only), §7.6 (trip summary), §7.7
(`companion_ai`). Branch `claude/travel-companion-design` only — no merge, no
deploy. Preview only (`?companion=1`).

## Apple check (before coding) — **يوافق**
- 5.1.2(i) (data shared with a third-party AI): nothing typed leaves the
  device until the traveller taps «موافق» on a card that says what is sent
  (his typed text only, nothing personal), why, and links to the privacy
  page's new «الذكاء الاصطناعي» section. «أكمل بالاختيارات» = taps only, never
  asked again on this device. Its own key `sfr-ai-consent-text`: a «yes» to
  the budget's daily-spending card (city, style, currency) does not cover
  free text, which is different data. Same helpers as the budget card
  (`src/lib/companion/aiConsent.ts`, moved out of `BudgetAnswer`).
- 5.1.1(ix): nothing booked or paid; the AI only picks the service and fills
  its questions, every exit is unchanged.
- 4.2 / 2.3: the AI never writes prices, availability, visa status or facts
  (the anti-goal of §2): its answer is fields only, re-checked by the pure
  engine; every bubble still comes from our dictionary.

## 1. Free text with AI (fallback only)
- Order: `understandLocal` first (on the device, free). Only `none` goes on.
- `none` → consent («» → card; «no» → the plain «لم أفهم» line + tiles;
  «yes» → send). Sending shows «نقرأ طلبك…».
- NEW `POST /api/companion/understand` (`edge-guard.js` ROUTES, page, heavy).
  Body `{ text ≤ 500, locale }`. Answer always HTTP 200 JSON (no console
  error in the page): `{ ok: true, reading }` or `{ ok: false, reason:
  off | busy | bad_request | error }`.
  - AI off (`aiConfigured()` false) → `off`.
  - Cache first (`edgeCache` `readJson`, key = locale + today + SHA-256 of
    the text, 1 day): a repeat costs no call and no cap.
  - Cap: `takeAi("companion")`, new `AI_CAPS.companion = { daily: 300,
    monthly: 6000 }` (owner 9 Dec), site-wide (same Durable Object counter
    as plan/budget). Spent → `busy`.
  - `aiJson` (the site's provider), `search: false`, effort low, 20 s.
    Strict schema: `intent` (our 13 or `none`), `not_travel`, origin /
    destination city (English), destination country (ISO-2), dates, adults,
    children ages, amount + currency, target currency, month. Usage tokens
    logged for the cost measurement.
  - Server cleans (pure `cleanAiAnswer`): intent in our list, IATA only
    through our airport list (`searchAirports`), country only through
    `findCountry`, dates ISO, future, return after departure, ≤ 400 days
    ahead, party 1–9 adults / children 0–17, amount > 0, currency codes
    `[A-Z]{3}`, month 1–12. Anything else = null.
- Client (pure `fromAiReading` in `src/lib/companion/aiReading.ts`): city
  names only through our lexicon (exact name, AR/EN) or the destination's
  airport city; every slot goes through `answer()` → `checkAnswer()`, so a
  value the search refuses is simply asked. `not_travel` / no intent → the
  place's services (if a city was named) or «لم أفهم».
- Any failure (off, busy = cap reached, timeout, bad answer) → the plain
  «لم أفهم» line + the tiles. No error wording.
- Measurement: stats kind `companion_ai` (service | place | none | busy | off
  | error | declined) → weekly report «رفيق السفر» row. Cost: from the
  logged tokens on staging (no key locally) — reported to the owner, not
  assumed.
- Privacy page: one section «الذكاء الاصطناعي» (`#ai`): what each AI feature
  sends (typed text; the plan's city/days/interests; the budget's city/style/
  currency), nothing personal, only after the card, provider not named.

## 2. Trip summary «ملخص رحلتك»
- Built from companion state only — data we really hold:
  the trip (`tripOf`: city, dates, travellers), the services finished for
  this trip (`trail`: each service, its results page address when one was
  opened, its departure day), and how many follow-up cards were taken.
- New state fields (parsed defensively, a bad list is dropped, not the
  conversation): `trail?: { i: Intent; h?: string; d?: string; f?: 1 }[]`
  (≤ 16, `h` = our own path only), `fu?: true` (this conversation came from
  a follow-up card). Recorded when a follow-up or «ابحث بهذه الميزانية» is
  taken (pure `withStep` in `src/lib/companion/summary.ts`).
- Shown at the end of a conversation (with the follow-ups) once at least
  one service is finished. Each finished results search keeps «افتح النتائج»
  (live prices there, fresh); hidden when its day has passed.
- **Not faked:** no prices and no «picks». The flights widget draws inside
  a shadow root and cannot tell us which ticket he chose; hotel and partner
  pages are outside our page. The card says so in one line: what he picks
  on the results and partner pages is not kept here. (§7.6's «what he
  picked» needs each results page's «احجز» to report its offer — a later
  phase, owner to decide.)

## Done when
- Unit (`node --test src/lib/companion/`): cleanAiAnswer bounds, fromAiReading
  per intent (refused values asked again), summary steps / follow-up count /
  past-day links, state round-trip with `trail`.
- e2e (no AI call spent): a request the device cannot read → consent card,
  nothing sent; «أكمل بالاختيارات» → «لم أفهم» + tiles; a follow-up chain
  shows «ملخص رحلتك» with both services.
- tsc, eslint (changed files, 0 warnings), `npm run check`.
- Playwright local: 360 / 390 ar + en, ×1.3 text, iOS + Android app UA: no
  sideways scroll, no cut text, 0 console errors, every new control tapped.
