import VisaDetailsButton from "@/components/VisaDetailsButton";
import VisaBadge from "@/components/VisaBadge";
import TripCurrencyInline from "@/components/TripCurrencyInline";
import type { Locale } from "@/lib/types";
import { getDictionary } from "@/lib/dictionaries";
import { visaStatusFor } from "@/data/visaStatus";
import type { Currency } from "@/lib/currencies";

/**
 * The country's own facts in its name band, the way the flight results band
 * shows them (owner 9 Dec: «same as flights — simple, smooth, fits the
 * photo»): the visa kind, «متطلبات السفر», how many cities, and what a riyal
 * buys there with the converter. One row of chips that wraps on a phone,
 * never scrolls sideways.
 *
 * The visa kind is shown only when confirmed (src/data/visaStatus.ts), as
 * on the results page; otherwise «check the requirements».
 */
export default function CountryHeroFacts({
  locale,
  countryCode,
  citiesLabel,
  currency,
  sar,
}: {
  locale: Locale;
  countryCode: string;
  /** «43 مدينة», or nothing when the country has no city yet. */
  citiesLabel?: string;
  currency?: Currency;
  sar?: Currency;
}) {
  const dict = getDictionary(locale);
  const visa = visaStatusFor(countryCode);
  const visaLabels = {
    free: dict.visa.statusFree,
    arrival: dict.visa.statusArrival,
    eta: dict.visa.statusEta,
    required: dict.visa.statusRequired,
  };
  const chip = "inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[13px] font-bold text-white ring-1 ring-white/15 backdrop-blur-md";

  return (
    <div className="flex flex-wrap gap-2">
      {visa ? (
        <VisaBadge category={visa.category} label={visaLabels[visa.category]} className="!rounded-xl !px-3 !py-2 !text-[13px]" />
      ) : (
        <span className={chip}>🛂 {dict.results.visaCheckTitle}</span>
      )}
      <VisaDetailsButton
        countryCode={countryCode}
        locale={locale}
        className="inline-flex items-center gap-1.5 rounded-xl bg-sun-400 px-3 py-2 text-[13px] font-extrabold text-navy-950 shadow-[var(--shadow-sun)] transition hover:bg-sun-300"
      >
        📋 {dict.results.visaReqShort}
      </VisaDetailsButton>
      {citiesLabel && (
        <a href="#cities" className={`${chip} transition hover:bg-white/20`}>
          🏙️ {citiesLabel}
        </a>
      )}
      {currency && sar && currency.code !== sar.code && <TripCurrencyInline from={sar} to={currency} locale={locale} />}
    </div>
  );
}
