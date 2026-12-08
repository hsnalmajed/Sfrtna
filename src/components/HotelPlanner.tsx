"use client";

import NearToPicker from "@/components/NearToPicker";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Locale, TravelerCounts } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import TravelersPicker from "@/components/TravelersPicker";
import DateRangeInput from "@/components/DateRangeInput";
import Icon from "@/components/ui/Icon";
import HotelNameInput from "@/components/HotelNameInput";
import HotelCityInput, { findHotelCity, type AgodaCityPick } from "@/components/HotelCityInput";
import type { GuessedCity } from "@/lib/providers/localHotels";
import { MAX_GUESTS_PER_ROOM, occupancy, roomFitsParty } from "@/lib/stayType";
import {
  AMENITIES,
  PLACE_KINDS,
  RATING_FLOORS,
  RATING_LABEL,
  readHotelPrefs,
  writeHotelPrefs,
  NEAR_KMS,
  type Amenity,
  type HotelPrefs,
  type NearKm,
  type PlaceKind,
  type RatingFloor,
} from "@/lib/hotelPrefs";
import { parseChildrenAges, serializeChildrenAges } from "@/lib/searchParamsUtil";
import { focusFirstError, hasErrors, type FieldErrors } from "@/lib/formErrors";
import { formStyles, type FormTone } from "@/lib/formTone";
import { BudgetInput, ChoiceChips, EdgeTabs, FieldLabel, PreferencesPanel, Toggle } from "@/components/PlannerFields";
import { MAX_ROOMS, cleanRooms } from "@/lib/rooms";
import { trackSearchUrl } from "@/lib/analytics";
import { useProfileOnce } from "@/lib/useMember";
import { useFormV2 } from "@/lib/formV2";
import { Caption, Card, Chips, GoButton, Halves, MoreFold, Row, SuggestSwitch, flatInput } from "@/components/SearchV2";
import type { Profile } from "@/lib/memberItems";

/**
 * The hotel planner.
 *
 * Two questions, like the flight planner, because a hotel search starts the
 * same two ways:
 *
 *   known     — "I already know the hotel": its name, the nights, the party.
 *               Nothing else matters; the traveller has chosen.
 *   discover  — "suggest one": the city, the nights, the party, the money,
 *               and optionally the stars, room or apartment, and breakfast.
 *
 * Both submit to /hotel-results. What that page can honestly show today is
 * the search, carried to a partner intact — see the page for why there are
 * no prices on it yet. The form is built for the day there are: the budget,
 * the stars and the breakfast are the questions a real comparison will need,
 * so they are asked now rather than bolted on later.
 *
 * The hotel's name offers Google's hotel names as the traveller types (see
 * HotelNameInput); a picked name carries where the hotel is, so the price
 * search finds the right one of several Holiday Inns. Free text still works.
 */

type HotelMode = "known" | "discover";

export default function HotelPlanner({
  locale,
  tone = "light",
  preset,
}: {
  locale: Locale;
  /**
   * A starting trip handed over by the page (a query string), read instead
   * of the URL's — the season tab's "book your trip to <city>" uses it to
   * open the form with that city already filled in.
   */
  preset?: string;
  tone?: FormTone;
}) {
  const dict = useDictionary();
  const router = useRouter();
  const urlParams = useSearchParams();
  // Only initial values are read from here, so which source wins is fixed
  // for the life of the form.
  const sp = preset !== undefined ? new URLSearchParams(preset) : urlParams;
  const dark = tone === "dark";
  const v2 = useFormV2();

  // Arriving with a city and no hotel (from a city's "Book your trip") means
  // hotels in that city: the discover search, with the city filled in.
  const [mode, setMode] = useState<HotelMode>(
    sp.get("hmode") === "discover" || (!sp.get("hmode") && sp.get("city") && !sp.get("hotel")) ? "discover" : "known"
  );
  const [hotel, setHotel] = useState(sp.get("hotel") || "");
  // Where the picked hotel is, from the suggestion list; cleared on typing.
  const [hotelArea, setHotelArea] = useState(sp.get("hotelArea") || "");
  // How the picked hotel and its area read on this page (Arabic names on the
  // Arabic page); the search itself always uses the hotel's own name.
  const [hotelLabel, setHotelLabel] = useState(sp.get("hmode") === "known" ? sp.get("label") || "" : "");
  const [areaLabel, setAreaLabel] = useState(sp.get("areaLabel") || "");
  // Only a hotel picked from the list is searched: a typed name, misspelt,
  // finds the wrong hotel or none. A search coming back to be edited was
  // picked the first time.
  const [hotelPicked, setHotelPicked] = useState(Boolean(sp.get("hotel") && sp.get("hotelArea")));
  // The city, likewise, must be one of ours; shown in the traveller's language.
  // The city named in the hotel box («هيلتون جدة»): when no hotel matches,
  // the traveller is offered that city's hotels rather than a dead end.
  const [cityGuess, setCityGuess] = useState<GuessedCity | null>(null);
  const [cityEntry, setCityEntry] = useState(() => findHotelCity(sp.get("city") || ""));
  // One of Agoda's other places (island, village, resort town), when picked.
  const [agodaCity, setAgodaCity] = useState<AgodaCityPick | undefined>(undefined);
  const [city, setCity] = useState(() => {
    const found = findHotelCity(sp.get("city") || "");
    return found ? (locale === "ar" ? found.nameAr : found.nameEn) : sp.get("city") || "";
  });
  const [checkIn, setCheckIn] = useState(sp.get("checkIn") || "");
  const [checkOut, setCheckOut] = useState(sp.get("checkOut") || "");
  const [travelers, setTravelers] = useState<TravelerCounts>({
    adults: Number(sp.get("adults")) || 2,
    childrenAges: parseChildrenAges(sp.get("childrenAges")),
    infants: Number(sp.get("infants")) || 0,
  });
  const [roomsRaw, setRooms] = useState(() => cleanRooms(sp.get("rooms"), 99));
  const rooms = Math.min(roomsRaw, Math.max(1, travelers.adults));
  const [budget, setBudget] = useState(sp.get("budget") || "");
  const [currency, setCurrency] = useState(sp.get("currency") || "SAR");
  const [minStars, setMinStars] = useState(Number(sp.get("minStars")) || 0);
  const [prefs, setPrefs] = useState<HotelPrefs>(() => readHotelPrefs(sp));
  const setPref = <K extends keyof HotelPrefs>(k: K, v: HotelPrefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));
  const [breakfast, setBreakfast] = useState(sp.get("breakfast") === "true");
  const [errors, setErrors] = useState<FieldErrors>({});
  // «اقترح لي فندق» (new forms): a city and a budget, and we pick the hotels.
  const [suggest, setSuggest] = useState(sp.get("hsug") === "1");
  // A member's profile fills an empty form: travellers, currency, stars,
  // breakfast (owner, 21 Oct).
  const [fromProfile] = useState(() => !sp.get("adults") && !sp.get("checkIn"));
  const [applyProfile] = useState(() => (p: Profile) => {
    if (p.adults) setTravelers({ adults: p.adults, childrenAges: p.childrenAges ?? [], infants: p.infants ?? 0 });
    if (p.currency) setCurrency(p.currency);
    if (p.minStars !== undefined) setMinStars(p.minStars);
    if (p.breakfast !== undefined) setBreakfast(p.breakfast);
  });
  useProfileOnce(fromProfile, applyProfile);

  const guests = occupancy(travelers);
  const roomPossible = roomFitsParty(guests);
  const hp = dict.hotelPrefs;

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (mode === "known") {
      if (!hotel.trim()) next.hotel = dict.hotelForm.errorHotelName;
      else if (!hotelPicked) next.hotel = dict.hotelForm.errorPickHotel;
    }
    if (mode === "discover") {
      if (!city.trim()) next.city = dict.hotelForm.errorCity;
      else if (!cityEntry && !agodaCity) next.city = dict.hotelForm.errorPickCity;
    }
    if (!checkIn) next.departDate = dict.hotelForm.errorCheckIn;
    if (!checkOut) next.returnDate = dict.hotelForm.errorCheckOut;
    // A city's hotels: the traveller chose the destination, so the budget
    // only narrows (owner, 3–4 Dec: required only for «اقترح لي وجهة»);
    // «اقترح لي فندق» picks by it, so there it is required.
    if (v2 && suggest && mode === "discover") {
      if (!budget) next.budget = dict.form.errorBudget;
      else if (Number(budget) <= 0) next.budget = dict.form.errorBudgetPositive;
    }
    return next;
  }

  const FIELD_ORDER = ["hotel", "city", "departDate", "returnDate", "budget"];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (hasErrors(found)) {
      focusFirstError(found, FIELD_ORDER);
      return;
    }

    const params = new URLSearchParams({
      hmode: mode,
      checkIn,
      checkOut,
      adults: String(travelers.adults),
      childrenAges: serializeChildrenAges(travelers.childrenAges),
      infants: String(travelers.infants),
    });
    if (rooms > 1) params.set("rooms", String(rooms));
    if (mode === "known") {
      if (Number(budget) > 0) {
        params.set("budget", String(Number(budget)));
        params.set("currency", currency);
      }
      params.set("hotel", hotel.trim());
      if (hotelArea) params.set("hotelArea", hotelArea);
      if (hotelLabel && hotelLabel !== hotel) params.set("label", hotelLabel);
      if (areaLabel && areaLabel !== hotelArea) params.set("areaLabel", areaLabel);
    } else {
      if (!cityEntry && agodaCity) {
        params.set("city", agodaCity.country ? `${agodaCity.name}, ${agodaCity.country}` : agodaCity.name);
        params.set("label", locale === "ar" && agodaCity.nameAr ? agodaCity.nameAr : agodaCity.name);
        params.set("acid", String(agodaCity.id));
      }
      if (cityEntry) {
        params.set("city", cityEntry.nameEn);
        params.set("label", locale === "ar" ? cityEntry.nameAr : cityEntry.nameEn);
      }
      params.set("budget", String(Number(budget)));
      params.set("currency", currency);
      if (minStars) params.set("minStars", String(minStars));
      if (v2 && suggest) params.set("hsug", "1");
      writeHotelPrefs(prefs, params);
      if (breakfast) params.set("breakfast", "true");
    }
    trackSearchUrl(`/${locale}/hotel-results?${params.toString()}`);
    router.push(`/${locale}/hotel-results?${params.toString()}`);
  }

  const st = formStyles(tone);
  const inputClass = st.input;
  const errorClass = `mt-1.5 text-xs font-semibold ${dark ? "text-rose-300" : "text-red-600"}`;
  const muted = `text-xs ${dark ? "text-white/55" : "text-navy-500"}`;

  const hotelNameField = (
    <HotelNameInput
      id="hotel-name"
      className={v2 ? flatInput(dark) : inputClass}
      value={hotelLabel || hotel}
      placeholder={v2 ? dict.form.v2HotelPh : dict.hotelForm.hotelNamePlaceholder}
      invalid={Boolean(errors.hotel)}
      loadingText={dict.hotelForm.searchingHotels}
      arabic={locale === "ar"}
      onCityGuess={setCityGuess}
      cityOption={{ title: dict.hotelForm.cityOptionTitle, subtitle: dict.hotelForm.cityOptionSub }}
      onPickCity={(g) => {
        const entry = findHotelCity(g.nameEn);
        if (entry) {
          setCity(locale === "ar" ? entry.nameAr : entry.nameEn);
          setCityEntry(entry);
        }
        setMode("discover");
        setErrors({});
      }}
      emptyText={
        <span>
          {dict.hotelForm.noHotelMatch}{" "}
          <button
            type="button"
            className="font-bold text-sea-700 underline underline-offset-2"
            onClick={() => {
              const entry = cityGuess ? findHotelCity(cityGuess.nameEn) : undefined;
              if (entry) {
                setCity(locale === "ar" ? entry.nameAr : entry.nameEn);
                setCityEntry(entry);
              }
              setMode("discover");
              setErrors({});
            }}
          >
            {cityGuess
              ? dict.hotelForm.searchCityHotels.replace(
                  "{city}",
                  locale === "ar" ? cityGuess.nameAr : cityGuess.nameEn
                )
              : dict.hotelForm.searchByCity}
          </button>
        </span>
      }
      onType={(text) => {
        setHotel(text);
        setHotelLabel("");
        setAreaLabel("");
        setHotelArea("");
        setHotelPicked(false);
        setErrors((prev) => ({ ...prev, hotel: "" }));
      }}
      onPick={(h) => {
        setHotel(h.name);
        setHotelLabel(locale === "ar" && h.nameAr ? h.nameAr : "");
        setAreaLabel(locale === "ar" && h.areaAr ? h.areaAr : "");
        setHotelArea(h.area);
        setHotelPicked(true);
        setErrors((prev) => ({ ...prev, hotel: "" }));
      }}
    />
  );
  const cityField = (
    <HotelCityInput
      id="hotel-city"
      locale={locale}
      className={v2 ? flatInput(dark) : inputClass}
      value={city}
      placeholder={v2 ? dict.form.v2CityPh : dict.hotelForm.cityPlaceholder}
      invalid={Boolean(errors.city)}
      emptyText={dict.hotelForm.noCityMatch}
      onType={(text) => {
        setCity(text);
        setCityEntry(undefined);
        setAgodaCity(undefined);
        setErrors((prev) => ({ ...prev, city: "" }));
      }}
      onPick={(c) => {
        setCity(locale === "ar" ? c.nameAr : c.nameEn);
        setCityEntry(c);
        setAgodaCity(undefined);
        setErrors((prev) => ({ ...prev, city: "" }));
      }}
      onPickAgoda={(c) => {
        setCity(locale === "ar" && c.nameAr ? c.nameAr : c.name);
        setCityEntry(undefined);
        setAgodaCity(c);
        setErrors((prev) => ({ ...prev, city: "" }));
      }}
    />
  );

  if (v2) {
    const f = dict.form;
    const moreCount = (minStars ? 1 : 0) + (breakfast ? 1 : 0) + (prefs.nearTo ? 1 : 0) + (prefs.place ? 1 : 0) + (prefs.freeCancel ? 1 : 0);
    const formErrors = [errors.hotel, errors.city, errors.departDate || errors.returnDate, errors.budget].filter(Boolean);
    // ONE field, as before (owner, 4 Dec): a hotel's name or a city. Picking
    // the city offered in the list searches its hotels; typing again goes
    // back to looking for a hotel.
    const toCity = (entry: ReturnType<typeof findHotelCity>) => {
      if (entry) {
        setCity(locale === "ar" ? entry.nameAr : entry.nameEn);
        setCityEntry(entry);
        setAgodaCity(undefined);
      }
      setMode("discover");
      setErrors({});
    };
    const oneField = (
      <HotelNameInput
        id="hotel-name"
        className={flatInput(dark)}
        value={mode === "discover" ? city : hotelLabel || hotel}
        placeholder={f.v2WherePh}
        invalid={Boolean(errors.hotel || errors.city)}
        loadingText={dict.hotelForm.searchingHotels}
        arabic={locale === "ar"}
        onCityGuess={setCityGuess}
        cityOption={{ title: dict.hotelForm.cityOptionTitle, subtitle: dict.hotelForm.cityOptionSub }}
        onPickCity={(g) => toCity(findHotelCity(g.nameEn))}
        emptyText={
          <span>
            {dict.hotelForm.noHotelMatch}{" "}
            {cityGuess && (
              <button type="button" className="font-bold text-sea-700 underline underline-offset-2" onClick={() => toCity(findHotelCity(cityGuess.nameEn))}>
                {dict.hotelForm.searchCityHotels.replace("{city}", locale === "ar" ? cityGuess.nameAr : cityGuess.nameEn)}
              </button>
            )}
          </span>
        }
        onType={(text) => {
          setMode("known");
          setCity("");
          setCityEntry(undefined);
          setAgodaCity(undefined);
          setHotel(text);
          setHotelLabel("");
          setAreaLabel("");
          setHotelArea("");
          setHotelPicked(false);
          setErrors((prev) => ({ ...prev, hotel: "", city: "" }));
        }}
        onPick={(h) => {
          setMode("known");
          setHotel(h.name);
          setHotelLabel(locale === "ar" && h.nameAr ? h.nameAr : "");
          setAreaLabel(locale === "ar" && h.areaAr ? h.areaAr : "");
          setHotelArea(h.area);
          setHotelPicked(true);
          setErrors((prev) => ({ ...prev, hotel: "", city: "" }));
        }}
      />
    );
    return (
      <form noValidate onSubmit={handleSubmit} className={st.surface}>
        <div className="mb-2.5">
          <SuggestSwitch
            dark={dark}
            on={suggest}
            onChange={(on) => {
              setSuggest(on);
              if (on) {
                setMode("discover");
                if (!cityEntry && !agodaCity) setCity("");
              }
              setErrors({});
            }}
            t={{ cta: dict.hotelForm.discoverTitle, sub: f.v2SuggestHotelSub }}
          />
        </div>
        <Card dark={dark}>
          {suggest ? (
            <div data-field="city">
              <Row dark={dark} icon="pin" caption={f.v2Where} error={Boolean(errors.city)}>
                {cityField}
              </Row>
            </div>
          ) : (
            <div data-field={mode === "discover" ? "city" : "hotel"}>
              <Row dark={dark} icon={mode === "discover" ? "pin" : "hotel"} caption={f.v2WhereOrHotel} error={Boolean(errors.hotel || errors.city)}>
                {oneField}
              </Row>
            </div>
          )}
          <div data-field="departDate">
            <DateRangeInput
              purpose="hotel"
              locale={locale}
              departDate={checkIn}
              returnDate={checkOut}
              withReturn
              required
              tone={tone}
              flat={{ depart: f.v2CheckIn, ret: f.v2CheckOut }}
              error={errors.departDate || errors.returnDate}
              onChange={({ departDate: d, returnDate: r }) => {
                setCheckIn(d);
                setCheckOut(r);
                setErrors((prev) => ({ ...prev, departDate: "", returnDate: "" }));
              }}
            />
          </div>
          <Halves dark={dark}>
            <TravelersPicker
              locale={locale}
              value={travelers}
              onChange={setTravelers}
              tone={tone}
              flat={f.v2Guests}
              sheetTitle={f.v2GuestsTitle}
              rooms={{ value: rooms, max: Math.min(MAX_ROOMS, Math.max(1, travelers.adults)), onChange: setRooms }}
            />
            <BudgetInput
              id="hotel-budget"
              flat={f.v2CapBudget}
              locale={locale}
              dark={dark}
              label={suggest ? dict.hotelForm.budget : dict.hotelForm.budgetOptional}
              placeholder={suggest ? f.v2Required : f.v2Optional}
              currencyLabel={f.currency}
              value={budget}
              onChange={(v) => {
                setBudget(v);
                setErrors((prev) => ({ ...prev, budget: "" }));
              }}
              currency={currency}
              onCurrencyChange={setCurrency}
              error={errors.budget}
            />
          </Halves>
        </Card>
        {formErrors.length > 0 && (
          <div role="alert" className="mt-2 space-y-0.5">
            {formErrors.map((e) => (
              <p key={e} className={errorClass}>{e}</p>
            ))}
          </div>
        )}

        {/* Every preference that shapes WHICH hotels are asked for, in one
            place: near a place (the Haram), the kind of stay, free
            cancellation. Stars, rating, distance, breakfast and facilities
            are the results page's filters. */}
        {mode === "discover" && (
          <MoreFold dark={dark} title={f.v2Prefs} count={moreCount}>
            {/* First (owner 8 Dec, item 2): the stars and whether breakfast is
                included — the results page reads both (minStars, breakfast). */}
            <div>
              <Caption dark={dark} icon="star">{f.minStars}</Caption>
              <Chips<number>
                dark={dark}
                options={[{ value: 0, label: f.anyStars }, ...[2, 3, 4, 5].map((n) => ({ value: n, label: "★".repeat(n) }))]}
                isOn={(v) => v === minStars}
                onPick={setMinStars}
              />
            </div>
            <div>
              <Caption dark={dark} icon="coffee">{hp.breakfastLabel}</Caption>
              <Chips<"any" | "yes">
                dark={dark}
                options={[
                  { value: "any", label: hp.breakfastAny },
                  { value: "yes", label: `☕ ${hp.breakfastYes}` },
                ]}
                isOn={(v) => (v === "yes") === breakfast}
                onPick={(v) => setBreakfast(v === "yes")}
              />
            </div>
            <NearToPicker
              dark={dark}
              citySlug={cityEntry?.slug}
              arabic={locale === "ar"}
              value={prefs.nearTo}
              onChange={(v) => setPref("nearTo", v)}
              t={{ label: hp.nearToLabel, centre: hp.nearToCentre }}
            />
            <div>
              <Caption dark={dark} icon="bed">{hp.placeLabel}</Caption>
              <Chips<PlaceKind> dark={dark} options={PLACE_KINDS.map((k) => ({ value: k, label: hp.place[k] }))} isOn={(v) => v === prefs.place} onPick={(v) => setPref("place", v)} />
              {!roomPossible && (
                <p className={`mt-2 ${muted}`}>
                  {hp.bigParty.replace("{count}", String(guests))}{" "}
                  <span className="opacity-70">({dict.stayType.roomFitsHint.replace("{max}", String(MAX_GUESTS_PER_ROOM))})</span>
                </p>
              )}
            </div>
            <Chips<"fc">
              dark={dark}
              options={[{ value: "fc", label: `🛡 ${hp.freeCancel}` }]}
              isOn={() => prefs.freeCancel}
              onPick={() => setPref("freeCancel", !prefs.freeCancel)}
            />
          </MoreFold>
        )}

        <GoButton dark={dark}>{mode === "known" ? dict.hotelForm.submitKnown : dict.hotelForm.submitDiscover}</GoButton>
        <p className={`mt-3 text-balance text-center ${muted}`}>
          <Icon name="shield" className={`me-1.5 inline-block h-3.5 w-3.5 -translate-y-px align-middle ${dark ? "text-sun-400" : "text-sun-600"}`} />
          {f.trustLine}
        </p>
      </form>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={st.surface}>
      <EdgeTabs<HotelMode>
        dark={dark}
        label={dict.productSelect.hotelsTitle}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setErrors({});
        }}
        tabs={[
          { value: "known", icon: "hotel", title: dict.hotelForm.knownTitle, hint: dict.hotelForm.knownHint },
          { value: "discover", icon: "compass", title: dict.hotelForm.discoverTitle, hint: dict.hotelForm.discoverHint },
        ]}
      />

      <div className="mt-5 grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
        {mode === "known" ? (
          <div data-field="hotel">
            <FieldLabel dark={dark} icon="hotel" htmlFor="hotel-name">
              {dict.hotelForm.hotelName}
            </FieldLabel>
            {hotelNameField}
            {errors.hotel && (
              <p role="alert" className={errorClass}>
                {errors.hotel}
              </p>
            )}
          </div>
        ) : (
          <div data-field="city">
            <FieldLabel dark={dark} icon="pin" htmlFor="hotel-city">
              {dict.hotelForm.city}
            </FieldLabel>
            {cityField}
            {errors.city && (
              <p role="alert" className={errorClass}>
                {errors.city}
              </p>
            )}
          </div>
        )}

        <div data-field="departDate">
          <FieldLabel dark={dark} icon="calendar">
            {dict.hotelForm.dates}
          </FieldLabel>
          <DateRangeInput
        purpose="hotel"
            locale={locale}
            departDate={checkIn}
            returnDate={checkOut}
            withReturn
            required
            tone={tone}
            error={errors.departDate || errors.returnDate}
            onChange={({ departDate: d, returnDate: r }) => {
              setCheckIn(d);
              setCheckOut(r);
              setErrors((prev) => ({ ...prev, departDate: "", returnDate: "" }));
            }}
          />
        </div>

        <div>
          <FieldLabel dark={dark} icon="users">{dict.travelers.label}</FieldLabel>
          <TravelersPicker
            locale={locale}
            value={travelers}
            onChange={setTravelers}
            tone={tone}
            rooms={{ value: rooms, max: Math.min(MAX_ROOMS, Math.max(1, travelers.adults)), onChange: setRooms }}
          />
        </div>

        {/* The stay's budget: required when we suggest hotels; optional for
            a hotel the traveller names — then its prices say whether they
            fit (owner, 27 Oct: the field had gone from «فندق أو مدينة»). */}
        {(
          <BudgetInput
            id="hotel-budget"
            locale={locale}
            dark={dark}
            label={dict.hotelForm.budgetOptional}
            hint={dict.form.budgetOptionalHint}
            placeholder={dict.hotelForm.budgetPlaceholder}
            currencyLabel={dict.form.currency}
            value={budget}
            onChange={(v) => {
              setBudget(v);
              setErrors((prev) => ({ ...prev, budget: "" }));
            }}
            currency={currency}
            onCurrencyChange={setCurrency}
            error={errors.budget}
          />
        )}
      </div>

      {/* The hotel's own preferences — only when we are the ones choosing —
          folded into one card (PreferencesPanel), in the order a traveller
          decides them: breakfast, then the stars, then the kind of stay. */}
      {mode === "discover" && (
        <PreferencesPanel
          dark={dark}
          title={dict.form.extrasTitle}
          hint={dict.form.extrasHint}
          chosen={[
            ...(prefs.place ? [hp.place[prefs.place]] : []),
            ...(breakfast ? [dict.form.breakfastShort] : []),
            ...(minStars ? ["★".repeat(minStars)] : []),
            ...(prefs.rating ? [`${hp.ratingLabel} ${RATING_LABEL[prefs.rating]}`] : []),
            ...(prefs.freeCancel ? [hp.freeCancel] : []),
            ...(prefs.near ? [hp.nearKm.replace("{km}", String(prefs.near))] : []),
            ...(prefs.nearTo ? [hp.nearToChip.replace("{place}", prefs.nearTo.n)] : []),
            ...prefs.amenities.map((a) => hp.amenity[a]),
          ]}
        >
          <Toggle dark={dark} id="hotel-breakfast" checked={breakfast} onChange={setBreakfast} icon="coffee">
            {dict.form.breakfastShort}
          </Toggle>

          <div>
            <FieldLabel dark={dark} icon="star">
              {dict.form.minStars}
            </FieldLabel>
            <ChoiceChips<number>
              dark={dark}
              options={[{ value: 0, label: dict.form.anyStars }, ...[2, 3, 4, 5].map((n) => ({ value: n, label: "★".repeat(n) }))]}
              isOn={(v) => v === minStars}
              onPick={setMinStars}
            />
          </div>

          {/* What kind of place, as the booking sites themselves sort them. */}
          <div>
            <FieldLabel dark={dark} icon="bed">
              {hp.placeLabel}
            </FieldLabel>
            <ChoiceChips<PlaceKind>
              dark={dark}
              options={PLACE_KINDS.map((k) => ({ value: k, label: hp.place[k] }))}
              isOn={(v) => v === prefs.place}
              onPick={(v) => setPref("place", v)}
            />
            {!roomPossible && (
              <p className={`mt-2 ${muted}`}>
                {hp.bigParty.replace("{count}", String(guests))}{" "}
                <span className="opacity-70">({dict.stayType.roomFitsHint.replace("{max}", String(MAX_GUESTS_PER_ROOM))})</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
            <Toggle dark={dark} id="hotel-free-cancel" checked={prefs.freeCancel} onChange={(v) => setPref("freeCancel", v)} icon="shield">
              {hp.freeCancel}
            </Toggle>
          </div>

          <div>
            <FieldLabel dark={dark} icon="star">
              {hp.ratingLabel}
            </FieldLabel>
            <ChoiceChips<RatingFloor>
              dark={dark}
              options={RATING_FLOORS.map((r) => ({ value: r, label: r ? hp.ratingFloor.replace("{r}", RATING_LABEL[r]) : hp.ratingAny }))}
              isOn={(v) => v === prefs.rating}
              onPick={(v) => setPref("rating", v)}
            />
          </div>

          <NearToPicker
            dark={dark}
            citySlug={cityEntry?.slug}
            arabic={locale === "ar"}
            value={prefs.nearTo}
            onChange={(v) => setPref("nearTo", v)}
            t={{ label: hp.nearToLabel, centre: hp.nearToCentre }}
          />
          <div>
            <FieldLabel dark={dark} icon="pin">
              {hp.nearLabel}
            </FieldLabel>
            <ChoiceChips<NearKm>
              dark={dark}
              options={NEAR_KMS.map((k) => ({ value: k, label: k ? hp.nearKm.replace("{km}", String(k)) : hp.nearAny }))}
              isOn={(v) => v === prefs.near}
              onPick={(v) => setPref("near", v)}
            />
          </div>
          <div>
            <FieldLabel dark={dark} icon="check">
              {hp.amenitiesLabel}
            </FieldLabel>
            <ChoiceChips<Amenity>
              dark={dark}
              options={AMENITIES.map((a) => ({ value: a, label: `${prefs.amenities.includes(a) ? "✓ " : ""}${hp.amenity[a]}` }))}
              isOn={(v) => prefs.amenities.includes(v)}
              onPick={(v) =>
                setPref("amenities", prefs.amenities.includes(v) ? prefs.amenities.filter((x) => x !== v) : [...prefs.amenities, v])
              }
            />
          </div>
        </PreferencesPanel>
      )}

      <button
        type="submit"
        className={`mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-base font-extrabold transition hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          dark
            ? "bg-sun-400 text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300 focus-visible:ring-sun-400 focus-visible:ring-offset-navy-990"
            : "bg-navy-900 text-white shadow-lg hover:bg-navy-800 focus-visible:ring-navy-400"
        }`}
      >
        <Icon name="search" className="h-5 w-5" strokeWidth={2.4} />
        {mode === "known" ? dict.hotelForm.submitKnown : dict.hotelForm.submitDiscover}
      </button>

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
