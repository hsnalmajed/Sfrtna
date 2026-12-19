// Ops: the owner's control centre memory (owner, 17 Dec 2026 — «Mission
// Control», batch 1). One SQLite-backed Durable Object, apart from Accounts so
// nothing here can touch a traveller's account or saved trips. Written by the
// Worker's 10-minute check (admin/checks.js) and read by the admin page
// (admin/router.js, admin.sfrtna.com behind Cloudflare Access) — never by the
// public site.
//
// What is kept, and nothing more:
//   runs       one row per check round: when, how long, manual or scheduled
//   results    each check of a round: passed?, milliseconds, a short detail
//              (kept 35 days: enough for the 30-day uptime figure)
//   state      each check now: failures in a row, since when, last success,
//              when the owner was last told, its open incident
//   incidents  a check that failed twice in a row, until it passes again or
//              the owner marks it solved
//   services   the subscriptions the owner enters by hand (plan, cost, next
//              renewal) — the code cannot know them
//   reminders  which renewal reminder (14 / 7 / 3 days) was already sent
//   alerts     what was sent to the owner (Telegram / email) and how it went
//   meta       small switches: the failure drill, the last manual round
//   supply     what each partner delivered to visitors (src/lib/supply.ts)
//   live       pages open now: one anonymous ping per open, visible page per
//              minute (src/lib/pulse.ts) — a count per minute, nothing else
//   answers    our routes' answers to real searches, and how many were empty
//   errlog     what broke: visitors' browsers / the apps (message + page) and
//              our server (HTTP 5xx + path), counted per 10 minutes
// No visitor, address, account or session is ever written here.

import { DurableObject } from "cloudflare:workers";

const DAY = 86_400_000;
const KEEP_RESULTS_DAYS = 35;
// Supply counts (section «التغطية والمخزون»): what reached visitors.
export const SUPPLY_CATS = new Set(["hotel", "flight", "airline", "activity", "esim"]);
const SUPPLY_KEEP_DAYS = 35;
const SUPPLY_MAX_ROWS = 3000;
const KEEP_ALERTS_DAYS = 90;
// Batch 2 (owner 18 Dec): pages open now, empty searches, the error log.
const LIVE_KEEP_MS = 2 * DAY;
const ANSWER_KINDS = new Set(["hotel", "flight", "discover", "activity"]);
const ANSWER_KEEP_DAYS = 35;
const ANSWER_MAX_PER_DAY = 5000;
export const ERROR_SOURCES = new Set(["web", "ios", "android", "api", "page"]);
export const ERROR_BUCKET_MS = 10 * 60_000;
const ERROR_KEEP_DAYS = 14;
const ERROR_MAX_PER_BUCKET = 400;
// A check must fail this many rounds in a row before the owner is told
// (owner: «فشل فحصين متتاليين» — no false alarms from one slow answer).
export const FAILS_TO_ALERT = 2;
// While a check stays down, remind once a day, not every 10 minutes.
const REMIND_EVERY = DAY;
const MANUAL_GAP_MS = 30_000;
export const RENEWAL_DAYS = [14, 7, 3];

const SERVICE_FIELDS = ["name", "category", "plan", "cost", "currency", "period", "renews", "renewal", "dashboard", "notes"];
const PLANS = new Set(["free", "paid"]);
const PERIODS = new Set(["month", "year", "once", "usage"]);
const RENEWALS = new Set(["auto", "manual"]);
const CURRENCIES = new Set(["USD", "SAR", "EUR"]);

function randomId() {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_");
}

const text = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

/** A subscription as the owner typed it, cleaned; null when it cannot be kept. */
export function cleanService(input) {
  if (!input || typeof input !== "object") return null;
  const name = text(input.name, 80);
  if (!name) return null;
  const cost = input.cost === "" || input.cost === null || input.cost === undefined ? null : Number(input.cost);
  if (cost !== null && !(Number.isFinite(cost) && cost >= 0 && cost <= 1_000_000)) return null;
  const renews = text(input.renews, 10);
  if (renews && !/^\d{4}-\d{2}-\d{2}$/.test(renews)) return null;
  let dashboard = text(input.dashboard, 300);
  if (dashboard) {
    try {
      const u = new URL(dashboard);
      if (u.protocol !== "https:") return null;
      dashboard = u.toString();
    } catch {
      return null;
    }
  }
  return {
    name,
    category: text(input.category, 40),
    plan: PLANS.has(input.plan) ? input.plan : "free",
    cost,
    currency: CURRENCIES.has(input.currency) ? input.currency : "USD",
    period: PERIODS.has(input.period) ? input.period : "month",
    renews: renews || null,
    renewal: RENEWALS.has(input.renewal) ? input.renewal : "manual",
    dashboard: dashboard || null,
    notes: text(input.notes, 300),
  };
}

/** Whole days from `today` (YYYY-MM-DD) to `date` (YYYY-MM-DD). */
export function daysUntil(date, today) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
}

export class Ops extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, ms INTEGER NOT NULL, source TEXT NOT NULL, ok INTEGER NOT NULL, critical_down INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS runs_at ON runs(at);
      CREATE TABLE IF NOT EXISTS results (run INTEGER NOT NULL, at INTEGER NOT NULL, check_id TEXT NOT NULL, ok INTEGER NOT NULL, ms INTEGER NOT NULL, detail TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS results_check ON results(check_id, at);
      CREATE INDEX IF NOT EXISTS results_at ON results(at);
      CREATE TABLE IF NOT EXISTS state (check_id TEXT PRIMARY KEY, name TEXT NOT NULL, grp TEXT NOT NULL, critical INTEGER NOT NULL, fails INTEGER NOT NULL, since INTEGER, last_ok INTEGER, last_run INTEGER NOT NULL, last_ms INTEGER NOT NULL, detail TEXT NOT NULL, alerted INTEGER, incident INTEGER);
      CREATE TABLE IF NOT EXISTS incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, check_id TEXT NOT NULL, name TEXT NOT NULL, opened INTEGER NOT NULL, closed INTEGER, closed_by TEXT, detail TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS incidents_opened ON incidents(opened);
      CREATE TABLE IF NOT EXISTS services (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, plan TEXT NOT NULL, cost REAL, currency TEXT NOT NULL, period TEXT NOT NULL, renews TEXT, renewal TEXT NOT NULL, dashboard TEXT, notes TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS reminders (service TEXT NOT NULL, renews TEXT NOT NULL, threshold INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (service, renews, threshold));
      CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, subject TEXT NOT NULL, telegram TEXT NOT NULL, email TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS alerts_at ON alerts(at);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS supply (day TEXT NOT NULL, cat TEXT NOT NULL, partner TEXT NOT NULL, item TEXT NOT NULL, scope TEXT NOT NULL, PRIMARY KEY (day, cat, partner, item)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS live (minute INTEGER PRIMARY KEY, n INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS answers (day TEXT NOT NULL, kind TEXT NOT NULL, scope TEXT NOT NULL, n INTEGER NOT NULL, empty INTEGER NOT NULL, PRIMARY KEY (day, kind, scope)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS errlog (bucket INTEGER NOT NULL, src TEXT NOT NULL, msg TEXT NOT NULL, path TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (bucket, src, msg, path)) WITHOUT ROWID;
    `);
  }

  /** One open, visible page said «still here» this minute (src/lib/pulse.ts). No identifier. */
  async liveAdd(now) {
    const minute = Math.floor(now / 60_000);
    this.sql.exec("INSERT INTO live (minute, n) VALUES (?, 1) ON CONFLICT(minute) DO UPDATE SET n = n + 1", minute);
    if (minute % 60 === 0) this.sql.exec("DELETE FROM live WHERE minute < ?", Math.floor((now - LIVE_KEEP_MS) / 60_000));
    return { ok: true };
  }

  /**
   * Pages open now = pings in the last COMPLETE minute (each open, visible
   * page pings once a minute), plus the busiest minute since `dayStartMs`.
   */
  async liveNow(now, dayStartMs) {
    const minute = Math.floor(now / 60_000);
    return {
      lastMinute: this.one("SELECT n FROM live WHERE minute = ?", minute - 1)?.n ?? 0,
      avg5: Math.round(((this.one("SELECT SUM(n) AS n FROM live WHERE minute >= ? AND minute < ?", minute - 5, minute)?.n ?? 0) / 5) * 10) / 10,
      peakToday: this.one("SELECT MAX(n) AS n FROM live WHERE minute >= ?", Math.floor(dayStartMs / 60_000))?.n ?? 0,
      since: ((m) => (m === null || m === undefined ? null : m * 60_000))(this.one("SELECT MIN(minute) AS m FROM live")?.m),
    };
  }

  /** One answer of ours to a real search (src/lib/supply.ts recordAnswer): kind, place, empty or not. */
  async answerAdd(day, kind, scope, empty) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day)) || !ANSWER_KINDS.has(kind)) return { ok: false };
    const place = String(scope ?? "").trim().slice(0, 40);
    const e = empty ? 1 : 0;
    const hit = this.written(this.sql.exec("UPDATE answers SET n = n + 1, empty = empty + ? WHERE day = ? AND kind = ? AND scope = ?", e, day, kind, place));
    if (!hit && (this.one("SELECT COUNT(*) AS c FROM answers WHERE day = ?", day)?.c ?? 0) < ANSWER_MAX_PER_DAY) {
      this.sql.exec("INSERT OR IGNORE INTO answers (day, kind, scope, n, empty) VALUES (?, ?, ?, 1, ?)", day, kind, place, e);
    }
    if (this.metaGet("answers_gc") !== day) {
      const cut = new Date(Date.parse(`${day}T00:00:00Z`) - ANSWER_KEEP_DAYS * DAY).toISOString().slice(0, 10);
      this.sql.exec("DELETE FROM answers WHERE day < ?", cut);
      this.metaSet("answers_gc", day);
    }
    return { ok: true };
  }

  /** Per kind: answers and empty ones today / 7 / 30 days, and the places that came back empty most (7 days). */
  async answersSummary(today) {
    const back = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - (n - 1) * DAY).toISOString().slice(0, 10);
    const d7 = back(7);
    const kinds = this.all(
      `SELECT kind,
              SUM(CASE WHEN day = ? THEN n ELSE 0 END) AS n1, SUM(CASE WHEN day = ? THEN empty ELSE 0 END) AS e1,
              SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS n7, SUM(CASE WHEN day >= ? THEN empty ELSE 0 END) AS e7,
              SUM(n) AS n30, SUM(empty) AS e30
         FROM answers WHERE day >= ? GROUP BY kind ORDER BY n7 DESC`,
      today, today, d7, d7, back(30),
    );
    const emptyPlaces = this.all(
      "SELECT kind, scope, SUM(empty) AS empty, SUM(n) AS n FROM answers WHERE day >= ? AND scope != '' GROUP BY kind, scope HAVING SUM(empty) > 0 ORDER BY SUM(empty) DESC LIMIT 30",
      d7,
    );
    return { today, since: this.one("SELECT MIN(day) AS day FROM answers")?.day ?? null, kinds, emptyPlaces };
  }

  /** What broke, counted per 10 minutes. Rows: [src, message, path]. */
  async errorAdd(now, rows) {
    if (!Array.isArray(rows)) return { ok: false };
    const bucket = Math.floor(now / ERROR_BUCKET_MS);
    let room = ERROR_MAX_PER_BUCKET - (this.one("SELECT COUNT(*) AS c FROM errlog WHERE bucket = ?", bucket)?.c ?? 0);
    for (const r of rows.slice(0, 5)) {
      if (!Array.isArray(r) || !ERROR_SOURCES.has(r[0])) continue;
      const msg = text(r[1], 160);
      const path = text(r[2], 100);
      if (!msg) continue;
      const hit = this.written(this.sql.exec("UPDATE errlog SET n = n + 1 WHERE bucket = ? AND src = ? AND msg = ? AND path = ?", bucket, r[0], msg, path));
      if (!hit && room > 0) {
        this.sql.exec("INSERT OR IGNORE INTO errlog (bucket, src, msg, path, n) VALUES (?, ?, ?, ?, 1)", bucket, r[0], msg, path);
        room--;
      }
    }
    if (bucket % 36 === 0) this.sql.exec("DELETE FROM errlog WHERE bucket < ?", Math.floor((now - ERROR_KEEP_DAYS * DAY) / ERROR_BUCKET_MS));
    return { ok: true };
  }

  /** Errors per source since a time (the 10-minute spike check reads the last COMPLETE 10 minutes). */
  async errorCounts(fromMs, toMs) {
    return Object.fromEntries(
      this.all(
        "SELECT src, SUM(n) AS n FROM errlog WHERE bucket >= ? AND bucket < ? GROUP BY src",
        Math.floor(fromMs / ERROR_BUCKET_MS), Math.floor(toMs / ERROR_BUCKET_MS),
      ).map((r) => [r.src, r.n]),
    );
  }

  /** The error log for the page: totals 24 h / 7 days per source, and the most frequent errors in 7 days. */
  async errorsSummary(now) {
    const b = (ms) => Math.floor(ms / ERROR_BUCKET_MS);
    const totals = this.all(
      "SELECT src, SUM(CASE WHEN bucket >= ? THEN n ELSE 0 END) AS h24, SUM(n) AS d7 FROM errlog WHERE bucket >= ? GROUP BY src",
      b(now - DAY), b(now - 7 * DAY),
    );
    const top = this.all(
      `SELECT src, msg, path, SUM(n) AS n, SUM(CASE WHEN bucket >= ? THEN n ELSE 0 END) AS h24, MAX(bucket) AS last
         FROM errlog WHERE bucket >= ? GROUP BY src, msg, path ORDER BY n DESC LIMIT 40`,
      b(now - DAY), b(now - 7 * DAY),
    ).map((r) => ({ ...r, last: r.last * ERROR_BUCKET_MS }));
    const first = this.one("SELECT MIN(bucket) AS b FROM errlog")?.b;
    return { totals, top, since: first === null || first === undefined ? null : first * ERROR_BUCKET_MS };
  }

  /**
   * What each partner delivered to visitors (src/lib/supply.ts, written as the
   * site answers a real search): one row per (Riyadh day, category, partner,
   * distinct item) — a hotel, an itinerary, an activity — so counts are of
   * DIFFERENT things, never the same hotel counted twice. Rows: [cat,
   * partner, item, scope]. Kept SUPPLY_KEEP_DAYS.
   */
  async supplyAdd(day, rows) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day)) || !Array.isArray(rows)) return { ok: false };
    const clip = (v, n) => String(v ?? "").trim().slice(0, n);
    let added = 0;
    for (const r of rows.slice(0, SUPPLY_MAX_ROWS)) {
      if (!Array.isArray(r)) continue;
      const cat = clip(r[0], 20);
      const partner = clip(r[1], 60);
      const item = clip(r[2], 160);
      if (!SUPPLY_CATS.has(cat) || !partner || !item) continue;
      this.sql.exec("INSERT OR IGNORE INTO supply (day, cat, partner, item, scope) VALUES (?, ?, ?, ?, ?)", day, cat, partner, item, clip(r[3], 40));
      added++;
    }
    if (this.metaGet("supply_gc") !== day) {
      const cut = new Date(Date.parse(`${day}T00:00:00Z`) - SUPPLY_KEEP_DAYS * DAY).toISOString().slice(0, 10);
      this.sql.exec("DELETE FROM supply WHERE day < ?", cut);
      this.metaSet("supply_gc", day);
    }
    return { ok: true, added };
  }

  /** Per category and partner: different items today, in 7 and in 30 days, and in how many places. */
  async supplySummary(today) {
    const back = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - (n - 1) * DAY).toISOString().slice(0, 10);
    const d7 = back(7);
    const d30 = back(30);
    const rows = this.all(
      `SELECT cat, partner,
              COUNT(DISTINCT CASE WHEN day = ? THEN item END) AS d1,
              COUNT(DISTINCT CASE WHEN day >= ? THEN item END) AS d7,
              COUNT(DISTINCT item) AS d30,
              COUNT(DISTINCT CASE WHEN day >= ? THEN NULLIF(scope, '') END) AS places7
         FROM supply WHERE day >= ? GROUP BY cat, partner ORDER BY cat, d7 DESC, partner`,
      today, d7, d7, d30,
    );
    return { today, since: this.one("SELECT MIN(day) AS day FROM supply")?.day ?? null, rows };
  }

  /** Rows an UPDATE changed (index writes counted too: test truthiness only, never === 1). */
  written(cursor) {
    cursor.toArray();
    return cursor.rowsWritten;
  }

  all(query, ...args) {
    return this.sql.exec(query, ...args).toArray();
  }

  one(query, ...args) {
    return this.all(query, ...args)[0] ?? null;
  }

  metaGet(k) {
    return this.one("SELECT v FROM meta WHERE k = ?", k)?.v ?? null;
  }

  metaSet(k, v) {
    if (v === null) this.sql.exec("DELETE FROM meta WHERE k = ?", k);
    else this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v));
  }

  /** The failure drill (owner's test of the alert path): on → the «drill» check fails each round. */
  async drill(on) {
    if (on === true || on === false) this.metaSet("drill", on ? "1" : null);
    return this.metaGet("drill") === "1";
  }

  /** One manual round at most every 30 s (the «فحص شامل الآن» button). */
  async takeManualSlot(now) {
    const last = Number(this.metaGet("manual_at") || 0);
    if (now - last < MANUAL_GAP_MS) return false;
    this.metaSet("manual_at", now);
    return true;
  }

  /**
   * Keep one round of checks and decide what the owner must be told:
   *   down       a check that has now failed FAILS_TO_ALERT rounds in a row (new incident)
   *   stillDown  a check down for a day since the last word about it
   *   back       a check that passes again after an incident (closed)
   * Each check: { id, name, group, critical, ok, ms, detail }.
   */
  async recordRun(checks, source, now, ms) {
    const criticalDown = checks.filter((c) => c.critical && !c.ok).length;
    const run = this.one(
      "INSERT INTO runs (at, ms, source, ok, critical_down) VALUES (?, ?, ?, ?, ?) RETURNING id",
      now, Math.round(ms), source === "manual" ? "manual" : "cron", checks.every((c) => c.ok) ? 1 : 0, criticalDown,
    ).id;
    const down = [];
    const stillDown = [];
    const back = [];
    for (const c of checks) {
      const detail = text(c.detail, 300);
      this.sql.exec("INSERT INTO results (run, at, check_id, ok, ms, detail) VALUES (?, ?, ?, ?, ?, ?)", run, now, c.id, c.ok ? 1 : 0, Math.round(c.ms), detail);
      const prev = this.one("SELECT * FROM state WHERE check_id = ?", c.id);
      const fails = c.ok ? 0 : (prev?.fails ?? 0) + 1;
      let alerted = prev?.alerted ?? null;
      let incident = prev?.incident ?? null;
      const since = c.ok ? null : (prev?.since ?? now);
      if (c.ok) {
        if (incident) {
          this.sql.exec("UPDATE incidents SET closed = ?, closed_by = 'auto' WHERE id = ? AND closed IS NULL", now, incident);
          back.push({ id: c.id, name: c.name, downFor: prev?.since ? now - prev.since : null });
        }
        incident = null;
        alerted = null;
      } else if (fails >= FAILS_TO_ALERT) {
        if (!incident) {
          incident = this.one(
            "INSERT INTO incidents (check_id, name, opened, detail) VALUES (?, ?, ?, ?) RETURNING id",
            c.id, c.name, since, detail,
          ).id;
          alerted = now;
          down.push({ id: c.id, name: c.name, critical: Boolean(c.critical), detail, fails });
        } else if (alerted && now - alerted >= REMIND_EVERY) {
          alerted = now;
          stillDown.push({ id: c.id, name: c.name, critical: Boolean(c.critical), detail, since });
        }
      }
      this.sql.exec(
        `INSERT INTO state (check_id, name, grp, critical, fails, since, last_ok, last_run, last_ms, detail, alerted, incident)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(check_id) DO UPDATE SET name = excluded.name, grp = excluded.grp, critical = excluded.critical,
           fails = excluded.fails, since = excluded.since, last_ok = excluded.last_ok, last_run = excluded.last_run,
           last_ms = excluded.last_ms, detail = excluded.detail, alerted = excluded.alerted, incident = excluded.incident`,
        c.id, c.name, c.group, c.critical ? 1 : 0, fails, since, c.ok ? now : (prev?.last_ok ?? null), now, Math.round(c.ms), detail, alerted, incident,
      );
    }
    // A check no longer run (the drill switched off, a check removed): its
    // row and open incident go, so the page never shows a stale failure.
    const ids = new Set(checks.map((c) => c.id));
    for (const row of this.all("SELECT check_id, incident FROM state")) {
      if (ids.has(row.check_id)) continue;
      if (row.incident) this.sql.exec("UPDATE incidents SET closed = ?, closed_by = 'removed' WHERE id = ? AND closed IS NULL", now, row.incident);
      this.sql.exec("DELETE FROM state WHERE check_id = ?", row.check_id);
    }
    this.sql.exec("DELETE FROM results WHERE at < ?", now - KEEP_RESULTS_DAYS * DAY);
    this.sql.exec("DELETE FROM runs WHERE at < ?", now - KEEP_RESULTS_DAYS * DAY);
    this.sql.exec("DELETE FROM alerts WHERE at < ?", now - KEEP_ALERTS_DAYS * DAY);
    return { run, down, stillDown, back };
  }

  /** For the hourly GitHub monitor: is the 10-minute round still running? Times and counts only. */
  async heartbeat() {
    const last = this.one("SELECT at, source FROM runs WHERE source = 'cron' ORDER BY at DESC LIMIT 1");
    return {
      lastCronAt: last?.at ?? null,
      openIncidents: this.one("SELECT COUNT(*) AS n FROM incidents WHERE closed IS NULL")?.n ?? 0,
    };
  }

  /** The owner marks an incident solved by hand («تم الحل»). */
  async resolveIncident(id, now) {
    const row = this.one("SELECT * FROM incidents WHERE id = ? AND closed IS NULL", Number(id));
    if (!row) return false;
    this.sql.exec("UPDATE incidents SET closed = ?, closed_by = 'owner' WHERE id = ?", now, row.id);
    // No reminder for it until it fails twice again.
    this.sql.exec("UPDATE state SET incident = NULL, alerted = NULL, fails = 0 WHERE check_id = ? AND incident = ?", row.check_id, row.id);
    return true;
  }

  async logAlert(kind, subject, result, now) {
    this.sql.exec(
      "INSERT INTO alerts (at, kind, subject, telegram, email) VALUES (?, ?, ?, ?, ?)",
      now, text(kind, 30), text(subject, 200), text(result?.telegram ?? "off", 120), text(result?.email ?? "off", 120),
    );
  }

  async servicesList() {
    return this.all("SELECT * FROM services ORDER BY (renews IS NULL), renews, name");
  }

  /** Add (no id) or change (id) a subscription; returns the row, or null when refused. */
  async serviceSave(id, input, now) {
    const s = cleanService(input);
    if (!s) return null;
    if (id) {
      const prev = this.one("SELECT id, renews FROM services WHERE id = ?", String(id));
      if (!prev) return null;
      this.sql.exec(
        `UPDATE services SET ${SERVICE_FIELDS.map((f) => `${f} = ?`).join(", ")}, updated = ? WHERE id = ?`,
        ...SERVICE_FIELDS.map((f) => s[f]), now, prev.id,
      );
      // A new renewal date starts its reminders afresh.
      if (prev.renews !== s.renews) this.sql.exec("DELETE FROM reminders WHERE service = ?", prev.id);
      return this.one("SELECT * FROM services WHERE id = ?", prev.id);
    }
    if ((this.one("SELECT COUNT(*) AS n FROM services")?.n ?? 0) >= 200) return null;
    const newId = randomId();
    this.sql.exec(
      `INSERT INTO services (id, ${SERVICE_FIELDS.join(", ")}, updated) VALUES (?, ${SERVICE_FIELDS.map(() => "?").join(", ")}, ?)`,
      newId, ...SERVICE_FIELDS.map((f) => s[f]), now,
    );
    return this.one("SELECT * FROM services WHERE id = ?", newId);
  }

  async serviceDelete(id) {
    const row = this.one("SELECT id FROM services WHERE id = ?", String(id));
    if (!row) return false;
    this.sql.exec("DELETE FROM services WHERE id = ?", row.id);
    this.sql.exec("DELETE FROM reminders WHERE service = ?", row.id);
    return true;
  }

  /**
   * Renewal reminders due today (14 / 7 / 3 days before), each sent once per
   * renewal date. A date already inside 7 days sends the 7-day one only and
   * counts the 14-day one as passed.
   */
  async renewalsDue(today, now) {
    const due = [];
    for (const s of this.all("SELECT id, name, renews, renewal, cost, currency, period FROM services WHERE renews IS NOT NULL")) {
      const days = daysUntil(s.renews, today);
      if (days < 0) continue;
      const hit = RENEWAL_DAYS.filter((t) => days <= t);
      if (!hit.length) continue;
      const smallest = Math.min(...hit);
      if (this.one("SELECT 1 AS x FROM reminders WHERE service = ? AND renews = ? AND threshold = ?", s.id, s.renews, smallest)) continue;
      for (const t of hit) this.sql.exec("INSERT OR IGNORE INTO reminders (service, renews, threshold, at) VALUES (?, ?, ?, ?)", s.id, s.renews, t, now);
      due.push({ ...s, days, threshold: smallest });
    }
    return due;
  }

  /** Everything the admin page draws for sections 1, 5 and 6 — measured rows only. */
  async overview(now) {
    const state = this.all("SELECT * FROM state ORDER BY grp, critical DESC, name");
    const since24 = now - DAY;
    const since30 = now - 30 * DAY;
    const rate = (from) =>
      Object.fromEntries(
        this.all("SELECT check_id, SUM(ok) AS ok, COUNT(*) AS n FROM results WHERE at >= ? GROUP BY check_id", from).map((r) => [r.check_id, { ok: r.ok, n: r.n }]),
      );
    const uptime = (from) => this.one("SELECT COUNT(*) AS n, SUM(CASE WHEN critical_down = 0 THEN 1 ELSE 0 END) AS ok FROM runs WHERE at >= ?", from);
    return {
      now,
      lastRun: this.one("SELECT at, ms, source FROM runs ORDER BY at DESC LIMIT 1"),
      firstRun: this.one("SELECT MIN(at) AS at FROM runs")?.at ?? null,
      state,
      rate24: rate(since24),
      uptime24: uptime(since24),
      uptime30: uptime(since30),
      incidents: this.all("SELECT * FROM incidents ORDER BY (closed IS NOT NULL), opened DESC LIMIT 30"),
      alerts: this.all("SELECT * FROM alerts ORDER BY at DESC LIMIT 15"),
      services: await this.servicesList(),
      drill: this.metaGet("drill") === "1",
    };
  }
}
