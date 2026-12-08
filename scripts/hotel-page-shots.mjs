// The hotel page as a traveller on a phone gets it (audit 8 Dec 2026, critical
// fix 1): the hotel searched by name in Madinah, its card tapped, its page
// with every site's price. 390 px, Arabic. For each hotel: a screenshot of
// the list and of the hotel page (scripts/hotel-shots/), and one SHOT line
// naming the sites the page shows. Spends: these real searches only.
//   BASE=https://sfrtna-staging.almajedhsn.workers.dev SMOKE_TOKEN=… node scripts/hotel-page-shots.mjs
import { appendFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.BASE || "https://sfrtna-staging.almajedhsn.workers.dev").replace(/\/$/, "");
const HOST = new URL(BASE).host;
const TOKEN = process.env.SMOKE_TOKEN || "";
const OUT = "scripts/hotel-shots";
mkdirSync(OUT, { recursive: true });
// Each SHOT line also goes to the screenshots' branch (log.txt).
const say = (line) => {
  console.log(line);
  appendFileSync(`${OUT}/log.txt`, `${line}\n`);
};
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const a = Number(process.env.DAYS_OUT) || 38;
const [checkIn, checkOut] = [day(a), day(a + 3)];
const HOTELS = [
  { key: "lafif", name: "Lafif Hotel Al-Khaldia" },
  { key: "araek", name: "Araek Taiba Hotel" },
  { key: "shaza", name: "Shaza Regency Plaza Al Madinah" },
];
// Sites seen in Google's and Agoda's answers (hotel-supply-probe runs).
const SITES = ["Agoda", "Booking.com", "Expedia", "Hotels.com", "Trip.com", "Wego", "Vio.com", "Etrip.net", "goseek.com", "Bluepillow", "HomeToGo", "Tripening", "klook", "Kiwi.com", "dealbase", "Clicktrip", "Qantas"];

const browser = await chromium.launch();
const context = await browser.newContext({ locale: "ar-SA", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await context.addInitScript(() => {
  try {
    localStorage.setItem("sfr-tips-v1", JSON.stringify(["home", "results", "hotels", "city", "discover", "trip"]));
  } catch {}
});
await context.route("**/*", (route) => {
  const req = route.request();
  if (new URL(req.url()).host !== HOST) return route.continue();
  // The check token opens the staging pages; «spend» lets this one run reach
  // the live price sources (checks read the cache only otherwise).
  return route.continue({ headers: { ...req.headers(), "x-sfrtna-smoke": TOKEN, "x-sfrtna-spend": "1" } });
});

for (const h of HOTELS) {
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  const q = new URLSearchParams({ hmode: "known", hotel: h.name, hotelArea: "Medina, Saudi Arabia", areaLabel: "المدينة المنورة", checkIn, checkOut, adults: "2" });
  const t0 = Date.now();
  try {
    await p.goto(`${BASE}/ar/hotel-results?${q}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    // The searched hotel's card (pinned first): a link to its own page.
    const card = p.locator('a[href*="open=1"]').first();
    await card.waitFor({ state: "visible", timeout: 120_000 });
    const listSecs = Math.round((Date.now() - t0) / 1000);
    // The list redraws while the other sites' prices arrive («نضيف أسعار
    // بقية المواقع…»): a tap then lands on a card being replaced. Wait for
    // it to settle, as a traveller would see it.
    await p.getByText("نضيف أسعار", { exact: false }).first().waitFor({ state: "hidden", timeout: 150_000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const settleSecs = Math.round((Date.now() - t0) / 1000);
    await p.screenshot({ path: `${OUT}/${h.key}-1-list.png` });
    const cardText = (await card.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 160);
    const t1 = Date.now();
    // A finger on the card's text side (price, rating), not the photo: the
    // whole card must open the hotel (owner 8 Dec, problem 7).
    const art = p.locator("article").first();
    await art.scrollIntoViewIfNeeded();
    const box = await art.boundingBox();
    if (!box) throw new Error("no card box");
    await p.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.7);
    await p.waitForURL(/open=1/, { timeout: 30_000, waitUntil: "commit" });
    // Every site's row has a booking link out; wait until the answer settles.
    // The page first shows the list's facts, then asks every site
    // («تحقق الآن من الأسعار في كل المواقع…»): wait for that answer.
    await p.waitForTimeout(1500);
    await p.getByText("تحقق الآن من الأسعار", { exact: false }).first().waitFor({ state: "hidden", timeout: 150_000 }).catch(() => {});
    await p.waitForTimeout(2000);
    const pageSecs = Math.round((Date.now() - t1) / 1000);
    const text = await p.locator("main").innerText().catch(() => "");
    const shown = SITES.filter((s) => text.toLowerCase().includes(s.toLowerCase()));
    const sideways = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    await p.screenshot({ path: `${OUT}/${h.key}-2-page.png` });
    await p.screenshot({ path: `${OUT}/${h.key}-3-page-full.png`, fullPage: true });
    say(`SHOT ${h.name} ${checkIn}→${checkOut}: first card ${listSecs}s, list settled ${settleSecs}s; card «${cardText}»; page ${pageSecs}s; ${shown.length} sites on the page: ${shown.join(", ") || "none"}; sideways ${sideways ? "YES" : "no"}; page errors ${errors.length}${errors.length ? ` (${errors[0]})` : ""}`);
  } catch (e) {
    await p.screenshot({ path: `${OUT}/${h.key}-error.png` }).catch(() => {});
    say(`SHOT ${h.name}: FAILED after ${Math.round((Date.now() - t0) / 1000)}s — ${String(e).split("\n").slice(0, 6).join(" | ").slice(0, 700)} — at ${p.url()}`);
  }
  await p.close();
}
await browser.close();
