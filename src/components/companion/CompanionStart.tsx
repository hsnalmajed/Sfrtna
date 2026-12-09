"use client";

import { useState } from "react";
import { useDictionary } from "@/lib/dict/context";
import { INTENT_GROUPS } from "@/lib/companion/scenarios";
import type { Intent } from "@/lib/companion/types";

export const INTENT_ICON: Record<Intent, string> = {
  flights: "✈️",
  hotels: "🏨",
  hotel: "🛎️",
  combo: "🧳",
  suggest: "✨",
  suggestHotel: "🏩",
  budget: "💰",
  plan: "🗺️",
  activities: "🎟️",
  services: "🚐",
  seasons: "🌤️",
  visa: "🛂",
  currency: "💱",
};

/** A service's name and one-line hint, from the companion's words. */
export function intentWords(t: ReturnType<typeof useDictionary>["companion"]): Record<Intent, [string, string]> {
  return {
    flights: [t.tileFlights, t.tileFlightsHint],
    hotels: [t.tileHotels, t.tileHotelsHint],
    hotel: [t.tileHotel, t.tileHotelHint],
    combo: [t.tileCombo, t.tileComboHint],
    suggest: [t.tileSuggest, t.tileSuggestHint],
    suggestHotel: [t.tileSuggestHotel, t.tileSuggestHotelHint],
    budget: [t.tileBudget, t.tileBudgetHint],
    plan: [t.tilePlan, t.tilePlanHint],
    activities: [t.tileActivities, t.tileActivitiesHint],
    services: [t.tileServices, t.tileServicesHint],
    seasons: [t.tileSeasons, t.tileSeasonsHint],
    visa: [t.tileVisa, t.tileVisaHint],
    currency: [t.tileCurrency, t.tileCurrencyHint],
  };
}

/**
 * «رفيق السفر»'s first screen: the greeting, every service in three groups
 * (احجز · اقترح لي · جهّز رحلتك) and a box to type what he needs (read on
 * the device, src/lib/companion/understand.ts). A tile starts that service's
 * questions.
 */
export default function CompanionStart({
  onPick,
  onType,
  note,
}: {
  onPick: (i: Intent) => void;
  /** A typed request (the page reads it). */
  onType: (text: string) => void;
  /** The answer to the last typed request, when it did not open a service. */
  note?: React.ReactNode;
}) {
  const t = useDictionary().companion;
  const words = intentWords(t);
  const [text, setText] = useState("");
  const tile =
    "flex min-h-[5.5rem] min-w-0 flex-col items-start gap-1 rounded-2xl bg-white p-3 text-start text-navy-900 ring-1 ring-mist-200 shadow-sm transition hover:ring-sun-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400";
  return (
    <div>
      <p className="text-lg font-extrabold leading-snug text-navy-900">🧭 {t.greeting}</p>
      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onType(text.trim());
        }}
      >
        <label htmlFor="companion-type" className="mb-1 block text-[13px] font-bold text-navy-600">
          {t.typeLabel}
        </label>
        <div className="flex gap-2">
          <input
            id="companion-type"
            data-companion-type
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.typePh}
            enterKeyHint="go"
            className="min-h-12 min-w-0 flex-1 rounded-xl bg-white px-3 text-[15px] font-semibold text-navy-950 ring-1 ring-mist-300 placeholder:text-[13px] placeholder:font-semibold placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-sun-500"
          />
          <button
            type="submit"
            data-companion-type-go
            className="min-h-12 shrink-0 rounded-xl bg-sun-500 px-4 text-[15px] font-extrabold text-navy-950 transition hover:bg-sun-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
          >
            {t.typeGo}
          </button>
        </div>
        {note && <div className="mt-2">{note}</div>}
      </form>
      {INTENT_GROUPS.map((g) => (
        <section key={g.key} className="mt-4" aria-labelledby={`companion-${g.key}`}>
          <h2 id={`companion-${g.key}`} className="mb-2 text-[13px] font-extrabold text-navy-600">
            {t[g.key]}
          </h2>
          {/* Two a row on a phone; an odd last tile takes the whole row so no row has a hole. */}
          <div
            className={`grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2 ${
              g.intents.length === 5 ? "sm:grid-cols-5 sm:[&>*:last-child:nth-child(odd)]:col-span-1" : "sm:grid-cols-4"
            }`}
          >
            {g.intents.map((i) => (
              <button key={i} type="button" onClick={() => onPick(i)} className={tile} data-intent={i}>
                <span aria-hidden="true" className="text-xl leading-none">
                  {INTENT_ICON[i]}
                </span>
                <span className="text-[14px] font-bold leading-snug">{words[i][0]}</span>
                <span className="text-[11.5px] leading-snug text-navy-500">{words[i][1]}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
