"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import { countLabel } from "@/lib/format";
import { formStyles, type FormTone } from "@/lib/formTone";
import Icon from "@/components/ui/Icon";

/**
 * Departure and return, chosen in one calendar.
 *
 * The native `<input type="date">` this replaces looked fine and was not.
 * Chromium renders its segments in the page's writing direction, so in an
 * Arabic form the DD/MM/YYYY box lays out right-to-left while the keyboard
 * still fills segments in visual order — type 12/11/2026 and you get the 11th
 * of December. A travel site that silently moves someone's flight by a month
 * has a worse bug than one that looks dated.
 *
 * It also could not express the thing the form is actually asking. Departure
 * and return are one decision, and two separate boxes let you pick a return
 * before the departure, or the same day twice, and then report it in a
 * validation message afterwards. A two-month grid where the second click is
 * always the return cannot produce either.
 *
 * So: no typing, one grid, and the chosen range written out in words
 * underneath — "الخميس ١٢ نوفمبر ← الثلاثاء ١٧ نوفمبر (٥ ليالٍ)" — because
 * the number a traveller is really checking is the number of nights, and no
 * date field has ever shown it.
 */

const MS_DAY = 86_400_000;

function iso(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

function parseIso(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function todayUtc(): Date {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}

function nightsBetween(a: string, b: string): number {
  const d1 = parseIso(a);
  const d2 = parseIso(b);
  if (!d1 || !d2) return 0;
  return Math.max(0, Math.round((d2.getTime() - d1.getTime()) / MS_DAY));
}

/**
 * Gregorian, with Latin digits, in Arabic.
 *
 * "ar-SA" alone would format in the Hijri calendar — 12 November would come
 * back as 21 Jumada al-Awwal, which is not the date the traveller picked and
 * not the one on their ticket.
 */
function localeTag(locale: Locale): string {
  return locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB";
}

function longDate(isoDate: string, locale: Locale): string {
  const d = parseIso(isoDate);
  if (!d) return "";
  return d.toLocaleDateString(localeTag(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** «17 ديسمبر · الخميس»: the date first, so truncation drops the weekday. */
function halfDate(isoDate: string, locale: Locale): string {
  const d = parseIso(isoDate);
  if (!d) return "";
  const tag = localeTag(locale);
  const dayMonth = d.toLocaleDateString(tag, { day: "numeric", month: "long", timeZone: "UTC" });
  const weekday = d.toLocaleDateString(tag, { weekday: "short", timeZone: "UTC" });
  return `${dayMonth} · ${weekday}`;
}

function monthTitle(year: number, month: number, locale: Locale): string {
  return new Date(Date.UTC(year, month, 1)).toLocaleDateString(localeTag(locale), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Sunday-first weekday initials, taken from the locale rather than hardcoded. */
function weekdayNames(locale: Locale): string[] {
  const fmt = new Intl.DateTimeFormat(localeTag(locale), { weekday: locale === "ar" ? "narrow" : "short", timeZone: "UTC" });
  // 2024-01-07 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 7 + i))));
}

interface MonthGrid {
  year: number;
  month: number;
  /** Leading blanks then the days, so the first lands under its weekday. */
  cells: (string | null)[];
}

function buildMonth(year: number, month: number): MonthGrid {
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(iso(new Date(Date.UTC(year, month, d))));
  return { year, month, cells };
}

export default function DateRangeInput({
  locale,
  departDate,
  returnDate,
  onChange,
  /** Hidden entirely for a one-way trip, where there is no second date. */
  withReturn = true,
  required = false,
  error,
  tone = "light",
  fareRoute,
  minDate,
  title,
  purpose = "flight",
  flat,
}: {
  locale: Locale;
  departDate: string;
  returnDate: string;
  onChange: (next: { departDate: string; returnDate: string }) => void;
  withReturn?: boolean;
  required?: boolean;
  error?: string;
  /** Only the trigger changes; the calendar popover stays light. */
  tone?: FormTone;
  /**
   * Write the cheapest fare seen under each day: out on the departure pass,
   * back on the return pass (/api/day-fares). Omitted, or with either end
   * empty, the calendar is plain.
   */
  fareRoute?: { origin: string; destination: string; currency?: string; seats?: number };
  /**
   * The first day that may be picked (YYYY-MM-DD), when later than today —
   * a multi-city flight cannot leave before the one before it.
   */
  minDate?: string;
  /** The calendar's heading for a one-date pick, e.g. "Flight 2". */
  title?: string;
  /**
   * What the two dates are: a flight (departure / return), a hotel stay
   * (check-in / check-out) or a trip plan (first / last day). Only the
   * calendar's wording changes.
   */
  purpose?: "flight" | "hotel" | "trip";
  /** The short forms (Wego's look): two halves, each its caption and day. */
  flat?: { depart: string; ret: string };
}) {
  const dict = useDictionary();
  const isAr = locale === "ar";
  const [open, setOpen] = useState(false);
  // Which end the next click sets. Always "depart" when the panel opens, so
  // a second visit starts a new range rather than editing half of the old one.
  const [picking, setPicking] = useState<"depart" | "return">("depart");
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Where the panel goes (owner, 13 Oct: the calendar was cut off inside the
  // plan sheet). It is drawn over the page, outside any box that could clip
  // it: a sheet from the bottom on a phone, under the field on a wider screen.
  const [place, setPlace] = useState<{ sheet: boolean; top: number; left: number; up: boolean } | null>(null);
  const panelId = useId();

  const realToday = useMemo(() => iso(todayUtc()), []);
  // "today" below is the first pickable day: today, or minDate when later.
  const today = minDate && minDate > realToday ? minDate : realToday;

  const [cursor, setCursor] = useState(() => {
    const start = parseIso(departDate) ?? parseIso(minDate ?? "") ?? todayUtc();
    return { year: start.getUTCFullYear(), month: start.getUTCMonth() };
  });

  // Fares seen per day, by "FROM>TO:YYYY-MM" → { "YYYY-MM-DD": price }.
  const [fareTable, setFareTable] = useState<Record<string, Record<string, number>>>({});
  const fareFrom = fareRoute ? (picking === "return" && withReturn ? fareRoute.destination : fareRoute.origin).trim() : "";
  const fareTo = fareRoute ? (picking === "return" && withReturn ? fareRoute.origin : fareRoute.destination).trim() : "";
  const fareCurrency = (fareRoute?.currency || "SAR").toUpperCase();
  // The fare is per seat; the calendar shows it for the party (adults and
  // children — each takes a seat).
  const seats = Math.max(1, fareRoute?.seats ?? 1);

  // Close on an outside click or Escape. Subscribe-only: no state is written
  // in the effect body.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const field = rootRef.current?.getBoundingClientRect();
      if (!field) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 640) return setPlace({ sheet: true, top: 0, left: 0, up: false });
      const width = Math.min(34 * 16, vw - 24);
      const height = panelRef.current?.offsetHeight ?? 420;
      const below = vh - field.bottom;
      const up = below < height + 16 && field.top > below;
      const start = isAr ? field.right - width : field.left;
      const left = Math.max(12, Math.min(start, vw - width - 12));
      setPlace({ sheet: false, top: up ? field.top - 8 : field.bottom + 8, left, up });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, isAr]);

  const months = useMemo(() => {
    const a = buildMonth(cursor.year, cursor.month);
    const nextMonth = cursor.month === 11 ? 0 : cursor.month + 1;
    const nextYear = cursor.month === 11 ? cursor.year + 1 : cursor.year;
    return [a, buildMonth(nextYear, nextMonth)];
  }, [cursor]);

  const monthKeys = months.map((m) => `${m.year}-${String(m.month + 1).padStart(2, "0")}`);
  const fareKey = (month: string) => `${fareFrom}>${fareTo}:${fareCurrency}:${month}`;
  useEffect(() => {
    if (!open || !fareFrom || !fareTo || fareFrom === fareTo) return;
    let live = true;
    for (const month of monthKeys) {
      const key = fareKey(month);
      if (key in fareTable) continue;
      const qs = new URLSearchParams({ origin: fareFrom, destination: fareTo, month, currency: fareCurrency });
      fetch(`/api/day-fares?${qs}`)
        .then((r) => (r.ok ? r.json() : { fares: {} }))
        .then((body: { fares?: Record<string, number> }) => {
          if (live) setFareTable((t) => ({ ...t, [key]: body.fares ?? {} }));
        })
        .catch(() => {
          if (live) setFareTable((t) => ({ ...t, [key]: {} }));
        });
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fareFrom, fareTo, fareCurrency, monthKeys.join(",")]);

  const visibleFares: Record<string, number> = {};
  for (const month of monthKeys) {
    for (const [day, price] of Object.entries(fareTable[fareKey(month)] ?? {})) visibleFares[day] = price * seats;
  }
  const futureFares = Object.entries(visibleFares).filter(([day]) => day >= today);
  const cheapest = futureFares.length ? Math.min(...futureFares.map(([, p]) => p)) : null;
  const dearest = futureFares.length ? Math.max(...futureFares.map(([, p]) => p)) : null;
  /** Green for the cheapest day, through amber, to orange for the dearest. */
  const fareColour = (price: number): { background: string; color: string } => {
    const t = cheapest !== null && dearest !== null && dearest > cheapest ? (price - cheapest) / (dearest - cheapest) : 0;
    const hue = Math.round(145 - t * 120);
    return { background: `hsl(${hue} 80% 90%)`, color: `hsl(${hue} 75% 26%)` };
  };
  const showFares = Boolean(fareFrom && fareTo && fareFrom !== fareTo);

  const weekdays = useMemo(() => weekdayNames(locale), [locale]);
  const nights = withReturn && departDate && returnDate ? nightsBetween(departDate, returnDate) : 0;

  function step(delta: number) {
    setCursor((c) => {
      const m = c.month + delta;
      if (m < 0) return { year: c.year - 1, month: 11 };
      if (m > 11) return { year: c.year + 1, month: 0 };
      return { year: c.year, month: m };
    });
  }

  function pick(day: string) {
    if (!withReturn) {
      onChange({ departDate: day, returnDate: "" });
      setOpen(false);
      return;
    }
    if (picking === "depart") {
      // Starting a new range always clears the old return — otherwise a
      // departure after the existing return leaves an impossible pair on
      // screen until the next click.
      onChange({ departDate: day, returnDate: "" });
      setPicking("return");
      return;
    }
    // A return on or before the departure is not a correction to warn about;
    // it is a new departure. Treating it that way is what a traveller means.
    if (day <= departDate) {
      onChange({ departDate: day, returnDate: "" });
      setPicking("return");
      return;
    }
    onChange({ departDate, returnDate: day });
    setPicking("depart");
    setOpen(false);
  }

  const summary = departDate
    ? withReturn && returnDate
      ? `${longDate(departDate, locale)} ${isAr ? "←" : "→"} ${longDate(returnDate, locale)} · ${countLabel(
          nights,
          {
            one: dict.results.nightsOne,
            two: dict.results.nightsTwo,
            few: dict.results.nightsFew,
            many: dict.results.nightsMany,
          }
        )}`
      : longDate(departDate, locale)
    : "";

  const dayClass = (day: string) => {
    const disabled = day < today;
    const isStart = day === departDate;
    const isEnd = withReturn && day === returnDate;
    const inRange =
      withReturn && departDate && returnDate && day > departDate && day < returnDate;

    if (disabled) return "text-mist-300 cursor-not-allowed";
    if (isStart || isEnd) return "bg-sun-400 font-extrabold text-navy-950";
    if (inRange) return "bg-sun-100 text-navy-800";
    return "text-navy-700 hover:bg-mist-100";
  };

  const dim = tone === "dark" ? "text-white/55" : "text-navy-500";
  const strong = tone === "dark" ? "text-white" : "text-navy-950";
  const flatHalf = (cap: string, day: string, which: "depart" | "return", ph: string) => (
    <button
      type="button"
      onClick={() => {
        setPicking(which === "return" && departDate ? "return" : "depart");
        setOpen(true);
      }}
      aria-expanded={open}
      aria-controls={panelId}
      className="flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2.5 text-start focus-visible:outline-none"
    >
      <Icon name="calendar" className={`h-5 w-5 shrink-0 ${tone === "dark" ? "text-sun-400" : "text-sun-600"}`} />
      <span className="min-w-0">
        <span className={`block text-[11px] font-semibold ${dim}`}>{cap}</span>
        {/* Day + month first: in a phone's half row a cut «الخميس، …» hid
            the day number (audit 4 Dec). The weekday follows and is the
            part dropped when space runs out. */}
        <span className={`block text-[14px] font-bold leading-snug ${day ? strong : dim}`}>{day ? halfDate(day, locale) : ph}</span>
      </span>
    </button>
  );

  return (
    <div ref={rootRef} className="relative">
      {flat ? (
        <div className={`flex items-stretch ${error ? "rounded-lg ring-1 ring-rose-400" : ""}`}>
          {flatHalf(flat.depart, departDate, "depart", dict.form.pickDate)}
          {withReturn && <span aria-hidden className={`my-2 w-px ${tone === "dark" ? "bg-white/15" : "bg-mist-200"}`} />}
          {withReturn && flatHalf(flat.ret, returnDate, "return", dict.form.pickDate)}
        </div>
      ) : (
      <button
        type="button"
        onClick={() => {
          setPicking("depart");
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        className={`${formStyles(tone).input} flex items-center justify-between gap-3 text-start ${
          error ? "!border-red-400" : ""
        }`}
      >
        <span
          className={
            departDate
              ? tone === "dark"
                ? "text-white"
                : "text-navy-900"
              : tone === "dark"
                ? "text-white/45"
                : "text-navy-400"
          }
        >
          {summary || (withReturn ? dict.form.pickDates : dict.form.pickDate)}
        </span>
        <Icon name="calendar" className={`h-4 w-4 ${tone === "dark" ? "text-white/55" : "text-navy-400"}`} />
      </button>
      )}

      {/* A hidden required field, so the browser's own form validation still
          blocks an empty submit even though there is no text input. */}
      {required && (
        <input
          type="text"
          required
          value={departDate}
          onChange={() => {}}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute h-0 w-0 opacity-0"
        />
      )}

      {open &&
        createPortal(
          <div dir={isAr ? "rtl" : "ltr"} lang={locale}>
            {place?.sheet && (
              <button
                type="button"
                aria-label={dict.nav.close}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[90] bg-navy-990/50 backdrop-blur-[1px]"
              />
            )}
        <div
          id={panelId}
          ref={panelRef}
          role="dialog"
          aria-label={withReturn ? dict.form.pickDates : dict.form.pickDate}
          style={
            place && !place.sheet
              ? { top: place.top, left: place.left, transform: place.up ? "translateY(-100%)" : undefined }
              : place
                ? undefined
                : { visibility: "hidden" }
          }
          className={
            place?.sheet
              ? "fixed inset-x-0 bottom-0 z-[91] max-h-[85svh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-[calc(1rem+var(--safe-area-inset-bottom,0px))] shadow-2xl"
              : "fixed z-[91] w-[34rem] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-mist-200 bg-white p-4 shadow-[var(--shadow-lift)]"
          }
        >
          {place?.sheet && <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-navy-900/15" aria-hidden="true" />}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={dict.form.previousMonth}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-navy-600 transition hover:bg-mist-100"
            >
              {isAr ? "›" : "‹"}
            </button>
            <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
              {withReturn ? (
                <>
                  {dict.form.pickLead}
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-black ${
                      picking === "depart" ? "bg-sun-400 text-navy-950" : "bg-sea-600 text-white"
                    }`}
                  >
                    {purpose === "flight" && <span aria-hidden="true">{picking === "depart" ? "🛫" : "🛬"}</span>}
                    {purpose === "hotel"
                      ? picking === "depart"
                        ? dict.form.legCheckIn
                        : dict.form.legCheckOut
                      : purpose === "trip"
                        ? picking === "depart"
                          ? dict.form.legTripStart
                          : dict.form.legTripEnd
                        : picking === "depart"
                          ? dict.form.legDepart
                          : dict.form.legReturn}
                  </span>
                </>
              ) : (
                (title ?? dict.form.departDate)
              )}
            </p>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={dict.form.nextMonth}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-navy-600 transition hover:bg-mist-100"
            >
              {isAr ? "‹" : "›"}
            </button>
          </div>

          <div className={`grid gap-5 ${place?.sheet ? "grid-cols-1" : "grid-cols-2"}`}>
            {months.map((m, i) => (
              <div key={`${m.year}-${m.month}`} className={i === 1 && place?.sheet ? "hidden" : undefined}>
                <p className="mb-2 text-center text-xs font-bold text-navy-700">
                  {monthTitle(m.year, m.month, locale)}
                </p>
                <div className="grid grid-cols-7 gap-0.5">
                  {weekdays.map((w, wi) => (
                    <span
                      key={wi}
                      className="pb-1 text-center text-2xs font-bold text-navy-400"
                      aria-hidden="true"
                    >
                      {w}
                    </span>
                  ))}
                  {m.cells.map((day, ci) =>
                    day === null ? (
                      <span key={`b${ci}`} />
                    ) : (
                      <button
                        key={day}
                        type="button"
                        disabled={day < today}
                        onClick={() => pick(day)}
                        aria-label={longDate(day, locale)}
                        aria-pressed={day === departDate || day === returnDate}
                        className={`flex flex-col items-center justify-center rounded-lg text-xs tabular-nums transition ${
                          showFares ? "h-11" : "h-9"
                        } ${dayClass(day)}`}
                      >
                        <span>{Number(day.slice(8))}</span>
                        {/* A colour, not a number: the fares behind it are
                            cached, not live, and were off by 20–40% on a
                            quarter of routes checked (6 Oct 2026). Which days
                            run cheaper holds up; the exact price does not. */}
                        {showFares && day >= today && visibleFares[day] !== undefined && (
                          <span
                            aria-hidden="true"
                            className={`mt-1 block h-1.5 w-5 rounded-full ${
                              visibleFares[day] === cheapest ? "!bg-emerald-600" : ""
                            }`}
                            style={visibleFares[day] === cheapest ? undefined : { background: fareColour(visibleFares[day]).color }}
                          />
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>

          {showFares && Object.keys(visibleFares).length > 0 && (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] leading-relaxed text-emerald-900 ring-1 ring-emerald-100">
              <span aria-hidden="true">💡</span>
              <span>
                {dict.form.fareLegend
                  .replace("{currency}", fareCurrency === "SAR" && isAr ? "ر.س" : fareCurrency)
                  .replace("{seats}", String(seats))}
                {picking === "return" && withReturn ? ` · ${dict.form.fareLegendReturn}` : ""}
              </span>
            </p>
          )}

          {summary && (
            <p className="mt-3 border-t border-mist-200 pt-3 text-center text-xs font-semibold text-navy-600">
              {summary}
            </p>
          )}
          {place?.sheet && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-3 w-full rounded-full bg-navy-900 py-3 text-sm font-extrabold text-white"
            >
              {dict.form.done}
            </button>
          )}
        </div>
          </div>,
          document.body
        )}

      {error && (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
