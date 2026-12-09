/**
 * «رفيق السفر» — the site's own places for the follow-ups and the typed
 * request reader (followups.ts, understand.ts take them through interfaces so
 * their tests need none of these files).
 */

import { COUNTRY_CITIES } from "@/lib/cities";
import { COUNTRIES, findCountry } from "@/lib/countries";
import { CITY_AIRPORTS } from "@/data/cityAirports";
import { airportLabel, findAirport } from "@/lib/airports";
import { visaStatusFor } from "@/data/visaStatus";
import { currencyForOrigin } from "@/components/CurrencySelect";
import type { AirportAnswer } from "./aiReading";
import type { TripPlaces } from "./followups";
import type { Lexicon } from "./understand";
import type { CityRefAnswer } from "./types";

const ALL = Object.entries(COUNTRY_CITIES).flatMap(([country, cities]) => cities.map((c) => ({ country, city: c })));

const ref = (country: string, slug: string, locale: "ar" | "en"): CityRefAnswer | null => {
  const hit = ALL.find((x) => x.country === country && x.city.slug === slug);
  return hit ? { country, slug, label: locale === "ar" ? hit.city.nameAr : hit.city.nameEn } : null;
};

export function tripPlaces(locale: "ar" | "en"): TripPlaces {
  return {
    cityOfAirport(code) {
      // The city whose own airport this is (Makkah flies into JED too: Jeddah, listed first, wins).
      const hit = ALL.find((x) => CITY_AIRPORTS[x.city.slug]?.iata === code);
      return hit ? ref(hit.country, hit.city.slug, locale) : null;
    },
    cityByName(nameEn) {
      const hit = ALL.find((x) => x.city.nameEn === nameEn);
      return hit ? ref(hit.country, hit.city.slug, locale) : null;
    },
    airportOfCity(city) {
      const code = CITY_AIRPORTS[city.slug]?.iata;
      if (!code || !findAirport(code)) return null;
      return { code, label: airportLabel(code, locale) };
    },
    hotelCity(city) {
      const hit = ALL.find((x) => x.country === city.country && x.city.slug === city.slug);
      return {
        text: city.label,
        cityEntry: hit ? { nameEn: hit.city.nameEn, nameAr: hit.city.nameAr } : null,
        agodaCity: null,
      };
    },
    countryLabel(code) {
      const c = findCountry(code);
      return c ? (locale === "ar" ? c.nameAr : c.nameEn) : code;
    },
    visaFree(country) {
      return visaStatusFor(country)?.category === "free";
    },
  };
}

const lexicons: Partial<Record<"ar" | "en", Lexicon>> = {};
/** Every city and country name we know (either language is understood), labelled in the page's language; built once. */
export function companionLexicon(locale: "ar" | "en"): Lexicon {
  const ar = locale === "ar";
  return (lexicons[locale] ??= {
    cities: ALL.map(({ country, city }) => ({
      ref: { country, slug: city.slug, label: ar ? city.nameAr : city.nameEn },
      names: [city.nameAr, city.nameEn],
    })),
    countries: COUNTRIES.map((c) => ({ code: c.code, label: ar ? c.nameAr : c.nameEn, names: [c.nameAr, c.nameEn] })),
  });
}

/** An airport as a step's answer, as the airport box gives it (the departure carries the forms' currency). */
export function airportAnswer(locale: "ar" | "en"): AirportAnswer {
  return (code, asOrigin) =>
    findAirport(code) ? { code, label: airportLabel(code, locale), ...(asOrigin ? { currency: currencyForOrigin(code) || "SAR" } : {}) } : null;
}
