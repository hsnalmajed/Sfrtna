"use client";

import { useEffect, useRef } from "react";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { intentWords } from "@/components/companion/CompanionStart";
import Icon, { type IconName } from "@/components/ui/Icon";
import ScrollRow from "@/components/ui/ScrollRow";
import type { Trip, TripPart } from "@/lib/companion2/trip";
import { START_GROUPS, type Tool } from "@/lib/companion2/journey";
import { airportShort } from "@/lib/airports";

export const TOOL_ICON: Record<Tool, IconName> = {
  flights: "plane",
  hotels: "hotel",
  hotel: "bell",
  combo: "luggage",
  suggest: "compass",
  suggestHotel: "bed",
  budget: "wallet",
  plan: "map",
  activities: "ticket",
  services: "route",
  seasons: "sun",
  visa: "idCard",
  currency: "coins",
  destinations: "globe",
  esim: "phone",
  car: "car",
};

/** A service's name on the start screen and the next steps («خدمات السفر» reads «التوصيل»: transfers are its priced part). */
export function toolWord(tool: Tool, d: ReturnType<typeof useDictionary>): string {
  const t = d.companion2;
  if (tool === "destinations") return t.toolDestinations;
  if (tool === "esim") return t.toolEsim;
  if (tool === "car") return t.toolCar;
  if (tool === "services") return t.toolServices;
  if (tool === "hotels") return t.toolHotels;
  return intentWords(d.companion)[tool][0];
}

export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

const day = (iso: string, locale: Locale) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", { day: "numeric", month: "short" });

export function placeOf(trip: Trip): string {
  return trip.city?.label ?? trip.country?.label ?? "";
}

/** One part of the trip as the bar reads it ("" = not known). */
export function partText(part: TripPart, trip: Trip, locale: Locale, t: ReturnType<typeof useDictionary>["companion2"]): string {
  switch (part) {
    case "place":
      return placeOf(trip);
    case "dates":
      return trip.dates?.depart ? `${day(trip.dates.depart, locale)}${trip.dates.ret ? ` – ${day(trip.dates.ret, locale)}` : ""}` : "";
    case "travelers": {
      const p = trip.travelers?.party;
      return p ? fill(t.paxN, { n: p.adults + p.childrenAges.length + p.infants }) : "";
    }
    case "origin":
      return trip.origin ? airportShort(trip.origin.code, trip.origin.label, locale) : "";
    case "budget":
      return trip.budget ? `${Number(trip.budget.amount).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US")} ${trip.budget.currency}` : "";
  }
}

export const PART_ICON: Record<TripPart, IconName> = { place: "pin", dates: "calendar", travelers: "users", origin: "takeoff", budget: "wallet" };

/** The trip, always in view under the title: each part changes with one tap; a missing one is offered. */
export function TripBar({ trip, locale, onEdit, booked = [], onSummary, summaryBadge = "", onFinish }: { trip: Trip; locale: Locale; onEdit: (p: TripPart) => void; booked?: Tool[]; onSummary?: () => void; summaryBadge?: string; onFinish?: () => void }) {
  const d = useDictionary();
  const t = d.companion2;
  const label: Record<TripPart, string> = { place: t.partPlace, dates: t.partDates, travelers: t.partTravelers, origin: t.partOrigin, budget: t.partBudget };
  // Owner 17 Dec: destination · dates · travellers always; where from and the budget once known.
  const parts: TripPart[] = (["place", "dates", "travelers", "origin", "budget"] as TripPart[]).filter((p) => p === "place" || p === "dates" || p === "travelers" || partText(p, trip, locale, t));
  return (
    <ScrollRow tone="dark" className="flex gap-1.5 px-3 py-2" data-c2-tripbar>
      {parts.map((p) => {
        const text = partText(p, trip, locale, t);
        return (
          <button
            key={p}
            type="button"
            onClick={() => onEdit(p)}
            data-c2-part={p}
            data-known={text ? "1" : "0"}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition ${
              text ? "bg-white/12 text-white ring-1 ring-white/25 hover:bg-white/20" : "border border-dashed border-sun-300/70 text-sun-200 hover:bg-white/10"
            }`}
          >
            <Icon name={PART_ICON[p]} className="h-3.5 w-3.5 shrink-0" />
            <span className={p === "place" ? "max-w-[11rem] truncate" : "whitespace-nowrap"}>{text || fill(t.partMissing, { part: label[p] })}</span>
          </button>
        );
      })}
      {/* What he said he booked, after the trip's parts. */}
      {booked.map((b) => (
        <span key={b} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-3 text-[13px] font-bold text-emerald-100 ring-1 ring-emerald-300/40" data-c2-booked-chip={b}>
          ✓ {toolWord(b, d)}
        </span>
      ))}
      {onSummary && (
        <button type="button" onClick={onSummary} className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-sun-400 px-3 text-[13px] font-bold text-navy-990 hover:bg-sun-300" data-c2-bar-summary>
          {t.p1MyTrip}
          {summaryBadge && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-navy-900 px-1 text-[11px] text-white">{summaryBadge}</span>}
        </button>
      )}
      {onFinish && (
        <button type="button" onClick={onFinish} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-bold text-white ring-1 ring-white/40 hover:bg-white/10" data-c2-bar-finish>
          ✓ {t.p1Finish}
        </button>
      )}
    </ScrollRow>
  );
}

/** A start-screen service's name and its one line (owner 17 Dec, phase 1). */
export function toolCard(tool: Tool, d: ReturnType<typeof useDictionary>): [string, string] {
  const p1 = d.companion2.p1Tools as Record<string, readonly [string, string]>;
  const own = p1[tool];
  return own ? [own[0], own[1]] : [toolWord(tool, d), ""];
}

/**
 * Every service, in the owner's three groups: book · plan · get ready (owner
 * 17 Dec, phase 1): each one a clear name and one line saying what it does —
 * big targets on a phone, two columns on a wider screen.
 */
export function ToolGrid({ onPick, compact = false }: { onPick: (i: Tool) => void; compact?: boolean }) {
  const d = useDictionary();
  const t = d.companion2;
  const group = { book: t.p1GroupBook, plan: t.p1GroupPlan, ready: t.p1GroupReady };
  return (
    <div className="space-y-4" data-c2-tools>
      {START_GROUPS.map((g) => (
        <div key={g.key} data-c2-group={g.key}>
          <p className="mb-2 px-1 font-display text-[15px] font-extrabold text-navy-900">{group[g.key]}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {g.tools.map((i) => {
              const [name, line] = toolCard(i, d);
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => onPick(i)}
                    data-intent={i}
                    className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl bg-white px-3 text-start ring-1 ring-mist-200 transition hover:ring-navy-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50 ${compact ? "py-2" : "py-2.5"}`}
                  >
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${g.key === "book" ? "bg-sun-100 text-sun-800" : "bg-navy-50 text-navy-700"}`}>
                      <Icon name={TOOL_ICON[i]} className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-extrabold leading-snug text-navy-900">{name}</span>
                      {line && <span className="mt-0.5 block text-[12.5px] leading-snug text-navy-600">{line}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Next steps for this trip, just over the box (the right place for them: where the next thing is typed). */
export function NextChips({ tools, examples, onPick, onExample }: { tools: Tool[]; examples: readonly string[]; onPick: (i: Tool) => void; onExample: (s: string) => void }) {
  const d = useDictionary();
  if (!tools.length && !examples.length) return null;
  const chip =
    "inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3 text-[13px] font-semibold text-navy-800 ring-1 ring-navy-200 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50";
  return (
    <ScrollRow className="flex gap-1.5 px-3 pt-2" data-c2-next>
      {tools.map((i) => (
        <button key={i} type="button" className={chip} onClick={() => onPick(i)} data-next={i}>
          <Icon name={TOOL_ICON[i]} className="h-4 w-4 text-navy-600" />
          {toolWord(i, d)}
        </button>
      ))}
      {!tools.length &&
        examples.map((e) => (
          <button key={e} type="button" className={chip} onClick={() => onExample(e)} data-example>
            {e}
          </button>
        ))}
    </ScrollRow>
  );
}

/** A sheet from the bottom on a phone, a centred panel on a computer; Escape and the backdrop close it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useDictionary().companion2;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-navy-990/55 sm:items-center" onClick={onClose} data-c2-sheet>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="app-sheet max-h-[88svh] w-full overflow-y-auto rounded-t-3xl bg-mist-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl outline-none sm:max-w-lg sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-[18px] font-extrabold text-navy-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="grid h-11 w-11 place-items-center rounded-xl text-navy-600 hover:bg-navy-100" data-c2-close>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** The fixed actions at the bottom: always the same four, always in the same place. */
export function ActionBar({ canBack, canEdit = true, onBack, onEdit, onSummary, onNew, onFinish, summaryBadge }: { canBack: boolean; canEdit?: boolean; onBack: () => void; onEdit: () => void; onSummary: () => void; onNew: () => void; onFinish?: () => void; summaryBadge: string }) {
  const t = useDictionary().companion2;
  const item =
    "flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold text-navy-700 hover:bg-navy-50 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sun-400";
  return (
    <nav className={`grid ${onFinish ? "grid-cols-5" : "grid-cols-4"} border-t border-mist-200 bg-white`} aria-label={t.title} data-c2-actions>
      <button type="button" className={item} onClick={onBack} disabled={!canBack} data-c2-action="back">
        <span aria-hidden className="text-[17px] leading-none">↩</span>
        {t.back}
      </button>
      <button type="button" className={item} onClick={onEdit} disabled={!canEdit} data-c2-action="edit">
        <Icon name="calendar" className="h-[18px] w-[18px]" />
        {t.editTrip}
      </button>
      <button type="button" className={`${item} relative`} onClick={onSummary} data-c2-action="summary">
        <Icon name="luggage" className="h-[18px] w-[18px]" />
        {t.summary}
        {summaryBadge && <span className="absolute top-1.5 start-[58%] rounded-full bg-sun-400 px-1.5 text-[10px] font-bold text-navy-990">{summaryBadge}</span>}
      </button>
      <button type="button" className={item} onClick={onNew} data-c2-action="new">
        <span aria-hidden className="text-[18px] leading-none">＋</span>
        {t.newTrip}
      </button>
      {onFinish && (
        <button type="button" className={item} onClick={onFinish} data-c2-action="finish">
          <Icon name="check" className="h-[18px] w-[18px]" />
          {t.finish}
        </button>
      )}
    </nav>
  );
}
