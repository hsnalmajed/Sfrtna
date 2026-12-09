"use client";

import { useState } from "react";
import Link from "next/link";
import { openCitySection, type CitySection } from "@/lib/citySection";

/** One line of a tab's answer, with an optional way on (a page, or a section of this one). */
export type InfoLine = {
  text: string;
  /** A smaller, lighter line (every best month by name). */
  small?: boolean;
  cta?: { label: string; href?: string; section?: CitySection };
};

export type InfoTab = { id: string; icon: string; label: string; lines: InfoLine[] };

/**
 * «معلومات عن الوجهة» (owner 9 Dec): the city's facts as small tiles; a tap
 * opens that one answer under them, another tap swaps it, the same tap
 * closes it. Every answer is in the HTML (hidden), so nothing is lost to
 * search engines or to a reader without scripts.
 */
export default function CityInfoTabs({ heading, tabs, idBase }: { heading: string; tabs: InfoTab[]; idBase: string }) {
  const [on, setOn] = useState<string | null>(null);
  if (tabs.length === 0) return null;
  const cta =
    "inline-flex shrink-0 items-center gap-1 rounded-full bg-sun-400 px-3 py-1.5 text-xs font-extrabold text-navy-950 transition hover:bg-sun-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-900";

  return (
    <section className="mb-6">
      <p className="eyebrow mb-2.5">{heading}</p>
      <div role="tablist" aria-label={heading} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((t) => {
          const sel = on === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${idBase}-${t.id}`}
              aria-selected={sel}
              aria-controls={`${idBase}-${t.id}-panel`}
              onClick={() => setOn(sel ? null : t.id)}
              className={`flex min-h-[3.5rem] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-[11px] font-bold leading-tight ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:min-h-[3.75rem] sm:text-xs ${
                sel ? "bg-navy-900 text-white ring-navy-900 shadow-sm" : "bg-white text-navy-800 ring-mist-200 hover:ring-navy-300"
              }`}
            >
              <span aria-hidden="true" className="text-base leading-none sm:text-lg">
                {t.icon}
              </span>
              <span className="break-words">{t.label}</span>
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${idBase}-${t.id}-panel`}
          aria-labelledby={`${idBase}-${t.id}`}
          hidden={on !== t.id}
          className="mt-2 rounded-2xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-mist-200 sm:px-5"
        >
          <ul className="divide-y divide-mist-100">
            {t.lines.map((l, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-1.5 first:pt-0 last:pb-0">
                <span className={`min-w-0 flex-[1_1_12em] leading-snug text-navy-900 ${l.small ? "text-[13px] font-bold" : "text-sm font-extrabold sm:text-[15px]"}`}>
                  {l.text}
                </span>
                {l.cta &&
                  (l.cta.section ? (
                    <button type="button" className={cta} onClick={() => openCitySection(l.cta!.section!)}>
                      {l.cta.label}
                    </button>
                  ) : (
                    <Link href={l.cta.href ?? "#"} className={cta}>
                      {l.cta.label}
                    </Link>
                  ))}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
