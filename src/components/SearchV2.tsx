"use client";

import { useEffect, useRef, useState } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";

/**
 * Pieces of the shorter search forms (owner, 4 Dec: «professional, tidy and
 * elegant, like Wego and Booking, in our own look»). One box of fields with
 * an icon in each instead of a caption over each, the less-asked choices
 * folded, and the «suggest a destination» switch where the destination is.
 */

/** A field with its icon drawn inside, at the start. */
export function Lead({ icon, dark, children }: { icon: IconName; dark: boolean; children: React.ReactNode }) {
  return (
    <div className="relative [&_input]:ps-10 [&>div>button:first-child]:ps-10">
      <Icon
        name={icon}
        className={`pointer-events-none absolute start-3.5 top-[1.4rem] z-[1] h-4 w-4 -translate-y-1/2 ${dark ? "text-sun-400" : "text-sun-600"}`}
      />
      {children}
    </div>
  );
}

/** The flight's route: round trip, one way, several cities — small, on one line. */
export function RouteSwitch<T extends string>({
  dark,
  value,
  onChange,
  options,
  label,
}: {
  dark: boolean;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon: IconName }[];
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex max-w-full flex-wrap rounded-[1.25rem] p-0.5 ring-1 ${dark ? "bg-white/[0.06] ring-white/15" : "bg-mist-50 ring-mist-200"}`}
    >
      {options.map((r) => {
        const active = value === r.value;
        return (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(r.value)}
            className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
              active ? (dark ? "bg-white text-navy-950" : "bg-navy-900 text-white") : dark ? "text-white/70 hover:text-white" : "text-navy-600 hover:text-navy-900"
            }`}
          >
            <Icon name={r.icon} className="hidden h-3.5 w-3.5 min-[400px]:block" />
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * «اقترح لي وجهة» as a switch the traveller turns on (owner, 4 Dec), with a
 * line that says what it does. On, the destination row reads «أي مكان».
 */
export function SuggestSwitch({
  dark,
  on,
  onChange,
  t,
}: {
  dark: boolean;
  on: boolean;
  onChange: (on: boolean) => void;
  t: { cta: string; sub: string };
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-start ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
        on
          ? dark
            ? "bg-sun-400/15 ring-sun-400/70"
            : "bg-sun-50 ring-sun-400"
          : dark
            ? "bg-white/[0.04] ring-white/15 hover:ring-sun-400/50"
            : "bg-white ring-mist-200 hover:ring-sun-300"
      }`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sun-300 to-sun-500 text-navy-950 shadow-[var(--shadow-sun)]">
        <Icon name="compass" className="h-[18px] w-[18px]" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] font-extrabold leading-tight ${dark ? "text-white" : "text-navy-950"}`}>{t.cta}</span>
        <span className={`mt-0.5 block text-[11.5px] leading-snug ${dark ? "text-white/60" : "text-navy-500"}`}>{t.sub}</span>
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-sun-400" : dark ? "bg-white/20" : "bg-mist-300"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "end-0.5" : "end-[1.375rem]"}`} />
      </span>
    </button>
  );
}

/** Wego's box: one rounded card, rows parted by hairlines. */
export function Card({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  return (
    <div className={`relative rounded-2xl ring-1 ${dark ? "bg-white/[0.06] ring-white/15 divide-y divide-white/10" : "bg-white ring-mist-200 divide-y divide-mist-200 shadow-sm"}`}>
      {children}
    </div>
  );
}

/** One row: icon, small caption, then the field itself, borderless. */
export function Row({ dark, icon, caption, children, error }: { dark: boolean; icon: IconName; caption: string; children: React.ReactNode; error?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-2.5 px-3.5 py-2.5 ${error ? "rounded-lg ring-1 ring-rose-400" : ""}`}>
      <Icon name={icon} className={`h-5 w-5 shrink-0 ${dark ? "text-sun-400" : "text-sun-600"}`} />
      <div className="min-w-0 flex-1">
        <p className={`text-[11px] font-semibold ${dark ? "text-white/55" : "text-navy-500"}`}>{caption}</p>
        {children}
      </div>
    </div>
  );
}

/**
 * Two fields side by side in one row, with a hairline between — or one under
 * the other when they do not fit. Android's text size setting (the app's
 * WebView and Chrome follow it) makes every word up to 1.3× wider while the
 * screen stays 360 px: two halves then cut «الميزانية» (owner 8 Dec, item 1).
 * Each half asks for 8em, measured in its own (scaled) font, so a larger
 * text size alone moves the second field to its own line; the hairline turns
 * from a side line into a top line when that happens.
 */
export function Halves({ dark, children }: { dark: boolean; children: [React.ReactNode, React.ReactNode] }) {
  const firstRef = useRef<HTMLDivElement>(null);
  const secondRef = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);
  useEffect(() => {
    const a = firstRef.current;
    const b = secondRef.current;
    if (!a || !b || typeof ResizeObserver === "undefined") return;
    const check = () => setStacked(b.offsetTop > a.offsetTop + 2);
    const ro = new ResizeObserver(check);
    ro.observe(a);
    ro.observe(b);
    return () => ro.disconnect();
  }, []);
  return (
    <div data-stacked={stacked || undefined} className="flex flex-wrap items-stretch">
      <div ref={firstRef} className="min-w-0 flex-[1_1_8em]">
        {children[0]}
      </div>
      <div ref={secondRef} className={`min-w-0 flex-[1_1_8em] ${stacked ? "border-t" : "border-s"} ${dark ? "border-white/10" : "border-mist-200"}`}>
        {children[1]}
      </div>
    </div>
  );
}

/** The class for a text field inside a Row: no box of its own. */
export function flatInput(dark: boolean) {
  return `w-full bg-transparent p-0 text-[14px] font-bold outline-none ${dark ? "text-white placeholder:text-white/40" : "text-navy-950 placeholder:text-navy-400"} placeholder:text-[13px] placeholder:font-semibold`;
}

/** The less-asked choices, folded under one line that says how many are set. */
export function MoreFold({
  dark,
  title,
  count,
  children,
}: {
  dark: boolean;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(count > 0);
  return (
    <div className={`mt-3 rounded-xl ring-1 ${dark ? "ring-white/12 bg-white/[0.03]" : "ring-mist-200 bg-mist-50/60"}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center gap-2 px-3.5 py-2.5 text-start text-[13px] font-bold ${dark ? "text-white/85" : "text-navy-800"}`}
      >
        <Icon name="check" className={`h-4 w-4 ${dark ? "text-sun-400" : "text-sun-600"}`} />
        <span className="flex-1">{title}</span>
        {count > 0 && <span className="rounded-full bg-sun-400 px-2 py-0.5 text-[11px] font-black text-navy-950">{count}</span>}
        <Icon name="chevron" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-4 px-3.5 pb-3.5">{children}</div>}
    </div>
  );
}

/** Small chips that wrap (never scroll sideways): any number on. */
export function Chips<T extends string | number>({
  dark,
  options,
  isOn,
  onPick,
  big,
}: {
  dark: boolean;
  options: { value: T; label: string }[];
  isOn: (v: T) => boolean;
  onPick: (v: T) => void;
  /** 44 px taps (the companion's one-step cards); the forms keep the small size. */
  big?: boolean;
}) {
  return (
    <div className={`flex flex-wrap ${big ? "gap-2" : "gap-1.5"}`}>
      {options.map((o) => {
        const active = isOn(o.value);
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(o.value)}
            className={`${big ? "min-h-11 px-3.5 text-[13.5px]" : "min-h-9 px-3 text-xs"} rounded-full py-1.5 font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
              active
                ? "bg-sun-400 text-navy-950 ring-sun-400"
                : dark
                  ? "bg-white/[0.05] text-white/80 ring-white/15 hover:bg-white/10"
                  : "bg-white text-navy-700 ring-mist-200 hover:ring-navy-200"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A small caption over a group inside a fold. */
export function Caption({ dark, icon, children }: { dark: boolean; icon: IconName; children: React.ReactNode }) {
  return (
    <p className={`mb-1.5 flex items-center gap-1.5 text-xs font-bold ${dark ? "text-white/70" : "text-navy-700"}`}>
      <Icon name={icon} className={`h-3.5 w-3.5 ${dark ? "text-sun-400" : "text-sun-600"}`} />
      {children}
    </p>
  );
}

/** The search button, the same on every form. */
export function GoButton({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className={`mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-base font-extrabold transition hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
        dark
          ? "bg-sun-400 text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300 focus-visible:ring-sun-400 focus-visible:ring-offset-navy-990"
          : "bg-navy-900 text-white shadow-lg hover:bg-navy-800 focus-visible:ring-navy-400"
      }`}
    >
      <Icon name="search" className="h-5 w-5" strokeWidth={2.4} />
      {children}
    </button>
  );
}
