// The control centre's checks, every 10 minutes (Worker cron) and on the
// owner's «فحص شامل الآن». Owner rule: they cost NOTHING — no paid search
// (DataForSEO hotel prices, Scrapingdog/Skyscanner fares) is ever made here;
// the hourly GitHub monitor (scripts/monitor.mjs) keeps its one real paid
// search a day. Every check below calls either our own pages and routes
// (handed to the Next handler inside this Worker: no network, no bot guard,
// no visitor counted — the counts are sent by browsers only) or a free
// partner endpoint our routes already call for visitors.
//
// Each check returns a short detail on success and throws on failure; an
// empty answer from a price source counts as a failure («returns nothing»).

const TIMEOUT_MS = 25_000;
const SLOW_MS = 12_000;
const UA = "Mozilla/5.0 (compatible; SfrtnaOps/1; +https://sfrtna.com)";

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const qs = (o) => new URLSearchParams(o).toString();

function siteRequest(path, env) {
  return new Request(`https://sfrtna.com${path}`, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/json",
      "sec-fetch-site": "same-origin",
      ...(env?.SMOKE_TOKEN ? { "x-sfrtna-smoke": env.SMOKE_TOKEN } : {}),
    },
  });
}

async function page(deps, path) {
  const res = await deps.handler.fetch(siteRequest(path, deps.env), deps.env, deps.ctx);
  const body = await res.text();
  if (res.status !== 200) throw new Error(`رد الصفحة ${res.status}`);
  if (body.length < 2000 || !/<html/i.test(body)) throw new Error("الصفحة شبه فارغة");
  // A streamed page that calls notFound() keeps status 200 inside the Worker
  // and only carries Next's marker (17 Dec: /ar/attractions/istanbul read
  // «يعمل» while visitors got 404).
  if (body.includes("NEXT_HTTP_ERROR_FALLBACK;404")) throw new Error("الصفحة غير موجودة (404)");
  return `${Math.round(body.length / 1024)} KB`;
}

async function json(deps, path) {
  const res = await deps.handler.fetch(siteRequest(path, deps.env), deps.env, deps.ctx);
  const text = await res.text();
  if (res.status !== 200) throw new Error(`رد الخادم ${res.status}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("الرد ليس بيانات صالحة");
  }
}

// The error-rate check's lines, per 10 minutes: server failures (HTTP 5xx of
// our pages and routes) and errors in visitors' browsers / the apps.
const ERROR_WINDOW_MS = 10 * 60_000;
export const SERVER_ERRORS_MAX = 10;
export const CLIENT_ERRORS_MAX = 30;

/** Counts per source (ops errorCounts) → a detail, or a throw when over a line. */
export function errorRateVerdict(counts) {
  const n = (k) => Number(counts?.[k]) || 0;
  const server = n("api") + n("page");
  const client = n("web") + n("ios") + n("android");
  const detail = `الخادم ${server} · الزوار والتطبيقات ${client} (آخر 10 دقائق)`;
  if (server >= SERVER_ERRORS_MAX) throw new Error(`ارتفاع أخطاء الخادم: ${detail}`);
  if (client >= CLIENT_ERRORS_MAX) throw new Error(`ارتفاع أخطاء الزوار: ${detail}`);
  return detail;
}

/** Every check: id, Arabic name, group (pages | providers | infra), critical, run. */
export function checkList(deps) {
  const stay = { checkIn: day(30), checkOut: day(32), adults: "2" };
  const list = [
    // ── Pages travellers open (web and the apps load the same pages) ──
    { id: "home-ar", name: "الصفحة الرئيسية (عربي)", group: "pages", critical: true, run: () => page(deps, "/ar") },
    { id: "home-en", name: "الصفحة الرئيسية (إنجليزي)", group: "pages", critical: false, run: () => page(deps, "/en") },
    {
      id: "flight-results",
      name: "صفحة نتائج الطيران",
      group: "pages",
      critical: true,
      run: () => page(deps, `/ar/results?${qs({ tripType: "flight", adults: "1", currency: "SAR", origin: "DXB", destination: "IST", departDate: day(45), returnDate: day(52), budget: "0" })}`),
    },
    {
      id: "hotel-results",
      name: "صفحة نتائج الفنادق",
      group: "pages",
      critical: true,
      run: () => page(deps, `/ar/hotel-results?${qs({ hmode: "discover", city: "Istanbul", ...stay, childrenAges: "", infants: "0" })}`),
    },
    { id: "city-page", name: "صفحة المدينة (إسطنبول)", group: "pages", critical: false, run: () => page(deps, "/ar/attractions/TR/istanbul") },
    { id: "companion", name: "رفيق السفر", group: "pages", critical: false, run: () => page(deps, "/ar/companion") },

    // ── Live price sources (free endpoints only) ──
    {
      id: "flight-fares",
      name: "أسعار الطيران (Travelpayouts)",
      group: "providers",
      critical: true,
      run: async () => {
        const j = await json(deps, "/api/health?monitor=1");
        if (!j.flightProbe?.ok) throw new Error(`تعذّر الوصول إلى الشريك${j.flightProbe?.error ? `: ${String(j.flightProbe.error).slice(0, 80)}` : ""}`);
        if (!j.flightProbe.offers) throw new Error("أعاد صفر رحلات (دبي ← إسطنبول)");
        return `${j.flightProbe.offers} رحلة`;
      },
    },
    {
      id: "flight-widget",
      name: "أداة بحث الطيران لدى الشريك",
      group: "providers",
      critical: true,
      run: async () => {
        const res = await fetch("https://tpwgt.com/wl_web/main.js?wl_id=22604", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
        const body = await res.text();
        if (res.status !== 200 || body.length < 1000) throw new Error(`رد الشريك ${res.status}`);
        return "تعمل";
      },
    },
    {
      id: "agoda",
      name: "أسعار الفنادق (Agoda)",
      group: "providers",
      critical: true,
      run: async () => {
        const j = await json(deps, `/api/agoda-hotels?${qs({ city: "dubai", ...stay })}`);
        const hotels = j?.result?.hotels;
        if (!Array.isArray(hotels) || !hotels.length) throw new Error("أعاد صفر فنادق (دبي)");
        if (!j.result.ratesOk) throw new Error("الفنادق ظهرت بلا أسعار حية (تعذّر طلب الأسعار)");
        // perNight: Agoda's live rate per night (null = no room for these dates).
        const priced = hotels.filter((h) => Number(h?.perNight) > 0).length;
        if (!priced) throw new Error(`${hotels.length} فندق وكلها بلا سعر حي`);
        return `${hotels.length} فندق، ${priced} بسعر حي`;
      },
    },
    {
      id: "viator",
      name: "الأنشطة (Viator)",
      group: "providers",
      critical: false,
      run: async () => {
        const j = await json(deps, "/api/viator/offers?city=istanbul&n=3");
        if (!Array.isArray(j?.offers) || !j.offers.length) throw new Error("أعاد صفر أنشطة (إسطنبول)");
        return `${j.offers.length} نشاط`;
      },
    },
    {
      id: "rates",
      name: "تحويل العملات",
      group: "providers",
      critical: false,
      run: async () => {
        const j = await json(deps, "/api/rates?from=USD&to=SAR");
        if (!(Number(j?.rate) > 0)) throw new Error("لا يوجد سعر صرف");
        return `1 USD = ${Number(j.rate).toFixed(3)} SAR`;
      },
    },
    {
      id: "serpapi",
      name: "رصيد SerpApi (احتياط الفنادق والطيران)",
      group: "providers",
      critical: false,
      run: async () => {
        const j = await json(deps, "/api/serp-status");
        if (!j.connected) throw new Error(j.keySet ? "الاتصال بالخدمة مقطوع" : "لا يوجد مفتاح");
        if (j.mayUse === false) throw new Error(`متوقف عن البحث: المتبقي ${j.left} من ${j.perMonth}`);
        return `المتبقي ${j.left} من ${j.perMonth}`;
      },
    },

    // ── Our own storage ──
    {
      id: "accounts-db",
      name: "قاعدة الحسابات والإحصاءات",
      group: "infra",
      critical: true,
      run: async () => {
        const ns = deps.env?.ACCOUNTS;
        if (!ns) throw new Error("الربط غير موجود");
        const rows = await ns.get(ns.idFromName("accounts")).statsDaily("visit", day(-1), day(1));
        if (!Array.isArray(rows)) throw new Error("ردّ غير متوقع");
        return "تعمل";
      },
    },
    {
      // Batch 2: a burst of errors (owner: «error-rate spike → alert»), read
      // from the error log over the last COMPLETE 10 minutes. Two rounds in a
      // row over the line = an alert, like every check.
      id: "error-rate",
      name: "معدل الأخطاء (الخادم والزوار)",
      group: "infra",
      critical: false,
      run: async () => {
        const ns = deps.env?.OPS;
        if (!ns) throw new Error("الربط غير موجود");
        const end = Math.floor(Date.now() / ERROR_WINDOW_MS) * ERROR_WINDOW_MS;
        return errorRateVerdict(await ns.get(ns.idFromName("ops")).errorCounts(end - ERROR_WINDOW_MS, end));
      },
    },
    {
      id: "edge-cache",
      name: "الذاكرة المؤقتة",
      group: "infra",
      critical: false,
      run: async () => {
        const cache = globalThis.caches?.default;
        if (!cache) throw new Error("غير متاحة");
        const req = new Request("https://sfrtna.com/__edge-cache/ops-probe");
        const stamp = String(Date.now());
        await cache.put(req, new Response(stamp, { headers: { "cache-control": "public, max-age=300" } }));
        const back = await cache.match(req);
        if (!back) throw new Error("لم تُحفظ القيمة");
        if ((await back.text()) !== stamp) throw new Error("أعادت قيمة قديمة");
        return "تعمل";
      },
    },
  ];
  if (deps.drill) {
    list.push({
      id: "drill",
      name: "اختبار فشل مفتعل",
      group: "infra",
      critical: true,
      run: async () => {
        throw new Error("فشل مقصود لاختبار التنبيهات (أوقفه من اللوحة)");
      },
    });
  }
  return list;
}

function withTimeout(promise) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`لم يردّ خلال ${TIMEOUT_MS / 1000} ثانية`)), TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Runs every check at once; each gets { id, name, group, critical, ok, ms, detail }. */
export async function runChecks(deps) {
  const list = checkList(deps);
  return Promise.all(
    list.map(async (c) => {
      const start = Date.now();
      try {
        const detail = await withTimeout(Promise.resolve().then(c.run));
        const ms = Date.now() - start;
        return { id: c.id, name: c.name, group: c.group, critical: c.critical, ok: true, ms, detail: `${detail || "تعمل"}${ms > SLOW_MS ? " (بطيء)" : ""}` };
      } catch (err) {
        return { id: c.id, name: c.name, group: c.group, critical: c.critical, ok: false, ms: Date.now() - start, detail: String(err?.message || err).slice(0, 300) };
      }
    }),
  );
}
