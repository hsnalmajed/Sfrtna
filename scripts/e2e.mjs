// End-to-end check of the search pages in a real browser (Chromium via
// Playwright): the pages a visitor lands on after pressing «ابحث», opened and
// watched until they show an answer. Runs on GitHub Actions after every
// deploy and every six hours (.github/workflows/smoke.yml); a failure emails
// the owner.
//
//   SMOKE_TOKEN=… node scripts/e2e.mjs [https://sfrtna.almajedhsn.workers.dev]
//
// Written 13 Oct 2026 after the owner found one-way, multi-city, the
// preferences and «اقترح لي وجهة» broken: the API check (smoke.mjs) proved the
// APIs answered, never that the pages showed results.
//
// The SMOKE_TOKEN header is added ONLY to requests for our own host (never to
// the flight partner's), so the token never leaves for a third party.

import { chromium } from "playwright";

const BASE = (process.argv[2] || "https://sfrtna.almajedhsn.workers.dev").replace(/\/$/, "");
const HOST = new URL(BASE).host;
const TOKEN = process.env.SMOKE_TOKEN || "";
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const D1 = day(40);
const D2 = day(47);
const D3 = day(52);

const failures = [];
const passes = [];
const notes = [];

const browser = await chromium.launch();
const context = await browser.newContext({ locale: "ar-SA", viewport: { width: 390, height: 844 } });
// First-visit tips (FirstTips.tsx) sit over the bottom of the page: seen. Same for the cookie banner.
await context.addInitScript(() => {
  try {
    localStorage.setItem("sfr-tips-v1", JSON.stringify(["home", "results", "hotels", "city", "discover", "trip"]));
    // The cookie banner shows only on the measured site (production), over the calendar: declined, as a visitor would.
    localStorage.setItem("sfrtna-consent-v1", "denied");
  } catch {}
});
await context.route("**/*", (route) => {
  const req = route.request();
  if (new URL(req.url()).host !== HOST) return route.continue();
  return route.continue({ headers: { ...req.headers(), "x-sfrtna-smoke": TOKEN } });
});

/**
 * One line for the failure mail. Playwright's call log says what stopped a
 * click ("<div …> intercepts pointer events", "element is not stable"):
 * keep that line too, so a flaky failure names its cause.
 */
function why(err) {
  if (!(err instanceof Error)) return String(err);
  const lines = err.message.split("\n");
  const hint = lines.slice(1).find((l) => /intercepts pointer events|not stable|detached|not visible|not enabled|outside of the viewport/i.test(l));
  return hint ? `${lines[0]} — ${hint.trim().slice(0, 220)}` : lines[0];
}

/**
 * `opts.external`: the failure comes from a partner's data, not from our code
 * (e.g. Riyadh fares missing at the flight partner). It is still reported —
 * as a warning in the mail and the annotations — but does not fail the run,
 * so the release gate (release.yml) is not held shut by something we cannot
 * fix. Remove the flag when the partner's data is back.
 */
async function check(name, fn, opts = {}) {
  // Local runs: `E2E_ONLY=companion node scripts/e2e.mjs http://localhost:3000` runs only the checks whose name holds it.
  if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return;
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const t = Date.now();
  try {
    const note = await fn(page);
    if (errors.length) throw new Error(`page error: ${errors[0]}`);
    passes.push(`✓ ${name} (${Date.now() - t} ms)${note ? ` — ${note}` : ""}`);
  } catch (err) {
    if (opts.external) notes.push(`⚠ known external — ${name}: ${why(err)}`);
    else failures.push(`✗ ${name}: ${why(err)}`);
  } finally {
    await page.close();
  }
}

const q = (o) => new URLSearchParams(o).toString();

/**
 * A flight results page, watched until it answers. The answer is one of:
 * our pick card, the "nothing within budget" card, or the "nothing matches
 * your preferences" question. The live search runs 1–3 minutes.
 */
async function flightAnswer(page, path, { prefs } = {}) {
  const started = Date.now();
  // Every answer of our flight price route, to tell «nothing spent» from «a
  // source failed» (see cacheOnly below).
  const asked = [];
  page.on("response", (r) => {
    if (r.url().includes("/api/flight-fallback")) asked.push({ status: r.status(), check: r.headers()["x-sfr-check"] || "" });
  });
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const guide = page.locator("section[aria-live]");
  await guide.waitFor({ timeout: 30_000 });
  // The flight partner's widget may refuse a host other than sfrtna.com; if
  // its results never appear here, say so instead of failing the page.
  const answered = await page
    .waitForFunction(
      () => {
        const t = document.querySelector("section[aria-live]")?.textContent || "";
        // Our recovery panel ends the wait at once: no source priced a flight.
        if (document.querySelector("[data-flight-recovery]")) return true;
        return /اخترنا لك|لا توجد رحلة ضمن ميزانيتك|لا توجد رحلات تطابق تفضيلاتك|وجدنا/.test(t);
      },
      null,
      { timeout: 150_000 }
    )
    .then(() => true)
    .catch(() => false);
  const seconds = Math.round((Date.now() - started) / 1000);
  // Our checks spend nothing (the smoke token makes every source read its
  // cache only), so on a host with no cached fare the page rightly ends in the
  // recovery panel. That passes ONLY when every price answer said so
  // (x-sfr-check: cache-only); any other empty answer, an error or no answer
  // at all stays a failure. The real, spending flight search runs once a day
  // on production (scripts/monitor.mjs «flight-prices») and mails the owner
  // when it finds no priced flight. (8 Dec 2026: release #697 was held on
  // every run by this, not by a source.)
  const cacheOnly = asked.length > 0 && asked.every((a) => a.status === 204 && a.check === "cache-only");
  if (cacheOnly && (await page.locator("[data-flight-recovery]").count())) {
    notes.push(`${path.split("?")[0]}: no cached fare on ${HOST} and checks spend nothing (${asked.length} price answer(s), all cache-only) — priced flights are checked daily on production by the monitor`);
    return `recovery panel after ${seconds} s, nothing spent (cache only)`;
  }
  if (!answered) {
    const why = await page.evaluate(() => {
      const root = document.getElementById("tpwl-tickets")?.shadowRoot;
      return {
        recovery: Boolean(document.querySelector("[data-flight-recovery]")),
        widget: Boolean(root),
        cards: root ? root.querySelectorAll('[class*="FlightCard-module__card___"]').length : 0,
        guide: (document.querySelector("section[aria-live]")?.textContent || "").replace(/\s+/g, " ").slice(0, 120),
      };
    });
    // A FAILURE, never a note (5 Dec 2026: release #680 passed while two
    // searches showed no flight after ~151 s each). These routes always have
    // flights, so «no priced result» is a provider failure or missing keys on
    // this host — named as such, and the gate stays shut until it is fixed.
    if (why.recovery) {
      throw new Error(`no priced flight from any source after ${seconds} s — provider failure or provider keys missing on ${HOST}`);
    }
    throw new Error(`page gave no answer after ${seconds} s: ${JSON.stringify(why)}`);
  }
  if (await page.locator("[data-flight-recovery]").count()) {
    throw new Error(`no priced flight from any source after ${seconds} s — provider failure or provider keys missing on ${HOST}`);
  }
  // Speed is part of the journey: the first answer must come within 90 s.
  if (seconds > 90) throw new Error(`first answer took ${seconds} s (limit 90 s)`);
  const text = (await guide.textContent()) || "";
  // Preferences are held to: every card we draw meets them.
  if (prefs?.direct) {
    const stops = await page.locator("section[aria-live] article").evaluateAll((cards) =>
      cards.filter((c) => /توقف/.test(c.textContent || "")).length
    );
    if (stops > 0 && !/بموافقتك/.test(text)) throw new Error(`${stops} card(s) with stops while «direct only» is set`);
  }
  if (/لا توجد رحلات تطابق تفضيلاتك[^؟]*فنعرض لك كل الرحلات/.test(text)) {
    throw new Error("shows non-matching flights without asking");
  }
  return text.match(/اخترنا لك[^\n]{0,40}|وجدنا[^\n]{0,40}|لا توجد[^\n]{0,40}/)?.[0] ?? "";
}

const base = { tripType: "flight", adults: "1", currency: "SAR" };

await check("round trip, budget + direct + bags", (p) =>
  flightAnswer(
    p,
    `/ar/results?${q({ ...base, origin: "RUH", destination: "IST", departDate: D1, returnDate: D2, budget: "8000", directOnly: "true", baggageIncluded: "true" })}`,
    { prefs: { direct: true } }
  )
);
await check("one way, no budget, direct only", (p) =>
  flightAnswer(p, `/ar/results?${q({ ...base, origin: "RUH", destination: "DXB", departDate: D1, returnDate: "", budget: "0", directOnly: "true" })}`, {
    prefs: { direct: true },
  })
);

const legs = JSON.stringify([
  { origin: "RUH", destination: "IST", date: D1 },
  { origin: "IST", destination: "KUL", date: D2 },
  { origin: "KUL", destination: "RUH", date: D3 },
]);
await check("multi-city: one tab per flight, live search on the first", async (p) => {
  const path = `/ar/results?${q({ ...base, tripRoute: "multicity", origin: "RUH", destination: "IST", departDate: D1, returnDate: "", budget: "9000", legs, leg: "0" })}`;
  await p.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const tabs = p.locator('[role="tablist"] [role="tab"]');
  await tabs.first().waitFor({ timeout: 30_000 });
  const n = await tabs.count();
  // Three flight tabs (the results' own best/cheapest/fastest tabs may also be there).
  const flightTabs = await p.locator('[role="tablist"] a[role="tab"][href*="leg="]').count();
  if (flightTabs !== 2) throw new Error(`expected 2 other-flight tabs, found ${flightTabs} (of ${n})`);
  const href = await p.locator('[role="tablist"] a[role="tab"][href*="leg=1"]').getAttribute("href");
  if (!href?.includes("destination=KUL")) throw new Error("tab 2 does not open Istanbul → Kuala Lumpur");
  return `${flightTabs + 1} tabs`;
});
await check("old multi-city link forwards to the tabs", async (p) => {
  await p.goto(`${BASE}/ar/multicity-results?${q({ ...base, budget: "9000", legs })}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.waitForURL(/\/ar\/results\?/, { timeout: 30_000 });
  if (!/leg=0/.test(p.url()) && !/leg%3D0|leg=0/.test(decodeURIComponent(p.url()))) throw new Error(`landed on ${p.url().slice(0, 80)}`);
  return "";
});
await check("multi-city form: flight 2 cannot be dated before flight 1", async (p) => {
  const legs2 = JSON.stringify([
    { origin: "RUH", destination: "IST", date: D1 },
    { origin: "IST", destination: "KUL", date: "" },
  ]);
  await p.goto(`${BASE}/ar?${q({ mode: "known", tripRoute: "multicity", product: "flights", origin: "RUH", departDate: D1, legs: legs2 })}#plan`, {
    waitUntil: "networkidle",
    timeout: 60_000,
  });
  const box = p.locator('[data-field="legs"]');
  await box.locator("button[aria-expanded]").nth(1).click();
  // The calendar opens on flight 1's month: every day before D1 is disabled,
  // D1 itself and later are not.
  const day = new Date(`${D1}T00:00:00Z`).getUTCDate();
  // The calendar opens as a dialog (the site's shared date picker), not
  // inside the form box. Only the first month's grid (it shows two months).
  const cal = p.locator('[role="dialog"]').filter({ has: p.locator("button[aria-pressed]") }).first();
  await cal.waitFor({ timeout: 10_000 }).catch(() => {});
  const states = await cal.locator("button[aria-pressed]").evaluateAll((btns) => {
    const first = btns[0]?.parentElement;
    return btns
      .filter((b) => b.parentElement === first)
      .map((b) => ({ disabled: b.disabled, text: (b.textContent || "").trim() }));
  });
  if (!states.length) throw new Error("calendar did not open");
  const num = (x) => Number((x.text.match(/^\d+/) || [NaN])[0]);
  const month = states;
  const before = month.filter((x) => num(x) < day && !x.disabled);
  const from = month.filter((x) => num(x) >= day && x.disabled);
  if (before.length) throw new Error(`${before.length} day(s) before flight 1 can be picked`);
  if (from.length) throw new Error(`${from.length} day(s) from flight 1 on are blocked`);
  return `days before ${D1} blocked`;
});
await check("next-step tabs under flight and hotel results", async (p) => {
  await p.goto(`${BASE}/ar/results?${q({ ...base, origin: "RUH", destination: "IST", departDate: D1, returnDate: D2, budget: "8000" })}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  const flightTabs = p.locator('section[aria-label^="أكمل رحلتك"] a, section[aria-label^="أكمل رحلتك"] button');
  await flightTabs.first().waitFor({ timeout: 30_000 });
  const nf = await flightTabs.count();
  if (nf < 4) throw new Error(`flight page: ${nf} tabs`);
  const hotelHref = await p.locator('section[aria-label^="أكمل رحلتك"] a[href*="/hotel-results"]').getAttribute("href");
  if (!hotelHref?.includes("checkIn=") || !hotelHref.includes("back=")) throw new Error("hotel tab misses dates or back");
  // Services open as a sheet.
  const servicesTab = p.locator('section[aria-label^="أكمل رحلتك"] button').first();
  try {
    await servicesTab.click({ timeout: 15_000 });
  } catch (err) {
    // Say what sits on top of the tab (a banner over it stops visitors too).
    const cover = await servicesTab
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!top || el.contains(top)) return "";
        const own = top.closest("[data-consent-banner],[data-install-banner],[role=dialog],[class*=fixed]") || top;
        return `${own.tagName.toLowerCase()} ${(own.getAttribute("class") || "").slice(0, 60)} «${(own.textContent || "").trim().slice(0, 40)}»`;
      })
      .catch(() => "");
    throw new Error(cover ? `services tab is covered by ${cover}` : why(err));
  }
  await p.locator('[role="dialog"]').waitFor({ timeout: 10_000 });
  // The hotel page offers a flight instead of a hotel.
  await p.goto(`${BASE}${hotelHref.startsWith("/") ? hotelHref : new URL(hotelHref).pathname + new URL(hotelHref).search}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await p.locator('section[aria-label^="أكمل رحلتك"]').waitFor({ timeout: 30_000 });
  const hasFlight = await p.locator('section[aria-label^="أكمل رحلتك"] a[href*="product=flights"]').count();
  const hasHotel = await p.locator('section[aria-label^="أكمل رحلتك"] a[href*="/hotel-results"]').count();
  if (!hasFlight || hasHotel) throw new Error(`hotel page tabs wrong (flight ${hasFlight}, hotel ${hasHotel})`);
  return `${nf} tabs; hotel page swaps in the flight`;
});
await check("suggest a destination shows destinations", async (p) => {
  await p.goto(
    `${BASE}/ar/discover-results?${q({ ...base, mode: "discover", tripRoute: "roundtrip", origin: "RUH", departDate: D1, returnDate: D2, budget: "8000", nights: "7" })}`,
    { waitUntil: "domcontentloaded", timeout: 60_000 }
  );
  // Destinations, or the plain «none within this budget» (owner, 8 Dec: only
  // priced places within the budget; checks spend nothing, so from Riyadh the
  // cache may hold none) — never silence, an error, or an unpriced list.
  await p.waitForFunction(() => document.querySelectorAll('a[href*="/results?"]').length > 0 || document.querySelector("[data-discover-empty]"), null, { timeout: 60_000 });
  if (await p.getByText("وجهات أخرى لتواريخك").count()) throw new Error("the unpriced list «وجهات أخرى لتواريخك» is back");
  const n = await p.locator('a[href*="/results?"]').count();
  if (!n) {
    notes.push("suggest a destination: none within the budget from the cache (checks spend nothing) — the page said so");
    return "none within the budget (said plainly)";
  }
  return `${n} destinations`;
});
await check("suggest a route shows routes with tabbed flights", async (p) => {
  await p.goto(
    `${BASE}/ar/discover-results?${q({ ...base, mode: "discover", tripRoute: "roundtrip", origin: "RUH", departDate: D1, returnDate: D3, budget: "15000", nights: "12", multiDestination: "true", stops: "2" })}`,
    { waitUntil: "domcontentloaded", timeout: 60_000 }
  );
  await p.waitForFunction(() => document.querySelectorAll('a[href*="leg="]').length > 0 || document.querySelector("[data-discover-empty]"), null, { timeout: 90_000 });
  const n = await p.locator('a[href*="leg="]').count();
  if (!n) {
    notes.push("suggest a route: none fully priced within the budget from the cache (checks spend nothing) — the page said so");
    return "none within the budget (said plainly)";
  }
  return `${n} flight links`;
}); // A journey that shows nothing, or an error, is still a failure (5 Dec 2026).

// «رفيق السفر» (owner 9 Dec): on for everyone; ?companion=0 hides it on one device.
// The answers are kept on the device under ?c=<id>; the results page opened
// from it (cmp=1) has a pill back. Nothing here is priced or spends a call.
const cmpQ = (p, slot) => p.waitForSelector(`[data-question="${slot}"]`, { timeout: 20_000 });
const cmpStep = (p, slot) => p.locator(`[data-companion-step="${slot}"]`);
/** Days in the calendar by their place among the pickable ones (the second after the first). */
async function cmpDays(p, slot, picks) {
  const dialog = p.locator("[role=dialog]").last();
  for (const [i, n] of picks.entries()) {
    if (!(await dialog.isVisible().catch(() => false))) await cmpStep(p, slot).locator("button[aria-expanded]").nth(i).click();
    await pickDay(dialog, n);
    await p.waitForTimeout(250);
  }
}
/**
 * The n-th pickable day, counted from the first one on screen. A phone shows one month:
 * past its last day, «الشهر التالي» is pressed and the count goes on there (late in a
 * month, day 19 is in the next one — the check failed every 17 Dec onwards before this).
 */
async function pickDay(dialog, n) {
  for (let left = n, turns = 0; turns < 4; turns++) {
    // Days only: «الخميس، 17 ديسمبر» / «Thursday, 17 December» (the month arrows have no comma).
    const days = dialog.locator('button[aria-label*="،"]:not([disabled]), button[aria-label*=","]:not([disabled])');
    const shown = [];
    for (let k = 0, c = await days.count(); k < c; k++) if (await days.nth(k).isVisible()) shown.push(k);
    if (left < shown.length) return days.nth(shown[left]).click();
    left -= shown.length;
    await dialog.locator('button[aria-label="الشهر التالي"], button[aria-label="Next month"]').first().click();
    await dialog.page().waitForTimeout(200);
  }
  throw new Error(`no pickable day ${n}`);
}
await check("companion shows for everyone; ?companion=0 hides it on this device", async (p) => {
  await p.goto(`${BASE}/ar`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => localStorage.removeItem("sfr-companion-on"));
  await p.goto(`${BASE}/ar`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-companion-fab]").waitFor({ timeout: 30_000 });
  await p.goto(`${BASE}/ar?companion=0`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-home-tab]").first().waitFor({ timeout: 30_000 });
  // The page is drawn with the button (server default) and hides it once its scripts have run.
  // Measured live 15 Dec: hidden 0.3–0.5 s after the page's load event, which itself came 2–12 s in.
  await p.waitForLoadState("load", { timeout: 60_000 });
  const hidden = await p
    .waitForFunction(() => !document.querySelector("[data-companion-fab]"), null, { timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (!hidden) throw new Error("the companion button shows after ?companion=0");
  await p.evaluate(() => localStorage.removeItem("sfr-companion-on"));
  return "button by default; hidden after ?companion=0";
});
// Its way in (owner 9 Dec): a floating button, not a home tab or card.
await check("companion: floating button → hotels in a city → results → back to the answers", async (p) => {
  await p.goto(`${BASE}/ar?companion=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const fab = p.locator("[data-companion-fab]");
  await fab.waitFor({ timeout: 30_000 });
  if ((await fab.getAttribute("data-companion-fab")) !== "open") throw new Error("the button is folded at the top of the page");
  if (await p.locator('[data-home-tab="companion"]').count()) throw new Error("the old companion home tab is back");
  await p.mouse.wheel(0, 900);
  await p.waitForFunction(() => document.querySelector("[data-companion-fab]")?.getAttribute("data-companion-fab") === "folded", null, { timeout: 5_000 });
  await fab.click();
  await p.waitForURL(/\/ar\/companion/, { timeout: 30_000 });
  // The button opens the journey, the default since 15 Dec (owner).
  await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
  if (await p.locator("[data-companion-fab]").count()) throw new Error("the button shows on the companion's own page");
  // The first conversation (?v=1) still runs, and its way back from the results lands in it.
  await p.goto(`${BASE}/ar/companion?v=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator('[data-intent="hotels"]').click();
  await cmpQ(p, "city");
  const city = cmpStep(p, "city").locator("input").first();
  await city.click();
  await city.fill("المدينة المنورة");
  await p.locator("[role=option]").first().click({ timeout: 15_000 });
  await cmpQ(p, "dates");
  if (!/^\?v=1&c=[a-z0-9]{10}$/.test(new URL(p.url()).search)) throw new Error(`address carries more than the version and the id: ${new URL(p.url()).search}`);
  // A refresh keeps the answers (device storage).
  await p.reload({ waitUntil: "domcontentloaded" });
  await cmpQ(p, "dates");
  await cmpDays(p, "dates", [12, 15]);
  await cmpStep(p, "dates").locator("[data-companion-next]").click();
  await cmpQ(p, "travelers");
  await cmpStep(p, "travelers").locator("[data-companion-next]").click();
  await cmpQ(p, "budget");
  await cmpStep(p, "budget").locator("[data-companion-skip]").click();
  await cmpQ(p, "hotelPrefs");
  await cmpStep(p, "hotelPrefs").locator("[data-companion-skip]").click();
  const link = p.locator("[data-companion-results]");
  const href = (await link.getAttribute("href", { timeout: 15_000 })) || "";
  if (!href.includes("/hotel-results?") || !href.includes("city=Medina") || !href.includes("cmp=1")) throw new Error(`results link: ${href}`);
  await link.click();
  const pill = p.locator("[data-companion-return]");
  await pill.waitFor({ timeout: 60_000 });
  if (await p.locator("[data-companion-fab]").count()) throw new Error("the button shows on the results page beside the way back");
  await pill.click();
  await p.locator("[data-companion-results]").waitFor({ timeout: 30_000 });
  const kept = await p.locator("[data-answered]").count();
  if (kept !== 5) throw new Error(`${kept} answers came back, not 5`);
  return "5 answers kept across refresh and the round trip";
});
await check("companion: return flight, change of origin keeps the rest", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=flights`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpQ(p, "tripRoute");
  await cmpStep(p, "tripRoute").locator('[data-chip="roundtrip"]').click();
  for (const [slot, code] of [["origin", "RUH"], ["destination", "IST"]]) {
    await cmpQ(p, slot);
    const input = cmpStep(p, slot).locator("input").first();
    await input.click();
    await input.fill(code);
    await p.waitForTimeout(600);
    const row = p.locator(`button:has(span:text-is("${code}"))`).first();
    await row.click({ timeout: 10_000 }); // a pick from the list answers; typing alone does not
  }
  await cmpQ(p, "dates");
  await cmpDays(p, "dates", [10, 16]);
  await cmpStep(p, "dates").locator("[data-companion-next]").click();
  await cmpQ(p, "travelers");
  await cmpStep(p, "travelers").locator("[data-companion-next]").click();
  await cmpQ(p, "budget");
  await cmpStep(p, "budget").locator("[data-companion-skip]").click();
  await cmpQ(p, "flightPrefs");
  await cmpStep(p, "flightPrefs").locator("[data-companion-skip]").click();
  const first = (await p.locator("[data-companion-results]").getAttribute("href", { timeout: 15_000 })) || "";
  await p.locator('[data-answered="origin"] button').click();
  const input = cmpStep(p, "origin").locator("input").first();
  await input.click();
  await input.fill("JED");
  await p.waitForTimeout(600);
  const row = p.locator('button:has(span:text-is("JED"))').first();
  await row.click({ timeout: 10_000 }); // a pick from the list answers; typing alone does not
  const after = (await p.locator("[data-companion-results]").getAttribute("href", { timeout: 15_000 })) || "";
  const want = (h, k, v) => new URLSearchParams(h.split("?")[1]).get(k) === v;
  if (!want(first, "origin", "RUH") || !want(first, "destination", "IST") || !want(first, "tripRoute", "roundtrip")) throw new Error(`first link: ${first}`);
  if (!want(after, "origin", "JED") || !want(after, "destination", "IST") || !first.includes("returnDate=") || !after.includes("returnDate=")) throw new Error(`after the change: ${after}`);
  return "RUH→IST, then JED→IST with dates kept";
});
async function cmpAirport(p, slot, code) {
  await cmpQ(p, slot);
  const input = cmpStep(p, slot).locator("input").first();
  await input.click();
  await input.fill(code);
  await p.waitForTimeout(600);
  await p.locator(`button:has(span:text-is("${code}"))`).first().click({ timeout: 10_000 });
}
// Phase 2: the links are read, never opened (opening them would spend price calls).
await check("companion: suggest a destination (several countries + hotel) → the suggestions address", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=suggest`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpAirport(p, "origin", "RUH");
  await cmpQ(p, "tripRoute");
  await cmpStep(p, "tripRoute").locator('[data-chip="multicity"]').click();
  await cmpQ(p, "dates");
  await cmpDays(p, "dates", [10, 18]);
  await cmpStep(p, "dates").locator("[data-companion-next]").click();
  await cmpQ(p, "stops");
  await cmpStep(p, "stops").locator('[data-chip="2"]').click();
  await cmpQ(p, "suggestWith");
  await cmpStep(p, "suggestWith").locator('[data-chip="combo"]').click();
  await cmpQ(p, "travelers");
  await cmpStep(p, "travelers").locator("[data-companion-next]").click();
  await cmpQ(p, "budget");
  if (await cmpStep(p, "budget").locator("[data-companion-skip]").count()) throw new Error("the required budget offers «تخطّي»");
  await cmpStep(p, "budget").locator("[data-companion-next]").click();
  await cmpStep(p, "budget").locator("[role=alert]").waitFor({ timeout: 5_000 });
  await cmpStep(p, "budget").locator("input").first().fill("6000");
  await cmpStep(p, "budget").locator("[data-companion-next]").click();
  await cmpQ(p, "hotelBudget");
  await cmpStep(p, "hotelBudget").locator("input").fill("5000");
  await cmpStep(p, "hotelBudget").locator("[data-companion-next]").click();
  await cmpQ(p, "suggestPrefs");
  await cmpStep(p, "suggestPrefs").locator("[data-companion-next]").click();
  const href = (await p.locator("[data-companion-results]").getAttribute("href", { timeout: 15_000 })) || "";
  const q = new URLSearchParams(href.split("?")[1]);
  if (!href.startsWith("/ar/discover-results?") || q.get("mode") !== "discover" || q.get("stops") !== "2" || q.get("budget") !== "6000" || q.get("hb") !== "5000" || q.get("cmp") !== "1")
    throw new Error(`suggestions link: ${href}`);
  return "discover-results, 2 countries, flights 6000 + hotels 5000";
});
await check("companion: suggest a hotel → hotel results with hsug=1", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=suggestHotel`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpQ(p, "city");
  const city = cmpStep(p, "city").locator("input").first();
  await city.click();
  await city.fill("المدينة المنورة");
  await p.locator("[role=option]").first().click({ timeout: 15_000 });
  await cmpQ(p, "dates");
  await cmpDays(p, "dates", [12, 15]);
  await cmpStep(p, "dates").locator("[data-companion-next]").click();
  await cmpQ(p, "travelers");
  await cmpStep(p, "travelers").locator("[data-companion-next]").click();
  await cmpQ(p, "budget");
  await cmpStep(p, "budget").locator("input").first().fill("2500");
  await cmpStep(p, "budget").locator("[data-companion-next]").click();
  await cmpQ(p, "hotelPrefs");
  await cmpStep(p, "hotelPrefs").locator("[data-companion-skip]").click();
  const href = (await p.locator("[data-companion-results]").getAttribute("href", { timeout: 15_000 })) || "";
  if (!href.includes("/hotel-results?") || !href.includes("hsug=1") || !href.includes("budget=2500") || !href.includes("city=Medina")) throw new Error(`link: ${href}`);
  return "hotel-results hsug=1 budget 2500";
});
await check("companion: trip budget asks consent before anything is sent", async (p) => {
  const sent = [];
  p.on("request", (r) => r.url().includes("/api/budget-estimate") && sent.push(r.url()));
  await p.goto(`${BASE}/ar/companion?v=1&i=budget`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => localStorage.removeItem("sfr-ai-consent"));
  await cmpQ(p, "tripRoute");
  await cmpStep(p, "tripRoute").locator('[data-chip="roundtrip"]').click();
  await cmpAirport(p, "origin", "RUH");
  await cmpQ(p, "target");
  await cmpStep(p, "target").locator('[data-chip="place"]').click();
  await cmpAirport(p, "destination", "IST");
  await cmpQ(p, "dates");
  await cmpDays(p, "dates", [10, 15]);
  await cmpStep(p, "dates").locator("[data-companion-next]").click();
  await cmpQ(p, "travelers");
  await cmpStep(p, "travelers").locator("[data-companion-next]").click();
  await cmpQ(p, "style");
  await cmpStep(p, "style").locator('[data-chip="mid"]').click();
  await p.locator("[data-companion-consent]").waitFor({ timeout: 15_000 });
  await p.waitForTimeout(1500);
  if (sent.length) throw new Error("the estimate was asked before the traveller's answer");
  // Not pressed: «موافق» would spend live price calls.
  return "consent card, nothing sent";
});
// Phase 3 (9 Dec): plan, activities, services, seasons, visa, currency, typed
// requests and follow-ups. Answered in the conversation; nothing is booked.
/** A name typed in a suggestion box and the first suggestion picked. */
async function cmpPick(p, slot, text) {
  await cmpQ(p, slot);
  const box = cmpStep(p, slot).locator("input").first();
  await box.click();
  await box.fill(text);
  await p.locator("[role=option]").first().click({ timeout: 15_000 });
}
/** Waits until the answer card has settled (no longer «working»/busy). */
async function cmpSettled(p, kind) {
  const a = p.locator(`[data-companion-answer="${kind}"]`);
  await a.waitFor({ timeout: 30_000 });
  await p.waitForFunction((k) => {
    const el = document.querySelector(`[data-companion-answer="${k}"]`);
    return el && el.getAttribute("data-status") !== "working" && !el.querySelector("[aria-busy=true]");
  }, kind, { timeout: 60_000 });
  return a;
}
await check("companion: day plan → built from our guide in the conversation, then a hotel for the same days", async (p) => {
  const plans = [];
  p.on("request", (r) => r.url().includes("/api/ai/plan") && plans.push(r.postData() || ""));
  await p.goto(`${BASE}/ar/companion?v=1&i=plan`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpPick(p, "cityRef", "إسطنبول");
  await cmpQ(p, "dates");
  await cmpDays(p, "dates", [10, 13]);
  await cmpStep(p, "dates").locator("[data-companion-next]").click();
  await cmpQ(p, "company");
  await cmpStep(p, "company").locator('[data-chip="family_kids"]').click();
  await cmpQ(p, "interests");
  await cmpStep(p, "interests").locator("[data-companion-skip]").click();
  await cmpQ(p, "pace");
  await cmpStep(p, "pace").locator("[data-companion-skip]").click();
  const a = await cmpSettled(p, "plan");
  const status = await a.getAttribute("data-status");
  if (status === "failed") throw new Error("the plan failed");
  if (!plans.length || !plans[0].includes('"guideOnly":true')) throw new Error("the plan was not asked from the guide only");
  if (!(await a.locator("[data-companion-city-page]").getAttribute("href"))?.startsWith("/ar/attractions/TR/istanbul?view=plan")) throw new Error("no way to the city's planner");
  await p.locator('[data-follow="hotels"]').click();
  await p.waitForSelector('[data-companion="hotels"]', { timeout: 10_000 });
  if (!(await p.locator('[data-answered="city"]').count()) || !(await p.locator('[data-answered="dates"]').count())) throw new Error("the hotel follow-up lost the city or the dates");
  return `plan ${status}; hotel follow-up keeps city + dates`;
});
await check("companion: activities and airport transfer answer in the conversation", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=activities`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpPick(p, "cityRef", "دبي");
  await cmpQ(p, "budget");
  await cmpStep(p, "budget").locator("[data-companion-skip]").click();
  const a = await cmpSettled(p, "activities");
  const cards = await a.locator("a[data-partner=viator], article, [data-tour]").count();
  const empty = await a.locator("[data-companion-empty]").count();
  if (!cards && !empty) throw new Error("neither activities nor the «none» line");
  await p.goto(`${BASE}/ar/companion?v=1&i=services`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpPick(p, "cityRef", "دبي");
  const s = await cmpSettled(p, "services");
  const offers = await s.locator("a[data-partner=viator]").count();
  if (!offers && !(await s.locator("[data-companion-empty]").count())) throw new Error("neither transfers nor the «none» line");
  return `activities ${cards ? "listed" : "none priced here"}; transfers ${offers || "none priced here"}`;
});
await check("companion: seasons → every destination at its best that month", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=seasons`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpQ(p, "month");
  await cmpStep(p, "month").locator("[data-chip]").nth(3).click();
  await cmpQ(p, "seasonPrefs");
  await cmpStep(p, "seasonPrefs").locator("[data-companion-skip]").click();
  const a = await cmpSettled(p, "seasons");
  const n = Number(await a.locator("[data-companion-count]").getAttribute("data-companion-count"));
  if (!(n > 0)) throw new Error("no destination in that month");
  if (!(await a.locator('a[href^="/ar/attractions/"]').count())) throw new Error("cards do not open the city");
  return `${n} destinations`;
});
await check("companion: visa for a Saudi passport → type from our data + where to apply", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=visa`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpQ(p, "nationality");
  await cmpStep(p, "nationality").locator('[data-chip="sa"]').click();
  await cmpPick(p, "country", "تركيا");
  const a = await cmpSettled(p, "visa");
  const kind = await a.getAttribute("data-visa");
  if (!(await a.locator("[data-visa-links] a").count())) throw new Error("no place to check or apply");
  if (kind !== "none" && !(await a.locator('a[href^="http"]').filter({ hasText: /المصدر الرسمي/ }).count())) throw new Error("a visa type without its official source");
  return `Turkey: ${kind}`;
});
await check("companion: currency → live rate or «no rate» (never a made-up number)", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=currency`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpQ(p, "money");
  await cmpStep(p, "money").locator('[data-money="to"]').selectOption("TRY");
  await cmpStep(p, "money").locator("[data-companion-next]").click();
  const a = await cmpSettled(p, "currency");
  const shown = await a.locator("[data-companion-converted]").count();
  if (!shown && !(await a.locator("[role=alert]").count())) throw new Error("neither a rate nor «no rate»");
  return shown ? (await a.locator("[data-companion-converted]").innerText()).trim() : "no live rate (said)";
});
await check("companion: a typed request opens the right service with the place filled", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-companion-type]").fill("أبي خطة سياحية في إسطنبول");
  await p.locator("[data-companion-type-go]").click();
  await p.waitForSelector('[data-companion="plan"]', { timeout: 10_000 });
  if (!(await p.locator('[data-answered="cityRef"]').count())) throw new Error("the city was not taken from the text");
  return "plan in Istanbul, read on the device";
});
// Phase 4 (9 Dec): a request the device cannot read goes to the AI only after
// «موافق» — this check never presses it, so it spends no AI call.
/** The site's AI shown as on or off to this page only (no key needed, nothing spent). */
const cmpAiStatus = (p, ai) =>
  p.route("**/api/ai/status*", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ on: ai, ai, guide: false }) }));
await check("companion: AI off → an unread request says «لم أفهم» at once, no consent card, nothing sent", async (p) => {
  const sent = [];
  p.on("request", (r) => r.url().includes("/api/companion/understand") && sent.push(r.url()));
  await cmpAiStatus(p, false);
  await p.goto(`${BASE}/ar/companion?v=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => localStorage.removeItem("sfr-ai-consent-text"));
  await p.locator("[data-companion-type]").fill("كيف الحال");
  await p.locator("[data-companion-type-go]").click();
  await p.locator('[data-companion-typed="none"]').waitFor({ timeout: 10_000 });
  if (await p.locator("[data-companion-consent]").count()) throw new Error("a consent card while the AI is off");
  if (sent.length) throw new Error("text sent while the AI is off");
  return "«not understood» + tiles, no card";
});
await check("companion: an unread request asks consent first; «أكمل بالاختيارات» → «لم أفهم» + tiles, nothing sent", async (p) => {
  const sent = [];
  p.on("request", (r) => r.url().includes("/api/companion/understand") && sent.push(r.url()));
  await cmpAiStatus(p, true);
  await p.goto(`${BASE}/ar/companion?v=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => localStorage.removeItem("sfr-ai-consent-text"));
  await p.locator("[data-companion-type]").fill("كيف الحال");
  await p.locator("[data-companion-type-go]").click();
  const card = p.locator('[data-companion-consent="text"]');
  await card.waitFor({ timeout: 10_000 });
  if (!(await card.locator('a[href="/ar/privacy#ai"]').count())) throw new Error("the consent card does not link the privacy page's AI section");
  await card.locator('[data-consent="no"]').click();
  await p.locator('[data-companion-typed="none"]').waitFor({ timeout: 10_000 });
  if (!(await p.locator("button[data-intent]").count())) throw new Error("the tiles are gone after «not understood»");
  // Declined once on this device: the next unread request is not asked again, and nothing is sent.
  await p.locator("[data-companion-type]").fill("شي ثاني");
  await p.locator("[data-companion-type-go]").click();
  await p.locator('[data-companion-typed="none"]').waitFor({ timeout: 10_000 });
  if (await card.count()) throw new Error("asked again after «أكمل بالاختيارات»");
  await p.waitForTimeout(1000);
  if (sent.length) throw new Error("text was sent to the AI without consent");
  await p.evaluate(() => localStorage.removeItem("sfr-ai-consent-text"));
  return "consent card → declined → «not understood» + tiles; nothing sent";
});
await check("companion: «ملخص رحلتك» after a follow-up lists both services and keeps the trip", async (p) => {
  await p.goto(`${BASE}/ar/companion?v=1&i=visa`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpQ(p, "nationality");
  await cmpStep(p, "nationality").locator('[data-chip="sa"]').click();
  await cmpPick(p, "country", "تركيا");
  await cmpSettled(p, "visa");
  const first = p.locator("[data-companion-summary]");
  await first.waitFor({ timeout: 10_000 });
  if ((await first.locator("[data-summary-step]").count()) !== 1) throw new Error("the first summary should list the visa only");
  await p.goto(`${BASE}/ar/companion?v=1&i=activities`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await cmpPick(p, "cityRef", "دبي");
  await cmpQ(p, "budget");
  await cmpStep(p, "budget").locator("[data-companion-skip]").click();
  await cmpSettled(p, "activities");
  await p.locator('[data-follow="services"]').click();
  await p.waitForSelector('[data-companion="services"]', { timeout: 10_000 });
  await cmpSettled(p, "services");
  const sum = p.locator("[data-companion-summary]");
  await sum.waitFor({ timeout: 10_000 });
  const steps = await sum.locator("[data-summary-step]").evaluateAll((els) => els.map((e) => e.getAttribute("data-summary-step")));
  if (steps.join(",") !== "activities,services") throw new Error(`summary steps: ${steps.join(",")}`);
  if (!(await sum.locator('[data-summary-fact="city"]').innerText()).includes("دبي")) throw new Error("the summary lost the city");
  if (/d[d,.]*s*(SAR|ر.س|ريال)/.test(await sum.innerText())) throw new Error("a price in the summary");
  return `summary: ${steps.join(" → ")}, city kept, no price`;
});
// Leave the preview off for any later check in this browser.
// Back to the default (on) for any later check in this browser.
// «رفيق السفر» v2 (owner 10 Dec, preview ?v=2): one trip, every service filled from it,
// four fixed actions. Live prices are blocked here: nothing is spent.
const c2Block = (p) =>
  Promise.all(["**/api/flight-fallback*", "**/api/agoda-hotels*", "**/api/companion/agent*"].map((u) => p.route(u, (r) => r.abort())));
await check("companion v2: welcome → a typed plan fills the trip → edit, summary, back, new trip", async (p) => {
  await c2Block(p);
  await cmpAiStatus(p, false);
  await p.goto(`${BASE}/ar/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sfr-companion2:")).forEach((k) => localStorage.removeItem(k)));
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
  const tiles = await p.locator("[data-c2-welcome] button[data-intent]").count();
  if (tiles < 12) throw new Error(`only ${tiles} services on the welcome`);
  if (!/[?&]c=[a-z0-9]{10}/.test(p.url())) throw new Error("the address has no conversation id");
  await p.locator("[data-c2-box]").fill("خطة 4 أيام في إسطنبول");
  await p.locator("[data-c2-send]").click();
  await p.locator('[data-c2-turn="plan"]').waitFor({ timeout: 15_000 });
  if (!(await p.locator('[data-c2-part="place"]').textContent())?.includes("إسطنبول")) throw new Error("the trip bar did not take the city");
  // The trip is kept on the device: a refresh shows the same conversation.
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator('[data-c2-turn="plan"]').waitFor({ timeout: 20_000 });
  // A next step offered from the trip starts a service already filled.
  // Under an answered service: «التالي لرحلتك» (owner 15 Dec); the chips over the box otherwise.
  const chip = p.locator("[data-next-trip], [data-next]").first();
  await chip.waitFor({ timeout: 10_000 });
  const nextIntent = (await chip.getAttribute("data-next-trip")) ?? (await chip.getAttribute("data-next"));
  await chip.click();
  await p.locator(`[data-c2-turn="${nextIntent}"]`).waitFor({ timeout: 10_000 });
  if (await p.locator(`[data-c2-turn="${nextIntent}"] [data-c2-ask="city"], [data-c2-turn="${nextIntent}"] [data-c2-ask="cityRef"]`).count())
    throw new Error(`${nextIntent} asks the city again`);
  // Edit the trip: a sheet with the five parts.
  await p.locator('[data-c2-action="edit"]').click();
  await p.locator("[data-c2-sheet]").waitFor({ timeout: 5_000 });
  if ((await p.locator("[data-c2-edit]").count()) !== 5) throw new Error("the edit sheet does not list the five parts");
  await p.locator("[data-c2-close]").click();
  // Summary: every need of a trip, with its state.
  await p.locator('[data-c2-action="summary"]').click();
  await p.locator("[data-c2-sheet] [data-c2-summary]").waitFor({ timeout: 5_000 });
  if ((await p.locator("[data-c2-sheet] [data-summary-need]").count()) < 8) throw new Error("the summary lists fewer than 8 needs");
  for (const i of ["plan", nextIntent])
    if ((await p.locator(`[data-c2-sheet] [data-summary-need="${i}"]`).getAttribute("data-status")) === "todo") throw new Error(`the summary shows ${i} as not started`);
  await p.keyboard.press("Escape");
  // Back removes the last service.
  const before = await p.locator("[data-c2-turn]").count();
  await p.locator('[data-c2-action="back"]').click();
  if ((await p.locator("[data-c2-turn]").count()) !== before - 1) throw new Error("«رجوع» did not remove the last service");
  // New trip asks first, then starts clean.
  await p.locator('[data-c2-action="new"]').click();
  await p.locator("[data-c2-new-yes]").click();
  await p.locator("[data-c2-welcome]").waitFor({ timeout: 5_000 });
  await p.locator("[data-c2-resume]").waitFor({ timeout: 5_000 });
  return `plan + ${nextIntent} without asking the city; edit, summary, back, new trip, resume`;
});
await check("companion v2: AI off → an unread message says «لم أفهم», nothing sent", async (p) => {
  const sent = [];
  p.on("request", (r) => r.url().includes("/api/companion/") && sent.push(r.url()));
  await cmpAiStatus(p, false);
  await p.goto(`${BASE}/ar/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-c2-box]").fill("كيف الحال");
  await p.locator("[data-c2-send]").click();
  await p.locator('[data-companion-typed="none"]').waitFor({ timeout: 10_000 });
  if (sent.length) throw new Error("text sent while the AI is off");
  return "not understood, nothing sent";
});
// The journey (owner 15 Dec): every service on the start screen, each asked like
// its form, lists inside the conversation, «حجزت؟» on return, the next steps of the
// trip, «انتهيت». Prices are blocked here (c2Block + discover): nothing is spent.
const c2Ask = (p) => p.locator("[data-c2-turn]").last().locator("[data-c2-ask]");
/** Answers whatever the last service asks, as a traveller would, until it asks nothing. */
async function c2Walk(p, { origin = "RUH", destination = "IST", budget = "6000" } = {}) {
  const asked = [];
  for (let n = 0; n < 14; n++) {
    await p.waitForTimeout(400);
    if (!(await c2Ask(p).count())) return asked;
    const ask = c2Ask(p).first();
    const slot = await ask.getAttribute("data-c2-ask");
    asked.push(slot);
    if (await ask.locator("[data-c2-route-pair]").count()) {
      // «حجز طيران» (phase 1): from ← to on one card, then «التالي».
      const boxes = ask.locator("[data-c2-route-pair] input");
      for (const [i, code] of [[0, origin], [1, destination]]) {
        const box = boxes.nth(i);
        await box.click();
        await box.fill(code);
        await p.waitForTimeout(600);
        await p.locator(`button:has(span:text-is("${code}"))`).first().click({ timeout: 10_000 });
        await p.waitForTimeout(200);
      }
      await ask.locator("[data-companion-next]").click();
    } else if (slot === "origin" || slot === "destination") {
      const box = ask.locator("input").first();
      await box.click();
      await box.fill(slot === "origin" ? origin : destination);
      await p.waitForTimeout(600);
      await p.locator(`button:has(span:text-is("${slot === "origin" ? origin : destination}"))`).first().click({ timeout: 10_000 });
    } else if (slot === "dates") {
      const dialog = p.locator("[role=dialog]").last();
      for (const [i, d] of [[0, 10], [1, 15]]) {
        if (!(await dialog.isVisible().catch(() => false))) {
          const open = ask.locator("button[aria-expanded]");
          if ((await open.count()) <= i) break;
          await open.nth(i).click();
        }
        await pickDay(dialog, d);
        await p.waitForTimeout(250);
      }
      await ask.locator("[data-companion-next]").click();
    } else if (slot === "budget" && !(await ask.locator("[data-companion-skip]").count())) {
      await ask.locator("input").first().fill(budget);
      await ask.locator("[data-companion-next]").click();
    } else if (await ask.locator("[data-companion-skip]").count()) {
      await ask.locator("[data-companion-skip]").click();
    } else {
      await ask.locator("[data-companion-next]").click();
    }
  }
  throw new Error(`still asking after: ${asked.join(", ")}`);
}
const c2Fresh = async (p) => {
  await c2Block(p);
  await cmpAiStatus(p, false);
  await p.goto(`${BASE}/ar/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sfr-companion2:")).forEach((k) => localStorage.removeItem(k)));
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
};
await check("companion journey: start screen = 3 groups, 13 services; eSIM opens the services page", async (p) => {
  await c2Fresh(p);
  const groups = await p.locator("[data-c2-welcome] [data-c2-group]").count();
  const tiles = await p.locator("[data-c2-welcome] [data-c2-tools] button[data-intent]").count();
  if (groups !== 3 || tiles !== 13) throw new Error(`${groups} groups, ${tiles} services`);
  await p.locator('[data-c2-welcome] [data-intent="esim"]').click();
  const href = (await p.locator("[data-c2-service-open]").first().getAttribute("href", { timeout: 10_000 })) || "";
  if (!href.startsWith("/ar/services")) throw new Error(`eSIM link: ${href}`);
  return `3 groups, 13 services; eSIM → ${href}`;
});
await check("companion journey: flights asked in the form's order → the flight cards here, «عرض كل الرحلات» in a new tab", async (p) => {
  await c2Fresh(p);
  await p.locator('[data-c2-welcome] [data-intent="flights"]').click();
  await p.locator('[data-entry-choice="roundtrip"]').click();
  await p.locator('[data-entry-choice="known"]').click();
  const asked = await c2Walk(p);
  // Owner 17 Dec: from ← to (one card) → dates → travellers → budget (optional) → direct only (optional).
  if (asked.join(",") !== "origin,dates,travelers,budget,flightPrefs") throw new Error(`order: ${asked.join(" → ")}`);
  const given = await p.locator("[data-c2-turn]").last().locator("[data-c2-given-row]").count();
  if (given < 5) throw new Error(`only ${given} answers told back`);
  await p.locator("[data-c2-flight-cards]").waitFor({ timeout: 15_000 });
  const full = p.locator("[data-c2-flights-full]");
  const href = (await full.getAttribute("href")) || "";
  const q = new URLSearchParams(href.split("?")[1]);
  if (!href.startsWith("/ar/results?") || q.get("origin") !== "RUH" || q.get("destination") !== "IST" || q.get("cmp") !== "1") throw new Error(`full page: ${href}`);
  if ((await full.getAttribute("target")) !== "_blank") throw new Error("the full page does not open in a new tab");
  // «تعديل» on the dates opens that step only; the answers after it stay.
  await p.locator('[data-c2-given-edit="dates"]').click();
  if ((await c2Ask(p).first().getAttribute("data-c2-ask")) !== "dates") throw new Error("«تعديل» did not reopen the dates");
  await p.locator("[data-c2-edit-cancel]").click();
  // No empty links, no submit buttons in the conversation.
  const bad = await p.evaluate(() => [
    ...[...document.querySelectorAll("[data-c2-thread] a")].filter((a) => !a.getAttribute("href") || a.getAttribute("href") === "#" || a.getAttribute("href") === "undefined").map((a) => a.outerHTML.slice(0, 80)),
    ...[...document.querySelectorAll("[data-c2-thread] button")].filter((b) => b.type === "submit" && !b.closest("form")).map((b) => b.outerHTML.slice(0, 80)),
  ]);
  if (bad.length) throw new Error(`bad controls: ${bad.join(" | ")}`);
  return `asked ${asked.join(" → ")}; cards + full page RUH→IST in a new tab`;
});
await check("companion journey: flights → suggest → choose a place → only what is left is asked", async (p) => {
  await c2Fresh(p);
  // One suggestion, test-only: the live suggestions spend price calls.
  const flight = { id: "x", airline: "Test", airlineCode: "XX", origin: "RUH", destination: "IST", departTime: `${D1}T08:00`, arriveTime: `${D1}T12:00`, durationMinutes: 240, stops: 0, price: 1500, currency: "SAR", isMock: false, bookingHint: "", layoverCity: null, layoverDurationMinutes: null, baggageIncluded: true };
  const one = { place: { countryCode: "TR", citySlug: "istanbul", cityNameEn: "Istanbul" }, destinationCode: "IST", destinationNameAr: "إسطنبول", destinationNameEn: "Istanbul", emoji: "🇹🇷", flight, nights: 5, totalPrice: 1500, currency: "SAR", withinBudget: true, remainingBudget: 4500, continent: "europe", categories: [] };
  await p.route("**/api/discover", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "single", suggestions: [one] }) }));
  await p.locator('[data-c2-welcome] [data-intent="flights"]').click();
  await p.locator('[data-entry-choice="roundtrip"]').click();
  await p.locator('[data-entry-choice="suggest"]').click();
  const suggestAsked = await c2Walk(p);
  // Owner 17 Dec: from → dates → travellers → flight budget (required) → continent · kind · season (optional).
  if (suggestAsked.join(",") !== "origin,dates,travelers,budget,suggestPrefs") throw new Error(`suggest order: ${suggestAsked.join(" → ")}`);
  await p.locator('[data-choose-destination="IST"]').first().click({ timeout: 30_000 });
  // The destination tapped: its flights at once, nothing asked again.
  await p.locator('[data-c2-turn="flights"]').waitFor({ timeout: 10_000 });
  const asked = await c2Walk(p);
  if (asked.length) throw new Error(`asked again: ${asked.join(", ")}`);
  if (!(await p.locator('[data-c2-part="place"]').textContent())?.includes("إسطنبول")) throw new Error("the trip did not take the chosen city");
  await p.locator("[data-c2-flight-cards]").last().waitFor({ timeout: 15_000 });
  const href = (await p.locator("[data-c2-flights-full]").last().getAttribute("href", { timeout: 15_000 })) || "";
  const q = new URLSearchParams(href.split("?")[1]);
  if (q.get("destination") !== "IST" || q.get("budget") !== "6000") throw new Error(`flights link: ${href}`);
  return `suggest asked ${suggestAsked.join(" → ")}; then the flights with nothing asked`;
});
await check("companion journey: hotels in the chat → back from a hotel → «حجزت؟» once → next = flights → «انتهيت» kept", async (p) => {
  await c2Fresh(p);
  await p.locator('[data-c2-welcome] [data-intent="hotels"]').click();
  await p.locator('[data-entry-choice="city"]').click();
  const city = c2Ask(p).locator("input").first();
  await city.click();
  await city.fill("إسطنبول");
  await p.locator("[role=option]").first().click({ timeout: 15_000 });
  await c2Walk(p);
  await p.locator('[data-c2-list="hotels"]').waitFor({ timeout: 20_000 });
  // He opened a hotel 10 s ago (a card tap leaves the page: written as the tap would).
  await p.evaluate(() => {
    const id = new URLSearchParams(location.search).get("c");
    const key = `sfr-companion2:${id}`;
    const kept = JSON.parse(localStorage.getItem(key));
    kept.conv.exit = { i: "hotels", at: Date.now() - 10_000, label: "Test Hotel", h: "/ar/hotel-results?cmp=1" };
    localStorage.setItem(key, JSON.stringify(kept));
  });
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator("[data-c2-booked-ask]").waitFor({ timeout: 20_000 });
  if ((await p.locator("[data-c2-booked-ask]").count()) !== 1) throw new Error("«حجزت؟» asked more than once");
  await p.locator('[data-c2-booked="yes"]').click();
  await p.locator("[data-c2-booked-chip]").waitFor({ timeout: 5_000 });
  const first = await p.locator("[data-next-trip]").first().getAttribute("data-next-trip");
  if (first !== "flights") throw new Error(`after a hotel the next step is ${first}, not flights`);
  await p.locator("[data-c2-finish]").click();
  await p.locator("[data-c2-sheet] [data-c2-summary]").waitFor({ timeout: 5_000 });
  if ((await p.locator('[data-c2-sheet] [data-summary-need="hotels"]').getAttribute("data-status")) !== "booked") throw new Error("the summary does not show the hotel booked");
  await p.keyboard.press("Escape");
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator("[data-c2-finished]").waitFor({ timeout: 20_000 });
  if (await p.locator("[data-c2-box]").count()) throw new Error("a finished trip still shows the box");
  if (await p.locator("[data-c2-booked-ask]").count()) throw new Error("«حجزت؟» asked again after the answer");
  // A finished trip is read, not changed: its services, «رجوع» and the edits are shut until «أعد فتح الرحلة».
  if ((await p.locator("[data-c2-thread]").getAttribute("inert")) === null) throw new Error("a finished trip's services can still be changed");
  for (const a of ["back", "edit"]) if (!(await p.locator(`[data-c2-action="${a}"]`).isDisabled())) throw new Error(`«${a}» still works on a finished trip`);
  await p.locator('[data-c2-part="place"]').click();
  if (await p.locator("[data-c2-sheet]").count()) throw new Error("the trip bar still edits a finished trip");
  await p.locator("[data-c2-reopen]").click();
  await p.locator("[data-c2-box]").waitFor({ timeout: 5_000 });
  return "asked once, ✓ hotels, flights first, finished after reload, reopened";
});
await check("companion journey: two tabs of one trip — «حجزت؟» answered in one is gone in the other, nothing overwritten", async (p) => {
  await c2Fresh(p);
  await p.locator('[data-c2-welcome] [data-intent="destinations"]').click();
  await p.locator('[data-c2-continent="asia"]').click();
  await p.locator('[data-c2-country="TR"]').click();
  await p.locator('[data-c2-city="istanbul"]').click();
  await p.locator("[data-c2-make-trip]").click();
  await p.locator("[data-next-trip]").first().waitFor({ timeout: 10_000 });
  const id = new URLSearchParams(new URL(p.url()).search).get("c");
  await p.evaluate((cid) => {
    const key = `sfr-companion2:${cid}`;
    const kept = JSON.parse(localStorage.getItem(key));
    kept.conv.exit = { i: "hotels", at: Date.now() - 10_000, label: "Test Hotel" };
    localStorage.setItem(key, JSON.stringify(kept));
  }, id);
  await p.reload({ waitUntil: "domcontentloaded" });
  const other = await p.context().newPage();
  try {
    await other.goto(`${BASE}/ar/companion?v=2&c=${id}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await other.locator("[data-c2-booked-ask]").waitFor({ timeout: 20_000 });
    await p.locator("[data-c2-booked-ask]").waitFor({ timeout: 20_000 });
    await p.locator('[data-c2-booked="yes"]').click();
    await p.locator("[data-c2-booked-chip]").waitFor({ timeout: 5_000 });
    // The other tab is shown again.
    await other.evaluate(() => window.dispatchEvent(new Event("focus")));
    await other.waitForTimeout(800);
    if (await other.locator("[data-c2-booked-ask]").count()) throw new Error("the other tab still asks «حجزت؟»");
    if (!(await other.locator("[data-c2-booked-chip]").count())) throw new Error("the other tab does not show the booking");
    await other.locator('[data-c2-action="summary"]').click();
    await p.waitForTimeout(500);
    const saved = await p.evaluate((cid) => JSON.parse(localStorage.getItem(`sfr-companion2:${cid}`)).conv.booked, id);
    if (!saved.includes("hotels")) throw new Error("the other tab overwrote the booking");
    return "answered once, both tabs agree";
  } finally {
    await other.close();
  }
});
await check("companion journey: no suggestion within the budget → the page's own empty state + «غيّر الميزانية» in the chat", async (p) => {
  await c2Fresh(p);
  await p.route("**/api/discover", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "single", suggestions: [] }) }));
  await p.locator('[data-c2-welcome] [data-intent="flights"]').click();
  await p.locator('[data-entry-choice="roundtrip"]').click();
  await p.locator('[data-entry-choice="suggest"]').click();
  await c2Walk(p, { budget: "500" });
  await p.locator("[data-c2-thread] [data-discover-empty]").waitFor({ timeout: 30_000 });
  await p.locator("[data-c2-change-budget]").click();
  // «حجز طيران» (phase 1): the budget step is asked again in the same card.
  await p.locator('[data-c2-ask="budget"] input').waitFor({ timeout: 5_000 });
  return "empty state shown in the chat; the budget is asked again";
});
await check("companion journey: iPhone app — no partner flight script on the conversation", async () => {
  const ctx = await browser.newContext({ locale: "ar-SA", viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SfrtnaApp/iOS" });
  const p = await ctx.newPage();
  try {
    await p.goto(`${BASE}/ar/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await p.locator("[data-c2-welcome], [data-c2-thread]").first().waitFor({ timeout: 30_000 });
    await p.waitForTimeout(1500);
    const scripts = await p.evaluate(() => [...document.scripts].map((s) => s.src).filter((s) => /tpwl|travelpayouts|tp-em/i.test(s)));
    if (scripts.length) throw new Error(`partner script loaded: ${scripts[0]}`);
    return "none";
  } finally {
    await ctx.close();
  }
});
// «رفيق السفر» as a guided agent (owner 16 Dec, spec §4.2–4.3): one connected trip —
// flights seen in the conversation → a seller tapped → back → «نعم» → the hotel next with
// the same city and days (not asked again) → the plan → eSIM and transfer partners; kept
// through a refresh, through «عرض الكل» and back, and through arriving without the id.
const c2Stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem(`sfr-companion2:${new URLSearchParams(location.search).get("c")}`)).conv);
await check("companion agent: flights in the chat → seller → «نعم» → hotel (nothing asked twice) → plan → eSIM → transfer; kept on refresh, «عرض الكل» and back", async (p) => {
  await c2Fresh(p);
  // 1 · Flights, asked like the form, then seen here: our results page in a sheet (embed mode).
  await p.locator('[data-c2-welcome] [data-intent="flights"]').click();
  await p.locator('[data-entry-choice="roundtrip"]').click();
  await p.locator('[data-entry-choice="known"]').click();
  await c2Walk(p);
  await p.locator("[data-c2-flight-cards]").waitFor({ timeout: 15_000 });
  const src = (await p.locator("[data-c2-flight-feed]").getAttribute("src")) || "";
  if (!src.startsWith("/ar/results?") || !src.includes("embed=1") || !src.includes("feed=1")) throw new Error(`feed page: ${src}`);
  const handle = await p.locator("[data-c2-flight-feed]").elementHandle();
  const inner = await handle.contentFrame();
  await inner.waitForFunction(() => document.documentElement.classList.contains("embed-feed"), null, { timeout: 60_000 });
  // The results page's list, test-only (the live search spends partner calls): one flight, two sellers.
  const leg = (dep, arr) => ({ depTime: "08:00", depCode: dep, arrTime: "12:00", arrCode: arr, plusDays: 0, depDay: "", duration: "4h", stops: [] });
  const flight = { id: "t1", price: 1500, avgMinutes: 240, airlines: ["Test Air"], logos: [], legs: [leg("RUH", "IST"), leg("IST", "RUH")], sellers: [{ name: "Kiwi.com", price: 1500, href: "/api/go/tp?b=kiwi" }, { name: "Trip.com", price: 1560, href: "/api/go/trip" }] };
  // Only the test list reaches the conversation (the page's own, empty here, would replace it).
  await inner.evaluate(() => {
    const real = parent.postMessage.bind(parent);
    parent.postMessage = (m, o) => (m?.src === "sfr-flights" && !m.test ? undefined : real(m, o));
  });
  await inner.evaluate((f) => parent.postMessage({ test: true, src: "sfr-flights", kind: "list", searching: false, done: true, filtering: false, total: 1, currency: "SAR", budget: 0, travelers: 1, fits: [f], fitsCount: 1, best: f.id, cheapest: f.id, fastest: f.id, overCount: 0, overFrom: null }, location.origin), flight);
  // «احجز الرحلة» opens every site that sells the flight, cheapest first (owner 19 Dec).
  await p.locator('[data-c2-fc-prices="t1"]').click();
  const book = p.locator('[data-c2-fc-sellers="t1"] a').first();
  await book.waitFor({ timeout: 10_000 });
  if ((await p.locator('[data-c2-fc-sellers="t1"] a').count()) !== 2) throw new Error("«احجز الرحلة» does not list both sellers");
  if ((await book.getAttribute("target")) !== "_blank" || (await book.getAttribute("href")) !== "/api/go/tp?b=kiwi") throw new Error("the first seller is not the cheapest one in a new tab");
  // Its button: a new tab (the partner is not reached in the check), this tab stays as it is.
  await p.context().route("**/api/go/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>partner</p>" }));
  const before = p.url();
  // rel=noopener: the new tab has no opener, so it is a new page of the context, not a «popup».
  const [popup] = await Promise.all([p.context().waitForEvent("page", { timeout: 10_000 }), book.click()]);
  await popup.close();
  if (p.url() !== before) throw new Error("«احجز» moved this tab");
  if (!(await p.locator("[data-c2-flight-cards]").count())) throw new Error("the flights vanished after «احجز»");
  const out = await c2Stored(p);
  if (out.exit?.i !== "flights") throw new Error(`the seller tap was not kept: ${JSON.stringify({ exit: out.exit })}`);
  // 2 · Back on our tab: «هل أتممت حجز الطيران؟» once → «نعم، حجزت ✓» → ✓ in the trip bar → «أكمل رحلتك» with the hotel first.
  await p.waitForTimeout(3_500);
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await p.locator("[data-c2-booked-ask]").waitFor({ timeout: 10_000 });
  if ((await p.locator("[data-c2-booked-ask]").count()) !== 1) throw new Error("«حجزت؟» asked more than once");
  if (!(await p.locator("[data-c2-booked-ask]").textContent())?.includes("حجز الطيران")) throw new Error("not the flights question");
  await p.locator('[data-c2-booked="yes"]').click();
  await p.locator('[data-c2-booked-chip="flights"]').waitFor({ timeout: 5_000 });
  await p.locator("[data-c2-continue]").waitFor({ timeout: 5_000 });
  const conts = await p.locator("[data-c2-continue] [data-next-trip]").evaluateAll((els) => els.map((e) => e.getAttribute("data-next-trip")));
  if (conts.join(",") !== "hotels,plan,services,activities,esim,visa") throw new Error(`«أكمل رحلتك»: ${conts.join(",")}`);
  const first = conts[0];
  if (first !== "hotels") throw new Error(`after a flight the next step is ${first}, not the hotel`);
  await p.locator('[data-next-trip="hotels"]').first().click();
  await p.locator('[data-entry-choice="city"]').click();
  const told = await c2Ask(p).first().evaluate((el) => el.closest("section")?.querySelector("[data-c2-from-trip]")?.getAttribute("data-c2-from-trip") || "");
  for (const part of ["place", "dates", "travelers"]) if (!told.includes(part)) throw new Error(`«من رحلتك» does not name ${part}: ${told}`);
  const asked = await c2Walk(p);
  for (const s of ["city", "dates", "travelers"]) if (asked.includes(s)) throw new Error(`the hotel asked ${s} again: ${asked.join(", ")}`);
  await p.locator('[data-c2-list="hotels"]').waitFor({ timeout: 20_000 });
  const hotelsAll = (await p.locator('[data-c2-view-all="hotels"]').getAttribute("href")) || "";
  const hq = new URLSearchParams(hotelsAll.split("?")[1]);
  const trip = (await c2Stored(p)).trip;
  if (!hotelsAll.startsWith("/ar/hotel-results?") || hq.get("checkIn") !== trip.dates.depart || hq.get("checkOut") !== trip.dates.ret) throw new Error(`«عرض كل الفنادق» is not the trip's days: ${hotelsAll}`);
  // 3 · The plan: city and days from the trip; «تخصيص أدق» offered, «اعرض الخطة الآن» taken.
  await p.locator('[data-next-trip="plan"]').first().click();
  await c2Ask(p).first().waitFor({ timeout: 10_000 });
  const planAsked = [];
  for (let n = 0; n < 6; n++) {
    if (!(await c2Ask(p).count())) break;
    const ask = c2Ask(p).first();
    const slot = await ask.getAttribute("data-c2-ask");
    planAsked.push(slot);
    if (slot === "company") await ask.locator('[data-chip="couple"]').click();
    else if (slot === "tailor") await ask.locator('[data-chip="no"]').click();
    else await ask.locator("[data-companion-skip]").click();
    await p.waitForTimeout(300);
  }
  if (planAsked.includes("cityRef") || planAsked.includes("dates")) throw new Error(`the plan asked the trip again: ${planAsked.join(", ")}`);
  if (!planAsked.includes("tailor")) throw new Error(`«تخصيص أدق» not offered: ${planAsked.join(", ")}`);
  await p.locator('[data-companion-answer="plan"]').waitFor({ timeout: 20_000 });
  // 4 · eSIM: the country's plans here, each with its live price and our exit in a new tab.
  await p.locator('[data-next-trip="esim"]').first().click();
  const esim = p.locator('[data-c2-service="esim"]').last();
  await esim.waitFor({ timeout: 10_000 });
  await esim.locator("[data-esim-plan]").first().waitFor({ timeout: 40_000 });
  const unpriced = await esim.locator("[data-esim-plan]").evaluateAll((els) => els.filter((e) => !(Number(e.querySelector("[data-esim-price]")?.getAttribute("data-esim-price")) > 0)).length);
  if (unpriced) throw new Error(`${unpriced} eSIM plans without a price`);
  const link = esim.locator("a[data-partner]").first();
  if ((await link.getAttribute("target")) !== "_blank" || !((await link.getAttribute("href")) || "").startsWith("/api/go/")) throw new Error("an eSIM partner does not open our exit in a new tab");
  // 5 · Transfer: Viator's live prices, or said plainly that there are none; never a partner without a price.
  await p.locator('[data-next-trip="services"]').first().click();
  await p.locator('[data-companion-answer="services"]').last().waitFor({ timeout: 10_000 });
  // 6 · Kept: a refresh, «عرض الكل» and back, arriving without the id.
  const turns = await p.locator("[data-c2-turn]").count();
  const id = new URLSearchParams(new URL(p.url()).search).get("c");
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator("[data-c2-turn]").nth(turns - 1).waitFor({ timeout: 20_000 });
  if ((await p.locator("[data-c2-turn]").count()) !== turns) throw new Error("a refresh changed the conversation");
  // «عرض الكل» opens a new tab (owner 17 Dec): this one keeps the conversation.
  const allHotels = p.locator('[data-c2-view-all="hotels"]').first();
  if ((await allHotels.getAttribute("target")) !== "_blank") throw new Error("«عرض كل الفنادق» does not open a new tab");
  await p.context().route("**/ar/hotel-results?**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>list</p>" }));
  const [listTab] = await Promise.all([p.context().waitForEvent("page", { timeout: 10_000 }), allHotels.click()]);
  await listTab.close();
  if ((await p.locator("[data-c2-turn]").count()) !== turns) throw new Error("«عرض الكل» changed the conversation");
  await p.goto(`${BASE}/ar/companion`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-c2-turn]").nth(turns - 1).waitFor({ timeout: 20_000 });
  if (new URLSearchParams(new URL(p.url()).search).get("c") !== id) throw new Error("arriving without the id opened another conversation");
  if (!(await p.locator('[data-c2-booked-chip="flights"]').count())) throw new Error("the booked flight was lost");
  return `sheet + seller kept, «نعم» once, hotel asked only ${asked.join(", ") || "nothing"}, plan asked ${planAsked.join(", ")}, eSIM plans priced + transfer; ${turns} turns kept`;
});
await check("companion agent: flight + hotel = two tabs, each with its own «عرض الكل»; the trip bar stays in view", async (p) => {
  await c2Fresh(p);
  await p.locator('[data-c2-welcome] [data-intent="combo"]').click();
  await p.locator('[data-entry-choice="roundtrip"]').click();
  await p.locator('[data-entry-choice="known"]').click();
  await c2Walk(p);
  await p.locator("[data-c2-combo-tabs]").waitFor({ timeout: 15_000 });
  // The flight half = the flight cards here (owner 17 Dec), «عرض كل الرحلات» in a new tab.
  const fl = (await p.locator("[data-c2-flights-full]").last().getAttribute("href", { timeout: 15_000 })) || "";
  if (!fl.startsWith("/ar/results?") || /[?&]combo=1/.test(fl)) throw new Error(`the flight tab's «عرض الكل»: ${fl}`);
  await p.locator('[data-c2-tab="hotel"]').click();
  await p.locator('[data-c2-combo-tabs="hotel"]').waitFor({ timeout: 5_000 });
  const ho = (await p.locator('[data-c2-view-all="combo-hotels"]').getAttribute("href", { timeout: 10_000 })) || "";
  if (!ho.startsWith("/ar/hotel-results?")) throw new Error(`the hotel tab's «عرض الكل»: ${ho}`);
  // Scrolled down the conversation (its last card at the bottom of the screen), the trip bar is still on screen under the site header.
  await p.evaluate(() => {
    const turns = document.querySelectorAll("[data-c2-turn]");
    turns[turns.length - 1]?.scrollIntoView({ block: "end" });
  });
  await p.waitForTimeout(400);
  const top = await p.locator("[data-c2-sticky]").evaluate((el) => el.getBoundingClientRect().top);
  if (top < 0 || top > 140) throw new Error(`the trip bar is not in view (top ${top})`);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (wide > 1) throw new Error(`the page moves sideways by ${wide}px`);
  return `flights ${fl.split("?")[0]}, hotels ${ho.split("?")[0]}; bar at ${Math.round(top)}px`;
});
await check("companion journey is the default; ?v=1 opens the first conversation", async (p) => {
  await p.goto(`${BASE}/ar/companion`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  // Arriving without an id opens his newest open trip (owner 16 Dec): a device with none shows the welcome.
  await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sfr-companion2:")).forEach((k) => localStorage.removeItem(k)));
  await p.goto(`${BASE}/ar/companion`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
  if (await p.locator("[data-companion-type]").count()) throw new Error("the first conversation shows without ?v=1");
  await p.goto(`${BASE}/ar/companion?v=1`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-companion-type]").waitFor({ timeout: 30_000 });
  if (await p.locator("[data-c2]").count()) throw new Error("the journey shows with ?v=1");
  return "journey by default, v1 at ?v=1";
});
await check("companion back to its default", async (p) => {
  await p.goto(`${BASE}/ar`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.evaluate(() => localStorage.removeItem("sfr-companion-on"));
  await p.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
  await p.locator("[data-companion-fab]").waitFor({ timeout: 30_000 });
  return "on";
});

await browser.close();

console.log([...passes, ...notes, ...failures].join("\n"));
// On GitHub, each line also as an annotation: shown on the run's page and
// readable through the API without downloading the log.
if (process.env.GITHUB_ACTIONS) {
  const esc = (m) => m.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  for (const f of failures) console.log(`::error title=Search page check::${esc(f)}`);
  for (const n of notes) console.log(`::warning title=Search page check::${esc(n)}`);
  console.log(`::notice title=Search page check::${esc(passes.join(" || ") || "no passes")}`);
}
console.log(`\n${passes.length} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
