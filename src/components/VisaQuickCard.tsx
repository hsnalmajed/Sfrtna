import VisaDetailsButton from "@/components/VisaDetailsButton";
import type { Locale } from "@/lib/types";
import { getDictionary } from "@/lib/dictionaries";
import { visaStatusFor } from "@/data/visaStatus";

/**
 * The visa line at the top of a destination: which kind of visa a Saudi
 * passport needs, and one button beside it — «متطلبات السفر». The button
 * opens the requirements over the page (VisaRequirementsDialog), and the
 * ways to apply — the country's official site, or through Direct — sit at
 * the bottom of that window, after the traveller has read what is needed.
 * (Owner's decision, 7 Oct 2026: no apply buttons before the requirements.)
 *
 * The kind is shown only when it is confirmed (src/data/visaStatus.ts);
 * otherwise the card says to check, and the window ends with the IATA check.
 */
export default function VisaQuickCard({ countryCode, locale }: { countryCode: string; locale: Locale }) {
  const dict = getDictionary(locale);
  const status = visaStatusFor(countryCode);
  const labels = {
    free: dict.visa.statusFree,
    arrival: dict.visa.statusArrival,
    eta: dict.visa.statusEta,
    required: dict.visa.statusRequired,
  } as const;
  const tone = status
    ? { free: "text-emerald-700", arrival: "text-sea-700", eta: "text-sun-700", required: "text-rose-700" }[status.category]
    : "text-navy-900";

  // Phone: a small tile in «قبل أن تقرر» (CountryQuickFacts) — icon and label
  // on one line, the kind under them, the button across the tile. Wider: the
  // icon, the two lines and the button side by side, as before.
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-1.5 gap-y-0.5 bg-white px-3 py-2.5 text-navy-900 sm:flex sm:gap-3 sm:px-5 sm:py-4">
      <span
        className="shrink-0 text-[15px] leading-none sm:grid sm:h-11 sm:w-11 sm:place-items-center sm:rounded-xl sm:bg-sea-50 sm:text-xl sm:ring-1 sm:ring-sea-100"
        aria-hidden="true"
      >
        🛂
      </span>
      <span className="contents sm:block sm:min-w-0 sm:flex-1">
        <span className="block text-[11px] font-semibold leading-tight text-navy-500 sm:text-xs">{dict.attractions.factVisa}</span>
        <span className={`col-span-2 block text-[14px] font-extrabold leading-snug sm:mt-0.5 sm:text-base ${tone}`}>
          {status ? labels[status.category] : dict.attractions.factVisaCheck}
        </span>
      </span>
      <VisaDetailsButton
        countryCode={countryCode}
        locale={locale}
        className="col-span-2 mt-1 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sun-400 px-3 py-2 text-xs font-extrabold text-navy-950 transition hover:-translate-y-0.5 hover:bg-sun-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:mt-0 sm:px-3.5 sm:py-2.5"
      >
        📋 {dict.attractions.factVisaRequirements}
      </VisaDetailsButton>
    </div>
  );
}
