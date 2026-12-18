"use client";

import { useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { CityRefAnswer } from "@/lib/companion/types";
import { CONTINENTS, COUNTRIES, flagEmoji, type Continent } from "@/lib/countries";
import { COUNTRY_CITIES } from "@/lib/cities";
import { CardFrame, btnLine, btnSun } from "./LiveCards";
import { TOOL_ICON, toolWord } from "./parts";

const chip = (on: boolean) =>
  `inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500 ${
    on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-navy-200 hover:bg-navy-50"
  }`;

/**
 * «الوجهات» in the conversation (owner 15 Dec): a continent, then its
 * countries, then that country's cities — the same places as the site's
 * destinations pages. A city becomes the trip's destination in one tap, or
 * opens its own page.
 */
export default function DestinationsAnswer({ locale, onMakeTrip }: { locale: Locale; onMakeTrip: (city: CityRefAnswer) => void }) {
  const d = useDictionary();
  const t = d.companion2;
  const [continent, setContinent] = useState<Continent | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const name = (x: { nameAr: string; nameEn: string }) => (locale === "ar" ? x.nameAr : x.nameEn);
  const countries = continent ? COUNTRIES.filter((c) => c.continent === continent && COUNTRY_CITIES[c.code]?.length).sort((a, b) => name(a).localeCompare(name(b), locale)) : [];
  const cities = country ? (COUNTRY_CITIES[country] ?? []) : [];
  const picked = country && city ? cities.find((c) => c.slug === city) : undefined;
  return (
    <CardFrame icon={TOOL_ICON.destinations} title={toolWord("destinations", d)} sub={t.destinationsPick}>
      <div className="space-y-3 p-3.5" data-c2-destinations>
        <div className="flex flex-wrap gap-1.5">
          {CONTINENTS.map((c) => (
            <button
              key={c}
              type="button"
              className={chip(continent === c)}
              aria-pressed={continent === c}
              onClick={() => {
                setContinent(c);
                setCountry(null);
                setCity(null);
              }}
              data-c2-continent={c}
            >
              {d.attractions.continents[c]}
            </button>
          ))}
        </div>
        {countries.length > 0 && (
          <div className="flex flex-wrap gap-1.5" data-c2-countries>
            {countries.map((c) => (
              <button
                key={c.code}
                type="button"
                className={chip(country === c.code)}
                aria-pressed={country === c.code}
                onClick={() => {
                  setCountry(c.code);
                  setCity(null);
                }}
                data-c2-country={c.code}
              >
                <span aria-hidden>{flagEmoji(c.code)}</span>
                {name(c)}
              </button>
            ))}
          </div>
        )}
        {cities.length > 0 && (
          <div className="flex flex-wrap gap-1.5" data-c2-cities>
            {cities.map((c) => (
              <button key={c.slug} type="button" className={chip(city === c.slug)} aria-pressed={city === c.slug} onClick={() => setCity(c.slug)} data-c2-city={c.slug}>
                {name(c)}
              </button>
            ))}
          </div>
        )}
        {country && picked && (
          <div className="flex flex-wrap gap-2 rounded-2xl bg-sun-50 p-3 ring-1 ring-sun-200" data-c2-city-picked={picked.slug}>
            <button type="button" className={btnSun} onClick={() => onMakeTrip({ country, slug: picked.slug, label: name(picked) })} data-c2-make-trip>
              {t.makeTrip}
            </button>
            <Link target="_blank" rel="noopener noreferrer" href={`/${locale}/attractions/${country}/${picked.slug}`} className={btnLine} data-c2-city-page>
              {t.chosenAbout}
            </Link>
          </div>
        )}
      </div>
    </CardFrame>
  );
}
