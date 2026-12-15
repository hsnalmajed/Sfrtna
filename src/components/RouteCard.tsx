import { CLASS_DOT } from "@/lib/travelSeason/labels";
import type { Locale, RouteSuggestion, TravelerCounts } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import { serializeChildrenAges } from "@/lib/searchParamsUtil";
import { findCountry } from "@/lib/countries";
import { countLabel } from "@/lib/format";
import { monthName } from "@/lib/seasons";
import Photo from "@/components/Photo";
import VisaBadge from "@/components/VisaBadge";
import Flag from "@/components/ui/Flag";
import { agodaGoUrl } from "@/lib/affiliateLinks";

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * One suggested route across several countries: home → A → B (→ C) → home.
 *
 * Read top to bottom the way the trip happens — the countries with how long
 * in each and whether it is a good time there, then every flight with its
 * day and its own button to the live price. The route was chosen because
 * the fares seen for its flights lately fit the budget; those seen fares are
 * not shown, since the site prints the live price or none.
 */
export default function RouteCard({
  route,
  locale,
  originLabel,
  travelers,
  currency,
  directOnly,
  baggageIncluded,
  photos,
  budget = 0,
  onChoose,
}: {
  route: RouteSuggestion;
  locale: Locale;
  originLabel: string;
  travelers: TravelerCounts;
  currency: string;
  directOnly: boolean;
  baggageIncluded: boolean;
  photos: Record<string, string>;
  /** The whole-trip budget, carried to the flights' tabs. */
  budget?: number;
  /** Inside «رفيق السفر»: makes this trip's first city the destination. */
  onChoose?: () => void;
}) {
  const dict = useDictionary();
  const d = dict.discoverResults;
  const isAr = locale === "ar";
  const arrow = isAr ? "←" : "→";
  const dateLabel = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(isAr ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const nameOf = (code: string) => {
    const stop = route.stops.find((s) => s.code === code);
    if (!stop) return originLabel;
    return isAr ? stop.nameAr : stop.nameEn;
  };
  const party = {
    adults: String(travelers.adults),
    childrenAges: serializeChildrenAges(travelers.childrenAges),
    infants: String(travelers.infants),
  };
  const money = (n: number) =>
    `${Math.round(n).toLocaleString(isAr ? "ar-u-nu-latn" : "en-US")} ${route.currency || currency.toUpperCase()}`;
  const visaLabels = {
    free: dict.visa.statusFree,
    arrival: dict.visa.statusArrival,
    eta: dict.visa.statusEta,
    required: dict.visa.statusRequired,
  };

  return (
    <article
      className={`overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ${
        route.withinBudget ? "ring-navy-950/10" : "ring-rose-200"
      }`}
    >
      {/* The route, as a line: home → … → home, and its price. */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-navy-950 px-5 py-4 text-white">
        <p className="font-display text-lg font-black">
          {[originLabel, ...route.stops.map((s) => (isAr ? s.nameAr : s.nameEn)), originLabel].join(` ${arrow} `)}
        </p>
      </div>
      {/* Flight + hotel: every stay's live hotel price added up. */}
      {route.hotelTotal !== undefined && (
        <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm font-bold ${route.hotelsWithinBudget ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"}`}>
          <span>🏨 {d.routeHotelsTotal}: {money(route.hotelTotal)} <span className="text-xs font-semibold opacity-70">({d.routeBeforeTax})</span></span>
          <span className="text-xs">{route.hotelsWithinBudget ? `✓ ${d.routeHotelsFit}` : d.routeHotelsOver}</span>
        </div>
      )}

      {/* The countries. */}
      <div className={`grid gap-3 p-4 ${route.stops.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {route.stops.map((s) => {
          const name = isAr ? s.nameAr : s.nameEn;
          const country = s.place ? findCountry(s.place.countryCode) : undefined;
          const photo = s.place ? photos[`${s.place.countryCode}/${s.place.citySlug}`] : undefined;
          const hotelParams = new URLSearchParams({
            product: "hotels",
            hmode: "discover",
            city: s.place?.cityNameEn ?? s.nameEn,
            checkIn: s.arrive,
            checkOut: addDays(s.arrive, s.nights),
            ...party,
          });
          return (
            <div key={s.code} className="overflow-hidden rounded-xl ring-1 ring-mist-200">
              <div className="relative h-28">
                <Photo
                  placeholder
                  src={photo}
                  className="absolute inset-0 h-full w-full object-cover"
                  fallback={
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-navy-700 to-navy-990 text-4xl">
                      {s.place?.countryCode ? <Flag code={s.place.countryCode} size={32} /> : s.emoji}
                    </div>
                  }
                />
                <div className="scrim-soft absolute inset-0" />
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="font-display text-base font-black text-white">{name}</p>
                  <p className="text-xs font-semibold text-white/80">
                    {country ? (isAr ? country.nameAr : country.nameEn) : ""}
                    {country ? " · " : ""}
                    {countLabel(s.nights, { one: d.nightsOne, two: d.nightsTwo, few: d.nightsFew, many: d.nightsMany })}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-3">
                {s.place?.classification && (
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      s.place.inSeason ? "bg-emerald-100 text-emerald-900" : "bg-mist-100 text-navy-700"
                    }`}
                  >
                    {monthName(Number(s.arrive.slice(5, 7)), locale)}: {CLASS_DOT[s.place.classification]}{" "}
                    {dict.travelSeasons.classes[s.place.classification]}
                    {s.place.seasonName && ` · ${isAr ? s.place.seasonName.ar : s.place.seasonName.en}`}
                  </span>
                )}
                {s.place?.high !== undefined && (
                  <span className="rounded-full bg-mist-50 px-2.5 py-1 text-xs font-bold text-navy-800 ring-1 ring-mist-200" dir="ltr">
                    🌡{" "}
                    {s.place.low !== undefined
                      ? dict.travelSeasons.highLow.replace("{low}", String(Math.round(s.place.low))).replace("{high}", String(Math.round(s.place.high)))
                      : `${Math.round(s.place.high)}°`}
                  </span>
                )}
                {s.place?.visa ? (
                  <VisaBadge category={s.place.visa} label={visaLabels[s.place.visa]} className="!px-2.5 !py-1" />
                ) : s.place ? (
                  <span className="rounded-full bg-mist-100 px-2.5 py-1 text-xs font-bold text-navy-700 ring-1 ring-mist-200">
                    🛂 {dict.home.cardVisaUnknown}
                  </span>
                ) : null}
                <a href={`/${locale}?${hotelParams.toString()}#plan`} className="ms-auto text-xs font-bold text-sea-700 hover:underline">
                  🏨 {d.hotelShort.replace("{city}", name)}
                </a>
              </div>
              {s.hotel && (
                <a
                  href={agodaGoUrl(s.hotel.landing)}
                  target="_blank"
                  rel="sponsored noopener"
                  className="flex items-center gap-2.5 border-t border-mist-100 p-3 transition hover:bg-mist-50"
                >
                  {s.hotel.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.hotel.photo} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-mist-100 text-lg">🏨</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold text-navy-500">{d.routeHotelPick}</span>
                    <span className="block truncate text-sm font-bold text-navy-950">{s.hotel.name}</span>
                    <span className="block text-xs text-navy-600">
                      {s.hotel.stars ? "★".repeat(Math.round(s.hotel.stars)) : ""}
                      {s.hotel.rating ? ` · ${s.hotel.rating.toFixed(1)}/10` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block text-sm font-black text-navy-950">{money(s.hotel.total)}</span>
                    <span className="block text-[10px] font-semibold text-navy-500">
                      {countLabel(s.nights, { one: d.nightsOne, two: d.nightsTwo, few: d.nightsFew, many: d.nightsMany })} · {d.routeBeforeTax}
                    </span>
                  </span>
                </a>
              )}
            </div>
          );
        })}
      </div>

      {/* Every flight, in order, each bookable on its own. */}
      <div className="px-4 pb-4">
        <p className="mb-2 text-xs font-bold text-navy-500">{d.flightsHeading}</p>
        <ol className="divide-y divide-mist-100 rounded-xl ring-1 ring-mist-200">
          {route.legs.map((leg, i) => {
            // The route's flights as one multi-city trip: this flight's tab
            // first, the others beside it, all held to the whole budget.
            const href = `/${locale}/results?${new URLSearchParams({
              tripType: "flight",
              tripRoute: "multicity",
              mode: "known",
              origin: leg.from,
              destination: leg.to,
              departDate: leg.date,
              returnDate: "",
              ...party,
              budget: String(budget),
              currency,
              directOnly: String(directOnly),
              baggageIncluded: String(baggageIncluded),
              legs: JSON.stringify(route.legs.map((l) => ({ origin: l.from, destination: l.to, date: l.date }))),
              leg: String(i),
            })}`;
            return (
              <li key={i} className="flex flex-wrap items-center gap-3 px-3 py-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sun-400 text-xs font-black text-navy-950">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-navy-950">
                    {nameOf(leg.from)} {arrow} {nameOf(leg.to)}
                    <span className="ms-2 font-semibold text-navy-500">{dateLabel(leg.date)}</span>
                  </p>
                </div>
                <a
                  href={href}
                  className="rounded-lg bg-sun-400 px-3 py-2 text-xs font-extrabold text-navy-950 transition hover:bg-sun-300"
                >
                  {dict.multicity.bookLeg}
                </a>
              </li>
            );
          })}
        </ol>
        {onChoose && (
          <button
            type="button"
            onClick={onChoose}
            className="mt-3 block min-h-11 w-full rounded-xl bg-sun-400 px-4 py-2.5 text-center text-sm font-extrabold text-navy-950 transition hover:bg-sun-300"
            data-choose-route
          >
            {d.chooseRoute}
          </button>
        )}
      </div>
    </article>
  );
}
