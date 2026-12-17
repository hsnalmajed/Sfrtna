"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { strictIata } from "@/lib/flights";
import { trackCompanion, trackSearchUrl } from "@/lib/analytics";
import { ANSWERS_HERE, EMPTY_STATE, INTENTS, answer, isReady, nextStep, resultsPath, skip, startState } from "@/lib/companion/scenarios";
import type { CityRefAnswer, CompanionState, Intent, SlotId, SlotValues, Step } from "@/lib/companion/types";
import DestinationsAnswer from "./DestinationsAnswer";
import { airportAnswer, companionLexicon } from "@/lib/companion/places";
import { CONSENT_TEXT, readConsent, writeConsent } from "@/lib/companion/aiConsent";
import { intentWords } from "@/components/companion/CompanionStart";
import StepInput from "@/components/companion/StepInput";
import BudgetAnswer from "@/components/companion/BudgetAnswer";
import { ActivitiesAnswer, PlanAnswer, ServicesAnswer } from "@/components/companion/PlaceAnswers";
import { CurrencyAnswer, SeasonsAnswer, VisaAnswer } from "@/components/companion/InfoAnswers";
import Icon from "@/components/ui/Icon";
import SaveTripCard from "@/components/member/SaveTripCard";
import type { Trip as SavedTrip, TripStep } from "@/lib/memberItems";
import { TRIP_NEEDS, continueAfterFlight, covered, fillFrom, nextAfter, rebase, stateFor, tripFrom, tripWithChoice, type Hint, type Trip, type TripPart } from "@/lib/companion2/trip";
import { finishKey } from "@/lib/statsShared";
import { EMPTY_CONV, answerBooked, dropPastTrip, finish, isConvId, latestActiveConv, listConvs, loadConv, markExit, newId, reopen, saveConv, setSkipped, shouldAskBooked, skippedTools, type Chosen, type Conv, type OwnTool, type Turn } from "@/lib/companion2/conv";
import { toTripContext } from "@/lib/companion2/context";
import { flowOf, fromTrip, type TripKey } from "@/lib/companion2/flows";
import { guidedOrchestrator, llmOrchestrator } from "@/lib/companion2/orchestrator";
import { useMember } from "@/lib/useMember";
import FlightSheet from "./FlightSheet";
import PartnerCards from "./PartnerCards";
import BookedAsk from "./BookedAsk";
import NextForTrip from "./NextForTrip";
import { ResultParamsProvider } from "@/lib/resultParams";
import HotelResultsBody from "@/components/results/HotelResultsBody";
import DiscoverResultsBody from "@/components/results/DiscoverResultsBody";
import ChosenPlace from "./ChosenPlace";
import { entryQuestion, entryState, flightHandoffTool, type Entry, type Tool } from "@/lib/companion2/journey";
import type { Heard } from "@/lib/companion2/read";
import { tripPlaces2 } from "@/lib/companion2/places";
import { ActionBar, NextChips, Sheet, ToolGrid, TOOL_ICON, TripBar, fill, partText, placeOf, toolWord } from "./parts";
import EntryAsk from "./EntryAsk";
import ServiceLinkCard from "./ServiceLinkCard";
import { CardFrame, ExitCapture, FlightHandoff, btnLine, btnSun } from "./LiveCards";
import ComboHotelSection from "@/components/ComboHotelSection";
import { comboHotelHref, comboParams, readCombo } from "@/lib/combo";
import { airportShort, findAirport } from "@/lib/airports";
import { askedStep, editTarget, givenSteps, isFlightPath } from "@/lib/companion2/steps";
import GivenRows from "./GivenRows";
import FlightCards from "./FlightCards";
import ContinueTrip from "./ContinueTrip";

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The address carries only the conversation's id and the v2 switch; the trip stays on this device. */
function writeAddress(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("v", "2");
  url.searchParams.set("c", id);
  url.searchParams.delete("from");
  window.history.replaceState(window.history.state, "", url.toString());
}

/** Synthetic steps for the trip bar's parts, each with the engine state whose checks it uses. */
function partStep(part: TripPart, trip: Trip): { step: Step; state: CompanionState } {
  switch (part) {
    case "place":
      return { step: { slot: "cityRef", input: "ourCity", questionKey: "qPlanCity", skippable: false }, state: startState("plan") };
    case "dates": {
      const s = answer(startState("flights"), "tripRoute", "roundtrip");
      return { step: { slot: "dates", input: "dateRange", questionKey: "qDates", skippable: false }, state: trip.dates ? { ...s, slots: { ...s.slots, dates: trip.dates } } : s };
    }
    case "travelers":
      return { step: { slot: "travelers", input: "travelers", questionKey: "qTravelers", skippable: false }, state: { ...startState("hotels"), slots: trip.travelers ? { travelers: trip.travelers } : {} } };
    case "origin":
      return { step: { slot: "origin", input: "airport", questionKey: "qOrigin", skippable: false }, state: startState("flights") };
    case "budget":
      return { step: { slot: "budget", input: "budget", questionKey: "qBudgetFlights", skippable: false }, state: startState("suggest") };
  }
}

/**
 * «رفيق السفر» v2 (owner 10 Dec): one trip told once, every service filled
 * from it, live answers as cards in the conversation, and the same four
 * actions always at the bottom. Behind ?v=2 until the owner approves it.
 */
export default function Companion2({ locale }: { locale: Locale }) {
  const dict = useDictionary();
  const t = dict.companion2;
  const t1 = dict.companion;
  const words = intentWords(t1);
  const places = tripPlaces2(locale);
  const lex = companionLexicon(locale);

  const [loaded, setLoaded] = useState(false);
  const [id, setId] = useState("");
  const [conv, setConv] = useState<Conv>(EMPTY_CONV);
  // The device's other trips (open ones first, then finished: «رحلاتك مع الرفيق»).
  const [others, setOthers] = useState<{ id: string; conv: Conv }[]>([]);
  // When the page was last seen again (arrival, back, tab shown): «حجزت؟» is asked then.
  const [seenAt, setSeenAt] = useState(0);
  // What he just said he booked: the next steps follow its order.
  const [justBooked, setJustBooked] = useState<Tool | null>(null);
  const [sheet, setSheet] = useState<null | { kind: "part"; part: TripPart } | { kind: "trip" } | { kind: "summary" } | { kind: "new" }>(null);
  const [note, setNote] = useState<null | "none" | "thinking" | "place" | { consent: string }>(null);
  const [text, setText] = useState("");
  const [shared, setShared] = useState(false);
  const turnRefs = useRef(new Map<string, HTMLLIElement>());
  const scrollTo = useRef<string | null>(null);
  const aiCall = useRef<AbortController | null>(null);
  const aiOn = useRef<Promise<boolean> | null>(null);
  // Flights inside the conversation: our results page in a sheet over it (owner 16 Dec).
  const [flightSheet, setFlightSheet] = useState<null | { href: string; title: string; tool: Tool }>(null);
  // An answer reopened with «تعديل» (owner 17 Dec, phase 1): that turn shows it as its card.
  const [editing, setEditing] = useState<null | { k: string; slot: SlotId }>(null);
  const member = useMember();
  const profileFor = useRef<string | null>(null);
  // The one memory of the trip that every layer reads (flows, tools, the AI agent later).
  const ctx = useMemo(() => toTripContext(id, conv), [id, conv]);

  // The traveller's profile (signed in) starts an empty trip: departure, party, currency —
  // shown in the trip bar like anything he told, and changed there (owner 16 Dec).
  useEffect(() => {
    const p = member.profile;
    if (!loaded || !id || !p || profileFor.current === id) return;
    profileFor.current = id;
    if (conv.trip.origin && conv.trip.travelers) return;
    const origin = !conv.trip.origin && p.origin ? airportAnswer(locale)(p.origin, true) : null;
    const travelers =
      !conv.trip.travelers && p.adults
        ? { party: { adults: p.adults, childrenAges: p.childrenAges ?? [], infants: p.infants ?? 0 }, cabin: "economy" as const, rooms: 1 }
        : null;
    if (!origin && !travelers) return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- the profile arrives from the account after the page */
    setConv((c) => {
      const trip: Trip = { ...c.trip };
      if (origin && !trip.origin) trip.origin = p.currency && /^[A-Z]{3}$/.test(p.currency) ? { ...origin, currency: p.currency } : origin;
      if (travelers && !trip.travelers) trip.travelers = travelers;
      return { ...c, trip, turns: c.turns.map((x) => (isReady(x.state) ? x : { ...x, state: fillFrom(x.state, trip, places) })) };
    });
  }, [loaded, id, member.profile, conv.trip.origin, conv.trip.travelers, locale, places]);

  // The trip bar stays under the site's fixed header while the conversation scrolls.
  useEffect(() => {
    const head = document.querySelector<HTMLElement>("body > header");
    const root = document.documentElement;
    const set = () => root.style.setProperty("--c2-top", `${head ? Math.max(0, Math.round(head.getBoundingClientRect().bottom)) : 0}px`);
    set();
    const ro = head ? new ResizeObserver(set) : null;
    if (head) ro?.observe(head);
    window.addEventListener("resize", set);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", set);
    };
  }, []);

  useEffect(() => {
    const now = Date.now();
    const arrived = new URLSearchParams(window.location.search);
    const fromAddress = arrived.get("c");
    const via = arrived.get("from");
    const named = isConvId(fromAddress) ? loadConv(window.localStorage, fromAddress, now) : null;
    // Without an id (a menu link, a new tab): his newest open conversation — never a blank one by itself (owner 16 Dec).
    const active = !named && !isConvId(fromAddress) ? latestActiveConv(window.localStorage, now) : null;
    const kept = named ?? active?.conv ?? null;
    const nextId = named && fromAddress ? fromAddress : active ? active.id : newId();
    const today = todayIso();
    /* eslint-disable react-hooks/set-state-in-effect -- the device's storage is only readable here */
    setId(nextId);
    if (kept) {
      const trip = dropPastTrip(kept.trip, today);
      setConv({ ...kept, trip, turns: trip === kept.trip ? kept.turns : kept.turns.map((x) => ({ ...x, state: rebase(x.state, trip, places) })) });
      // A refresh, a tab the phone reloaded, or the way back from a booking page: he lands
      // where he was — the last service — never at the top of the conversation (owner 17 Dec).
      const last = kept.turns.at(-1);
      if (last) scrollTo.current = last.k;
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    if (kept && (via === "fab" || via === "pill")) trackCompanion("resume", via);
    writeAddress(nextId);
    return () => aiCall.current?.abort();
    // read once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded && id) saveConv(window.localStorage, id, conv, Date.now());
  }, [loaded, id, conv]);

  // The device's other trips, read again whenever the open trip changes (its own is saved first).
  useEffect(() => {
    if (!loaded || !id) return;
    const read = window.setTimeout(() => setOthers(listConvs(window.localStorage, Date.now(), id)), 0);
    return () => window.clearTimeout(read);
  }, [loaded, id]);

  // The open trip as it is now, for the listener below (it is set up once).
  const live = useRef({ id, conv });
  useEffect(() => {
    live.current = { id, conv };
  }, [id, conv]);

  // Back from a booking page (same tab, back button, or the partner's tab closed): look again.
  // Another tab of the same trip may have answered or changed it meanwhile: its saved copy
  // is taken first, so «حجزت؟» is not asked twice and this tab never overwrites that tab's answer.
  useEffect(() => {
    const seen = () => {
      const { id: cid, conv: mine } = live.current;
      const saved = cid ? loadConv(window.localStorage, cid, Date.now()) : null;
      if (saved && JSON.stringify(saved) !== JSON.stringify(mine)) setConv(saved);
      setSeenAt(Date.now());
    };
    const onVisible = () => document.visibilityState === "visible" && seen();
    const first = window.setTimeout(seen, 0);
    window.addEventListener("pageshow", seen);
    window.addEventListener("focus", seen);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("pageshow", seen);
      window.removeEventListener("focus", seen);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // A new turn is brought into view (under the sticky header), once drawn.
  useEffect(() => {
    const k = scrollTo.current;
    if (!k) return;
    scrollTo.current = null;
    turnRefs.current.get(k)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [conv.turns]);

  const done = useMemo(() => conv.turns.filter((x) => isReady(x.state)).map((x) => x.state.intent!).filter(Boolean), [conv.turns]);
  // What this trip has: booked, or opened in this conversation (answered or still asking): not offered again.
  const toolOf = (x: Turn): Tool | null => x.tool ?? x.state.intent ?? x.entry?.e ?? null;
  // …and what he set aside («لا أحتاجها»).
  const had = [...conv.booked, ...skippedTools(conv), ...conv.turns.map(toolOf).filter((x): x is Tool => x !== null)];
  const lastTurn = conv.turns.at(-1);
  const lastTool = justBooked ?? (lastTurn ? toolOf(lastTurn) : null);
  const next = conv.trip.city || conv.trip.country ? nextAfter(conv.trip, had, lastTool, places) : [];
  const askBooked = loaded && seenAt > 0 && conv.finished === undefined && shouldAskBooked(conv, seenAt, todayIso());
  // «التالي لرحلتك» under the last service once it has its answer (not while it still asks, nor while «حجزت؟» waits).
  const showNext = Boolean(lastTurn && conv.finished === undefined && !askBooked && (lastTurn.tool || isReady(lastTurn.state)));

  /** Starts services for the trip (a tap, a chip, or what a message asked for). */
  const start = useCallback(
    (intents: Intent[], trip: Trip, u?: string, hint: Hint = {}) => {
      const turns: Turn[] = intents.map((i, n) => ({ k: newId(8), ...(u && n === 0 ? { u } : {}), state: stateFor(i, trip, places, hint) }));
      intents.forEach((i) => trackCompanion("start", i));
      if (turns[0]) scrollTo.current = turns[0].k;
      setConv((c) => ({ ...c, trip, turns: [...c.turns, ...turns] }));
      setNote(null);
    },
    [places],
  );

  /** A booking that starts with the forms' first choices; done at once when they are given (a chosen city). */
  const entryTurn = useCallback(
    (e: Entry, a: string[], trip: Trip): Turn => ({
      k: newId(8),
      entry: { e, a },
      state: entryQuestion(e, a) ? EMPTY_STATE : fillFrom(entryState(e, a), trip, places),
    }),
    [places],
  );

  /** A tap on a service: bookings ask the forms' first choices; eSIM, car hire, destinations are the conversation's own. */
  const pick = (tool: Tool) => {
    setJustBooked(null);
    // A service started from a finished trip's summary opens the trip again first.
    if (conv.finished !== undefined) setConv((c) => reopen(c));
    if (tool === "flights" || tool === "hotels" || tool === "combo" || tool === "esim" || tool === "car" || tool === "destinations") {
      const turn: Turn = tool === "esim" || tool === "car" || tool === "destinations" ? { k: newId(8), state: EMPTY_STATE, tool } : entryTurn(tool, [], conv.trip);
      trackCompanion("start", tool);
      scrollTo.current = turn.k;
      setConv((c) => ({ ...c, turns: [...c.turns, turn] }));
      setNote(null);
      return;
    }
    start([tool], conv.trip);
  };

  /** One first choice answered; the last one starts the engine's questions in the same card. */
  const onEntry = (k: string) => (value: string) =>
    setConv((c) => ({
      ...c,
      turns: c.turns.map((x) => {
        if (x.k !== k || !x.entry) return x;
        const a = [...x.entry.a, value];
        trackCompanion("step", `${x.entry.e}:entry`);
        return { ...x, entry: { e: x.entry.e, a }, state: entryQuestion(x.entry.e, a) ? x.state : fillFrom(entryState(x.entry.e, a), c.trip, places) };
      }),
    }));

  /** A destination chosen from a suggestion list: the trip goes there (when it is one of our cities). */
  const onChoose = (k: string) => (p: Chosen) => {
    trackCompanion("step", "suggest:choose");
    setConv((c) => {
      const trip = tripWithChoice(c.trip, p, places);
      return { ...c, trip, turns: c.turns.map((x) => (x.k === k ? { ...x, chosen: p } : isReady(x.state) ? x : { ...x, state: fillFrom(x.state, trip, places) })) };
    });
    // «حجز طيران» → «اقترح لي» (owner 17 Dec): the destination tapped shows its flights at once.
    const from = conv.turns.find((x) => x.k === k);
    if (from && isFlightPath(from.state) && from.state.intent === "suggest") return onChosenGo(k)("flights", p);
    // The choice is shown over the list: brought into view once drawn.
    window.setTimeout(() => document.querySelector(`[data-c2-chosen-of="${k}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  /** From a chosen destination: its flights (and hotel, when he asked for both) or its hotels, as the forms start them. */
  const onChosenGo = (k: string) => (kind: "flights" | "hotels", chosenNow?: Chosen) => {
    const found = conv.turns.find((x) => x.k === k);
    const from = found && chosenNow ? { ...found, chosen: chosenNow } : found;
    if (!from?.chosen) return;
    let turn: Turn;
    if (kind === "hotels") turn = entryTurn("hotels", ["city"], conv.trip);
    else {
      const e: Entry = from.state.slots.suggestWith === "combo" ? "combo" : "flights";
      const a = [from.state.slots.tripRoute === "oneway" ? "oneway" : "roundtrip", "known"];
      // The fare he saw was to this airport: the search goes there, not to the city's main one.
      let s = fillFrom(answer(entryState(e, a), "destination", { code: from.chosen.airport, label: from.chosen.label }), conv.trip, places);
      // Owner 17 Dec: a destination tapped in the suggestions shows its flights straight away —
      // what he told the suggestion (from, days, party, budget) is this search's, nothing asked again.
      const src = from.state.slots;
      if (src.origin && !s.slots.origin) s = answer(s, "origin", src.origin);
      if (src.dates && !s.slots.dates) s = answer(s, "dates", a[0] === "oneway" ? { depart: src.dates.depart, ret: "" } : src.dates);
      if (src.travelers && !s.slots.travelers) s = answer(s, "travelers", src.travelers);
      if (e === "flights") {
        s = src.budget ? answer(s, "budget", src.budget) : skip(s, "budget");
        s = answer(s, "flightPrefs", { directOnly: src.suggestPrefs?.directOnly ?? false, baggageIncluded: false, depSlots: [] });
      }
      turn = { k: newId(8), entry: { e, a }, state: s };
    }
    trackCompanion("start", turn.entry?.e ?? kind);
    scrollTo.current = turn.k;
    setConv((c) => ({ ...c, turns: [...c.turns, turn] }));
  };

  /** A city picked while browsing «الوجهات» becomes the trip's destination; the next steps follow it. */
  const onMakeTrip = (city: CityRefAnswer) => {
    trackCompanion("step", "destinations:trip");
    setJustBooked(null);
    setConv((c) => {
      const trip: Trip = { ...c.trip, city };
      delete trip.country;
      return { ...c, trip, turns: c.turns.map((x) => (isReady(x.state) ? x : { ...x, state: fillFrom(x.state, trip, places) })) };
    });
  };

  /** He left for a page of ours or a partner's: remembered to ask «حجزت؟» on his return. */
  const onExit = (i: Tool, label: string, href: string) => {
    trackCompanion("handoff", i);
    const ours = href.startsWith("/");
    if (ours) trackSearchUrl(href);
    setConv((c) => {
      // Kept for the summary: our own pages can be opened again until the trip's first day.
      const h = ours ? href : undefined;
      const picks = INTENTS.includes(i as Intent) ? [...c.picks.filter((p) => !(p.i === i && p.h === h)), { i: i as Intent, ...(h ? { h } : {}), ...(c.trip.dates?.depart ? { d: c.trip.dates.depart } : {}) }] : c.picks;
      return markExit({ ...c, picks }, { i, at: Date.now(), label, h: href });
    });
  };

  /** A message's meaning applied: services opened, or the place taken in. */
  const apply = (h: Heard, u: string) => {
    if (h.intents.length) return start(h.intents, h.trip, u, { month: h.month });
    if (placeOf(h.trip) !== placeOf(conv.trip) || h.trip !== conv.trip) {
      setConv((c) => ({ ...c, trip: h.trip, turns: c.turns.map((x) => (isReady(x.state) ? x : { ...x, state: fillFrom(x.state, h.trip, places) })) }));
      setNote("place");
      return;
    }
    setNote("none");
  };

  const aiAvailable = () =>
    (aiOn.current ??= fetch("/api/ai/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ai?: boolean } | null) => j?.ai === true)
      .catch(() => false));

  /** The AI engine (behind consent and caps): the same answer shape as the device's reading. */
  const askAgent = (u: string) => {
    aiCall.current?.abort();
    const ctl = new AbortController();
    aiCall.current = ctl;
    setNote("thinking");
    const timer = setTimeout(() => ctl.abort(), 25_000);
    void llmOrchestrator
      .hear({ text: u, trip: conv.trip, ctx, locale }, { lex, places, airport: airportAnswer(locale), signal: ctl.signal })
      .then((r) => {
        if (aiCall.current !== ctl) return;
        trackCompanion("ai", r.kind === "heard" ? "read" : r.reason);
        if (r.kind !== "heard") return setNote("none");
        apply(r.heard, u);
      })
      .finally(() => clearTimeout(timer));
  };

  const send = async (raw: string) => {
    const u = raw.replace(/\s+/g, " ").trim().slice(0, 500);
    if (u.length < 2) return;
    setText("");
    // The guided engine first: read on the device, no network.
    const local = await guidedOrchestrator.hear({ text: u, trip: conv.trip, ctx, locale }, { lex, places, airport: airportAnswer(locale) });
    if (local.kind === "heard") return apply(local.heard, u);
    const consent = readConsent(CONSENT_TEXT);
    if (consent === "no") return setNote("none");
    setNote("thinking");
    void aiAvailable().then((on) => {
      if (!on) {
        trackCompanion("ai", "off");
        return setNote("none");
      }
      if (consent === "yes") askAgent(u);
      else setNote({ consent: u });
    });
  };

  /** An answer given inside a turn: checked by the engine, then taught to the trip and to the turns still asking. */
  const onAnswer = (k: string) => <K extends SlotId>(slot: K, value: SlotValues[K]) => {
    // An answer given on a reopened step closes it: the service goes on from there.
    setEditing((e) => (e?.k === k ? null : e));
    setConv((c) => {
      const turn = c.turns.find((x) => x.k === k);
      if (!turn) return c;
      const answered = answer(turn.state, slot, value);
      const trip = tripFrom(c.trip, answered, places);
      trackCompanion("step", `${answered.intent}:${slot}`);
      return {
        ...c,
        trip,
        // The answered turn too goes through the filling again: optional steps are never stopped on.
        turns: c.turns.map((x) => (x.k === k ? { ...x, state: fillFrom(answered, trip, places) } : isReady(x.state) ? x : { ...x, state: fillFrom(x.state, trip, places) })),
      };
    });
  };

  const onSkip = (k: string) => (slot: SlotId) => {
    setEditing((e) => (e?.k === k ? null : e));
    setConv((c) => ({ ...c, turns: c.turns.map((x) => (x.k === k ? { ...x, state: fillFrom(skip(x.state, slot), c.trip, places) } : x)) }));
  };

  /** «تعديل» on an answer: that step is asked again in the same card, the others stay. */
  const onEditSlot = (k: string) => (slot: SlotId | null) => {
    const turn = conv.turns.find((x) => x.k === k);
    setEditing(slot && turn ? { k, slot: editTarget(turn.state, slot) } : null);
  };

  /** «تعديل» on «عندي وجهة / اقترح لي»: the way is asked again; the route stays chosen. */
  const onEntryMode = (k: string) => () => {
    setEditing(null);
    setConv((c) => ({ ...c, turns: c.turns.map((x) => (x.k === k && x.entry ? { ...x, entry: { e: x.entry.e, a: x.entry.a.slice(0, 1) }, state: EMPTY_STATE, chosen: undefined } : x)) }));
  };

  /** The bar's edit: the trip changes, and every service with it. */
  const editTrip = <K extends SlotId>(part: TripPart, slot: K, value: SlotValues[K]) => {
    setConv((c) => {
      const trip: Trip = { ...c.trip };
      if (part === "place") {
        trip.city = value as SlotValues["cityRef"];
        delete trip.country;
      } else if (part === "dates") trip.dates = value as SlotValues["dates"];
      else if (part === "travelers") trip.travelers = value as SlotValues["travelers"];
      else if (part === "origin") trip.origin = value as SlotValues["origin"];
      else if (part === "budget") trip.budget = value as SlotValues["budget"];
      // A new budget moves only the services made with it («غيّر الميزانية»): nothing else is rebuilt.
      const moved = (x: Turn): CompanionState =>
        part !== "budget" ? rebase(x.state, trip, places) : x.state.intent === "suggest" || x.state.intent === "suggestHotel" ? answer(x.state, "budget", value as SlotValues["budget"]) : x.state;
      return { ...c, trip, turns: c.turns.map((x) => ({ ...x, state: moved(x) })) };
    });
    setSheet(null);
    setNote(null);
  };


  const back = () => {
    if (note) return setNote(null);
    setConv((c) => ({ ...c, turns: c.turns.slice(0, -1) }));
  };

  const newTrip = () => {
    // This one stays on the device (offered to continue) and, signed in, in «رحلاتي».
    syncTrip();
    const nid = newId();
    setJustBooked(null);
    setId(nid);
    setConv(EMPTY_CONV);
    setNote(null);
    setSheet(null);
    writeAddress(nid);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resume = (o: { id: string; conv: Conv }) => {
    trackCompanion("resume", "welcome");
    setJustBooked(null);
    setId(o.id);
    setConv({ ...o.conv, trip: dropPastTrip(o.conv.trip, todayIso()) });
    writeAddress(o.id);
  };

  const share = async () => {
    const lines = [fill(t.tripTitle, { place: placeOf(conv.trip) }), partText("dates", conv.trip, locale, t), partText("travelers", conv.trip, locale, t)].filter(Boolean);
    const url = `${window.location.origin}/${locale}/companion?v=2`;
    const body = `${lines.join(" · ")}\n${url}`;
    try {
      if (navigator.share) await navigator.share({ title: t.title, text: body });
      else {
        await navigator.clipboard.writeText(body);
        setShared(true);
      }
    } catch {
      // He closed the share sheet.
    }
  };

  // —— what a trip still needs, for the summary ——————————————————————————
  // Each need: opened at a partner or on our results, answered here in the conversation, still asking, or not started.
  const serves = (need: Intent, i: Intent | null) =>
    i === need || (need === "flights" && i === "combo") || (need === "hotels" && (i === "combo" || i === "hotel" || i === "suggestHotel"));
  const bookedSet = covered(conv.booked);
  const needs = TRIP_NEEDS.map((i) => {
    const pickHere = conv.picks.filter((p) => serves(i, p.i)).at(-1);
    // A service still at its first choice (route, kind of hotel) is already asking.
    const turn = conv.turns.filter((x) => serves(i, x.state.intent ?? x.entry?.e ?? null)).at(-1);
    const answered = turn && isReady(turn.state);
    const skippedHere = skippedTools(conv).includes(i);
    const status: "booked" | "opened" | "answered" | "asking" | "skipped" | "todo" = bookedSet.has(i) ? "booked" : pickHere ? "opened" : answered ? "answered" : turn ? "asking" : skippedHere ? "skipped" : "todo";
    const live = pickHere?.h && (!pickHere.d || pickHere.d >= todayIso()) ? pickHere.h : null;
    return { i, status, href: live, turn: turn?.k ?? null };
  });
  // Set aside («لا أحتاجها») counts as settled.
  const readyCount = needs.filter((n) => n.status === "booked" || n.status === "opened" || n.status === "answered" || n.status === "skipped").length;

  /** «انتهيت»: the trip is closed and its summary opens; the conversation stays to read. */
  const onFinish = () => {
    trackCompanion("finish", finishKey(readyCount));
    syncTrip();
    setConv((c) => finish(c, Date.now()));
    setSheet({ kind: "summary" });
  };
  const goTo = (k: string) => {
    setSheet(null);
    turnRefs.current.get(k)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // «احفظ في رحلتي»: the account's own saved trip (sign-in inside the card), once the trip has a way there.
  const arrival = conv.trip.city ? places.airportOfCity(conv.trip.city) : null;
  const names = conv.trip.city ? places.hotelCity(conv.trip.city).cityEntry : null;
  const stepOf: Partial<Record<Intent, TripStep>> = { hotels: "hotel", combo: "hotel", hotel: "hotel", services: "services", plan: "plan", visa: "visa" };
  const saved: SavedTrip | null =
    conv.trip.origin && arrival && conv.trip.dates?.depart && arrival.code !== conv.trip.origin.code
      ? {
          origin: conv.trip.origin.code,
          destination: arrival.code,
          depart: conv.trip.dates.depart,
          back: conv.trip.dates.ret || undefined,
          code: conv.trip.city?.country,
          slug: conv.trip.city?.slug,
          cityAr: names?.nameAr,
          cityEn: names?.nameEn,
          adults: Math.max(1, conv.trip.travelers?.party.adults ?? 1),
          childrenAges: conv.trip.travelers?.party.childrenAges ?? [],
          infants: conv.trip.travelers?.party.infants ?? 0,
          booked: false,
          done: [...new Set([...done, ...conv.picks.map((x) => x.i)].map((i) => stepOf[i]).filter((x): x is TripStep => Boolean(x)))],
        }
      : null;
  /**
   * «رحلاتي» in his account (signed in): the trip is kept there when he
   * finishes it, starts a new one, or says he booked (owner 16 Dec) — the
   * account's own saved trip, the same one «احفظ في رحلتي» keeps.
   */
  const syncTrip = (c: Conv = conv) => {
    if (!member.signedIn || !saved) return;
    const flightBooked = c.booked.includes("flights") || c.booked.includes("combo");
    void member.saveTrip({ ...saved, booked: flightBooked });
  };
  const place = placeOf(conv.trip);
  const empty = !conv.turns.length && !place;

  // What the companion says back to a message: drawn under the welcome or at the end of the conversation.
  const noteBody = note && (
    <>
      {note === "thinking" && <p className="w-fit rounded-2xl bg-white px-3.5 py-2 text-[13.5px] font-semibold text-navy-600 ring-1 ring-mist-200">{t.thinking}</p>}
      {note === "none" && <p className="max-w-[34rem] rounded-2xl rounded-ss-md bg-white px-3.5 py-2.5 text-[14px] text-navy-800 ring-1 ring-mist-200" data-companion-typed="none">{t.notUnderstood}</p>}
      {note === "place" && <p className="max-w-[34rem] rounded-2xl rounded-ss-md bg-white px-3.5 py-2.5 text-[14px] font-semibold text-navy-900 ring-1 ring-mist-200">{fill(t.placeHeard, { place })}</p>}
      {typeof note === "object" && (
        <div className="max-w-[34rem] rounded-2xl bg-white p-3.5 ring-1 ring-sun-300" data-companion-consent="text">
          <p className="font-display text-[15px] font-extrabold text-navy-900">{t1.aiConsentTitle}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-navy-700">
            {t1.aiConsentBody}{" "}
            <Link href={`/${locale}/privacy#ai`} className="font-semibold text-sea-600 underline">
              {dict.legal.privacyAiTitle}
            </Link>
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" className={btnSun} data-consent="yes" onClick={() => (writeConsent(CONSENT_TEXT, "yes"), askAgent(note.consent))}>
              {t1.aiConsentYes}
            </button>
            <button type="button" className={btnLine} data-consent="no" onClick={() => (writeConsent(CONSENT_TEXT, "no"), setNote("none"))}>
              {t1.aiConsentNo}
            </button>
          </div>
        </div>
      )}
    </>
  );

  if (!loaded) return <div className="h-[60svh] animate-pulse rounded-3xl bg-white/60" aria-busy="true" />;

  const summaryList = (
    <ul className="divide-y divide-mist-200 rounded-2xl bg-white ring-1 ring-mist-200" data-c2-summary>
      {needs.map((n) => (
        <li key={n.i} className="flex items-center gap-3 px-3.5 py-2.5" data-summary-need={n.i} data-status={n.status}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-700">
            <Icon name={TOOL_ICON[n.i]} className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1 text-[14px] font-bold text-navy-900">{words[n.i][0]}</span>
          {n.status === "booked" ? (
            <span className="rounded-xl bg-emerald-600 px-3 py-2 text-[13px] font-bold text-white" data-summary-booked>
              {t.stBooked}
            </span>
          ) : n.status === "skipped" ? (
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-xl bg-mist-100 px-3 py-2 text-[13px] font-semibold text-navy-600" data-summary-skipped>
                {t.stSkipped}
              </span>
              <button type="button" onClick={() => setConv((c) => setSkipped(c, n.i, false))} className="min-h-[40px] rounded-xl px-2.5 text-[13px] font-semibold text-sea-700 hover:bg-mist-100" data-summary-restore={n.i}>
                {t.restore}
              </button>
            </span>
          ) : n.status === "todo" ? (
            <span className="flex shrink-0 items-center gap-1.5">
              {conv.finished === undefined && (
                <button type="button" onClick={() => setConv((c) => setSkipped(c, n.i, true))} className="min-h-[40px] rounded-xl px-2.5 text-[12.5px] font-semibold text-navy-500 hover:bg-mist-100" data-summary-skip={n.i}>
                  {t.notNeeded}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  pick(n.i);
                }}
                className="min-h-[40px] rounded-xl px-3 text-[13px] font-semibold text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50"
                data-summary-start={n.i}
              >
                {t.stTodo}
              </button>
            </span>
          ) : n.href ? (
            <Link href={n.href} className="min-h-[40px] content-center rounded-xl bg-emerald-50 px-3 text-[13px] font-bold text-emerald-800 ring-1 ring-emerald-200" data-summary-open>
              {t.stOpened} · {t.open}
            </Link>
          ) : n.turn ? (
            <button
              type="button"
              onClick={() => goTo(n.turn!)}
              className={`min-h-[40px] rounded-xl px-3 text-[13px] font-bold ring-1 ${n.status === "asking" ? "bg-sun-50 text-sun-800 ring-sun-300" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}`}
              data-summary-go={n.i}
            >
              {n.status === "asking" ? t.stAsking : n.status === "opened" ? t.stOpened : t.stAnswered}
            </button>
          ) : (
            <span className="rounded-xl bg-emerald-50 px-3 py-2 text-[13px] font-bold text-emerald-800 ring-1 ring-emerald-200">{t.stOpened}</span>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6" data-c2>
      {/* clip, not hidden: hidden makes this box the scroller of the sticky head and dock, so they never stuck to the screen (and in the app the dock rose over the last question). */}
      <div className="min-w-0 overflow-clip rounded-3xl bg-mist-50 shadow-[0_18px_50px_-30px_rgba(4,24,47,0.6)] ring-1 ring-mist-200">
        {/* —— header: the trip's name and its parts (sticky under the site header) —— */}
        {/* Scrolls away with the page: the site header is fixed over the top of the screen. */}
        <div className="bg-navy-900 text-white" data-c2-head>
          <div className="flex items-center gap-2 px-4 pt-3">
            <Icon name="compass" className="h-5 w-5 text-sun-300" />
            <h2 className="min-w-0 flex-1 truncate font-display text-[17px] font-extrabold" data-c2-title>
              {place ? fill(t.tripTitle, { place }) : t.title}
            </h2>
          </div>
        </div>
        {/* The trip bar stays in view under the site header (owner 16 Dec): place, dates, party, ✓ booked, «ملخص رحلتك». */}
        {/* Owner 17 Dec: from the first thing told — destination · dates · travellers · ✓ booked · «ملخص رحلتي» · «انتهيت». */}
        {(!empty || Object.keys(conv.trip).length > 0) && (
          <div className="sticky z-30 bg-navy-900 text-white shadow-[0_8px_18px_-14px_rgba(4,24,47,0.8)]" style={{ top: "var(--c2-top, 0px)" }} data-c2-sticky>
            <TripBar
              trip={conv.trip}
              locale={locale}
              booked={conv.booked}
              onEdit={(p) => conv.finished === undefined && setSheet({ kind: "part", part: p })}
              onSummary={conv.turns.length || place ? () => setSheet({ kind: "summary" }) : undefined}
              summaryBadge={readyCount ? `${readyCount}` : ""}
              onFinish={conv.turns.length && conv.finished === undefined ? onFinish : undefined}
            />
          </div>
        )}

        {/* —— welcome ——————————————————————————————————————————————————— */}
        {empty && (
          <div className="space-y-4 p-3.5" data-c2-welcome>
            <div className="rounded-2xl bg-gradient-to-br from-navy-800 to-navy-950 p-4 text-white">
              <h3 className="font-display text-[22px] font-extrabold leading-tight">{t.welcome}</h3>
              <p className="mt-1 text-[13.5px] text-navy-100">{t.welcomeSub}</p>
              <button type="button" onClick={() => pick("suggest")} className={`${btnSun} mt-3 gap-1.5`} data-intent-main="suggest">
                <Icon name="compass" className="h-4 w-4" />
                {words.suggest[0]}
              </button>
            </div>
            {others
              .filter((o) => o.conv.finished === undefined)
              .slice(0, 3)
              .map((o) => (
                <button key={o.id} type="button" onClick={() => resume(o)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-start ring-1 ring-mist-200 hover:ring-navy-300" data-c2-resume={o.id}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sun-100 text-sun-700">
                    <Icon name="luggage" className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold text-navy-900">{fill(t.continueTrip, { place: placeOf(o.conv.trip) })}</span>
                    <span className="block truncate text-[12px] text-navy-500">{[partText("dates", o.conv.trip, locale, t), partText("travelers", o.conv.trip, locale, t)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`${btnLine} min-h-[40px] px-3 text-[13px]`}>{t.continueBtn}</span>
                </button>
              ))}
            {others.some((o) => o.conv.finished !== undefined) && (
              <div data-c2-finished-trips>
                <p className="mb-1.5 px-1 font-display text-[13.5px] font-extrabold text-navy-800">{t.yourTrips}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {others
                    .filter((o) => o.conv.finished !== undefined)
                    .slice(0, 5)
                    .map((o) => (
                      <li key={o.id}>
                        <button type="button" onClick={() => resume(o)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-3 text-[13px] font-semibold text-navy-800 ring-1 ring-mist-200 hover:ring-navy-300" data-c2-finished-trip={o.id}>
                          ✓ {placeOf(o.conv.trip)}
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {note && (
              <div aria-live="polite" data-c2-note={typeof note === "string" ? note : "consent"}>
                {noteBody}
              </div>
            )}
            <ToolGrid onPick={pick} />
          </div>
        )}

        {/* —— the conversation ——————————————————————————————————————————— */}
        {!empty && (
          <ol className="space-y-4 p-3.5" data-c2-thread inert={conv.finished !== undefined /* kept to read until «أعد فتح الرحلة» */}>
            {place && !conv.turns.length && (
              <li className="space-y-3">
                <p className="max-w-[34rem] rounded-2xl rounded-ss-md bg-white px-3.5 py-2.5 text-[14.5px] font-semibold text-navy-900 ring-1 ring-mist-200">{fill(t.placeHeard, { place })}</p>
                <ToolGrid onPick={pick} compact />
              </li>
            )}
            {conv.turns.map((turn) => (
              <li
                key={turn.k}
                ref={(el) => {
                  if (el) turnRefs.current.set(turn.k, el);
                  else turnRefs.current.delete(turn.k);
                }}
                className="scroll-mt-32 space-y-2.5"
                data-c2-turn={turn.state.intent ?? turn.tool ?? turn.entry?.e ?? ""}
                data-ready={isReady(turn.state) ? "1" : "0"}
              >
                {turn.u && <p className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-se-md bg-navy-800 px-3.5 py-2 text-[14px] text-white">{turn.u}</p>}
                <TurnView turn={turn} trip={conv.trip} locale={locale} onEditTrip={() => setSheet({ kind: "trip" })} onMakeTripCity={onMakeTrip} onFlightsHere={(href, title, tool) => setFlightSheet({ href, title, tool })} onEntry={onEntry(turn.k)} onOwnOpen={(tool, href) => onExit(tool, toolWord(tool, dict), href)} onExitTo={onExit} onMakeTrip={onMakeTrip} onChoose={onChoose(turn.k)} onChosenGo={onChosenGo(turn.k)} onChangeBudget={() => setSheet({ kind: "part", part: "budget" })} onAnswer={onAnswer(turn.k)} onSkip={onSkip(turn.k)} onSearch={(s) => start([s.intent!], tripFrom(conv.trip, s, places))} onStyle={(v) => setConv((c) => ({ ...c, turns: c.turns.map((x) => (x.k === turn.k ? { ...x, state: answer(x.state, "style", v) } : x)) }))} editingSlot={editing?.k === turn.k ? editing.slot : null} onEditSlot={onEditSlot(turn.k)} onEntryMode={onEntryMode(turn.k)} />
              </li>
            ))}
            {askBooked && conv.exit && (
              <li aria-live="polite" data-c2-booked-turn>
                <BookedAsk
                  exit={conv.exit}
                  onYes={() => {
                    trackCompanion("booked", `yes:${conv.exit!.i}`);
                    setJustBooked(conv.exit!.i);
                    const after = answerBooked(conv, true);
                    syncTrip(after);
                    setConv((c) => answerBooked(c, true));
                  }}
                  onNotYet={() => {
                    trackCompanion("booked", `notyet:${conv.exit!.i}`);
                    setConv((c) => answerBooked(c, false));
                  }}
                />
              </li>
            )}
            {(showNext || justBooked) && conv.finished === undefined && (
              <li>
                {lastTool === "flights" ? (
                  <ContinueTrip place={place} tools={continueAfterFlight(conv.trip, had, places)} onPick={pick} onFinish={onFinish} />
                ) : (
                  <NextForTrip tools={next} onPick={pick} onFinish={onFinish} />
                )}
              </li>
            )}
            {conv.finished !== undefined && (
              <li className="rounded-2xl bg-navy-50 p-3.5 text-[14px] font-semibold text-navy-800 ring-1 ring-navy-100" data-c2-finished>
                {t.finishedNote}
              </li>
            )}
            {note && (
              <li aria-live="polite" data-c2-note={typeof note === "string" ? note : "consent"}>
                {noteBody}
              </li>
            )}
          </ol>
        )}

        {/* —— the box, the next steps over it, the four actions under it (always here) —— */}
        <div className="sit-on-tabbar sticky bottom-0 z-20 border-t border-mist-200 bg-mist-50/95 backdrop-blur" data-c2-dock>
          {conv.finished !== undefined ? (
            <div className="px-3 py-2">
              <button type="button" className={`${btnSun} w-full`} onClick={() => setConv((c) => reopen(c))} data-c2-reopen>
                {t.reopen}
              </button>
            </div>
          ) : (
          <>
          <NextChips tools={showNext || justBooked ? [] : next.slice(0, 4)} examples={place ? [] : t.examples} onPick={pick} onExample={send} />
          <form
            className="flex gap-2 px-3 py-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <label htmlFor="c2-box" className="sr-only">
              {t.placeholder}
            </label>
            <input
              id="c2-box"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              autoComplete="off"
              enterKeyHint="send"
              placeholder={empty ? t.placeholder : t.composer}
              className="min-h-[46px] min-w-0 flex-1 rounded-xl bg-white px-3.5 text-[16px] text-navy-900 ring-1 ring-navy-200 placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-sun-400"
              data-c2-box
            />
            <button type="submit" aria-label={t.send} className="grid min-h-[46px] w-12 shrink-0 place-items-center rounded-xl bg-sun-400 text-navy-990 hover:bg-sun-300 disabled:opacity-40" disabled={text.trim().length < 2} data-c2-send>
              <span aria-hidden className="text-[18px] font-black leading-none">{locale === "ar" ? "←" : "→"}</span>
            </button>
          </form>
          </>
          )}
          <ActionBar
            canBack={conv.finished === undefined && (conv.turns.length > 0 || note !== null)}
            canEdit={conv.finished === undefined}
            onBack={back}
            onEdit={() => setSheet({ kind: "trip" })}
            onSummary={() => setSheet({ kind: "summary" })}
            onNew={() => (conv.turns.length || place ? setSheet({ kind: "new" }) : newTrip())}
            onFinish={conv.turns.length && conv.finished === undefined ? onFinish : undefined}
            summaryBadge={readyCount ? `${readyCount}` : ""}
          />
        </div>
      </div>

      {/* —— computer: the summary stays beside the conversation —— */}
      <aside className="hidden lg:block" data-c2-side>
        <div className="sticky top-24 space-y-3">
          <p className="font-display text-[16px] font-extrabold text-navy-900">{t.summaryTitle}</p>
          <p className="text-[13px] text-navy-500">{fill(t.summaryProgress, { done: readyCount, all: needs.length })}</p>
          {summaryList}
        </div>
      </aside>

      {/* —— sheets ———————————————————————————————————————————————————————— */}
      {sheet?.kind === "trip" && (
        <Sheet title={t.editTripTitle} onClose={() => setSheet(null)}>
          <ul className="space-y-2">
            {(["place", "dates", "travelers", "origin", "budget"] as TripPart[]).map((p) => (
              <li key={p}>
                <button type="button" onClick={() => setSheet({ kind: "part", part: p })} className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-white px-3.5 text-start ring-1 ring-mist-200 hover:ring-navy-300" data-c2-edit={p}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] text-navy-500">{({ place: t.partPlace, dates: t.partDates, travelers: t.partTravelers, origin: t.partOrigin, budget: t.partBudget } as const)[p]}</span>
                    <span className="block truncate text-[14.5px] font-bold text-navy-900">{partText(p, conv.trip, locale, t) || "—"}</span>
                  </span>
                  <span className="text-[13px] font-semibold text-sea-600">{t.change}</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {sheet?.kind === "part" &&
        (() => {
          const { step, state } = partStep(sheet.part, conv.trip);
          return (
            <Sheet title={t1[step.questionKey as keyof typeof t1] as string} onClose={() => setSheet(null)}>
              <StepInput step={step} state={state} locale={locale} onAnswer={(slot, value) => editTrip(sheet.part, slot, value)} onSkip={() => setSheet(null)} />
            </Sheet>
          );
        })()}
      {sheet?.kind === "summary" && (
        <Sheet title={t.summaryTitle} onClose={() => setSheet(null)}>
          <div className="mb-3 rounded-2xl bg-navy-900 p-3.5 text-white">
            <p className="font-display text-[17px] font-extrabold">{place ? fill(t.tripTitle, { place }) : t.tripTitleNone}</p>
            <p className="text-[12.5px] text-navy-100">{[partText("dates", conv.trip, locale, t), partText("travelers", conv.trip, locale, t), partText("origin", conv.trip, locale, t)].filter(Boolean).join(" · ")}</p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-sun-400" style={{ width: `${Math.round((readyCount / needs.length) * 100)}%` }} />
            </div>
            <p className="mt-1 text-[12px] text-sun-200">{fill(t.summaryProgress, { done: readyCount, all: needs.length })}</p>
          </div>
          {summaryList}
          <p className="mt-3 text-[12px] leading-relaxed text-navy-500">{t.summaryNote}</p>
          {saved && member.signedIn && <p className="mt-3 text-[12.5px] font-semibold text-emerald-700" data-c2-synced>✓ {t.syncedTrip}</p>}
          {saved && (
            <div className="mt-3" data-c2-save>
              <SaveTripCard locale={locale} trip={saved} cityName={place} />
            </div>
          )}
          {place && (
            <button type="button" onClick={share} className={`${btnLine} mt-3 w-full`} data-c2-share>
              {shared ? t.copied : t.share}
            </button>
          )}
        </Sheet>
      )}
      {flightSheet && (
        <FlightSheet
          href={flightSheet.href}
          title={flightSheet.title}
          onClose={() => setFlightSheet(null)}
          onOut={(label, href) => onExit(flightSheet.tool, label || flightSheet.title, href)}
        />
      )}
      {sheet?.kind === "new" && (
        <Sheet title={t.newTrip} onClose={() => setSheet(null)}>
          <p className="text-[14px] text-navy-700">{t.newTripAsk}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btnSun} onClick={newTrip} data-c2-new-yes>
              {t.newTripYes}
            </button>
            <button type="button" className={btnLine} onClick={() => setSheet(null)}>
              {t.cancel}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** One service in the conversation: what it still needs from him, or its answer as a card. */
function TurnView({
  turn,
  trip,
  locale,
  onEditTrip,
  onMakeTripCity,
  onFlightsHere,
  onEntry,
  onOwnOpen,
  onExitTo,
  onMakeTrip,
  onChoose,
  onChosenGo,
  onChangeBudget,
  onAnswer,
  onSkip,
  onSearch,
  onStyle,
  editingSlot,
  onEditSlot,
  onEntryMode,
}: {
  editingSlot: SlotId | null;
  onEditSlot: (slot: SlotId | null) => void;
  onEntryMode: () => void;
  turn: Turn;
  trip: Trip;
  locale: Locale;
  onEditTrip: () => void;
  onMakeTripCity: (city: CityRefAnswer) => void;
  onFlightsHere: (href: string, title: string, tool: Tool) => void;
  onEntry: (value: string) => void;
  onOwnOpen: (tool: OwnTool, href: string) => void;
  onExitTo: (i: Tool, label: string, href: string) => void;
  onMakeTrip: (city: CityRefAnswer) => void;
  onChoose: (p: Chosen) => void;
  onChosenGo: (kind: "flights" | "hotels") => void;
  onChangeBudget: () => void;
  onAnswer: <K extends SlotId>(slot: K, value: SlotValues[K]) => void;
  onSkip: (slot: SlotId) => void;
  onSearch: (s: CompanionState) => void;
  onStyle: (v: SlotValues["style"]) => void;
}) {
  const dict = useDictionary();
  const t = dict.companion2;
  const t1 = dict.companion;
  const s = turn.state;
  const places = tripPlaces2(locale);
  if (turn.tool === "destinations") return <DestinationsAnswer locale={locale} onMakeTrip={onMakeTrip} />;
  if (turn.tool) {
    // eSIM, car hire (+ luggage, compensation): the partners in the conversation, unpriced and said so (owner 16 Dec).
    const own = turn.tool;
    const flow = flowOf(own);
    if (!flow?.needs) return <ServiceLinkCard tool={own} trip={trip} locale={locale} onOpen={(href) => onOwnOpen(own, href)} />;
    const ask = startState("plan");
    return (
      <PartnerCards
        tool={own}
        needs={flow.needs}
        trip={trip}
        locale={locale}
        places={places}
        cityAsk={<StepInput key={`${turn.k}-city`} step={{ slot: "cityRef", input: "ourCity", questionKey: "qPlanCity", skippable: false }} state={ask} locale={locale} onAnswer={(_slot, v) => onMakeTripCity(v as CityRefAnswer)} onSkip={() => undefined} />}
        onOut={(label, href) => onExitTo(own, label, href)}
        onViewAll={(href) => onOwnOpen(own, href)}
      />
    );
  }
  if (turn.entry && entryQuestion(turn.entry.e, turn.entry.a)) return <EntryAsk e={turn.entry.e} a={turn.entry.a} onAnswer={onEntry} />;
  if (!s.intent) return null;
  const intent = s.intent;
  const [title] = intentWords(t1)[intent];

  // —— «حجز طيران» (owner 17 Dec, phase 1): the form's steps in order, each answer a short line
  // with «تعديل», the question asked now the only card; then the flights as cards here. ——
  if (isFlightPath(s)) {
    const asking = askedStep(s, editingSlot);
    const given = givenSteps(s, editingSlot);
    const way = turn.entry?.a[1];
    const head = way
      ? [{ key: "entryMode", label: (t.p1Sum as Record<string, string>).entryMode, value: way === "suggest" ? t.entrySuggest : t.entryKnown, onEdit: onEntryMode }]
      : [];
    const flightWord = toolWord("flights", dict);
    if (asking) {
      return (
        <CardFrame icon="plane" title={flightWord} sub={t.needFromYou}>
          <GivenRows given={given} state={s} locale={locale} head={head} onEdit={onEditSlot} />
          <div className="space-y-2.5 p-3.5" data-c2-ask={asking.slot} data-c2-editing={editingSlot ? "1" : undefined}>
            <p className="text-[15px] font-bold text-navy-900">{t1[asking.questionKey as keyof typeof t1] as string}</p>
            <StepInput key={`${turn.k}-${asking.slot}-${editingSlot ?? ""}`} step={asking} state={s} locale={locale} onAnswer={onAnswer} onSkip={() => (editingSlot ? onEditSlot(null) : onSkip(asking.slot))} />
            {editingSlot && (
              <button type="button" onClick={() => onEditSlot(null)} className="min-h-[40px] rounded-xl px-3 text-[13px] font-semibold text-navy-600 hover:bg-mist-100" data-c2-edit-cancel>
                {t.cancel}
              </button>
            )}
          </div>
        </CardFrame>
      );
    }
    const done = (
      <CardFrame icon="plane" title={flightWord} sub={t.readyFor}>
        <GivenRows given={given} state={s} locale={locale} head={head} onEdit={onEditSlot} />
      </CardFrame>
    );
    const path = resultsPath(s, locale, strictIata);
    if (!path) return done;
    if (intent === "flights") {
      const arrow = locale === "ar" ? " ← " : " → ";
      const short = (p?: { code: string; label: string }) => (p ? airportShort(p.code, p.label, locale) : "");
      const route =
        s.slots.tripRoute === "multicity"
          ? [short(s.slots.origin), ...(s.slots.legs ?? []).map((l) => airportShort(l.destination, l.destination, locale))].filter(Boolean).join(arrow)
          : [short(s.slots.origin), short(s.slots.destination)].filter(Boolean).join(arrow);
      return (
        <div className="space-y-2.5">
          {done}
          <FlightCards
            key={path}
            href={path}
            title={route}
            locale={locale}
            onOut={(label, h) => onExitTo("flights", label || route, h)}
            onFullPage={(h) => onExitTo("flights", route || flightWord, h)}
            onChangeBudget={() => onEditSlot("budget")}
          />
        </div>
      );
    }
    // «اقترح لي وجهة»: the suggestions with live fares and weather; over the budget or unpriced never shown (budgetStrict).
    const [sPath, sQuery = ""] = path.split("?");
    return (
      <div className="space-y-2.5">
        {done}
        {turn.chosen && (
          <div data-c2-chosen-of={turn.k}>
            <ChosenPlace place={turn.chosen} combo={false} locale={locale} onFlights={() => onChosenGo("flights")} onHotels={() => onChosenGo("hotels")} />
          </div>
        )}
        <CardFrame icon={TOOL_ICON.suggest} title={title} sub={[partText("dates", trip, locale, t), s.slots.budget ? `${s.slots.budget.amount} ${s.slots.budget.currency}` : ""].filter(Boolean).join(" · ")}>
          <div className="px-2" data-c2-list="suggest">
            <ResultParamsProvider path={sPath} query={sQuery}>
              <DiscoverResultsBody
                onChoose={onChoose}
                emptyAction={
                  <button type="button" className={btnSun} onClick={() => onEditSlot("budget")} data-c2-change-budget>
                    {t.changeBudget}
                  </button>
                }
              />
            </ResultParamsProvider>
          </div>
          <div className="border-t border-mist-100 px-3.5 py-2.5">
            <a href={path} target="_blank" rel="noopener noreferrer" className={`${btnLine} w-full`} data-c2-view-all="suggest">
              {t.viewAllPlaces}
            </a>
          </div>
        </CardFrame>
      </div>
    );
  }

  const step = nextStep(s);

  if (step) {
    // What the trip already told is not asked again: named here, changed in one tap (owner 16 Dec).
    const told = fromTrip(s, trip);
    const partLabel: Record<TripKey, string> = { place: t.partPlace, dates: t.partDates, travelers: t.partTravelers, origin: t.partOrigin, budget: t.partBudget, passport: "" };
    const toldText = told
      .filter((p): p is Exclude<TripKey, "passport"> => p !== "passport")
      .map((p) => partText(p, trip, locale, t) || partLabel[p])
      .filter(Boolean);
    return (
      <CardFrame icon={TOOL_ICON[intent]} title={title} sub={t.needFromYou}>
        {toldText.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-mist-100 bg-mist-50/70 px-3.5 py-2" data-c2-from-trip={told.join(",")}>
            <span className="text-[12px] font-semibold text-navy-500">{t.fromTrip}</span>
            {toldText.map((x) => (
              <span key={x} className="max-w-[12rem] truncate rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-navy-800 ring-1 ring-mist-200">
                {x}
              </span>
            ))}
            <button type="button" onClick={onEditTrip} className="min-h-[32px] rounded-lg px-2 text-[12.5px] font-bold text-sea-700 hover:bg-white" data-c2-from-trip-edit>
              {t.edit}
            </button>
          </div>
        )}
        <div className="space-y-2.5 p-3.5" data-c2-ask={step.slot}>
          <p className="text-[14.5px] font-bold text-navy-900">{t1[step.questionKey as keyof typeof t1] as string}</p>
          <StepInput key={`${turn.k}-${step.slot}`} step={step} state={s} locale={locale} onAnswer={onAnswer} onSkip={() => onSkip(step.slot)} />
        </div>
      </CardFrame>
    );
  }

  const href = !ANSWERS_HERE.includes(intent) ? resultsPath(s, locale, strictIata) : null;
  const pax = s.slots.travelers;
  const lines = [placeOf(trip), partText("dates", trip, locale, t), partText("travelers", trip, locale, t)];
  // The flight told back: from → to, or every stop of several cities.
  const arrow = locale === "ar" ? " ← " : " → ";
  const route =
    s.slots.tripRoute === "multicity"
      ? [s.slots.origin?.label ?? "", ...(s.slots.legs ?? []).map((l) => l.destination)].filter(Boolean).join(arrow)
      : [s.slots.origin?.label ?? "", s.slots.destination?.label ?? ""].filter(Boolean).join(arrow);
  const flightHref = intent === "combo" && href ? flightOnlyHref(href) : href;
  const handoff = flightHref ? (
    <FlightHandoff
      title={intent === "combo" ? t.tabFlights : title}
      route={route}
      lines={[partText("dates", trip, locale, t), partText("travelers", trip, locale, t), s.slots.budget ? fill(t.budgetOf, { budget: `${s.slots.budget.amount} ${s.slots.budget.currency}` }) : ""]}
      href={flightHref}
      onOpen={(h) => onExitTo(flightHandoffTool(intent), route || title, h)}
      onHere={() => onFlightsHere(flightHref, route || title, flightHandoffTool(intent))}
    />
  ) : null;

  switch (intent) {
    case "flights":
      return handoff;
    case "hotels":
    case "hotel":
    case "suggestHotel": {
      // The site's own hotel list, the same search the results page would make (owner 15 Dec).
      if (!href) return null;
      const [path, query = ""] = href.split("?");
      return (
        <CardFrame icon={TOOL_ICON[intent]} title={title} sub={lines.filter(Boolean).join(" · ")}>
          <div className="px-2" data-c2-list="hotels">
            <ResultParamsProvider path={path} query={query} onExit={(_kind, label, h) => onExitTo(intent, label, h)}>
              <HotelResultsBody />
            </ResultParamsProvider>
          </div>
          <div className="border-t border-mist-100 px-3.5 py-2.5">
            <Link href={href} onClick={() => onExitTo(intent, title, href)} className={`${btnLine} w-full`} data-c2-view-all="hotels">
              {t.viewAllHotels}
            </Link>
          </div>
        </CardFrame>
      );
    }
    case "suggest": {
      // The suggested cities, as the suggestions page lists them; one tap chooses.
      if (!href) return null;
      const [path, query = ""] = href.split("?");
      return (
        <div className="space-y-2.5">
          {turn.chosen && (
            <div data-c2-chosen-of={turn.k}>
              <ChosenPlace place={turn.chosen} combo={s.slots.suggestWith === "combo"} locale={locale} onFlights={() => onChosenGo("flights")} onHotels={() => onChosenGo("hotels")} />
            </div>
          )}
          <CardFrame icon={TOOL_ICON.suggest} title={title} sub={[...lines, s.slots.budget ? `${s.slots.budget.amount} ${s.slots.budget.currency}` : ""].filter(Boolean).join(" · ")}>
            <div className="px-2" data-c2-list="suggest">
              <ResultParamsProvider path={path} query={query}>
                <DiscoverResultsBody
                  onChoose={onChoose}
                  emptyAction={
                    <button type="button" className={btnSun} onClick={onChangeBudget} data-c2-change-budget>
                      {t.changeBudget}
                    </button>
                  }
                />
              </ResultParamsProvider>
            </div>
            <div className="border-t border-mist-100 px-3.5 py-2.5">
              <Link href={href} className={`${btnLine} w-full`} data-c2-view-all="suggest">
                {t.viewAllPlaces}
              </Link>
            </div>
          </CardFrame>
        </div>
      );
    }
    case "combo": {
      // The flight hand-off, then the hotel half exactly as the flight + hotel results page draws it.
      if (!href) return null;
      const [path, query = ""] = href.split("?");
      const code = s.slots.tripRoute !== "multicity" ? s.slots.destination?.code : undefined;
      const city = code ? places.cityOfAirport(code) : null;
      const ap = code ? findAirport(code) : undefined;
      const depart = s.slots.dates?.depart ?? "";
      const out = s.slots.dates?.ret || s.slots.hotelOut || "";
      const cityNames = {
        nameEn: (city ? places.hotelCity(city).cityEntry?.nameEn : undefined) ?? ap?.cityEn ?? code ?? "",
        label: city?.label ?? (locale === "ar" ? ap?.cityAr : ap?.cityEn) ?? code ?? "",
      };
      // «عرض كل الفنادق»: the same hotel list the combo results page links to.
      const hotelsAll =
        code && depart && out > depart && pax
          ? comboHotelHref(locale, readCombo(new URLSearchParams(query)), cityNames, depart, out, { adults: String(pax.party.adults), childrenAges: pax.party.childrenAges.join(","), infants: String(pax.party.infants) })
          : null;
      return (
        <ComboTabs
          flights={handoff}
          hotelsAll={hotelsAll}
          onHotelsAll={(h) => onExitTo("hotels", t.tabHotel, h)}
          hotelBudget={s.slots.hotelPrefs?.hotelBudget ? `${s.slots.hotelPrefs.hotelBudget} ${s.slots.budget?.currency ?? trip.origin?.currency ?? "SAR"}` : ""}
        >
          {code && depart && out > depart && pax && (
            <div className="rounded-2xl bg-white p-3 ring-1 ring-mist-200 [&>section]:mt-0" data-c2-list="combo-hotel">
              <ResultParamsProvider path={path} query={query} onExit={(_kind, label, h) => onExitTo("hotels", label, h)}>
                <ComboHotelSection
                  locale={locale}
                  combo={readCombo(new URLSearchParams(query))}
                  city={{
                    nameEn: (city ? places.hotelCity(city).cityEntry?.nameEn : undefined) ?? ap?.cityEn ?? code,
                    label: city?.label ?? (locale === "ar" ? ap?.cityAr : ap?.cityEn) ?? code,
                    slug: city?.slug,
                  }}
                  checkIn={depart}
                  checkOut={out}
                  adults={pax.party.adults}
                  childrenAges={pax.party.childrenAges}
                  infants={pax.party.infants}
                />
              </ResultParamsProvider>
            </div>
          )}
        </ComboTabs>
      );
    }
    case "budget":
      return <BudgetAnswer state={s} locale={locale} onSearch={onSearch} onStyle={onStyle} onAdjust={() => undefined} />;
    case "plan":
      return <PlanAnswer state={s} locale={locale} />;
    case "activities":
      return (
        <ExitCapture onOut={(label, h) => onExitTo("activities", label || title, h)}>
          <ActivitiesAnswer state={s} locale={locale} />
        </ExitCapture>
      );
    case "services":
      // The transfer at Viator's live prices, then every transfer and luggage partner (no price, said so).
      return (
        <div className="space-y-2.5">
          <ExitCapture onOut={(label, h) => onExitTo("services", label || title, h)}>
            <ServicesAnswer state={s} locale={locale} />
          </ExitCapture>
          <PartnerCards tool="services" needs={["transfer", "luggage"]} trip={trip} locale={locale} places={places} cityAsk={null} onOut={(label, h) => onExitTo("services", label, h)} onViewAll={(h) => onExitTo("services", title, h)} />
        </div>
      );
    case "seasons":
      return <SeasonsAnswer state={s} locale={locale} />;
    case "visa":
      return <VisaAnswer state={s} locale={locale} />;
    case "currency":
      return <CurrencyAnswer state={s} locale={locale} />;
  }
}

/** The flight + hotel results address, as flights only: the combo's own keys (combo.ts `comboParams`) dropped. */
function flightOnlyHref(href: string): string {
  const [path, query = ""] = href.split("?");
  const q = new URLSearchParams(query);
  for (const k of [...comboParams(q).keys()]) q.delete(k);
  return `${path}?${q}`;
}

/**
 * Flight + hotel (owner 16 Dec): one card, two tabs — the flights (seen here
 * in the sheet, every seller) and the hotel list of the destination, each
 * with its own «عرض الكل» and its own booking («حجزت؟» per half).
 */
function ComboTabs({ flights, hotelsAll, onHotelsAll, hotelBudget, children }: { flights: React.ReactNode; hotelsAll: string | null; onHotelsAll: (href: string) => void; hotelBudget: string; children: React.ReactNode }) {
  const t = useDictionary().companion2;
  const [tab, setTab] = useState<"flights" | "hotel">("flights");
  const tabCls = (on: boolean) =>
    `min-h-[44px] flex-1 rounded-xl text-[14px] font-bold transition ${on ? "bg-navy-900 text-white" : "text-navy-700 hover:bg-white"}`;
  return (
    <div className="space-y-2.5" data-c2-combo-tabs={tab}>
      <div role="tablist" className="flex gap-1 rounded-2xl bg-mist-100 p-1 ring-1 ring-mist-200">
        <button type="button" role="tab" aria-selected={tab === "flights"} onClick={() => setTab("flights")} className={tabCls(tab === "flights")} data-c2-tab="flights">
          ✈️ {t.tabFlights}
        </button>
        <button type="button" role="tab" aria-selected={tab === "hotel"} onClick={() => setTab("hotel")} className={tabCls(tab === "hotel")} data-c2-tab="hotel">
          🏨 {t.tabHotel}
        </button>
      </div>
      {/* Both stay drawn (the hotel list keeps its answers when he switches); only one is shown. */}
      <div hidden={tab !== "flights"}>{flights}</div>
      <div hidden={tab !== "hotel"} className="space-y-2">
        {hotelBudget && <p className="px-1 text-[12.5px] font-semibold text-navy-600">{fill(t.budgetOf, { budget: hotelBudget })}</p>}
        {children}
        {hotelsAll && (
          <Link href={hotelsAll} onClick={() => onHotelsAll(hotelsAll)} className={`${btnLine} w-full`} data-c2-view-all="combo-hotels">
            {t.viewAllHotels}
          </Link>
        )}
      </div>
    </div>
  );
}
