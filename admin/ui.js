// The control centre page (admin.sfrtna.com): one HTML shell, its CSS and
// script, and the PWA manifest («أضف إلى الشاشة الرئيسية»). Served by
// admin/router.js behind Access, with a CSP that allows only these files.
// Every figure comes from /api/overview — measured rows or what the owner
// entered — each labelled with its source; nothing is drawn without data.
// The script builds the page with textContent only (never innerHTML from
// data).

export const MANIFEST = JSON.stringify({
  name: "مركز التحكم — سفرتنا",
  short_name: "تحكم سفرتنا",
  lang: "ar",
  dir: "rtl",
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#f6f7f9",
  theme_color: "#0b2545",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
  ],
});

export const ADMIN_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0b2545">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="تحكم سفرتنا">
<title>مركز التحكم — سفرتنا</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="/app.css">
</head>
<body>
<header class="top">
  <div class="brand"><strong>مركز التحكم</strong><span>سفرتنا</span></div>
  <div class="controls">
    <span id="updated" class="muted">جارٍ التحميل…</span>
    <label class="refresh">تحديث تلقائي
      <select id="refresh" aria-label="التحديث التلقائي">
        <option value="0">متوقف</option>
        <option value="30">كل 30 ثانية</option>
        <option value="60">كل دقيقة</option>
        <option value="300">كل 5 دقائق</option>
      </select>
    </label>
    <button id="checkNow" class="btn primary" type="button">فحص شامل الآن</button>
  </div>
</header>
<main id="app">
  <p id="loadError" class="banner critical" hidden></p>
  <section id="s1" aria-labelledby="s1h">
    <h2 id="s1h">1 · الحالة والتنبيهات</h2>
    <div id="status"></div>
  </section>
  <section id="s2" aria-labelledby="s2h">
    <h2 id="s2h">2 · المؤشرات الرئيسية</h2>
    <div id="live"></div>
    <div id="kpi"><div class="empty">جارٍ التحميل…</div></div>
  </section>
  <section id="sinv" aria-labelledby="sinvh">
    <h2 id="sinvh">التغطية والمخزون · ما وصل لعملائك من كل شريك</h2>
    <div id="supply"><div class="empty">جارٍ التحميل…</div></div>
  </section>
  <section id="s3" aria-labelledby="s3h">
    <h2 id="s3h">3 · الشركاء والأرباح</h2>
    <div class="card muted-card">
      <p>تُبنى في الدفعة 3: العمولات المعلّقة والمؤكدة، أرصدة المحافظ وحد السحب لكل شريك، من تقرير الشريك نفسه فقط. الشريك الذي لا يتيح ذلك يظهر «بانتظار مفتاح API» مع نقراته الحقيقية (جدول النقرات في قسم التغطية أعلاه).</p>
    </div>
  </section>
  <section id="s4" aria-labelledby="s4h">
    <h2 id="s4h">4 · البحث وما يطلبه العملاء</h2>
    <div id="search"><div class="empty">جارٍ التحميل…</div></div>
  </section>
  <section id="s5" aria-labelledby="s5h">
    <div class="section-head">
      <h2 id="s5h">5 · الخدمات والاشتراكات</h2>
      <button id="addService" class="btn" type="button">+ إضافة اشتراك</button>
    </div>
    <div id="services"></div>
  </section>
  <section id="s6" aria-labelledby="s6h">
    <h2 id="s6h">6 · المراقبة الاستباقية</h2>
    <div id="checks"></div>
    <h3>سجل الأخطاء</h3>
    <div id="errors"></div>
    <h3>الأعطال</h3>
    <div id="incidents"></div>
    <h3>التنبيهات المرسلة</h3>
    <div id="alerts"></div>
    <h3>أدوات الاختبار</h3>
    <div class="card tools">
      <button id="testAlert" class="btn" type="button">إرسال تنبيه تجريبي</button>
      <button id="drill" class="btn" type="button">تشغيل فشل مفتعل</button>
      <p class="muted small">الفشل المفتعل يضيف فحصاً يفشل في كل جولة: بعد جولتين يصلك تنبيه «عطل حرج»، وعند إيقافه يُغلق العطل. للتسريع اضغط «فحص شامل الآن» مرتين (بينهما 30 ثانية).</p>
    </div>
  </section>
</main>
<dialog id="serviceDialog" aria-labelledby="sdTitle">
  <form id="serviceForm" method="dialog">
    <h3 id="sdTitle">اشتراك</h3>
    <label>اسم الخدمة<input name="name" required maxlength="80" autocomplete="off"></label>
    <label>الفئة<input name="category" maxlength="40" list="categories" autocomplete="off"></label>
    <datalist id="categories">
      <option value="استضافة"><option value="الدومين"><option value="أسعار الطيران"><option value="أسعار الفنادق"><option value="الأنشطة"><option value="الذكاء الاصطناعي"><option value="البريد والإشعارات"><option value="حسابات المطورين"><option value="الخرائط والصور">
    </datalist>
    <div class="row2">
      <label>الباقة<select name="plan"><option value="free">مجانية</option><option value="paid">مدفوعة</option></select></label>
      <label>الدورة<select name="period"><option value="month">شهري</option><option value="year">سنوي</option><option value="usage">حسب الاستهلاك</option><option value="once">مرة واحدة</option></select></label>
    </div>
    <div class="row2">
      <label>التكلفة<input name="cost" type="number" min="0" step="0.01" inputmode="decimal"></label>
      <label>العملة<select name="currency"><option>USD</option><option>SAR</option><option>EUR</option></select></label>
    </div>
    <div class="row2">
      <label>تاريخ التجديد القادم<input name="renews" type="date"></label>
      <label>نوع التجديد<select name="renewal"><option value="manual">يدوي</option><option value="auto">تلقائي</option></select></label>
    </div>
    <label>رابط لوحة الخدمة<input name="dashboard" type="url" placeholder="https://" maxlength="300" dir="ltr"></label>
    <label>ملاحظات<input name="notes" maxlength="300" autocomplete="off"></label>
    <p class="muted small">تذكير تلقائي قبل التجديد بـ 14 و7 و3 أيام (تيليجرام والبريد).</p>
    <p id="formError" class="form-error" hidden></p>
    <div class="dialog-actions">
      <button class="btn primary" value="save" type="submit">حفظ</button>
      <button class="btn" value="cancel" type="button" id="cancelService">إلغاء</button>
    </div>
  </form>
</dialog>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
<script src="/app.js" defer></script>
</body>
</html>`;

export const ADMIN_CSS = String.raw`
:root{--bg:#f6f7f9;--surface:#fff;--ink:#101828;--ink2:#475467;--line:#e4e7ec;--brand:#0b2545;--accent:#1d6fd8;
--good:#0aac23;--good-ink:#006c10;--warn:#fbb315;--warn-ink:#8a5a00;--crit:#dc3c3d;--crit-ink:#b42318;--chip:#f2f4f7;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#111;--surface:#191919;--ink:#f2f4f7;--ink2:#b0b7c3;--line:#2c2c2c;--brand:#0b2545;--accent:#6ea8fe;--good-ink:#53c556;--warn-ink:#fbb315;--crit-ink:#ff8a80;--chip:#242424}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "IBM Plex Sans Arabic","Segoe UI",Tahoma,system-ui,sans-serif}
.top{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;padding-top:max(10px,env(safe-area-inset-top));background:var(--brand);color:#fff}
.brand{display:flex;gap:8px;align-items:baseline}.brand strong{font-size:18px}.brand span{opacity:.75}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.controls .muted{color:#c9d3e3}
.refresh{display:flex;gap:6px;align-items:center;font-size:13px}
select,input{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-height:40px}
.top select{background:#14335e;color:#fff;border-color:#2d4d7c}
main{max-width:1180px;margin:0 auto;padding:16px}
section{margin-bottom:28px}
h2{font-size:18px;margin:0 0 10px}
h3{font-size:15px;margin:18px 0 8px;color:var(--ink2)}
.section-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}.section-head h2{margin:0}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px}
.muted{color:var(--ink2)}.small{font-size:13px}
.muted-card{color:var(--ink2)}.muted-card ul{margin:6px 0 0;padding-inline-start:20px}
.btn{font:inherit;min-height:44px;padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer}
.btn:hover{border-color:var(--accent)}.btn:disabled{opacity:.55;cursor:progress}
.btn.primary{background:#1d6fd8;border-color:#1d6fd8;color:#fff}
.btn.small{min-height:36px;padding:4px 10px;font-size:13px}
.btn.danger{color:var(--crit-ink)}
.banner{border-radius:12px;padding:12px 14px;margin:0 0 16px;font-weight:600}
.banner.critical{background:rgba(220,60,61,.1);border:1px solid var(--crit);color:var(--crit-ink)}
.status{display:flex;gap:14px;align-items:center;border-radius:14px;padding:16px;border:2px solid var(--line);background:var(--surface)}
.status .icon{flex:0 0 auto;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-size:26px;font-weight:700;color:#fff}
.status.ok{border-color:var(--good)}.status.ok .icon{background:var(--good)}
.status.warn{border-color:var(--warn)}.status.warn .icon{background:var(--warn);color:#0b0b0b}
.status.critical{border-color:var(--crit)}.status.critical .icon{background:var(--crit)}
.status .label{font-size:22px;font-weight:700}
.reasons{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}
.reasons li{display:flex;gap:10px;align-items:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.pill{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:1px 9px;font-size:12px;font-weight:700;white-space:nowrap;border:1px solid transparent}
.pill.ok{background:rgba(10,172,35,.12);color:var(--good-ink);border-color:rgba(10,172,35,.35)}
.pill.warn{background:rgba(251,179,21,.16);color:var(--warn-ink);border-color:rgba(251,179,21,.5)}
.pill.critical{background:rgba(220,60,61,.12);color:var(--crit-ink);border-color:rgba(220,60,61,.4)}
.pill.neutral{background:var(--chip);color:var(--ink2);border-color:var(--line)}
.src{font-size:11px;color:var(--ink2);background:var(--chip);border-radius:6px;padding:0 6px;white-space:nowrap}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px}
.tile{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px}
.tile .k{font-size:13px;color:var(--ink2)}.tile .v{font-size:26px;font-weight:700;line-height:1.3;font-variant-numeric:tabular-nums}.tile .s{font-size:12px;color:var(--ink2)}
table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{padding:9px 10px;text-align:start;border-top:1px solid var(--line);vertical-align:top}
th{background:var(--chip);font-size:13px;color:var(--ink2);border-top:0;font-weight:600}
td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.group-title{margin:14px 0 6px;font-weight:700;font-size:14px}
.empty{padding:14px;text-align:center;color:var(--ink2);background:var(--surface);border:1px dashed var(--line);border-radius:12px}
.tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.tools p{flex-basis:100%;margin:2px 0}
.total{margin-top:8px;font-size:14px}
details{margin-top:6px}summary{cursor:pointer;padding:10px 0;color:var(--accent);font-weight:600;min-height:36px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.funnel{display:grid;gap:8px}
.funnel .step{display:grid;grid-template-columns:minmax(90px,auto) 1fr minmax(64px,auto);gap:10px;align-items:center}
.funnel .track{background:var(--chip);border-radius:6px;height:22px;overflow:hidden}
.funnel .fill{background:var(--accent);height:100%;border-radius:4px;min-width:2px}
.funnel .n{font-variant-numeric:tabular-nums;text-align:end}
.bars{direction:ltr;display:flex;align-items:flex-end;gap:2px;height:120px;padding:8px 4px 0;border-bottom:1px solid var(--line)}
.bars .b{flex:1 1 0;display:flex;align-items:flex-end;height:100%;min-width:3px}
.bars .b span{display:block;width:100%;background:var(--accent);border-radius:4px 4px 0 0;min-height:1px}
.bars .b:hover span,.bars .b:focus span{background:var(--ink)}
.bars-axis{direction:ltr;display:flex;justify-content:space-between;font-size:12px;color:var(--ink2);padding:4px 2px 0}
.msg{font-family:ui-monospace,Consolas,monospace;font-size:12.5px;word-break:break-word}
dialog{border:1px solid var(--line);border-radius:14px;padding:0;background:var(--surface);color:var(--ink);width:min(520px,calc(100vw - 24px))}
dialog::backdrop{background:rgba(0,0,0,.45)}
dialog form{padding:16px;display:grid;gap:10px}
dialog label{display:grid;gap:4px;font-size:13px;color:var(--ink2)}
dialog h3{margin:0;color:var(--ink);font-size:17px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.dialog-actions{display:flex;gap:8px}
.form-error{color:var(--crit-ink);margin:0}
.toast{position:fixed;inset-inline:16px;bottom:max(16px,env(safe-area-inset-bottom));margin:0 auto;max-width:520px;background:var(--ink);color:var(--bg);padding:12px 14px;border-radius:12px;z-index:10;text-align:center}
a{color:var(--accent)}
@media (max-width:720px){
  main{padding:12px}
  .top{padding-inline:12px;position:static}
  .controls{width:100%}
  .controls .btn{flex:1 1 auto}
  table,thead,tbody,tr,td{display:block;width:100%}
  thead{display:none}
  table{border:0;background:none}
  tr{background:var(--surface);border:1px solid var(--line);border-radius:12px;margin-bottom:8px;padding:6px 4px}
  td{border:0;padding:4px 10px;display:flex;gap:10px;justify-content:space-between}
  td[data-label]::before{content:attr(data-label);color:var(--ink2);font-size:12px;flex:0 0 auto}
  td.wide{display:block}
  td.wide::before{display:block}
  .row2{grid-template-columns:1fr}
}
`;

// Plain ES2017 for the browser, no template literals (this file is itself one).
export const ADMIN_JS = String.raw`
"use strict";
(function () {
  var state = { data: null, timer: null, busy: false, editing: null };
  var $ = function (id) { return document.getElementById(id); };
  var NUM = new Intl.NumberFormat("en-US");
  var DATE = new Intl.DateTimeFormat("ar-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  var DAY_ONLY = new Intl.DateTimeFormat("ar-u-ca-gregory-nu-latn", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
  var LEVEL = { ok: ["✓", "سليم"], warn: ["!", "تحذير"], critical: ["✕", "عطل حرج"] };
  var GROUPS = [["pages", "صفحات الموقع والتطبيق"], ["providers", "مزودو الأسعار والبيانات"], ["infra", "البنية والتخزين"]];
  var CHANNEL_SRC = { telegram: "تيليجرام", email: "البريد" };

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") el.textContent = v;
      else if (k === "class") el.className = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : String(v));
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === "string" ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function when(ms) { return ms ? DATE.format(new Date(ms)) : "—"; }
  function ago(ms) {
    if (!ms) return "—";
    var m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return "الآن";
    if (m < 60) return "قبل " + m + " د";
    var hr = Math.round(m / 60);
    return hr < 48 ? "قبل " + hr + " س" : "قبل " + Math.round(hr / 24) + " يوم";
  }
  function pill(level, text) { return h("span", { class: "pill " + level }, (LEVEL[level] ? LEVEL[level][0] + " " : "") + text); }
  function src(text) { return h("span", { class: "src" }, text); }
  function toast(text) {
    var t = $("toast");
    t.textContent = text; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 4000);
  }
  function td(label, content, cls) { return h("td", { "data-label": label, class: cls || null }, content); }

  function api(path, opts) {
    opts = opts || {};
    // redirect "manual": when the Access session ends, Access answers with a
    // redirect to its sign-in page; that is shown as «sign in again», not as
    // a broken page.
    var init = { method: opts.method || "GET", credentials: "same-origin", redirect: "manual", headers: { accept: "application/json" } };
    if (init.method !== "GET") init.headers["x-sfr-admin"] = "1";
    if (opts.body !== undefined) { init.headers["content-type"] = "application/json"; init.body = JSON.stringify(opts.body); }
    return fetch(path, init).catch(function () {
      throw new Error("تعذّر الاتصال بالخادم — تحقّق من الإنترنت ثم أعد تحميل الصفحة.");
    }).then(function (res) {
      if (res.type === "opaqueredirect" || res.status === 0) throw new Error("انتهت جلسة الدخول — أعد تحميل الصفحة لتسجيل الدخول.");
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (res.status === 401 || res.status === 403) throw new Error("انتهت الجلسة أو لا صلاحية — أعد تحميل الصفحة لتسجيل الدخول.");
        if (res.status === 429) throw new Error("انتظر 30 ثانية بين جولتي فحص يدويتين.");
        if (!res.ok) throw new Error(j.error === "invalid" ? "تحقّق من الحقول: الاسم مطلوب، والرابط يبدأ بـ https، والتكلفة رقم." : "تعذّر الطلب (" + res.status + ")");
        return j;
      });
    });
  }

  function load() {
    // The inventory has its own request: a slow or failed one never holds the
    // status. It counts weeks of rows, so it is read at most every 10 minutes.
    if (!state.supplyAt || Date.now() - state.supplyAt > 10 * 60000) {
      state.supplyAt = Date.now();
      api("/api/supply").then(function (s) { state.supply = s; renderSupply(s); })
        .catch(function (e) { state.supplyAt = 0; clear($("supply")).appendChild(h("div", { class: "empty" }, "تعذّر تحميل التغطية: " + e.message)); });
    }
    // Sections 2 and 4 read weeks of counts: at most every 5 minutes.
    if (!state.pulseAt || Date.now() - state.pulseAt > 5 * 60000) {
      state.pulseAt = Date.now();
      api("/api/pulse").then(function (p) { state.pulse = p; renderKpi(p); renderSearch(p); })
        .catch(function (e) {
          state.pulseAt = 0;
          clear($("kpi")).appendChild(h("div", { class: "empty" }, "تعذّر تحميل المؤشرات: " + e.message));
          clear($("search")).appendChild(h("div", { class: "empty" }, "تعذّر تحميل البحث: " + e.message));
        });
    }
    return api("/api/overview").then(function (d) { state.data = d; $("loadError").hidden = true; render(); })
      .catch(function (e) { var b = $("loadError"); b.textContent = e.message; b.hidden = false; });
  }

  // «التغطية والمخزون»: one table per kind of thing; every figure is a count
  // of DIFFERENT items with a live price that reached visitors (ops supply).
  var SUPPLY = [
    ["hotel", "الفنادق — كل موقع وكم فندقاً سعّره لعملائك", "فندق", "المدن"],
    ["flight", "الطيران — بائعو التذاكر وكم رحلة سعّروها", "رحلة", "المسارات"],
    ["airline", "الطيران — شركات الطيران التي ظهرت رحلاتها", "رحلة", "المسارات"],
    ["activity", "الأنشطة والجولات", "نشاط", "المدن"],
    ["esim", "شرائح الإنترنت eSIM", "باقة", "الدول"],
  ];
  var SUPPLY_NOTE = {
    flight: "أداة Travelpayouts (Aviasales) تعرض رحلاتها داخل صفحة الشريك المضمّنة، فلا يراها خادمنا: غير مقاسة هنا. الأرقام من مصادر الأسعار التي يجيب بها خادمنا (Skyscanner وGoogle Flights).",
    activity: "Klook وGetYourGuide وTiqets وشركاء السيارات والأمتعة مخفيون عن الزوار منذ 19 ديسمبر: لا نعرض موقعاً بلا سعر، ويعودون عند توفر أسعارهم.",
  };
  var SHOW_ROWS = 15;

  function supplyTable(rows, unit, placeLabel) {
    function row(r) {
      return h("tr", null,
        td("الشريك", h("bdi", null, r.partner)),
        td("اليوم", NUM.format(r.d1) + " " + unit, "num"),
        td("آخر 7 أيام", NUM.format(r.d7) + " " + unit, "num"),
        td("آخر 30 يوماً", NUM.format(r.d30) + " " + unit, "num"),
        td(placeLabel + " (7 أيام)", r.places7 ? NUM.format(r.places7) : "—", "num"));
    }
    function table(list) {
      return h("table", null,
        h("thead", null, h("tr", null, ["الشريك", "اليوم", "آخر 7 أيام", "آخر 30 يوماً", placeLabel + " (7 أيام)"].map(function (t) { return h("th", { scope: "col" }, t); }))),
        h("tbody", null, list.map(row)));
    }
    if (rows.length <= SHOW_ROWS) return table(rows);
    var wrap = h("div", null, table(rows.slice(0, SHOW_ROWS)));
    wrap.appendChild(h("details", null, h("summary", null, "عرض الكل (" + NUM.format(rows.length) + ")"), table(rows.slice(SHOW_ROWS))));
    return wrap;
  }

  function renderSupply(s) {
    var box = clear($("supply"));
    var rows = (s.supply && s.supply.rows) || [];
    box.appendChild(h("p", { class: "muted small" },
      "كل رقم = عدد الأشياء المختلفة (فندق، رحلة، نشاط) التي وصل سعرها الحي لعملائك من الشريك؛ الفندق الذي ظهر في عشرة بحوث يُحسب مرة. يُسجَّل لحظة إجابة الموقع على بحث حقيقي، وفحوصنا لا تُحسب. يُحدَّث هذا القسم كل 10 دقائق. ",
      s.supply && s.supply.since ? "بدأ العدّ في " + s.supply.since + ". " : "لم يُسجَّل شيء بعد: يبدأ العدّ مع أول بحث حقيقي. ",
      src("تتبّع داخلي")));

    var tiles = h("div", { class: "tiles" });
    var c = s.catalog;
    if (c) {
      tiles.appendChild(h("div", { class: "tile" }, h("div", { class: "k" }, "كتالوج أجودا — حول العالم"),
        h("div", { class: "v" }, NUM.format(c.world.hotels)),
        h("div", { class: "s" }, "فندق في " + NUM.format(c.world.cities) + " مدينة"), src("ملف الشريك · " + c.built)));
      tiles.appendChild(h("div", { class: "tile" }, h("div", { class: "k" }, "كتالوج أجودا — في مدننا"),
        h("div", { class: "v" }, NUM.format(c.ours.hotels)),
        h("div", { class: "s" }, "فندق في " + NUM.format(c.ours.mapped) + " مدينة من مدننا"), src("ملف الشريك · " + c.built)));
    } else {
      tiles.appendChild(h("div", { class: "tile" }, h("div", { class: "k" }, "كتالوج أجودا"),
        h("div", { class: "s" }, "لم يُحمَّل ملخص الملف بعد (يُبنى مع كل نشر)."), src("ملف الشريك")));
    }
    box.appendChild(tiles);

    SUPPLY.forEach(function (k) {
      var list = rows.filter(function (r) { return r.cat === k[0]; });
      var active = list.filter(function (r) { return r.d30 > 0; }).length;
      box.appendChild(h("div", { class: "group-title" }, k[1], list.length ? " · " + NUM.format(active) + (k[0] === "airline" ? " شركة طيران" : " شريك") : ""));
      box.appendChild(list.length ? supplyTable(list, k[2], k[3]) : h("div", { class: "empty" }, "لا شيء بعد — يظهر مع أول بحث حقيقي بعد النشر."));
      if (SUPPLY_NOTE[k[0]]) box.appendChild(h("p", { class: "muted small" }, SUPPLY_NOTE[k[0]]));
    });

    box.appendChild(h("div", { class: "group-title" }, "النقرات إلى الشركاء — آخر 7 أيام"));
    var clicks = s.clicks;
    if (!clicks) box.appendChild(h("div", { class: "empty" }, "تعذّر قراءة النقرات."));
    else if (!clicks.length) box.appendChild(h("div", { class: "empty" }, "لا نقرات مسجّلة في آخر 7 أيام."));
    else box.appendChild(h("table", null,
      h("thead", null, h("tr", null, ["الشريك", "النقرات"].map(function (t) { return h("th", { scope: "col" }, t); }))),
      h("tbody", null, clicks.map(function (r) { return h("tr", null, td("الشريك", h("bdi", null, r.key)), td("النقرات", NUM.format(r.n), "num")); }))));
    box.appendChild(h("p", { class: "muted small" }, "نقرات «احجز / اختر» من المتصفح، من " + s.from7 + " إلى " + s.today + ". ", src("تتبّع داخلي")));
  }

  // ── Sections 2 and 4 (batch 2): every figure is a count kept by our own
  // server, labelled with its source; a missing source is said, never filled.
  var PLATFORM = { web: "الويب", ios: "تطبيق iPhone", android: "تطبيق Android" };
  var SEARCH_KIND = {
    flight: "طيران", hotel: "فنادق", discover: "اقترح لي وجهة", multicity: "وجهات متعددة",
    flight_hotel: "طيران + فندق", discover_hotel: "اقترح وجهة + فندق", multicity_hotel: "وجهات متعددة + فندق",
  };
  var ANSWER_KIND = {
    hotel: "الفنادق — قائمة كل المواقع",
    flight: "الطيران — مصدر الأسعار الاحتياطي",
    discover: "اقترح لي وجهة",
    activity: "الأنشطة (Viator)",
  };
  var ERR_SRC = { web: "متصفح الزائر", ios: "تطبيق iPhone", android: "تطبيق Android", api: "الخادم · API", page: "الخادم · صفحة" };

  function head(cols) { return h("thead", null, h("tr", null, cols.map(function (t) { return h("th", { scope: "col" }, t); }))); }
  function n(v) { return NUM.format(Number(v) || 0); }
  function tile(k, v, s, source) { return h("div", { class: "tile" }, h("div", { class: "k" }, k), h("div", { class: "v" }, v), s ? h("div", { class: "s" }, s) : null, source ? src(source) : null); }
  function kindOf(p, k) { return p.stats && p.stats[k] ? p.stats[k] : null; }

  function renderLive(d) {
    var box = clear($("live")), l = d.live;
    var tiles = h("div", { class: "tiles" });
    if (!l) tiles.appendChild(tile("الصفحات المفتوحة الآن", "—", "تعذّرت القراءة من المخزن.", "تتبّع داخلي"));
    else if (!l.since) tiles.appendChild(tile("الصفحات المفتوحة الآن", "—", "لا إشارة بعد: يبدأ العدّ مع أول زائر بعد النشر.", "تتبّع داخلي"));
    else tiles.appendChild(tile("الصفحات المفتوحة الآن", n(l.lastMinute),
      "في الدقيقة الأخيرة المكتملة · متوسط آخر 5 دقائق " + NUM.format(l.avg5) + " · ذروة اليوم " + n(l.peakToday), "تتبّع داخلي"));
    box.appendChild(tiles);
    box.appendChild(h("p", { class: "muted small" }, "كل صفحة مفتوحة وظاهرة على الشاشة (الموقع والتطبيقان) ترسل إشارة واحدة في الدقيقة بلا أي معرّف، فالشخص الذي فتح صفحتين يُحسب مرتين، والصفحة المخفية لا تُحسب. تتحدّث مع كل تحديث للوحة."));
  }

  function renderKpi(p) {
    var box = clear($("kpi"));
    var visit = kindOf(p, "visit"), search = kindOf(p, "search"), partner = kindOf(p, "partner");
    if (!p.stats) { box.appendChild(h("div", { class: "empty" }, "تعذّرت قراءة الإحصاءات من قاعدة الحسابات.")); return; }
    function span(x) { return x ? "7 أيام: " + n(x.d7) + " · 30 يوماً: " + n(x.d30) : "—"; }
    var tiles = h("div", { class: "tiles" });
    tiles.appendChild(tile("الزيارات اليوم", n(visit && visit.d1), span(visit), "تتبّع داخلي"));
    tiles.appendChild(tile("عمليات البحث اليوم", n(search && search.d1), span(search), "تتبّع داخلي"));
    tiles.appendChild(tile("النقرات إلى الشركاء اليوم", n(partner && partner.d1), span(partner), "تتبّع داخلي"));
    var u = p.users;
    tiles.appendChild(u ? tile("الحسابات المسجّلة", n(u.total), "جديدة 7 أيام: " + n(u.d7) + " · 30 يوماً: " + n(u.d30), "تتبّع داخلي")
      : tile("الحسابات المسجّلة", "—", "تعذّرت القراءة.", "تتبّع داخلي"));
    box.appendChild(tiles);
    box.appendChild(h("p", { class: "muted small" }, "«اليوم» هنا يوم بتوقيت غرينتش (يبدأ 3 فجراً بتوقيت الرياض)، كما تُحفظ هذه الأعداد منذ أكتوبر. الزيارة = جلسة تبويب واحدة. لا كوكيز ولا معرّف."));

    // Funnel, last 7 days: visits → searches → partner clicks.
    var v7 = visit ? visit.d7 : 0, s7 = search ? search.d7 : 0, c7 = partner ? partner.d7 : 0;
    box.appendChild(h("div", { class: "group-title" }, "القمع — آخر 7 أيام"));
    var f = h("div", { class: "card funnel" });
    [["الزيارات", v7], ["عمليات البحث", s7], ["النقرات إلى الشركاء", c7]].forEach(function (st) {
      var w = v7 > 0 ? Math.max(0.5, Math.min(100, (st[1] / v7) * 100)) : 0;
      f.appendChild(h("div", { class: "step" }, h("span", null, st[0]),
        h("div", { class: "track", role: "img", "aria-label": st[0] + ": " + n(st[1]) }, h("div", { class: "fill", style: null, "data-w": String(w) })),
        h("span", { class: "n" }, n(st[1]))));
    });
    f.appendChild(h("p", { class: "muted small" },
      s7 ? "نقرة إلى شريك لكل 100 بحث: " + NUM.format(Math.round((c7 / s7) * 1000) / 10) : "لا بحث في آخر 7 أيام.",
      v7 ? " · بحث لكل 100 زيارة: " + NUM.format(Math.round((s7 / v7) * 1000) / 10) : "",
      ". الأعداد للأحداث لا للأشخاص: من بحث مرتين يُحسب بحثين."));
    box.appendChild(f);
    // Widths through the style property (the page's CSP allows no inline style attribute).
    Array.prototype.forEach.call(f.querySelectorAll(".fill"), function (el) { el.style.width = el.getAttribute("data-w") + "%"; });

    // Visits per day, 30 days (one series: no legend; the table beside it).
    box.appendChild(h("div", { class: "group-title" }, "الزيارات يومياً — آخر 30 يوماً"));
    if (!p.daily) box.appendChild(h("div", { class: "empty" }, "تعذّرت القراءة."));
    else {
      var byDay = {}; p.daily.forEach(function (r) { byDay[r.day] = r.n; });
      var days = [];
      for (var i = 29; i >= 0; i--) days.push(new Date(Date.parse(p.utcToday + "T00:00:00Z") - i * 86400000).toISOString().slice(0, 10));
      var max = Math.max.apply(null, days.map(function (x) { return byDay[x] || 0; }).concat([1]));
      var bars = h("div", { class: "bars", role: "img", "aria-label": "الزيارات يومياً لآخر 30 يوماً، الأقدم يساراً" });
      days.forEach(function (x) {
        var v = byDay[x] || 0;
        var bar = h("span", null);
        bars.appendChild(h("div", { class: "b", title: x + ": " + n(v) + " زيارة", tabindex: "0" }, bar));
        bar.style.height = ((v / max) * 100) + "%";
      });
      var card = h("div", { class: "card" }, bars, h("div", { class: "bars-axis" }, h("span", null, days[0]), h("span", null, days[29])));
      card.appendChild(h("details", null, h("summary", null, "عرض كجدول"),
        h("table", null, head(["اليوم", "الزيارات"]), h("tbody", null, days.slice().reverse().map(function (x) { return h("tr", null, td("اليوم", x, "num"), td("الزيارات", n(byDay[x] || 0), "num")); })))));
      box.appendChild(card);
    }

    // Platforms, devices, languages, where visits came from.
    var grid = h("div", { class: "grid2" });
    function keyTable(title, k, labels, note) {
      var x = kindOf(p, k), wrap = h("div", null, h("div", { class: "group-title" }, title));
      if (!x || !x.keys.length) { wrap.appendChild(h("div", { class: "empty" }, note || "لا بيانات بعد.")); return wrap; }
      wrap.appendChild(h("table", null, head(["", "اليوم", "7 أيام", "30 يوماً"]), h("tbody", null, x.keys.map(function (r) {
        return h("tr", null, td("", h("bdi", null, (labels && labels[r.key]) || r.key)), td("اليوم", n(r.d1), "num"), td("7 أيام", n(r.d7), "num"), td("30 يوماً", n(r.d30), "num"));
      }))));
      if (note) wrap.appendChild(h("p", { class: "muted small" }, note));
      return wrap;
    }
    grid.appendChild(keyTable("المنصات", "platform", PLATFORM, "يبدأ عدّ المنصات (ويب / iPhone / Android) مع نشر الدفعة 2؛ قبلها كان التطبيقان معاً «تطبيق»."));
    grid.appendChild(keyTable("الجهاز", "device", { mobile: "جوال", desktop: "كمبيوتر" }));
    grid.appendChild(keyTable("مصدر الزيارة (أعلى 10)", "source", { direct: "مباشر", app: "التطبيق" }));
    grid.appendChild(keyTable("اللغة", "lang", { ar: "العربية", en: "الإنجليزية" }));
    box.appendChild(grid);
  }

  function renderSearch(p) {
    var box = clear($("search"));
    if (!p.stats) box.appendChild(h("div", { class: "empty" }, "تعذّرت قراءة الإحصاءات."));
    else {
      var grid = h("div", { class: "grid2" });
      function top(title, k, labels) {
        var x = kindOf(p, k), wrap = h("div", null, h("div", { class: "group-title" }, title));
        if (!x || !x.keys.length) { wrap.appendChild(h("div", { class: "empty" }, "لا بحث بعد.")); return wrap; }
        wrap.appendChild(h("table", null, head(["", "اليوم", "7 أيام", "30 يوماً"]), h("tbody", null, x.keys.map(function (r) {
          return h("tr", null, td("", h("bdi", null, (labels && labels[r.key]) || r.key)), td("اليوم", n(r.d1), "num"), td("7 أيام", n(r.d7), "num"), td("30 يوماً", n(r.d30), "num"));
        }))));
        return wrap;
      }
      grid.appendChild(top("عمليات البحث حسب النوع", "search", SEARCH_KIND));
      grid.appendChild(top("أكثر الوجهات طلباً (طيران)", "dest"));
      grid.appendChild(top("مدن المغادرة", "origin"));
      grid.appendChild(top("مدن الفنادق", "hotel_city"));
      grid.appendChild(top("فنادق بحثوا عنها بالاسم", "hotel"));
      grid.appendChild(top("صفحات النقر إلى الشركاء", "partner_page"));
      box.appendChild(grid);
      box.appendChild(h("p", { class: "muted small" }, "من نماذج البحث في المتصفح والتطبيقين، أعلى 10 حسب آخر 7 أيام. ", src("تتبّع داخلي")));
    }

    box.appendChild(h("div", { class: "group-title" }, "البحث بلا نتائج — ردود خادمنا"));
    var a = p.answers;
    if (!a) { box.appendChild(h("div", { class: "empty" }, "تعذّرت القراءة من المخزن.")); return; }
    if (!a.kinds.length) box.appendChild(h("div", { class: "empty" }, "لا ردود مسجّلة بعد: يبدأ العدّ مع أول بحث حقيقي بعد النشر."));
    else box.appendChild(h("table", null, head(["البحث", "اليوم", "7 أيام", "30 يوماً"]), h("tbody", null, a.kinds.map(function (r) {
      function cell(total, empty) { return total ? n(empty) + " فارغ من " + n(total) + " (" + Math.round((empty / total) * 100) + "%)" : "—"; }
      return h("tr", null, td("البحث", ANSWER_KIND[r.kind] || r.kind), td("اليوم", cell(r.n1, r.e1), "num"), td("7 أيام", cell(r.n7, r.e7), "num"), td("30 يوماً", cell(r.n30, r.e30), "num"));
    }))));
    if (a.emptyPlaces.length) {
      box.appendChild(h("div", { class: "group-title" }, "أين عاد البحث فارغاً — آخر 7 أيام"));
      box.appendChild(h("table", null, head(["البحث", "المكان / المسار", "فارغ", "من"]), h("tbody", null, a.emptyPlaces.map(function (r) {
        return h("tr", null, td("البحث", ANSWER_KIND[r.kind] || r.kind), td("المكان / المسار", h("bdi", null, r.scope)), td("فارغ", n(r.empty), "num"), td("من", n(r.n), "num"));
      }))));
    }
    box.appendChild(h("p", { class: "muted small" },
      "يُسجَّل لحظة إجابة خادمنا على بحث حقيقي (بتوقيت الرياض)، وفحوصنا لا تُحسب" + (a.since ? "، منذ " + a.since : "") + ". قائمة الفنادق من كل المواقع قد تعود فارغة بينما تظهر فنادق أجودا للعميل في نفس الصفحة. رحلات أداة Travelpayouts تُعرض داخل إطار الشريك فلا يراها خادمنا. ",
      src("تتبّع داخلي")));
  }

  function renderErrors(d) {
    var box = clear($("errors")), e = d.errors;
    if (!e) { box.appendChild(h("div", { class: "empty" }, "تعذّرت قراءة سجل الأخطاء.")); return; }
    var by = {}; e.totals.forEach(function (r) { by[r.src] = r; });
    var tiles = h("div", { class: "tiles" });
    ["web", "ios", "android", "api", "page"].forEach(function (k) {
      var r = by[k];
      tiles.appendChild(tile(ERR_SRC[k], n(r && r.h24), "آخر 24 ساعة · 7 أيام: " + n(r && r.d7), null));
    });
    box.appendChild(tiles);
    if (!e.top.length) box.appendChild(h("div", { class: "empty" }, e.since ? "لا أخطاء في آخر 7 أيام." : "لا أخطاء مسجّلة بعد: يبدأ الالتقاط مع النشر."));
    else {
      var rows = e.top.map(function (r) {
        return h("tr", null, td("المصدر", ERR_SRC[r.src] || r.src), td("الخطأ", h("bdi", { class: "msg" }, r.msg), "wide"),
          td("الصفحة", h("bdi", { class: "msg" }, r.path || "—")), td("24 ساعة", n(r.h24), "num"), td("7 أيام", n(r.n), "num"), td("آخر مرة", ago(r.last), "num"));
      });
      var cols = ["المصدر", "الخطأ", "الصفحة", "24 ساعة", "7 أيام", "آخر مرة"];
      box.appendChild(h("table", null, head(cols), h("tbody", null, rows.slice(0, 10))));
      if (rows.length > 10) box.appendChild(h("details", null, h("summary", null, "عرض الكل (" + n(rows.length) + ")"), h("table", null, head(cols), h("tbody", null, rows.slice(10)))));
    }
    box.appendChild(h("p", { class: "muted small" }, "أخطاء المتصفح والتطبيقين: الرسالة بلا روابط أو بريد أو أرقام طويلة، مع مسار الصفحة، 3 كحد أقصى لكل صفحة. أخطاء الخادم: كل رد 5xx من صفحاتنا وواجهاتنا. يُحفظ 14 يوماً. ارتفاع مفاجئ (" + "10 للخادم أو 30 للزوار في 10 دقائق، جولتين متتاليتين) يرسل تنبيهاً. ", src("تتبّع داخلي")));
  }

  function renderStatus(d) {
    var s = d.status, lv = LEVEL[s.level];
    var box = clear($("status"));
    box.appendChild(h("div", { class: "status " + s.level, role: "status" },
      h("div", { class: "icon", "aria-hidden": "true" }, lv[0]),
      h("div", null,
        h("div", { class: "label" }, "حالة النظام: " + lv[1]),
        h("div", { class: "muted small" }, d.lastRun ? "آخر جولة فحص " + ago(d.lastRun.at) + " (" + (d.lastRun.source === "manual" ? "يدوية" : "تلقائية") + ")" : "لا توجد جولة فحص بعد"),
        src("تتبّع داخلي"))));
    if (s.reasons.length) {
      var SRC = { monitor: "الفحص الدوري", check: "فحص تلقائي", service: "إدخال يدوي", alerts: "الإعدادات", drill: "اختبار" };
      box.appendChild(h("ul", { class: "reasons" }, s.reasons.map(function (r) {
        return h("li", null, pill(r.level, LEVEL[r.level][1]), h("span", null, r.text, " ", src(SRC[r.source] || r.source)));
      })));
    }
    var ch = d.channels;
    var tiles = h("div", { class: "tiles" });
    [["uptime24", "التوافر — آخر 24 ساعة"], ["uptime30", "التوافر — آخر 30 يوماً"]].forEach(function (u) {
      var x = d[u[0]];
      var v = x && x.n ? (Math.round((x.ok / x.n) * 1000) / 10) + "%" : "—";
      tiles.appendChild(h("div", { class: "tile" }, h("div", { class: "k" }, u[1]), h("div", { class: "v" }, v),
        h("div", { class: "s" }, x && x.n ? "جولات بلا عطل في فحص حرج: " + NUM.format(x.ok) + " من " + NUM.format(x.n) : "لا بيانات بعد"), src("تتبّع داخلي")));
    });
    tiles.appendChild(h("div", { class: "tile" }, h("div", { class: "k" }, "قنوات التنبيه"),
      h("div", { class: "s" }, pill(ch.telegram ? "ok" : "neutral", "تيليجرام: " + (ch.telegram ? "مفعّل" : "غير مفعّل"))),
      h("div", { class: "s" }, pill(ch.email ? "ok" : "neutral", "البريد: " + (ch.email ? (ch.emailTo === "custom" ? "مفعّل" : "مفعّل (بريد الموقع)") : "غير مفعّل")))));
    box.appendChild(tiles);
  }

  function rateText(r) { return r && r.n ? Math.round((r.ok / r.n) * 100) + "% (" + NUM.format(r.n) + ")" : "—"; }

  function renderChecks(d) {
    var box = clear($("checks"));
    if (!d.state.length) { box.appendChild(h("div", { class: "empty" }, "لم يجرِ أي فحص بعد. اضغط «فحص شامل الآن».")); return; }
    GROUPS.forEach(function (g) {
      var rows = d.state.filter(function (s) { return s.grp === g[0]; });
      if (!rows.length) return;
      box.appendChild(h("div", { class: "group-title" }, g[1]));
      box.appendChild(h("table", null,
        h("thead", null, h("tr", null, ["الحالة", "الفحص", "النتيجة", "الاستجابة", "النجاح 24 س", "آخر نجاح"].map(function (t) { return h("th", { scope: "col" }, t); }))),
        h("tbody", null, rows.map(function (s) {
          var lv = s.fails >= 2 ? (s.critical ? "critical" : "warn") : s.fails === 1 ? "warn" : "ok";
          var label = s.fails >= 2 ? "معطّل" : s.fails === 1 ? "فشل مرة" : "يعمل";
          return h("tr", null,
            td("الحالة", pill(lv, label)),
            td("الفحص", h("span", null, s.name, s.critical ? h("span", { class: "src", title: "عطله يجعل الحالة «عطل حرج»" }, " حرج") : null)),
            td("النتيجة", h("bdi", null, s.detail || "—"), "wide"),
            // The Worker's clock stands still while it works and moves only on
            // network I/O, so a check served inside the Worker reads 0 ms:
            // shown as «—», never as a figure (zero fake data).
            td("الاستجابة", s.last_ms > 0 ? NUM.format(s.last_ms) + " ms" : h("span", { title: "لا يُقاس داخل الخادم: ساعة الخادم لا تتقدّم إلا مع اتصال خارجي" }, "—"), "num"),
            td("النجاح 24 س", rateText(d.rate24[s.check_id]), "num"),
            td("آخر نجاح", ago(s.last_ok), "num"));
        }))));
    });
    box.appendChild(h("p", { class: "muted small" }, "كل 10 دقائق، بلا أي بحث مدفوع. البحث الحقيقي المدفوع (أسعار الفنادق والطيران الحية) يفحصه المراقب اليومي. ", src("تتبّع داخلي")));
  }

  function renderIncidents(d) {
    var box = clear($("incidents"));
    if (!d.incidents.length) { box.appendChild(h("div", { class: "empty" }, "لا أعطال مسجّلة.")); return; }
    var BY = { auto: "عاد تلقائياً", owner: "أغلقته يدوياً", removed: "أُلغي الفحص" };
    box.appendChild(h("table", null,
      h("thead", null, h("tr", null, ["الحالة", "الفحص", "التفاصيل", "بدأ", "انتهى", ""].map(function (t) { return h("th", { scope: "col" }, t); }))),
      h("tbody", null, d.incidents.map(function (i) {
        var open = !i.closed;
        return h("tr", null,
          td("الحالة", pill(open ? "critical" : "ok", open ? "مفتوح" : "مغلق")),
          td("الفحص", i.name),
          td("التفاصيل", h("bdi", null, i.detail || "—"), "wide"),
          td("بدأ", when(i.opened), "num"),
          td("انتهى", open ? "—" : when(i.closed) + " · " + (BY[i.closed_by] || ""), "num"),
          td("", open ? h("button", { class: "btn small", type: "button", onclick: function () { resolveIncident(i.id); } }, "تم الحل") : ""));
      }))));
  }

  function renderAlerts(d) {
    var box = clear($("alerts"));
    if (!d.alerts.length) { box.appendChild(h("div", { class: "empty" }, "لم يُرسل أي تنبيه بعد.")); return; }
    function out(v) { return v === "sent" ? pill("ok", "وصل") : v === "off" ? pill("neutral", "غير مفعّل") : pill("critical", v); }
    box.appendChild(h("table", null,
      h("thead", null, h("tr", null, ["الوقت", "التنبيه", CHANNEL_SRC.telegram, CHANNEL_SRC.email].map(function (t) { return h("th", { scope: "col" }, t); }))),
      h("tbody", null, d.alerts.map(function (a) {
        return h("tr", null, td("الوقت", when(a.at), "num"), td("التنبيه", a.subject, "wide"), td(CHANNEL_SRC.telegram, out(a.telegram)), td(CHANNEL_SRC.email, out(a.email)));
      }))));
  }

  var PLAN = { free: "مجانية", paid: "مدفوعة" };
  var PERIOD = { month: "شهري", year: "سنوي", usage: "حسب الاستهلاك", once: "مرة واحدة" };
  function daysLeft(renews, today) { return Math.round((Date.parse(renews + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000); }

  function renderServices(d) {
    var box = clear($("services"));
    if (!d.services.length) {
      box.appendChild(h("div", { class: "empty" }, "لا اشتراكات بعد. أضف كل خدمة يعتمد عليها المشروع (الاستضافة، الدومين، حسابات المطورين، مزودو الأسعار…) مع تكلفتها وتاريخ تجديدها، فتصلك التذكيرات تلقائياً."));
      return;
    }
    box.appendChild(h("table", null,
      h("thead", null, h("tr", null, ["الخدمة", "الباقة", "التكلفة", "التجديد القادم", "المتبقي", "التجديد", "", ""].map(function (t) { return h("th", { scope: "col" }, t); }))),
      h("tbody", null, d.services.map(function (s) {
        var left = s.renews ? daysLeft(s.renews, d.today) : null;
        var lv = left === null ? "neutral" : left < 0 ? "critical" : left <= 3 ? "critical" : left <= 14 ? "warn" : "ok";
        return h("tr", null,
          td("الخدمة", h("span", null, h("strong", null, s.name), s.category ? h("span", { class: "muted small" }, " · " + s.category) : null, s.notes ? h("div", { class: "muted small" }, s.notes) : null)),
          td("الباقة", PLAN[s.plan] + " · " + PERIOD[s.period]),
          td("التكلفة", s.cost === null ? "—" : h("span", { dir: "ltr" }, NUM.format(s.cost) + " " + s.currency), "num"),
          td("التجديد القادم", s.renews ? DAY_ONLY.format(new Date(s.renews + "T00:00:00Z")) : "—", "num"),
          td("المتبقي", left === null ? "—" : pill(lv, left < 0 ? "مضى " + Math.abs(left) + " يوم" : left + " يوم")),
          td("التجديد", s.renewal === "auto" ? "تلقائي" : "يدوي"),
          td("", s.dashboard ? h("a", { href: s.dashboard, target: "_blank", rel: "noopener noreferrer" }, "لوحة الخدمة") : ""),
          td("", h("span", null,
            h("button", { class: "btn small", type: "button", onclick: function () { openService(s); } }, "تعديل"), " ",
            h("button", { class: "btn small danger", type: "button", onclick: function () { deleteService(s); } }, "حذف"))));
      }))));
    var totals = {};
    d.services.forEach(function (s) {
      if (s.plan !== "paid" || s.cost === null) return;
      var m = s.period === "month" ? s.cost : s.period === "year" ? s.cost / 12 : null;
      if (m === null) return;
      totals[s.currency] = (totals[s.currency] || 0) + m;
    });
    var keys = Object.keys(totals);
    box.appendChild(h("p", { class: "total" }, "التكلفة الشهرية للاشتراكات الثابتة (السنوي مقسوم على 12): ",
      h("strong", null, keys.length ? keys.map(function (c) { return NUM.format(Math.round(totals[c] * 100) / 100) + " " + c; }).join(" + ") : "—"),
      " ", src("إدخال يدوي")));
    box.appendChild(h("p", { class: "muted small" }, "مؤشر الاستهلاك الحي لكل خدمة يُضاف في الدفعة 4."));
  }

  function render() {
    var d = state.data;
    if (!d) return;
    $("updated").textContent = "آخر تحديث: " + when(d.now);
    renderStatus(d); renderLive(d); renderChecks(d); renderErrors(d); renderIncidents(d); renderAlerts(d); renderServices(d);
    $("drill").textContent = d.drill ? "إيقاف الفشل المفتعل" : "تشغيل فشل مفتعل";
    $("drill").className = d.drill ? "btn danger" : "btn";
  }

  function busy(btn, fn) {
    if (state.busy) return;
    state.busy = true; btn.disabled = true;
    Promise.resolve().then(fn).catch(function (e) { toast(e.message); })
      .then(function () { state.busy = false; btn.disabled = false; });
  }

  function resolveIncident(id) {
    if (!confirm("تأكيد: أُصلح هذا العطل؟ سيُغلق، ويُفتح من جديد إن فشل الفحص مرتين.")) return;
    api("/api/incidents/" + id + "/resolve", { method: "POST", body: {} }).then(load).then(function () { toast("أُغلق العطل."); }).catch(function (e) { toast(e.message); });
  }

  function openService(s) {
    state.editing = s ? s.id : null;
    var f = $("serviceForm");
    f.reset();
    $("formError").hidden = true;
    $("sdTitle").textContent = s ? "تعديل اشتراك" : "إضافة اشتراك";
    if (s) ["name", "category", "plan", "period", "cost", "currency", "renews", "renewal", "dashboard", "notes"].forEach(function (k) {
      if (s[k] !== null && s[k] !== undefined) f.elements[k].value = s[k];
    });
    $("serviceDialog").showModal();
    f.elements.name.focus();
  }

  function deleteService(s) {
    if (!confirm("حذف «" + s.name + "» وتذكيراته؟ لا يمكن التراجع.")) return;
    api("/api/services/" + s.id, { method: "DELETE" }).then(load).then(function () { toast("حُذف."); }).catch(function (e) { toast(e.message); });
  }

  function setRefresh(sec) {
    clearInterval(state.timer); state.timer = null;
    try { localStorage.setItem("ops-refresh", String(sec)); } catch (e) { /* private mode */ }
    if (sec > 0) state.timer = setInterval(function () { if (!document.hidden) load(); }, sec * 1000);
  }

  $("checkNow").addEventListener("click", function () {
    var b = this;
    busy(b, function () {
      b.textContent = "جارٍ الفحص…";
      return api("/api/check-now", { method: "POST", body: {} }).then(function (d) { state.data = d; render(); toast("اكتملت جولة الفحص."); })
        .then(function () { b.textContent = "فحص شامل الآن"; }, function (e) { b.textContent = "فحص شامل الآن"; throw e; });
    });
  });
  $("testAlert").addEventListener("click", function () {
    var b = this;
    busy(b, function () {
      return api("/api/test-alert", { method: "POST", body: {} }).then(function (j) {
        var r = j.result || {};
        function say(v) { return v === "sent" ? "أُرسل" : v === "off" ? "غير مفعّل" : "فشل (" + v + ")"; }
        toast("تيليجرام: " + say(r.telegram) + " · البريد: " + say(r.email));
        return load();
      });
    });
  });
  $("drill").addEventListener("click", function () {
    var b = this, on = !(state.data && state.data.drill);
    if (on && !confirm("تشغيل فشل مفتعل؟ ستصلك رسالة «عطل حرج» حقيقية بعد جولتين.")) return;
    busy(b, function () { return api("/api/drill", { method: "POST", body: { on: on } }).then(load).then(function () { toast(on ? "الفشل المفتعل يعمل: يظهر في الجولة القادمة." : "أُوقف: يُغلق العطل في الجولة القادمة."); }); });
  });
  $("addService").addEventListener("click", function () { openService(null); });
  $("cancelService").addEventListener("click", function () { $("serviceDialog").close(); });
  $("serviceForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, body = {};
    ["name", "category", "plan", "period", "cost", "currency", "renews", "renewal", "dashboard", "notes"].forEach(function (k) { body[k] = f.elements[k].value; });
    var path = state.editing ? "/api/services/" + state.editing : "/api/services";
    api(path, { method: state.editing ? "PUT" : "POST", body: body })
      .then(function () { $("serviceDialog").close(); toast("حُفظ."); return load(); })
      .catch(function (e) { var p = $("formError"); p.textContent = e.message; p.hidden = false; });
  });
  var sel = $("refresh"), saved = "60";
  try { saved = localStorage.getItem("ops-refresh") || "60"; } catch (e) { /* private mode */ }
  sel.value = saved;
  sel.addEventListener("change", function () { setRefresh(Number(sel.value)); });
  setRefresh(Number(sel.value));
  document.addEventListener("visibilitychange", function () { if (!document.hidden && Number(sel.value) > 0) load(); });
  load();
})();
`;
