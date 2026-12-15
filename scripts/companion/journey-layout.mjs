// Run from a folder where playwright-core is installed (copy this file there): node journey-layout.mjs http://localhost:3000 — uses the local Chrome; not part of npm run check.
// Layout gate for the companion journey (15 Dec): start screen, flights hand-off,
// hotels list in the chat, destinations browse, «حجزت؟» + next + finished, at
// 360/390/1280, ar + en, text ×1 / ×1.3, iPhone + Android app UAs.
// Fails on sideways scroll, past-the-edge, cut text, page/console errors.
import { chromium } from "playwright-core";
const BASE = process.argv[2] || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SfrtnaApp/iOS";
const AND = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 SfrtnaApp/Android";
const runs = [
  { w: 360, loc: "ar", zoom: 1 }, { w: 360, loc: "ar", zoom: 1.3 }, { w: 390, loc: "ar", zoom: 1 },
  { w: 390, loc: "en", zoom: 1 }, { w: 1280, loc: "en", zoom: 1 }, { w: 390, loc: "ar", zoom: 1, ua: IOS, tag: "ios" },
  { w: 360, loc: "ar", zoom: 1.15, ua: AND, tag: "android" },
];
const problems = [];
/** As a traveller: bring the control to the middle of the screen, then tap it. */
const tap = async (loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: "center" })); await loc.click(); };
let audits = 0;
async function audit(p, where) {
  audits++;
  const r = await p.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = { sideways: document.documentElement.scrollWidth > vw + 1, past: [], cut: [] };
    for (const el of document.querySelectorAll("main *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      let sc = el.parentElement, inScroller = false;
      while (sc) { const o = getComputedStyle(sc).overflowX; if (o === "auto" || o === "scroll") { inScroller = true; break; } sc = sc.parentElement; }
      if (!inScroller && (b.right > vw + 1 || b.left < -1) && cs.position !== "fixed" && !el.closest(".sr-only")) out.past.push(`${el.tagName}.${String(el.className).slice(0, 40)} ${Math.round(b.left)}–${Math.round(b.right)}`);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (text && el.scrollWidth > el.clientWidth + 2 && (cs.overflowX === "hidden" || cs.textOverflow === "ellipsis") && !el.closest("[data-c2-list]") && !el.closest(".sr-only") && !el.classList.contains("sr-only")) out.cut.push(`${el.tagName} «${el.textContent.trim().slice(0, 30)}»`);
    }
    return out;
  });
  if (r.sideways) problems.push(`${where}: page scrolls sideways`);
  if (r.past.length) problems.push(`${where}: past the edge: ${r.past.slice(0, 3).join(" | ")}`);
  if (r.cut.length) problems.push(`${where}: cut text: ${r.cut.slice(0, 3).join(" | ")}`);
}
for (const run of runs) {
  const ctx = await browser.newContext({ locale: run.loc === "ar" ? "ar-SA" : "en-US", viewport: { width: run.w, height: 844 }, ...(run.ua ? { userAgent: run.ua } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem("sfr-tips-v1", JSON.stringify(["home","results","hotels","city","discover","trip"])); localStorage.setItem("sfrtna-consent-v1", "denied"); localStorage.setItem("sfr-welcome-v1", "1"); } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/hydrat|Failed to load resource|net::ERR/i.test(m.text()) && errs.push(m.text().slice(0, 160)));
  await Promise.all(["**/api/flight-fallback*", "**/api/agoda-hotels*", "**/api/companion/agent*"].map((u) => p.route(u, (r) => r.abort())));
  const tag = `${run.w} ${run.loc} ×${run.zoom}${run.tag ? " " + run.tag : ""}`;
  const zoom = () => p.addStyleTag({ content: `html{font-size:${16 * run.zoom}px !important}` });
  try {
    await p.goto(`${BASE}/${run.loc}/companion?v=2`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sfr-companion2:")).forEach((k) => localStorage.removeItem(k)));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator("[data-c2-welcome]").waitFor({ timeout: 30_000 });
    await zoom();
    await audit(p, `${tag} start`);
    // destinations browse → make it the trip
    await p.locator('[data-c2-welcome] [data-intent="destinations"]').click();
    await p.locator('[data-c2-continent="asia"]').click();
    await p.locator('[data-c2-country="TR"]').click();
    await p.locator('[data-c2-city="istanbul"]').click();
    await audit(p, `${tag} destinations`);
    await p.locator("[data-c2-make-trip]").click();
    await p.locator("[data-next-trip]").first().waitFor({ timeout: 10_000 });
    await audit(p, `${tag} next for the trip`);
    // hotels in that city: the list in the conversation
    await p.locator('[data-next-trip="hotels"]').click();
    await p.locator('[data-entry-choice="city"]').click();
    for (let n = 0; n < 8 && (await p.locator("[data-c2-turn]").last().locator("[data-c2-ask]").count()); n++) {
      const ask = p.locator("[data-c2-turn]").last().locator("[data-c2-ask]").first();
      const slot = await ask.getAttribute("data-c2-ask");
      if (slot === "dates") {
        const dialog = p.locator("[role=dialog]").last();
        for (const [i, d] of [[0, 10], [1, 15]]) {
          if (!(await dialog.isVisible().catch(() => false))) { const o = ask.locator("button[aria-expanded]"); if ((await o.count()) <= i) break; await tap(o.nth(i)); }
          await dialog.locator("button[aria-label]:not([disabled])").nth(d).click();
          await p.waitForTimeout(250);
        }
        await audit(p, `${tag} dates asked`);
        await tap(ask.locator("[data-companion-next]"));
      } else if (await ask.locator("[data-companion-skip]").count()) await tap(ask.locator("[data-companion-skip]"));
      else await tap(ask.locator("[data-companion-next]"));
      await p.waitForTimeout(400);
    }
    await p.locator('[data-c2-list="hotels"]').waitFor({ timeout: 20_000 });
    await p.waitForTimeout(1200);
    await audit(p, `${tag} hotels list`);
    // back from a hotel → «حجزت؟»
    await p.evaluate(() => {
      const id = new URLSearchParams(location.search).get("c");
      const key = `sfr-companion2:${id}`;
      const kept = JSON.parse(localStorage.getItem(key));
      kept.conv.exit = { i: "hotels", at: Date.now() - 10_000, label: "Swissôtel The Bosphorus Istanbul Hotel & Residences", h: "/ar/hotel-results?cmp=1" };
      localStorage.setItem(key, JSON.stringify(kept));
    });
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator("[data-c2-booked-ask]").waitFor({ timeout: 20_000 });
    await zoom();
    await audit(p, `${tag} booked ask`);
    await p.locator('[data-c2-booked="yes"]').click();
    await p.locator("[data-c2-next-all]").click();
    await audit(p, `${tag} next + all services`);
    await p.locator("[data-c2-finish]").click();
    await p.keyboard.press("Escape");
    await p.locator("[data-c2-reopen]").waitFor({ timeout: 5_000 });
    await audit(p, `${tag} finished`);
  } catch (e) {
    problems.push(`${tag}: walk stopped: ${String(e.message).split("\n").filter((l) => /intercept|subtree|retrying/i.test(l)).slice(0,3).join(" / ")}`); await p.screenshot({ path: `stop-${run.tag||run.w}.png` }).catch(()=>{});
  }
  if (errs.length) problems.push(`${tag}: errors: ${errs.slice(0, 2).join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(`${runs.length} runs, ${audits} screens audited`);
console.log(problems.length ? problems.join("\n") : "0 problems");
