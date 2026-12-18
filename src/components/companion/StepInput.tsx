"use client";

import { useState } from "react";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { CABINS, type Cabin } from "@/lib/types";
import { DEP_SLOTS, type DepSlot } from "@/lib/flightPrefs";
import { NO_HOTEL_PREFS, PLACE_KINDS, type PlaceKind } from "@/lib/hotelPrefs";
import { airportLabel } from "@/lib/airports";
import { MAX_ROOMS } from "@/lib/rooms";
import AirportInput from "@/components/AirportInput";
import DateRangeInput from "@/components/DateRangeInput";
import TravelersPicker from "@/components/TravelersPicker";
import HotelCityInput from "@/components/HotelCityInput";
import HotelNameInput from "@/components/HotelNameInput";
import { BudgetInput } from "@/components/PlannerFields";
import { currencyForOrigin } from "@/components/CurrencySelect";
import { Caption, Chips, flatInput } from "@/components/SearchV2";
import { useDefaultOrigin } from "@/lib/useOrigin";
import { checkAnswer, tripCurrency } from "@/lib/companion/scenarios";
import { trackCompanion } from "@/lib/analytics";
import type { AnswerError, CompanionState, SlotId, SlotValues, Step, SuggestPrefsAnswer } from "@/lib/companion/types";
import { CONTINENTS, type Continent } from "@/lib/countries";
import type { DestinationCategory } from "@/lib/types";
import { SEASON_KINDS, SEASON_KIND_ICON, type SeasonKind } from "@/lib/travelSeason/kinds";
import { PLAN_INTERESTS, PLAN_MAX_INTERESTS, type PlanInterest, type SeasonPrefsAnswer } from "@/lib/companion/types";
import { CURRENCIES } from "@/lib/currencies";
import CountryInput from "./CountryInput";

/** A chip's words: a key of the companion's own words, or a path into the dictionary («smart.company.solo»). */
export function wordAt(dict: ReturnType<typeof useDictionary>, key: string): string {
  if (!key.includes(".")) return (dict.companion as Record<string, unknown>)[key] as string;
  let at: unknown = dict;
  for (const part of key.split(".")) at = (at as Record<string, unknown> | undefined)?.[part];
  return typeof at === "string" ? at : key;
}

const MAX_LEGS = 5;
/** «اقترح لي وجهة»: the kinds of trip the search form offers (TripPlanner CATEGORY_OPTIONS), same order. */
const SUGGEST_CATEGORIES: DestinationCategory[] = ["beach", "nature", "adventure", "city", "culture", "family"];

/** The visitor's own airport (as the forms prefill it), offered as a one-tap answer — never answered for them. */
function NearestAirport({ locale, template, onPick }: { locale: Locale; template: string; onPick: (code: string) => void }) {
  const [code, setCode] = useState("");
  useDefaultOrigin(code, setCode);
  if (!code) return null;
  return (
    <button
      type="button"
      data-nearest={code}
      onClick={() => onPick(code)}
      className="mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-sun-100 px-3.5 text-[14px] font-bold text-navy-900 ring-1 ring-sun-400 hover:bg-sun-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
    >
      🛫 {template.replace("{place}", airportLabel(code, locale))}
    </button>
  );
}

/**
 * One question's answer, drawn with the search forms' own pickers so a date,
 * an airport or the party behaves exactly as on the forms. A pick from a list
 * answers at once; fields with several parts (dates, travellers, budget,
 * preferences, the flights of a multi-city trip) answer with «التالي».
 */
export default function StepInput({
  step,
  state,
  locale,
  onAnswer,
  onSkip,
}: {
  step: Step;
  state: CompanionState;
  locale: Locale;
  onAnswer: <K extends SlotId>(slot: K, value: SlotValues[K]) => void;
  onSkip: () => void;
}) {
  const dict = useDictionary();
  const t = dict.companion;
  const f = dict.form;
  const hp = dict.hotelPrefs;
  const x = state.slots;
  const intent = state.intent;
  // A flight is searched (dates read «depart / return»); the cabin is asked only where the search sends it.
  const flights = intent === "flights" || intent === "combo" || intent === "suggest" || intent === "budget";
  const withCabin = intent === "flights" || intent === "combo";
  const withRooms =
    intent === "hotels" || intent === "hotel" || intent === "combo" || intent === "suggestHotel" || intent === "budget" || (intent === "suggest" && x.suggestWith === "combo");
  const [error, setError] = useState<AnswerError | null>(null);

  const errorText: Record<AnswerError, string> = {
    pickPlace: t.errPickPlace,
    samePlace: t.errSamePlace,
    pickCity: t.errPickCity,
    pickHotel: t.errPickHotel,
    dates: t.errDates,
    legs: t.errLegs,
    hotelOut: t.errHotelOut,
    budget: t.errBudget,
    stopsShort: t.errStopsShort,
    planDays: t.errPlanDays,
    pickCountry: t.errPickCountry,
    currency: t.errCurrency,
  };

  /** A picked airport as an answer; the departure also carries the currency the forms would use from it. */
  const place = (code: string, origin: boolean) => ({
    code,
    label: airportLabel(code, locale),
    ...(origin ? { currency: currencyForOrigin(code) || "SAR" } : {}),
  });

  /** Checks first: a refused answer keeps the step open with its reason. */
  function give<K extends SlotId>(slot: K, value: SlotValues[K]) {
    const why = checkAnswer(state, slot, value);
    setError(why);
    if (why) return;
    // Counted once per answer taken (anonymous: the service and the question, never the answer).
    if (intent) trackCompanion("step", `${intent}.${slot}`);
    onAnswer(slot, value);
  }

  // Drafts for the fields answered with «التالي»; they start from the earlier answer when editing.
  const [dates, setDates] = useState(() => ({ departDate: x.dates?.depart ?? "", returnDate: x.dates?.ret ?? "" }));
  const [hotelOut, setHotelOut] = useState(x.hotelOut ?? "");
  const [party, setParty] = useState(() => x.travelers?.party ?? { adults: 2, childrenAges: [], infants: 0 });
  const [cabin, setCabin] = useState<Cabin>(x.travelers?.cabin ?? "economy");
  const [rooms, setRooms] = useState(x.travelers?.rooms ?? 1);
  const [amount, setAmount] = useState(x.budget?.amount ?? "");
  const [currency, setCurrency] = useState(() => tripCurrency(state));
  const [fp, setFp] = useState(() => x.flightPrefs ?? { directOnly: false, baggageIncluded: false, depSlots: [] as DepSlot[] });
  const [hpd, setHpd] = useState(() => x.hotelPrefs ?? { minStars: 0, breakfast: false, prefs: NO_HOTEL_PREFS, hotelBudget: "" });
  const [hotelBudget, setHotelBudget] = useState(x.hotelBudget ?? "");
  const [sp, setSp] = useState<SuggestPrefsAnswer>(() => x.suggestPrefs ?? { continents: [], categories: [], seasonKinds: [], directOnly: false, minStars: 0 });
  const [pair, setPair] = useState(() => ({ from: x.origin?.code ?? "", to: x.destination?.code ?? "" }));
  const [legs, setLegs] = useState(() =>
    x.legs?.length
      ? x.legs.map((l) => ({ origin: l.origin ?? "", destination: l.destination, date: l.date }))
      : [{ origin: "", destination: "", date: "" }, { origin: "", destination: "", date: "" }],
  );
  // «حجز طيران» in the companion (owner 17 Dec): every flight of several cities has its own «من».
  const legFromEditable = intent === "flights" && state.j === 1;
  const [cityText, setCityText] = useState(x.city?.text ?? x.cityRef?.label ?? "");
  const [hotelText, setHotelText] = useState(x.hotelName?.label || x.hotelName?.name || "");
  const [interests, setInterests] = useState<PlanInterest[]>(() => x.interests ?? []);
  const [seasonP, setSeasonP] = useState<SeasonPrefsAnswer>(() => x.seasonPrefs ?? { continents: [], seasonKinds: [] });
  const [countryText, setCountryText] = useState(x.country?.label ?? "");
  const [money, setMoney] = useState(() => x.money ?? { from: "SAR", to: "USD", amount: "100" });

  const dark = false;
  const flat = flatInput(dark);
  const box = "rounded-2xl bg-white p-3 ring-1 ring-mist-200 shadow-sm";
  const nextBtn =
    "inline-flex min-h-11 items-center justify-center rounded-xl bg-sun-500 px-5 text-[15px] font-bold text-navy-950 transition hover:bg-sun-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700";
  const skipBtn =
    "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[14px] font-semibold text-navy-600 ring-1 ring-mist-300 transition hover:bg-mist-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500";

  const actions = (onNext?: () => void) => (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {onNext && (
        <button type="button" onClick={onNext} className={nextBtn} data-companion-next>
          {t.next}
        </button>
      )}
      {step.skippable && (
        <button type="button" onClick={onSkip} className={skipBtn} data-companion-skip>
          {t.skip}
        </button>
      )}
    </div>
  );

  let body: React.ReactNode = null;
  switch (step.input) {
    case "chips": {
      // One pick answers. «stops» is a number; every other chip step keeps its word.
      const numeric = step.slot === "stops";
      const current = x[step.slot as "tripRoute" | "stops" | "suggestWith" | "target" | "style" | "company" | "pace" | "service" | "nationality"];
      body = (
        <div className="flex flex-wrap gap-2">
          {(step.chips ?? []).map((c) => (
            <button
              key={c.value}
              type="button"
              data-chip={c.value}
              aria-pressed={current !== undefined && String(current) === c.value}
              onClick={() =>
                numeric ? give("stops", Number(c.value)) : give(step.slot as "tripRoute", c.value as SlotValues["tripRoute"])
              }
              className={`min-h-11 rounded-full px-4 text-[14px] font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500 ${
                current !== undefined && String(current) === c.value ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-300 hover:ring-sun-500"
              }`}
            >
              {wordAt(dict, c.labelKey)}
            </button>
          ))}
        </div>
      );
      break;
    }
    case "airport": {
      const slot = step.slot as "origin" | "destination";
      body = (
        <div className={box}>
          {slot === "origin" && !x.origin && (
            <NearestAirport
              locale={locale}
              template={t.legFrom}
              onPick={(code) => give("origin", place(code, true))}
            />
          )}
          <AirportInput
            locale={locale}
            value={x[slot]?.code ?? ""}
            // Typed text answers nothing; a place picked from the list does.
            onChange={() => setError(null)}
            onPick={(code) => give(slot, place(code, slot === "origin"))}
            placeholder={f.v2PlacePh}
            className={flat}
            twoLine={{ dark }}
            ariaLabel={slot === "origin" ? f.origin : f.destination}
            required
          />
        </div>
      );
      break;
    }
    case "routePair": {
      // From ← to on one card, as the flight form has them, with its swap button (owner 17 Dec).
      const ok = (c: string) => /^[A-Z]{3}$/.test(c);
      const pairNext = () => {
        if (!ok(pair.from) || !ok(pair.to)) return setError("pickPlace");
        if (pair.from === pair.to) return setError("samePlace");
        setError(null);
        if (intent) trackCompanion("step", `${intent}.route`);
        // Two answers, in the form's order: the departure (with its currency), then the destination.
        if (pair.from !== x.origin?.code) onAnswer("origin", place(pair.from, true));
        onAnswer("destination", place(pair.to, false));
      };
      body = (
        <>
          <div className={`${box} space-y-2`} data-c2-route-pair>
            {!pair.from && <NearestAirport locale={locale} template={t.legFrom} onPick={(code) => setPair((p) => ({ ...p, from: code }))} />}
            <div className="flex items-stretch gap-2">
              <div className="min-w-0 flex-1 space-y-2">
                <AirportInput
                  locale={locale}
                  value={pair.from}
                  onChange={() => setError(null)}
                  onPick={(code) => setPair((p) => ({ ...p, from: code }))}
                  placeholder={f.v2PlacePh}
                  className={flat}
                  twoLine={{ dark }}
                  ariaLabel={f.origin}
                  required
                />
                <AirportInput
                  locale={locale}
                  value={pair.to}
                  onChange={() => setError(null)}
                  onPick={(code) => setPair((p) => ({ ...p, to: code }))}
                  placeholder={f.v2PlacePh}
                  className={flat}
                  twoLine={{ dark }}
                  ariaLabel={f.destination}
                  required
                />
              </div>
              <button
                type="button"
                onClick={() => setPair((p) => ({ from: p.to, to: p.from }))}
                aria-label={t.swapPlaces}
                title={t.swapPlaces}
                className="grid w-11 shrink-0 place-items-center self-center rounded-full bg-white text-[18px] font-bold text-navy-800 ring-1 ring-navy-200 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500 min-h-11"
                data-c2-swap
              >
                <span aria-hidden="true">⇅</span>
              </button>
            </div>
          </div>
          {actions(pairNext)}
        </>
      );
      break;
    }
    case "directOnly":
      body = (
        <>
          <div className={box}>
            <button
              type="button"
              aria-pressed={fp.directOnly}
              onClick={() => setFp((p) => ({ ...p, directOnly: !p.directOnly }))}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500 ${fp.directOnly ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-300 hover:bg-mist-100"}`}
              data-c2-direct-only
            >
              <span aria-hidden="true">{fp.directOnly ? "✓" : "✈"}</span>
              {t.directOnlyChip}
            </button>
          </div>
          {actions(() => give("flightPrefs", { directOnly: fp.directOnly, baggageIncluded: false, depSlots: [] }))}
        </>
      );
      break;
    case "dateRange":
    case "date": {
      const single = step.input === "date";
      const isHotelOut = step.slot === "hotelOut";
      const value = isHotelOut ? { departDate: hotelOut, returnDate: "" } : dates;
      // The last hotel night comes after the last flight (several cities) or the departure.
      const lastFlight = intent === "budget" && x.tripRoute === "multicity" ? x.legs?.[x.legs.length - 1]?.date : x.dates?.depart;
      body = (
        <>
          <div className={box}>
            <DateRangeInput
              locale={locale}
              departDate={value.departDate}
              returnDate={value.returnDate}
              withReturn={!single}
              required
              purpose={flights && !isHotelOut ? "flight" : "hotel"}
              minDate={isHotelOut ? lastFlight : undefined}
              flat={
                intent === "plan"
                  ? { depart: t.planFirstDay, ret: t.planLastDay }
                  : flights && !isHotelOut
                    ? { depart: f.v2CapDepart, ret: f.v2CapReturn }
                    : { depart: f.v2CheckIn, ret: f.v2CheckOut }
              }
              onChange={(d) => {
                setError(null);
                if (isHotelOut) setHotelOut(d.departDate);
                else setDates(d);
              }}
            />
          </div>
          {actions(() =>
            isHotelOut ? give("hotelOut", hotelOut) : give("dates", { depart: dates.departDate, ret: single ? "" : dates.returnDate }),
          )}
        </>
      );
      break;
    }
    case "legs": {
      // The first flight leaves from the trip's departure; each later one from where the last
      // landed — unless (in the companion's flights) he picked another «من» for it.
      const from = (i: number) => (i === 0 ? x.origin?.code ?? "" : (legFromEditable && legs[i].origin) || legs[i - 1].destination);
      body = (
        <>
          <ol className="space-y-2">
            {legs.map((l, i) => (
              <li key={i} className={box} data-leg={i}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-[12px] font-bold text-navy-700">
                    {t.legN.replace("{n}", String(i + 1))}
                    {from(i) && <span className="ms-1.5 font-semibold text-navy-500">· {t.legFrom.replace("{place}", airportLabel(from(i), locale))}</span>}
                  </p>
                  {legs.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setLegs((p) => p.filter((_, j) => j !== i))}
                      className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      {t.removeLeg}
                    </button>
                  )}
                </div>
                {legFromEditable && i > 0 && (
                  <div className="mb-2" data-leg-from={i}>
                    <AirportInput
                      locale={locale}
                      value={from(i)}
                      onChange={() => setError(null)}
                      onPick={(code) => setLegs((p) => p.map((q, j) => (j === i ? { ...q, origin: code } : q)))}
                      placeholder={t.legFromLabel}
                      className={flat}
                      twoLine={{ dark }}
                      ariaLabel={`${t.legFromLabel} ${i + 1}`}
                      required
                    />
                  </div>
                )}
                <AirportInput
                  locale={locale}
                  value={l.destination}
                  // The flight keeps its place while the traveller types; a pick from the list changes it.
                  onChange={() => setError(null)}
                  onPick={(code) => setLegs((p) => p.map((q, j) => (j === i ? { ...q, destination: code } : q)))}
                  placeholder={f.v2PlacePh}
                  className={flat}
                  twoLine={{ dark }}
                  ariaLabel={f.destination}
                  required
                />
                <DateRangeInput
                  locale={locale}
                  departDate={l.date}
                  returnDate=""
                  withReturn={false}
                  minDate={i > 0 ? legs[i - 1].date || undefined : undefined}
                  title={t.legN.replace("{n}", String(i + 1))}
                  flat={{ depart: f.v2CapDepart, ret: f.v2CapReturn }}
                  onChange={(d) => {
                    setError(null);
                    setLegs((p) => p.map((q, j) => (j === i ? { ...q, date: d.departDate } : q)));
                  }}
                />
              </li>
            ))}
          </ol>
          {legs.length < MAX_LEGS && (
            <button
              type="button"
              onClick={() => setLegs((p) => [...p, { origin: "", destination: "", date: "" }])}
              className="mt-2 min-h-11 rounded-xl px-3 text-[14px] font-bold text-sea-700 ring-1 ring-mist-300 hover:bg-mist-100"
            >
              + {t.addLeg}
            </button>
          )}
          {actions(() => give("legs", legs.map((l, i) => ({ origin: from(i), destination: l.destination, date: l.date }))))}
        </>
      );
      break;
    }
    case "hotelCity":
      body = (
        <div className={box}>
          <HotelCityInput
            id="companion-city"
            locale={locale}
            className={flat}
            value={cityText}
            placeholder={f.v2CityPh}
            invalid={error === "pickCity"}
            emptyText={dict.hotelForm.noCityMatch}
            onType={(text) => {
              setCityText(text);
              setError(null);
            }}
            onPick={(c) => {
              const text = locale === "ar" ? c.nameAr : c.nameEn;
              setCityText(text);
              give("city", { text, cityEntry: { nameEn: c.nameEn, nameAr: c.nameAr }, agodaCity: null });
            }}
            onPickAgoda={(c) => {
              const text = locale === "ar" && c.nameAr ? c.nameAr : c.name;
              setCityText(text);
              give("city", { text, cityEntry: null, agodaCity: { id: c.id, name: c.name, nameAr: c.nameAr, country: c.country } });
            }}
          />
        </div>
      );
      break;
    case "ourCity":
      // One of our cities only (a plan, activities and services live on its page).
      body = (
        <div className={box}>
          <HotelCityInput
            id="companion-our-city"
            locale={locale}
            className={flat}
            value={cityText}
            placeholder={f.v2CityPh}
            invalid={error === "pickCity"}
            emptyText={dict.hotelForm.noCityMatch}
            onType={(text) => {
              setCityText(text);
              setError(null);
            }}
            onPick={(c, country) => {
              const label = locale === "ar" ? c.nameAr : c.nameEn;
              setCityText(label);
              give("cityRef", { country, slug: c.slug, label });
            }}
          />
        </div>
      );
      break;
    case "interests": {
      const any = interests.length === 0;
      body = (
        <>
          <div className={box}>
            <Chips<PlanInterest | "">
              big
              dark={dark}
              options={[{ value: "" as const, label: t.planAny }, ...PLAN_INTERESTS.map((i) => ({ value: i, label: dict.smart.interests[i] }))]}
              isOn={(v) => (v ? interests.includes(v) : any)}
              onPick={(v) =>
                setInterests((p) => (!v ? [] : p.includes(v) ? p.filter((y) => y !== v) : p.length >= PLAN_MAX_INTERESTS ? p : [...p, v]))
              }
            />
          </div>
          {/* «بدون تفضيل» is the planner's own start (the city's best-known places). */}
          {actions(() => (interests.length ? give("interests", interests) : onSkip()))}
        </>
      );
      break;
    }
    case "month": {
      const now = new Date().getUTCMonth() + 1;
      const names = dict.citySeasons.monthNames;
      const order = Array.from({ length: 12 }, (_, i) => ((now - 1 + i) % 12) + 1);
      body = (
        <div className="flex flex-wrap gap-2">
          {order.map((m, i) => (
            <button
              key={m}
              type="button"
              data-chip={m}
              aria-pressed={x.month === m}
              onClick={() => give("month", m)}
              className={`min-h-11 rounded-full px-4 text-[14px] font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500 ${
                x.month === m ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-300 hover:ring-sun-500"
              }`}
            >
              {i === 0 ? `${t.monthThis} · ${names[m - 1]}` : i === 1 ? `${t.monthNext} · ${names[m - 1]}` : names[m - 1]}
            </button>
          ))}
        </div>
      );
      break;
    }
    case "seasonPrefs": {
      const toggle = <T,>(list: T[], v: T | "") => (!v ? [] : list.includes(v) ? list.filter((y) => y !== v) : [...list, v]);
      body = (
        <>
          <div className={`${box} space-y-3`}>
            <div>
              <Caption dark={dark} icon="globe">
                {dict.discoverForm.continentLabel}
              </Caption>
              <Chips<Continent | "">
                big
                dark={dark}
                options={[{ value: "" as const, label: dict.categories.any }, ...CONTINENTS.map((c) => ({ value: c, label: dict.attractions.continents[c] }))]}
                isOn={(c) => (c ? seasonP.continents.includes(c) : seasonP.continents.length === 0)}
                onPick={(c) => setSeasonP((p) => ({ ...p, continents: toggle(p.continents, c) }))}
              />
            </div>
            <div>
              <Caption dark={dark} icon="calendar">
                {dict.discoverForm.seasonKindLabel}
              </Caption>
              <Chips<SeasonKind | "">
                big
                dark={dark}
                options={[{ value: "" as const, label: dict.categories.any }, ...SEASON_KINDS.map((k) => ({ value: k, label: `${SEASON_KIND_ICON[k]} ${dict.filters.seasonKinds[k]}` }))]}
                isOn={(k) => (k ? seasonP.seasonKinds.includes(k) : seasonP.seasonKinds.length === 0)}
                onPick={(k) => setSeasonP((p) => ({ ...p, seasonKinds: toggle(p.seasonKinds, k) }))}
              />
            </div>
          </div>
          {actions(() => give("seasonPrefs", seasonP))}
        </>
      );
      break;
    }
    case "country":
      body = (
        <div className={box}>
          <CountryInput
            id="companion-country"
            locale={locale}
            className={flat}
            value={countryText}
            placeholder={t.visaCountryPh}
            exclude={x.nationality === "sa" ? "SA" : undefined}
            invalid={error === "pickCountry"}
            emptyText={t.noCountryMatch}
            onType={(text) => {
              setCountryText(text);
              setError(null);
            }}
            onPick={(code, label) => {
              setCountryText(label);
              give("country", { code, label });
            }}
          />
        </div>
      );
      break;
    case "money": {
      const sel =
        "min-h-11 w-full min-w-0 rounded-xl bg-white px-2 text-[14px] font-bold text-navy-900 ring-1 ring-mist-300 focus:outline-none focus:ring-2 focus:ring-sun-500";
      const options = CURRENCIES.map((c) => (
        <option key={c.code} value={c.code}>
          {c.code} · {locale === "ar" ? c.nameAr : c.nameEn}
        </option>
      ));
      body = (
        <>
          <div className={`${box} grid grid-cols-2 gap-2`}>
            <label className="min-w-0">
              <span className="mb-1 block text-[12px] font-bold text-navy-600">{t.moneyFrom}</span>
              <select
                data-money="from"
                className={sel}
                value={money.from}
                onChange={(e) => {
                  const v = e.target.value;
                  setMoney((p) => ({ ...p, from: v }));
                  setError(null);
                }}
              >
                {options}
              </select>
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-[12px] font-bold text-navy-600">{t.moneyTo}</span>
              <select
                data-money="to"
                className={sel}
                value={money.to}
                onChange={(e) => {
                  const v = e.target.value;
                  setMoney((p) => ({ ...p, to: v }));
                  setError(null);
                }}
              >
                {options}
              </select>
            </label>
            <label className="col-span-2 min-w-0">
              <span className="mb-1 block text-[12px] font-bold text-navy-600">{t.moneyAmount}</span>
              <input
                data-money="amount"
                inputMode="decimal"
                dir="ltr"
                value={money.amount}
                onChange={(e) => {
                  setMoney((p) => ({ ...p, amount: e.target.value.replace(/[^\d]/g, "").slice(0, 9) }));
                  setError(null);
                }}
                className="min-h-11 w-full rounded-xl px-3 text-[15px] font-bold text-navy-950 ring-1 ring-mist-300 focus:outline-none focus:ring-2 focus:ring-sun-500"
              />
            </label>
          </div>
          {actions(() => give("money", money))}
        </>
      );
      break;
    }
    case "hotelName":
      body = (
        <div className={box}>
          <HotelNameInput
            id="companion-hotel"
            className={flat}
            value={hotelText}
            placeholder={f.v2HotelPh}
            invalid={error === "pickHotel"}
            loadingText={dict.hotelForm.searchingHotels}
            arabic={locale === "ar"}
            emptyText={dict.hotelForm.noHotelMatch}
            onType={(text) => {
              setHotelText(text);
              setError(null);
            }}
            onPick={(h) => {
              const label = locale === "ar" && h.nameAr ? h.nameAr : "";
              setHotelText(label || h.name);
              give("hotelName", { name: h.name, area: h.area, label, areaLabel: locale === "ar" && h.areaAr ? h.areaAr : "", picked: true });
            }}
          />
        </div>
      );
      break;
    case "travelers":
      body = (
        <>
          <div className={box}>
            <TravelersPicker
              locale={locale}
              value={party}
              onChange={setParty}
              flat={withCabin ? f.v2CapPaxCabin : f.v2CapPax}
              sheetTitle={withCabin ? f.v2PaxTitle : f.v2CapPax}
              cabin={withCabin ? { value: cabin, label: f.v2Cabin, options: CABINS.map((c) => ({ value: c, label: f.cabins[c] })), onChange: (v) => setCabin(v as Cabin) } : undefined}
              rooms={
                withRooms
                  ? { value: Math.min(rooms, Math.max(1, party.adults)), max: Math.min(MAX_ROOMS, Math.max(1, party.adults)), onChange: setRooms }
                  : undefined
              }
            />
          </div>
          {actions(() => give("travelers", { party, cabin, rooms: Math.min(rooms, Math.max(1, party.adults)) }))}
        </>
      );
      break;
    case "budget":
      body = (
        <>
          <div className={box}>
            <BudgetInput
              id="companion-budget"
              flat={f.v2CapBudget}
              locale={locale}
              dark={dark}
              label={f.v2CapBudget}
              placeholder={step.skippable ? f.v2Optional : f.v2Required}
              currencyLabel={f.currency}
              value={amount}
              onChange={(v) => {
                setAmount(v);
                setError(null);
              }}
              currency={currency}
              onCurrencyChange={setCurrency}
            />
          </div>
          {/* Optional: «التالي» with nothing typed is the same as «تخطّي». A required budget is checked. */}
          {actions(() => (amount.trim() || !step.skippable ? give("budget", { amount, currency }) : onSkip()))}
        </>
      );
      break;
    case "hotelBudget":
      // Read in the trip's one currency (the flight budget's), shown as text.
      body = (
        <>
          <div className={box}>
            <span className="flex min-h-11 items-center gap-2 rounded-xl px-3 ring-1 ring-mist-300 focus-within:ring-2 focus-within:ring-sun-500">
              <input
                id="companion-hotel-budget"
                inputMode="numeric"
                dir="ltr"
                aria-label={t.qHotelBudget}
                value={hotelBudget}
                placeholder={f.v2Required}
                onChange={(e) => {
                  setHotelBudget(e.target.value.replace(/[^\d]/g, "").slice(0, 7));
                  setError(null);
                }}
                className="min-w-0 flex-1 bg-transparent text-[15px] font-bold text-navy-950 outline-none placeholder:text-[13px] placeholder:font-semibold placeholder:text-navy-400"
              />
              <span className="shrink-0 text-[13px] font-bold text-navy-600" dir="ltr">
                {tripCurrency(state)}
              </span>
            </span>
          </div>
          {actions(() => give("hotelBudget", hotelBudget))}
        </>
      );
      break;
    case "suggestPrefs": {
      // The companion's «اقترح لي وجهة» (owner 17 Dec): continent · kind · season only.
      const journey = state.j === 1;
      const toggle = <T,>(list: T[], v: T | "") => (!v ? [] : list.includes(v) ? list.filter((y) => y !== v) : [...list, v]);
      body = (
        <>
          <div className={`${box} space-y-3`}>
            <div>
              <Caption dark={dark} icon="globe">
                {dict.discoverForm.continentLabel}
              </Caption>
              <Chips<Continent | "">
                big
                dark={dark}
                options={[{ value: "" as const, label: dict.categories.any }, ...CONTINENTS.map((c) => ({ value: c, label: dict.attractions.continents[c] }))]}
                isOn={(c) => (c ? sp.continents.includes(c) : sp.continents.length === 0)}
                onPick={(c) => setSp((p) => ({ ...p, continents: toggle(p.continents, c) }))}
              />
            </div>
            {x.suggestWith === "combo" && (
              <div>
                <Caption dark={dark} icon="star">
                  {f.minStars}
                </Caption>
                <Chips<number>
                  big
                  dark={dark}
                  options={[{ value: 0, label: f.anyStars }, ...[3, 4, 5].map((n) => ({ value: n, label: "★".repeat(n) }))]}
                  isOn={(v) => v === sp.minStars}
                  onPick={(v) => setSp((p) => ({ ...p, minStars: v }))}
                />
              </div>
            )}
            <div>
              <Caption dark={dark} icon="compass">
                {dict.categories.label}
              </Caption>
              <Chips<DestinationCategory | "">
                big
                dark={dark}
                options={[{ value: "" as const, label: dict.categories.any }, ...SUGGEST_CATEGORIES.map((c) => ({ value: c, label: dict.categories[c] }))]}
                isOn={(c) => (c ? sp.categories.includes(c) : sp.categories.length === 0)}
                onPick={(c) => setSp((p) => ({ ...p, categories: toggle(p.categories, c) }))}
              />
            </div>
            <div>
              <Caption dark={dark} icon="calendar">
                {dict.discoverForm.seasonKindLabel}
              </Caption>
              <Chips<SeasonKind | "">
                big
                dark={dark}
                options={[{ value: "" as const, label: dict.categories.any }, ...SEASON_KINDS.map((k) => ({ value: k, label: `${SEASON_KIND_ICON[k]} ${dict.filters.seasonKinds[k]}` }))]}
                isOn={(k) => (k ? sp.seasonKinds.includes(k) : sp.seasonKinds.length === 0)}
                onPick={(k) => setSp((p) => ({ ...p, seasonKinds: toggle(p.seasonKinds, k) }))}
              />
            </div>
            {!journey && (
              <Chips<"direct">
                big
                dark={dark}
                options={[{ value: "direct", label: `✈ ${f.directShort}` }]}
                isOn={() => sp.directOnly}
                onPick={() => setSp((p) => ({ ...p, directOnly: !p.directOnly }))}
              />
            )}
          </div>
          {actions(() => give("suggestPrefs", sp))}
        </>
      );
      break;
    }
    case "flightPrefs":
      body = (
        <>
          <div className={`${box} space-y-3`}>
            <Chips<"direct" | "bag">
              big
              dark={dark}
              options={[
                { value: "direct", label: f.directShort },
                { value: "bag", label: f.baggageShort },
              ]}
              isOn={(v) => (v === "direct" ? fp.directOnly : fp.baggageIncluded)}
              onPick={(v) => setFp((p) => (v === "direct" ? { ...p, directOnly: !p.directOnly } : { ...p, baggageIncluded: !p.baggageIncluded }))}
            />
            <div>
              <Caption dark={dark} icon="clock">
                {f.depLabel}
              </Caption>
              <Chips<DepSlot | "">
                big
                dark={dark}
                options={[{ value: "" as const, label: f.depAny }, ...DEP_SLOTS.map((d) => ({ value: d, label: f.depSlots[d] }))]}
                isOn={(v) => (v === "" ? fp.depSlots.length === 0 : fp.depSlots.includes(v))}
                onPick={(v) =>
                  setFp((p) => ({ ...p, depSlots: v === "" ? [] : p.depSlots.includes(v) ? p.depSlots.filter((s) => s !== v) : [...p.depSlots, v] }))
                }
              />
            </div>
          </div>
          {actions(() => give("flightPrefs", fp))}
        </>
      );
      break;
    case "hotelPrefs":
      body = (
        <>
          <div className={`${box} space-y-3`}>
            <div>
              <Caption dark={dark} icon="star">
                {f.minStars}
              </Caption>
              <Chips<number>
                big
                dark={dark}
                options={[{ value: 0, label: f.anyStars }, ...[2, 3, 4, 5].map((n) => ({ value: n, label: "★".repeat(n) }))]}
                isOn={(v) => v === hpd.minStars}
                onPick={(v) => setHpd((p) => ({ ...p, minStars: v }))}
              />
            </div>
            <div>
              <Caption dark={dark} icon="coffee">
                {hp.breakfastLabel}
              </Caption>
              <Chips<"any" | "yes">
                big
                dark={dark}
                options={[
                  { value: "any", label: hp.breakfastAny },
                  { value: "yes", label: `☕ ${hp.breakfastYes}` },
                ]}
                isOn={(v) => (v === "yes") === hpd.breakfast}
                onPick={(v) => setHpd((p) => ({ ...p, breakfast: v === "yes" }))}
              />
            </div>
            <div>
              <Caption dark={dark} icon="bed">
                {hp.placeLabel}
              </Caption>
              <Chips<PlaceKind>
                big
                dark={dark}
                options={PLACE_KINDS.map((k) => ({ value: k, label: hp.place[k] }))}
                isOn={(v) => v === hpd.prefs.place}
                onPick={(v) => setHpd((p) => ({ ...p, prefs: { ...p.prefs, place: v } }))}
              />
            </div>
            <Chips<"fc">
              big
              dark={dark}
              options={[{ value: "fc", label: `🛡 ${hp.freeCancel}` }]}
              isOn={() => hpd.prefs.freeCancel}
              onPick={() => setHpd((p) => ({ ...p, prefs: { ...p.prefs, freeCancel: !p.prefs.freeCancel } }))}
            />
            {/* The hotel budget is read in the trip's one currency (tripCurrency):
                shown as text, not as a switch that would change nothing. */}
            {state.intent === "combo" && (
              <label className="block">
                <Caption dark={dark} icon="wallet">
                  {t.hotelBudget}
                </Caption>
                <span className="flex min-h-11 items-center gap-2 rounded-xl px-3 ring-1 ring-mist-300 focus-within:ring-2 focus-within:ring-sun-500">
                  <input
                    id="companion-hotel-budget"
                    inputMode="numeric"
                    dir="ltr"
                    value={hpd.hotelBudget}
                    placeholder={f.v2Optional}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 7);
                      setHpd((p) => ({ ...p, hotelBudget: digits }));
                    }}
                    className="min-w-0 flex-1 bg-transparent text-[15px] font-bold text-navy-950 outline-none placeholder:text-[13px] placeholder:font-semibold placeholder:text-navy-400"
                  />
                  <span className="shrink-0 text-[13px] font-bold text-navy-600" dir="ltr">
                    {tripCurrency(state)}
                  </span>
                </span>
              </label>
            )}
          </div>
          {actions(() => give("hotelPrefs", hpd))}
        </>
      );
      break;
  }

  return (
    <div data-companion-step={step.slot}>
      {body}
      {step.input !== "dateRange" &&
        step.input !== "date" &&
        step.input !== "legs" &&
        step.input !== "travelers" &&
        step.input !== "budget" &&
        step.input !== "flightPrefs" &&
        step.input !== "directOnly" &&
        step.input !== "routePair" &&
        step.input !== "hotelPrefs" &&
        step.input !== "hotelBudget" &&
        step.input !== "suggestPrefs" &&
        step.input !== "interests" &&
        step.input !== "seasonPrefs" &&
        step.input !== "money" &&
        step.skippable &&
        actions()}
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-rose-700">
          {errorText[error]}
        </p>
      )}
    </div>
  );
}
