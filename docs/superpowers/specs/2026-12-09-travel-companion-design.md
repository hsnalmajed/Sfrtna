# «رفيق السفر» — Travel Companion: design

Date: 9 Dec 2026. Status: DRAFT for the owner's approval. Nothing is built
until he approves this document.

Builds on the 5 Dec notes in `docs/PROJECT_AUDIT.md` §11 («Feature رفيق
السفر»): its acceptance bar stands. Where the owner's 9 Dec description
differs from §11 (hand-off to the results page instead of picking inside
the companion), 9 Dec wins; §11's trip summary is kept (§7.6).

---

## 1. Intent — what it is and why

A tab on the home page where a guided assistant talks with the traveller,
asks the right questions for what he wants, shows him every option that
fits, and sends him to the right page to book — then keeps the conversation
open and offers the next useful thing (hotel after a flight, a day plan,
activities, eSIM, transfer, the official visa link…).

Owner's words (9 Dec), in order:
1. The traveller opens «رفيق السفر» and sees, neatly and elegantly, how it
   can help: book flights, book hotels, both together, travel services,
   activities, travel seasons, and so on.
2. Then dates and number of travellers.
3. Then the budget: **required** when he asked «اقترح لي وجهة / فندق»;
   **optional** when he already has a destination or a hotel.
4. Then **every option that fits**, by his choices and preferences (stars,
   direct, breakfast, …).
5. When he picks one → the booking page to finish there (pick the flight,
   the room, …).
6. The conversation stays open: «تبي تعمل خطة سياحية لوجهتك؟», then
   services that help on the trip.
7. Not only flights and hotels: **every service has its own scenario** (e.g.
   «أبي خطة سياحية» asks what a plan needs).
8. It serves the traveller AND earns for us from the other things the site
   offers — and also gives him useful links that earn nothing (e.g. a
   country that needs a visa → the official site to apply).
9. Some travellers only want **an expected budget** for a destination, a
   hotel or a country → a range «من – إلى» from the numbers we have.
10. «Professional, accurate, simple for the traveller, complete — a strong
    addition that draws travellers to the site.»

Why: one guided path instead of many separate forms raises conversion and
cross-sell (hotel, plan, activities, services after a flight), and is a
reason to choose Sfrtna over sites that only search.

## 2. Goals, non-goals, anti-goals

**Goals**
- Every service the site offers is reachable from the companion, each with
  its own question scenario (§6).
- Every price on screen is a live partner price from our own engines; every
  exit goes through our existing partner links with our tags.
- Answer by tap (always) or by typing (AI understands the text and fills
  the steps — several at once when he writes a whole sentence).
- One smooth flow on a 360 px phone, Arabic first, RTL; English too.
- The trip survives back, refresh and a shared link.
- Measurable: every step, hand-off and follow-up counted in the weekly
  report.

**Non-goals**
- No booking or payment inside Sfrtna (unchanged rule; Apple 5.1.1(ix)).
- Not a general chatbot: travel only; anything else gets a short polite
  redirect.
- Does not replace the existing forms and results pages — it feeds them.

**Anti-goals (failure even if it «works»)**
- A price, availability, visa outcome or fact invented by the AI.
- A cut list («top 10») that hides options the results page would show.
- A question asked twice, or a question whose answer he already gave.
- A dead end: every screen has a next step or a way back.
- Slower than using the form directly for someone who knows what he wants.
- Unbounded AI spend.

## 3. Constraints (from the project's standing rules)

- Live prices only. The budget range «من – إلى» (row 12) follows the
  owner's decision Q1 (§9): flights and hotel from live prices only. Fact: today's budget advisor
  (`src/lib/ai/budgetEstimate.ts`) mixes live prices with fallbacks marked
  `live: false` (cached fares, stored typical hotel ranges) and, with no
  destination, cuts its list to 18 (`.slice(0, 18)`).
- Budget strictness: over budget or unpriced = never shown in suggestion
  lists (`src/lib/budgetStrict.ts`).
- Visa (owner 9 Dec, decision F2): the visa type is shown only from
  `src/data/visaStatus.ts` (Saudi passport, each entry sourced and dated),
  with «تأكّد قبل السفر»; links to official sources (IATA Travel Centre,
  Saudi MOFA, the country's official portal) and the visa agencies in
  `src/lib/visaProviders.ts` (Direct). Never an invented status or URL.
- Insurance: partner link only, no comparison.
- Never name data sources or tools to visitors.
- Every new `/api` route in `edge-guard.js` ROUTES (`check-guard.mjs`).
- AI calls behind `takeAi()` caps (`src/lib/ai/quota.ts`); the provider is
  `src/lib/ai/provider.ts` (OpenAI today, owner's decision 21 Oct;
  provider is a setting).
- Apple (the iOS app loads the site): 5.1.1(ix) no in-app booking;
  5.1.2(i) explicit permission before personal data goes to a third-party
  AI; 5.1.2 ATT unchanged (partner prices after Allow, as today); 4.2
  real value. → **يوافق**, with the consent step of §7.4.
- Worker limits: no big JSON imported into Worker code.

## 4. Competitors (checked 9 Dec 2026)

- KAYAK «Ask AI» (2026): chat with flight/hotel/car results updating beside
  it; English-first.
- Almosafer: a ChatGPT app (Apr 2026), Arabic/English, hotels, multi-city
  itineraries — lives inside ChatGPT, not on its own site.
- Expedia «Romie», Booking.com AI trip planner: planning assistants tied to
  their own inventory.

Our edge: on our own site and app; Gulf Arabic first; every service in one
flow (flights, hotels, both, suggestions, plan, activities, services,
seasons, visa links, budget range); live prices from many sellers, not one
inventory; useful links even without commission.

## 5. Approaches considered

1. **Guided companion (CHOSEN).** Each service has a fixed scenario of
   steps. The traveller answers by tapping ready answers or by typing; one
   small AI call turns typed text into the scenario's fields (intent +
   slots, strict JSON, no prices, no web search). All wording comes from
   our dictionary; all results from our engines. Accurate, every path
   testable, fast, low and predictable cost.
2. Free agent: the AI decides every step and calls our engines as tools.
   More flexible, but 5–10× the AI calls per conversation, slower, may skip
   or misread a question, and every path cannot be guaranteed — fails the
   owner's «I will not spend time finding errors» bar.
3. Buttons only, no AI. Cheapest, but not an assistant and not
   competitive.

Owner handed the how to Claude («professional, accurate, competitive»);
Claude chose 1. Parts can grow toward 2 later (e.g. AI-written «why this
fits you» lines) once cost per conversation is measured.

## 6. Scenarios — every service

Notation: **R** = required, *o* = optional, (d) = has a default the
traveller sees and can change. A step is skipped when its slot is already
filled (by an earlier answer, by typed text, or by context such as the
origin airport from `/api/origin`).

| # | Intent (tile) | Steps (slots) | Result shown in the companion | Hand-off (the «اختر» / «كل النتائج» page) | Follow-ups offered |
|---|---|---|---|---|---|
| 1 | ✈️ طيران — وجهة معروفة | from (d) · to R · trip type R (one-way / return / multi-city legs) · dates R · travellers + cabin (d 1 adult, economy) · budget *o* · prefs *o* (direct, bag, departure time) | A summary card: route, dates, party, prefs, chips to edit | `/results?…` (same params as TripPlanner) — the full list, never cut | hotel in that city, same dates (prefilled) · plan · activities · eSIM / transfer · visa link if needed |
| 2 | 🏨 فنادق — مدينة | city R · dates R · travellers + rooms (d) · budget *o* · prefs *o* (stars, breakfast, free cancel, near-to, kind) | summary card | `/hotel-results?hmode=discover…` (HotelPlanner's city mode) | flights to that city · plan · activities · services |
| 3 | 🏨 فندق معيّن | hotel name R (suggestions as he types, existing `/api/hotel-suggest`) · dates R · travellers + rooms (d) | summary card | `/hotel-results?hmode=known…` | as 2 |
| 4 | ✈️+🏨 الاثنين معًا | as 1 + hotel prefs + hotel check-out (one-way) | summary card | `/results?…` with the combo params (`writeCombo`) | plan · activities · services |
| 5 | ✨ اقترح لي وجهة | from (d) · dates R (or month + nights) · travellers (d) · **budget R** · kind of trip *o* (beach, nature, cities, family…) · continent *o* · direct *o* · several countries *o* (n, existing rule) · flight only / flight + hotel | **every destination that fits**, as cards drawn as he scrolls (live price, nights, why: season/kind), from the existing discover engine; empty → chips «غيّر التواريخ ±3 أيام» / «ارفع الميزانية» (never over-budget results) | tap a card → `/results?mode=known…` (or combo) for that city | as 1 for the chosen city |
| 6 | ✨ اقترح لي فندق | city R · dates R · travellers + rooms (d) · **budget R** · stars / breakfast / area *o* | **every hotel that fits** (live price, ★, rating, km), drawn as he scrolls, from the existing hotel engines | tap → the hotel's page (every-site prices); «كل النتائج» → `/hotel-results?hsug=1…` | flights · plan · activities |
| 7 | 🗺️ خطة سياحية | city R (or country → pick city) · days or dates R · who (family, couple, friends, solo) (d) · interests *o* · pace *o* | the plan built by the existing engine (`/api/ai/plan`, guide rules first) shown as a day list | the city page plan tab (`?view=plan`) to save / print / map | hotel · activities of the plan · services |
| 8 | 🎟️ أنشطة وتذاكر | city R · dates *o* · kind *o* · budget *o* | every priced activity that fits (existing activity lists), drawn as he scrolls | partner page via our `/api/go/*` links; «الكل» → city page activities tab | plan · transfer |
| 9 | 🧳 خدمات السفر | which service R (eSIM, airport transfer, car, luggage, insurance-link) · city / country R · dates *o* | the service's offers with live prices; a service with no priced source is not offered (Q2, §9) until a price source exists | `/services?code=&city=` or the partner link | the other services |
| 10 | 🌤️ مواسم السفر | month R (or «الآن») · kind *o* · continent *o* | destinations at their best that month (same data as `/seasons`, filtered in the companion) | the city page (`/seasons` reads only `?city=`) | 5 with those cities · 1 |
| 11 | 🛂 التأشيرة | nationality (d Saudi) · country R | per Q3 (§9): whether a visa is needed and its type (بدون تأشيرة / عند الوصول / إلكترونية / مسبقة) from `visaStatus.ts` with its check date + «تأكّد قبل السفر»; then where to apply: the country's official portal, Direct (`directVisaUrl`), IATA Travel Centre, Saudi MOFA. `visaStatus.ts` covers Saudi passports only → other nationalities: no type, links only; a country not in the data: «تحقّق من المصادر الرسمية» + links | the official site (no commission) | flights · hotels for that country |
| 12 | 💰 ميزانية متوقعة | what R (destination / country / a hotel) · from (d) · dates or month + nights R · travellers (d) · style (budget / mid / luxury) (d mid) · trip type (one-way / return / multi-city) | a range «من – إلى» for flights and hotel from LIVE prices only (no cached fares, no stored hotel ranges; a part with no live price says «لا يوجد سعر حي الآن» and shows no number); daily spending separately, labelled «تقدير» with its sources; a recommended budget — `/api/budget-estimate`, changed per Q1 (§9) so its `live: false` fallbacks are never shown (the `/budget` page follows the same rule). A country → its main gateway city; a hotel → its city's flights + that hotel's own live price (hotel engine) — both NEW inputs to `EstimateRequest`, which today takes an airport/city code and dates only | «ابحث بهذه الميزانية» → 5 or 1 with the budget filled | 1 · 2 · 7 |
| 13 | 💱 العملة | from / to (d SAR → the destination's) · amount *o* | the live rate and the converted amount | `/currency` | — |
| 14 | ❓ غير ذلك / كتابة حرة | free text | AI picks the intent and fills slots → jumps into that scenario; not travel → a short polite line + the tiles | — | — |

Fixes required by this design (found 5 Dec): the budget advisor offers
only return trips → add one-way and multi-city (row 12).

## 7. How it works

### 7.1 Where it lives (Claude's call — owner may correct)
- **Home page:** a new first tab «رفيق السفر» in the home search area
  (next to the booking tab, `planEvents.ts` / the showcase). It shows the
  greeting, the 12 service tiles and a text box.
- **First answer → its own page `/[locale]/companion`**, full height on a
  phone (a chat inside a scrolling home page is cramped and fights the
  page scroll). Back returns to the home tab. The bottom app bar's «احجز»
  is unchanged.
- **Results pages** opened from the companion carry `cmp=1` and show a
  small floating «↩ رفيق السفر» pill to come back and continue with the
  follow-ups.

### 7.2 Screen (phone, RTL)

```
┌──────────────────────────────┐
│ ← رفيق السفر            ⟲ جديد │
├──────────────────────────────┤
│ 🧭 أهلًا! كيف أساعدك في سفرتك؟   │
│ ┌────────┐┌────────┐┌────────┐ │
│ │✈️ طيران ││🏨 فنادق ││✈️+🏨 معًا│ │
│ └────────┘└────────┘└────────┘ │
│ ┌────────┐┌────────┐┌────────┐ │
│ │✨ اقترح  ││✨ اقترح  ││🗺️ خطة   │ │
│ │  وجهة   ││  فندق   ││ سياحية  │ │
│ └────────┘└────────┘└────────┘ │
│ ┌────────┐┌────────┐┌────────┐ │
│ │🎟️ أنشطة ││🧳 خدمات ││🌤️ مواسم │ │
│ └────────┘└────────┘└────────┘ │
│ ┌────────┐┌────────┐┌────────┐ │
│ │🛂 تأشيرة││💰 ميزانية││💱 عملة   │ │
│ └────────┘└────────┘└────────┘ │
│        أنت: ✨ اقترح لي وجهة   │
│ 🧭 متى تبي تسافر؟               │
│  [هذا الشهر] [الشهر الجاي]      │
│  [📅 اختر التواريخ]             │
├──────────────────────────────┤
│ الرياض · 2 بالغين · —  ✎       │  ← answers so far, tap to edit
│ ┌──────────────────────────┐ │
│ │ اكتب طلبك… مثال: أسبوع في  │➤│
│ │ تركيا بـ8 آلاف مع عائلتي   │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

- One question at a time, in a bubble, with ready answers as chips under it
  and the right picker when needed (the existing date picker, travellers
  sheet, airport and city inputs, budget box — the same components as the
  forms, so behaviour is identical).
- A summary bar of answers so far; tapping one goes back to that step.
- Results inside the chat as the site's existing cards (destination cards,
  hotel cards), drawn as he scrolls.
- Brand look: navy/sun, glass on the home tab, the site's fonts; no new
  design language.

### 7.3 The engine (client)
- `src/lib/companion/scenarios.ts`: one declarative list per intent:
  steps, slot, required/optional, default, chips, validation (reusing the
  forms' validators), skip rule. Pure and unit-tested.
- `src/lib/companion/state.ts`: `{ intent, slots, step, history }`, kept in
  the URL (`?s=` compact base64url, ≤ ~1.5 KB) + sessionStorage → back,
  refresh and share keep the trip.
- `src/lib/searchUrls.ts`: the URL builders AND the `validate()` functions
  now inside `TripPlanner.tsx` (validate ~line 291) and `HotelPlanner.tsx`
  (~line 147) moved into pure functions used by the forms AND the
  companion — so both always send the same search and refuse the same
  answers (no drift). This touches the live forms: their behaviour must be
  unchanged (tests compare URLs and errors before/after on fixed inputs).
- `src/components/companion/*`: page, bubble, chips, summary bar, result
  lists (wrapping existing cards).

### 7.4 AI — understanding typed text only
- New route `POST /api/companion/understand` (ROUTES: page, heavy). Input:
  text (≤ 500 chars), current intent + slots, locale, today. Output strict
  JSON: `intent?`, `slots` (only known enum/fields: cities, IATA, dates,
  party, budget + currency, prefs), `missing?`, `not_travel?`. Low effort,
  no web search, short timeout; the client validates every slot again
  (city must exist in our data, dates valid, budget > 0).
- The AI never writes prices, availability, visa outcomes or facts; all
  bubbles come from the dictionary.
- Cap: new `AI_CAPS.companion` (proposal: daily 300, monthly 6,000 calls;
  owner approves the numbers). Past the cap or with the AI off: the text
  box shows «اختر من الخيارات» and buttons keep working — nothing breaks.
- Same text + state cached 1 day (no second bill on refresh).
- Cost: measured from the provider's `usage` on staging before release and
  reported to the owner (input/output tokens per message × the model's
  price); no figure is assumed here.
- Provider: the site's existing one (`provider.ts`, OpenAI — owner's
  decision 21 Oct; key already a Runtime secret). §11's «Claude
  Haiku/Sonnet» was a note, not a decision; the provider stays a setting.
- **Consent (Apple 5.1.2(i)):** before the first step that sends anything
  to the AI: typed text, the plan (row 7, when the AI builds it — the guide
  rules need none) and the daily-spending part of the budget (row 12). A
  short card: what is sent (his text / city, dates, party — nothing
  personal), why, link to the privacy page → «موافق» / «أكمل
  بالاختيارات». Stored per device. Without consent: taps only; rows 7 and
  12 use their no-AI parts. Privacy page gets one paragraph.
- Found while designing: the live `/budget` and plan pages call the AI
  today with no consent step and the privacy page says nothing about AI →
  the same consent card goes there too (phase 4; small, flagged to the
  owner).
- Plan cap: the companion's plan requests share `AI_CAPS.plan` (80/day,
  site-wide); measured on staging, raised only with the owner's approval.
- Suggestion searches (rows 5, 10, 12) use the same engines, caches and
  caps as the forms (≈ 8 SerpApi searches per new «suggest», 6 h cache);
  the pending owner decision on a paid plan is unchanged.

### 7.5 Results and hand-off
- **Booking lists** (flights for a route, hotels in a city) are never
  shown cut inside the chat: the companion shows the summary card and «اعرض
  النتائج» opens the full results page (all filters, every seller).
- **Suggestions** (destinations, hotels to suggest, activities, seasons)
  are shown in the chat **in full**, drawn as he scrolls, using the same
  engines and budget rule as the results pages.
- Every exit to a partner uses the existing `/api/go/*` links (tags,
  robot guard, `tap=` stamp).

### 7.6 Follow-ups (keeps the conversation open — and earns)
After a hand-off or when he comes back via the pill, the companion offers
the next steps for that trip, prefilled (same city, same dates, same party):
flight → hotel → plan → activities → services (eSIM, transfer, car) →
visa link when the country needs one (no commission, still offered) →
budget range. Each is one tap. Order by what he has not done yet.

**Trip summary (from §11):** when he taps «احجز/اختر» on a results page
opened with `cmp=1`, the page records that offer (what, seller, live price
shown, link) in the companion state (sessionStorage). Back in the
companion, «ملخص رحلتك» lists what he picked — flight, hotel, plan,
activities, services — each with its own partner button and the price as
it was shown, labelled «السعر وقت اختيارك». Nothing is booked or paid
here.

### 7.7 Measurement
`/api/stats` kinds `companion_start`, `companion_step`, `companion_handoff`
(intent, step, hand-off page), `companion_followup`, `companion_ai`
(ok / busy / off). Weekly report gets a «رفيق السفر» block: starts,
completion per intent, hand-offs, follow-ups taken, AI calls and cost.

### 7.8 Failure and empty states
- AI off / busy / timeout → buttons only, one line explaining it.
- An engine fails → «حاول مرة أخرى» + «افتح صفحة البحث» with the same
  answers.
- Nothing fits the budget → no over-budget items; chips to change dates,
  budget or kind.
- Offline (app) → the site's existing offline page.

## 8. Rollout and acceptance

- Built behind a preview switch (`?companion=1`, stored like `?form=2`);
  the owner sees it only after the acceptance bar below passes; then on
  for everyone by his approval.
- Phases (each fully tested before the next):
  1. Engine + page + home tab + intents 1, 2, 3, 4 + shared URL builders.
  2. Intents 5, 6, 12 (+ budget advisor one-way / multi-city fix).
  3. Intents 7–11, 13, 14 + follow-ups + measurement.
  4. Typed-text AI + consent + caps + cost report.
- **Acceptance (owner, 5 Dec — unchanged):** (1) an e2e test for every
  path: each intent × destination known / suggested × one-way / return /
  multi-city × budget given / not × adults / children / infants, on staging
  with live prices; (2) layout gate 360 / 390 / desktop, AR / EN, text ×1.3:
  no sideways scroll, overlap or shift, every control tapped; (3) 0 console
  errors, 0 failed requests; (4) every price on screen = live partner
  price, every exit priced or a real partner link; (5) back / refresh /
  share keep the trip; (6) an independent code review + a written
  walk-through with screenshots in `docs/TEST_PLAN.md`.

## 9. Decided by the owner / Claude's calls / open

**Owner (9 Dec):** a home-page tab; every service with its own scenario;
budget required for suggestions, optional otherwise; show every fitting
option; hand-off to the booking page; conversation stays open with
follow-ups; non-commission useful links (visa); budget range «من – إلى»;
professional, accurate, competitive. **Owner (5 Dec):** acceptance bar;
every option every tool offers; AI spend approved by him.

**Claude's calls (owner may correct):** approach 1; own page after the
first answer; booking lists open the results page rather than a cut list
in the chat; AI used only to understand typed text (wording from the
dictionary); the existing AI provider; caps 300/day, 6,000/month; the
trip summary from recorded picks; the companion tab is first in the home
tabs and highlighted, but the home page still opens on its current tab
(no change to the first view); phases above.

**Owner's answers (9 Dec, after the review):**
- Q1 Budget range: **live prices only** — flights and hotel from live
  prices; no cached or stored figures; daily spending shown apart as a
  labelled estimate with sources.
- Q2 Services with no live price (eSIM, cars, luggage, Klook, GYG):
  **hidden** until a price source exists (§11 gate «no unpriced exit»).
- Q3 Visa (also settles F2 site-wide): show **whether a visa is needed and
  its type** (from the sourced, dated `visaStatus.ts`) and **where to
  apply**: official sites (IATA, MOFA, the country's portal) and agencies
  such as Direct. The repo `CLAUDE.md` visa rule is amended to match.

## 10. Left to the builder

Component structure inside `src/components/companion/`, the exact URL
state encoding, test file layout, chip wording polish (Arabic reviewed by
the owner on the preview), animation details (subtle, respects reduced
motion).
