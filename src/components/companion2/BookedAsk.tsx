"use client";

import { useDictionary } from "@/lib/dict/context";
import type { Exit } from "@/lib/companion2/conv";
import { btnLine, btnSun } from "./LiveCards";
import { fill } from "./parts";

/**
 * Back from a booking page (owner 15 Dec): «هل حجزت …؟» once. «نعم» marks it
 * booked and the next steps follow; «ليس بعد» leaves it as it was; the
 * results he left are one tap away when they are our own page.
 */
export default function BookedAsk({ exit, onYes, onNotYet }: { exit: Exit; onYes: () => void; onNotYet: () => void }) {
  const t = useDictionary().companion2;
  return (
    <div className="max-w-[34rem] space-y-2.5 rounded-2xl rounded-ss-md bg-white p-3.5 ring-1 ring-sun-300" data-c2-booked-ask={exit.i}>
      {/* Owner 17 Dec: after flights, «هل أتممت حجز الطيران؟» — asked once; «ليس بعد» is never asked again. */}
      <p className="font-display text-[15.5px] font-extrabold text-navy-900">{exit.i === "flights" ? t.bookedAskFlights : ((t.bookedAskBy as Record<string, string>)[exit.i === "hotel" || exit.i === "suggestHotel" ? "hotels" : exit.i] ?? fill(t.bookedAsk, { label: exit.label }))}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnSun} onClick={onYes} data-c2-booked="yes">
          {t.bookedYesTick}
        </button>
        <button type="button" className={btnLine} onClick={onNotYet} data-c2-booked="no">
          {t.bookedNotYet}
        </button>
        {exit.h && (
          <a href={exit.h} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center px-2 text-[14px] font-semibold text-sea-700 hover:underline" data-c2-booked="back">
            {t.bookedBack}
          </a>
        )}
      </div>
    </div>
  );
}
