// Who may open the control centre (admin.sfrtna.com).
//
// Layer 1 is Cloudflare Access in front of the hostname: nobody reaches the
// Worker there without signing in (one-time code to the owner's address).
// Layer 2 is here: every request — page, files and API — must carry the
// token Access adds (Cf-Access-Jwt-Assertion), and the Worker checks its
// signature against the team's published keys, its issuer, audience and
// expiry. ctx.access cannot be used: Workers with Static Assets (this site)
// do not receive it (Cloudflare docs, «ctx.access limitations»).
// Layer 3, optional: ADMIN_EMAILS (comma list, Runtime var) — only those
// addresses, even if the Access policy were widened by mistake.
//
// Missing settings fail CLOSED: without ACCESS_TEAM_DOMAIN and ACCESS_AUD
// the page answers 503, never «open».

const KEYS_TTL_MS = 60 * 60 * 1000;
const SKEW_S = 60;
let keyCache = { url: "", at: 0, keys: [] };

const b64urlBytes = (s) => {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

/** "https://team.cloudflareaccess.com/" or "team.cloudflareaccess.com" → "https://team.cloudflareaccess.com". */
export function teamOrigin(value) {
  const v = String(value || "").trim().replace(/\/+$/, "");
  if (!v) return "";
  const withScheme = /^https?:\/\//.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "https:" ? u.origin : "";
  } catch {
    return "";
  }
}

async function accessKeys(origin, fetcher) {
  const url = `${origin}/cdn-cgi/access/certs`;
  if (keyCache.url === url && Date.now() - keyCache.at < KEYS_TTL_MS && keyCache.keys.length) return keyCache.keys;
  const res = await fetcher(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const body = await res.json();
  const keys = Array.isArray(body?.keys) ? body.keys : [];
  keyCache = { url, at: Date.now(), keys };
  return keys;
}

/**
 * Checks an Access token. Returns { ok: true, email } or { ok: false, why }.
 * `opts.fetcher` (tests) replaces fetch for the team's keys; `opts.now` (s).
 */
export async function verifyAccessJwt(token, { teamDomain, aud, allowedEmails = [], fetcher = (u, i) => fetch(u, i), now } = {}) {
  const origin = teamOrigin(teamDomain);
  if (!origin || !aud) return { ok: false, why: "not_configured" };
  if (typeof token !== "string" || token.split(".").length !== 3) return { ok: false, why: "no_token" };
  const [h, p, s] = token.split(".");
  let header;
  let payload;
  try {
    header = b64urlJson(h);
    payload = b64urlJson(p);
  } catch {
    return { ok: false, why: "malformed" };
  }
  if (header?.alg !== "RS256" || !header.kid) return { ok: false, why: "alg" };
  let keys;
  try {
    keys = await accessKeys(origin, fetcher);
  } catch {
    return { ok: false, why: "keys_unavailable" };
  }
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    // Keys rotate: ask once more before refusing.
    keyCache = { url: "", at: 0, keys: [] };
    try {
      keys = await accessKeys(origin, fetcher);
    } catch {
      return { ok: false, why: "keys_unavailable" };
    }
    jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return { ok: false, why: "unknown_key" };
  }
  let valid = false;
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(s), new TextEncoder().encode(`${h}.${p}`));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, why: "signature" };
  const t = now ?? Math.floor(Date.now() / 1000);
  if (teamOrigin(payload.iss) !== origin) return { ok: false, why: "issuer" };
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) return { ok: false, why: "audience" };
  if (typeof payload.exp !== "number" || payload.exp + SKEW_S < t) return { ok: false, why: "expired" };
  if (typeof payload.nbf === "number" && payload.nbf - SKEW_S > t) return { ok: false, why: "not_yet" };
  const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
  const allow = allowedEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.includes(email)) return { ok: false, why: "email" };
  return { ok: true, email };
}

/** The request's verdict, from the Worker's settings (env). */
export function checkAdminRequest(request, env, fetcher) {
  return verifyAccessJwt(request.headers.get("cf-access-jwt-assertion"), {
    teamDomain: env?.ACCESS_TEAM_DOMAIN,
    aud: env?.ACCESS_AUD,
    allowedEmails: String(env?.ADMIN_EMAILS || "").split(","),
    ...(fetcher ? { fetcher } : {}),
  });
}

/** For tests: forget the cached keys. */
export function _resetKeyCache() {
  keyCache = { url: "", at: 0, keys: [] };
}
