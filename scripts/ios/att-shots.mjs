// Screenshots of the LIVE results page as the iPhone app shows it, once with
// tracking refused and once allowed (owner 2 Dec: «show me what a visitor who
// taps Don't Allow sees»). Read only: opens pages, clicks nothing.
//   SMOKE_TOKEN=… node scripts/ios/att-shots.mjs <base> <outDir> <query>
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const [base = "https://sfrtna.com", out = "att-shots", query = ""] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SfrtnaApp/iOS";
const browser = await chromium.launch();
for (const [name, att] of [["refused", "denied"], ["allowed", "authorized"]]) {
  const ctx = await browser.newContext({
    userAgent: UA,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "ar-SA",
    // As an ordinary visitor (ATT_SHOTS_VISITOR=1): page checks never spend on price sources.
    extraHTTPHeaders: process.env.ATT_SHOTS_VISITOR ? {} : { "x-sfrtna-smoke": process.env.SMOKE_TOKEN || "" },
  });
  // What the app's shell sets at document start (AppDelegate.swift).
  await ctx.addInitScript((v) => {
    try {
      window.__sfrAtt = v;
    } catch {}
  }, att);
  const page = await ctx.newPage();
  await page.goto(`${base}/ar/results?${query}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  // A first visit shows the welcome cards over the page: skip them, as a visitor would.
  await page.waitForTimeout(4_000);
  await page.getByText("تخطي", { exact: true }).first().click({ timeout: 5_000 }).catch(() => {});
  await page.waitForTimeout(35_000);
  await page.getByText("فهمت", { exact: true }).first().click({ timeout: 3_000 }).catch(() => {});
  await page.waitForTimeout(1_000);
  await page.screenshot({ path: `${out}/${name}-top.png` });
  await page.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
  console.log(name, "done");
  await ctx.close();
}
await browser.close();
