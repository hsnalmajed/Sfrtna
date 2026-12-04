"use client";

import { useState } from "react";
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
      className={`inline-flex max-w-full rounded-full p-0.5 ring-1 ${dark ? "bg-white/[0.06] ring-white/15" : "bg-mist-50 ring-mist-200"}`}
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
 * «اقترح لي وجهة»: off, a bright pill beside the destination that catches
 * the eye; on, it takes the destination's place and says what we will do,
 * with one tap back. Everything else the traveller filled stays.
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
  t: { cta: string; sub: string; on: string; off: string };
}) {
  if (on)
    return (
      <div
        className={`flex min-h-[2.8rem] items-center gap-2.5 rounded-xl px-3.5 py-2 ring-1 ${
          dark ? "bg-sun-400/15 ring-sun-400/60" : "bg-sun-50 ring-sun-300"
        }`}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sun-400 text-navy-950">
          <Icon name="compass" className="h-4 w-4" strokeWidth={2.4} />
        </span>
        <p className={`min-w-0 flex-1 text-[13px] font-bold leading-snug ${dark ? "text-white" : "text-navy-950"}`}>{t.on}</p>
        <button
          type="button"
          onClick={() => onChange(false)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
            dark ? "text-white/85 ring-white/25 hover:bg-white/10" : "text-navy-700 ring-mist-300 hover:bg-white"
          }`}
        >
          ✕ {t.off}
        </button>
      </div>
    );
  return (
    <button
      type="button"
      onClick={() => onChange(true)}
      className="group flex w-full items-center gap-2.5 rounded-xl bg-gradient-to-l from-sun-300 to-sun-500 px-3.5 py-2.5 text-start text-navy-950 shadow-[var(--shadow-sun)] transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-300 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-990"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy-950/90 text-sun-300">
        <Icon name="compass" className="h-4 w-4" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold leading-tight">✨ {t.cta}</span>
        <span className="block text-[11.5px] font-semibold leading-tight text-navy-950/70">{t.sub}</span>
      </span>
      <Icon name="chevron" className="h-4 w-4 -rotate-90 rtl:rotate-90" />
    </button>
  );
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
}: {
  dark: boolean;
  options: { value: T; label: string }[];
  isOn: (v: T) => boolean;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = isOn(o.value);
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(o.value)}
            className={`min-h-9 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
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
