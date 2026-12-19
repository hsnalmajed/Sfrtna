// Live check of sfrtna.com: the searches a visitor makes, asked the way the
// pages ask them. Runs on GitHub Actions after every deploy and every six
// hours (.github/workflows/smoke.yml); a failure emails the repository owner.
//
//   node scripts/smoke.mjs [https://sfrtna.com]
//
// Written after 7 Oct 2026, when «اقترح لي وجهة» and multi-city answered
// "no results" for every visitor because the API guard refused their
// requests — a whole feature down, and nothing told anyone.

// sfrtna.com itself sits behind Cloudflare's bot protection, which turns
// away a data-centre machine like GitHub's. The check therefore talks to the
// same Worker at its workers.dev address, proving who it is with the
// SMOKE_TOKEN secret (edge-worker.js sends anyone without it to sfrtna.com).
const BASE = (process.argv[2] || "https://sfrtna.almajedhsn.workers.dev").replace(/\/$/, "");
const TOKEN = process.env.SMOKE_TOKEN || "";
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36 SfrtnaSmoke/1";

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const depart = day(45);
const back = day(52);

/** Headers a page of ours sends with its own fetch(). */
const fromPage = (path) => ({
  "User-Agent": UA,
  "x-sfrtna-smoke": TOKEN,
  Origin: BASE,
  Referer: `${BASE}${path}`,
  "Sec-Fetch-Site": "same-origin",
  "Sec-Fetch-Mode": "cors",
  Accept: "application/json",
});

const failures = [];
const passes = [];

async function check(name, fn) {
  const t = Date.now();
  try {
    const note = await fn();
    passes.push(`✓ ${name} (${Date.now() - t} ms)${note ? ` — ${note}` : ""}`);
  } catch (err) {
    failures.push(`✗ ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function api(path, { method = "GET", body, page = "/ar" } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...fromPage(page), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 120)}`);
  return json;
}

async function page(path, mustNotContain = []) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "User-Agent": UA, Accept: "text/html", "x-sfrtna-smoke": TOKEN },
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  const html = await res.text();
  if (res.status !== 200) throw new Error(`${path} → ${res.status}`);
  for (const bad of mustNotContain) if (html.includes(bad)) throw new Error(`${path} shows «${bad}»`);
  return `${Math.round(html.length / 1024)} KB`;
}

const discoverBody = (extra) => ({
  origin: "RUH",
  tripType: "flight",
  budgetTotal: 20000,
  currency: "SAR",
  departDate: depart,
  returnDate: back,
  nights: 7,
  adults: 2,
  childrenAges: [],
  infants: 0,
  multiDestination: false,
  stops: 2,
  oneWayOnly: false,
  ...extra,
});

await check("home page", () => page("/ar"));
await check("destinations page", () => page("/ar/attractions"));
await check("country page (Türkiye)", () => page("/ar/attractions/TR"));
await check("city page (London) has its places", () => page("/ar/attractions/GB/london", ["تعذّر جلب أماكن"]));
await check("seasons page", () => page("/ar/seasons"));
await check("visa page", () => page("/ar/visa"));

// The budget is a ceiling (owner, 8 Dec 2026): every answer is priced and
// within it, and the unpriced list is gone. Checks spend nothing (fares from
// the cache only), so how many places come back is not checked here — the
// rule every one of them must keep is.
function strictSingles(j, budget, what) {
  if (j?.mode !== "single" || !Array.isArray(j.suggestions)) throw new Error(`${what}: no answer (mode=${j?.mode})`);
  if ("unpriced" in j) throw new Error(`${what}: an unpriced list came back`);
  const bad = j.suggestions.filter((s) => !(s.totalPrice > 0 && s.totalPrice <= budget));
  if (bad.length) throw new Error(`${what}: ${bad.length} over the budget or unpriced (${bad[0].destinationCode} ${bad[0].totalPrice})`);
  return `${j.suggestions.length} within ${budget}`;
}
await check("suggest a destination — round trip", async () => {
  const b = discoverBody();
  return strictSingles(await api("/api/discover", { method: "POST", body: b, page: "/ar/discover-results" }), b.budgetTotal, "round trip");
});
await check("suggest a destination — one way", async () => {
  const b = discoverBody({ returnDate: "", oneWayOnly: true });
  return strictSingles(await api("/api/discover", { method: "POST", body: b, page: "/ar/discover-results" }), b.budgetTotal, "one way");
});
await check("suggest a destination — flight + hotel", async () => {
  const b = discoverBody({ tripType: "both" });
  return strictSingles(await api("/api/discover", { method: "POST", body: b, page: "/ar/discover-results" }), b.budgetTotal, "flight + hotel");
});
await check("suggest a route (several countries)", async () => {
  const b = discoverBody({ multiDestination: true });
  const j = await api("/api/discover", { method: "POST", body: b, page: "/ar/discover-results" });
  if (j?.mode !== "routes" || !Array.isArray(j.routes)) throw new Error("no routes answer");
  const bad = j.routes.filter((r) => r.partlyPriced || !(r.totalPrice > 0 && r.totalPrice <= b.budgetTotal));
  if (bad.length) throw new Error(`${bad.length} routes over the budget or partly priced`);
  return `${j.routes.length} routes within ${b.budgetTotal}`;
});
await check("multi-city flights", async () => {
  const j = await api("/api/multicity", {
    method: "POST",
    page: "/ar/multicity-results",
    body: {
      legs: [
        { origin: "RUH", destination: "IST", date: depart },
        { origin: "IST", destination: "CDG", date: day(49) },
        { origin: "CDG", destination: "RUH", date: back },
      ],
      adults: 2,
      childrenAges: [],
      infants: 0,
      budgetTotal: 20000,
      currency: "SAR",
    },
  });
  if (!Array.isArray(j?.legs) || j.legs.length !== 3) throw new Error("legs missing");
  return "3 legs";
});
await check("calendar fares", () => api(`/api/day-fares?origin=RUH&destination=IST&month=${depart.slice(0, 7)}&currency=SAR`).then(() => ""));
await check("exchange rate", async () => {
  const j = await api("/api/rates?from=SAR&to=TRY");
  if (!(j?.rate > 0)) throw new Error("no rate");
  return `1 SAR = ${j.rate.toFixed(2)} TRY`;
});
await check("hotel name suggestions", async () => {
  const j = await api("/api/hotel-suggest?q=hilton", { page: "/ar" });
  if (!j?.items?.length) throw new Error("no hotel names");
  return `${j.items.length} names`;
});
await check("country places", async () => {
  const j = await api("/api/country-places?code=TR&locale=ar", { page: "/ar/attractions/TR" });
  if (!j?.places?.length) throw new Error("no places");
  return `${j.places.length} places`;
});

await check("account page", () => page("/ar/account"));
await check("accounts: signed-out answer", async () => {
  const j = await api("/api/auth/me", { page: "/ar/account" });
  if (!j || j.user !== null || !j.methods) throw new Error("unexpected answer");
  return `google ${j.methods.google ? "on" : "off"}, email ${j.methods.email ? "on" : "off"}`;
});
await check("accounts: saved plans need sign-in", async () => {
  const res = await fetch(`${BASE}/api/plans`, { headers: fromPage("/ar/account") });
  if (res.status !== 401) throw new Error(`expected 401, got ${res.status}`);
});

// Search Console (22 Oct 2026): every indexable page names its own canonical,
// and an address that does not exist answers a real 404 — not a 200 page
// that says "not found" (Soft 404) and not a copy of another page.
async function status(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "User-Agent": UA, Accept: "text/html", "x-sfrtna-smoke": TOKEN },
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  return { status: res.status, html: await res.text() };
}
for (const [path, canonical] of [
  ["/ar", "https://sfrtna.com/ar"],
  ["/ar?from=RUH&to=IST", "https://sfrtna.com/ar"],
  ["/en/visa/TR", "https://sfrtna.com/en/visa/TR"],
  ["/ar/maps/TR", "https://sfrtna.com/ar/maps/TR"],
  ["/ar/attractions/TR/istanbul", "https://sfrtna.com/ar/attractions/TR/istanbul"],
]) {
  await check(`seo: canonical of ${path}`, async () => {
    const r = await status(path);
    if (r.status !== 200) throw new Error(`status ${r.status}`);
    if (!r.html.includes(`<link rel="canonical" href="${canonical}"`)) throw new Error(`no canonical ${canonical}`);
  });
}
for (const path of ["/ar/attractions/TR/no-such-city", "/ar/visa/XX", "/en/maps/XX", "/fr/visa", "/ar/methodology/travel-seasons"]) {
  await check(`seo: ${path} is a real 404`, async () => {
    const r = await status(path);
    if (r.status !== 404) throw new Error(`expected 404, got ${r.status}`);
  });
}

// The protection must still hold.
// ── Partner links: every way out still carries our tag (owner, 23 Oct:
// "a page that tells me whether each partner link still works") ─────────
async function goLocation(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "User-Agent": UA, "x-sfrtna-smoke": TOKEN },
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  const loc = res.headers.get("location") || "";
  if (res.status < 300 || res.status > 399 || !loc) throw new Error(`${path} → ${res.status}, no redirect`);
  return loc;
}
for (const [name, path, mark] of [
  ["GetYourGuide", "/api/go/gyg?q=Hagia%20Sophia%20Istanbul", /partner_id=/],
  ["Klook (direct)", "/api/go/klook?q=Hagia%20Sophia", /^https:\/\/www\.klook\.com\/[^#]*[?&]aid=145685(&|$)/],
  ["Klook (Travelpayouts fallback)", "/api/go/tp?b=klook&q=Hagia%20Sophia", /tp\.media|tp\.st|marker=|aff_pid=/],
  ["Kiwi.com flights", "/api/go/tp?b=kiwi&from=DMM&to=JED&d=2027-01-14&r=2027-01-21&a=2&c=1&i=0&cur=SAR&l=ar", /kiwi\.com|tp\.media|tp\.st/],
  ["Tiqets", "/api/go/tp?b=tiqets&q=Hagia%20Sophia", /tp\.media|tp\.st|marker=|partner=/],
  ["Airalo", "/api/go/tp?b=airalo&c=TR", /tp\.media|tp\.st|marker=|irclickid=/],
  // One plan and one tour: the link must keep its own page (the price the traveller saw).
  ["Airalo plan", "/api/go/tp?b=airalo&c=TR&e=merhaba-30days-10gb", /(tp\.media|tp\.st|marker=).*merhaba-30days-10gb/],
  ["WeGoTrip tour", "/api/go/tp?b=wegotrip&g=paris-d2988507/paris-a-time-travelers-walk-from-louvre-to-boulevards-p12486", /(tp\.media|tp\.st|marker=).*p12486/],
  ["Expedia", `/api/go/expedia?landing=${encodeURIComponent("https://www.expedia.com/Hotel-Search?destination=Istanbul")}`, /camref=/],
  ["Trip.com", `/api/go/trip?s=hotels&landing=${encodeURIComponent("https://www.trip.com/hotels/list?keyword=Istanbul")}`, /Allianceid=11517619&SID=337178549/],
  ["Agoda", `/api/go/agoda?landing=${encodeURIComponent("https://www.agoda.com/search?textToSearch=Istanbul")}`, /cid=1976542/],
  // The links our pages write (address base64url in l=, so LinkSwap can't rewrite them).
  ["Agoda (l=)", `/api/go/agoda?l=${Buffer.from("https://www.agoda.com/search?textToSearch=Istanbul").toString("base64url")}`, /cid=1976542/],
  ["Trip.com (l=)", `/api/go/trip?s=hotels&l=${Buffer.from("https://www.trip.com/hotels/list?keyword=Istanbul").toString("base64url")}`, /Allianceid=11517619&SID=337178549/],
]) {
  await check(`partner link: ${name} carries our tag`, async () => {
    const loc = await goLocation(path);
    if (!mark.test(loc)) throw new Error(`${name} link left without our tag: ${new URL(loc).hostname}`);
    return new URL(loc).hostname;
  });
}

// Every page brand of /api/go/tp (eSIM, transfers, cars, luggage, activities,
// compensation): one check each, on a place we hold a checked page for (or
// the partner's home). /api/go/tp falls back to the plain partner URL when the
// Travelpayouts link API fails — that must show up here as a red check.
{
  const { readFileSync } = await import("node:fs");
  const pages = JSON.parse(readFileSync(new URL("../src/data/partnerPages.json", import.meta.url), "utf8"));
  const brands = [
    "airalo", "yesim", "saily", "kiwitaxi", "welcomepickups", "intui", "gettransfer",
    "localrent", "getrentacar", "economybookings", "qeeq", "autoeurope",
    "radicalstorage", "gocity", "kkday", "wegotrip", "airhelp",
  ];
  for (const brand of brands) {
    const country = Object.keys(pages.countries).find((c) => pages.countries[c]?.[brand]) || "";
    const city = Object.keys(pages.cities).find((c) => pages.cities[c]?.[brand]) || "";
    // City/country brands with no checked page yet (e.g. gocity) are never
    // offered to a visitor, and the route answers 400 — nothing to check.
    if (["gocity", "radicalstorage", "localrent", "kiwitaxi", "welcomepickups", "airalo"].includes(brand) && !country && !city) continue;
    const path = `/api/go/tp?b=${brand}&c=${encodeURIComponent(country)}&p=${encodeURIComponent(city)}`;
    await check(`partner link: ${brand} (tp) carries our tag`, async () => {
      const loc = await goLocation(path);
      if (!/tp\.media|tp\.st|marker=|travelpayouts/i.test(loc)) {
        throw new Error(`${brand} link left without our tag: ${new URL(loc).hostname}`);
      }
      return new URL(loc).hostname;
    });
  }
}

// The other ways out are not redirects of ours (links built in the page, the
// widget, the browser), so the tag is checked where it is written: a source
// guard per exit, so deleting a tag turns the check red.
{
  const { readFileSync } = await import("node:fs");
  const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const [name, file, mark] of [
    ["Stay22 Allez (hotels, city and named)", "src/lib/affiliateLinks.ts", /STAY22_AID = "sfrtna"/],
    ["Stay22 Allez used for city search", "src/lib/affiliateLinks.ts", /hotelAllezUrl\("booking", \{ \.\.\.city/],
    ["ZenHotels partner_slug", "src/lib/zenhotels.ts", /partner_slug", PARTNER_SLUG/],
    ["Flights widget wl_id", "src/components/FlightMetasearch.tsx", /wl_id=22604/],
    ["Travelpayouts marker", "src/lib/providers/travelpayouts.ts", /TRAVELPAYOUTS_MARKER = "778874"/],
  ]) {
    await check(`partner tag in code: ${name}`, async () => {
      if (!mark.test(src(file))) throw new Error(`${name}: tag not found in ${file}`);
    });
  }
}
// Allez (Stay22) is not a redirect of ours, and calling stay22.com/allez
// from here counted as OUR click at Stay22 every two hours (≈300 in Nov
// 2026, 0 bookings — owner 30 Nov: no check may click a partner). So the
// link is checked where it is written: host, path and our aid in the code.
await check("partner tag in code: Stay22 Allez link shape", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../src/lib/affiliateLinks.ts", import.meta.url), "utf8");
  if (!/new URL\(`https:\/\/www\.stay22\.com\/allez\/\$\{provider\}`\)/.test(s)) throw new Error("Allez URL changed in affiliateLinks.ts");
});

await check("protection: workers.dev without the key goes to sfrtna.com", async () => {
  const res = await fetch(`${BASE}/ar`, { headers: { "User-Agent": UA }, redirect: "manual" });
  if (res.status !== 301 || !(res.headers.get("location") || "").startsWith("https://sfrtna.com/")) {
    throw new Error(`expected 301 to sfrtna.com, got ${res.status}`);
  }
});
await check("protection: API refuses a script", async () => {
  const res = await fetch(`${BASE}/api/rates?from=SAR&to=USD`, { headers: { "User-Agent": UA, "x-sfrtna-smoke": TOKEN } });
  if (res.status !== 403) throw new Error(`expected 403, got ${res.status}`);
});
await check("protection: stored places are not downloadable", async () => {
  const res = await fetch(`${BASE}/data/places/london.json`, { headers: { "User-Agent": UA, "x-sfrtna-smoke": TOKEN } });
  if (res.status !== 404) throw new Error(`expected 404, got ${res.status}`);
});

console.log(passes.join("\n"));
// On GitHub, failures also as annotations (readable without the log).
if (process.env.GITHUB_ACTIONS) {
  const esc = (m) => m.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  for (const f of failures) console.log(`::error title=Site check::${esc(f)}`);
}
if (failures.length) {
  console.error("\n" + failures.join("\n"));
  process.exit(1);
}
console.log(`\nAll ${passes.length} checks passed.`);
