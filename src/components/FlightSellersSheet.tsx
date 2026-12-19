"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { Dictionary } from "@/lib/dictionaries";
import type { SellerRow } from "@/lib/sellerList";
import { countLabel } from "@/lib/format";

/**
 * «احجز» (owner 19 Dec 2026, every product): the card shows the cheapest
 * price; pressing it lists EVERY site that sells this very flight, each with
 * its own live price and its own button, cheapest first — none left out, none
 * without a price. The buttons are real links, so a tap opens the seller in a
 * new tab and the companion's sheet (FlightSheet) still notices it.
 */
export default function FlightSellersSheet({
  title,
  trip,
  rows,
  loading,
  t,
  money,
  onPick,
  onWindow,
  onClose,
}: {
  /** The airline(s). */
  title: string;
  /** Each way in one line: «08:00 RUH → 12:00 IST». */
  trip: string[];
  rows: SellerRow[];
  /** More sites are still answering. */
  loading: boolean;
  t: Dictionary["results"];
  money: (n: number) => string;
  onPick: (x: SellerRow) => void;
  /** The partner's own offers window, when its sites could not be read here. */
  onWindow?: () => void;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    // A class, not an inline style: the partner's window saves and restores
    // the inline one while its offers are read.
    document.documentElement.classList.add("sfr-sheet-open");
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("sfr-sheet-open");
      before?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (!panel.current?.contains(e.target as Node)) onClose();
      }}
    >
      <div className="absolute inset-0 bg-navy-990/70 backdrop-blur-sm" aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        data-sellers-sheet={rows.length}
        data-loading={loading || undefined}
        className="relative flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-start gap-3 border-b border-mist-200 p-4">
          <div className="min-w-0 flex-1">
            <p id={headingId} className="font-display text-base font-extrabold text-navy-950">
              {t.sellersTitle}
              {rows.length > 0 && (
                <span className="ms-2 inline-block rounded-full bg-mist-100 px-2.5 py-0.5 text-xs font-bold text-navy-700">
                  {countLabel(rows.length, { one: t.sellersOne, two: t.sellersTwo, few: t.sellersFew, many: t.sellersMany })}
                </span>
              )}
            </p>
            <p className="mt-1 text-sm font-bold text-navy-800">{title}</p>
            {trip.map((x) => (
              <p key={x} className="text-xs text-navy-600">
                <bdi>{x}</bdi>
              </p>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.sellersClose}
            className="-me-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-navy-500 transition hover:bg-mist-100 hover:text-navy-900"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="divide-y divide-mist-100">
            {rows.map((x, i) => (
              <li key={x.name} className="flex items-center gap-3 px-4 py-3" data-seller={x.name}>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-bold text-navy-900">
                    <bdi>{x.name}</bdi>
                  </p>
                  {(i === 0 || x.airline) && (
                    <p className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                      {i === 0 && !loading && <span className="rounded-full bg-sun-100 px-2 py-0.5 text-navy-900">{t.sellersCheapest}</span>}
                      {x.airline && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">{t.sellerAirline}</span>}
                    </p>
                  )}
                </div>
                <p className="shrink-0 font-display text-base font-black text-navy-950">
                  <bdi dir="ltr">{money(x.price)}</bdi>
                </p>
                <a
                  href={x.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-partner={x.ours ? x.name : "seller"}
                  data-placement="flight_sellers"
                  onClick={() => onPick(x)}
                  aria-label={`${t.sellerBook} — ${x.name}`}
                  className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-4 text-sm font-extrabold text-navy-950 transition ${
                    i === 0 ? "bg-sun-400 hover:bg-sun-300" : "bg-mist-100 ring-1 ring-mist-200 hover:bg-mist-200"
                  }`}
                >
                  {t.sellerBook}
                </a>
              </li>
            ))}
          </ul>
          {loading && (
            <p className="flex items-center gap-2 px-4 py-4 text-sm font-semibold text-navy-700" aria-live="polite">
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sun-500 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
              {t.sellersLoading}
            </p>
          )}
          {!loading && onWindow && (
            <div className="space-y-3 px-4 py-4">
              {rows.length === 0 && <p className="text-sm font-semibold text-navy-700">{t.sellersNone}</p>}
              <button type="button" onClick={onWindow} className="min-h-11 w-full rounded-xl bg-sun-400 px-4 text-sm font-extrabold text-navy-950 hover:bg-sun-300">
                {t.sellersWindow}
              </button>
            </div>
          )}
        </div>
        <p className="border-t border-mist-100 bg-mist-50 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3 text-xs leading-5 text-navy-600">{t.sellersHint}</p>
      </div>
    </div>,
    document.body
  );
}
