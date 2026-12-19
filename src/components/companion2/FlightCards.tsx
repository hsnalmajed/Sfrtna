"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { FEED_ASK, FEED_SRC, type FeedAsk, type FeedFlight, type FeedList, type FeedOffer, type FeedOffers } from "@/components/FlightResultsGuide";
import { CardFrame, btnLine, btnSun } from "./LiveCards";
import { sellerAllowed } from "@/lib/sellerList";
import { fill } from "./parts";

/** Our results page, unseen, telling the conversation what it found (`embed=1&feed=1`, before any `#`). */
export function feedHref(href: string): string {
  const [base, hash = ""] = href.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}embed=1&feed=1${hash ? `#${hash}` : ""}`;
}

type Tab = "best" | "cheapest" | "fastest";
const SHOWN = 5;
/** The partner's booking links belong to its search: after this long the search is run again. */
const SEARCH_MAX_AGE = 20 * 60_000;

const money = (n: number, currency: string) => `${Math.round(n).toLocaleString("en-US")} ${currency}`;

/**
 * «حجز طيران» answered in the conversation (owner 17 Dec, phase 1): the best
 * flights as cards — «الأفضل · الأرخص · الأسرع», the budget held strictly —
 * from the very search the flight results page makes (that page runs unseen
 * here and sends its list: the partner's live search, then Skyscanner /
 * Google Flights when it has nothing; nothing priced by us, nothing stored).
 * «احجز الرحلة» opens the list of every site that sells the flight, each with
 * its price and its own button (owner 19 Dec; one seller only: its link). Each
 * button is the seller's own link, as on that page — the partner's «شراء» with
 * our marker, or the seller through our programme — in a new tab, so the
 * conversation never leaves.
 */
export default function FlightCards({
  href,
  title,
  locale,
  onOut,
  onFullPage,
  onChangeBudget,
}: {
  /** The flight results page for this search (the same address the form opens). */
  href: string;
  title: string;
  locale: Locale;
  /** A seller tapped: remembered for «هل أتممت حجز الطيران؟». */
  onOut: (label: string, href: string) => void;
  onFullPage: (href: string) => void;
  onChangeBudget?: () => void;
}) {
  const t = useDictionary().companion2;
  const frame = useRef<HTMLIFrameElement>(null);
  const [run, setRun] = useState(0);
  const [list, setList] = useState<FeedList | null>(null);
  const [offers, setOffers] = useState<Record<string, { at: number; list: FeedOffer[] }>>({});
  const asked = useRef(new Set<string>());
  const [tab, setTab] = useState<Tab>("best");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as FeedList | FeedOffers | null;
      if (!m || m.src !== FEED_SRC) return;
      if (m.kind === "list") setList(m);
      else if (m.kind === "offers") setOffers((o) => ({ ...o, [m.id]: { at: Date.now(), list: Array.isArray(m.offers) ? m.offers : [] } }));
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  const byId = useMemo(() => new Map((list?.fits ?? []).map((f) => [f.id, f])), [list]);
  const shown = useMemo((): FeedFlight[] => {
    if (!list) return [];
    const fits = list.fits;
    if (tab === "cheapest") return fits.slice(0, SHOWN);
    if (tab === "fastest") return [...fits].sort((a, b) => (a.avgMinutes || 1e9) - (b.avgMinutes || 1e9) || a.price - b.price).slice(0, SHOWN);
    const best = list.best ? byId.get(list.best) : undefined;
    return (best ? [best, ...fits.filter((f) => f !== best)] : fits).slice(0, SHOWN);
  }, [list, tab, byId]);

  // The partner's own flights carry no link of ours: their booking sites are read from its offers window, for the cards shown.
  const shownKey = shown.map((f) => f.id).join(",");
  useEffect(() => {
    const w = frame.current?.contentWindow;
    if (!w || !shownKey) return;
    const want = shown.filter((f) => !f.href && !f.sellers?.length && !asked.current.has(f.id)).map((f) => f.id);
    if (!want.length) return;
    want.forEach((id) => asked.current.add(id));
    const msg: FeedAsk = { src: FEED_ASK, kind: "offers", ids: want };
    w.postMessage(msg, window.location.origin);
    // shownKey stands for `shown`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey]);

  const again = () => {
    asked.current.clear();
    setOffers({});
    setList(null);
    setOpen(null);
    setRun((n) => n + 1);
  };

  // Back on this tab long after the search (the partner's links belong to its search): searched again.
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, [run]);
  const againRef = useRef(again);
  useEffect(() => {
    againRef.current = again;
  });
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && startedAt.current && Date.now() - startedAt.current > SEARCH_MAX_AGE) againRef.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  /** Where «احجز الرحلة» goes, and every seller for «كل الأسعار» («loading»: the partner's offers are still being read). */
  const sellersOf = (f: FeedFlight): { main: string | null; all: { name: string; price: number | null; href: string }[]; loading: boolean } => {
    if (f.sellers?.length) {
      const all = [...f.sellers].sort((a, b) => a.price - b.price);
      return { main: all[0].href, all, loading: false };
    }
    if (f.href) return { main: f.href, all: [], loading: false };
    const got = offers[f.id];
    if (!got) return { main: null, all: [], loading: true };
    // Never a site without its price, nor one the owner refused.
    const all = got.list.filter((x) => x.price !== null && sellerAllowed(x.name));
    return { main: all[0]?.href ?? null, all, loading: false };
  };

  const isAr = locale === "ar";
  const arrow = isAr ? "←" : "→";
  const full = href;
  const searching = !list || !list.done;
  const cur = list?.currency ?? "";
  const tabs: { key: Tab; label: string }[] = [
    { key: "best", label: t.fcBest },
    { key: "cheapest", label: t.fcCheapest },
    { key: "fastest", label: t.fcFastest },
  ];
  const stopsText = (n: number) => (n === 0 ? t.fcDirect : n === 1 ? t.fcStop1 : fill(t.fcStopsN, { n }));
  const exit = (label: string, to: string) => onOut(label, to);

  return (
    <CardFrame
      icon="plane"
      title={t.fcTitle}
      sub={title}
      foot={
        <div className="flex w-full flex-col gap-2">
          <a href={full} target="_blank" rel="noopener noreferrer" onClick={() => onFullPage(full)} className={`${btnLine} w-full`} data-c2-flights-full>
            {t.fcViewAll}
          </a>
        </div>
      }
    >
      {/* The flight results page, unseen: it runs the search and sends its list here. */}
      <iframe
        key={run}
        ref={frame}
        src={feedHref(href)}
        title={title}
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none fixed top-0 h-[900px] w-[400px] border-0 opacity-0 [inset-inline-start:-10000px]"
        data-c2-flight-feed
      />
      <div className="space-y-3 p-3" data-c2-flight-cards data-state={!list ? "wait" : list.done ? "done" : "partial"}>
        {list && list.fitsCount > 0 && (
          <div role="tablist" className="flex gap-1 rounded-2xl bg-mist-100 p-1 ring-1 ring-mist-200">
            {tabs.map((x) => (
              <button
                key={x.key}
                type="button"
                role="tab"
                aria-selected={tab === x.key}
                onClick={() => setTab(x.key)}
                className={`min-h-[44px] flex-1 rounded-xl text-[14px] font-bold transition ${tab === x.key ? "bg-navy-900 text-white" : "text-navy-700 hover:bg-white"}`}
                data-c2-fc-tab={x.key}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}

        {searching && (
          <p className="flex items-center gap-2 rounded-xl bg-sun-50 px-3 py-2.5 text-[13.5px] font-semibold text-navy-800 ring-1 ring-sun-200" aria-live="polite" data-c2-fc-searching>
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sun-500 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
            {list && list.fitsCount > 0 ? t.fcStill : t.fcSearching}
          </p>
        )}

        {list && list.done && list.fitsCount === 0 && (
          <div className="space-y-2.5 rounded-xl bg-mist-50 p-3 text-[14px] text-navy-800 ring-1 ring-mist-200" data-c2-fc-empty={list.overCount > 0 ? "budget" : list.filtering || list.total === 0 ? "none" : "currency"}>
            <p className="font-semibold">
              {list.overCount > 0 && list.overFrom !== null
                ? fill(t.fcNoneWithin, { budget: money(list.budget, cur), from: money(list.overFrom, cur) })
                : list.total > 0 && !list.filtering
                  ? t.fcOtherCurrency
                  : t.fcNone}
            </p>
            <div className="flex flex-wrap gap-2">
              {list.overCount > 0 && onChangeBudget && (
                <button type="button" className={btnSun} onClick={onChangeBudget} data-c2-fc-budget>
                  {t.changeBudget}
                </button>
              )}
              <button type="button" className={btnLine} onClick={again} data-c2-fc-again>
                {t.fcRefresh}
              </button>
            </div>
          </div>
        )}

        {shown.length > 0 && (
          <ol className="space-y-2.5" data-c2-fc-list={tab}>
            {shown.map((f, n) => {
              const s = sellersOf(f);
              const tag = f.id === list?.best ? t.fcBest : f.id === list?.cheapest ? t.fcCheapest : f.id === list?.fastest ? t.fcFastest : "";
              const legLabels = f.legs.length === 2 ? [t.fcOut, t.fcBack] : f.legs.map(() => (f.legs.length > 1 ? t.fcLeg : t.fcOut));
              const pricesOpen = open === f.id;
              return (
                <li key={f.id} className={`rounded-2xl bg-white p-3 ring-1 ${n === 0 ? "ring-2 ring-sun-400" : "ring-mist-200"}`} data-c2-flight={f.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5">
                        {f.logos[0] && (
                          // eslint-disable-next-line @next/next/no-img-element -- the airline's logo as the search gives it
                          <img src={f.logos[0]} alt="" width={22} height={22} className="h-[22px] w-[22px] rounded object-contain" loading="lazy" />
                        )}
                        <span className="break-words text-[14.5px] font-extrabold text-navy-900">{f.airlines.join(" · ") || "—"}</span>
                        {tag && <span className="rounded-full bg-sun-100 px-2 py-0.5 text-[11.5px] font-bold text-sun-800">{tag}</span>}
                      </p>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className="font-display text-[18px] font-extrabold leading-tight text-navy-900" dir="ltr" data-c2-fc-price={f.price}>
                        {money(f.price, cur)}
                      </p>
                      {list && list.travelers > 1 && <p className="text-[11.5px] text-navy-500">{fill(t.fcFor, { n: list.travelers })}</p>}
                      {f.roundTripFare && <p className="text-[11.5px] text-navy-500">{t.fcRoundFare}</p>}
                    </div>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {f.legs.map((l, i) => (
                      <li key={i} className="rounded-xl bg-mist-50 px-2.5 py-1.5 text-[13px] text-navy-800">
                        <span className="me-1.5 font-bold text-navy-500">{legLabels[i]}</span>
                        <span className="font-bold" dir="ltr">
                          {l.depTime} {l.depCode}
                        </span>{" "}
                        {arrow}{" "}
                        <span className="font-bold" dir="ltr">
                          {l.arrTime} {l.arrCode}
                          {l.plusDays > 0 ? ` +${l.plusDays}` : ""}
                        </span>
                        <span className="block text-[12px] text-navy-500">
                          {[l.depDay, l.duration, stopsText(l.stops.length), l.stops.map((x) => x.city).filter(Boolean).join("، ")].filter(Boolean).join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {s.main && s.all.length > 1 ? (
                      <button type="button" aria-expanded={pricesOpen} onClick={() => setOpen(pricesOpen ? null : f.id)} className={`${btnSun} flex-1 gap-1.5`} data-c2-fc-prices={f.id}>
                        {pricesOpen ? t.fcHidePrices : `${t.fcBook} · ${fill(t.fcAllPrices, { n: s.all.length })}`}
                      </button>
                    ) : s.main ? (
                      <a
                        href={s.main}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => exit(`${f.airlines[0] ?? ""} ${money(f.price, cur)}`.trim(), s.main!)}
                        className={`${btnSun} flex-1 gap-1.5`}
                        data-c2-fc-book={f.id}
                      >
                        {t.fcBook}
                        <span aria-hidden="true">{arrow}</span>
                      </a>
                    ) : s.loading ? (
                      <span className={`${btnLine} flex-1 gap-2 opacity-80`} aria-busy="true" data-c2-fc-preparing>
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-navy-400 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
                        {t.fcPreparing}
                      </span>
                    ) : (
                      <a href={full} target="_blank" rel="noopener noreferrer" onClick={() => onFullPage(full)} className={`${btnLine} flex-1`} data-c2-fc-nolink>
                        {t.fcNoLink}
                      </a>
                    )}
                  </div>
                  {pricesOpen && (
                    <ul className="mt-2 divide-y divide-mist-100 rounded-xl ring-1 ring-mist-200" data-c2-fc-sellers={f.id}>
                      {s.all.map((x) => (
                        <li key={x.name} className="flex items-center gap-2 px-3 py-2">
                          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-navy-900">{x.name}</span>
                          {x.price !== null && (
                            <span className="text-[13.5px] font-bold text-navy-900" dir="ltr">
                              {money(x.price, cur)}
                            </span>
                          )}
                          <a
                            href={x.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => exit(x.name, x.href)}
                            className="inline-flex min-h-[44px] items-center rounded-xl bg-sun-400 px-3 text-[13px] font-bold text-navy-990 hover:bg-sun-300"
                            data-c2-fc-seller={x.name}
                          >
                            {t.book}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {list && list.fitsCount > 0 && (
          <p className="px-1 text-[12px] text-navy-500" data-c2-fc-count>
            {fill(list.budget > 0 ? t.fcCount : t.fcCountNoBudget, { shown: shown.length, all: list.fitsCount })}
          </p>
        )}
      </div>
    </CardFrame>
  );
}
