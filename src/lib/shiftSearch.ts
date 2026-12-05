/**
 * The same flight search moved by `days` (both dates), as a results-page
 * address inside Sfrtna — the recovery offered when no source returned a
 * live price (owner 5 Dec 2026: never a list of other sites instead of
 * prices). Null when the new departure would be before `today`, or when the
 * address does not carry a search we can read.
 *
 * Both places that hold the dates move together: the hash (`departDate`,
 * `returnDate`, read by our page) and `flightSearch` (ORIGIN DDMM DEST [DDMM]
 * …, read by the partner widget before it loads).
 */
export function shiftedSearchUrl(href: string, days: number, today: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const out = hash.get("departDate") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out)) return null;
  const move = (iso: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const newOut = move(out);
  if (newOut < today) return null;
  hash.set("departDate", newOut);
  const back = hash.get("returnDate") || "";
  const newBack = /^\d{4}-\d{2}-\d{2}$/.test(back) ? move(back) : "";
  if (newBack) hash.set("returnDate", newBack);

  const code = url.searchParams.get("flightSearch");
  if (code) {
    const ddmm = (iso: string) => iso.slice(8, 10) + iso.slice(5, 7);
    const m = /^([A-Z]{3})(\d{4})([A-Z]{3})(\d{4})?(.*)$/.exec(code);
    if (!m) return null;
    url.searchParams.set("flightSearch", `${m[1]}${ddmm(newOut)}${m[3]}${m[4] && newBack ? ddmm(newBack) : m[4] ?? ""}${m[5]}`);
  }
  url.hash = hash.toString();
  return url.toString();
}
