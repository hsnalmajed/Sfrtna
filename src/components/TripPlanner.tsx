"use client";

import { CABINS, type Cabin } from "@/lib/types";
import { DEP_SLOTS, type DepSlot } from "@/lib/flightPrefs";
import { SEASON_KINDS, SEASON_KIND_ICON, type SeasonKind } from "@/lib/travelSeason/kinds";
import { useEffect, useRef, useState } from "react";
import { warmFlightSearch } from "@/components/FlightMetasearch";
import { tripCityFrom } from "@/lib/tripCity";
import { useRouter, useSearchParams } from "next/navigation";
import type { DestinationCategory, FlightRoute, Locale, TravelerCounts } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import TravelersPicker from "@/components/TravelersPicker";
import AirportInput from "@/components/AirportInput";
import { currencyForOrigin } from "@/components/CurrencySelect";
import DateRangeInput from "@/components/DateRangeInput";
import Icon, { type IconName } from "@/components/ui/Icon";
import { parseChildrenAges, serializeChildrenAges } from "@/lib/searchParamsUtil";
import { strictIata } from "@/lib/flights";
import { CONTINENTS, type Continent } from "@/lib/countries";
import { focusFirstError, hasErrors, type FieldErrors } from "@/lib/formErrors";
import { formStyles, type FormTone } from "@/lib/formTone";
import { BudgetInput, ChoiceChips, EdgeTabs, FieldLabel, PreferencesPanel, Toggle, nightsBetween, toDigits } from "@/components/PlannerFields";
import { useDefaultOrigin } from "@/lib/useOrigin";
import { useProfileOnce } from "@/lib/useMember";
import type { Profile } from "@/lib/memberItems";
import { trackSearchUrl } from "@/lib/analytics";
import ComboHotelFields from "@/components/ComboHotelFields";
import { readCombo, writeCombo, type ComboHotel } from "@/lib/combo";
import { useFormV2 } from "@/lib/formV2";
import HotelNameInput from "@/components/HotelNameInput";
import { Caption, Card, Chips, GoButton, Halves, MoreFold, Row, RouteSwitch, SuggestSwitch, flatInput } from "@/components/SearchV2";
import { MAX_ROOMS } from "@/lib/rooms";

/**
 * The flight planner, laid out the way a traveller thinks.
 *
 * Flights only. It used to be one form for flights, hotels or both, with a
 * three-way switch and hotel questions (stars, room or apartment, breakfast)
 * hanging off it. Those were two different searches sharing a box: a flight
 * budget and a hotel budget are different numbers, and a hotel question on
 * a flight search is noise. Hotels have their own planner now (HotelPlanner),
 * chosen one step earlier on the homepage.
 *
 * The order on screen is the order of the questions in someone's head:
 *
 *   1. Do I know where I'm going?          the two tabs on the panel's edge
 *   2. Round trip, one way, several cities
 *   3. From where, to where, when, who,    one row, read in one glance
 *      and for how much?
 *   4. Anything particular?                optional, and labelled as optional
 *   5. Go.
 *
 * Both tabs drive one form with one set of state, so switching from "I know
 * where" to "suggest somewhere" keeps everything already typed — checking
 * whether the same money buys a better trip elsewhere costs one click.
 *
 * The three destinations this can submit to:
 *   known + multi-city  → /multicity-results  (the legs the traveller listed)
 *   known               → /results
 *   suggest             → /discover-results
 */

type Mode = "known" | "discover";

/**
 * One flight of a multi-city trip, the way every flight search asks for it:
 * from, to, and the day. `autoOrigin` is true while the "from" is still the
 * one we filled in from the flight before — typing over it hands it back to
 * the traveller, and we stop following.
 */
interface LegDraft {
  origin: string;
  destination: string;
  date: string;
  autoOrigin: boolean;
}

/** Five flights, like Google Flights: enough for any real trip. */
const MAX_LEGS = 5;

const CATEGORY_OPTIONS: DestinationCategory[] = [
  "beach",
  "nature",
  "adventure",
  "city",
  "culture",
  "family",
];

export default function TripPlanner({
  locale,
  tone = "light",
  preset,
  combo = false,
}: {
  locale: Locale;
  /**
   * A starting trip handed over by the page (a query string), read instead
   * of the URL's — the season tab's "book your trip to <city>" uses it to
   * open the form with that city already filled in.
   */
  preset?: string;
  /** "dark" when the form sits on the hero photograph — see formTone.ts. */
  tone?: FormTone;
  /** «طيران + فندق»: the hotel's own fields, budget and preferences under the flight's. */
  combo?: boolean;
}) {
  // The results page runs the partner's flight search; fetch its script
  // and open its connections while this form is being filled in.
  useEffect(() => {
    warmFlightSearch();
  }, []);
  const dict = useDictionary();
  const router = useRouter();
  const urlParams = useSearchParams();
  // Only initial values are read from here, so which source wins is fixed
  // for the life of the form.
  const sp = preset !== undefined ? new URLSearchParams(preset) : urlParams;
  const dark = tone === "dark";
  const v2 = useFormV2();

  // Arriving from a results page's "edit search" carries every answer back,
  // including which tab it came from.
  const [mode, setMode] = useState<Mode>(sp.get("mode") === "discover" ? "discover" : "known");

  const [tripRouteRaw, setTripRoute] = useState<FlightRoute>(
    (sp.get("tripRoute") as FlightRoute) || "roundtrip"
  );
  // A flight + hotel trip is a round trip: the hotel runs from landing to
  // flying back (one way has no check-out; several cities, several hotels).
  // The new forms offer every route with a hotel too (owner, 4 Dec): one way
  // asks when the hotel ends; several cities, a hotel in each between flights.
  const tripRoute: FlightRoute = combo && !v2 ? "roundtrip" : tripRouteRaw;
  const [hotelOut, setHotelOut] = useState(sp.get("hco") || "");
  const [comboHotel, setComboHotel] = useState<ComboHotel>(() => readCombo(sp));
  const [origin, setOrigin] = useState(sp.get("origin") || "");
  // The nearest airport fills an empty origin — unless the member's profile
  // already named theirs (whichever answers first, the profile wins).
  const profileOrigin = useRef(false);
  useDefaultOrigin(origin, (iata) => setOrigin((cur) => (profileOrigin.current ? cur : iata)));
  const [destination, setDestination] = useState(sp.get("destination") || "");
  // Suggest + several countries: how many countries the route visits.
  // Suggest + several countries: how many. Ours to propose from the trip's
  // length (owner, 4 Dec: 10 days and 4 countries makes no sense) — about
  // three nights a country, 2 to 4 — the traveller may pick fewer.
  const [stopCount, setStopCountRaw] = useState<number>(Number(sp.get("stops")) || 0);
  const setStopCount = (n: number) => setStopCountRaw(n);
  // Continents to suggest from; none chosen = no preference.
  const [continents, setContinents] = useState<Continent[]>(() =>
    (sp.get("continents") ?? "").split(",").filter((c): c is Continent => CONTINENTS.includes(c as Continent))
  );
  // Kinds of season in the month of travel (owner, 21 Oct): winter, snow…
  const [seasonKinds, setSeasonKinds] = useState<SeasonKind[]>(() =>
    (sp.get("seasonKinds") ?? "").split(",").filter((k): k is SeasonKind => (SEASON_KINDS as readonly string[]).includes(k))
  );
  // Any number of kinds of place (owner, 20 Oct: "more than one choice").
  const [preferenceCategories, setPreferenceCategories] = useState<DestinationCategory[]>(() =>
    (sp.get("preferenceCategory") ?? "")
      .split(",")
      .filter((c): c is DestinationCategory => CATEGORY_OPTIONS.includes(c as DestinationCategory))
  );
  const [departDate, setDepartDate] = useState(sp.get("departDate") || "");
  const [returnDate, setReturnDate] = useState(sp.get("returnDate") || "");
  const [travelers, setTravelers] = useState<TravelerCounts>({
    adults: Number(sp.get("adults")) || 2,
    childrenAges: parseChildrenAges(sp.get("childrenAges")),
    infants: Number(sp.get("infants")) || 0,
  });
  const [budget, setBudget] = useState(toDigits(sp.get("budget") || ""));
  const [currency, setCurrency] = useState(sp.get("currency") || "SAR");
  const [directOnly, setDirectOnly] = useState(sp.get("directOnly") === "true");
  const [baggageIncluded, setBaggageIncluded] = useState(sp.get("baggageIncluded") === "true");
  // Cabin and departure time (owner, 27 Oct): on a flight to a place the
  // traveller chose. "Suggest a destination" ranks by economy fares, so it
  // does not ask.
  const [cabin, setCabin] = useState<Cabin>(() => ((CABINS as string[]).includes(sp.get("cabin") || "") ? (sp.get("cabin") as Cabin) : "economy"));
  const [depSlots, setDepSlots] = useState<DepSlot[]>(() =>
    (sp.get("dep") || "").split(",").filter((x): x is DepSlot => (DEP_SLOTS as readonly string[]).includes(x))
  );
  // Flights after the first. The first flight's "from" and date are the
  // form's own origin and departure date, so the rest of the planner (the
  // currency that follows the departure city, the edit-search round trip)
  // keeps working unchanged.
  const [legs, setLegs] = useState<LegDraft[]>(() => {
    const raw = sp.get("legs");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 2) {
          return parsed.map((l: Partial<LegDraft>) => ({
            origin: String(l.origin ?? ""),
            destination: String(l.destination ?? ""),
            date: String(l.date ?? ""),
            autoOrigin: false,
          }));
        }
      } catch {
        // fall through to defaults
      }
    }
    return [
      { origin: "", destination: "", date: "", autoOrigin: true },
      { origin: "", destination: "", date: "", autoOrigin: true },
    ];
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  // The optional row is always open on a wide screen, where it costs one
  // line; on a phone it folds away behind its heading.

  /**
   * The currency follows the departure city until the traveller says
   * otherwise — someone flying out of Kuwait City shouldn't have to convert
   * their own budget before they can type it.
   */
  const [currencyTouched, setCurrencyTouched] = useState(Boolean(sp.get("currency")));
  // A member's profile fills an empty form (home airport, travellers,
  // currency, flight preferences) — owner, 21 Oct.
  const [fromProfile] = useState(() => !sp.get("origin") && !sp.get("adults"));
  const [applyProfile] = useState(() => (p: Profile) => {
    if (p.origin) {
      profileOrigin.current = true;
      setOrigin(p.origin);
    }
    if (p.adults) setTravelers({ adults: p.adults, childrenAges: p.childrenAges ?? [], infants: p.infants ?? 0 });
    if (p.currency) {
      setCurrency(p.currency);
      setCurrencyTouched(true);
    }
    if (p.directOnly !== undefined) setDirectOnly(p.directOnly);
    if (p.baggage !== undefined) setBaggageIncluded(p.baggage);
  });
  useProfileOnce(fromProfile, applyProfile);
  const originCurrency = currencyForOrigin(origin);
  const effectiveCurrency = !currencyTouched && originCurrency ? originCurrency : currency;


  // "Multi-city" reads two honest ways on the two tabs: a list of cities the
  // traveller names, or a pair of destinations for us to suggest.
  const listsLegs = mode === "known" && tripRoute === "multicity";
  const isOneWay = tripRoute === "oneway";
  const showReturnDate = !isOneWay && !listsLegs;
  const tripNights =
    departDate && returnDate && returnDate > departDate ? Math.round((Date.parse(returnDate) - Date.parse(departDate)) / 86_400_000) : 0;
  const stopsMax = tripNights ? Math.max(2, Math.min(4, Math.floor(tripNights / 3))) : 4;
  const stopsBest = tripNights ? stopsMax : 2;
  const stopsShown = stopCount ? Math.max(2, Math.min(stopCount, stopsMax)) : stopsBest;
  const showDestination = mode === "known" && !listsLegs;

  /**
   * Changing where a flight lands also moves where the next one leaves from,
   * as long as the traveller hasn't typed their own — that is how Google
   * Flights and the rest behave, and it saves retyping every city twice.
   */
  function updateLeg(index: number, patch: Partial<LegDraft>) {
    setLegs((prev) =>
      prev.map((l, i) => {
        if (i === index) return { ...l, ...patch };
        if (i === index + 1 && patch.destination !== undefined && l.autoOrigin) {
          return { ...l, origin: patch.destination };
        }
        return l;
      })
    );
    setErrors((prev) => ({ ...prev, legs: "" }));
  }
  function addLeg() {
    setLegs((prev) =>
      prev.length >= MAX_LEGS
        ? prev
        : [...prev, { origin: prev[prev.length - 1]?.destination ?? "", destination: "", date: "", autoOrigin: true }]
    );
  }
  function removeLeg(index: number) {
    setLegs((prev) => {
      if (prev.length <= 2) return prev;
      const next = prev.filter((_, i) => i !== index);
      // The flight that now follows the gap leaves from where the one before
      // it landed, unless its "from" was the traveller's own.
      return next.map((l, i) =>
        i === index && i > 0 && l.autoOrigin ? { ...l, origin: next[i - 1].destination } : l
      );
    });
  }
  function swapPlaces() {
    setOrigin(destination);
    setDestination(origin);
    setErrors((prev) => ({ ...prev, origin: "", destination: "" }));
  }

  /** Every gap at once, rather than one per submit. */
  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (!origin.trim()) next.origin = dict.form.errorOrigin;
    else if (!strictIata(origin)) next.origin = dict.form.errorPlaceUnknown;
    if (showDestination && !destination.trim()) next.destination = dict.form.errorDestination;
    else if (showDestination && !strictIata(destination)) next.destination = dict.form.errorPlaceUnknown;
    else if (showDestination && strictIata(destination) === strictIata(origin)) next.destination = dict.form.errorSamePlace;
    if (listsLegs) {
      // The first flight's from/date are the form's origin and departDate.
      const flights = legs.map((l, i) =>
        i === 0 ? { ...l, origin, date: departDate } : l
      );
      if (flights.some((l) => !strictIata(l.origin) || !strictIata(l.destination) || !l.date)) {
        next.legs = dict.multicity.errorLegIncomplete;
      } else if (flights.some((l, i) => i > 0 && l.date < flights[i - 1].date)) {
        next.legs = dict.multicity.errorLegOrder;
      }
    }
    if (!departDate) next.departDate = dict.form.errorDepartDate;
    if (showReturnDate && !returnDate) next.returnDate = dict.form.errorReturnDate;
    else if (mode === "discover" && tripRoute === "multicity" && tripNights > 0 && tripNights < 4) next.returnDate = dict.form.v2StopsTooShort;
    // The budget is needed only when we choose for the traveller (owner, 27
    // Oct): «اقترح لي وجهة» ranks places by it. A flight to a place they
    // chose shows every live fare anyway; a budget only marks what fits.
    if (mode === "discover") {
      if (!budget) next.budget = dict.form.errorBudget;
      else if (Number(budget) <= 0) next.budget = dict.form.errorBudgetPositive;
    }
    if (combo) {
      if (mode === "known" && comboHotel.name.trim() && !comboHotel.picked) next.hotel = dict.hotelForm.errorPickHotel;
      // The hotel budget, like the flight's, is required only when we choose
      // the destination («اقترح لي وجهة»); a destination they chose shows every
      // hotel with its live price, the budget only narrows (owner 3 Dec).
      if (mode === "discover" && !(Number(comboHotel.budget) > 0)) next.hotelBudget = dict.combo.errorHotelBudget;
      if (v2 && mode === "known" && isOneWay && !(hotelOut > departDate)) next.hotelOut = dict.form.v2HotelOutError;
    }
    return next;
  }

  const FIELD_ORDER = ["origin", "destination", "legs", "departDate", "returnDate", "budget", "hotel", "hotelBudget", "hotelOut"];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const found = validate();
    setErrors(found);
    if (hasErrors(found)) {
      focusFirstError(found, FIELD_ORDER);
      return;
    }

    // The trip's length still travels: the discover and multi-city pages use
    // it to size the stay they plan around the flights. A one-way trip has no
    // return to measure against, so it goes as the discover default.
    const stayNights = showReturnDate ? nightsBetween(departDate, returnDate) : 5;

    // Every answer that is the same on both tabs, in one place — so the
    // three destinations below cannot drift apart.
    const shared: Record<string, string> = {
      tripType: "flight",
      tripRoute,
      origin,
      departDate,
      adults: String(travelers.adults),
      childrenAges: serializeChildrenAges(travelers.childrenAges),
      infants: String(travelers.infants),
      budget: String(Number(budget) || 0),
      currency: effectiveCurrency,
      directOnly: String(directOnly),
      baggageIncluded: String(baggageIncluded),
      nights: String(stayNights),
      ...(mode !== "discover" && cabin !== "economy" ? { cabin } : {}),
      ...(mode !== "discover" && depSlots.length ? { dep: depSlots.join(",") } : {}),
    };

    if (listsLegs) {
      const flights = legs.map((l, i) => ({
        origin: i === 0 ? origin : l.origin,
        destination: l.destination,
        date: i === 0 ? departDate : l.date,
      }));
      // Straight to the first flight's live results; the other flights are
      // tabs on that page (owner's decision, 13 Oct).
      const params = new URLSearchParams({
        ...shared,
        tripRoute: "multicity",
        origin: flights[0].origin,
        destination: flights[0].destination,
        departDate: flights[0].date,
        returnDate: "",
        legs: JSON.stringify(flights),
        leg: "0",
      });
      if (combo) {
        writeCombo({ ...comboHotel, name: "", picked: false }, params);
        if (hotelOut) params.set("hco", hotelOut);
      }
      trackSearchUrl(`/${locale}/results?${params.toString()}`);
      router.push(`/${locale}/results?${params.toString()}`);
      return;
    }

    if (mode === "discover") {
      const params = new URLSearchParams({
        ...shared,
        mode: "discover",
        returnDate: showReturnDate ? returnDate : "",
        multiDestination: String(tripRoute === "multicity"),
        stops: String(stopsShown),
        oneWayOnly: String(isOneWay),
        preferenceCategory: preferenceCategories.join(","),
        continents: continents.join(","),
        seasonKinds: seasonKinds.join(","),
      });
      if (combo) writeCombo(comboHotel, params);
      trackSearchUrl(`/${locale}/discover-results?${params.toString()}`);
      router.push(`/${locale}/discover-results?${params.toString()}`);
      return;
    }

    const params = new URLSearchParams({
      ...shared,
      mode: "known",
      destination,
      returnDate: showReturnDate ? returnDate : "",
    });
    if (combo) writeCombo(comboHotel, params);
    if (combo && isOneWay && hotelOut) params.set("hco", hotelOut);
    trackSearchUrl(`/${locale}/results?${params.toString()}`);
    router.push(`/${locale}/results?${params.toString()}`);
  }

  // ── Styles ──────────────────────────────────────────────────────────
  // Fields come from formTone.ts so the planner and every other form on the
  // site share one definition of what an input looks like. The pieces below
  // are the planner's own furniture.
  const st = formStyles(tone);
  const inputClass = st.input;
  const errorClass = `mt-1.5 text-xs font-semibold ${dark ? "text-rose-300" : "text-red-600"}`;
  const labelRow = `mb-1.5 flex items-center gap-1.5 text-xs font-bold ${
    dark ? "text-white/70" : "text-navy-700"
  }`;
  const labelIcon = `h-3.5 w-3.5 ${dark ? "text-sun-400" : "text-sun-600"}`;
  const sectionTitle = `text-sm font-bold ${dark ? "text-white/90" : "text-navy-900"}`;
  const muted = `text-xs ${dark ? "text-white/55" : "text-navy-500"}`;
  const divider = dark ? "border-white/10" : "border-mist-200";

  const routes: { value: FlightRoute; label: string; icon: IconName }[] = [
    { value: "roundtrip", label: dict.form.tripRouteRoundtrip, icon: "roundtrip" },
    { value: "oneway", label: dict.form.tripRouteOneway, icon: "oneway" },
    { value: "multicity", label: dict.form.tripRouteMulticity, icon: "route" },
  ];

  if (v2) {
    const f = dict.form;
    const discover = mode === "discover";
    const line = dark ? "border-white/10" : "border-mist-200";
    const flat = flatInput(dark);
    const formErrors = [errors.origin, errors.destination, errors.legs, errors.departDate || errors.returnDate, errors.budget].filter(Boolean);
    const travellersField = (
      <TravelersPicker
        locale={locale}
        value={travelers}
        onChange={setTravelers}
        tone={tone}
        flat={discover ? f.v2CapPax : f.v2CapPaxCabin}
        sheetTitle={discover ? f.v2CapPax : f.v2PaxTitle}
        cabin={discover ? undefined : { value: cabin, label: f.v2Cabin, options: CABINS.map((c) => ({ value: c, label: f.cabins[c] })), onChange: (v) => setCabin(v as Cabin) }}
        rooms={
          combo
            ? {
                value: Math.min(comboHotel.rooms, Math.max(1, travelers.adults)),
                max: Math.min(MAX_ROOMS, Math.max(1, travelers.adults)),
                onChange: (n) => setComboHotel((h) => ({ ...h, rooms: n })),
              }
            : undefined
        }
      />
    );
    const budgetField = (
      <BudgetInput
        id="plan-budget"
        flat={f.v2CapBudget}
        locale={locale}
        dark={dark}
        label={discover ? f.budgetFlightShort : f.budgetFlightOptional}
        placeholder={discover ? f.v2Required : f.v2Optional}
        currencyLabel={f.currency}
        value={budget}
        onChange={(v) => {
          setBudget(v);
          setErrors((prev) => ({ ...prev, budget: "" }));
        }}
        currency={effectiveCurrency}
        onCurrencyChange={(c) => {
          setCurrency(c);
          setCurrencyTouched(true);
        }}
        error={errors.budget}
      />
    );
    return (
      <form noValidate onSubmit={handleSubmit} className={st.surface}>
        <div className="mb-2.5 flex justify-center">
          <RouteSwitch<FlightRoute> dark={dark} label={f.tripRouteRoundtrip} value={tripRoute} onChange={setTripRoute} options={routes} />
        </div>

        <div className="mb-2.5">
          <SuggestSwitch
            dark={dark}
            on={discover}
            onChange={(on) => {
              setMode(on ? "discover" : "known");
              setErrors({});
            }}
            t={{ cta: f.v2Suggest, sub: f.v2SuggestSub }}
          />
        </div>

        {!listsLegs ? (
          <Card dark={dark}>
            <div className="relative">
              <div data-field="origin">
                <Row dark={dark} icon="takeoff" caption={f.v2CapFrom} error={Boolean(errors.origin)}>
                  <AirportInput
                    locale={locale}
                    value={origin}
                    onChange={(v) => {
                      setOrigin(v);
                      setErrors((prev) => ({ ...prev, origin: "" }));
                    }}
                    placeholder={f.v2PlacePh}
                    className={flat}
                    twoLine={{ dark, endGap: !discover }}
                    ariaLabel={f.origin}
                    required
                  />
                </Row>
              </div>
              <div data-field="destination" className={`border-t ${line}`}>
                <Row dark={dark} icon="pin" caption={f.v2CapTo} error={Boolean(errors.destination)}>
                  {discover ? (
                    <button type="button" onClick={() => setMode("known")} className={`block w-full text-start text-[14px] font-bold leading-snug ${dark ? "text-sun-300" : "text-sun-700"}`}>
                      ✨ {f.v2Anywhere}
                    </button>
                  ) : (
                    <AirportInput
                      locale={locale}
                      value={destination}
                      onChange={(v) => {
                        setDestination(v);
                        setErrors((prev) => ({ ...prev, destination: "" }));
                      }}
                      placeholder={f.v2PlacePh}
                      className={flat}
                      twoLine={{ dark, endGap: true }}
                      ariaLabel={f.destination}
                      required
                    />
                  )}
                </Row>
              </div>
              {!discover && (
                <button
                  type="button"
                  onClick={swapPlaces}
                  aria-label={f.swapPlaces}
                  title={f.swapPlaces}
                  className={`absolute end-3 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                    dark ? "bg-navy-950 text-white/85 ring-white/25 hover:text-sun-400 hover:ring-sun-400" : "bg-white text-navy-700 ring-mist-300 hover:ring-navy-400"
                  }`}
                >
                  <Icon name="swap" className="h-4 w-4 rotate-90" />
                </button>
              )}
            </div>
            <div data-field="departDate">
              <DateRangeInput
                locale={locale}
                departDate={departDate}
                returnDate={returnDate}
                withReturn={showReturnDate}
                required
                tone={tone}
                flat={{ depart: f.v2CapDepart, ret: f.v2CapReturn }}
                fareRoute={showDestination ? { origin, destination, currency: effectiveCurrency, seats: travelers.adults + travelers.childrenAges.length } : undefined}
                error={errors.departDate || errors.returnDate}
                onChange={({ departDate: d, returnDate: r }) => {
                  setDepartDate(d);
                  setReturnDate(r);
                  setErrors((prev) => ({ ...prev, departDate: "", returnDate: "" }));
                }}
              />
            </div>
            {discover && tripRoute === "multicity" && (
              <div data-field="stops" className="flex items-center gap-2.5 px-3.5 py-2.5">
                <Icon name="globe" className={`h-5 w-5 shrink-0 ${dark ? "text-sun-400" : "text-sun-600"}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-[11px] font-semibold ${dark ? "text-white/55" : "text-navy-500"}`}>{f.v2Stops}</p>
                  <p className={`text-[12px] font-semibold leading-snug ${dark ? "text-sun-300" : "text-sun-700"}`}>
                    {tripNights ? f.v2StopsBest.replace("{nights}", String(tripNights)).replace("{n}", String(stopsBest)) : f.v2StopsPickDates}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label={`− ${f.v2Stops}`}
                    disabled={stopsShown <= 2}
                    onClick={() => setStopCount(stopsShown - 1)}
                    className={`grid h-8 w-8 place-items-center rounded-full text-base font-bold ring-1 transition disabled:opacity-25 ${dark ? "text-white ring-white/40 hover:ring-sun-400" : "text-navy-800 ring-mist-300"}`}
                  >
                    −
                  </button>
                  <span className={`w-4 text-center text-[16px] font-extrabold tabular-nums ${dark ? "text-white" : "text-navy-950"}`}>{stopsShown}</span>
                  <button
                    type="button"
                    aria-label={`+ ${f.v2Stops}`}
                    disabled={stopsShown >= stopsMax}
                    onClick={() => setStopCount(stopsShown + 1)}
                    className={`grid h-8 w-8 place-items-center rounded-full text-base font-bold ring-1 transition disabled:opacity-25 ${dark ? "text-white ring-white/40 hover:ring-sun-400" : "text-navy-800 ring-mist-300"}`}
                  >
                    +
                  </button>
                </div>
              </div>
            )}
            <Halves dark={dark}>
              {travellersField}
              {budgetField}
            </Halves>
          </Card>
        ) : (
          <div className="space-y-2.5" data-field="legs">
            {legs.map((leg, i) => {
              const legOrigin = i === 0 ? origin : leg.origin;
              const legDate = i === 0 ? departDate : leg.date;
              const prevDate = i === 0 ? "" : i === 1 ? departDate : legs[i - 1].date;
              return (
                <Card key={i} dark={dark}>
                  <div className="flex items-center justify-between px-3.5 py-1.5">
                    <p className={`flex items-center gap-2 text-xs font-bold ${dark ? "text-white" : "text-navy-900"}`}>
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-sun-400 text-[11px] font-black text-navy-950">{i + 1}</span>
                      {dict.multicity.legFlight.replace("{n}", String(i + 1))}
                    </p>
                    {legs.length > 2 && (
                      <button type="button" onClick={() => removeLeg(i)} aria-label={`${dict.multicity.removeLeg} ${i + 1}`} className={`rounded-lg px-2 py-1 text-xs font-bold ${dark ? "text-rose-300 hover:bg-white/10" : "text-red-600 hover:bg-red-50"}`}>
                        ✕
                      </button>
                    )}
                  </div>
                  <Halves dark={dark}>
                    <Row dark={dark} icon="takeoff" caption={f.v2CapFrom}>
                      <AirportInput
                        locale={locale}
                        value={legOrigin}
                        onChange={(v) => {
                          if (i === 0) {
                            setOrigin(v);
                            setErrors((prev) => ({ ...prev, origin: "", legs: "" }));
                          } else updateLeg(i, { origin: v, autoOrigin: false });
                        }}
                        placeholder={f.v2PlacePh}
                        className={flat}
                        twoLine={{ dark }}
                        ariaLabel={`${dict.multicity.legFrom} ${i + 1}`}
                        required
                      />
                    </Row>
                    <Row dark={dark} icon="pin" caption={f.v2CapTo}>
                      <AirportInput
                        locale={locale}
                        value={leg.destination}
                        onChange={(v) => updateLeg(i, { destination: v })}
                        placeholder={f.v2PlacePh}
                        className={flat}
                        twoLine={{ dark }}
                        ariaLabel={`${dict.multicity.legTo} ${i + 1}`}
                        required
                      />
                    </Row>
                  </Halves>
                  <DateRangeInput
                    locale={locale}
                    departDate={legDate}
                    returnDate=""
                    withReturn={false}
                    required
                    tone={tone}
                    flat={{ depart: f.v2CapDepart, ret: f.v2CapReturn }}
                    minDate={prevDate || undefined}
                    title={`${dict.multicity.legFlight.replace("{n}", String(i + 1))} · ${dict.multicity.legDate}`}
                    onChange={({ departDate: d }) => {
                      if (i === 0) {
                        setDepartDate(d);
                        setErrors((prev) => ({ ...prev, departDate: "", legs: "" }));
                      } else updateLeg(i, { date: d });
                      setLegs((prev) => prev.map((l, j) => (j > Math.max(i, 0) && l.date && l.date < d ? { ...l, date: "" } : l)));
                    }}
                  />
                </Card>
              );
            })}
            {legs.length < MAX_LEGS && (
              <button type="button" onClick={addLeg} className={st.ghostButton}>
                + {dict.multicity.addFlight}
              </button>
            )}
            <Card dark={dark}>
              <Halves dark={dark}>
                {travellersField}
                {budgetField}
              </Halves>
            </Card>
          </div>
        )}

        {formErrors.length > 0 && (
          <div role="alert" className="mt-2 space-y-0.5">
            {formErrors.map((e) => (
              <p key={e} className={errorClass}>{e}</p>
            ))}
          </div>
        )}

        {combo && (
          <div className="mt-4">
            <p className={`mb-2 flex items-center gap-2 text-sm font-extrabold ${dark ? "text-white" : "text-navy-950"}`}>
              <Icon name="hotel" className={`h-4 w-4 ${dark ? "text-sun-400" : "text-sun-600"}`} />
              {dict.combo.hotelTitle}
            </p>
            <Card dark={dark}>
              {combo && (isOneWay || listsLegs) && !discover && (
                <div data-field="hotelOut">
                  <DateRangeInput
                    purpose="hotel"
                    locale={locale}
                    departDate={hotelOut}
                    returnDate=""
                    withReturn={false}
                    tone={tone}
                    minDate={(listsLegs ? legs[legs.length - 1]?.date : departDate) || departDate || undefined}
                    flat={{ depart: listsLegs ? f.v2HotelOutLast : f.v2HotelOut, ret: "" }}
                    error={errors.hotelOut}
                    onChange={({ departDate: d }) => {
                      setHotelOut(d);
                      setErrors((prev) => ({ ...prev, hotelOut: "" }));
                    }}
                  />
                </div>
              )}
              {!discover && !listsLegs && (
                <div data-field="hotel">
                  <Row dark={dark} icon="hotel" caption={`${f.v2Hotel} (${f.v2Optional})`} error={Boolean(errors.hotel)}>
                    <HotelNameInput
                      id="combo-hotel"
                      className={flat}
                      value={comboHotel.label || comboHotel.name}
                      placeholder={f.v2HotelPh}
                      invalid={Boolean(errors.hotel)}
                      loadingText={dict.hotelForm.searchingHotels}
                      arabic={locale === "ar"}
                      onType={(text) => {
                        setComboHotel((h) => ({ ...h, name: text, label: "", area: "", areaLabel: "", picked: false }));
                        setErrors((prev) => ({ ...prev, hotel: "" }));
                      }}
                      onPick={(h) => {
                        setComboHotel((c) => ({
                          ...c,
                          name: h.name,
                          area: h.area,
                          label: locale === "ar" && h.nameAr ? h.nameAr : "",
                          areaLabel: locale === "ar" && h.areaAr ? h.areaAr : "",
                          picked: true,
                        }));
                        setErrors((prev) => ({ ...prev, hotel: "" }));
                      }}
                    />
                  </Row>
                </div>
              )}
              <div data-field="hotelBudget">
                <BudgetInput
                  id="combo-hotel-budget"
                  flat={f.v2BudgetHotel}
                  locale={locale}
                  dark={dark}
                  label={discover ? dict.combo.hotelBudget : dict.hotelForm.budgetOptional}
                  placeholder={discover ? f.v2Required : f.v2Optional}
                  currencyLabel={f.currency}
                  value={comboHotel.budget}
                  onChange={(v) => {
                    setComboHotel((h) => ({ ...h, budget: v }));
                    setErrors((prev) => ({ ...prev, hotelBudget: "" }));
                  }}
                  currency={effectiveCurrency}
                  onCurrencyChange={(c) => {
                    setCurrency(c);
                    setCurrencyTouched(true);
                  }}
                  error={errors.hotelBudget}
                />
              </div>
            </Card>
            {(errors.hotel || errors.hotelBudget) && <p role="alert" className={errorClass}>{errors.hotel || errors.hotelBudget}</p>}
          </div>
        )}

        {/* Every preference that shapes the search, in ONE place (owner,
            4 Dec): a direct flight; for a suggestion the kind of trip, how
            many countries, where in the world, the season, the hotel's
            level. Departure time, bags, stars of a chosen city and the rest
            are filters on the results page. */}
        <MoreFold
          dark={dark}
          title={f.v2Prefs}
          count={
            discover
              ? preferenceCategories.length + continents.length + seasonKinds.length + (combo && comboHotel.minStars ? 1 : 0)
              : directOnly
                ? 1
                : 0
          }
        >
          {!discover && (
            <Chips<"direct">
              dark={dark}
              options={[{ value: "direct", label: `✈ ${f.directShort}` }]}
              isOn={() => directOnly}
              onPick={() => setDirectOnly(!directOnly)}
            />
          )}
          {/* Order (owner 8 Dec, item 2): where in the world first; with a
              hotel, its stars next; then the kind of trip and the season. */}
          {discover && (
            <>
              <div>
                <Caption dark={dark} icon="globe">{dict.discoverForm.continentLabel}</Caption>
                <Chips<Continent | "">
                  dark={dark}
                  options={[{ value: "" as const, label: dict.categories.any }, ...CONTINENTS.map((c) => ({ value: c, label: dict.attractions.continents[c] }))]}
                  isOn={(c) => (c ? continents.includes(c) : continents.length === 0)}
                  onPick={(c) => setContinents((prev) => (!c ? [] : prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                />
              </div>
              {combo && (
                <div>
                  <Caption dark={dark} icon="star">{f.minStars}</Caption>
                  <Chips<number>
                    dark={dark}
                    options={[{ value: 0, label: f.anyStars }, ...[3, 4, 5].map((n) => ({ value: n, label: "★".repeat(n) }))]}
                    isOn={(v) => v === comboHotel.minStars}
                    onPick={(v) => setComboHotel((h) => ({ ...h, minStars: v }))}
                  />
                </div>
              )}
              <div>
                <Caption dark={dark} icon="compass">{dict.categories.label}</Caption>
                <Chips<DestinationCategory | "">
                  dark={dark}
                  options={[{ value: "" as const, label: dict.categories.any }, ...CATEGORY_OPTIONS.map((c) => ({ value: c, label: dict.categories[c] }))]}
                  isOn={(c) => (c ? preferenceCategories.includes(c) : preferenceCategories.length === 0)}
                  onPick={(c) => setPreferenceCategories((prev) => (!c ? [] : prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                />
              </div>
              <div>
                <Caption dark={dark} icon="calendar">{dict.discoverForm.seasonKindLabel}</Caption>
                <Chips<SeasonKind | "">
                  dark={dark}
                  options={[{ value: "" as const, label: dict.categories.any }, ...SEASON_KINDS.map((k) => ({ value: k, label: `${SEASON_KIND_ICON[k]} ${dict.filters.seasonKinds[k]}` }))]}
                  isOn={(k) => (k ? seasonKinds.includes(k) : seasonKinds.length === 0)}
                  onPick={(k) => setSeasonKinds((prev) => (!k ? [] : prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))}
                />
              </div>
            </>
          )}
        </MoreFold>

        <GoButton dark={dark}>{discover ? f.submitDiscover : listsLegs ? dict.multicity.submit : f.submitKnown}</GoButton>
        <p className={`mt-3 text-balance text-center ${muted}`}>
          <Icon name="shield" className={`me-1.5 inline-block h-3.5 w-3.5 -translate-y-px align-middle ${dark ? "text-sun-400" : "text-sun-600"}`} />
          {f.trustLine}
        </p>
      </form>
    );
  }

  return (
    <form
      // Our own validation: a native `required` blocks submit before
      // onSubmit fires, so no message was ever shown.
      noValidate
      onSubmit={handleSubmit}
      className={st.surface}
    >
      {/* ── 1. The first question, on the panel's edge ────────────── */}
      <EdgeTabs<Mode>
        dark={dark}
        label={dict.form.whereToLabel}
        value={mode}
        onChange={setMode}
        tabs={[
          { value: "known", icon: "plane", title: dict.modeSelect.knownTitle, hint: dict.modeSelect.knownHint },
          { value: "discover", icon: "globe", title: dict.modeSelect.discoverTitle, hint: dict.modeSelect.discoverHint },
        ]}
      />

      {/* ── 2. Round trip, one way, several cities ─────────────────── */}
      {combo ? (
        <p className={`mb-2.5 text-center ${muted}`}>{dict.combo.roundTripNote}</p>
      ) : (
      <div className="mb-2.5 flex flex-col items-center gap-2.5">
        {/* A secondary choice, so a compact switch under the tabs rather
            than a second row of big buttons competing with them. */}
          <div
            role="radiogroup"
            aria-label={dict.form.tripRouteRoundtrip}
            className={`inline-flex rounded-full p-0.5 ring-1 ${dark ? "bg-white/[0.06] ring-white/15" : "bg-mist-50 ring-mist-200"}`}
          >
            {routes.map((r) => {
              const active = tripRoute === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTripRoute(r.value)}
                  className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                    active
                      ? dark
                        ? "bg-white text-navy-950"
                        : "bg-navy-900 text-white"
                      : dark
                        ? "text-white/70 hover:text-white"
                        : "text-navy-600 hover:text-navy-900"
                  }`}
                >
                  <Icon name={r.icon} className="hidden h-3.5 w-3.5 min-[400px]:block" />
                  {r.label}
                </button>
              );
            })}
          </div>
      </div>
      )}

      {/* ── 3. The row that is the search ─────────────────────────────
          Auto-fit, so the known tab's five fields and the suggest tab's
          four both fill the width with no empty column. */}
      {/* The budget column is wider on a wide screen: its hint («ميزانية
          الطيران لكل المسافرين») must be readable in full (owner, 20 Oct). */}
      <div
        style={{ ["--cols" as string]: String((listsLegs ? 0 : 2) + (showDestination ? 1 : 0) + 1) }}
        className="mt-4 grid grid-cols-1 gap-x-3 gap-y-3.5 sm:mt-5 sm:grid-cols-2 sm:gap-y-4 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))_minmax(15rem,1.3fr)]"
      >
          {!listsLegs && (
          <div data-field="origin" className="relative">
            <FieldLabel dark={dark} icon="pin">{dict.form.origin}</FieldLabel>
            <AirportInput
              locale={locale}
              value={origin}
              onChange={(v) => {
                setOrigin(v);
                setErrors((prev) => ({ ...prev, origin: "" }));
              }}
              placeholder={dict.form.originPlaceholder}
              className={inputClass}
              ariaLabel={dict.form.origin}
              required
            />
            {errors.origin && (
              <p role="alert" className={errorClass}>
                {errors.origin}
              </p>
            )}

            {/* Swap: the most common edit on a return search is the
                direction. Sits on the seam between the two fields — below
                "from" on a phone, where they are stacked, beside it wider. */}
            {showDestination && (
              <button
                type="button"
                onClick={swapPlaces}
                aria-label={dict.form.swapPlaces}
                title={dict.form.swapPlaces}
                className={`absolute -bottom-[1.6rem] end-4 z-10 flex h-10 w-10 rotate-90 items-center justify-center rounded-full ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:bottom-auto sm:-end-[1.15rem] sm:top-[2.15rem] sm:rotate-0 ${
                  dark
                    ? "bg-navy-990 text-white/85 ring-white/25 hover:text-sun-400 hover:ring-sun-400"
                    : "bg-white text-navy-700 ring-mist-300 hover:ring-navy-400"
                }`}
              >
                <Icon name="swap" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          )}

        {showDestination && (
          <div data-field="destination">
            <FieldLabel dark={dark} icon="pin">{dict.form.destination}</FieldLabel>
            <AirportInput
              locale={locale}
              value={destination}
              onChange={(v) => {
                setDestination(v);
                setErrors((prev) => ({ ...prev, destination: "" }));
              }}
              placeholder={dict.form.destinationPlaceholder}
              className={inputClass}
              ariaLabel={dict.form.destination}
              required
            />
            {errors.destination && (
              <p role="alert" className={errorClass}>
                {errors.destination}
              </p>
            )}
          </div>
        )}

        {/* Before the dates: the fares under each day are for this many seats. */}
        <div>
          <FieldLabel dark={dark} icon="users">{dict.travelers.label}</FieldLabel>
          <TravelersPicker locale={locale} value={travelers} onChange={setTravelers} tone={tone} />
        </div>

        {!listsLegs && (
        <div data-field="departDate">
          <FieldLabel dark={dark} icon="calendar">
            {showReturnDate ? dict.form.dates : dict.form.departDate}
          </FieldLabel>
          <DateRangeInput
            locale={locale}
            departDate={departDate}
            returnDate={returnDate}
            withReturn={showReturnDate}
            required
            tone={tone}
            fareRoute={
              showDestination
                ? { origin, destination, currency: effectiveCurrency, seats: travelers.adults + travelers.childrenAges.length }
                : undefined
            }
            error={errors.departDate || errors.returnDate}
            onChange={({ departDate: d, returnDate: r }) => {
              setDepartDate(d);
              setReturnDate(r);
              setErrors((prev) => ({ ...prev, departDate: "", returnDate: "" }));
            }}
          />
        </div>
        )}

        <BudgetInput
          id="plan-budget"
          locale={locale}
          dark={dark}
          label={mode === "discover" ? dict.form.budgetFlightShort : dict.form.budgetFlightOptional}
          placeholder={dict.form.budgetForAll}
          hint={mode === "discover" ? undefined : dict.form.budgetOptionalHint}
          currencyLabel={dict.form.currency}
          value={budget}
          onChange={(v) => {
            setBudget(v);
            setErrors((prev) => ({ ...prev, budget: "" }));
          }}
          currency={effectiveCurrency}
          onCurrencyChange={(c) => {
            setCurrency(c);
            setCurrencyTouched(true);
          }}
          error={errors.budget}
        />
      </div>

      {/* ── Suggest + several countries: how many ──────────────────── */}
      {mode === "discover" && tripRoute === "multicity" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className={`${labelRow} !mb-0`}>
            <Icon name="globe" className={labelIcon} />
            {dict.discoverForm.stopsLabel}
          </p>
          {([2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={stopsShown === n}
              onClick={() => setStopCount(n)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                stopsShown === n
                  ? "bg-sun-400 text-navy-950 ring-sun-400"
                  : dark
                    ? "bg-white/[0.05] text-white/80 ring-white/15 hover:bg-white/10"
                    : "bg-white text-navy-700 ring-mist-200 hover:ring-navy-200"
              }`}
            >
              {n === 2 ? dict.discoverForm.stopsTwo : dict.discoverForm.stopsThree}
            </button>
          ))}
        </div>
      )}

      {/* ── The flights, when the traveller is listing them ───────────
          The way every multi-city search asks it (Google Flights, Skyscanner,
          Almosafer): one row per flight — from, to, the day — the next
          "from" filled in from the last "to", up to five flights. The first
          row's "from" and date are the form's own. */}
      {listsLegs && (
        <div className={`mt-5 border-t pt-5 ${divider}`} data-field="legs">
          <p className={`mb-3 ${sectionTitle}`}>{dict.multicity.title}</p>

          <div className="space-y-3">
            {legs.map((leg, i) => {
              const legOrigin = i === 0 ? origin : leg.origin;
              const legDate = i === 0 ? departDate : leg.date;
              // A flight cannot leave before the one before it (owner,
              // 13 Oct: 17 Nov to Istanbul, then the next flight offered
              // days before the 17th).
              const prevDate = i === 0 ? "" : i === 1 ? departDate : legs[i - 1].date;
              return (
                <div key={i} className={`rounded-xl border p-3 sm:p-4 ${divider}`}>
                  <div className="mb-2 flex items-center justify-between">
                    <p className={`flex items-center gap-2 text-sm font-bold ${dark ? "text-white" : "text-navy-900"}`}>
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sun-400 text-xs font-black text-navy-950">
                        {i + 1}
                      </span>
                      {dict.multicity.legFlight.replace("{n}", String(i + 1))}
                    </p>
                    {legs.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeLeg(i)}
                        aria-label={`${dict.multicity.removeLeg} ${i + 1}`}
                        className={`rounded-lg px-2 py-1 text-xs font-bold transition ${
                          dark ? "text-rose-300 hover:bg-white/10" : "text-red-600 hover:bg-red-50"
                        }`}
                      >
                        ✕ {dict.multicity.removeLeg}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="min-w-0">
                      <FieldLabel dark={dark} icon="pin">{dict.multicity.legFrom}</FieldLabel>
                      <AirportInput
                        locale={locale}
                        value={legOrigin}
                        onChange={(v) => {
                          if (i === 0) {
                            setOrigin(v);
                            setErrors((prev) => ({ ...prev, origin: "", legs: "" }));
                          } else {
                            updateLeg(i, { origin: v, autoOrigin: false });
                          }
                        }}
                        placeholder={dict.form.originPlaceholder}
                        className={inputClass}
                        ariaLabel={`${dict.multicity.legFrom} ${i + 1}`}
                        required
                      />
                    </div>
                    <div className="min-w-0">
                      <FieldLabel dark={dark} icon="pin">{dict.multicity.legTo}</FieldLabel>
                      <AirportInput
                        locale={locale}
                        value={leg.destination}
                        onChange={(v) => updateLeg(i, { destination: v })}
                        placeholder={dict.form.destinationPlaceholder}
                        className={inputClass}
                        ariaLabel={`${dict.multicity.legTo} ${i + 1}`}
                        required
                      />
                    </div>
                    <div className="min-w-0">
                      <FieldLabel dark={dark} icon="calendar">{dict.multicity.legDate}</FieldLabel>
                      <DateRangeInput
                        locale={locale}
                        departDate={legDate}
                        returnDate=""
                        withReturn={false}
                        required
                        tone={tone}
                        minDate={prevDate || undefined}
                        title={`${dict.multicity.legFlight.replace("{n}", String(i + 1))} · ${dict.multicity.legDate}`}
                        onChange={({ departDate: d }) => {
                          if (i === 0) {
                            setDepartDate(d);
                            setErrors((prev) => ({ ...prev, departDate: "", legs: "" }));
                          } else {
                            updateLeg(i, { date: d });
                          }
                          // Later flights now dated before this one are
                          // cleared, to be picked again from this day on.
                          setLegs((prev) => prev.map((l, j) => (j > Math.max(i, 0) && l.date && l.date < d ? { ...l, date: "" } : l)));
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {legs.length < MAX_LEGS && (
            <button type="button" onClick={addLeg} className={`mt-3 ${st.ghostButton}`}>
              + {dict.multicity.addFlight}
            </button>
          )}
          {errors.legs && (
            <p role="alert" className={errorClass}>
              {errors.legs}
            </p>
          )}
        </div>
      )}

      {/* ── 4. Optional, folded ────────────────────────────────────────
          One card the traveller opens (PreferencesPanel). Folded, it says
          what is chosen; it opens by itself when something already is. */}
      <PreferencesPanel
        dark={dark}
        title={combo ? dict.combo.flightPrefsTitle : dict.form.extrasTitle}
        hint={dict.form.extrasHint}
        chosen={[
          ...(directOnly ? [dict.form.directShort] : []),
          ...(baggageIncluded ? [dict.form.baggageShort] : []),
          ...(mode !== "discover" && cabin !== "economy" ? [dict.form.cabins[cabin]] : []),
          ...(mode !== "discover" ? depSlots.map((d) => dict.form.depSlots[d]) : []),
          ...(mode === "discover" ? continents.map((c) => dict.attractions.continents[c]) : []),
          ...(mode === "discover" ? preferenceCategories.map((c) => dict.categories[c]) : []),
          ...(mode === "discover" ? seasonKinds.map((k) => dict.filters.seasonKinds[k]) : []),
        ]}
      >
          {/* The two switches side by side. */}
          <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
            <Toggle dark={dark} id="plan-direct" checked={directOnly} onChange={setDirectOnly} icon="takeoff">
              {dict.form.directShort}
            </Toggle>
            <Toggle dark={dark} id="plan-bags" checked={baggageIncluded} onChange={setBaggageIncluded} icon="luggage">
              {dict.form.baggageShort}
            </Toggle>
          </div>

          {mode !== "discover" && (
            <div>
              <p className={labelRow}>
                <Icon name="takeoff" className={labelIcon} />
                {dict.form.cabinLabel}
              </p>
              <ChoiceChips<Cabin>
                dark={dark}
                options={CABINS.map((c) => ({ value: c, label: dict.form.cabins[c] }))}
                isOn={(v) => v === cabin}
                onPick={setCabin}
              />
            </div>
          )}
          {mode !== "discover" && (
            <div>
              <p className={labelRow}>
                <Icon name="clock" className={labelIcon} />
                {dict.form.depLabel}
              </p>
              <ChoiceChips<DepSlot | "">
                dark={dark}
                options={[{ value: "" as const, label: dict.form.depAny }, ...DEP_SLOTS.map((d) => ({ value: d, label: dict.form.depSlots[d] }))]}
                isOn={(v) => (v === "" ? depSlots.length === 0 : depSlots.includes(v))}
                onPick={(v) => setDepSlots(v === "" ? [] : depSlots.includes(v) ? depSlots.filter((x) => x !== v) : [...depSlots, v])}
              />
            </div>
          )}

          {/* Where in the world: any number of continents, or none. */}
          {mode === "discover" && (
            <div>
              <p className={labelRow}>
                <Icon name="globe" className={labelIcon} />
                {dict.discoverForm.continentLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["", ...CONTINENTS] as (Continent | "")[]).map((c) => {
                  const active = c ? continents.includes(c) : continents.length === 0;
                  return (
                    <button
                      key={c || "any"}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setContinents((prev) =>
                          !c ? [] : prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
                        )
                      }
                      className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                        active
                          ? "bg-sun-400 text-navy-950 ring-sun-400"
                          : dark
                            ? "bg-white/[0.05] text-white/80 ring-white/15 hover:bg-white/10"
                            : "bg-white text-navy-700 ring-mist-200 hover:ring-navy-200"
                      }`}
                    >
                      {active && c ? "✓ " : ""}
                      {c ? dict.attractions.continents[c] : dict.categories.any}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* What kind of place — also only the suggest tab asks. */}
          {mode === "discover" && (
            <div>
              <p className={labelRow}>
                <Icon name="compass" className={labelIcon} />
                {dict.categories.label}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["", ...CATEGORY_OPTIONS] as (DestinationCategory | "")[]).map((c) => {
                  const active = c ? preferenceCategories.includes(c) : preferenceCategories.length === 0;
                  return (
                    <button
                      key={c || "any"}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setPreferenceCategories((prev) =>
                          !c ? [] : prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
                        )
                      }
                      className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                        active
                          ? "bg-sun-400 text-navy-950 ring-sun-400"
                          : dark
                            ? "bg-white/[0.05] text-white/80 ring-white/15 hover:bg-white/10"
                            : "bg-white text-navy-700 ring-mist-200 hover:ring-navy-200"
                      }`}
                    >
                      {active && c ? "✓ " : ""}
                      {c ? dict.categories[c] : dict.categories.any}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* The kind of season they want there that month — several at once. */}
          {mode === "discover" && (
            <div>
              <p className={labelRow}>
                <Icon name="calendar" className={labelIcon} />
                {dict.discoverForm.seasonKindLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["", ...SEASON_KINDS] as (SeasonKind | "")[]).map((k) => {
                  const active = k ? seasonKinds.includes(k) : seasonKinds.length === 0;
                  return (
                    <button
                      key={k || "any"}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSeasonKinds((prev) => (!k ? [] : prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))}
                      className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                        active
                          ? "bg-sun-400 text-navy-950 ring-sun-400"
                          : dark
                            ? "bg-white/[0.05] text-white/80 ring-white/15 hover:bg-white/10"
                            : "bg-white text-navy-700 ring-mist-200 hover:ring-navy-200"
                      }`}
                    >
                      {active && k ? "✓ " : ""}
                      {k ? `${SEASON_KIND_ICON[k]} ${dict.filters.seasonKinds[k]}` : dict.categories.any}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
      </PreferencesPanel>

      {combo && (
        <ComboHotelFields
          adults={travelers.adults}
          citySlug={mode === "known" ? tripCityFrom(destination)?.slug : undefined}
          locale={locale}
          dark={dark}
          inputClass={inputClass}
          discover={mode === "discover"}
          value={comboHotel}
          onChange={(v) => {
            setComboHotel(v);
            setErrors((prev) => ({ ...prev, hotel: "", hotelBudget: "" }));
          }}
          currency={effectiveCurrency}
          onCurrencyChange={(c) => {
            setCurrency(c);
            setCurrencyTouched(true);
          }}
          errors={{ hotel: errors.hotel, hotelBudget: errors.hotelBudget }}
        />
      )}

      {/* ── 5. Go ────────────────────────────────────────────────────── */}
      <button
        type="submit"
        className={`mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-base font-extrabold transition hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          dark
            ? "bg-sun-400 text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300 focus-visible:ring-sun-400 focus-visible:ring-offset-navy-990"
            : "bg-navy-900 text-white shadow-lg hover:bg-navy-800 focus-visible:ring-navy-400"
        }`}
      >
        <Icon name="search" className="h-5 w-5" strokeWidth={2.4} />
        {mode === "discover"
          ? dict.form.submitDiscover
          : listsLegs
            ? dict.multicity.submit
            : dict.form.submitKnown}
      </button>

      {/* What the traveller is and isn't agreeing to, said where they
          decide. The one worry a comparison site has to answer before the
          first click is "will this take my card" — it won't. */}
      <p className={`mt-3 text-balance text-center ${muted}`}>
        <Icon
          name="shield"
          className={`me-1.5 inline-block h-3.5 w-3.5 -translate-y-px align-middle ${dark ? "text-sun-400" : "text-sun-600"}`}
        />
        {dict.form.trustLine}
      </p>
    </form>
  );
}
