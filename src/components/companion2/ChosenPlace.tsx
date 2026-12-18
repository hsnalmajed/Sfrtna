"use client";

import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { Chosen } from "@/lib/companion2/conv";
import { btnLine, btnSun } from "./LiveCards";
import { fill } from "./parts";

/**
 * The destination he chose from the suggestions (owner 15 Dec: «اسماء المدن
 * واذا اختار نفتح له»): the trip now goes there, and the next steps are one
 * tap away — its flights (with a hotel when he asked for both), its hotels,
 * and our page about the city. A place we have no city page for offers its
 * flights only.
 */
export default function ChosenPlace({ place, combo, locale, onFlights, onHotels }: { place: Chosen; combo: boolean; locale: Locale; onFlights: () => void; onHotels: () => void }) {
  const t = useDictionary().companion2;
  const city = place.country && place.slug ? `/${locale}/attractions/${place.country}/${place.slug}` : null;
  return (
    <div className="space-y-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-sun-300" data-c2-chosen={place.airport}>
      <p className="font-display text-[16px] font-extrabold text-navy-900">{fill(t.chosenTitle, { place: place.label })}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnSun} onClick={onFlights} data-c2-chosen-go="flights">
          {combo ? t.chosenCombo : t.chosenFlights}
        </button>
        {city && !combo && (
          <button type="button" className={btnLine} onClick={onHotels} data-c2-chosen-go="hotels">
            {t.chosenHotels}
          </button>
        )}
        {city && (
          <Link target="_blank" rel="noopener noreferrer" href={city} className={btnLine} data-c2-chosen-go="city">
            {t.chosenAbout}
          </Link>
        )}
      </div>
    </div>
  );
}
