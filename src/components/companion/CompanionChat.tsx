"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { strictIata } from "@/lib/flights";
import { trackCompanion, trackSearchUrl } from "@/lib/analytics";
import {
  ANSWERS_HERE,
  EMPTY_STATE,
  answer,
  dropPastDates,
  tripCurrency,
  isReady,
  nextStep,
  resultsPath,
  searchErrors,
  skip,
  startState,
  stepsFor,
} from "@/lib/companion/scenarios";
import { ID_PARAM, isConversationId, loadConversation, newConversationId, saveConversation } from "@/lib/companion/state";
import type { CompanionState, Intent, SlotId, SlotValues, Step } from "@/lib/companion/types";
import { followUps, type FollowUp } from "@/lib/companion/followups";
import { understandLocal, type Reading } from "@/lib/companion/understand";
import { airportAnswer, companionLexicon, tripPlaces } from "@/lib/companion/places";
import { fromAiReading, type AiReading } from "@/lib/companion/aiReading";
import { CONSENT_TEXT, readConsent, writeConsent } from "@/lib/companion/aiConsent";
import { carryTrip, tripSummary } from "@/lib/companion/summary";
import { useCompanionPreview } from "@/lib/companionPreview";
import CompanionStart, { intentWords } from "./CompanionStart";
import StepInput from "./StepInput";
import BudgetAnswer from "./BudgetAnswer";
import FollowUps from "./FollowUps";
import TripSummary from "./TripSummary";
import { ActivitiesAnswer, PlanAnswer, ServicesAnswer } from "./PlaceAnswers";
import { CurrencyAnswer, SeasonsAnswer, VisaAnswer } from "./InfoAnswers";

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
    if (!kept && startIntent) trackCompanion("start", startIntent);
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

  const places = useMemo(() => tripPlaces(locale), [locale]);
  // The answer to a typed request that opened no service: a line, the services for the place he named,
  // or — when the device could not read it — the AI consent card, then «نقرأ طلبك…».
  const [typedNote, setTypedNote] = useState<
    { kind: "none" } | { kind: "place"; items: FollowUp[]; from: CompanionState } | { kind: "consent"; text: string } | { kind: "reading" } | null
  >(null);
  const aiCall = useRef<AbortController | null>(null);
  // Each typed request (and each restart) gets a number: an older answer arriving late is ignored.
  const typedSeq = useRef(0);
  // Whether the site's AI is on (key set), asked once a visit: while it is off, no consent card is shown.
  const aiOn = useRef<Promise<boolean> | null>(null);
  const aiAvailable = useCallback(
    () =>
      (aiOn.current ??= fetch("/api/ai/status")
        .then((r) => r.json() as Promise<{ ai?: unknown }>)
        .then((j) => j.ai === true)
        .catch(() => false)),
    [],
  );
  useEffect(
    () => () => {
      const c = aiCall.current;
      aiCall.current = null;
      c?.abort();
    },
    [],
  );

  const onAnswer = useCallback(<K extends SlotId>(slot: K, value: SlotValues[K]) => {
    setState((s) => answer(s, slot, value));
    setEditing(null);
  }, []);
  const onSkip = useCallback((slot: SlotId) => {
    setState((s) => skip(s, slot));
    setEditing(null);
  }, []);
  const restart = useCallback((intent: Intent | null, from?: CompanionState) => {
    // A request still being read must not open its service over the one he picked.
    typedSeq.current++;
    const pending = aiCall.current;
    aiCall.current = null;
    pending?.abort();
    const fresh = newConversationId();
    setId(fresh);
    const next = from ?? (intent ? startState(intent) : EMPTY_STATE);
    setState(next);
    setEditing(null);
    setTypedNote(null);
    writeAddress(fresh);
    if (next.intent) trackCompanion("start", next.intent);
  }, []);
  /** The results page this conversation opened (kept in the trip summary), or null. */
  const openedHref = useCallback(
    (s: CompanionState) => (s.intent && s.done && !ANSWERS_HERE.includes(s.intent) && isReady(s) ? resultsPath(s, locale, strictIata) : null),
    [locale],
  );
  const takeFollowUp = useCallback(
    (from: CompanionState, f: FollowUp) => {
      trackCompanion("followup", `${from.intent ?? "typed"}>${f.intent}`);
      // A follow-up from the first screen (a typed place) starts a trip; one from a finished service continues it.
      restart(f.intent, from.intent ? carryTrip(from, f.state, places, openedHref(from), true) : f.state);
    },
    [restart, places, openedHref],
  );
  /** What a request was read as (on the device or by the AI): its service, its place's services, or «لم أفهم». */
  const showReading = useCallback(
    (read: Reading) => {
      if (read.kind === "service") return restart(read.state.intent, read.state);
      if (read.kind === "place") {
        const from: CompanionState = { ...EMPTY_STATE, slots: { cityRef: read.city } };
        return setTypedNote({ kind: "place", items: followUps(from, places), from });
      }
      setTypedNote({ kind: "none" });
    },
    [places, restart],
  );
  /**
   * The AI reads what the device could not (design §7.4): only after «موافق»,
   * within the site's caps. Off, busy (cap reached), slow or unreadable → the
   * plain «لم أفهم» line and the tiles, never an error.
   */
  const askAi = useCallback(
    (text: string) => {
      aiCall.current?.abort();
      const ctl = new AbortController();
      aiCall.current = ctl;
      const timer = window.setTimeout(() => ctl.abort(), 25_000);
      setTypedNote({ kind: "reading" });
      fetch("/api/companion/understand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 500), locale }),
        signal: ctl.signal,
      })
        .then(async (res) => {
          const j = (await res.json().catch(() => ({}))) as { ok?: boolean; reading?: AiReading; reason?: string };
          // He picked something else meanwhile: this reading no longer applies.
          if (aiCall.current !== ctl) return;
          if (!j.ok || !j.reading) {
            trackCompanion("ai", j.reason === "busy" || j.reason === "off" ? j.reason : "error");
            return setTypedNote({ kind: "none" });
          }
          const read = fromAiReading(j.reading, companionLexicon(locale), places, airportAnswer(locale));
          trackCompanion("ai", read.kind);
          showReading(read);
        })
        .catch(() => {
          if (aiCall.current !== ctl) return;
          trackCompanion("ai", "error");
          setTypedNote({ kind: "none" });
        })
        .finally(() => window.clearTimeout(timer));
    },
    [locale, places, showReading],
  );
  const onTyped = useCallback(
    (text: string) => {
      trackCompanion("start", "typed");
      const read = understandLocal(text, companionLexicon(locale), places);
      if (read.kind !== "none") return showReading(read);
      // Not read on the device: the AI only with his «موافق» (Apple 5.1.2(i)), asked once on this device —
      // and only while the site's AI is on (no card that ends in «لم أفهم» anyway).
      const consent = readConsent(CONSENT_TEXT);
      if (consent === "no") return setTypedNote({ kind: "none" });
      const seq = ++typedSeq.current;
      setTypedNote({ kind: "reading" });
      void aiAvailable().then((on) => {
        if (seq !== typedSeq.current) return;
        if (!on) {
          trackCompanion("ai", "off");
          return setTypedNote({ kind: "none" });
        }
        if (consent === "yes") askAi(text);
        else setTypedNote({ kind: "consent", text });
      });
    },
    [locale, places, showReading, askAi, aiAvailable],
  );

  // A service answered here counts as reaching its answer once per set of answers.
  const handedOff = useRef("");
  const answersHere = state.intent !== null && ANSWERS_HERE.includes(state.intent);
  const readyHere = loaded && answersHere && isReady(state) && !editing;
  useEffect(() => {
    if (!readyHere || !state.intent) return;
    const k = `${state.intent}:${JSON.stringify(state.slots)}`;
    if (handedOff.current === k) return;
    handedOff.current = k;
    trackCompanion("handoff", state.intent);
  }, [readyHere, state.intent, state.slots]);

  if (!loaded) return <div className="min-h-[18rem]" aria-busy="true" />;

  if (!state.intent) {
    const note =
      typedNote?.kind === "none" ? (
        <p role="status" className="text-[13px] font-semibold text-rose-700" data-companion-typed="none">
          {t.typeNone}
        </p>
      ) : typedNote?.kind === "place" ? (
        <div data-companion-typed="place">
          <p className="text-[14px] font-bold text-navy-800">{t.typePlace.replace("{place}", typedNote.from.slots.cityRef?.label ?? "")}</p>
          <FollowUps from={typedNote.from} items={typedNote.items} places={places} onPick={(f) => takeFollowUp(typedNote.from, f)} />
        </div>
      ) : typedNote?.kind === "reading" ? (
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-[13.5px] font-bold text-navy-700" data-companion-typed="reading">
          <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sun-500 border-t-transparent" />
          {t.aiReading}
        </p>
      ) : typedNote?.kind === "consent" ? (
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-mist-200 shadow-sm" data-companion-consent="text">
          <p className="text-[15px] font-extrabold text-navy-900">💬 {t.aiConsentTitle}</p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-navy-700">
            {t.aiConsentBody}{" "}
            <Link href={`/${locale}/privacy#ai`} className="font-bold text-sea-700 underline underline-offset-2">
              {t.consentPrivacy}
            </Link>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                writeConsent(CONSENT_TEXT, "yes");
                askAi(typedNote.text);
              }}
              data-consent="yes"
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-sun-500 px-5 text-[16px] font-extrabold text-navy-950 transition hover:bg-sun-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
            >
              {t.aiConsentYes}
            </button>
            <button
              type="button"
              onClick={() => {
                writeConsent(CONSENT_TEXT, "no");
                trackCompanion("ai", "declined");
                setTypedNote({ kind: "none" });
              }}
              data-consent="no"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl px-4 text-[14px] font-bold text-navy-700 ring-1 ring-mist-300 hover:bg-mist-100"
            >
              {t.aiConsentNo}
            </button>
          </div>
        </div>
      ) : null;
    return (
      <div className="rounded-3xl bg-white p-4 ring-1 ring-mist-200 shadow-sm sm:p-6">
        <CompanionStart onPick={(i) => restart(i)} onType={onTyped} note={note} />
      </div>
    );
  }

  const steps = stepsFor(state);
  const done = steps.filter((s) => state.slots[s.slot] !== undefined || state.skipped.includes(s.slot));
  const ready = isReady(state) && !editing;
  // The next services for the same trip: once the answer is shown here, or once the results were opened.
  const nextSteps = ready && (answersHere || state.done) ? followUps(state, places) : [];
  const href = ready && !answersHere ? resultsPath(state, locale, strictIata) : null;
  // «ملخص رحلتك»: once this service is finished, what the trip holds so far.
  const summary = ready && (answersHere || state.done) ? tripSummary(state, places, href, new Date().toISOString().slice(0, 10)) : null;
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

      {ready && state.intent === "budget" && (
        <BudgetAnswer
          state={state}
          locale={locale}
          onSearch={(next) => restart(next.intent, carryTrip(state, { ...next, past: [...new Set([...(state.past ?? []), "budget" as const])] }, places, null, false))}
          onStyle={(s) => setState((x) => answer(x, "style", s))}
          onAdjust={() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
      )}
      {ready && state.intent === "plan" && <PlanAnswer state={state} locale={locale} />}
      {ready && state.intent === "activities" && <ActivitiesAnswer state={state} locale={locale} />}
      {ready && state.intent === "services" && <ServicesAnswer state={state} locale={locale} />}
      {ready && state.intent === "seasons" && <SeasonsAnswer state={state} locale={locale} />}
      {ready && state.intent === "visa" && <VisaAnswer state={state} locale={locale} />}
      {ready && state.intent === "currency" && <CurrencyAnswer state={state} locale={locale} />}

      {summary && <TripSummary summary={summary} locale={locale} />}

      <FollowUps from={state} items={nextSteps} places={places} onPick={(f) => takeFollowUp(state, f)} />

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
                if (state.intent) trackCompanion("handoff", state.intent);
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
          {/* Every other service is one tap away on the first screen («خدمة أخرى»); the next steps for this trip sit above. */}
          <div className={`${answersHere ? "" : "mt-2.5 "}flex flex-wrap gap-2`}>
            <button type="button" onClick={() => restart(state.intent)} className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-navy-700 ring-1 ring-mist-300 hover:bg-mist-100">
              {t.restart}
            </button>
            <button type="button" onClick={() => restart(null)} data-companion-other className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-sea-700 ring-1 ring-mist-300 hover:bg-mist-100">
              {t.otherService}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type Words = ReturnType<typeof useDictionary>;

function labelOf(i: Intent, t: Words["companion"]): string {
  return intentWords(t)[i][0];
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
    case "cityRef":
      return x.cityRef?.label ?? "";
    case "company":
      return x.company ? dict.smart.company[x.company] : "";
    case "interests":
      return (x.interests ?? []).map((i) => dict.smart.interests[i]).join(" · ");
    case "pace":
      return x.pace ? dict.smart.pace[x.pace] : "";
    case "service":
      return x.service ? t[`service_${x.service}`] : "";
    case "month":
      return x.month ? dict.citySeasons.monthNames[x.month - 1] : "";
    case "seasonPrefs": {
      const p = x.seasonPrefs;
      if (!p) return "";
      const on = [...p.continents.map((c) => dict.attractions.continents[c]), ...p.seasonKinds.map((k) => dict.filters.seasonKinds[k])];
      return on.length ? on.join(" · ") : t.skipped;
    }
    case "nationality":
      return x.nationality === "other" ? t.natOther : t.natSaudi;
    case "country":
      return x.country?.label ?? "";
    case "money":
      return x.money ? `${Number(x.money.amount).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} ${x.money.from} ${locale === "ar" ? "←" : "→"} ${x.money.to}` : "";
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
    // «تخصيص أدق» (the journey's plan only; v1 never asks them).
    case "tailor":
      return x.tailor === "yes" ? t.tailorYes : x.tailor === "no" ? t.tailorNo : "";
    case "start":
      return x.start ? dict.smart.start[x.start] : "";
    case "move":
      return x.move ? dict.smart.move[x.move] : "";
    case "spend":
      return x.spend ? dict.smart.spend[x.spend] : "";
    case "food":
      return x.food ? dict.smart.food[x.food] : "";
  }
}
