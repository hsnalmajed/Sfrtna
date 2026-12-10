// The whole hotel journey as a traveller takes it (owner, 10 Dec 2026):
// the city's list → a hotel's page → «اختر الغرفة» → a seller's «احجز».
// For each viewport × language × hotel: a screenshot of every stage
// (scripts/hotel-journey/), and checks that the page holds ONE rating (the
// card's), ONE price summary and every seller once, and that «احجز» leaves
// through our partner link (captured here, never sent to the partner).
//
// Runs against a local build (`npx next start -p 3100`); the page's /api/
// calls go to BASE_API (production by default), as the site's own pages make
// them. Spends: one list + three hotel searches per city (6 h server cache).
//   node scripts/hotel-journey-shots.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.BASE || "http://localhost:3100").replace(/\/$/, "");
const API = (process.env.BASE_API || "https://sfrtna.com").replace(/\/$/, "");
const OUT = process.env.OUT || "scripts/hotel-journey";
mkdirSync(OUT, { recursive: true });
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const A = Number(process.env.DAYS_OUT) || 24;
const [checkIn, checkOut] = [day(A), day(A + 2)];
// Three hotels: two big ones searched by name (their city's list, the hotel
// pinned first — they come with rooms) and the first Madinah hotel that only
// Agoda rates (its page must keep Agoda's figure).
const stay = { checkIn, checkOut, adults: "2", childrenAges: "", rooms: "1" };
const JOURNEYS = [
  { key: "shaza", pick: "first", q: (lang) => ({ hmode: "known", hotel: "Shaza Regency Plaza Al Madinah", label: "Shaza Regency Plaza Al Madinah", hotelArea: "Medina, Saudi Arabia", areaLabel: lang === "ar" ? "المدينة المنورة" : "Madinah", ...stay }) },
  { key: "agoda-madinah", pick: "agoda", q: (lang) => ({ hmode: "discover", city: "Medina", label: lang === "ar" ? "المدينة المنورة" : "Madinah", ...stay }) },
  { key: "rove-dubai", pick: "first", q: (lang) => ({ hmode: "known", hotel: "Rove Downtown", label: "Rove Downtown", hotelArea: "Dubai, United Arab Emirates", areaLabel: lang === "ar" ? "دبي" : "Dubai", ...stay }) },
];
const VIEWS = (process.env.VIEWS || "360-ar,390-ar,1280-ar,390-en,1280-en").split(",").map((v) => {
  const [w, lang] = v.split("-");
  return { w: Number(w), lang };
});

const report = [];
const say = (line) => {
  console.log(line);
  report.push(line);
};

const browser = await chromium.launch();

async function journey(view) {
  const mobile = view.w < 768;
  const context = await browser.newContext({
    locale: view.lang === "ar" ? "ar-SA" : "en-US",
    viewport: { width: view.w, height: mobile ? 800 : 900 },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("sfrtna-consent-v1", "denied");
      localStorage.setItem("sfr-tips-v1", JSON.stringify(["home", "results", "hotels", "city", "discover", "trip"]));
      localStorage.setItem("sfr-companion-on", "0");
    } catch {}
  });
  const exits = [];
  let main = null;
  await context.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    // A seller's «احجز» opens a new tab: its first address is captured and
    // never sent on (no partner or ad click is counted), whatever the site.
    // A new tab's first request comes before its frame exists.
    let fr = null;
    try {
      fr = req.frame();
    } catch {
      fr = null;
    }
    if (req.isNavigationRequest() && main && (!fr || (fr.page() !== main && !fr.parentFrame()))) {
      exits.push(req.url());
      return route.fulfill({ status: 200, contentType: "text/html", body: "<p>exit captured</p>" });
    }
    // Nothing else of a partner's loads either (the list's map frame, pixels).
    if (u.origin !== BASE && /stay22\.com|agoda\.com|booking\.com|expedia|trip\.com|google\.com\.?\w*\/aclk/.test(u.host + u.pathname)) return route.abort();
    // The page's data: production's answers, asked as the site asks them.
    if (u.origin === BASE && u.pathname.startsWith("/api/")) {
      try {
        const res = await route.fetch({
          url: `${API}${u.pathname}${u.search}`,
          headers: { ...req.headers(), "sec-fetch-site": "same-origin", referer: `${API}/${view.lang}/hotel-results`, origin: API },
          timeout: 120_000,
        });
        return route.fulfill({ response: res });
      } catch {
        return route.abort();
      }
    }
    return route.continue();
  });
  const page = await context.newPage();
  main = page;
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));

  for (const city of JOURNEYS) {
    const q = new URLSearchParams(city.q(view.lang));
    await page.goto(`${BASE}/${view.lang}/hotel-results?${q}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("article a[href*='hotel-results']", { timeout: 150_000 });
    // Google's list joins Agoda's in 30–40 s: wait until the cards stop changing.
    await page.waitForFunction(() => !document.body.innerText.includes("نضيف أسعار") && !document.body.innerText.includes("Adding"), null, { timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const tag = `${view.w}-${view.lang}-${city.key}`;
    await page.screenshot({ path: `${OUT}/${tag}-1-list.png` });

    // Each city: its most reviewed Google-rated hotel in view (big hotels come
    // with rooms); Madinah also the first hotel rated by Agoda alone.
    const cards = page.locator("article");
    const picks =
      city.pick === "first"
        ? [0]
        : await cards.evaluateAll((els) => {
            const i = els.slice(0, 80).findIndex((el) => el.querySelector("[data-score-source='agoda']"));
            return [Math.max(0, i)];
          });
    for (const [k, idx] of picks.entries()) {
      const card = cards.nth(idx);
      await card.scrollIntoViewIfNeeded();
      const cardScore = await card.locator("[data-score-source]").first().textContent().catch(() => null);
      const cardSource = await card.locator("[data-score-source]").first().getAttribute("data-score-source").catch(() => null);
      const name = (await card.locator("h3").first().textContent())?.trim();
      const cardPrice = (await card.locator("p.font-display").first().textContent().catch(() => ""))?.replace(/[^\d,]/g, "") ?? "";
      await card.screenshot({ path: `${OUT}/${tag}-h${k + 1}-1-card.png` });
      const href = await card.locator("h3 a").first().getAttribute("href");
      const listUrl = page.url();
      await card.locator("h3 a").first().click();
      await page.waitForSelector("[data-hotel-page]", { timeout: 60_000 });
      // The full answer (every site) replaces the card's facts: wait for it.
      await page.waitForFunction(() => !document.body.innerText.includes("نتحقق") && !document.body.innerText.includes("Checking"), null, { timeout: 120_000 }).catch(() => {});
      await page.waitForTimeout(1200);
      const h = `${tag}-h${k + 1}`;
      await page.screenshot({ path: `${OUT}/${h}-2-hotel.png` });
      const facts = await page.evaluate(() => {
        const scores = [...document.querySelectorAll("[data-hotel-page] [data-score-source]")].map((e) => e.textContent?.trim());
        const sum = document.querySelector("[data-hotel-summary]");
        const bar = document.querySelector("[data-hotel-bar]");
        const rooms = document.querySelectorAll("[data-room]").length;
        const other = [...document.querySelectorAll("[data-other-sites] [data-seller]")].map((e) => e.getAttribute("data-seller"));
        const partnerAbove = [...document.querySelectorAll("[data-hotel-page] a[data-partner]")].filter((a) => {
          const sec = document.getElementById("hotel-rooms");
          return sec && !sec.contains(a);
        }).length;
        return {
          scores,
          summary: (sum && getComputedStyle(sum).display !== "none" ? sum : bar)?.textContent?.replace(/\s+/g, " ").trim().slice(0, 120) ?? "",
          rooms,
          other,
          otherDupes: other.length - new Set(other).size,
          partnerAbove,
          sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });
      const sameScore = !cardScore || facts.scores.every((s) => s === cardScore.trim());
      const pagePrice = facts.summary.match(/([\d,]+)\s*SAR/)?.[1] ?? "";
      say(
        `${h} | ${name} | price card=${cardPrice} page=${pagePrice} same=${cardPrice === pagePrice} | card=${cardSource ?? "none"} "${cardScore?.trim() ?? ""}" | page=${JSON.stringify([...new Set(facts.scores)])} same=${sameScore} | summary="${facts.summary}" | rooms=${facts.rooms} other=${facts.other.length} dupes=${facts.otherDupes} | partner links above rooms=${facts.partnerAbove} | sideways=${facts.sideways} | ${href?.slice(0, 60)}`,
      );

      await page.locator("#hotel-rooms").scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.locator("#hotel-rooms").screenshot({ path: `${OUT}/${h}-3-rooms.png` });

      let exitFrom = "";
      const before = exits.length;
      if (facts.rooms > 0) {
        await page.locator("[data-room] button").first().click();
        await page.waitForSelector("[data-room-booking]", { timeout: 10_000 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${h}-4-room-sellers.png` });
        const sellers = await page.locator("[data-room-booking] [data-seller]").evaluateAll((els) => els.map((e) => e.getAttribute("data-seller")));
        const link = page.locator("[data-room-booking] a[data-partner]").first();
        exitFrom = `room sellers ${sellers.length}: ${sellers.join(", ")}`;
        const [popup] = await Promise.all([context.waitForEvent("page", { timeout: 15_000 }).catch(() => null), link.click()]);
        if (popup) {
          await popup.waitForLoadState().catch(() => {});
          await popup.close().catch(() => {});
        }
        await page.keyboard.press("Escape");
      } else {
        const link = page.locator("#hotel-rooms a[data-partner]").first();
        exitFrom = `hotel sellers ${facts.other.length}`;
        const [popup] = await Promise.all([context.waitForEvent("page", { timeout: 15_000 }).catch(() => null), link.click()]);
        if (popup) {
          await popup.waitForLoadState().catch(() => {});
          await popup.close().catch(() => {});
        }
      }
      const exit = exits.length > before ? exits[before] : "";
      say(`${h} | book: ${exitFrom} → ${exit ? exit.replace(BASE, "").slice(0, 140) : "NO EXIT CAPTURED"}`);
      await page.goto(listUrl, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("article a[href*='hotel-results']", { timeout: 150_000 });
      await page.waitForTimeout(1500);
    }
  }
  if (errors.length) say(`${view.w}-${view.lang} | page errors: ${errors.join(" | ")}`);
  await context.close();
}

for (const v of VIEWS) {
  try {
    await journey(v);
  } catch (e) {
    say(`${v.w}-${v.lang} | FAILED: ${String(e).split("\n")[0].slice(0, 200)}`);
  }
}
await browser.close();
writeFileSync(`${OUT}/report.txt`, report.join("\n") + "\n");
