"use client";

import { useEffect, useState } from "react";
import PartnerLink from "@/components/PartnerLink";
import { useDictionary } from "@/lib/dict/context";
import type { EsimPlan } from "@/lib/airaloFeed";
import type { Locale } from "@/lib/types";

type Answer = { ok: boolean; plans?: EsimPlan[]; sar?: number | null };

const FIRST = 5;

/**
 * A country's eSIM plans, cheapest first, each with the seller's live price
 * and its own «احجز» (owner 19 Dec 2026: no site without a price). The price
 * is the seller's own, in dollars; the riyal figure is today's rate and says
 * «≈». Days of the trip known: the plans that last it come first.
 */
export default function EsimOffers({
  locale,
  country,
  days,
  placement = "trip_services",
  emptyText,
  onEmpty,
}: {
  locale: Locale;
  country: string;
  /** Nights + 1 of the trip, when its dates are known. */
  days?: number;
  placement?: string;
  /** Said when there is no plan with a price (instead of nothing at all). */
  emptyText?: React.ReactNode;
  onEmpty?: () => void;
}) {
  const t = useDictionary().esim;
  const [got, setGot] = useState<Answer | null>(null);
  const [len, setLen] = useState<number | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    const done = (a: Answer) => {
      if (!live) return;
      setGot(a);
      if (!a.ok || !a.plans?.length) onEmpty?.();
    };
    fetch(`/api/esims?c=${country}`)
      .then((r) => r.json() as Promise<Answer>)
      .then(done)
      .catch(() => done({ ok: false }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one ask per country
  }, [country]);

  if (!got)
    return (
      <div className="space-y-2" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-2xl bg-mist-100" />
        ))}
      </div>
    );
  const plans = got.plans ?? [];
  if (!plans.length) return emptyText ? <>{emptyText}</> : null;

  const nf = locale === "ar" ? "ar-SA-u-nu-latn" : "en-US";
  const lengths = [...new Set(plans.map((p) => p.days))].sort((a, b) => a - b);
  // Until the traveller picks a length: the trip's own, when a plan lasts it.
  const lasts = len === null && days ? plans.filter((p) => p.days >= days) : [];
  const list = len !== null ? plans.filter((p) => p.days === len) : lasts.length ? [...lasts, ...plans.filter((p) => !lasts.includes(p))] : plans;
  const shown = all ? list : list.slice(0, FIRST);
  const dayWord = (n: number) => (n === 1 ? t.day1 : n === 2 ? t.day2 : (n >= 3 && n <= 10 ? t.daysFew : t.daysMany).replace("{n}", String(n)));
  const chip = (on: boolean) =>
    `inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-200 hover:ring-navy-300"}`;

  return (
    <div data-esim-offers={country} data-esim-count={plans.length}>
      {lengths.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label={t.length}>
          <button type="button" aria-pressed={len === null} onClick={() => setLen(null)} className={chip(len === null)}>
            {t.allLengths}
          </button>
          {lengths.map((n) => (
            <button key={n} type="button" aria-pressed={len === n} onClick={() => setLen(n)} className={chip(len === n)}>
              {dayWord(n)}
            </button>
          ))}
        </div>
      )}
      <ul className="space-y-2">
        {shown.map((p) => (
          <li key={p.id} data-esim-plan={p.id} className="flex items-center gap-2.5 rounded-2xl bg-white p-2.5 ring-1 ring-mist-200">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-extrabold leading-snug text-navy-950">
                {p.gb === null ? t.unlimited : t.gb.replace("{n}", p.gb.toLocaleString(nf, { maximumFractionDigits: 2 }))} · <span className="whitespace-nowrap">{dayWord(p.days)}</span>
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-snug text-navy-600">
                <bdi className="font-bold">Airalo</bdi>
                {p.net && <bdi>{p.net}</bdi>}
                {p.voice && <span>{t.voice}</span>}
                {p.kyc && <span>{t.kyc}</span>}
              </span>
            </span>
            <span className="shrink-0 text-end">
              <span className="block text-sm font-extrabold text-navy-950" dir="ltr" data-esim-price={p.usd}>
                ${p.usd.toFixed(2)}
              </span>
              {got.sar ? (
                <span className="block text-[11px] text-navy-600">{t.about.replace("{n}", (p.usd * got.sar).toLocaleString(nf, { maximumFractionDigits: 0 }))}</span>
              ) : null}
            </span>
            <PartnerLink
              partner="airalo"
              href={`/api/go/tp?b=airalo&c=${country}&e=${encodeURIComponent(p.id)}`}
              data-product="esim"
              data-placement={placement}
              aria-label={`${t.book} Airalo $${p.usd.toFixed(2)}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-sun-400 px-3.5 text-xs font-extrabold text-navy-950"
            >
              {t.book}
            </PartnerLink>
          </li>
        ))}
      </ul>
      {list.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-white px-4 text-xs font-extrabold text-navy-900 ring-1 ring-mist-200">
          {all ? t.less : t.more.replace("{n}", String(list.length))}
        </button>
      )}
    </div>
  );
}
