// Run from a folder where playwright-core is installed: node services-layout.mjs http://localhost:3000 — uses the local Chrome; not part of npm run check.
// Layout gate for every service of the companion (owner 17 Dec, phases 2–3): each one
// opened from the start screen, every question answered as a traveller (answers told
// back with «تعديل», one card a step), its answer drawn, then «أكمل رحلتك» — at
// 360 ar ×1.3, 390 en, 1280 ar and the iPhone app. Paid price calls are cut off
// (nothing spent): lists may show their empty state, the layout is what is checked.
// Fails on sideways scroll, past-the-edge, cut text, small taps, same-tab links in the
// conversation, page/console errors, a service that never finishes asking.
import { chromium } from "playwright-core";
const BASE = process.argv[2] || "http://localhost:3000";
const ONLY = process.argv[3] ? process.argv[3].split(",") : null;
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SfrtnaApp/iOS";
const runs = process.env.ONE ? [{ w: 390, loc: "ar", zoom: 1 }] : [
  { w: 360, loc: "ar", zoom: 1.3 },
  { w: 390, loc: "en", zoom: 1 },
  { w: 1280, loc: "ar", zoom: 1 },
  { w: 390, loc: "ar", zoom: 1, ua: IOS, tag: "ios" },
];
// [tool, entry answers]
const SERVICES = [
  ["hotels", ["city"]],
  ["hotels", ["named"]],
  ["hotels", ["suggest"]],
  ["combo", ["roundtrip", "known"]],
  ["combo", ["roundtrip", "suggest"]],
  ["plan", []],
  ["suggest", []],
  ["destinations", []],
  ["seasons", []],
  ["budget", []],
  ["activities", []],
  ["services", []],
  ["esim", []],
  ["car", []],
  ["visa", []],
  ["currency", []],
].filter(([t]) => !ONLY || ONLY.includes(t));
const problems = [];
let audits = 0;
async function audit(p, where) {
  audits++;
  const r = await p.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = { sideways: document.documentElement.scrollWidth > vw + 1, past: [], cut: [], small: [], sameTab: [] };
    for (const el of document.querySelectorAll("main *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (el.closest("[data-c2-flight-feed], .leaflet-container")) continue;
      let sc = el.parentElement, inScroller = false;
      while (sc) { const o = getComputedStyle(sc).overflowX; if (o === "auto" || o === "scroll") { inScroller = true; break; } sc = sc.parentElement; }
      if (!inScroller && (b.right > vw + 1 || b.left < -1) && cs.position !== "fixed" && !el.closest(".sr-only")) out.past.push(`${el.tagName}.${String(el.className).slice(0, 40)} ${Math.round(b.left)}–${Math.round(b.right)}`);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (text && el.scrollWidth > el.clientWidth + 2 && (cs.overflowX === "hidden" || cs.textOverflow === "ellipsis") && !el.closest("[data-c2-list]") && !el.closest(".sr-only") && !el.classList.contains("sr-only")) out.cut.push(`${el.tagName} «${el.textContent.trim().slice(0, 30)}»`);
      if (el.matches("[data-c2-ask] button, [data-c2-continue] button, [data-c2-given] button") && b.height < 36) out.small.push(`${el.tagName} «${el.textContent.trim().slice(0, 20)}» ${Math.round(b.height)}px`);
      if (el.matches("[data-c2-thread] a[href]") && !el.closest("[data-c2-list]") && el.getAttribute("target") !== "_blank" && !el.getAttribute("href").startsWith("#")) out.sameTab.push(`«${el.textContent.trim().slice(0, 24)}» ${el.getAttribute("href").slice(0, 40)}`);
    }
    return out;
  });
  if (r.sideways) problems.push(`${where}: page scrolls sideways`);
  if (r.past.length) problems.push(`${where}: past the edge: ${r.past.slice(0, 3).join(" | ")}`);
  if (r.cut.length) problems.push(`${where}: cut text: ${r.cut.slice(0, 3).join(" | ")}`);
  if (r.small.length) problems.push(`${where}: small taps: ${r.small.slice(0, 3).join(" | ")}`);
  if (r.sameTab.length) problems.push(`${where}: same-tab links: ${r.sameTab.slice(0, 3).join(" | ")}`);
}
const ask = (p) => p.locator("[data-c2-turn]").last().locator("[data-c2-ask]");
const tap = async (loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: "center" })); await loc.click({ timeout: 10_000 }); };
async function pickAirport(p, box, code) {
  await tap(box);
  await box.fill(code);
  await p.waitForTimeout(700);
  await p.locator(`button:has(span:text-is("${code}"))`).first().click({ timeout: 10_000 });
  await p.waitForTimeout(200);
}
async function pickOption(p, box, text) {
  await tap(box);
  await box.fill(text);
  await p.locator("[role=option]").first().click({ timeout: 15_000 });
  await p.waitForTimeout(250);
}
const curSlot = async (p) => ((await ask(p).count()) ? ask(p).first().getAttribute("data-c2-ask") : null);
const next = (a) => tap(a.locator("[data-companion-next]"));
/** Every step of the last service, answered as a traveller; audited at each. */
async function walk(p, tag) {
  const asked = [];
  for (let n = 0; n < 16; n++) {
    await p.waitForTimeout(450);
    if (!(await ask(p).count())) return asked;
    const a = ask(p).first();
    const slot = await a.getAttribute("data-c2-ask");
    asked.push(slot);
    await audit(p, `${tag} ${slot}`);
    if (asked.filter((x) => x === slot).length > 2) throw new Error(`asked ${slot} again and again: ${asked.join(", ")}`);
    if (await a.locator("[data-c2-route-pair]").count()) {
      const boxes = a.locator("[data-c2-route-pair] input");
      await pickAirport(p, boxes.nth(0), "RUH");
      await pickAirport(p, boxes.nth(1), "IST");
      await next(a);
    } else if (slot === "origin" || slot === "destination") {
      await pickAirport(p, a.locator("input").first(), slot === "origin" ? "RUH" : "IST");
      if (await a.locator("[data-companion-next]").count()) await next(a);
    } else if (slot === "city" || slot === "cityRef") {
      await pickOption(p, a.locator("input").first(), "إسطنبول");
      if ((await curSlot(p)) === slot && (await a.locator("[data-companion-next]").count())) await next(a);
    } else if (slot === "country") {
      await pickOption(p, a.locator("input").first(), "تركيا");
      if ((await curSlot(p)) === slot && (await a.locator("[data-companion-next]").count())) await next(a);
    } else if (slot === "hotelName") {
      if (await a.locator("[data-companion-skip]").count()) await tap(a.locator("[data-companion-skip]"));
      else {
        await pickOption(p, a.locator("input").first(), "Hilton Istanbul");
        if ((await curSlot(p)) === slot) await next(a);
      }
    } else if (slot === "dates" || slot === "hotelOut") {
      const dialog = p.locator("[role=dialog]").last();
      for (const [i, d] of [[0, 10], [1, 15]]) {
        if (!(await dialog.isVisible().catch(() => false))) { const o = a.locator("button[aria-expanded]"); if ((await o.count()) <= i) break; await tap(o.nth(i)); }
        await dialog.locator("button[aria-label]:not([disabled])").nth(d).click();
        await p.waitForTimeout(250);
      }
      await audit(p, `${tag} ${slot} chosen`);
      await next(a);
    } else if (slot === "budget" || slot === "hotelBudget") {
      if (await a.locator("[data-companion-skip]").count()) await tap(a.locator("[data-companion-skip]"));
      else { await a.locator("input").first().fill("6000"); await next(a); }
    } else if (slot === "money") {
      const amount = a.locator("input[inputmode=numeric], input[inputmode=decimal]").first();
      if (await amount.count()) await amount.fill("100");
      await next(a);
    } else if (await a.locator("[data-companion-skip]").count()) {
      await tap(a.locator("[data-companion-skip]"));
    } else if (await a.locator("[data-chip]").count()) {
      await tap(a.locator("[data-chip]").first());
      if ((await curSlot(p)) === slot && (await a.locator("[data-companion-next]").count())) await next(a);
    } else {
      await next(a);
    }
  }
  throw new Error(`still asking after ${asked.join(", ")}`);
}
for (const run of runs) {
  const ctx = await browser.newContext({ locale: run.loc === "ar" ? "ar-SA" : "en-US", viewport: { width: run.w, height: 844 }, ...(run.ua ? { userAgent: run.ua } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem("sfr-tips-v1", JSON.stringify(["home","results","hotels","city","discover","trip"])); localStorage.setItem("sfrtna-consent-v1", "denied"); localStorage.setItem("sfr-welcome-v1", "1"); } catch {} });
  await ctx.route("**/api/go/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>partner</p>" }));
  // Nothing spent: paid price searches cut off; the suggestion list is one test place.
  for (const u of ["**/api/flight-fallback*", "**/api/hotel-prices*", "**/api/agoda-*", "**/api/budget-estimate*", "**/api/companion/agent*", "**/api/companion/understand*", "**/api/travelpayouts*", "**/tpwgt.com/**", "**/tp.media/**"]) await ctx.route(u, (r) => r.abort());
  const sugFlight = { id: "x", airline: "Test", airlineCode: "XX", origin: "RUH", destination: "IST", departTime: "2027-01-14T08:00", arriveTime: "2027-01-14T12:00", durationMinutes: 240, stops: 0, price: 1500, currency: "SAR", isMock: false, bookingHint: "", layoverCity: null, layoverDurationMinutes: null, baggageIncluded: true };
  const one = { place: { countryCode: "TR", citySlug: "istanbul", cityNameEn: "Istanbul" }, destinationCode: "IST", destinationNameAr: "إسطنبول", destinationNameEn: "Istanbul", emoji: "🇹🇷", flight: sugFlight, nights: 5, totalPrice: 1500, currency: "SAR", withinBudget: true, remainingBudget: 4500, continent: "europe", categories: [] };
  await ctx.route("**/api/discover", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "single", suggestions: [one] }) }));
  const tag0 = `${run.w} ${run.loc} ×${run.zoom}${run.tag ? " " + run.tag : ""}`;
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/hydrat|Failed to load resource|net::ERR|CORS|avsplow|fragment with name/i.test(m.text()) && errs.push(m.text().slice(0, 160)));
  const zoom = () => p.addStyleTag({ content: `html{font-size:${16 * run.zoom}px !important}` });
  for (const [tool, entry] of SERVICES) {
    const tag = `${tag0} ${tool}${entry.length ? "/" + entry.join("+") : ""}`;
    try {
      await p.goto(`${BASE}/${run.loc}/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sfr-companion2:")).forEach((k) => localStorage.removeItem(k)));
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
      await zoom();
      await tap(p.locator(`[data-c2-welcome] [data-intent="${tool}"]`));
      for (const e of entry) await tap(p.locator(`[data-entry-choice="${e}"]`));
      if (tool === "destinations") {
        await tap(p.locator('[data-c2-continent="asia"]'));
        await tap(p.locator('[data-c2-country="TR"]'));
        await tap(p.locator('[data-c2-city="istanbul"]'));
        await audit(p, `${tag} city`);
        await tap(p.locator("[data-c2-make-trip]"));
      } else {
        const asked = await walk(p, tag);
        if (!asked.length && !["esim", "car"].includes(tool)) problems.push(`${tag}: nothing asked`);
        if (["esim", "car"].includes(tool) && (await ask(p).count()) === 0 && (await p.locator("[data-c2-turn]").last().locator("input").count())) {
          await pickOption(p, p.locator("[data-c2-turn]").last().locator("input").first(), "إسطنبول");
        }
      }
      await p.waitForTimeout(2500);
      await audit(p, `${tag} answer`);
      if (await p.locator("[data-c2-continue]").count()) {
        await p.locator("[data-c2-continue]").last().evaluate((e) => e.scrollIntoView({ block: "center" }));
        await audit(p, `${tag} continue`);
      }
      // Kept on a refresh.
      const turns = await p.locator("[data-c2-turn]").count();
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.locator("[data-c2-turn]").nth(Math.max(0, turns - 1)).waitFor({ timeout: 20_000 });
      if ((await p.locator("[data-c2-turn]").count()) !== turns) problems.push(`${tag}: a refresh changed the conversation`);
    } catch (e) {
      problems.push(`${tag}: walk stopped: ${String(e.message).split("\n")[0].slice(0, 220)}`);
      await p.screenshot({ path: `svc-stop-${run.tag || run.w}-${run.loc}-${tool}.png` }).catch(() => {});
    }
  }
  if (errs.length) problems.push(`${tag0}: errors: ${[...new Set(errs)].slice(0, 3).join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(`${runs.length} runs × ${SERVICES.length} services, ${audits} screens audited`);
console.log(problems.length ? problems.join("\n") : "0 problems");
