"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/types";
import type { MapPin } from "@/lib/mapPins";
import { filterPlaces, placeKinds, type PlaceFilter, type PlaceListItem } from "@/components/CityPlacesExplorer";
import PlaceFilters from "@/components/PlaceFilters";
import CityPlacesPlanner, { type PlanRestaurant } from "@/components/CityPlacesPlanner";
import AttractionsMap from "@/components/AttractionsMap";
import MapDownloads from "@/components/MapDownloads";
import { CITY_SECTION_EVENT, type CitySection } from "@/lib/citySection";

export type CityView = "list" | "map" | "activities" | "services" | "plan";
type PlacesMode = "list" | "map";

/** After the tab's content is in, so the page has its new height. */
function scrollTo(el: Element | null) {
  requestAnimationFrame(() => requestAnimationFrame(() => el?.scrollIntoView({ block: "start", behavior: "smooth" })));
}

/**
 * A city's page below its facts: four tabs as tiles (owner 9 Dec) —
 * «المعالم» (the places as a list or on the map, the kinds and «الأبرز / الكل»
 * as filters), «الأنشطة والتذاكر», «خدمات رحلتك» and «خطتك السياحية» (the
 * ready plan or picking your own). The map is a way of seeing the places,
 * no longer a tab of its own.
 *
 * "📍 On the map" on any card opens the map on that pin, and coming back
 * puts you at the same card. The planner stays mounted whichever tab is
 * open, so a half-picked plan survives the trip; its plans open over the
 * page.
 *
 * The map shows exactly the places the list shows — including the landmarks
 * the guide adds by hand — so the two can never disagree.
 */
export default function CityPlacesView({
  locale,
  initialView,
  places,
  countryCode,
  citySlug,
  smartReady = false,
  cityName,
  countryName,
  mapTitle,
  fileBase,
  plannerDict,
  mapDict,
  downloadsDict,
  labels,
  activities,
  services,
  restaurants,
}: {
  locale: Locale;
  initialView: CityView;
  places: PlaceListItem[];
  countryCode: string;
  citySlug: string;
  /** Our planner has this city's guide: every «أنشئ لي» goes to it. */
  smartReady?: boolean;
  cityName: string;
  countryName: string;
  mapTitle: string;
  fileBase: string;
  plannerDict: React.ComponentProps<typeof CityPlacesPlanner>["dict"];
  mapDict: React.ComponentProps<typeof AttractionsMap>["dict"];
  downloadsDict: React.ComponentProps<typeof MapDownloads>["dict"];
  labels: {
    viewList: string;
    viewMap: string;
    modeList: string;
    modeMap: string;
    showOnMap: string;
    downloadAll: string;
    plan: string;
    activities: string;
    services: string;
  };
  /** «الأنشطة» tab: tours and every activity partner for the city. */
  activities?: React.ReactNode;
  /** «خدمات رحلتك» tab: eSIM, transfers, car, luggage — every partner. */
  services?: React.ReactNode;
  /** The city's stored restaurants, for the plan's meals. */
  restaurants?: PlanRestaurant[];
}) {
  const [section, setSection] = useState<CitySection>(
    initialView === "list" || initialView === "map" ? "places" : initialView,
  );
  const [mode, setMode] = useState<PlacesMode>(initialView === "map" ? "map" : "list");
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const top = useRef<HTMLDivElement | null>(null);
  // One filter for the list and the map: the city's first kind, our guide's
  // best-known first, no search.
  const [filter, setFilter] = useState<PlaceFilter>(() => ({
    kind: placeKinds(places)[0]?.kind ?? "historic",
    featured: true,
    query: "",
  }));
  const visibleKeys = useMemo(
    () => new Set(filterPlaces(places, filter, Boolean(plannerDict.guide)).map((p) => p.key)),
    [places, filter, plannerDict.guide],
  );

  const pins: MapPin[] = useMemo(
    () =>
      places
        .filter((p) => p.lat !== undefined && p.lon !== undefined)
        .map((p) => ({
          key: p.key,
          name: p.name,
          lat: p.lat as number,
          lon: p.lon as number,
          photo: p.photo,
          extract: p.description,
          category: p.category,
          englishOnly: p.englishOnly,
        })),
    [places],
  );

  // The address bar says which tab (and which way of seeing the places) is
  // open, so a shared link opens the same one; other query parameters (the
  // way back to a search, a plan's dates) are kept.
  const show = useCallback((nextSection: CitySection, nextMode?: PlacesMode) => {
    setSection(nextSection);
    if (nextMode) setMode(nextMode);
    const url = new URL(window.location.href);
    const placesMode = nextMode ?? (url.searchParams.get("view") === "map" ? "map" : "list");
    const view = nextSection !== "places" ? nextSection : placesMode === "map" ? "map" : null;
    if (view) url.searchParams.set("view", view);
    else url.searchParams.delete("view");
    // «#trip-plan» belongs to the plan tab only.
    if (nextSection !== "plan" && url.hash === "#trip-plan") url.hash = "";
    window.history.replaceState(window.history.state, "", url);
  }, []);

  // Every way into the plan — «#trip-plan» from an e-mail or a search,
  // «?plan=1», «?view=plan» — opens its tab; and any part of the page can ask
  // for a tab (CityInfoTabs' «افتح الخطة الجاهزة», «تصفّح المعالم»).
  useEffect(() => {
    const fromAddress = () => {
      const q = new URLSearchParams(window.location.search);
      if (window.location.hash === "#trip-plan" || q.get("plan") === "1" || q.get("view") === "plan") {
        setSection("plan");
        scrollTo(document.getElementById("trip-plan"));
      }
    };
    fromAddress();
    const onHash = () => fromAddress();
    const onAsk = (e: Event) => {
      const want = (e as CustomEvent<CitySection>).detail;
      show(want);
      scrollTo(want === "plan" ? document.getElementById("trip-plan") : top.current);
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener(CITY_SECTION_EVENT, onAsk);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener(CITY_SECTION_EVENT, onAsk);
    };
  }, [show]);

  const showOnMap = useCallback(
    (place: PlaceListItem) => {
      setFocusKey(place.key);
      show("places", "map");
      // After the list is hidden and the map is in: the page is much shorter
      // by then, and scrolling before that lands below the tabs.
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          top.current?.scrollIntoView({ block: "start" }),
        ),
      );
    },
    [show],
  );

  const backToList = useCallback(() => {
    show("places", "list");
    // Back to the card they left from, once the list is visible again.
    const key = focusKey;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = key ? document.getElementById(`place-${key}`) : null;
        (el ?? top.current)?.scrollIntoView({ block: el ? "center" : "start" });
      }),
    );
  }, [focusKey, show]);

  // «اختر بنفسك» in the plan tab: picking happens on the places' cards.
  const startPicking = useCallback(() => {
    show("places", "list");
    requestAnimationFrame(() => requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" })));
  }, [show]);

  const tabs: { id: CitySection; icon: string; label: string; count?: number }[] = [
    { id: "places", icon: "📍", label: labels.viewList, count: places.length },
    ...(activities ? [{ id: "activities" as const, icon: "🎟️", label: labels.activities }] : []),
    ...(services ? [{ id: "services" as const, icon: "🧳", label: labels.services }] : []),
    { id: "plan", icon: "🧭", label: labels.plan },
  ];

  const modeBtn = (m: PlacesMode) =>
    `inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:text-sm ${
      mode === m ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:bg-mist-100"
    }`;

  return (
    <div ref={top} id="places" className="scroll-mt-24">
      {/* Four tiles, every choice in view on a phone (no sideways swipe):
          the icon over the name, the places' count in the corner. */}
      <div
        role="tablist"
        aria-label={cityName}
        className="mb-4 grid gap-1.5 sm:gap-2"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t) => {
          const sel = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={sel}
              data-section={t.id}
              onClick={() => {
                if (t.id === "places") {
                  if (mode === "map") show("places", "map");
                  else backToList();
                } else show(t.id);
                if (t.id === "plan") scrollTo(document.getElementById("trip-plan"));
              }}
              className={`relative flex min-h-[3.75rem] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center text-[11px] font-extrabold leading-tight ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:min-h-14 sm:flex-row sm:gap-2 sm:text-sm ${
                sel ? "bg-navy-900 text-white shadow-[var(--shadow-card)] ring-navy-900" : "bg-white text-navy-800 shadow-sm ring-mist-200 hover:ring-navy-300"
              }`}
            >
              <span aria-hidden="true" className="text-lg leading-none">
                {t.icon}
              </span>
              <span className="break-words">{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`absolute end-1 top-1 rounded-full px-1 text-[9px] font-black leading-[1.1rem] tabular-nums sm:static sm:px-1.5 sm:text-[11px] ${
                    sel ? "bg-white/20 text-sun-300" : "bg-mist-100 text-navy-600"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* «المعالم» (owner 9 Dec): the filters first, then the list or the
          map with the search, then the places — the same filters for both. */}
      {section === "places" && (
        <>
          <PlaceFilters
            places={places}
            filter={filter}
            onChange={setFilter}
            kindLabels={{
              historic: plannerDict.attractionsHeading,
              activity: plannerDict.activitiesHeading,
              food: plannerDict.cuisineHeading,
              place: plannerDict.otherHeading,
            }}
            featuredLabel={plannerDict.guide?.featured}
            allLabel={plannerDict.guide?.all}
          />
          <div className="mb-4 flex items-center gap-2">
            <div role="radiogroup" aria-label={labels.viewList} className="inline-flex shrink-0 rounded-full bg-white p-1 shadow-sm ring-1 ring-mist-200">
              <button type="button" role="radio" aria-checked={mode === "list"} onClick={backToList} className={modeBtn("list")}>
                <span aria-hidden="true">📋</span>
                {labels.modeList}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "map"}
                onClick={() => {
                  setFocusKey(null);
                  show("places", "map");
                }}
                className={modeBtn("map")}
              >
                <span aria-hidden="true">🗺️</span>
                {labels.modeMap}
              </button>
            </div>
            <input
              type="search"
              value={filter.query}
              onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
              placeholder={plannerDict.searchPlaceholder}
              aria-label={plannerDict.searchPlaceholder}
              className="min-h-11 min-w-0 flex-1 rounded-full border border-mist-200 bg-white px-4 text-sm text-navy-900 shadow-sm outline-none transition focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20 placeholder:text-navy-400 sm:max-w-sm"
            />
          </div>
          {/* Taking every place to a maps app belongs with the map. */}
          {mode === "map" && pins.length > 0 && (
            <div className="mb-3 flex justify-end">
              <MapDownloads pins={pins} title={mapTitle} fileBase={fileBase} dict={downloadsDict} compactLabel={labels.downloadAll} />
            </div>
          )}
        </>
      )}

      {section === "activities" && activities}
      {section === "services" && services}

      {/* Always mounted: the plan card shows in «خطتك السياحية», the list in
          «المعالم» — the picks and an open plan survive every switch. */}
      <CityPlacesPlanner
        locale={locale}
        places={places}
        cityName={cityName}
        countryCode={countryCode}
        citySlug={citySlug}
        smartReady={smartReady}
        countryName={countryName}
        dict={plannerDict}
        onShowOnMap={pins.length ? showOnMap : undefined}
        restaurants={restaurants}
        showOnMapLabel={labels.showOnMap}
        showCard={section === "plan"}
        showList={section === "places" && mode === "list"}
        onPickStart={startPicking}
        filter={filter}
      />

      {/* The map is built when it is shown: Leaflet cannot size itself while hidden. */}
      {section === "places" && mode === "map" && (
        <AttractionsMap
          key={focusKey ?? "all"}
          locale={locale}
          countryCode={countryCode}
          citySlug={citySlug}
          pins={pins}
          dict={mapDict}
          focusKey={focusKey}
          onShowList={backToList}
          visibleKeys={visibleKeys}
        />
      )}
    </div>
  );
}
