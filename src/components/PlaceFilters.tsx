"use client";

import { useDictionary } from "@/lib/dict/context";
import { PIN_STYLES, type PinCategory } from "@/lib/pinStyles";
import { FEATURED_MIN, featuredCountOf, placeKinds, type PlaceFilter, type PlaceListItem } from "@/components/CityPlacesExplorer";

/**
 * «المعالم»'s filters on one line (owner 9 Dec): the kinds of place in one
 * group, «الأبرز / الكل» in another, side by side. What they choose applies to
 * the list and the map alike (CityPlacesView).
 *
 * «الأبرز» shows only when the chosen kind has enough of our guide's places
 * (FEATURED_MIN); a lone kind needs no choice, so its group is left out.
 */
export default function PlaceFilters({
  places,
  filter,
  onChange,
  kindLabels,
  featuredLabel,
  allLabel,
}: {
  places: PlaceListItem[];
  filter: PlaceFilter;
  onChange: (next: PlaceFilter) => void;
  kindLabels: Record<PinCategory, string>;
  /** Our guide's labels; without a guide there is no «الأبرز». */
  featuredLabel?: string;
  allLabel?: string;
}) {
  const t = useDictionary().attractions;
  const kinds = placeKinds(places);
  const featured = featuredCountOf(places, filter.kind);
  const kindCount = kinds.find((k) => k.kind === filter.kind)?.count ?? 0;
  const showFeatured = Boolean(featuredLabel && allLabel) && featured >= FEATURED_MIN;
  if (kinds.length < 2 && !showFeatured) return null;

  const group = "grid min-w-0 gap-1 rounded-2xl bg-mist-100/80 p-1";
  const cell = (on: boolean) =>
    `flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
      on ? "bg-white text-navy-950 shadow-sm ring-2 ring-sun-400" : "text-navy-700 hover:bg-white/70"
    }`;
  const count = (on: boolean) => `text-[11px] font-bold tabular-nums sm:text-xs ${on ? "text-sun-700" : "text-navy-400"}`;

  return (
    <div className="mb-2.5 flex gap-2">
      {kinds.length > 1 && (
        <div
          role="radiogroup"
          aria-label={t.filterKind}
          className={`${group} flex-[3_1_0]`}
          style={{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }}
        >
          {kinds.map(({ kind, count: n }) => {
            const on = filter.kind === kind;
            return (
              <button key={kind} type="button" role="radio" aria-checked={on} data-kind={kind} onClick={() => onChange({ ...filter, kind })} className={cell(on)}>
                <span className="flex min-w-0 items-center gap-1">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PIN_STYLES[kind].color }} aria-hidden="true" />
                  <span className="line-clamp-2 text-[12px] font-bold leading-tight sm:text-sm">{kindLabels[kind]}</span>
                </span>
                <span className={count(on)}>{n}</span>
              </button>
            );
          })}
        </div>
      )}
      {showFeatured && (
        <div role="radiogroup" aria-label={`${featuredLabel} / ${allLabel}`} className={`${group} flex-[2_1_0] grid-cols-2`}>
          {[true, false].map((f) => {
            const on = filter.featured === f;
            return (
              <button key={String(f)} type="button" role="radio" aria-checked={on} data-featured={f} onClick={() => onChange({ ...filter, featured: f })} className={cell(on)}>
                <span className="line-clamp-2 text-[12px] font-bold leading-tight sm:text-sm">{f ? `⭐ ${featuredLabel}` : allLabel}</span>
                <span className={count(on)}>{f ? featured : kindCount}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
