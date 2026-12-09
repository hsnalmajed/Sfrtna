# «رفيق السفر» — phase 3 plan (owner 9 Dec: «ابدأ المرحلة 3»)

Design: `docs/superpowers/specs/2026-12-09-travel-companion-design.md` §6 rows
7–11, 13, 14, §7.6 (follow-ups), §7.7 (measurement). Branch
`claude/travel-companion-design` only — no merge, no deploy. Preview only
(`?companion=1`).

## Apple check (before coding) — **يوافق**
- 5.1.1(ix): nothing is booked or paid in the app; every exit is a partner
  link (Viator via its affiliate URL) or an official site (visa).
- 5.1.2(i): nothing typed or answered goes to a third-party AI in this phase:
  the plan is built by our own guide rules (`guideOnly`, see 7), free text is
  read on the device (see 14). AI + consent stay phase 4.
- 4.2: real, native-feeling value (plan, priced activities, visa answer).

## New services (tiles now grouped: احجز · اقترح لي · خطّط لرحلتك)

| # | Intent | Steps | Answer / hand-off |
|---|---|---|---|
| 7 | `plan` | our city R · dates R (1–14 days) · who R (chips) · interests *o* (multi) · pace *o* | plan built IN the chat by `/api/ai/plan` with `guideOnly: true` (rules, no AI, no cost) and shown with the site's own `SmartPlanView` (save / print / map / swaps). No guide yet → no AI call: «افتح مخطّط المدينة» (city page `?view=plan&from&to`). |
| 8 | `activities` | our city R · budget per person *o* | every priced Viator activity of the city, drawn as he scrolls (`ViatorOffers`, + `maxPrice`); with a budget: priced ≤ budget only (converted by `/api/rates`, no rate → «حاول مرة أخرى», never unfiltered). «كل الأنشطة» → city page `?view=activities`. Klook/GYG hidden (Q2: no live price). Dates not asked: they change nothing in Viator's list. |
| 9 | `services` | service R (asked only when more than one is priced) · our city R | priced services only (Q2): today **airport transfer** (Viator, live prices). eSIM / cars / luggage / insurance hidden until priced. «كل الخدمات» → `/services?code&city`. |
| 10 | `seasons` | month R (this month, next…, any month) · continent / season kind *o* | every destination rated ممتاز / جيد جدًا that month (same data and rule as `/seasons`), not cut, drawn 24 at a time, from NEW `GET /api/companion/seasons` (edge-guard ROUTES). Card → city page. |
| 11 | `visa` | nationality (d Saudi: «سعودي» / «جنسية أخرى») · country R (new `CountryInput`) | Saudi: type from `visaStatusFor` (+ checked date, official source, «تأكّد قبل السفر»), then where to apply (`VisaOfficialLinks`: IATA, MOFA, official portal, Direct). Not in the data: «تحقّق من المصادر الرسمية» + links. Other nationality: no type, IATA + the country's official portal only. Link: `/visa/<code>`. |
| 13 | `currency` | from (d SAR) · to R · amount (d 100) — one screen | live rate (`/api/rates`) and the converted amount; no rate → said, no number. → `/currency?from&to`. |
| 14 | free text | text box on the first screen | read **on the device** (`understandLocal`): service words (AR/EN) + our city / country / airport names → opens that service with what it found filled; nothing found → a short line + the tiles. AI joins in phase 4 (consent + caps). |

## Follow-ups (§7.6)
- `followUps(state)` (pure): after a hand-off or an answer, the next useful
  services for the SAME trip, prefilled (city ↔ airport via `CITY_AIRPORTS`,
  same dates, same party), ordered by what he has not done yet
  (`past: Intent[]` kept in the state): flights → hotels → plan → activities →
  services → visa (only when the country is not «بدون تأشيرة») → budget.
- Shown as one-tap cards at the end; «خدمة أخرى» keeps the plain tiles.
- **Deferred to phase 4:** the trip summary of picks made on results pages
  (needs the results pages' «احجز» buttons; the flights widget lives in a
  shadow root and cannot report a pick) — flagged to the owner.

## Measurement (§7.7)
- `STAT_KINDS` + `companion_start` (intent), `companion_step` (intent.slot),
  `companion_handoff` (intent), `companion_followup` (from>to).
- `trackCompanion()` in `src/lib/analytics.ts` (anonymous counts only, same
  host rule as the rest).
- Weekly report: «رفيق السفر» block (starts, steps, hand-offs, follow-ups).

## Done when
- Unit tests: steps / checks / skip rules of every new intent, follow-ups,
  free-text reader, state round-trip (`npm run check`).
- e2e (`scripts/e2e.mjs`, no price spent): each new intent to its answer or
  hand-off; free text opens the right service; a follow-up keeps city/dates.
- tsc, eslint (changed files, 0 warnings).
- Playwright local: 360 / 390 ar + en, app UA, text ×1.3: no sideways scroll,
  no cut text, every new control tapped, 0 console errors.
