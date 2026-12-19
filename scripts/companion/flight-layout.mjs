// Run from a folder where playwright-core is installed: node flight-layout.mjs http://localhost:3000 — uses the local Chrome; not part of npm run check.
// Layout gate for «حجز طيران» in the companion (owner 17 Dec, phase 1): every step of
// both ways (known destination / suggest), the answers told back with «تعديل», the
// flight cards (one test flight, two sellers), «هل أتممت حجز الطيران؟», «أكمل رحلتك»,
// at 360/390 ar, 390 en, 1280, text ×1 / ×1.3, iPhone + Android app UAs.
// Fails on sideways scroll, past-the-edge, cut text, page/console errors, a step out of order.
import { chromium } from "playwright-core";
const BASE = process.argv[2] || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SfrtnaApp/iOS";
const AND = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 SfrtnaApp/Android";
const runs = [
  { w: 360, loc: "ar", zoom: 1 }, { w: 360, loc: "ar", zoom: 1.3 }, { w: 390, loc: "ar", zoom: 1 },
  { w: 390, loc: "en", zoom: 1 }, { w: 1280, loc: "ar", zoom: 1 }, { w: 390, loc: "ar", zoom: 1, ua: IOS, tag: "ios" },
  { w: 360, loc: "ar", zoom: 1.15, ua: AND, tag: "android" },
];
const problems = [];
let audits = 0;
async function audit(p, where) {
  audits++;
  const r = await p.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = { sideways: document.documentElement.scrollWidth > vw + 1, past: [], cut: [], small: [] };
    for (const el of document.querySelectorAll("main *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (el.closest("[data-c2-flight-feed]") || el.matches("[data-c2-flight-feed]")) continue;
      let sc = el.parentElement, inScroller = false;
      while (sc) { const o = getComputedStyle(sc).overflowX; if (o === "auto" || o === "scroll") { inScroller = true; break; } sc = sc.parentElement; }
      if (!inScroller && (b.right > vw + 1 || b.left < -1) && cs.position !== "fixed" && !el.closest(".sr-only")) out.past.push(`${el.tagName}.${String(el.className).slice(0, 40)} ${Math.round(b.left)}–${Math.round(b.right)}`);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (text && el.scrollWidth > el.clientWidth + 2 && (cs.overflowX === "hidden" || cs.textOverflow === "ellipsis") && !el.closest("[data-c2-list]") && !el.closest(".sr-only") && !el.classList.contains("sr-only")) out.cut.push(`${el.tagName} «${el.textContent.trim().slice(0, 30)}»`);
      if (el.closest("[data-c2-thread]") && (el.matches("[data-c2-ask] button, [data-c2-flight-cards] a, [data-c2-flight-cards] button, [data-c2-continue] button")) && b.height < 40) out.small.push(`${el.tagName} «${el.textContent.trim().slice(0, 20)}» ${Math.round(b.height)}px`);
    }
    return out;
  });
  if (r.sideways) problems.push(`${where}: page scrolls sideways`);
  if (r.past.length) problems.push(`${where}: past the edge: ${r.past.slice(0, 3).join(" | ")}`);
  if (r.cut.length) problems.push(`${where}: cut text: ${r.cut.slice(0, 3).join(" | ")}`);
  if (r.small.length) problems.push(`${where}: small taps: ${r.small.slice(0, 3).join(" | ")}`);
}
const ask = (p) => p.locator("[data-c2-turn]").last().locator("[data-c2-ask]");
const tap = async (loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: "center" })); await loc.click(); };
async function pickAirport(p, box, code) {
  await tap(box);
  await box.fill(code);
  await p.waitForTimeout(700);
  await p.locator(`button:has(span:text-is("${code}"))`).first().click({ timeout: 10_000 });
  await p.waitForTimeout(200);
}
/** Answers each step as a traveller and audits it; returns the steps in the order asked. */
async function walk(p, tag, { budget = "" } = {}) {
  const asked = [];
  for (let n = 0; n < 12; n++) {
    await p.waitForTimeout(400);
    if (!(await ask(p).count())) return asked;
    const a = ask(p).first();
    const slot = await a.getAttribute("data-c2-ask");
    asked.push(slot);
    if (await a.locator("[data-c2-route-pair]").count()) {
      const boxes = a.locator("[data-c2-route-pair] input");
      await pickAirport(p, boxes.nth(0), "RUH");
      await pickAirport(p, boxes.nth(1), "IST");
      await audit(p, `${tag} ${slot}`);
      await tap(a.locator("[data-companion-next]"));
    } else if (slot === "origin") {
      await pickAirport(p, a.locator("input").first(), "RUH");
      await audit(p, `${tag} ${slot}`);
    } else if (slot === "dates") {
      const dialog = p.locator("[role=dialog]").last();
      for (const [i, d] of [[0, 10], [1, 15]]) {
        if (!(await dialog.isVisible().catch(() => false))) { const o = a.locator("button[aria-expanded]"); if ((await o.count()) <= i) break; await tap(o.nth(i)); }
        // Next month first: at the end of a month too few days are left in this one.
        if (i === 0) await dialog.locator('button[aria-label="الشهر التالي"], button[aria-label="Next month"]').first().click();
        await p.waitForTimeout(250);
        await dialog.locator("button[aria-label]:not([disabled]):visible").nth(d).click();
        await p.waitForTimeout(250);
      }
      await audit(p, `${tag} ${slot}`);
      await tap(a.locator("[data-companion-next]"));
    } else if (slot === "budget" && budget) {
      await a.locator("input").first().fill(budget);
      await audit(p, `${tag} ${slot}`);
      await tap(a.locator("[data-companion-next]"));
    } else {
      await audit(p, `${tag} ${slot}`);
      if (await a.locator("[data-companion-skip]").count()) await tap(a.locator("[data-companion-skip]"));
      else await tap(a.locator("[data-companion-next]"));
    }
  }
  throw new Error(`still asking after ${asked.join(", ")}`);
}
const leg = (dep, arr) => ({ depTime: "08:05", depCode: dep, arrTime: "12:40", arrCode: arr, plusDays: 0, depDay: "الخميس 14 يناير", duration: "4س 35د", stops: [{ city: "الدوحة" }] });
const FLIGHT = { id: "t1", price: 1487, avgMinutes: 275, airlines: ["Turkish Airlines", "Qatar Airways"], logos: [], legs: [leg("RUH", "IST"), leg("IST", "RUH")], sellers: [{ name: "Kiwi.com", price: 1487, href: "/api/go/tp?b=kiwi" }, { name: "Trip.com", price: 1560, href: "/api/go/trip" }] };
async function feedOne(p) {
  const handle = await p.locator("[data-c2-flight-feed]").last().elementHandle();
  const inner = await handle.contentFrame();
  await inner.waitForFunction(() => document.documentElement.classList.contains("embed-feed"), null, { timeout: 60_000 });
  // Only the test list reaches the conversation (the page's own, empty here, would replace it).
  await inner.evaluate(() => {
    const real = parent.postMessage.bind(parent);
    parent.postMessage = (m, o) => (m?.src === "sfr-flights" && !m.test ? undefined : real(m, o));
  });
  await inner.evaluate((f) => parent.postMessage({ test: true, src: "sfr-flights", kind: "list", searching: false, done: true, filtering: false, total: 1, currency: "SAR", budget: 0, travelers: 2, fits: [f], fitsCount: 1, best: f.id, cheapest: f.id, fastest: f.id, overCount: 0, overFrom: null }, location.origin), FLIGHT);
  await p.locator('[data-c2-fc-prices="t1"]').waitFor({ timeout: 10_000 });
}
for (const run of runs) {
  const ctx = await browser.newContext({ locale: run.loc === "ar" ? "ar-SA" : "en-US", viewport: { width: run.w, height: 844 }, ...(run.ua ? { userAgent: run.ua } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem("sfr-tips-v1", JSON.stringify(["home","results","hotels","city","discover","trip"])); localStorage.setItem("sfrtna-consent-v1", "denied"); localStorage.setItem("sfr-welcome-v1", "1"); } catch {} });
  await ctx.route("**/api/go/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>partner</p>" }));
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/hydrat|Failed to load resource|net::ERR/i.test(m.text()) && errs.push(m.text().slice(0, 160)));
  // No live price is spent: the partner's search and the fallbacks are cut off; the suggestion list is one test place.
  await Promise.all(["**/api/flight-fallback*", "**/api/agoda-hotels*", "**/api/companion/agent*", "**/api/travelpayouts*", "**/tpwgt.com/**", "**/tp.media/**"].map((u) => p.route(u, (r) => r.abort())));
  const sugFlight = { id: "x", airline: "Test", airlineCode: "XX", origin: "RUH", destination: "IST", departTime: "2027-01-14T08:00", arriveTime: "2027-01-14T12:00", durationMinutes: 240, stops: 0, price: 1500, currency: "SAR", isMock: false, bookingHint: "", layoverCity: null, layoverDurationMinutes: null, baggageIncluded: true };
  const one = { place: { countryCode: "TR", citySlug: "istanbul", cityNameEn: "Istanbul" }, destinationCode: "IST", destinationNameAr: "إسطنبول", destinationNameEn: "Istanbul", emoji: "🇹🇷", flight: sugFlight, nights: 5, totalPrice: 1500, currency: "SAR", withinBudget: true, remainingBudget: 4500, continent: "europe", categories: [] };
  await p.route("**/api/discover", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "single", suggestions: [one] }) }));
  const tag = `${run.w} ${run.loc} ×${run.zoom}${run.tag ? " " + run.tag : ""}`;
  const zoom = () => p.addStyleTag({ content: `html{font-size:${16 * run.zoom}px !important}` });
  try {
    await p.goto(`${BASE}/${run.loc}/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sfr-companion2:")).forEach((k) => localStorage.removeItem(k)));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
    await zoom();
    await audit(p, `${tag} start`);
    // 1 · known destination
    await tap(p.locator('[data-c2-welcome] [data-intent="flights"]'));
    await audit(p, `${tag} trip type`);
    await tap(p.locator('[data-entry-choice="roundtrip"]'));
    await audit(p, `${tag} known/suggest`);
    await tap(p.locator('[data-entry-choice="known"]'));
    const known = await walk(p, `${tag} known`);
    if (known.join(",") !== "origin,dates,travelers,budget,flightPrefs") problems.push(`${tag}: known order ${known.join(" → ")}`);
    await p.locator("[data-c2-flight-cards]").waitFor({ timeout: 15_000 });
    await audit(p, `${tag} searching`);
    await feedOne(p);
    await tap(p.locator('[data-c2-fc-prices="t1"]'));
    await audit(p, `${tag} flight cards + all prices`);
    const before = p.url();
    const [popup] = await Promise.all([ctx.waitForEvent("page", { timeout: 10_000 }), tap(p.locator('[data-c2-fc-sellers="t1"] a').first())]);
    await popup.close();
    if (p.url() !== before) problems.push(`${tag}: «احجز» moved the tab`);
    // He comes back a little later: the question, once.
    await p.evaluate(() => {
      const key = `sfr-companion2:${new URLSearchParams(location.search).get("c")}`;
      const kept = JSON.parse(localStorage.getItem(key));
      kept.conv.exit.at = Date.now() - 10_000;
      localStorage.setItem(key, JSON.stringify(kept));
    });
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator("[data-c2-booked-ask]").waitFor({ timeout: 20_000 });
    await zoom();
    await audit(p, `${tag} booked ask`);
    await tap(p.locator('[data-c2-booked="yes"]'));
    await p.locator("[data-c2-continue]").waitFor({ timeout: 5_000 });
    await audit(p, `${tag} continue your trip`);
    // 2 · suggest, in a new trip
    await tap(p.locator('[data-c2-action="new"]'));
    await tap(p.locator("[data-c2-new-yes]"));
    await p.locator("[data-c2-welcome]").waitFor({ timeout: 10_000 });
    await tap(p.locator('[data-c2-welcome] [data-intent="flights"]'));
    await tap(p.locator('[data-entry-choice="roundtrip"]'));
    await tap(p.locator('[data-entry-choice="suggest"]'));
    const sug = await walk(p, `${tag} suggest`, { budget: "6000" });
    if (sug.join(",") !== "origin,dates,travelers,budget,suggestPrefs") problems.push(`${tag}: suggest order ${sug.join(" → ")}`);
    await p.locator('[data-choose-destination="IST"]').first().waitFor({ timeout: 30_000 });
    await audit(p, `${tag} suggestions`);
    await tap(p.locator('[data-choose-destination="IST"]').first());
    await p.locator("[data-c2-flight-cards]").last().waitFor({ timeout: 15_000 });
    await audit(p, `${tag} chosen → flights`);
  } catch (e) {
    problems.push(`${tag}: walk stopped: ${String(e.message).split("\n")[0].slice(0, 200)}`);
    await p.screenshot({ path: `flight-stop-${run.tag || run.w}-${run.loc}.png` }).catch(() => {});
  }
  if (errs.length) problems.push(`${tag}: errors: ${errs.slice(0, 2).join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(`${runs.length} runs, ${audits} screens audited`);
console.log(problems.length ? problems.join("\n") : "0 problems");
