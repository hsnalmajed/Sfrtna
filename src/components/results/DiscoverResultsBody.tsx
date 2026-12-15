"use client";

import { SEASON_KINDS, SEASON_KIND_ICON, type SeasonKind } from "@/lib/travelSeason/kinds";
import { countLabel } from "@/lib/format";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { useResultParams } from "@/lib/resultParams";
import { useDictionary } from "@/lib/dict/context";
import type { RoomType, DestinationCategory, DestinationSuggestion, Locale, RouteSuggestion, TripType } from "@/lib/types";
import DestinationCard from "@/components/DestinationCard";
import PricesUnavailable from "@/components/PricesUnavailable";
import RouteCard from "@/components/RouteCard";
import ResultsBand from "@/components/ResultsBand";
import QuickFeedback from "@/components/feedback/QuickFeedback";
import FilterPill, { FILTER_ROW } from "@/components/ui/FilterPill";
import { VISA_ORDER, type VisaCategory } from "@/data/visaStatus";
import { CLASS_DOT, CLASS_RANKING as CLASS_ORDER } from "@/lib/travelSeason/labels";
import type { Classification } from "@/lib/travelSeason/config";
import { findAirport } from "@/lib/airports";
import { parseChildrenAges } from "@/lib/searchParamsUtil";
import { CONTINENTS, findCountry, type Continent } from "@/lib/countries";
import { comboParams } from "@/lib/combo";
import { track } from "@/lib/analytics";
import { routeFits, suggestionFits } from "@/lib/budgetStrict";

/** What «رفيق السفر» takes from a chosen card: our city (when we have one) and its airport. */
export type ChosenPlace = { country?: string; slug?: string; label: string; airport: string };

/**
 * Suggested destinations: the body of /discover-results, shared with
 * «رفيق السفر». On the page it reads the address; in the conversation the
 * search it is given (useResultParams), and `onChoose` turns each card into
 * one «اختر» button. `emptyAction` is drawn under «no results» (the
 * conversation's «غيّر الميزانية»).
 */
export default function DiscoverResultsBody({ onChoose, emptyAction }: { onChoose?: (p: ChosenPlace) => void; emptyAction?: ReactNode } = {}) {
  const params = useParams();
  const locale = (params.locale === "en" ? "en" : "ar") as Locale;
  const dict = useDictionary();
  const { sp, embedded } = useResultParams();

  const tripType = (sp.get("tripType") as TripType) || "both";
  const origin = sp.get("origin") || "";
  const budget = sp.get("budget") || "0";
  const currency = sp.get("currency") || "SAR";
  const departDate = sp.get("departDate") || "";
  const returnDate = sp.get("returnDate") || "";
  const nights = sp.get("nights") || "5";
  const adults = sp.get("adults") || "1";
  const childrenAges = parseChildrenAges(sp.get("childrenAges"));
  const infants = sp.get("infants") || "0";
  const directOnly = sp.get("directOnly") === "true";
  const minStars = sp.get("minStars") || "0";
  const roomType = (sp.get("roomType") || undefined) as RoomType | undefined;
  const multiDestination = sp.get("multiDestination") === "true";
  const oneWayOnly = sp.get("oneWayOnly") === "true";
  const baggageIncluded = sp.get("baggageIncluded") === "true";
  const breakfastIncluded = sp.get("breakfastIncluded") === "true";
  const preferenceCategories = (sp.get("preferenceCategory") || "").split(",").filter(Boolean) as DestinationCategory[];
  const categoriesParam = preferenceCategories.join(",");
  const continentsParam = sp.get("continents") || "";
  const seasonKindsParam = sp.get("seasonKinds") || "";
  const editSearchParams = sp.toString();
  const combo = useMemo(() => (sp.get("combo") === "1" ? comboParams(new URLSearchParams(sp.toString())) : undefined), [sp]);

  const stops = sp.get("stops") === "4" ? 4 : sp.get("stops") === "3" ? 3 : 2;
  const [mode, setMode] = useState<"single" | "routes">(multiDestination ? "routes" : "single");
  const [singleSuggestions, setSingleSuggestions] = useState<DestinationSuggestion[]>([]);
  const [routes, setRoutes] = useState<RouteSuggestion[]>([]);
  // «طيران + فندق»: the hotel half's own budget (0 = none).
  const hotelBudget = sp.get("combo") === "1" ? Number(sp.get("hb")) || 0 : 0;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // City photographs, fetched on their own so the fares never wait for them.
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch("/api/destination-photos")
      .then((r) => (r.ok ? r.json() : {}))
      .then((p: Record<string, string>) => setPhotos(p))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!origin || !departDate) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(null);

    fetch("/api/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin,
        tripType,
        budgetTotal: Number(budget),
        currency,
        departDate,
        returnDate,
        nights: Number(nights),
        adults: Number(adults),
        childrenAges,
        infants: Number(infants),
        directFlightsOnly: directOnly,
        minHotelStars: Number(minStars),
        roomType,
        multiDestination,
        stops,
        oneWayOnly,
        baggageIncluded,
        breakfastIncluded,
        preferenceCategories,
        continents: continentsParam ? continentsParam.split(",") : [],
        seasonKinds: seasonKindsParam ? seasonKindsParam.split(",") : [],
        // Flight + hotel: price a hotel at every stop of a route, or in each
        // suggested city — held to the hotel budget.
        ...(sp.get("combo") === "1"
          ? { hotel: { rooms: Number(sp.get("hr")) || 1, minStars: Number(sp.get("hs")) || 0, budget: Number(sp.get("hb")) || 0 } }
          : {}),
      }),
    })
      // A refused or failed search is an error to say so — never an empty
      // list that reads as "no destinations fit your budget".
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        setMode(data.mode);
        if (data.mode === "routes") {
          setRoutes(data.routes || []);
        } else {
          setSingleSuggestions(data.suggestions || []);
        }
      })
      .catch((e) => {
        setError("error");
        track("service_failure", { service: "discover", reason: String((e as Error)?.message ?? "error").slice(0, 40) });
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    origin,
    tripType,
    budget,
    currency,
    departDate,
    returnDate,
    nights,
    adults,
    directOnly,
    minStars,
    roomType,
    multiDestination,
    stops,
    oneWayOnly,
    baggageIncluded,
    breakfastIncluded,
    categoriesParam,
    continentsParam,
    seasonKindsParam,
  ]);

  // Generated prices never reach a visitor — see the note in results/page.tsx.
  // Suggestions are *made of* prices here, so when they are generated there is
  // nothing honest left to show and the whole list is replaced.
  const isGeneratedData = useMemo(() => {
    if (mode === "routes") return false;
    return singleSuggestions.some((s) => s.flight?.isMock || s.hotel?.isMock);
  }, [mode, singleSuggestions]);
  const showGenerated = process.env.NODE_ENV === "development";
  const pricesUnavailable = isGeneratedData && !showGenerated;

  // Strict (owner, 8 Dec): only what is priced within the budget is shown —
  // again here, so an older cached answer cannot bring one back.
  const budgetN = Number(budget);
  const fitSingles = singleSuggestions.filter((s) => suggestionFits(s, budgetN, hotelBudget));
  const fitRoutes = routes.filter((r) => routeFits(r, budgetN, hotelBudget));
  const hasResults = mode === "routes" ? fitRoutes.length > 0 : fitSingles.length > 0;
  // "RUH مطار الملك خالد الدولي - الرياض" → "الرياض": the city, as the
  // route line names it.
  const originAirport = findAirport(origin.slice(0, 3));
  const originLabel = origin.includes(" - ")
    ? origin.split(" - ").pop()!.trim()
    : originAirport
      ? locale === "ar"
        ? originAirport.cityAr
        : originAirport.cityEn
      : origin.slice(0, 3).toUpperCase();
  // ── Filters: season and visa, on what the search found ─────────────
  // Every season rating and every visa kind is offered, each a toggle;
  // nothing chosen in a row means that row does not filter.
  const [seasonPick, setSeasonPick] = useState<Classification[]>([]);
  const [visaPick, setVisaPick] = useState<VisaCategory[]>([]);
  // Continent and kind of place, beside season and visa (owner, 20 Oct).
  const [continentPick, setContinentPick] = useState<Continent[]>([]);
  const [kindPick, setKindPick] = useState<DestinationCategory[]>([]);
  // The kind of season (winter, snow, dry…), beside the weather fit.
  const [seasonKindPick, setSeasonKindPick] = useState<SeasonKind[]>([]);
  // Every place within the budget is listed (the traveller filters), a page at a time.
  const PAGE = 24;
  const [shownWithin, setShownWithin] = useState(PAGE);
  const filterKey = `${seasonPick.join()}|${visaPick.join()}|${continentPick.join()}|${kindPick.join()}|${seasonKindPick.join()}`;
  const [lastKey, setLastKey] = useState(filterKey);
  if (lastKey !== filterKey) {
    setLastKey(filterKey);
    setShownWithin(PAGE);
  }
  type Place = DestinationSuggestion["place"];
  type Tagged = { place?: Place; continent?: string; categories?: DestinationCategory[] };
  const continentOf = (x: Tagged) => (x.continent ?? (x.place ? findCountry(x.place.countryCode)?.continent : undefined)) as Continent | undefined;
  const placeOk = (x: Tagged, skip?: "continent" | "kind") => {
    const p = x.place;
    const c = continentOf(x);
    return (
      (seasonPick.length === 0 || (p?.classification !== undefined && seasonPick.includes(p.classification))) &&
      (visaPick.length === 0 || (p?.visa !== undefined && visaPick.includes(p.visa))) &&
      (seasonKindPick.length === 0 || (p?.seasonKinds ?? []).some((k) => seasonKindPick.includes(k))) &&
      (skip === "continent" || continentPick.length === 0 || (c !== undefined && continentPick.includes(c))) &&
      (skip === "kind" || kindPick.length === 0 || (x.categories ?? []).some((k) => kindPick.includes(k)))
    );
  };
  const singles = fitSingles.filter((s) => placeOk(s));
  // A route matches a continent or kind when any of its stops does.
  const routeOk = (r: RouteSuggestion, skip?: "continent" | "kind") =>
    r.stops.every((st) => placeOk({ place: st.place, continent: continentPick[0], categories: kindPick })) &&
    (skip === "continent" || continentPick.length === 0 || r.stops.some((st) => { const c = continentOf(st); return c !== undefined && continentPick.includes(c); })) &&
    (skip === "kind" || kindPick.length === 0 || r.stops.some((st) => (st.categories ?? []).some((k) => kindPick.includes(k))));
  const routeList = fitRoutes.filter((r) => routeOk(r));
  const within: (DestinationSuggestion | RouteSuggestion)[] = mode === "routes" ? routeList : singles;
  const filtered = seasonPick.length > 0 || visaPick.length > 0 || continentPick.length > 0 || kindPick.length > 0 || seasonKindPick.length > 0;
  const clearAll = () => {
    setSeasonPick([]);
    setVisaPick([]);
    setContinentPick([]);
    setKindPick([]);
    setSeasonKindPick([]);
  };
  const money = (n: number) => `${Math.abs(n).toLocaleString("en-US")} ${currency}`;
  const d = dict.discoverResults;
  const ft = dict.filters;

  // How many results each choice would keep, so a chip with nothing behind
  // it says so before it is tapped.
  const allPlaces: Place[] = mode === "routes" ? fitRoutes.flatMap((r) => r.stops.map((st) => st.place)) : fitSingles.map((x) => x.place);
  const seasonCount = (c: Classification) => allPlaces.filter((p) => p?.classification === c).length;
  const visaCount = (v: VisaCategory) => allPlaces.filter((p) => p?.visa === v).length;
  const seasonKindCount = (k: SeasonKind) => allPlaces.filter((p) => p?.seasonKinds?.includes(k)).length;
  const seasonKindsSeen = SEASON_KINDS.filter((k) => seasonKindCount(k) > 0);
  const tagged: Tagged[] = mode === "routes" ? fitRoutes.flatMap((r) => r.stops) : fitSingles;
  const continentCount = (c: Continent) => tagged.filter((x) => placeOk(x, "continent") && continentOf(x) === c).length;
  const kindCount = (k: DestinationCategory) => tagged.filter((x) => placeOk(x, "kind") && (x.categories ?? []).includes(k)).length;
  const continentsSeen = CONTINENTS.filter((c) => tagged.some((x) => continentOf(x) === c));
  const KINDS: DestinationCategory[] = ["beach", "nature", "adventure", "city", "culture", "family"];
  const visaLabels: Record<VisaCategory, string> = {
    free: dict.visa.statusFree,
    arrival: dict.visa.statusArrival,
    eta: dict.visa.statusEta,
    required: dict.visa.statusRequired,
  };
  const pretty = (iso: string) =>
    iso
      ? new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        })
      : "";
  const travellers = Number(adults) + childrenAges.length + Number(infants);


  const renderSingle = (list: DestinationSuggestion[]) => (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
      {list.map((s) => (
        <DestinationCard
          key={s.destinationCode}
          suggestion={s}
          locale={locale}
          origin={origin}
          departDate={departDate}
          returnDate={returnDate}
          travelers={{ adults: Number(adults), childrenAges, infants: Number(infants) }}
          currency={currency}
          directOnly={directOnly}
          baggageIncluded={baggageIncluded}
          photo={s.place ? photos[`${s.place.countryCode}/${s.place.citySlug}`] : undefined}
          hotelFirst={tripType === "hotel"}
          combo={combo}
          onChoose={onChoose && (() => onChoose({ country: s.place?.countryCode, slug: s.place?.citySlug, label: locale === "ar" ? s.destinationNameAr : s.destinationNameEn, airport: s.destinationCode }))}
        />
      ))}
    </div>
  );
  const renderRoutes = (list: RouteSuggestion[]) => (
    <div className="space-y-5">
      {list.map((r) => (
        <RouteCard
          key={r.stops.map((x) => x.code).join("-")}
          route={r}
          locale={locale}
          originLabel={originLabel}
          travelers={{ adults: Number(adults), childrenAges, infants: Number(infants) }}
          currency={currency}
          directOnly={directOnly}
          baggageIncluded={baggageIncluded}
          photos={photos}
          budget={Number(budget)}
          onChoose={
            onChoose &&
            r.stops[0] &&
            (() => onChoose({ country: r.stops[0].place?.countryCode, slug: r.stops[0].place?.citySlug, label: locale === "ar" ? r.stops[0].nameAr : r.stops[0].nameEn, airport: r.stops[0].code }))
          }
        />
      ))}
    </div>
  );

  return (
    <div className={embedded ? "" : "bg-mist-50"} data-discover-results={embedded ? "embedded" : "page"}>
      {/* Inside the conversation the search is already said above it: no band. */}
      {!embedded && <ResultsBand
        locale={locale}
        eyebrow={d.eyebrow}
        title={mode === "routes" ? d.titleRoutes : d.title}
        facts={[
          dict.discoverResults.searchLine.split(" · ")[0].replace("{origin}", originLabel),
          returnDate ? `${pretty(departDate)} ${locale === "ar" ? "←" : "→"} ${pretty(returnDate)}` : pretty(departDate),
          countLabel(travellers, { one: dict.results.travelersOne, two: dict.results.travelersTwo, few: dict.results.travelersFew, many: dict.results.travelersMany }),
          (tripType === "hotel" ? d.budgetFactHotel : tripType === "both" ? d.budgetFactBoth : d.budgetFact).replace("{budget}", money(Number(budget))),
        ]}
        backHref={`/${locale}?${editSearchParams}#plan`}
        backLabel={d.backToSearch}
      />}

      <div className={embedded ? "pb-2 pt-1" : "mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6"}>
        {showGenerated && isGeneratedData && !loading && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Generated data (no provider key configured). Hidden in production.
          </div>
        )}

        {!loading && !error && pricesUnavailable && (
          <PricesUnavailable
            locale={locale}
            dict={dict}
            exploreHref={`/${locale}/attractions`}
            planHref={`/${locale}/itinerary`}
          />
        )}

        {/* The filters, first: in season, and the visa a Saudi passport needs. */}
        {!loading && !error && !pricesUnavailable && hasResults && (
          // The site's filter pills: each opens every option with how
          // many results it keeps; several can be chosen.
          <div className={`mb-5 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5 ${FILTER_ROW}`}>
            <FilterPill<Classification>
              locale={locale}
              multi
              icon="🌤"
              label={ft.season}
              allLabel={ft.allSeasons}
              value={seasonPick}
              onChange={setSeasonPick}
              options={CLASS_ORDER.map((c) => ({ value: c, label: `${CLASS_DOT[c]} ${dict.travelSeasons.classes[c]}`, count: seasonCount(c) }))}
            />
            {seasonKindsSeen.length > 1 && (
              <FilterPill<SeasonKind>
                locale={locale}
                multi
                icon="🍂"
                label={ft.seasonKind}
                allLabel={ft.allSeasonKinds}
                value={seasonKindPick}
                onChange={setSeasonKindPick}
                options={seasonKindsSeen.map((k) => ({ value: k, label: `${SEASON_KIND_ICON[k]} ${ft.seasonKinds[k]}`, count: seasonKindCount(k) }))}
              />
            )}
            <FilterPill<VisaCategory>
              locale={locale}
              multi
              icon="🛂"
              label={ft.visa}
              allLabel={ft.allVisas}
              value={visaPick}
              onChange={setVisaPick}
              options={VISA_ORDER.map((v) => ({ value: v, label: visaLabels[v], count: visaCount(v) }))}
            />
            {continentsSeen.length > 1 && (
              <FilterPill<Continent>
                locale={locale}
                multi
                icon="🌍"
                label={ft.continent}
                allLabel={ft.allContinentsShort}
                value={continentPick}
                onChange={setContinentPick}
                options={continentsSeen.map((c) => ({ value: c, label: dict.attractions.continents[c], count: continentCount(c) }))}
              />
            )}
            <FilterPill<DestinationCategory>
              locale={locale}
              multi
              icon="🧭"
              label={ft.kind}
              allLabel={ft.allKinds}
              value={kindPick}
              onChange={setKindPick}
              options={KINDS.map((k) => ({ value: k, label: dict.categories[k], count: kindCount(k) }))}
            />
            {filtered && (
              <button
                type="button"
                onClick={clearAll}
                className="col-span-2 min-h-10 text-xs font-bold text-sea-700 hover:underline sm:ms-auto"
              >
                ✕ {dict.filters.clear}
              </button>
            )}
          </div>
        )}

        {/* The fares that chose these are seen ones, not live: they pick,
            they are not shown. The live price is one tap away on each. */}
        {!loading && hasResults && !pricesUnavailable && (mode === "routes" || singleSuggestions.length > 0) && (
          <div className="mb-5 rounded-xl bg-sea-50 px-4 py-3 text-sm leading-relaxed text-navy-800 ring-1 ring-sea-100">
            ℹ️ {d.pickedNotice.replace("{budget}", money(Number(budget)))}
            {mode === "routes" && <> {d.routesNotice}</>}
            {mode !== "routes" && tripType === "both" && <> {d.pickedNoticeHotel}</>}
          </div>
        )}

        {loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl bg-white ring-1 ring-black/5" />
            ))}
          </div>
        )}

        {!loading && error && (
          <p className="py-4 text-center text-sm text-red-600">
            {locale === "ar" ? "حدث خطأ أثناء البحث، حاول مرة أخرى." : "Something went wrong while searching. Please try again."}
          </p>
        )}

        {!loading && !error && !pricesUnavailable && !hasResults && (
          <div data-discover-empty className="py-10 text-center text-navy-500">
            <p>{mode === "routes" ? d.noRoutes : d.noResults}</p>
            {emptyAction && <div className="mt-4">{emptyAction}</div>}
          </div>
        )}

        {/* Within budget: the answer. */}
        {!loading && !pricesUnavailable && mode !== "routes" && within.length > 0 && (
          <h2 className="mb-4 font-display text-lg font-extrabold text-navy-900">{d.withinTitle.replace("{count}", String(within.length))}</h2>
        )}
        {!loading && !pricesUnavailable && within.length > 0 &&
          (mode === "routes"
            ? renderRoutes(within as RouteSuggestion[])
            : renderSingle((within as DestinationSuggestion[]).slice(0, shownWithin)))}
        {!loading && !pricesUnavailable && mode !== "routes" && within.length > shownWithin && (
          <ShowMore onClick={() => setShownWithin((n) => n + PAGE)} label={d.showMore.replace("{count}", String(within.length - shownWithin))} />
        )}

        {/* The filters above leave nothing: say so, and offer to clear them. */}
        {!loading && !pricesUnavailable && hasResults && within.length === 0 && (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5">
            <p className="text-navy-600">{d.noMatch}</p>
            {filtered && (
              <button
                type="button"
                onClick={clearAll}
                className="mt-3 rounded-full bg-navy-900 px-4 py-2 text-sm font-bold text-white"
              >
                {d.clearFilters}
              </button>
            )}
          </div>
        )}

        {/* Nothing over the budget and nothing unpriced is shown (owner,
            8 Dec): no «other places for your dates», no «over budget» button. */}
        {!embedded && <QuickFeedback area="discover" className="mt-10" />}
      </div>
    </div>
  );
}

function ShowMore({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <div className="mt-5 text-center">
      <button
        type="button"
        onClick={onClick}
        className="min-h-10 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-navy-900 shadow-sm ring-1 ring-mist-300 transition hover:ring-navy-300"
      >
        {label}
      </button>
    </div>
  );
}
