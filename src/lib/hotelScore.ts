/**
 * One rating per hotel, the same number on its card and on its page
 * (owner, 10 Dec 2026: «two different ratings, which is right?»).
 *
 * Rule: Google's guest rating (out of 5) first; Agoda's (out of 10) only
 * when Google's is missing. Each is shown on its own scale with its source
 * named, never converted: 8.6/10 halved to 4.3 was a number no site shows.
 * Sorting and filters compare on a 0–5 value (`hotelScore5`).
 *
 * The source is settled once, where the traveller first sees the hotel (the
 * list), and travels with the hotel's snapshot to its page (`pinScore`), so
 * the page never swaps the card's figure for another one while it loads.
 */
export type ScoreSource = "google" | "agoda";

export interface HotelScore {
  value: number;
  scale: 5 | 10;
  /** How many reviews the figure rests on, when the source says. */
  count: number | null;
  source: ScoreSource;
}

interface Rated {
  rating: number | null;
  reviews: number | null;
  score?: HotelScore | null;
}

/** The hotel's one rating: the pinned one, else Google's, else none. */
export function hotelScore(h: Rated): HotelScore | null {
  if (h.score && h.score.value > 0) return h.score;
  if (h.rating && h.rating > 0) return { value: h.rating, scale: 5, count: h.reviews || null, source: "google" };
  return null;
}

/** Agoda's own score (out of 10) as the hotel's rating, for hotels Google's list lacks. */
export function agodaScore(rating: number | null | undefined, reviews: number | null | undefined): HotelScore | null {
  return rating && rating > 0 ? { value: rating, scale: 10, count: reviews || null, source: "agoda" } : null;
}

/** The rating on a 0–5 scale, for sorting, filters and the rating word. */
export function hotelScore5(h: Rated): number | null {
  const s = hotelScore(h);
  return s ? (s.scale === 10 ? s.value / 2 : s.value) : null;
}

/** The hotel with its rating settled, as the list shows it: kept in its snapshot. */
export function pinScore<T extends Rated>(h: T): T {
  const s = hotelScore(h);
  return s ? { ...h, score: s } : h;
}
