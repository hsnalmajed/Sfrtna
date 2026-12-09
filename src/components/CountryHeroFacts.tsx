import VisaDetailsButton from "@/components/VisaDetailsButton";
import { VISA_STYLES } from "@/components/VisaBadge";
import TripCurrencyInline from "@/components/TripCurrencyInline";
import type { Locale } from "@/lib/types";
import { getDictionary } from "@/lib/dictionaries";
import { visaStatusFor } from "@/data/visaStatus";
import type { Currency } from "@/lib/currencies";

/**
 * The country's own facts under its name, in ONE row (owner 9 Dec: «one row,
 * not taking space»), in the flight results band's look: three small chips
 * side by side, each a fact over what a tap does —
 *   the visa kind / «متطلبات السفر» (the requirements window),
 *   how many cities / «اختر مدينة» (down to them),
 *   what a riyal buys / «احسب مبلغاً آخر» (the converter).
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
  // Equal room on a phone, their own width from 640 px up.
  const chip =
    "flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-center text-[12px] font-bold leading-tight ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:flex-none sm:px-4 sm:text-[13px]";
  const glass = "bg-white/10 text-white ring-white/15 backdrop-blur-md hover:bg-white/20";
  const hint = "text-[11px] font-semibold";
  // What a tap does, framed in the brand's gold (owner 9 Dec: «so the
  // traveller knows it can be pressed»).
  const action = "mt-0.5 inline-block rounded-full border border-sun-400 px-1.5 py-px text-[11px] font-bold leading-snug";
  const showRate = currency && sar && currency.code !== sar.code;

  return (
    <div className="flex gap-1.5 sm:gap-2">
      <VisaDetailsButton
        countryCode={countryCode}
        locale={locale}
        className={`${chip} flex-[1.15] ${visa ? `${VISA_STYLES[visa.category].chip} hover:brightness-95` : glass}`}
      >
        <span>
          <span aria-hidden="true">{visa ? VISA_STYLES[visa.category].icon : "🛂"}</span> {visa ? visaLabels[visa.category] : dict.results.visaCheckTitle}
        </span>
        <span className={`${action} ${visa ? "border-sun-500 bg-white/70 text-navy-900" : "text-sun-300"}`}>
          <span className="hidden sm:inline" aria-hidden="true">
            📋{" "}
          </span>
          {dict.results.visaReqShort}
        </span>
      </VisaDetailsButton>
      {citiesLabel && (
        <a href="#cities" className={`${chip} flex-[0.85] ${glass}`}>
          <span>
            <span aria-hidden="true">🏙️</span> {citiesLabel}
          </span>
          <span className={`${hint} text-white/70`}>
            {dict.attractions.heroCitiesGo} <span aria-hidden="true">↓</span>
          </span>
        </a>
      )}
      {showRate && <TripCurrencyInline from={sar} to={currency} locale={locale} variant="chip" className={`${chip} ${glass} flex-[1.35]`} />}
    </div>
  );
}
