"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { strictIata } from "@/lib/flights";
import { trackSearchUrl } from "@/lib/analytics";
import { EMPTY_STATE, INTENTS, answer, dropPastDates, tripCurrency, isReady, nextStep, resultsPath, searchErrors, skip, startState, stepsFor } from "@/lib/companion/scenarios";
import { ID_PARAM, isConversationId, loadConversation, newConversationId, saveConversation } from "@/lib/companion/state";
import type { CompanionState, Intent, SlotId, SlotValues, Step } from "@/lib/companion/types";
import { useCompanionPreview } from "@/lib/companionPreview";
import CompanionStart from "./CompanionStart";
import StepInput from "./StepInput";
import BudgetAnswer from "./BudgetAnswer";

/** The address carries only the conversation's short id (owner 9 Dec); the answers stay on this device. */
function writeAddress(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.delete("i");
  url.searchParams.set(ID_PARAM, id);
  window.history.replaceState(window.history.state, "", url.toString());
}

/**
 * «رفيق السفر»: one question at a time, each answer kept on the page with a
 * way to change it, then the results page with every option at its live
 * price. Phase 1: flights, hotels in a city, a named hotel, flight + hotel.
 * Nothing is priced here — the results pages do that, from our partners.
 */
export default function CompanionChat({ locale, startIntent }: { locale: Locale; startIntent: Intent | null }) {
  const dict = useDictionary();
  const t = dict.companion;
  // Read here too, so opening this page with ?companion=1 turns the preview on for the home tab and the pill.
  useCompanionPreview();
  const [loaded, setLoaded] = useState(false);
  const [id, setId] = useState("");
  const [state, setState] = useState<CompanionState>(EMPTY_STATE);
  const [editing, setEditing] = useState<SlotId | null>(null);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // The conversation lives in this device's storage, so it is read after the
  // page is on screen (the server cannot know it).
  useEffect(() => {
    const now = Date.now();
    const fromAddress = new URLSearchParams(window.location.search).get(ID_PARAM);
    const kept = isConversationId(fromAddress) ? loadConversation(window.localStorage, fromAddress, now) : null;
    const nextId = kept && fromAddress ? fromAddress : newConversationId();
    /* eslint-disable react-hooks/set-state-in-effect -- the device's storage is only readable here */
    setId(nextId);
    // Kept for up to 30 days: dates already past are asked again (review 9 Dec).
    setState(kept ? dropPastDates(kept, new Date().toISOString().slice(0, 10)) : startIntent ? startState(startIntent) : EMPTY_STATE);
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    writeAddress(nextId);
  }, [startIntent]);

  useEffect(() => {
    if (loaded && id) saveConversation(window.localStorage, id, state, Date.now());
  }, [loaded, id, state]);

  const current = editing ? null : nextStep(state);
  const askedKey = editing ?? current?.slot ?? (isReady(state) ? "ready" : "start");
  // Each new question takes the focus, so a screen reader reads it and the keyboard starts there.
  useEffect(() => {
    if (loaded && state.intent) questionRef.current?.focus({ preventScroll: false });
  }, [loaded, askedKey, state.intent]);

  const onAnswer = useCallback(<K extends SlotId>(slot: K, value: SlotValues[K]) => {
    setState((s) => answer(s, slot, value));
    setEditing(null);
  }, []);
  const onSkip = useCallback((slot: SlotId) => {
    setState((s) => skip(s, slot));
    setEditing(null);
  }, []);
  const restart = useCallback((intent: Intent | null, from?: CompanionState) => {
    const fresh = newConversationId();
    setId(fresh);
    setState(from ?? (intent ? startState(intent) : EMPTY_STATE));
    setEditing(null);
    writeAddress(fresh);
  }, []);

  if (!loaded) return <div className="min-h-[18rem]" aria-busy="true" />;

  if (!state.intent) {
    return (
      <div className="rounded-3xl bg-white p-4 ring-1 ring-mist-200 shadow-sm sm:p-6">
        <CompanionStart tone="light" onPick={(i) => setState(startState(i))} />
      </div>
    );
  }

  const steps = stepsFor(state);
  const done = steps.filter((s) => state.slots[s.slot] !== undefined || state.skipped.includes(s.slot));
  const ready = isReady(state) && !editing;
  // «ميزانية رحلتي» answers in the conversation; every other service opens a results page.
  const answersHere = state.intent === "budget";
  const href = ready && !answersHere ? resultsPath(state, locale, strictIata) : null;
  // A search the forms' own checks still refuse names the questions to change.
  const errorStep: Record<string, string> = {
    origin: "qOrigin",
    destination: "qDestination",
    legs: "qLegs",
    departDate: "qDates",
    returnDate: "qDates",
    budget: state.intent === "suggest" ? "qBudgetFlights" : state.intent === "suggestHotel" ? "qBudgetHotel" : "qBudget",
    hotelBudget: "qHotelBudget",
    hotel: "qHotelName",
    city: "qCity",
  };
  const problems =
    ready && !href && !answersHere
      ? [...new Set(Object.keys(searchErrors(state, strictIata)).map((k) => (t[(errorStep[k] ?? "qDates") as keyof typeof t] as string).replace(/[؟?]\s*(\(.*\))?$/, "")))]
      : [];
  const question = (s: Step) => t[s.questionKey as keyof typeof t] as string;

  const bubbleQ = "max-w-[34rem] rounded-2xl rounded-ss-md bg-navy-900 px-3.5 py-2.5 text-[15px] font-bold leading-snug text-white";
  const bubbleA = "ms-auto flex max-w-[34rem] items-start gap-2 rounded-2xl rounded-se-md bg-sun-100 px-3.5 py-2.5 text-[14px] leading-snug text-navy-900 ring-1 ring-sun-300";

  return (
    <div ref={topRef} className="scroll-mt-24 rounded-3xl bg-mist-50 p-3 ring-1 ring-mist-200 sm:p-5" data-companion={state.intent}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-bold text-navy-600">
          🧭 {t.title} · {labelOf(state.intent, t)}
        </p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => restart(null)} className="min-h-11 rounded-lg px-2.5 text-[13px] font-semibold text-navy-700 ring-1 ring-mist-300 hover:bg-white">
            {t.otherService}
          </button>
        </div>
      </div>

      <ol className="space-y-2.5" aria-label={t.title}>
        {done.map((s) => (
          <li key={s.slot} className="space-y-1.5" data-answered={s.slot}>
            {editing === s.slot ? (
              <>
                <p ref={questionRef} tabIndex={-1} className={bubbleQ}>
                  {question(s)}
                </p>
                <StepInput key={`edit-${s.slot}`} step={s} state={state} locale={locale} onAnswer={onAnswer} onSkip={() => onSkip(s.slot)} />
                {/* Changing one's mind about changing it: the answer stays as it was. */}
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  data-companion-keep
                  className="min-h-11 rounded-xl px-4 text-[14px] font-semibold text-navy-600 ring-1 ring-mist-300 hover:bg-mist-100"
                >
                  {t.keep}
                </button>
              </>
            ) : (
              <>
                <p className="max-w-[34rem] px-1 text-[12.5px] font-semibold leading-snug text-navy-500">{question(s)}</p>
                <div className={`${bubbleA} items-center`}>
                  <span className="min-w-0 flex-1">{describe(s.slot, state, locale, dict)}</span>
                  <button
                    type="button"
                    onClick={() => setEditing(s.slot)}
                    className="-my-2 -me-2 inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-[13px] font-bold text-sea-700 underline underline-offset-2 hover:bg-sun-200/60"
                    aria-label={`${t.edit}: ${question(s)}`}
                  >
                    {t.edit}
                  </button>
                </div>
              </>
            )}
          </li>
        ))}

        {current && (
          <li className="space-y-1.5">
            {/* Focus moves here on each new question: that is what a screen reader reads (no live region on top). */}
            <p ref={questionRef} tabIndex={-1} className={bubbleQ} data-question={current.slot}>
              {question(current)}
            </p>
            <StepInput key={current.slot} step={current} state={state} locale={locale} onAnswer={onAnswer} onSkip={() => onSkip(current.slot)} />
          </li>
        )}
      </ol>

      {ready && answersHere && (
        <BudgetAnswer
          state={state}
          locale={locale}
          onSearch={(next) => restart(next.intent, next)}
          onStyle={(s) => setState((x) => answer(x, "style", s))}
          onAdjust={() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
      )}

      {ready && (
        <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-mist-200 shadow-sm">
          {!answersHere && (
            <p ref={questionRef} tabIndex={-1} className="text-[15px] font-extrabold text-navy-900">
              ✅ {state.intent === "suggest" ? t.readySuggest : t.ready}
            </p>
          )}
          {answersHere ? null : href ? (
            <Link
              href={href}
              onClick={() => {
                // Recent searches keep the plain search: the way-back mark belongs to this visit only.
                trackSearchUrl(href.replace("&cmp=1", ""));
                setState((s) => ({ ...s, done: true }));
              }}
              data-companion-results
              className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-sun-500 px-5 text-[16px] font-extrabold text-navy-950 transition hover:bg-sun-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
            >
              {state.intent === "suggest" ? t.showSuggestions : t.showResults}
            </Link>
          ) : (
            <p role="alert" className="mt-2 text-[13px] font-semibold text-rose-700">
              {t.errSearch.replace("{what}", problems.join("، "))}
            </p>
          )}
          <div className={`${answersHere ? "" : "mt-2.5 "}flex flex-wrap gap-2`}>
            <button type="button" onClick={() => restart(state.intent)} className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-navy-700 ring-1 ring-mist-300 hover:bg-mist-100">
              {t.restart}
            </button>
            {INTENTS.filter((i) => i !== state.intent).map((i) => (
              <button key={i} type="button" onClick={() => restart(i)} className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-sea-700 ring-1 ring-mist-300 hover:bg-mist-100">
                {labelOf(i, t)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type Words = ReturnType<typeof useDictionary>;

function labelOf(i: Intent, t: Words["companion"]): string {
  return {
    flights: t.tileFlights,
    hotels: t.tileHotels,
    hotel: t.tileHotel,
    combo: t.tileCombo,
    suggest: t.tileSuggest,
    suggestHotel: t.tileSuggestHotel,
    budget: t.tileBudget,
  }[i];
}

function day(iso: string, locale: Locale): string {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** One answer in words, as the traveller gave it. */
function describe(slot: SlotId, s: CompanionState, locale: Locale, dict: Words): string {
  const t = dict.companion;
  const f = dict.form;
  if (s.skipped.includes(slot)) return t.skipped;
  const x = s.slots;
  switch (slot) {
    case "tripRoute":
      return { roundtrip: t.routeReturn, oneway: t.routeOneway, multicity: s.intent === "suggest" ? t.routeCountries : t.routeMulti }[x.tripRoute ?? "roundtrip"];
    case "stops":
      return x.stops ? t[`stops${x.stops}` as "stops2" | "stops3" | "stops4"] : t.stopsAuto;
    case "suggestWith":
      return x.suggestWith === "combo" ? t.withCombo : t.withFlight;
    case "hotelBudget":
      return x.hotelBudget ? `${Number(x.hotelBudget).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} ${tripCurrency(s)}` : "";
    case "suggestPrefs": {
      const p = x.suggestPrefs;
      if (!p) return "";
      const on = [
        ...p.continents.map((c) => dict.attractions.continents[c]),
        ...(p.minStars ? ["★".repeat(p.minStars)] : []),
        ...p.categories.map((c) => dict.categories[c]),
        ...p.seasonKinds.map((k) => dict.filters.seasonKinds[k]),
        ...(p.directOnly ? [f.directShort] : []),
      ];
      return on.length ? on.join(" · ") : t.skipped;
    }
    case "target":
      return x.target === "hotel" ? t.targetHotel : t.targetPlace;
    case "style":
      return { budget: t.styleBudget, mid: t.styleMid, luxury: t.styleLuxury }[x.style ?? "mid"];
    case "origin":
      return x.origin?.label ?? "";
    case "destination":
      return x.destination?.label ?? "";
    case "dates":
      // The arrow points the way the line is read: leftwards in Arabic, rightwards in English.
      return x.dates?.ret ? `${day(x.dates.depart, locale)} ${locale === "ar" ? "←" : "→"} ${day(x.dates.ret, locale)}` : day(x.dates?.depart ?? "", locale);
    case "legs":
      return (x.legs ?? []).map((l) => `${l.origin}→${l.destination} ${day(l.date, locale)}`).join(" · ");
    case "hotelOut":
      return day(x.hotelOut ?? "", locale);
    case "city":
      return x.city?.text ?? "";
    case "hotelName":
      return x.hotelName?.label || x.hotelName?.name || "";
    case "travelers": {
      const v = x.travelers;
      if (!v) return "";
      const n = v.party.adults + v.party.childrenAges.length + (v.party.infants ?? 0);
      const parts = [t.pax.replace("{n}", String(n))];
      if (s.intent === "flights" || s.intent === "combo") parts.push(f.cabins[v.cabin]);
      if (s.intent !== "flights") parts.push(t.rooms.replace("{n}", String(v.rooms)));
      return parts.join(" · ");
    }
    case "budget":
      return x.budget ? `${Number(x.budget.amount).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} ${x.budget.currency}` : "";
    case "flightPrefs": {
      const p = x.flightPrefs;
      if (!p) return "";
      const on = [...(p.directOnly ? [f.directShort] : []), ...(p.baggageIncluded ? [f.baggageShort] : []), ...p.depSlots.map((d) => f.depSlots[d])];
      return on.length ? on.join(" · ") : t.skipped;
    }
    case "hotelPrefs": {
      const p = x.hotelPrefs;
      if (!p) return "";
      const on = [
        ...(p.minStars ? ["★".repeat(p.minStars)] : []),
        ...(p.breakfast ? [dict.hotelPrefs.breakfastYes] : []),
        ...(p.prefs.place ? [dict.hotelPrefs.place[p.prefs.place]] : []),
        ...(p.prefs.freeCancel ? [dict.hotelPrefs.freeCancel] : []),
        ...(p.hotelBudget ? [`${t.hotelBudget.split("(")[0].trim()}: ${p.hotelBudget} ${tripCurrency(s)}`] : []),
      ];
      return on.length ? on.join(" · ") : t.skipped;
    }
  }
}
