import VisaDetailsButton from "@/components/VisaDetailsButton";
import TripCurrencyInline from "@/components/TripCurrencyInline";
import type { Locale } from "@/lib/types";
import { getDictionary } from "@/lib/dictionaries";
import { visaStatusFor } from "@/data/visaStatus";
import type { Currency } from "@/lib/currencies";

/**
 * The country's own facts in its name band (owner 9 Dec: «these are not
 * "before you decide"»): the visa, how many cities, the currency and what a
 * riyal buys there — one glass plate under the name, cells split by
 * hairlines. Phone: visa and cities side by side, the currency across.
 *
 * The visa kind is shown only when confirmed (src/data/visaStatus.ts), as
 * VisaQuickCard did; the cell opens the same requirements window.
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
  const t = dict.attractions;
  const status = visaStatusFor(countryCode);
  const visaLabel = status
    ? { free: dict.visa.statusFree, arrival: dict.visa.statusArrival, eta: dict.visa.statusEta, required: dict.visa.statusRequired }[status.category]
    : t.factVisaCheck;
  const tone = status
    ? { free: "text-emerald-300", arrival: "text-sea-200", eta: "text-sun-300", required: "text-rose-300" }[status.category]
    : "text-white";
  const arrow = locale === "ar" ? "←" : "→";

  const cell = "flex min-w-0 flex-col items-start gap-0.5 bg-navy-990/60 px-3 py-2.5 text-start sm:px-4 sm:py-3";
  const label = "flex items-center gap-1.5 text-[11px] font-semibold leading-tight text-white/65 sm:text-xs";
  const value = "text-[14px] font-extrabold leading-snug text-white sm:text-[15px]";
  const action = "mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-sun-300 sm:text-xs";

  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/15 ring-1 ring-white/15 backdrop-blur-md sm:inline-grid sm:auto-cols-auto sm:grid-flow-col sm:grid-cols-none">
      <VisaDetailsButton
        countryCode={countryCode}
        locale={locale}
        className={`${cell} ${citiesLabel ? "" : "col-span-2 sm:col-span-1"} transition hover:bg-navy-990/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sun-400`}
      >
        <span className={label}>
          <span aria-hidden="true">🛂</span>
          {t.heroVisa}
        </span>
        <span className={`${value} ${tone}`}>{visaLabel}</span>
        <span className={action}>
          📋 {t.factVisaRequirements}
          <span aria-hidden="true">{arrow}</span>
        </span>
      </VisaDetailsButton>

      {citiesLabel && (
        <a href="#cities" className={`${cell} transition hover:bg-navy-990/40`}>
          <span className={label}>
            <span aria-hidden="true">🏙️</span>
            {t.heroCities}
          </span>
          <span className={value}>{citiesLabel}</span>
          <span className={action}>
            {t.heroCitiesGo}
            <span aria-hidden="true">↓</span>
          </span>
        </a>
      )}

      {currency && (
        <div className={`${cell} col-span-2 sm:col-span-1`}>
          <span className={label}>
            <span aria-hidden="true">💱</span>
            {t.factCurrency}
          </span>
          <span className={value}>
            {locale === "ar" ? currency.nameAr : currency.nameEn} ({currency.code})
          </span>
          {sar && currency.code !== sar.code && (
            <span className="mt-1 block max-w-full">
              <TripCurrencyInline from={sar} to={currency} locale={locale} variant="glass" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
