"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { BudgetEstimate, EstimateList, Style } from "@/lib/ai/budgetEstimate";
import { hotelSearchPath } from "@/lib/searchUrls";
import { NO_HOTEL_PREFS } from "@/lib/hotelPrefs";
import { searchFromBudget, toBudgetAsk } from "@/lib/companion/scenarios";
import type { CompanionState } from "@/lib/companion/types";
import BudgetEstimateView from "@/components/smart/BudgetEstimateView";

/**
 * «ميزانية رحلتي»'s answer, in the conversation (design §6 row 12): flights
 * and hotels from live prices only, daily spending as a labelled estimate.
 * The daily part asks an AI service, so it waits for the traveller's «موافق»
 * first (Apple 5.1.2(i)); kept on this device. Without it, the answer comes
 * with flights and hotels alone.
 */
const CONSENT_KEY = "sfr-ai-consent";
type Consent = "yes" | "no" | "";

function readConsent(): Consent {
  try {
    const v = window.localStorage.getItem(CONSENT_KEY);
    return v === "yes" || v === "no" ? v : "";
  } catch {
    return "";
  }
}
const listeners = new Set<() => void>();
function subscribe(on: () => void) {
  listeners.add(on);
  return () => {
    listeners.delete(on);
  };
}
function writeConsent(v: "yes" | "no") {
  try {
    window.localStorage.setItem(CONSENT_KEY, v);
  } catch {
    /* private mode: asked again next time */
  }
  listeners.forEach((l) => l());
}

type Load = { kind: "loading" } | { kind: "error" } | { kind: "done"; est: BudgetEstimate };

export default function BudgetAnswer({
  state,
  locale,
  onSearch,
  onStyle,
  onAdjust,
}: {
  state: CompanionState;
  locale: Locale;
  /** «ابحث بهذه الميزانية»: the same trip as a search, to continue in the conversation. */
  onSearch: (next: CompanionState) => void;
  onStyle: (s: Style) => void;
  onAdjust: () => void;
}) {
  const t = useDictionary().companion;
  const consent = useSyncExternalStore(subscribe, readConsent, () => "" as Consent);
  const ask = useMemo(() => toBudgetAsk(state), [state]);
  const body = useMemo(() => (ask ? JSON.stringify({ ...ask, locale, daily: consent === "yes" }) : ""), [ask, locale, consent]);
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!body || !consent) return;
    const ctl = new AbortController();
    // A new question (or a retry) starts from «loading» again.
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- the request is the external system here */
    setLoad({ kind: "loading" });
    fetch("/api/budget-estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: ctl.signal })
      .then(async (res) => {
        const j = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: BudgetEstimate | EstimateList };
        setLoad(j.ok && j.result?.kind === "estimate" ? { kind: "done", est: j.result } : { kind: "error" });
      })
      .catch((e: unknown) => {
        if ((e as { name?: string })?.name !== "AbortError") setLoad({ kind: "error" });
      });
    return () => ctl.abort();
  }, [body, consent, attempt]);

  if (!ask) return null;

  const card = "mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-mist-200 shadow-sm";
  const primary =
    "flex min-h-12 w-full items-center justify-center rounded-xl bg-sun-500 px-5 text-[16px] font-extrabold text-navy-950 transition hover:bg-sun-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700";
  const quiet = "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[14px] font-bold text-navy-700 ring-1 ring-mist-300 hover:bg-mist-100";

  if (!consent) {
    return (
      <div className={card} data-companion-consent>
        <p className="text-[15px] font-extrabold text-navy-900">🧾 {t.consentTitle}</p>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-navy-700">
          {t.consentBody}{" "}
          <Link href={`/${locale}/privacy`} className="font-bold text-sea-700 underline underline-offset-2">
            {t.consentPrivacy}
          </Link>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => writeConsent("yes")} className={`${primary} w-auto flex-1`} data-consent="yes">
            {t.consentYes}
          </button>
          <button type="button" onClick={() => writeConsent("no")} className={`${quiet} flex-1`} data-consent="no">
            {t.consentNo}
          </button>
        </div>
      </div>
    );
  }

  if (load.kind === "loading") {
    return (
      <div className={card} aria-busy="true" aria-live="polite" data-budget-state="loading">
        <p className="flex items-center gap-2 text-[14px] font-bold text-navy-700">
          <span aria-hidden="true" className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-sun-500 border-t-transparent" />
          {t.budgetWorking}
        </p>
      </div>
    );
  }

  // No live flight and no live hotel price: no figure at all, never «0 – 0».
  if (load.kind === "error" || (!load.est.flight && !load.est.hotel)) {
    return (
      <div className={card} role="alert" data-budget-state={load.kind === "error" ? "error" : "noprice"}>
        <p className="text-[14px] font-bold text-rose-700">{load.kind === "error" ? t.budgetFailed : `${t.budgetNoPrice}.`}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={quiet}>
            {t.budgetRetry}
          </button>
          <Link href={`/${locale}/budget`} className={quiet}>
            {t.budgetOpenPage}
          </Link>
        </div>
      </div>
    );
  }

  const est = load.est;
  const x = state.slots;
  const hotelHref =
    x.target === "hotel" && x.hotelName
      ? hotelSearchPath(
          {
            mode: "known",
            hotel: x.hotelName.name,
            hotelPicked: true,
            hotelArea: x.hotelName.area,
            hotelLabel: x.hotelName.label,
            areaLabel: x.hotelName.areaLabel,
            cityText: "",
            cityEntry: null,
            agodaCity: null,
            checkIn: ask.from,
            checkOut: ask.to,
            travelers: x.travelers?.party ?? { adults: 1, childrenAges: [], infants: 0 },
            rooms: ask.rooms,
            budget: "",
            currency: ask.currency,
            minStars: 0,
            breakfast: false,
            prefs: NO_HOTEL_PREFS,
            suggest: false,
            v2: true,
          },
          locale,
        )
      : hotelSearchPath(
          {
            mode: "discover",
            hotel: "",
            hotelPicked: false,
            hotelArea: "",
            hotelLabel: "",
            areaLabel: "",
            cityText: est.city.nameEn,
            // Several cities: the first one's hotels (their dates are the first stay's).
            cityEntry: { nameEn: est.city.nameEn.split(",")[0].trim(), nameAr: est.city.nameAr.split("،")[0].trim() },
            agodaCity: null,
            checkIn: ask.from,
            checkOut: ask.tripRoute === "multicity" ? ask.legs[1]?.date ?? ask.to : ask.to,
            travelers: x.travelers?.party ?? { adults: 1, childrenAges: [], infants: 0 },
            rooms: ask.rooms,
            budget: "",
            currency: ask.currency,
            minStars: 0,
            breakfast: false,
            prefs: NO_HOTEL_PREFS,
            suggest: false,
            v2: true,
          },
          locale,
        );
  const next = searchFromBudget(state, { flights: est.flight?.price ?? null, hotel: est.hotel && !est.hotel.named ? est.hotel.typical : null });

  return (
    <div className="mt-4" data-budget-state="done">
      <p className="mb-2 px-1 text-[15px] font-extrabold text-navy-900">✅ {t.readyBudget}</p>
      <BudgetEstimateView locale={locale} est={est} hotelHref={hotelHref} hideUse onUse={() => {}} onStyle={onStyle} onAdjust={onAdjust} />
      {next && (
        <button type="button" onClick={() => onSearch(next)} className={`${primary} mt-3`} data-companion-budget-search>
          {next.intent === "hotel" ? t.budgetSearchHotel : t.budgetSearch}
        </button>
      )}
    </div>
  );
}
