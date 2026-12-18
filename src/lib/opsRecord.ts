// Control centre, batch 2 (owner 18 Dec 2026): what the site writes into the
// Ops store (ops.js) besides the partners' supply (src/lib/supply.ts):
//   - live: «still here» from an open, visible page, once a minute (no id)
//   - errors: what broke in a visitor's browser or the apps (sent by
//     src/lib/pulse.ts through /api/stats, cleaned twice)
//   - answers: each answer of ours to a real search, and whether it was empty
// Fire-and-forget like supply: the answer never waits (ctx.waitUntil), any
// failure is swallowed, and our own checks (smoke token) are not counted.
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** The Riyadh calendar day (UTC+3), as the control centre counts days (same as supply.ts). */
const riyadhDay = (ms = Date.now()): string => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 10);

export type AnswerKind = "hotel" | "flight" | "discover" | "activity";
export type ClientErrorSource = "web" | "ios" | "android";
const CLIENT_SOURCES = new Set<string>(["web", "ios", "android"]);

interface OpsStub {
  liveAdd(now: number): Promise<unknown>;
  errorAdd(now: number, rows: [string, string, string][]): Promise<unknown>;
  answerAdd(day: string, kind: AnswerKind, scope: string, empty: boolean): Promise<unknown>;
}
interface OpsNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): OpsStub;
}

function isOwnCheck(req: Request): boolean {
  const smoke = process.env.SMOKE_TOKEN;
  return Boolean(smoke && req.headers.get("x-sfrtna-smoke") === smoke);
}

function write(req: Request, job: (ops: OpsStub) => Promise<unknown>): void {
  if (isOwnCheck(req)) return;
  try {
    const { env, ctx } = getCloudflareContext();
    const ns = (env as unknown as { OPS?: OpsNamespace }).OPS;
    if (!ns) return;
    ctx.waitUntil(job(ns.get(ns.idFromName("ops"))).catch(() => undefined));
  } catch {
    // `next dev`, or no request context: nothing to record.
  }
}

/** An open, visible page said «still here» (src/lib/pulse.ts). */
export function recordLive(req: Request): void {
  write(req, (ops) => ops.liveAdd(Date.now()));
}

/**
 * An error text as it is kept: no web address, e-mail or long number (they
 * could carry a search or a person), one line, 160 characters.
 */
export function cleanErrorText(v: unknown, max = 160): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/https?:\/\/\S+/gi, "<url>")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
    .replace(/\d{5,}/g, "#")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** A page path as it is kept: the path only, ids folded, 100 characters. */
export function cleanErrorPath(v: unknown): string {
  if (typeof v !== "string" || !v.startsWith("/")) return "";
  return v.split(/[?#]/)[0].replace(/\d{5,}/g, "#").slice(0, 100);
}

/** Up to 3 errors from one beacon: [source, message, path]. Returns how many were kept. */
export function recordClientErrors(req: Request, raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  const rows: [string, string, string][] = [];
  for (const item of raw.slice(0, 3)) {
    if (!Array.isArray(item)) continue;
    const src = String(item[0]);
    const msg = cleanErrorText(item[1]);
    if (!CLIENT_SOURCES.has(src) || !msg) continue;
    rows.push([src, msg, cleanErrorPath(item[2])]);
  }
  if (rows.length) write(req, (ops) => ops.errorAdd(Date.now(), rows));
  return rows.length;
}

/** One answer of ours to a real search: what kind, where, and whether it was empty. */
export function recordAnswer(req: Request, kind: AnswerKind, scope: string, count: number): void {
  write(req, (ops) => ops.answerAdd(riyadhDay(), kind, scope.trim().slice(0, 40), !(count > 0)));
}
