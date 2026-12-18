// node --test admin/admin.test.mjs — the control centre's pure parts:
// the Access token check (real RSA signatures), the alert texts and the
// status verdict. The Durable Object and the cron are tested in workerd
// (see the batch-1 hand-off in docs/START_HERE.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { _resetKeyCache, teamOrigin, verifyAccessJwt } from "./access.js";
import { renewalMessage, runMessages } from "./alerts.js";
import { buildStatus, riyadhDay } from "./router.js";

const TEAM = "https://sfrtna-test.cloudflareaccess.com";
const AUD = "aud-123";
const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

async function keyPair(kid) {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return { pair, jwk: { ...jwk, kid } };
}

async function sign(privateKey, header, payload) {
  const data = `${enc(header)}.${enc(payload)}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(data));
  return `${data}.${Buffer.from(sig).toString("base64url")}`;
}

const now = Math.floor(Date.now() / 1000);
const good = { iss: TEAM, aud: [AUD], email: "owner@example.com", exp: now + 600, nbf: now - 10, iat: now - 10 };

test("Access token: valid, and every way it must be refused", async () => {
  _resetKeyCache();
  const a = await keyPair("k1");
  const other = await keyPair("k1"); // same kid, different key → bad signature
  let certCalls = 0;
  const fetcher = async (url) => {
    certCalls++;
    assert.equal(url, `${TEAM}/cdn-cgi/access/certs`);
    return new Response(JSON.stringify({ keys: [a.jwk] }), { status: 200 });
  };
  const opts = { teamDomain: TEAM, aud: AUD, fetcher, allowedEmails: ["Owner@Example.com"] };
  const h = { alg: "RS256", kid: "k1" };

  assert.deepEqual(await verifyAccessJwt(await sign(a.pair.privateKey, h, good), opts), { ok: true, email: "owner@example.com" });
  assert.equal(certCalls, 1, "keys are cached");
  await verifyAccessJwt(await sign(a.pair.privateKey, h, good), opts);
  assert.equal(certCalls, 1);

  const why = async (token, o = opts) => (await verifyAccessJwt(token, o)).why;
  assert.equal(await why(undefined), "no_token");
  assert.equal(await why("a.b"), "no_token");
  assert.equal(await why(await sign(other.pair.privateKey, h, good)), "signature");
  assert.equal(await why(await sign(a.pair.privateKey, h, { ...good, aud: ["other"] })), "audience");
  assert.equal(await why(await sign(a.pair.privateKey, h, { ...good, iss: "https://evil.cloudflareaccess.com" })), "issuer");
  assert.equal(await why(await sign(a.pair.privateKey, h, { ...good, exp: now - 3600 })), "expired");
  assert.equal(await why(await sign(a.pair.privateKey, h, { ...good, nbf: now + 3600 })), "not_yet");
  assert.equal(await why(await sign(a.pair.privateKey, h, { ...good, email: "someone@else.com" })), "email");
  assert.equal(await why(await sign(a.pair.privateKey, { alg: "HS256", kid: "k1" }, good)), "alg");
  assert.equal(await why(await sign(a.pair.privateKey, { alg: "none" }, good)), "alg");
  // Tampered payload with the original signature.
  const t = (await sign(a.pair.privateKey, h, good)).split(".");
  t[1] = enc({ ...good, email: "owner@example.com", exp: now + 99999 });
  assert.equal(await why(t.join(".")), "signature");
  // Settings missing → closed, never open.
  assert.equal(await why(await sign(a.pair.privateKey, h, good), { ...opts, aud: "" }), "not_configured");
  assert.equal(await why(await sign(a.pair.privateKey, h, good), { ...opts, teamDomain: "" }), "not_configured");
  assert.equal(await why(await sign(a.pair.privateKey, h, good), { ...opts, teamDomain: "http://plain.example" }), "not_configured");
});

test("Access token: unknown kid re-reads the keys once (rotation), then refuses", async () => {
  _resetKeyCache();
  const a = await keyPair("old");
  const b = await keyPair("new");
  let keys = [a.jwk];
  let calls = 0;
  const fetcher = async () => {
    calls++;
    return new Response(JSON.stringify({ keys }), { status: 200 });
  };
  const opts = { teamDomain: TEAM, aud: AUD, fetcher };
  assert.equal((await verifyAccessJwt(await sign(a.pair.privateKey, { alg: "RS256", kid: "old" }, good), opts)).ok, true);
  keys = [a.jwk, b.jwk];
  assert.equal((await verifyAccessJwt(await sign(b.pair.privateKey, { alg: "RS256", kid: "new" }, good), opts)).ok, true);
  assert.equal(calls, 2);
  assert.equal((await verifyAccessJwt(await sign(b.pair.privateKey, { alg: "RS256", kid: "gone" }, good), opts)).why, "unknown_key");
  const down = { ...opts, fetcher: async () => new Response("x", { status: 500 }) };
  _resetKeyCache();
  assert.equal((await verifyAccessJwt(await sign(a.pair.privateKey, { alg: "RS256", kid: "old" }, good), down)).why, "keys_unavailable");
});

test("teamOrigin accepts the forms the owner may paste", () => {
  assert.equal(teamOrigin("sfrtna.cloudflareaccess.com"), "https://sfrtna.cloudflareaccess.com");
  assert.equal(teamOrigin("https://sfrtna.cloudflareaccess.com/"), "https://sfrtna.cloudflareaccess.com");
  assert.equal(teamOrigin(""), "");
  assert.equal(teamOrigin("http://x.com"), "");
});

test("alert texts: down / still down / back / renewals", () => {
  const msgs = runMessages({
    down: [{ id: "agoda", name: "أسعار الفنادق (Agoda)", critical: true, detail: "أعاد صفر فنادق", fails: 2 }],
    stillDown: [],
    back: [{ id: "rates", name: "تحويل العملات", downFor: 3_600_000 }],
  });
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].kind, "down-critical");
  assert.match(msgs[0].title, /عطل حرج/);
  assert.match(msgs[0].lines[0], /فشل 2 مرات متتالية/);
  assert.equal(msgs[1].kind, "recovered");
  assert.match(msgs[1].lines[0], /توقف 1 ساعة/);
  assert.deepEqual(runMessages({ down: [], stillDown: [], back: [] }), []);
  assert.equal(renewalMessage([]), null);
  const r = renewalMessage([{ name: "Apple Developer", days: 7, renews: "2027-01-01", renewal: "auto", cost: 99, currency: "USD" }]);
  assert.match(r.lines[0], /بعد 7 يوم/);
  assert.match(r.lines[0], /تجديد تلقائي — 99 USD/);
});

test("status verdict comes only from measured rows", () => {
  const now = Date.parse("2026-12-17T09:00:00Z");
  const base = { lastRun: { at: now - 5 * 60_000 }, state: [], services: [], drill: false };
  const ch = { telegram: true, email: true };
  assert.equal(buildStatus(base, ch, now).level, "ok");
  assert.equal(buildStatus({ ...base, lastRun: null }, ch, now).level, "warn");
  assert.equal(buildStatus({ ...base, lastRun: { at: now - 60 * 60_000 } }, ch, now).level, "critical");
  const failing = (critical, fails) => ({ ...base, state: [{ name: "x", critical, fails, detail: "d", last_ms: 10 }] });
  assert.equal(buildStatus(failing(1, 2), ch, now).level, "critical");
  assert.equal(buildStatus(failing(0, 2), ch, now).level, "warn");
  assert.equal(buildStatus(failing(1, 1), ch, now).level, "warn", "one failure waits for confirmation");
  const svc = (renews) => ({ ...base, services: [{ name: "Domain", renews, renewal: "manual" }] });
  assert.equal(buildStatus(svc("2026-12-30"), ch, now).level, "warn");
  assert.equal(buildStatus(svc("2027-03-01"), ch, now).level, "ok");
  assert.equal(buildStatus(base, { telegram: false, email: false }, now).level, "warn");
  assert.equal(buildStatus({ ...base, drill: true }, ch, now).level, "warn");
});

test("Riyadh day turns at 21:00 UTC", () => {
  assert.equal(riyadhDay(Date.parse("2026-12-17T20:59:00Z")), "2026-12-17");
  assert.equal(riyadhDay(Date.parse("2026-12-17T21:00:00Z")), "2026-12-18");
});

// ── Batch 2: the error-rate check and Riyadh midnight ──
import { CLIENT_ERRORS_MAX, SERVER_ERRORS_MAX, errorRateVerdict } from "./checks.js";
import { riyadhMidnight } from "./router.js";

test("error rate: quiet passes with its counts, a burst fails", () => {
  assert.match(errorRateVerdict({}), /الخادم 0 · الزوار والتطبيقات 0/);
  assert.match(errorRateVerdict({ api: 2, page: 1, web: 5, ios: 1 }), /الخادم 3 · الزوار والتطبيقات 6/);
  assert.throws(() => errorRateVerdict({ api: SERVER_ERRORS_MAX - 1, page: 1 }), /أخطاء الخادم/);
  assert.throws(() => errorRateVerdict({ web: CLIENT_ERRORS_MAX - 2, android: 2 }), /أخطاء الزوار/);
});

test("Riyadh midnight: 21:00 UTC the day before", () => {
  // 18 Dec 01:30 Riyadh = 17 Dec 22:30 UTC → midnight 17 Dec 21:00 UTC.
  assert.equal(new Date(riyadhMidnight(Date.parse("2026-12-17T22:30:00Z"))).toISOString(), "2026-12-17T21:00:00.000Z");
  assert.equal(new Date(riyadhMidnight(Date.parse("2026-12-18T20:59:00Z"))).toISOString(), "2026-12-17T21:00:00.000Z");
});
