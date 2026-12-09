"use client";

import { useDictionary } from "@/lib/dict/context";
import { INTENTS } from "@/lib/companion/scenarios";
import type { Intent } from "@/lib/companion/types";

const ICON: Record<Intent, string> = { flights: "✈️", hotels: "🏨", hotel: "🛎️", combo: "🧳", suggest: "✨", suggestHotel: "🏩", budget: "💰" };

/**
 * «رفيق السفر»'s first screen: the greeting and the services it can help with
 * (phase 1: four). On the home tab a tile opens the companion's page; on the
 * page it starts that service's questions.
 */
export default function CompanionStart({
  tone,
  onPick,
  hrefFor,
}: {
  tone: "dark" | "light";
  /** On the companion's page: start this service here. */
  onPick?: (i: Intent) => void;
  /** On the home tab: where a tile leads. */
  hrefFor?: (i: Intent) => string;
}) {
  const t = useDictionary().companion;
  const dark = tone === "dark";
  const label: Record<Intent, [string, string]> = {
    flights: [t.tileFlights, t.tileFlightsHint],
    hotels: [t.tileHotels, t.tileHotelsHint],
    hotel: [t.tileHotel, t.tileHotelHint],
    combo: [t.tileCombo, t.tileComboHint],
    suggest: [t.tileSuggest, t.tileSuggestHint],
    suggestHotel: [t.tileSuggestHotel, t.tileSuggestHotelHint],
    budget: [t.tileBudget, t.tileBudgetHint],
  };
  const tile = `flex min-h-[5.5rem] min-w-0 flex-col items-start gap-1 rounded-2xl p-3 text-start ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
    dark ? "bg-white/[0.07] text-white ring-white/15 hover:bg-white/[0.12] hover:ring-sun-400/60" : "bg-white text-navy-900 ring-mist-200 shadow-sm hover:ring-sun-500"
  }`;
  return (
    <div>
      {/* The how-it-works line sits above it already (the tab's blurb, the page's hero). */}
      <p className={`text-lg font-extrabold leading-snug ${dark ? "text-white" : "text-navy-900"}`}>🧭 {t.greeting}</p>
      {/* 7 services: the last one spans two cells so no row is left with a hole (2 or 4 columns). */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 [&>*:last-child]:col-span-2">
        {INTENTS.map((i) => {
          const body = (
            <>
              <span aria-hidden="true" className="text-xl leading-none">
                {ICON[i]}
              </span>
              <span className="text-[14px] font-bold leading-snug">{label[i][0]}</span>
              <span className={`text-[11.5px] leading-snug ${dark ? "text-white/60" : "text-navy-500"}`}>{label[i][1]}</span>
            </>
          );
          return hrefFor ? (
            <a key={i} href={hrefFor(i)} className={tile} data-intent={i}>
              {body}
            </a>
          ) : (
            <button key={i} type="button" onClick={() => onPick?.(i)} className={tile} data-intent={i}>
              {body}
            </button>
          );
        })}
      </div>
    </div>
  );
}
