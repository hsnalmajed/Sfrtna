# «رفيق السفر» — phase 2 plan (owner «نعم، ابدأ», 9 Dec 2026)

Design: `docs/superpowers/specs/2026-12-09-travel-companion-design.md` §6 rows
5, 6, 12. Owner 9 Dec: no launch until all 14 services are built and tested.

## Intents
- **suggest (row 5)** — origin · trip kind (return / one way / several
  countries) · dates (several countries: ≥ 4 nights) · how many countries
  (several only: «اختر لي» or 2…max) · travellers · flight only / flight +
  hotel · flight budget **R** · hotel budget **R** (with hotel) · preferences
  *o* (continent, kind of trip, season, direct, hotel stars). Hand-off:
  `/discover-results` built by `flightSearchPath` (mode discover) — the same
  engine and strict budget rule as the form, every fitting destination.
- **suggestHotel (row 6)** — city · dates · travellers + rooms · budget **R**
  · hotel preferences *o*. Hand-off: `/hotel-results?…&hsug=1`.
- **budget (row 12)** — trip kind · from · (several cities: the flights;
  else: a city/country from the airport list — a country's first airport is
  its gateway — or a named hotel) · dates (one way: departure + last hotel
  night) · travellers + rooms · spending level. Answer shown IN the chat from
  `/api/budget-estimate`: flights and hotels from LIVE prices only (a part
  with none says so, no number, no total), daily spending as a labelled
  estimate with its sources, only after the AI consent card (Apple
  5.1.2(i)). «ابحث بهذه الميزانية» opens flight + hotel (or the named hotel)
  with every answer and the recommended budget filled.

## Engine (`src/lib/ai/budgetEstimate.ts`, also the `/budget` page)
- Live only: the recently-seen fares, the stored hotel ranges and the stored
  daily costs are no longer shown (owner Q1).
- New inputs: one way, several cities (each flight one way, a hotel per
  stop), a named hotel (its own live price + its city's flights), rooms,
  `daily: false` (no AI call without consent).

## Done when
Unit tests for steps/validation/URLs; e2e: each new intent to its hand-off
or answer; Playwright 360/390 ar+en + app UA; tsc, eslint, `npm run check`.
