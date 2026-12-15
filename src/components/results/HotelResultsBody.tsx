"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useResultParams } from "@/lib/resultParams";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { parseChildrenAges } from "@/lib/searchParamsUtil";
import { nightsBetween } from "@/components/PlannerFields";
import { cleanRooms, roomShare } from "@/lib/rooms";
import Icon from "@/components/ui/Icon";
import HotelPrices from "@/components/HotelPrices";
import Stay22HotelMap from "@/components/Stay22HotelMap";
import HotelList from "@/components/HotelList";
import AgodaCatalog, { useAgodaForList } from "@/components/AgodaCatalog";
import { setPriceMode, usePriceMode } from "@/lib/priceMode";
import { findAreaCity, findHotelCity, hotelCityPlace } from "@/components/HotelCityInput";
import NextStepTabs, { markStep, tripCityFrom } from "@/components/NextStepTabs";
import { RATING_LABEL, readHotelPrefs } from "@/lib/hotelPrefs";
import ShareButton from "@/components/ShareButton";
import QuickFeedback from "@/components/feedback/QuickFeedback";

/**
 * Hotel results: the search read back, then live prices from every site.
 *
 * Prices come from Google Hotels (through SerpApi, see HotelPrices and
 * HotelList) for every site selling the hotel — our partners and the rest
 * (owner, 13 Oct 2026). A city search lists its hotels as cards; a named
 * hotel shows its page.
 * Checked on 6 Oct 2026 against Booking.com's own pages, Google's figure for
 * Booking was within 0.3% on three hotels of four; on the fourth Booking ran
 * a 10% deal, so the price we showed was the higher one, never the lower.
 *
 * When no price can be checked — the month's searches paced out, Google
 * down, no partner selling the hotel on those dates — the page falls back to
 * what it showed before: every partner's search, filled in, and no number.
 */

export default function HotelResultsBody() {
  const params = useParams();
  const locale = (params.locale === "en" ? "en" : "ar") as Locale;
  const dict = useDictionary();
  const t = dict.hotelResults;
  // The page's address, or the conversation's search inside «رفيق السفر».
  const { sp, embedded } = useResultParams();

  const mode = sp.get("hmode") === "discover" ? "discover" : "known";
  // One of Agoda's places we don't list ourselves (picked in the city box).
  const agodaCityId = Math.max(0, Math.floor(Number(sp.get("acid")) || 0));
  const query = (mode === "known" ? sp.get("hotel") : sp.get("city"))?.trim() || "";
  // What the heading shows, when it differs from what is searched: the
  // flight page sends the city's English name to search with and the
  // traveller's own-language name to show.
  const label = sp.get("label")?.trim() || "";
  // Where a hotel picked from the suggestions is: shown under its name and
  // added to the price search, so the right one of several namesakes is found.
  const hotelArea = mode === "known" ? sp.get("hotelArea")?.trim().slice(0, 120) || "" : "";
  const areaLabel = mode === "known" ? sp.get("areaLabel")?.trim().slice(0, 120) || "" : "";
  // Picked from our list («اختر»): the hotel's Google id and our city slug.
  const tokenRaw = mode === "known" ? sp.get("token") || "" : "";
  const token = /^[A-Za-z0-9_=-]{8,300}$/.test(tokenRaw) ? tokenRaw : undefined;
  const hcity = mode === "known" ? sp.get("hcity") || undefined : undefined;
  const checkIn = sp.get("checkIn") || "";
  const checkOut = sp.get("checkOut") || "";
  const adults = Math.max(1, Number(sp.get("adults")) || 1);
  const childrenAges = useMemo(() => parseChildrenAges(sp.get("childrenAges")), [sp]);
  const guests = adults + childrenAges.length;
  // Several rooms: prices are searched for one room's share of the party
  // and every total is × rooms (src/lib/rooms.ts).
  const rooms = cleanRooms(sp.get("rooms"), adults);
  const share = useMemo(() => roomShare(adults, childrenAges, rooms), [adults, childrenAges, rooms]);
  const budget = Number(sp.get("budget")) || 0;
  const currency = sp.get("currency") || "SAR";
  const minStars = Number(sp.get("minStars")) || 0;
  const breakfast = sp.get("breakfast") === "true";
  const prefs = useMemo(() => readHotelPrefs(new URLSearchParams(sp.toString())), [sp]);
  const hp = dict.hotelPrefs;

  const complete = Boolean(query && checkIn && checkOut);
  // No list from Google (allowance paced out, or down): our partners' list.
  const [listDown, setListDown] = useState(false);
  // A named hotel (Booking): the list of its city first, that hotel on top and
  // framed apart; a card opens the hotel's own page (open=1).
  const openHotel = sp.get("open") === "1";
  const hotelListFirst = mode === "known" && !openHotel && Boolean(hotelArea);
  const pinnedHref = useMemo(() => {
    const p = new URLSearchParams(sp.toString());
    p.set("open", "1");
    if (embedded) p.set("cmp", "1");
    return `/${locale}/hotel-results?${p.toString()}`;
  }, [sp, locale, embedded]);
  const onListDown = useCallback(() => setListDown(true), []);
  // Hotels the main list (every site's prices) already shows: the list under
  // it (more hotels of the city) does not repeat them.
  const [shownIds, setShownIds] = useState<ReadonlySet<number>>(new Set());
  // Same ids → same state (a new Set every call re-rendered the page in a loop).
  const onShown = useCallback(
    (ids: number[]) => setShownIds((prev) => (prev.size === ids.length && ids.every((i) => prev.has(i)) ? prev : new Set(ids))),
    [],
  );
  // An Agoda card's «compare on every site»: that hotel's own page (every
  // site's price for these dates and party), same as a hotel searched by name.
  const compareHref = useCallback(
    (name: string, shown: string, agodaId?: number) => {
      const city = mode === "known" ? hotelArea : query;
      const slug = mode === "known" ? (hcity ?? findAreaCity(hotelArea)?.slug) : findHotelCity(query)?.slug;
      const p = new URLSearchParams({ hmode: "known", hotel: name, label: shown, hotelArea: city, areaLabel: (mode === "known" ? areaLabel : label) || city, open: "1" });
      if (slug) p.set("hcity", slug);
      if (agodaId) p.set("ag", String(agodaId));
      for (const k of ["checkIn", "checkOut", "adults", "childrenAges", "infants", "rooms", "currency"]) {
        const v = sp.get(k);
        if (v) p.set(k, v);
      }
      if (embedded) p.set("cmp", "1");
      return `/${locale}/hotel-results?${p.toString()}`;
    },
    [mode, hotelArea, query, hcity, areaLabel, label, sp, locale, embedded],
  );
  const nights = complete ? nightsBetween(checkIn, checkOut) : 0;
  const priceMode = usePriceMode();
  const listCommon = useMemo(
    () => ({
      checkIn,
      checkOut,
      adults: share.adults,
      childrenAges: share.childrenAges,
      rooms,
      party: { adults, childrenAges },
      nights,
      locale,
      t,
      budget,
    }),
    [checkIn, checkOut, adults, childrenAges, share, rooms, nights, locale, t, budget]
  );
  // Agoda's whole city with live rates: its priced hotels join the main list
  // (one list, one card, sorted together — owner 3 Dec).
  const agodaSlug = hotelListFirst ? (hcity ?? findAreaCity(hotelArea)?.slug) : mode !== "known" ? findHotelCity(query)?.slug : undefined;
  const agodaCid = !agodaSlug && mode !== "known" && agodaCityId > 0 ? agodaCityId : undefined;
  const nightsN = complete ? nightsBetween(checkIn, checkOut) : 0;
  const agodaForList = useAgodaForList({
    citySlug: agodaSlug,
    agodaCityId: agodaCid,
    checkIn,
    checkOut,
    adults: share.adults,
    childrenAges: share.childrenAges,
    rooms,
    off: !complete || (mode === "known" && !hotelListFirst),
    minStars: hotelListFirst ? 0 : minStars,
    maxPerNight: !hotelListFirst && budget > 0 && nightsN > 0 ? budget / nightsN / rooms : 0,
  });
  // Arabic counts nights like any noun: ليلة واحدة · ليلتان · 3–10 ليالٍ · 11+ ليلة.
  const nightsText =
    nights === 1
      ? t.oneNight
      : nights === 2
        ? t.twoNights
        : (nights <= 10 ? t.nights : t.nightsMany).replace("{count}", String(nights));

  // City searches: "City, Country" in English for the partners' place lookup.
  // The city of this stay, for the next-step tabs: the searched city, or
  // for a named hotel the first part of its address that is a city we cover.
  const tripCity = useMemo(() => {
    if (mode === "discover") return tripCityFrom(query) ?? tripCityFrom(label);
    for (const part of hotelArea.split(/[,،]/)) {
      const c = tripCityFrom(part);
      if (c) return c;
    }
    return undefined;
  }, [mode, query, label, hotelArea]);

  // Where the traveller came from (a flight's «حجز فندق» tab): a relative
  // path on this site only — anyone can write the query string.
  const backRaw = sp.get("back") || "";
  const backHref = backRaw.startsWith("/") && !backRaw.startsWith("//") ? backRaw : "";

  // Back to the hotel planner, filled in. `product` opens the right planner
  // and `hmode` the right tab inside it.
  const editHref = useMemo(() => {
    const p = new URLSearchParams(sp.toString());
    p.set("product", "hotels");
    return `/${locale}?${p.toString()}#plan`;
  }, [sp, locale]);

  // Isolated (FSI…PDI) so the amount and its code keep their order inside
  // an Arabic sentence.
  const money = (n: number) =>
    `\u2068${Math.round(n).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} ${currency}\u2069`;

  const shortDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  // The filters the traveller set, read back under the search.
  const chips: string[] = [];
  // A named hotel with a budget: the budget is read back too.
  if (mode === "known" && budget > 0) chips.push(t.budgetTotal.replace("{amount}", money(budget)));
  if (mode === "known" && rooms > 1) chips.push(t.roomsPriced.replaceAll("{count}", String(rooms)));
  if (mode === "discover") {
    if (budget > 0) {
      chips.push(t.budgetTotal.replace("{amount}", money(budget)));
      if (nights > 1) chips.push(t.budgetPerNight.replace("{amount}", money(budget / nights)));
    }
    if (rooms > 1) chips.push(t.roomsPriced.replaceAll("{count}", String(rooms)));
    chips.push(minStars ? t.stars.replace("{count}", String(minStars)) : t.anyStars);
    if (prefs.place) chips.push(hp.place[prefs.place]);
    if (breakfast) chips.push(t.breakfast);
    if (prefs.rating) chips.push(`${hp.ratingLabel} ${RATING_LABEL[prefs.rating]}`);
    if (prefs.freeCancel) chips.push(hp.freeCancel);
    if (prefs.near) chips.push(hp.nearKm.replace("{km}", String(prefs.near)));
    if (prefs.nearTo) chips.push(hp.nearToChip.replace("{place}", prefs.nearTo.n));
    for (const a of prefs.amenities) chips.push(hp.amenity[a]);
  }

  return (
    <div className={embedded ? "" : "bg-mist-50"} data-hotel-results={embedded ? "embedded" : "page"}>
      {/* The same band as the flight results: navy, the place as the
          heading, and the search as a pill you tap to change it. Inside the
          conversation the search is already said above it: no band. */}
      {!embedded && (
      <section className="relative isolate overflow-hidden bg-gradient-to-b from-navy-900 to-navy-990 hero-pad pb-4 pt-20 sm:pb-9 sm:pt-28">
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(90%_60%_at_85%_0%,rgb(255_166_48/0.14),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {backHref && (
            <a
              href={backHref}
              className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-white/90 ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/20"
            >
              <span aria-hidden="true">{locale === "ar" ? "→" : "←"}</span>
              {dict.itinerary.backToResults}
            </a>
          )}
          <p className="eyebrow eyebrow-light mb-2.5 hidden sm:block">{mode === "known" ? t.eyebrowKnown : t.eyebrowDiscover}</p>
          <h1 className="flex items-center gap-2 font-display text-xl font-extrabold text-white sm:gap-3 sm:text-h1">
            <Icon name="hotel" className="h-6 w-6 shrink-0 text-sun-400 sm:h-8 sm:w-8" />
            <bdi className="min-w-0 break-words">{label || query || "—"}</bdi>
          </h1>
          {hotelArea && (
            <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-white/70">
              <Icon name="pin" className="h-4 w-4 shrink-0 text-white/50" />
              <bdi>{areaLabel || hotelArea}</bdi>
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-4">
            <Link
              href={editHref}
              className="group inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-[1.25rem] bg-white py-1.5 pe-1.5 ps-3.5 text-[13px] font-bold text-navy-950 shadow-sm transition hover:ring-2 hover:ring-sun-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400"
            >
              {complete && (
                <>
                  <Icon name="calendar" className="h-4 w-4 text-navy-500" />
                  <span>{shortDate(checkIn)}</span>
                  <span className="text-navy-400" aria-hidden="true">
                    {locale === "ar" ? "←" : "→"}
                  </span>
                  <span>{shortDate(checkOut)}</span>
                  <span className="text-navy-500">({nightsText})</span>
                  <span className="h-4 w-px bg-mist-300" aria-hidden="true" />
                </>
              )}
              <Icon name="users" className="h-4 w-4 text-navy-500" />
              <span>{t.guests.replace("{count}", String(guests))}</span>
              {rooms > 1 && <span>· {t.roomsCount.replace("{count}", String(rooms))}</span>}
              <span className="inline-flex items-center gap-1 rounded-full bg-sun-400 px-3 py-1 text-xs font-extrabold text-navy-950 transition group-hover:bg-sun-300">
                <span aria-hidden="true">✎</span>
                {t.backToSearch}
              </span>
            </Link>
            <ShareButton title={label || query} />
            {chips.map((c) => (
              <span
                key={c}
                className="inline-flex items-center rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/15"
              >
                {c}
              </span>
            ))}
          </div>
        </div>
      </section>
      )}

      <div
        className={embedded ? "pb-2 pt-1" : "mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6"}
        onClickCapture={(e) => {
          // A booking site opened from here: the hotel step is taken.
          if (tripCity && (e.target as HTMLElement).closest("a[data-partner]")) markStep(tripCity.slug, "hotel");
        }}
      >
        {/* Owner 2 Dec: the traveller picks, at the top, a night's price or
            the whole stay's; every list on the page follows (priceMode.ts). */}
        {complete && nights > 1 && (mode !== "known" || hotelListFirst) && (
          <div className="mb-5 flex items-center justify-end gap-2">
            <span className="text-sm font-bold text-navy-800">{t.priceShowLabel}</span>
            <div className="flex rounded-full bg-mist-100 p-1 text-sm font-bold" role="group" aria-label={t.priceShowLabel}>
              {(["stay", "night"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={priceMode === m}
                  onClick={() => setPriceMode(m)}
                  className={`min-h-10 rounded-full px-4 ${priceMode === m ? "bg-navy-950 text-white" : "text-navy-700"}`}
                >
                  {m === "night" ? t.pricePerNight : t.priceWholeStay}
                </button>
              ))}
            </div>
          </div>
        )}
        {!complete ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5">
            <p className="font-semibold text-navy-700">{t.missing}</p>
            {!embedded && <Link
              href={editHref}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-sun-400 px-5 py-2.5 text-sm font-extrabold text-navy-950 hover:bg-sun-300"
            >
              ✎ {t.backToSearch}
            </Link>}
          </div>
        ) : (
          <>
            {/* A hotel searched for by name (Booking): its city's list with
                every site's prices, that hotel first and framed apart; then
                the city's other hotels. Owner 2 Dec: every supplier's price,
                one card style, «اختر» → the hotel's page. */}
            {hotelListFirst ? (
              <>
                {!listDown && (
                  <HotelList
                    cityQuery={hotelCityPlace(hotelArea) ?? hotelArea}
                    citySlug={hcity ?? findAreaCity(hotelArea)?.slug}
                    cityName={areaLabel || hotelArea}
                    minStars={0}
                    maxPerNight={0}
                    breakfast={false}
                    c={listCommon}
                    onUnavailable={onListDown}
                    onShown={onShown}
                    agoda={agodaForList}
                    pinned={{ name: query, label: label || query, token, href: pinnedHref, priceQuery: hotelArea ? `${query} ${hotelArea}` : query }}
                  />
                )}
                {listDown && findAreaCity(hotelArea) && (
                  <AgodaCatalog
                    citySlug={hcity ?? findAreaCity(hotelArea)!.slug}
                    cityName={areaLabel || hotelArea}
                    checkIn={checkIn}
                    checkOut={checkOut}
                    adults={share.adults}
                    childrenAges={share.childrenAges}
                    rooms={rooms}
                    locale={locale}
                    compare={compareHref}
                    exclude={shownIds}
                    pinName={query}
                  />
                )}
              </>
            ) : mode === "known" ? (
              <HotelPrices
                snapKey={sp.get("ag") ? `ag${sp.get("ag")}` : undefined}
                query={query}
                priceQuery={hotelArea ? `${query} ${hotelArea}` : query}
                token={token}
                citySlug={hcity}
                budget={budget}
                checkIn={checkIn}
                checkOut={checkOut}
                adults={share.adults}
                childrenAges={share.childrenAges}
                rooms={rooms}
                party={{ adults, childrenAges }}
                nights={nights}
                locale={locale}
                t={t}
                fallback={null}
                alternatives={
                  tripCity
                    ? {
                        city: locale === "ar" ? tripCity.nameAr : tripCity.nameEn,
                        href: `/${locale}/hotel-results?${new URLSearchParams({
                          hmode: "discover",
                          city: tripCity.nameEn,
                          label: locale === "ar" ? tripCity.nameAr : tripCity.nameEn,
                          checkIn,
                          checkOut,
                          adults: String(adults),
                          childrenAges: childrenAges.join(","),
                          infants: sp.get("infants") || "0",
                          rooms: String(rooms),
                        })}`,
                      }
                    : undefined
                }
              />
            ) : (
              <div>
                {/* The city's hotels with every site's price (owner 2 Dec:
                    all suppliers, priced, one card), then the city's other
                    hotels — not repeated — each opening the same hotel page. */}
                {!listDown && (
                  <div>
                    <h2 className="mb-4 font-display text-xl font-extrabold text-navy-950">
                      {t.topHotelsTitle.replace("{city}", label || query)}
                    </h2>
                    <HotelList
                      cityQuery={hotelCityPlace(query) ?? query}
                      citySlug={findHotelCity(query)?.slug}
                      cityName={label || query}
                      minStars={minStars}
                      maxPerNight={budget > 0 && nights > 0 ? budget / nights / rooms : 0}
                      breakfast={breakfast}
                      prefs={prefs}
                      c={listCommon}
                      onUnavailable={onListDown}
                      onShown={onShown}
                      agoda={agodaForList}
                    />
                  </div>
                )}
                {listDown && (findHotelCity(query)?.slug || agodaCityId > 0) && (
                  <AgodaCatalog
                    citySlug={findHotelCity(query)?.slug}
                    agodaCityId={findHotelCity(query) ? undefined : agodaCityId}
                    cityName={label || query}
                    checkIn={checkIn}
                    checkOut={checkOut}
                    adults={share.adults}
                    childrenAges={share.childrenAges}
                    rooms={rooms}
                    minStars={minStars}
                    maxPerNight={budget > 0 && nights > 0 ? budget / nights / rooms : 0}
                    locale={locale}
                    lead={listDown}
                    compare={compareHref}
                    exclude={shownIds}
                  />
                )}
                {/* Every hotel in the city: our partners' full list (thousands
                    in a big city), always under ours — Google gives about 20 a
                    page, so the cards above are the top of the market, not all of it. */}
                <section className={listDown ? "" : "mt-10"}>
                  <h2 className="font-display text-xl font-extrabold text-navy-950">{t.allHotelsTitle.replace("{city}", label || query)}</h2>
                  <p className="mb-3 mt-1 text-sm text-navy-600">{listDown ? t.listPartnersOnly : t.allHotelsSub}</p>
                  <Stay22HotelMap
                    title={t.allHotelsTitle.replace("{city}", label || query)}
                    address={hotelCityPlace(query) ?? query}
                    checkIn={checkIn}
                    checkOut={checkOut}
                    adults={adults}
                    kids={childrenAges.length}
                    budget={budget}
                    currency={currency}
                    nights={nights}
                    minStars={minStars}
                    labels={{ list: t.viewList, map: t.viewMap, choose: t.viewChoose, out: t.allHotelsOut, outSub: t.allHotelsOutSub }}
                  />
                </section>
              </div>
            )}
            <p className="mt-8 text-center text-xs text-navy-500">{t.partnerNote}</p>
            {/* Inside the conversation, «التالي لرحلتك» is the companion's own. */}
            {tripCity && !embedded && (
              <NextStepTabs
                locale={locale}
                current="hotel"
                city={tripCity}
                checkIn={checkIn}
                checkOut={checkOut}
                adults={adults}
                childrenAges={childrenAges}
                infants={Number(sp.get("infants")) || 0}
              />
            )}
            {!embedded && <QuickFeedback area="hotels" className="mt-8" />}
          </>
        )}
      </div>
    </div>
  );
}
