"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { ViatorTour } from "@/lib/viator";
import type { PlanAnswers, SmartPlan } from "@/lib/ai/plan";
import { cityPagePath, toPlanAsk } from "@/lib/companion/scenarios";
import type { CompanionState } from "@/lib/companion/types";
import ViatorOffers from "@/components/ViatorOffers";
import SmartPlanView from "@/components/smart/SmartPlanView";

const card = "mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-mist-200 shadow-sm";
const linkBtn =
  "mt-3 inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[14px] font-bold text-sea-700 ring-1 ring-mist-300 hover:bg-mist-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500";
const nf = (locale: Locale) => (locale === "ar" ? "ar-SA-u-nu-latn" : "en-US");

/**
 * «خطة سياحية»: the plan from our own city guide, built by rules (no AI from
 * here — `guideOnly`), shown with the site's own plan view (swaps, save,
 * print, map). A city whose guide is not complete opens the city's planner.
 */
export function PlanAnswer({ state, locale }: { state: CompanionState; locale: Locale }) {
  const t = useDictionary().companion;
  const ask = toPlanAsk(state, locale);
  const key = ask ? JSON.stringify(ask) : "";
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ key: string; status: "done" | "noguide" | "failed"; plan?: SmartPlan } | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    const k = `${key}#${tries}`;
    fetch("/api/ai/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: key })
      .then((r) => r.json() as Promise<{ ok: boolean; plan?: SmartPlan; reason?: string }>)
      .then((j) => {
        if (!live) return;
        setGot(j.ok && j.plan ? { key: k, status: "done", plan: j.plan } : { key: k, status: j.reason === "noguide" ? "noguide" : "failed" });
      })
      .catch(() => live && setGot({ key: k, status: "failed" }));
    return () => {
      live = false;
    };
  }, [key, tries]);

  if (!ask) return null;
  const city = state.slots.cityRef!;
  const status = got?.key === `${key}#${tries}` ? got.status : "working";
  const cityPlan = cityPagePath(locale, city, { view: "plan", from: ask.from, to: ask.to, mode: "auto" });
  return (
    <div className={card} data-companion-answer="plan" data-status={status}>
      {status === "working" && (
        <p className="flex items-center gap-2 text-[14px] font-semibold text-navy-700" aria-busy="true">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-sun-500 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
          {t.planWorking}
        </p>
      )}
      {status === "done" && got?.plan && (
        // The plan sheet keeps its own page margins on the city page; inside this card they would
        // squeeze the day cards (prayer times, timeline) on a phone, so they are dropped here.
        <div className="-mx-1.5 [&>div]:px-0 [&>div]:py-1">
          <SmartPlanView key={got.plan.generatedAt} locale={locale} plan={got.plan} answers={ask.answers as unknown as PlanAnswers} />
        </div>
      )}
      {status === "noguide" && <p className="text-[14px] font-semibold text-navy-800">{t.planNoGuide}</p>}
      {status === "failed" && (
        <div role="alert">
          <p className="text-[14px] font-semibold text-rose-700">{t.planFailed}</p>
          <button type="button" onClick={() => setTries((n) => n + 1)} className={linkBtn}>
            {t.tryAgain}
          </button>
        </div>
      )}
      {status !== "working" && (
        <Link target="_blank" rel="noopener noreferrer" href={cityPlan} className={`${linkBtn} ms-0 me-2`} data-companion-city-page>
          {t.planOpenCity} — {city.label}
        </Link>
      )}
    </div>
  );
}

/**
 * «أنشطة وتذاكر»: every activity of the city with a live price, drawn as he
 * scrolls. A budget per person keeps only the priced ones within it, after
 * converting with the live rate; no rate → said, never shown unfiltered.
 */
export function ActivitiesAnswer({ state, locale }: { state: CompanionState; locale: Locale }) {
  const t = useDictionary().companion;
  const city = state.slots.cityRef;
  const budget = state.slots.budget && Number(state.slots.budget.amount) > 0 ? state.slots.budget : null;
  // Viator answers in US dollars (src/lib/viator.ts): the budget is compared in that currency.
  const pair = budget && budget.currency !== "USD" ? budget.currency : "";
  const [rate, setRate] = useState<{ pair: string; value: number | null } | null>(null);
  useEffect(() => {
    if (!pair) return;
    let live = true;
    fetch(`/api/rates?from=USD&to=${pair}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ rate: number | null }>) : { rate: null }))
      .then((j) => live && setRate({ pair, value: j.rate }))
      .catch(() => live && setRate({ pair, value: null }));
    return () => {
      live = false;
    };
  }, [pair]);
  const usdToBudget = !budget ? 1 : !pair ? 1 : rate?.pair === pair ? rate.value : undefined;
  const filter = useMemo(() => {
    if (!budget || !usdToBudget) return undefined;
    const max = Number(budget.amount);
    return (o: ViatorTour) => typeof o.priceFrom === "number" && o.currency === "USD" && o.priceFrom * usdToBudget <= max;
  }, [budget, usdToBudget]);
  if (!city) return null;
  const money = budget ? `${Number(budget.amount).toLocaleString(nf(locale))} ${budget.currency}` : "";
  const empty = (
    <p className="text-[14px] font-semibold text-navy-700" data-companion-empty>
      {(budget ? t.actNoneBudget.replace("{budget}", money) : t.actNone).replace("{city}", city.label)}
    </p>
  );
  return (
    <div className={card} data-companion-answer="activities">
      <p className="mb-3 text-[15px] font-extrabold text-navy-900">
        🎟️ {(budget ? t.actTitleBudget.replace("{budget}", money) : t.actTitle).replace("{city}", city.label)}
      </p>
      {budget && usdToBudget === undefined ? (
        <div className="h-24 animate-pulse rounded-2xl bg-mist-100" aria-busy="true" />
      ) : budget && usdToBudget === null ? (
        <p role="alert" className="text-[14px] font-semibold text-rose-700">
          {t.actRateFail}
        </p>
      ) : (
        <ViatorOffers locale={locale} city={city.slug} n={500} filter={filter} emptyText={empty} />
      )}
      <Link target="_blank" rel="noopener noreferrer" href={cityPagePath(locale, city, { view: "activities" })} className={linkBtn}>
        {t.actAll.replace("{city}", city.label)}
      </Link>
    </div>
  );
}

/** «خدمات السفر»: the priced services only (owner Q2) — today the airport transfer, at Viator's live prices. */
export function ServicesAnswer({ state, locale }: { state: CompanionState; locale: Locale }) {
  const t = useDictionary().companion;
  const city = state.slots.cityRef;
  if (!city) return null;
  return (
    <div className={card} data-companion-answer="services">
      <p className="mb-3 text-[15px] font-extrabold text-navy-900">🚐 {t.svcTitle.replace("{city}", city.label)}</p>
      <ViatorOffers
        locale={locale}
        city={city.slug}
        q="airport transfer"
        n={12}
        compact
        emptyText={
          <p className="text-[14px] font-semibold text-navy-700" data-companion-empty>
            {t.svcNone.replace("{city}", city.label)}
          </p>
        }
      />
      <Link target="_blank" rel="noopener noreferrer" href={`/${locale}/services?${new URLSearchParams({ code: city.country, city: city.slug })}`} className={linkBtn}>
        {t.svcAll.replace("{city}", city.label)}
      </Link>
    </div>
  );
}
