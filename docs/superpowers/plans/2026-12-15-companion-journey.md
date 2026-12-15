# «رفيق السفر» — Journey Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the v2 companion (`/companion?v=2`) into an ordered journey: every service from one start screen, each booking flow in the order of the site's forms, the site's own result lists inside the chat, «حجزت؟» on return, «التالي لرحلتك» after each step, and «انتهيت».

**Architecture:** Build on `src/lib/companion2/` + `src/components/companion2/` and the v1 engine in `src/lib/companion/scenarios.ts`. Result pages keep reading their address, but through one hook (`useResultParams`) that a provider can override, so the chat renders the very same page bodies with a search of its own — one code path, same counts and prices. Pure logic (entry choices, next-for-trip, exits/booked/finished) lives in small `.ts` modules tested with `node --test`.

**Tech Stack:** Next.js 16 (app router, client components), React, TypeScript, Tailwind; `node --test` for pure modules; Playwright via `scripts/e2e.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-15-companion-journey-design.md` (read §2, §3, §5, §9 before any task).

## Global Constraints

- Branch `claude/companion-journey` only. Never push to `main`, never deploy. Two owner-approved merges: **Release A** (Tasks 1–3, no visible change) and **Release B** (Tasks 4–15, visible only on `/companion?v=2`).
- Live prices only; no number that is not a partner's live price; no «يبدأ من».
- No booking or payment; every «احجز» leaves to the partner (or our hotel page, then the partner).
- In the chat, never a list of sites without prices. eSIM and car hire = one card opening `/{locale}/services?code=<CC>&city=<slug>` (spec §2.6).
- Visa only from `src/data/visaStatus.ts` with «تأكّد قبل السفر» (existing `VisaAnswer`).
- iPhone app (`isIosApp()` in `src/lib/iosClean.ts`): no partner script or frame — the flight widget never mounts in the chat there.
- Results in the chat = the site page's own component with the same query: no «top 3», lists drawn in batches, nothing hidden.
- Every visible word in `src/lib/dict/ar.ts` and `src/lib/dict/en.ts` (section `companion2`), Arabic first; `node scripts/check-client-words.mjs` passes.
- Tap targets ≥ 44 px; no sideways scroll at 360 px; text size ×1.3 not cut.
- No new `/api` route is planned; if one is added it goes into `ROUTES` in `edge-guard.js`.
- Stats stay anonymous counters (`countStat`); no trip id leaves the device (spec §9.5).
- Commits: author `Claude <noreply@anthropic.com>`, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; commit by path.
- Before each commit: `npx tsc --noEmit`, `npx eslint <changed files> --max-warnings=0`, `npm run test:unit`.

## Review Focus

1. **Embedded results reading the chat's own address** (`?v=2&c=…`) instead of the chat's search — expected: the provider's query always wins, and a hotel card's link points at `/{locale}/hotel-results?…`, never `/companion`. Test in Task 1/2.
2. **«حجزت؟» asked twice** (two `visibilitychange` events, a reload, two tabs) — expected: asked once per exit, gone after any answer. Test in Task 7.
3. **A stale exit** (he comes back 10 days later, or after the trip's first day) — expected: no «حجزت؟» for an exit older than 7 days or past the trip's departure. Test in Task 7.
4. **A trip city that is not one of our cities** (Agoda-only place, or a country only) — expected: «التالي» never offers plan/activities/transfer/eSIM/car without what they need, never crashes. Test in Task 8.
5. **No suggestion within budget** — expected: the discover page's own empty state shows in the chat, and the chat offers «غيّر الميزانية» (opens the trip bar's budget) instead of a dead end. Test in Task 10 (e2e).

---

## Release A — shared result bodies (no visible change)

### Task 1: `useResultParams` — the address a result component reads

**Files:**
- Create: `src/lib/resultParams.tsx`
- Modify: `src/components/HotelList.tsx` (lines ~180–200: `useSearchParams()` / `usePathname()` → `useResultParams()`)

**Interfaces:**
- Produces:
  ```ts
  export interface ResultParams {
    sp: URLSearchParams;          // read-only use
    pathname: string;             // e.g. "/ar/hotel-results"
    embedded: boolean;            // true inside the companion
    onExit?: (kind: "hotel" | "flight" | "partner", label: string, href: string) => void;
  }
  export function ResultParamsProvider(props: { path: string; query: string; onExit?: ResultParams["onExit"]; children: React.ReactNode }): JSX.Element;
  export function useResultParams(): ResultParams; // provider value, else useSearchParams()/usePathname() with embedded=false
  ```

- [ ] **Step 1:** Implement the provider and hook. Without a provider the hook returns a `URLSearchParams` copy of `useSearchParams()` and `usePathname()`, `embedded: false`.
- [ ] **Step 2:** In `HotelList.tsx`, replace its `useSearchParams()`/`usePathname()` with `useResultParams()`. When `embedded`, `pageHref` adds `cmp=1` and `choose()` calls `onExit("hotel", h.nameAr || h.name, href)`.
- [ ] **Step 3:** Verify: `npx tsc --noEmit` clean; open `/ar/hotel-results?hmode=discover&city=Madinah&label=المدينة&checkIn=<+30d>&checkOut=<+33d>&adults=2` locally in Playwright at 390 px — same hotel count before and after this change (note both numbers in the commit message).
- [ ] **Step 4:** Commit `feat(results): useResultParams — result components read a search that can be given`.

### Task 2: `HotelResultsBody` — the hotel results page as a component

**Files:**
- Create: `src/components/results/HotelResultsBody.tsx` (moved body of `HotelResultsContent`)
- Modify: `src/app/[locale]/hotel-results/page.tsx` (page = `Suspense` + `<HotelResultsBody />` + `<ReturnPill />`)

**Interfaces:**
- Consumes: `useResultParams()` (Task 1).
- Produces: `export default function HotelResultsBody(): JSX.Element` — reads everything through `useResultParams()`; when `embedded`, it omits `NextStepTabs`, `QuickFeedback`, `ShareButton` and the page heading's «تعديل البحث» link, keeps the price-mode toggle, list, filters, map.

- [ ] **Step 1:** Move the body unchanged except `const sp = useSearchParams()` → `const { sp, embedded } = useResultParams()` and the four omissions above.
- [ ] **Step 2:** Verify with Playwright, 390 px: city search (Madinah) and named search (a picked hotel) show the same counts and the same first card price as on `origin/main` run side by side (local dev, same minute). Existing e2e hotel checks: `node scripts/e2e.mjs` (local base URL) — all hotel checks pass.
- [ ] **Step 3:** Commit `refactor(hotel-results): body as a component (no visible change)`.

### Task 3: `DiscoverResultsBody` — suggested destinations as a component

**Files:**
- Create: `src/components/results/DiscoverResultsBody.tsx`
- Modify: `src/app/[locale]/discover-results/page.tsx`, `src/components/DestinationCard.tsx`, `src/components/RouteCard.tsx`

**Interfaces:**
- Consumes: `useResultParams()`.
- Produces:
  ```ts
  export type ChosenPlace = { country: string; slug: string; label: string; airport?: string };
  export default function DiscoverResultsBody(props: { onChoose?: (p: ChosenPlace) => void }): JSX.Element;
  ```
  `DestinationCard` and `RouteCard` take `onChoose?: () => void`: when given, their link row becomes one button «اختر هذه الوجهة» (44 px); otherwise unchanged.

- [ ] **Step 1:** Move the body; `sp` from `useResultParams()`; pass `onChoose` down. For a route card (several countries) `onChoose` gives the first city.
- [ ] **Step 2:** Verify: `/ar/discover-results?…` (a MED search, 5000 SAR, 20–25 days ahead) — same card count before/after; filters work; e2e discover checks pass.
- [ ] **Step 3:** Commit `refactor(discover-results): body as a component (no visible change)`.
- [ ] **Step 4: Release A gate.** `npm run check`, push the branch, ask the owner to approve merging Release A alone. Do not continue to Release B's merge without it (work on the branch may continue).

---

## Release B — the journey (visible only on `/companion?v=2`)

### Task 4: Entry choices (pure)

**Files:**
- Create: `src/lib/companion2/journey.ts`, `src/lib/companion2/journey.test.ts`

**Interfaces:**
- Consumes: `startState`, `answer` from `src/lib/companion/scenarios.ts`.
- Produces:
  ```ts
  export type Tool = Intent | "destinations" | "esim" | "car";
  export const START_GROUPS: { key: "book" | "plan" | "ready"; tools: Tool[] }[];
  export type Entry = "flights" | "hotels" | "combo";
  export interface EntryQuestion { key: "route" | "mode" | "hotelMode"; chips: { value: string; labelKey: string }[] }
  export function entryQuestion(e: Entry, answers: string[]): EntryQuestion | null; // null = entry finished
  export function entryState(e: Entry, answers: string[]): CompanionState;           // only when entryQuestion(...) === null
  ```
  `START_GROUPS` = book: `flights, hotels, combo` · plan: `suggest, destinations, seasons, budget, plan` · ready: `activities, services, esim, car, visa, currency`.
  Questions: flights/combo → `route` (roundtrip | oneway | multicity) then `mode` (known | suggest); hotels → `hotelMode` (named | city | suggest).

- [ ] **Step 1: Write the failing tests** (`journey.test.ts`):
  ```ts
  test("flights asks route, then known/suggest", () => {
    assert.equal(entryQuestion("flights", [])?.key, "route");
    assert.equal(entryQuestion("flights", ["oneway"])?.key, "mode");
    assert.equal(entryQuestion("flights", ["oneway", "known"]), null);
  });
  test("flights + known → flights with the route answered", () => {
    const s = entryState("flights", ["oneway", "known"]);
    assert.equal(s.intent, "flights"); assert.equal(s.slots.tripRoute, "oneway");
  });
  test("flights + suggest → suggest, flight only", () => {
    const s = entryState("flights", ["roundtrip", "suggest"]);
    assert.equal(s.intent, "suggest"); assert.equal(s.slots.suggestWith, "flight"); assert.equal(s.slots.tripRoute, "roundtrip");
  });
  test("combo + suggest → suggest with a hotel", () => assert.equal(entryState("combo", ["roundtrip", "suggest"]).slots.suggestWith, "combo"));
  test("combo + known → combo", () => assert.equal(entryState("combo", ["multicity", "known"]).intent, "combo"));
  test("hotels: named → hotel, city → hotels, suggest → suggestHotel", () => {
    assert.equal(entryState("hotels", ["named"]).intent, "hotel");
    assert.equal(entryState("hotels", ["city"]).intent, "hotels");
    assert.equal(entryState("hotels", ["suggest"]).intent, "suggestHotel");
  });
  test("start screen lists every service once", () => {
    const all = START_GROUPS.flatMap((g) => g.tools);
    assert.equal(new Set(all).size, all.length);
    assert.deepEqual(START_GROUPS.map((g) => g.key), ["book", "plan", "ready"]);
  });
  ```
- [ ] **Step 2:** Run `node --test src/lib/companion2/journey.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `journey.ts`; route/suggestWith go through `answer()` so the engine's checks apply.
- [ ] **Step 4:** Run the test → PASS.
- [ ] **Step 5:** Commit `feat(companion2): entry choices in the forms' order`.

### Task 5: Engine order = the forms (flight + hotel's «فندقك»)

**Files:**
- Modify: `src/lib/companion/scenarios.ts` (`stepsFor` case `"combo"`, `toFlightSearch`)
- Create: `src/lib/companion/scenarios5.test.ts`

**Interfaces:**
- Produces (combo steps, in order): `tripRoute, origin, (destination, dates | legs), travelers, budget?, flightPrefs?, hotelName? (not multicity), hotelOut (oneway: required; multicity: optional), hotelPrefs?` (`?` = skippable). `toFlightSearch` fills `combo.name/area/label/areaLabel/picked` from `hotelName` and `hotelOut` for oneway **and** multicity.

- [ ] **Step 1: Write the failing tests:**
  ```ts
  test("combo asks the hotel's name after the flight, never for multicity", () => {
    const slots = (r: string) => stepsFor(answer(startState("combo"), "tripRoute", r as FlightRoute)).map((s) => s.slot);
    assert.ok(slots("roundtrip").indexOf("hotelName") > slots("roundtrip").indexOf("flightPrefs"));
    assert.ok(!slots("multicity").includes("hotelName"));
  });
  test("multicity combo: last hotel's check-out is optional", () => {
    const st = stepsFor(answer(startState("combo"), "tripRoute", "multicity")).find((s) => s.slot === "hotelOut");
    assert.equal(st?.skippable, true);
  });
  test("a named hotel and a multicity check-out reach the search address", () => { /* ready combo state → flightSearchPath(...) contains the hotel name param and "hco=" */ });
  ```
- [ ] **Step 2:** `node --test src/lib/companion/scenarios5.test.ts` → FAIL.
- [ ] **Step 3:** Change `stepsFor`/`toFlightSearch`. If `flightSearchPath` does not write `hco` for multicity, write it there the way the form does (read `TripPlanner.tsx` for the multicity hotel check-out param first; use the form's name).
- [ ] **Step 4:** `npm run test:unit` → all pass (old scenario tests still green).
- [ ] **Step 5:** Commit `feat(companion): flight + hotel asks «فندقك» like the form`.

### Task 6: Optional steps are asked, with «تخطَّ»

**Files:**
- Modify: `src/lib/companion2/trip.ts` (`fillFrom`), `src/lib/companion2/trip.test.ts`

**Interfaces:**
- Produces: `fillFrom` no longer skips a skippable step on its own; it still fills every step the trip answers. Signature unchanged.

- [ ] **Step 1:** Change the failing expectation first: in `trip.test.ts`, the test(s) asserting a full trip makes flights `isReady` now assert `nextStep(s)?.slot === "budget"` and, after `skip(s,"budget")`, `"flightPrefs"`.
- [ ] **Step 2:** Run `node --test src/lib/companion2/trip.test.ts` → FAIL.
- [ ] **Step 3:** Remove the auto-skip branch in `fillFrom`.
- [ ] **Step 4:** Run → PASS; `npm run test:unit` → PASS.
- [ ] **Step 5:** Commit `feat(companion2): optional questions asked, each with «تخطَّ»`.

### Task 7: Exits, «حجزت؟», «انتهيت» in the stored conversation

**Files:**
- Modify: `src/lib/companion2/conv.ts`
- Create: `src/lib/companion2/conv.test.ts`

**Interfaces:**
- Consumes: `Tool` (Task 4).
- Produces (all pure, stored with the conversation, parsed defensively in `parseConv`):
  ```ts
  export interface Exit { i: Tool; at: number; label: string; h?: string /* our path, for «ارجع للنتائج» */ }
  // Conv gains: exit?: Exit; booked: Tool[]; finished?: number; entry turns (Turn.entry?: { e: Entry; a: string[] })
  export const BOOKABLE: Tool[]; // flights, hotels, hotel, combo, suggestHotel, activities, services, esim, car
  export function markExit(c: Conv, x: Exit): Conv;                 // ignored for a Tool not in BOOKABLE
  export function shouldAskBooked(c: Conv, now: number, today: string): boolean;
  export function answerBooked(c: Conv, yes: boolean): Conv;        // clears exit; yes → booked += exit.i (once)
  export function finish(c: Conv, now: number): Conv;
  export function reopen(c: Conv): Conv;
  export function latestOpenConv(store: KeyStore, now: number, except?: string): { id: string; conv: Conv } | null; // not finished, has a place
  ```
  Rules: ask when an exit exists, `now - at ≥ 3_000`, `now - at ≤ 7 days`, and today ≤ the trip's departure (or no dates).

- [ ] **Step 1: Write the failing tests:** ask once (`answerBooked` then `shouldAskBooked` → false); not within 3 s; not after 7 days; not after departure; `booked` has no duplicates; a city/plan/visa/currency exit is not recorded; `finish` then `latestOpenConv` → null; `reopen` brings it back; a stored conversation from today's v2 (no `booked`) parses with `booked: []`.
- [ ] **Step 2:** `node --test src/lib/companion2/conv.test.ts` → FAIL.
- [ ] **Step 3:** Implement; keep `v: 2` (new fields optional on read).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(companion2): exits, «حجزت؟» and «انتهيت» kept with the trip`.

### Task 8: «التالي لرحلتك» (pure)

**Files:**
- Modify: `src/lib/companion2/trip.ts` (replace `nextTools`), `src/lib/companion2/trip.test.ts`

**Interfaces:**
- Consumes: `Tool`, `covered`.
- Produces: `export function nextAfter(trip: Trip, done: Tool[], last: Tool | null, places: TripPlaces2): Tool[]` — full ordered list (UI shows 4 + «المزيد»):
  - last = flights/combo-flight → `hotels, plan, services, esim, car, activities, visa, currency`
  - last = hotels/hotel/suggestHotel → `flights, plan, services, esim, car, activities, visa, currency`
  - otherwise → `flights, hotels, plan, services, esim, car, activities, visa, currency`
  - `covered` takes `Tool[]` (extra tools cover only themselves).
  - dropped: anything in `covered(done)`; visa/currency by today's rules; `plan, activities, services, car` without `trip.city`; `esim` without a country; `flights` without an airport for the city; `hotels` without a city.

- [ ] **Step 1: Write the failing tests:** the three orders above (trip = Istanbul, dates, 2 adults, origin RUH); after `combo` booked, hotels is not offered but plan is first; trip with country only (TR) → no plan/activities/services/car, but visa (if TR needs one per data) and esim; trip in Saudi Arabia → no visa, no currency.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; delete `nextTools` and its callers' import (Companion2 updated in Task 12). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(companion2): «التالي لرحلتك» in the owner's order`.

### Task 9: Start screen and entry questions in the chat

**Files:**
- Modify: `src/components/companion2/parts.tsx` (`ToolGrid` → `START_GROUPS`, group titles «احجز / خطّط / جهّز رحلتك»), `src/components/companion2/Companion2.tsx` (`pick(tool)`; entry turns), `src/lib/dict/ar.ts`, `src/lib/dict/en.ts`
- Create: `src/components/companion2/EntryAsk.tsx`, `src/components/companion2/ServiceLinkCard.tsx`

**Interfaces:**
- Consumes: `START_GROUPS`, `entryQuestion`, `entryState` (Task 4); `markExit` (Task 7); `fillFrom` (Task 6).
- Produces: `EntryAsk({ e, a, onAnswer(value: string) })`; `ServiceLinkCard({ tool: "esim" | "car", trip, locale, onOpen(href) })` — text + one link to `/{locale}/services?code=<CC>&city=<slug>` (query only what is known).

- [ ] **Step 1:** Tapping flights/hotels/combo adds a turn with `entry: { e, a: [] }`; each chip appends to `a`; when `entryQuestion` is null the turn's `state = fillFrom(entryState(e, a), trip, places)` and the engine's questions follow in the same card.
- [ ] **Step 2:** `esim`/`car` → `ServiceLinkCard`; the link calls `markExit`. `destinations` → Task 13.
- [ ] **Step 3:** Verify in Playwright (local dev, `/ar/companion?v=2`, 390 px): three groups, 14 tiles (3 + 5 + 6), no sideways scroll; the «services» tile reads «التوصيل»; flights → «ذهاب وعودة» → «عندي وجهة» → «من أين؟» appears; hotels → «فندق باسمه» → hotel-name question.
- [ ] **Step 4:** Commit `feat(companion2): every service on the start screen; booking starts like the forms`.

### Task 10: Hotels and suggestions — the site's lists inside the chat

**Files:**
- Modify: `src/components/companion2/Companion2.tsx` (`TurnView` cases `hotels`, `hotel`, `suggestHotel`, `suggest`), `src/components/companion2/LiveCards.tsx` (remove `HotelsCard`)
- Create: `src/components/companion2/ChosenPlace.tsx`

**Interfaces:**
- Consumes: `ResultParamsProvider`, `HotelResultsBody`, `DiscoverResultsBody` + `ChosenPlace` (Tasks 1–3); `resultsPath(s, locale, strictIata)` → split into path + query for the provider; `markExit`.
- Produces: `ChosenPlace({ place, onFlights(), onHotels(), cityHref })` — three actions: «احجز الطيران إليها», «فنادقها», «عن المدينة».

- [ ] **Step 1:** Hotels-type turns render `<ResultParamsProvider path query onExit><HotelResultsBody /></ResultParamsProvider>`; `onExit` → `markExit({ i, at: Date.now(), label, h: href })`.
- [ ] **Step 2:** Suggest turns render `DiscoverResultsBody` with `onChoose` → trip.city (and origin/dates/travellers kept) + a `ChosenPlace` turn. «احجز الطيران إليها» starts a flights entry with `a = [<suggest route>, "known"]` (destination comes from the trip). «فنادقها» starts a hotels entry with `a = ["city"]`. For a suggest-with-hotel search, «احجز الطيران إليها» starts `combo` instead.
- [ ] **Step 3:** If the discover body shows its empty state, add under it a button «غيّر الميزانية» that opens the trip bar's budget sheet (`setSheet({kind:"part", part:"budget"})`).
- [ ] **Step 4:** Verify (Playwright 390 px, local dev with live keys if present, else staging after push): the chat's hotel count for Madinah = `/ar/hotel-results` count for the same query; a hotel's «اختر» opens `/ar/hotel-results?…&open=1…&cmp=1`; suggest shows the same number of cities as `/ar/discover-results` for the same query; choose → three actions.
- [ ] **Step 5:** Commit `feat(companion2): the site's hotel and destination lists inside the conversation`.

### Task 11: Flights in the chat — try, then build or hand off

**Files:**
- Spike: throwaway branch `spike/companion-flights` (deleted after).
- Then either Create `src/components/results/FlightResultsBody.tsx` + Modify `src/app/[locale]/results/page.tsx`, **or** Create `src/components/companion2/FlightHandoff.tsx`.
- Modify: `src/components/companion2/Companion2.tsx` (cases `flights`, `combo`), `src/components/companion2/LiveCards.tsx` (remove `FlightsCard` and its top-3 fares).

**Interfaces:**
- Produces (always): `FlightHandoff({ search: FlightSearch, href: string, onOpen(href) })` — the search in one line (route, dates, travellers) + «اعرض الرحلات» to `href` (`resultsPath`, has `cmp=1`). Used in the iPhone app always, and everywhere if the spike fails.
- Combo hotel half (both outcomes): `ComboHotelSection` rendered in the chat with the same props `results/page.tsx` gives it (read lines ~600–640 there), inside a `ResultParamsProvider` for its links.

- [ ] **Step 1 (spike, ≤ half a day):** mount `FlightMetasearch` (prefill = `flightSearchCode(search)`) + `FlightResultsGuide` inside a chat card, the conversation id moved into the `#` part of the address. Pass only if all four hold: (a) after the widget runs, reloading the page restores the same conversation; (b) a second flight search in the same visit works (a reload that restores the conversation counts); (c) same flight count and cheapest price as `/ar/results` for the same search, same minute; (d) 360 px clean. Write the outcome (pass/fail + why) at the top of this task in this file and in the commit.
- [ ] **Step 2a (spike passed):** extract `FlightResultsBody` like Task 2 (it reads `sp` and the hash through `useResultParams`); embedded omits `SaveTripCard`, `NextStepTabs`, `QuickFeedback`; the iPhone app still gets `FlightHandoff`.
- [ ] **Step 2b (spike failed):** `FlightHandoff` everywhere; its link calls `markExit({ i, label, h: href })`.
- [ ] **Step 3:** Combo turns: flights part (2a or 2b) then the hotel half (`ComboHotelSection`); the hotel half's «اختر» marks an exit as `hotels`.
- [ ] **Step 4:** Verify on staging after push (the widget needs the real domain): RUH→IST round trip, and DMM→JED combo; iPhone UA (`SfrtnaApp/iOS`) shows `FlightHandoff` and no widget script in the page.
- [ ] **Step 5:** Commit `feat(companion2): flights in the conversation (<inline|hand-off>)`.

### Task 12: «حجزت؟», «التالي لرحلتك», «انتهيت» on screen

**Files:**
- Modify: `src/components/companion2/Companion2.tsx`, `src/components/companion2/parts.tsx` (`ActionBar` gains «انتهيت»; `TripBar` shows ✓ for `booked`), dictionaries
- Create: `src/components/companion2/BookedAsk.tsx`, `src/components/companion2/NextForTrip.tsx`

**Interfaces:**
- Consumes: `shouldAskBooked`, `answerBooked`, `finish`, `reopen`, `latestOpenConv` (Task 7); `nextAfter` (Task 8).
- Produces: `BookedAsk({ exit, onYes, onNotYet, backHref? })`; `NextForTrip({ tools: Tool[], onPick(t), onFinish })` (4 shown, «المزيد» reveals the rest, «انتهيت» last).

- [ ] **Step 1:** Check on mount, on `pageshow`, and on `visibilitychange` → visible; if `shouldAskBooked`, append `BookedAsk` at the end. «نعم، حجزت» → `answerBooked(true)` → `NextForTrip` with `last = exit.i`; «ليس بعد» → `answerBooked(false)`; «ارجع للنتائج» → `exit.h`.
- [ ] **Step 2:** After a service answered in the chat (plan, visa, seasons, currency, activities shown) also show `NextForTrip` under it (`last` = that service).
- [ ] **Step 3:** «انتهيت» (ActionBar and NextForTrip) → `finish()` → the summary sheet opens; a finished conversation hides the box and dock, shows «أعد فتح الرحلة» (`reopen`). The welcome lists unfinished trips («أكمل رحلتك إلى …») first, finished ones under «رحلاتك مع الرفيق».
- [ ] **Step 4:** Verify (Playwright 390 px, local): hotels → «اختر» → hotel page → back → «حجزت الفندق؟» once; «نعم» → next = flights first; «انتهيت» → summary, dock gone; reload → still finished; «أعد فتح» → dock back.
- [ ] **Step 5:** Commit `feat(companion2): «حجزت؟», next for your trip, «انتهيت»`.

### Task 13: «الوجهات» inside the chat

**Files:**
- Create: `src/components/companion2/DestinationsAnswer.tsx`
- Modify: `src/components/companion2/Companion2.tsx`, dictionaries

**Interfaces:**
- Consumes: the client-side lists the companion already ships (`companionLexicon` / `tripPlaces2` in `src/lib/companion/places.ts`, `src/lib/companion2/places.ts`) and `CONTINENTS` from `src/lib/countries`. No new JSON imported into Worker code (`check-bundle-json.mjs` must pass).
- Produces: `DestinationsAnswer({ locale, onMakeTrip(city: CityRefAnswer), cityHref(city): string })` — continent chips → countries → that country's cities; a city shows «اجعلها وجهة رحلتي» and «عن المدينة».

- [ ] **Step 1:** Implement; «اجعلها وجهة رحلتي» sets `trip.city` and shows `NextForTrip` (`last = null`).
- [ ] **Step 2:** Verify: آسيا → تركيا → إسطنبول → «اجعلها وجهة رحلتي» → the trip bar shows إسطنبول and next offers flights first.
- [ ] **Step 3:** Commit `feat(companion2): browse destinations in the conversation`.

### Task 14: Back to the trip from anywhere

**Files:**
- Modify: `src/components/companion/ReturnPill.tsx`, `src/components/companion/CompanionFab.tsx`, dictionaries

**Interfaces:**
- Consumes: `latestOpenConv` (Task 7).
- Produces: ReturnPill on a `cmp=1` page links to `/{locale}/companion?v=2&c=<id>` when an open v2 conversation exists, else today's v1 link. CompanionFab, when an open v2 conversation with a place exists, reads «أكمل رحلتك إلى {place}» and links to it; otherwise unchanged (so nobody without a v2 trip sees a change).

- [ ] **Step 1:** Implement both (storage read in the browser only, `useSyncExternalStore` as ReturnPill does).
- [ ] **Step 2:** Verify: with no v2 conversation, home page FAB text and link identical to `origin/main`; with one, FAB says «أكمل رحلتك إلى إسطنبول» and opens it; after «انتهيت», FAB is back to normal.
- [ ] **Step 3:** Commit `feat(companion2): «أكمل رحلتك» from the floating button and results pages`.

### Task 15: Measurement

**Files:**
- Modify: `src/lib/statsShared.ts` (`STAT_KINDS`), `src/lib/analytics.ts` (`trackCompanion` kinds), `src/components/companion2/*` (calls), `scripts/weekly-report.mjs` («رفيق السفر» rows)

**Interfaces:**
- Produces: kinds `companion_next` (key `offered:<tool>` / `took:<tool>`), `companion_booked` (`yes:<tool>` / `notyet:<tool>`), `companion_finish` (key = number of services done, `"0"`–`"9+"`), `companion_resume` (`fab` / `pill` / `welcome`).

- [ ] **Step 1:** Add kinds; call them at the four places; weekly report: trips started vs finished, top «التالي» taken, «حجزت؟» yes/not-yet.
- [ ] **Step 2:** Verify `node scripts/check-rails.mjs` and `npm run check` pass; run `node scripts/weekly-report.mjs` in its dry mode if it has one, else read the generated HTML section in a unit-free run.
- [ ] **Step 3:** Commit `feat(companion2): measure next steps, «حجزت؟» and «انتهيت»`.

### Task 16: End-to-end checks, comparison, hand-off

**Files:**
- Modify: `scripts/e2e.mjs`, `docs/TEST_PLAN.md`, `docs/START_HERE.md`

- [ ] **Step 1:** e2e checks (no paid price spent where avoidable; the existing «x-sfr-check» cache-only header where the page supports it):
  1. start screen: 3 groups, 14 tiles;
  2. flights: route → known → from/to/dates/travellers → budget «تخطَّ» → prefs «تخطَّ» → results (inline or hand-off);
  3. flights → suggest → city list → «اختر هذه الوجهة» → «احجز الطيران إليها» → only the questions not yet answered;
  4. hotels → city → list in chat → «اختر» → hotel page has the return pill → back → «حجزت الفندق؟» once → «نعم» → next starts with flights → «انتهيت» → finished after reload;
  5. eSIM card opens `/ar/services?code=…&city=…`;
  6. iPhone UA: no `tpwl-main` script on `/ar/companion?v=2`.
- [ ] **Step 2:** Layout gate: 360/390 ar, 390 en, 1280 en, ×1.3 text, iOS and Android UA — 0 sideways, 0 cut, 0 console errors.
- [ ] **Step 3:** One live comparison per service (hotels Madinah, suggest MED 5000, flights RUH→IST within the day's cap): chat count/price vs the page → `docs/TEST_PLAN.md` «Companion journey».
- [ ] **Step 4:** `npm run check`; push the branch; replace the companion paragraph of the hand-off in `docs/START_HERE.md` (state, what's live where, next step = owner tests `?v=2` on his phone → default decision).
- [ ] **Step 5: Release B gate.** Ask the owner to approve the merge (visible only on `?v=2`). After the merge: live e2e on sfrtna.com.
