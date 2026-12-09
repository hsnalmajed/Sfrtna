"use client";

import { useDictionary } from "@/lib/dict/context";
import type { FollowUp, TripPlaces } from "@/lib/companion/followups";
import { tripOf } from "@/lib/companion/followups";
import type { CompanionState, Intent } from "@/lib/companion/types";
import { INTENT_ICON } from "./CompanionStart";

/**
 * «ماذا بعد لرحلتك؟» (design §7.6): the next services for the same trip, each
 * one tap, already filled with the city, dates and party he gave.
 */
export default function FollowUps({
  from,
  items,
  places,
  onPick,
}: {
  from: CompanionState;
  items: FollowUp[];
  places: TripPlaces;
  onPick: (f: FollowUp) => void;
}) {
  const t = useDictionary().companion;
  if (!items.length) return null;
  const { city, dates } = tripOf(from, places);
  const name = city?.label ?? "";
  const label: Record<Intent, string> = {
    flights: t.followFlights,
    hotels: t.followHotels,
    plan: t.followPlan,
    activities: t.followActivities,
    services: t.followServices,
    visa: t.followVisa.replace("{country}", city ? places.countryLabel(city.country) : ""),
    budget: t.followBudget,
    hotel: "",
    combo: "",
    suggest: "",
    suggestHotel: "",
    seasons: "",
    currency: "",
  };
  return (
    <section className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-sun-300 shadow-sm" data-companion-next-steps aria-labelledby="companion-next-title">
      <h2 id="companion-next-title" className="text-[15px] font-extrabold text-navy-900">
        🧭 {t.nextTitle}
      </h2>
      <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {items.map((f) => (
          <li key={f.intent}>
            <button
              type="button"
              data-follow={f.intent}
              onClick={() => onPick(f)}
              className="flex min-h-12 w-full items-center gap-2.5 rounded-xl bg-mist-50 px-3 py-2 text-start ring-1 ring-mist-200 transition hover:ring-sun-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500"
            >
              <span aria-hidden="true" className="text-lg leading-none">
                {INTENT_ICON[f.intent]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold leading-snug text-navy-900">{label[f.intent].replace("{city}", name)}</span>
                {dates?.ret && f.state.slots.dates && <span className="block text-[11.5px] font-semibold text-navy-500">{t.followDates}</span>}
              </span>
              {/* Points the way the line reads: left in Arabic, right in English. */}
              <span aria-hidden="true" className="text-sea-600 rtl:-scale-x-100">
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
