/**
 * Sharper card photos on sharp phone screens.
 *
 * Card photos are stored as Pexels' 640-wide file. Our city cards are tall
 * (3:4) and the photos wide (about 3:2), so `object-cover` draws a photo
 * about twice as wide as the card: a two-per-row card on a 3× phone needs a
 * file ~1,000 px wide, and the 640 file showed blurry (ux-audit ×1.6–1.9).
 *
 * `cardSrcSet` offers the same photo at 640/960/1280 from Pexels' own
 * resizer (no extra API call — the stored address only changes its `w=`).
 * The `sizes` values below already include that "twice the card" factor,
 * so the browser fetches no more than it needs.
 */

const WIDTHS = [640, 960, 1280];

/** Tall card in a 2 / 3 / 4–6 column grid (city and country cards). */
export const TALL_CARD_GRID = "(min-width: 1024px) 600px, (min-width: 640px) 66vw, 100vw";

/** Tall card in the home strip (fixed ~11 rem wide). */
export const TALL_CARD_STRIP = "384px";

/** srcSet for a stored Pexels card photo; undefined for any other address. */
export function cardSrcSet(src?: string): string | undefined {
  if (!src || !src.includes("images.pexels.com/") || !/[?&]w=\d+/.test(src)) return undefined;
  return WIDTHS.map((w) => `${src.replace(/([?&])w=\d+/, `$1w=${w}`)} ${w}w`).join(", ");
}

/**
 * A card photo that must show its author (owner 30 Nov: Commons covers for
 * the cities with no other photo, with a small «📷 author» on the card).
 * The credit rides in the address's #fragment, which the browser never sends,
 * so every list that passes card photos as plain strings (home, seasons,
 * discover, map pins) carries it with no change; `Photo` draws it.
 */
const CREDIT = "#sfr-credit=";

export function withCredit(url: string, credit: string): string {
  return credit ? `${url}${CREDIT}${encodeURIComponent(credit)}` : url;
}

/** The address without the credit, and the credit (or ""). */
export function splitCredit(src: string): { url: string; credit: string } {
  const i = src.indexOf(CREDIT);
  if (i < 0) return { url: src, credit: "" };
  let credit = "";
  try {
    credit = decodeURIComponent(src.slice(i + CREDIT.length));
  } catch {
    /* a broken credit is dropped, the photo still shows */
  }
  return { url: src.slice(0, i), credit };
}
