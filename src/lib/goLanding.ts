/**
 * The partner address of a /api/go/* exit: `l` = base64url (written by our
 * pages: an address readable in the link is rewritten by Stay22's LinkSwap
 * into its own, 3 Dec), else `landing` = plain (older links, checks).
 */
export function goLanding(sp: URLSearchParams): string {
  const l = sp.get("l") || "";
  if (l && /^[A-Za-z0-9_-]{8,4000}$/.test(l)) {
    try {
      return atob(l.replace(/-/g, "+").replace(/_/g, "/"));
    } catch {
      return "";
    }
  }
  return sp.get("landing") || "";
}

/** base64url of an address, for `l=`. */
export function goParam(landing: string): string {
  const b64 = typeof btoa === "function" ? btoa(landing) : Buffer.from(landing).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
