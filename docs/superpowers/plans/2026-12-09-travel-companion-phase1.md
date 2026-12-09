# «رفيق السفر» — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guided companion, behind a preview switch, that takes the
traveller through flights, hotels (city or a named hotel) and flight +
hotel by questions and opens the same results pages the forms open.

**Architecture:** Pure, tested libraries hold everything that decides
(search URLs + validation shared with the live forms, the companion's
scenarios, its URL state). Thin client components draw one question at a
time with the forms' own pickers. A home-page tab and a full-height page
`/[locale]/companion` host it; a pill on the results pages brings the
traveller back.

**Tech Stack:** Next.js 16 (App Router; read `node_modules/next/dist/docs/`
before any new API), React client components, Tailwind v4, `node --test`
for unit tests (`npm run test:unit`), `scripts/e2e.mjs` (Playwright) for
journeys.

**Spec:** `docs/superpowers/specs/2026-12-09-travel-companion-design.md`
(approved by the owner 9 Dec). Phase 1 = spec §8 phase 1: engine + page +
home tab + intents 1–4 + shared URL builders. Phases 2–4 get their own
plans once phase 1 passes its gate.

## Global Constraints

- Arabic first (RTL), English too; every visible word from the dictionary
  (`src/lib/dict/ar.ts` / `en.ts`, new section `companion`, listed in
  `CLIENT_SECTIONS`); no Arabic/English literals in components.
- Never books or takes payment; every «احجز/اختر» leaves to a partner from
  the results pages (unchanged).
- No price, availability or fact is produced by the companion itself in
  phase 1 — it only collects answers and opens results pages.
- The live forms (`TripPlanner.tsx`, `HotelPlanner.tsx`) must send exactly
  the same URLs and show exactly the same errors after the refactor.
- Preview only: `?companion=1` turns it on (stored in localStorage key
  `sfr-companion`), `?companion=0` off; default OFF. With it off, the site
  is byte-for-byte the same to travellers (no new tab, no pill).
- No new `/api` route in phase 1 (none needed). If one is added later it
  goes in `edge-guard.js` ROUTES.
- Layout: 360 / 390 / 1280 px, text ×1.3: no sideways scroll, no overlap;
  `scripts/check-rails.mjs` (sideways rows use `ScrollRow`).
- `npm run check` green; `npx eslint <changed files> --max-warnings=0`.
- Commits: author `Claude <noreply@anthropic.com>`, trailer
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; on branch
  `claude/travel-companion-design`; never push `main` without the owner.

## Review Focus

1. A traveller who edits an earlier answer (summary bar) — later answers
   that depend on it (return date before a new depart date, a multi-city
   leg from the old destination) must be cleared, not silently kept.
2. Refresh / back / a shared `?s=` link mid-conversation — the same step
   and answers come back; a broken or tampered `?s=` starts fresh, never
   crashes.
3. Origin = destination, or a city typed but not picked from the list —
   refused with the forms' own error, not sent to results.
4. Children with ages and infants, and more than 1 room — the results URL
   carries `childrenAges`, `infants`, `rooms` exactly as the forms do.
5. Arriving from the results page pill with no stored conversation (new
   device / cleared storage) — the companion opens at the start, no error.

---

## File map

| File | Responsibility |
|---|---|
| `src/lib/searchUrls.ts` (new) | Pure builders + validators for flight and hotel searches, shared by forms and companion |
| `src/lib/searchUrls.test.ts` (new) | Golden URLs and errors |
| `src/components/TripPlanner.tsx`, `HotelPlanner.tsx` (modify) | Call `searchUrls.ts` instead of their own inline code |
| `src/lib/companion/types.ts` (new) | Intent, slot and state types |
| `src/lib/companion/scenarios.ts` (new) | Steps per intent, next-step logic, answer application, final URL |
| `src/lib/companion/state.ts` (new) | `?s=` encode/decode + sessionStorage |
| `src/lib/companion/*.test.ts` (new) | Unit tests |
| `src/lib/companionPreview.ts` (new) | `useCompanionPreview()` like `formV2.ts` |
| `src/components/companion/CompanionChat.tsx` (new) | The conversation (client) |
| `src/components/companion/StepInput.tsx` (new) | One step's input: chips or the form's picker |
| `src/components/companion/SummaryBar.tsx` (new) | Answers so far, tap to edit |
| `src/components/companion/CompanionStart.tsx` (new) | Greeting + tiles (home tab and page) |
| `src/components/companion/ReturnPill.tsx` (new) | «↩ رفيق السفر» on results pages |
| `src/app/[locale]/companion/page.tsx` (new) | The page |
| `src/components/HomeShowcase.tsx` (modify) | New first tab `companion` when preview is on |
| results pages' client roots (modify) | Mount `ReturnPill` when `cmp=1` |
| `src/lib/dict/ar.ts`, `en.ts`, `clientSections.ts` (modify) | `companion` words |
| `scripts/e2e.mjs` (modify) | Companion journeys |

---

### Task 1: Shared search URLs and validation (pure)

**Files:**
- Create: `src/lib/searchUrls.ts`, `src/lib/searchUrls.test.ts`

**Interfaces:**
- Consumes: `TravelerCounts`, `Cabin` (`src/lib/types.ts`), `FlightRoute`
  (`src/lib/types.ts`), `DepSlot` (`src/lib/flightPrefs.ts`), `ComboHotel` +
  `writeCombo` (`src/lib/combo.ts`), `HotelPrefs` + `writeHotelPrefs`
  (`src/lib/hotelPrefs.ts`), `strictIata` (`src/lib/flights.ts`),
  `serializeChildrenAges` (`src/lib/searchParamsUtil.ts`).
- Produces:
  ```ts
  export interface FlightSearch {
    mode: "known" | "discover";
    tripRoute: FlightRoute;           // "roundtrip" | "oneway" | "multicity"
    origin: string; destination: string;
    departDate: string; returnDate: string;          // "" when none
    legs: { origin: string; destination: string; date: string }[]; // multicity only
    travelers: TravelerCounts; cabin: Cabin; depSlots: DepSlot[];
    budget: string; currency: string;
    directOnly: boolean; baggageIncluded: boolean;
    // discover only
    stops: number; preferenceCategories: string[]; continents: string[]; seasonKinds: string[];
    combo: ComboHotel | null; hotelOut: string;      // combo: hotel check-out ("" when none)
    v2: boolean;
  }
  export type FlightErrorKey = "origin" | "destination" | "legs" | "departDate" | "returnDate" | "budget" | "hotel" | "hotelBudget" | "hotelOut";
  export type FlightErrorCode = "required" | "unknownPlace" | "samePlace" | "legIncomplete" | "legOrder" | "stopsTooShort" | "positive" | "pickHotel" | "hotelOutBeforeDepart";
  export function validateFlightSearch(s: FlightSearch): Partial<Record<FlightErrorKey, FlightErrorCode>>;
  export function flightSearchPath(s: FlightSearch, locale: string): string; // "/ar/results?…" or "/ar/discover-results?…"

  export interface HotelSearch {
    mode: "known" | "discover";
    hotel: string; hotelPicked: boolean; hotelArea: string; hotelLabel: string; areaLabel: string;
    city: { nameEn: string; label: string } | null;           // our city
    agodaCity: { id: number; name: string; country: string; label: string } | null;
    checkIn: string; checkOut: string;
    travelers: TravelerCounts; rooms: number;
    budget: string; currency: string;
    minStars: number; breakfast: boolean; prefs: HotelPrefs;
    suggest: boolean; v2: boolean;
  }
  export type HotelErrorKey = "hotel" | "city" | "departDate" | "returnDate" | "budget";
  export type HotelErrorCode = "required" | "pickHotel" | "pickCity" | "positive";
  export function validateHotelSearch(s: HotelSearch): Partial<Record<HotelErrorKey, HotelErrorCode>>;
  export function hotelSearchPath(s: HotelSearch, locale: string): string; // "/ar/hotel-results?…"
  ```

- [ ] **Step 1: Write the failing tests** in `src/lib/searchUrls.test.ts`
  (`node:test`, `assert/strict`, import `./searchUrls.ts`). Golden cases,
  each asserting the exact path (compare `URLSearchParams` entries in
  order, as the forms build them today — read `TripPlanner.tsx`
  `handleSubmit` ~line 332 and `HotelPlanner.tsx` `handleSubmit` ~line 171
  for the order):
  - `known return`: RUH→IST, 2026-12-17/24, 2 adults + child 7 + 1 infant,
    business, dep `["1"]` (`DEP_SLOTS` = "1","2","3","0"), budget "",
    currency SAR → path starts
    `/ar/results?tripType=flight&tripRoute=roundtrip&origin=RUH&departDate=2026-12-17&adults=2&childrenAges=7&infants=1&budget=0&currency=SAR&directOnly=false&baggageIncluded=false&nights=7&cabin=business&dep=1&mode=known&destination=IST&returnDate=2026-12-24`.
  - `known oneway`: `returnDate=` empty, `nights=5`.
  - `multicity`: 3 legs → `tripRoute=multicity`, `legs=` JSON of the 3
    flights with the first leg's origin/date = form origin/departDate,
    `leg=0`, `returnDate=` empty.
  - `discover`: `mode=discover`, `multiDestination`, `stops`,
    `oneWayOnly`, `preferenceCategory`, `continents`, `seasonKinds`; no
    `cabin`/`dep` even when set.
  - `combo known oneway` with `hotelOut` → `combo=1`, `hco=` set.
  - hotel `known`: `hmode=known&checkIn…&hotel=…` + `budget`/`currency`
    only when budget > 0; `rooms` only when > 1.
  - hotel `discover` (our city): `city=<nameEn>&label=<label>`, `budget`,
    `currency`, `minStars` when set, `hsug=1` when `v2 && suggest`,
    `breakfast=true` when set; Agoda city → `city=<name, country>`,
    `acid=<id>`.
  - validation: origin "" → `{origin:"required"}`; "Xyz" →
    `unknownPlace`; RUH→RUH → `{destination:"samePlace"}`; discover
    without budget → `{budget:"required"}`, budget "-5" → `positive`;
    multicity leg out of order → `legOrder`; hotel discover v2 suggest
    without budget → `{budget:"required"}`; hotel known typed not picked →
    `{hotel:"pickHotel"}`; hotel discover with a typed city and neither
    `city` nor `agodaCity` → `{city:"pickCity"}`.

- [ ] **Step 2: Run** `node --test src/lib/searchUrls.test.ts` → FAIL
  (module not found).

- [ ] **Step 3: Implement** `src/lib/searchUrls.ts` by moving the logic of
  both forms' `validate()` and `handleSubmit` URL building into the four
  functions above (same parameter order, same conditions; `stayNights` and
  `stopsShown` computed inside as the form does today).

- [ ] **Step 4: Run** `node --test src/lib/searchUrls.test.ts` → PASS.

- [ ] **Step 5: Commit** `feat(search): shared search URLs and validation`.

---

### Task 2: The live forms use the shared builders (no behaviour change)

**Files:**
- Modify: `src/components/TripPlanner.tsx` (`validate` ~291–328,
  `handleSubmit` ~332–421), `src/components/HotelPlanner.tsx` (`validate`
  ~147–167, `handleSubmit` ~171–217)

**Interfaces:**
- Consumes: Task 1's four functions and types.
- Produces: nothing new; the forms map error codes to their existing dict
  strings (`required` origin → `dict.form.errorOrigin`, `unknownPlace` →
  `dict.form.errorPlaceUnknown`, … one map per form, next to the form).

- [ ] **Step 1: Capture the before-URLs.** With the dev server
  (`npx next dev -p 3123`), run a scratch Playwright script that submits
  the forms for the 8 golden cases of Task 1 and records `page.url()`;
  save the list to the scratchpad. (Before the change.)
- [ ] **Step 2: Replace** each form's inline `validate()` body with a call
  to `validateFlightSearch` / `validateHotelSearch` + the code→string map,
  and each `handleSubmit` URL block with `flightSearchPath` /
  `hotelSearchPath` (keep `trackSearchUrl` + `router.push`).
- [ ] **Step 3: Run** the same script → every URL identical to Step 1;
  empty-form submit shows the same error texts in the same fields.
- [ ] **Step 4: Run** `npm run check` and eslint on both files → clean.
- [ ] **Step 5: Commit** `refactor(forms): use shared search builders`.

---

### Task 3: Companion types and scenarios (pure)

**Files:**
- Create: `src/lib/companion/types.ts`, `src/lib/companion/scenarios.ts`,
  `src/lib/companion/scenarios.test.ts`

**Interfaces:**
- Consumes: Task 1 (`FlightSearch`, `HotelSearch`, validators, paths).
- Produces:
  ```ts
  // types.ts
  export type Intent = "flights" | "hotels" | "hotel" | "combo"; // phase 1
  export type SlotId =
    | "origin" | "destination" | "tripRoute" | "dates" | "legs"
    | "travelers" | "cabin" | "rooms" | "city" | "hotelName"
    | "budget" | "flightPrefs" | "hotelPrefs" | "hotelOut";
  export interface CompanionState {
    v: 1; intent: Intent | null;
    slots: Partial<Record<SlotId, unknown>>;   // typed per slot in scenarios.ts
    done: boolean;                             // the search was opened
  }
  export interface Step {
    slot: SlotId; required: boolean;
    input: "chips" | "airport" | "dateRange" | "date" | "travelers" | "hotelCity" | "hotelName" | "budget" | "legs" | "flightPrefs" | "hotelPrefs";
    chips?: { value: string; labelKey: string }[];   // labelKey = companion dict key
    questionKey: string;                              // companion dict key
    skippable: boolean;                               // optional step: «تخطّي»
  }
  // scenarios.ts
  export const INTENTS: Intent[];                     // order of the tiles
  export function stepsFor(s: CompanionState): Step[];      // the intent's steps, in order
  export function nextStep(s: CompanionState): Step | null; // first unanswered (required, or optional not yet skipped); null = ready
  export function answer(s: CompanionState, slot: SlotId, value: unknown): CompanionState; // also clears dependants (see rules)
  export function skip(s: CompanionState, slot: SlotId): CompanionState;
  export function toFlightSearch(s: CompanionState): FlightSearch | null;   // flights, combo
  export function toHotelSearch(s: CompanionState): HotelSearch | null;     // hotels, hotel
  export function resultsPath(s: CompanionState, locale: string): string | null; // + "&cmp=1"
  ```
- Steps per intent (spec §6 rows 1–4; defaults applied by `answer` at
  start: origin from the caller, travellers 1 adult, cabin economy,
  rooms 1):
  - `flights`: origin, destination, tripRoute (chips roundtrip/oneway/
    multicity), dates (`dateRange` for roundtrip, `date` for oneway) or
    legs (multicity), travelers (+cabin in the same sheet), budget
    (optional), flightPrefs (optional: direct, bag, departure time).
  - `hotels` (city): city, dates, travelers + rooms, budget (optional),
    hotelPrefs (optional: stars, breakfast, free cancel, kind, near-to).
  - `hotel` (named): hotelName, dates, travelers + rooms.
  - `combo`: the `flights` steps, then hotelPrefs (optional) and
    hotelOut (only when oneway).
- Dependants cleared by `answer`: origin/destination → legs; tripRoute →
  dates, legs, hotelOut; dates (depart) → hotelOut and a return date
  earlier than the new depart.

- [ ] **Step 1: Write the failing tests**:
  - `nextStep` of `{intent:"flights"}` with origin prefilled is
    `destination`.
  - roundtrip asks `dateRange`, oneway asks `date`, multicity asks `legs`.
  - after required slots, `nextStep` returns the optional `budget` with
    `skippable:true`; after `skip` of budget and flightPrefs → `null`.
  - `answer(destination)` with an existing multicity `legs` clears `legs`.
  - changing depart to after the return date clears the return date.
  - `resultsPath` for a filled flights state equals Task 1's
    `flightSearchPath` for the same search + `&cmp=1`.
  - `resultsPath` returns `null` while `validateFlightSearch` has errors
    (e.g. RUH→RUH).
  - combo oneway asks `hotelOut`; combo roundtrip does not.
  - `hotel` intent never asks budget.
  - a typed but not picked city / hotel name is not accepted as an answer
    (`answer` keeps the step open; the step reports `pickCity` /
    `pickHotel`).
- [ ] **Step 2: Run** `node --test src/lib/companion/scenarios.test.ts` →
  FAIL.
- [ ] **Step 3: Implement** `types.ts` and `scenarios.ts` per the
  interfaces (one declarative step table per intent; `nextStep` walks it).
- [ ] **Step 4: Run** the tests → PASS.
- [ ] **Step 5: Commit** `feat(companion): scenarios for flights, hotels, combo`.

---

### Task 4: Conversation state in the URL and the session

**Files:**
- Create: `src/lib/companion/state.ts`, `src/lib/companion/state.test.ts`

**Interfaces:**
- Consumes: `CompanionState` (Task 3).
- Produces:
  ```ts
  export const STATE_PARAM = "s";
  export const SESSION_KEY = "sfr-companion-state";
  export function encodeState(s: CompanionState): string;          // base64url of compact JSON
  export function decodeState(raw: string | null): CompanionState | null; // null on anything invalid
  export const MAX_STATE_CHARS = 1500;
  ```
- [ ] **Step 1: Write the failing tests**: round trip of a full combo
  state; `decodeState("%%%")`, `decodeState(base64url("{}"))`, a state with
  `v:2`, an unknown intent, a slot value of the wrong shape → `null`; a
  full multicity state with 6 legs encodes to ≤ `MAX_STATE_CHARS`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (validate shape per slot with the same guards
  `scenarios.ts` uses; UTF-8 safe base64url).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(companion): URL and session state`.

---

### Task 5: Words, preview switch, the page and the conversation UI

**Files:**
- Create: `src/lib/companionPreview.ts`,
  `src/components/companion/CompanionStart.tsx`,
  `src/components/companion/CompanionChat.tsx`,
  `src/components/companion/StepInput.tsx`,
  `src/components/companion/SummaryBar.tsx`,
  `src/app/[locale]/companion/page.tsx`
- Modify: `src/lib/dict/ar.ts`, `src/lib/dict/en.ts`,
  `src/lib/dict/clientSections.ts` (add `"companion"`)

**Interfaces:**
- Consumes: Tasks 3–4; the pickers `AirportInput`, `DateRangeInput`,
  `TravelersPicker`, `HotelCityInput`, `HotelNameInput` (read each one's
  props; use them exactly as `TripPlanner`/`HotelPlanner` v2 do) and the
  hotel / flight preference controls the v2 forms use; `/api/origin` for
  the default origin (as `TripPlanner` does).
- Produces:
  ```ts
  export function useCompanionPreview(): boolean;   // ?companion=1|0, key "sfr-companion", default false
  export default function CompanionStart(props: { locale: "ar" | "en"; tone: "dark" | "light"; onPick?: (i: Intent) => void }): JSX.Element;
  export default function CompanionChat(props: { locale: "ar" | "en"; initial: CompanionState | null }): JSX.Element;
  ```
- Dictionary `companion` (ar shown; en equivalent): `title` «رفيق السفر»,
  `greeting` «أهلًا! كيف أساعدك في سفرتك؟», tiles `tileFlights` «طيران»,
  `tileHotels` «فنادق في مدينة», `tileHotel` «فندق معيّن», `tileCombo`
  «طيران + فندق», questions `qOrigin` «من وين بتسافر؟», `qDestination`
  «وين حاب تروح؟», `qTripRoute` «نوع الرحلة؟», chips `routeReturn` «ذهاب
  وعودة», `routeOneway` «ذهاب فقط», `routeMulti` «وجهات متعددة», `qDates`
  «متى؟», `qTravelers` «كم مسافر؟», `qCity` «أي مدينة؟», `qHotelName` «اسم
  الفندق؟», `qBudget` «ميزانيتك؟ (اختياري)», `qFlightPrefs` «تفضيلات
  الرحلة؟ (اختياري)», `qHotelPrefs` «تفضيلات الفندق؟ (اختياري)», `qHotelOut`
  «متى تغادر الفندق؟», `skip` «تخطّي», `next` «التالي», `ready` «جاهز!
  هذا بحثك:», `showResults` «اعرض النتائج», `restart` «ابدأ من جديد»,
  `edit` «تعديل», `back` «رجوع للبداية». Owner reviews wording on the
  preview.
- Behaviour:
  - `CompanionStart` shows the greeting + 4 tiles (phase 1 intents only) in
    a 2×2 grid at 360 px (3 columns ≥ 640 px); a tile → `onPick` (home tab:
    navigate to `/[locale]/companion?i=<intent>`).
  - Page: server component reading `i` and `s`; renders `CompanionChat`
    with `decodeState(s)` or `{intent:i}`; `notFound()` when the preview is
    off is NOT possible server-side (localStorage) → the page renders for
    anyone who has the link; the entry points (tab, pill) are what the
    preview hides. `robots: noindex` in the page metadata.
  - `CompanionChat`: transcript of past Q&A bubbles (answers shown as short
    text), the current `nextStep` with its `StepInput`, the `SummaryBar`;
    every change writes `?s=` with `history.replaceState` and the session
    key. When `nextStep` is `null`: «جاهز!» + the summary + «اعرض
    النتائج» → `router.push(resultsPath(state, locale))` and `done:true`.
    Errors from the validators show under the step with the forms' error
    strings.
  - `SummaryBar`: one chip per answered slot; tap → that step again (its
    answer kept as the input's start value).
  - Focus moves to each new question (screen readers), `aria-live="polite"`
    on the transcript; respects `prefers-reduced-motion`.
- [ ] **Step 1: Add** the dictionary words (ar, en) and `"companion"` to
  `CLIENT_SECTIONS`; run `npx tsc --noEmit` → clean.
- [ ] **Step 2: Implement** `companionPreview.ts` (copy the
  `formV2.ts` pattern; default `false`).
- [ ] **Step 3: Implement** the components and the page per Behaviour.
- [ ] **Step 4: Verify** in Playwright on the dev server at 360 / 390 /
  1280 and ×1.3 (scratch script): for each intent, complete the
  conversation by taps (flights roundtrip RUH→IST with 2 adults + child 7;
  flights oneway; flights multicity 3 legs; hotels Madinah with 2 rooms;
  hotel «Hilton Riyadh»; combo oneway with hotelOut) → the URL opened
  equals `resultsPath` and the results page loads; refresh mid-way keeps
  the step; `?s=garbage` opens the start; no sideways scroll, no overlap,
  0 console errors.
- [ ] **Step 5: Run** `npm run check` + eslint on new files → clean.
- [ ] **Step 6: Commit** `feat(companion): page and conversation (preview)`.

---

### Task 6: Home tab and the way back from results

**Files:**
- Create: `src/components/companion/ReturnPill.tsx`
- Modify: `src/components/HomeShowcase.tsx` (`TabKey` line 127, tab list
  ~282, `active` default line 190), the results pages' client roots for
  `/results`, `/hotel-results`, `/discover-results` (find where each
  reads its search params; mount the pill there)

**Interfaces:**
- Consumes: `useCompanionPreview`, `CompanionStart` (Task 5),
  `SESSION_KEY`, `encodeState` (Task 4).
- Produces:
  ```ts
  export default function ReturnPill(props: { locale: "ar" | "en" }): JSX.Element | null;
  // renders only when the page URL has cmp=1 AND preview is on;
  // href = /<locale>/companion?s=<sessionStorage state> or /<locale>/companion when none
  ```
- Behaviour: `TabKey` gains `"companion"`, listed FIRST and highlighted
  (sun ring) only when `useCompanionPreview()`; the default `active` tab
  is unchanged (spec §9: the home page still opens on its current tab).
  The tab body is `CompanionStart` (tone dark). The pill is fixed above
  the bottom app bar, start side, does not cover result cards' buttons
  (bottom padding added while shown).
- [ ] **Step 1: Implement** the tab and the pill.
- [ ] **Step 2: Verify** (Playwright, 360 / 1280): with `?companion=1` the
  tab is first and opens the companion; without it the home page is
  unchanged (same tabs, same default); a companion search lands on results
  with `cmp=1` and the pill; the pill returns to the same conversation
  showing «جاهز!»; with storage cleared the pill opens the start.
- [ ] **Step 3: Run** `npm run check` + eslint → clean.
- [ ] **Step 4: Commit** `feat(companion): home tab and return pill (preview)`.

---

### Task 7: Journeys in the release checks

**Files:**
- Modify: `scripts/e2e.mjs`

**Interfaces:**
- Consumes: the page and tab from Tasks 5–6; existing `check(name, fn)`
  helper in `scripts/e2e.mjs` (line ~63).
- [ ] **Step 1: Add** `check("companion …")` cases (each opens
  `/ar/?companion=1`, taps the tab, answers by taps, asserts the landing
  URL's params): flights roundtrip with child + infant; flights oneway;
  flights multicity; hotels city 2 rooms; named hotel; combo oneway with
  `hco`; plus «edit destination from the summary bar clears the legs»;
  plus «refresh keeps the step». English: one flights case on `/en/`.
- [ ] **Step 2: Run** `node scripts/e2e.mjs http://localhost:3123` (first
  argument = base URL) → the new cases pass, old ones unchanged.
- [ ] **Step 3: Commit** `test(companion): e2e journeys`.

---

### Task 8: Phase 1 gate and hand-over

- [ ] **Step 1:** independent code review of the whole branch
  (superpowers:requesting-code-review); fix findings.
- [ ] **Step 2:** `npm run check`, eslint on every changed file, e2e
  green; layout scan 360 / 390 / 1280 × (1, 1.3), AR / EN.
- [ ] **Step 3:** write the walk-through with screenshots in
  `docs/TEST_PLAN.md` («رفيق السفر — المرحلة 1»).
- [ ] **Step 4:** add the hand-off line to `docs/START_HERE.md`; push the
  branch; ask the owner to merge (preview only — travellers see nothing
  without `?companion=1`). After the merge: live check with
  `https://sfrtna.com/ar/?companion=1`.
