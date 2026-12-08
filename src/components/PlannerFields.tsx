"use client";

import { useState } from "react";
import type { Locale } from "@/lib/types";
import Icon, { type IconName } from "@/components/ui/Icon";
import CurrencySelect from "@/components/CurrencySelect";

/**
 * The furniture both homepage planners share.
 *
 * Flights and hotels are two forms now, not one form with a switch in it —
 * but they sit in the same panel, one tap apart, and a label, a switch or a
 * budget box that looked different in each would make the second one feel
 * like another site. So the pieces live here, once.
 */

/**
 * Digits as a Saudi keyboard types them.
 *
 * An Arabic keyboard layout types ٥٠٠٠, not 5000, and a number field that
 * silently rejects those digits looks broken to exactly the audience this
 * site is for. Arabic-Indic and Persian digits are folded to Western ones,
 * and anything that isn't a digit is dropped.
 */
export function toDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 9);
}

export function nightsBetween(a: string, b: string) {
  const t1 = new Date(a).getTime();
  const t2 = new Date(b).getTime();
  return Math.max(1, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

/** A field's caption, with the icon that says what the field is. */
export function FieldLabel({
  icon,
  children,
  htmlFor,
  dark,
}: {
  icon: IconName;
  children: React.ReactNode;
  htmlFor?: string;
  dark: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-1.5 flex items-center gap-1.5 text-xs font-bold ${dark ? "text-white/70" : "text-navy-700"}`}
    >
      <Icon name={icon} className={`h-3.5 w-3.5 ${dark ? "text-sun-400" : "text-sun-600"}`} />
      {children}
    </label>
  );
}

/**
 * An on/off preference, drawn as a switch.
 *
 * A switch says "this changes a setting" where a checkbox says "tick the
 * ones that apply", and these are settings. Underneath it is still a real
 * checkbox, so keyboards and screen readers get the native behaviour.
 */
export function Toggle({
  id,
  checked,
  onChange,
  icon,
  children,
  dark,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  icon: IconName;
  children: React.ReactNode;
  dark: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={`flex cursor-pointer items-center gap-2.5 text-sm ${dark ? "text-white/85" : "text-navy-800"}`}
    >
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-sun-400 peer-focus-visible:ring-offset-2 ${
          dark ? "peer-focus-visible:ring-offset-navy-990" : ""
        } ${checked ? "bg-sun-400" : dark ? "bg-white/20" : "bg-mist-300"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            checked ? "start-[1.125rem]" : "start-0.5"
          }`}
        />
      </span>
      <Icon name={icon} className={`h-4 w-4 ${dark ? "text-white/60" : "text-navy-500"}`} />
      <span className="leading-snug">{children}</span>
    </label>
  );
}

/**
 * Amount and currency, as one answer in one box.
 *
 * The amount is grouped as it is typed (5,000 rather than 5000) and accepts
 * the digits an Arabic keyboard produces.
 */
export function BudgetInput({
  id,
  locale,
  dark,
  label,
  placeholder,
  currencyLabel,
  value,
  onChange,
  currency,
  onCurrencyChange,
  error,
  hint,
  bare = false,
  flat,
}: {
  /** The short forms (Wego's look): an icon, this caption, the amount — no box. */
  flat?: string;
  /** No caption above: the box's own hint names it (the short forms). */
  bare?: boolean;
  /** Under an optional budget: why it is worth filling in. */
  hint?: string;
  id: string;
  locale: Locale;
  dark: boolean;
  label: string;
  placeholder: string;
  currencyLabel: string;
  value: string;
  onChange: (digits: string) => void;
  currency: string;
  onCurrencyChange: (c: string) => void;
  error?: string;
}) {
  return (
    flat !== undefined ? (
      <div data-field="budget" className={`flex min-w-0 items-center gap-2.5 px-3.5 py-2.5 ${error ? "rounded-lg ring-1 ring-rose-400" : ""}`}>
        <Icon name="wallet" className={`h-5 w-5 shrink-0 ${dark ? "text-sun-400" : "text-sun-600"}`} />
        <div className="min-w-0 flex-1">
          {/* A phone's half row leaves ~90 px of text width. The amount
              keeps the whole width; the caption keeps its full word (it was
              cut to «الـ…» by a fixed-width currency box, audit 4 Dec) and
              the currency box takes only what is left on that line. */}
          {/* Caption and currency side by side, the caption taking what the
              currency leaves. The old way reserved room with pe-16 under an
              absolute currency box, but the Arabic rule `[dir=rtl] .truncate`
              (globals.css) overrides that padding, and phones force every
              <select> to 16px (no iOS zoom on focus): at 360 px «SAR» was
              drawn over «الميزانية» (owner 8 Dec, item 3, Android). Now the
              code is shown at 11px by a plain span and the real <select> lies
              over it unseen, out of the flow, so neither rule can change the
              row (its height stays the caption's, as the 5 Dec fix wanted). */}
          <div className="flex min-w-0 items-center gap-1">
            <label htmlFor={id} className={`min-w-0 flex-1 break-words text-[11px] font-semibold leading-tight ${dark ? "text-white/55" : "text-navy-500"}`}>
              {flat}
            </label>
            <span
              className={`relative flex shrink-0 items-center gap-0.5 rounded text-[11px] font-bold leading-none focus-within:ring-2 focus-within:ring-sun-400 ${dark ? "text-white/80" : "text-navy-700"}`}
            >
              <span aria-hidden="true" dir="ltr">
                {currency}
              </span>
              <Icon name="chevron" className={`pointer-events-none h-3 w-3 ${dark ? "text-white/60" : "text-navy-500"}`} />
              <CurrencySelect
                className="absolute -inset-x-1.5 -inset-y-1.5 cursor-pointer appearance-none opacity-0"
                value={currency}
                onChange={onCurrencyChange}
                label={currencyLabel}
              />
            </span>
          </div>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder={placeholder}
            className={`block w-full min-w-0 bg-transparent text-[14px] font-bold tabular-nums outline-none ${dark ? "text-white placeholder:text-white/40" : "text-navy-950 placeholder:text-navy-400"} ${locale === "ar" ? "text-right placeholder:text-right" : "text-left"} placeholder:font-semibold`}
            value={value ? Number(value).toLocaleString("en-US") : ""}
            aria-label={label}
            aria-invalid={Boolean(error)}
            onChange={(e) => onChange(toDigits(e.target.value))}
          />
        </div>
      </div>
    ) : (
    <div data-field="budget">
      {!bare && (
        <FieldLabel dark={dark} icon="wallet" htmlFor={id}>
          {label}
        </FieldLabel>
      )}
      <div
        className={`flex items-stretch overflow-hidden rounded-xl border transition focus-within:ring-2 ${
          dark
            ? "border-white/20 bg-white/10 backdrop-blur-md focus-within:border-sun-400 focus-within:ring-sun-400/30 hover:border-white/30"
            : "border-gray-200 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-brand-100"
        } ${error ? (dark ? "border-rose-300" : "border-red-400") : ""}`}
      >
        {/* The hint is drawn over the box and scales to its width (two lines
            on the narrowest boxes), so the whole sentence always shows
            («ميزانية الطيران لكل المسافرين» was cut to «زانية…» on phones —
            a native placeholder can neither shrink nor wrap). */}
        <div className="@container relative min-w-0 flex-1">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            className={`w-full bg-transparent px-3 py-2.75 text-sm font-semibold tabular-nums outline-none sm:px-4 ${
              dark ? "text-white" : "text-gray-800"
            } ${locale === "ar" ? "text-right" : "text-left"}`}
            value={value ? Number(value).toLocaleString("en-US") : ""}
            aria-label={`${label} — ${placeholder}`}
            aria-invalid={Boolean(error)}
            onChange={(e) => onChange(toDigits(e.target.value))}
          />
          {!value && (
            <span
              aria-hidden="true"
              dir={locale === "ar" ? "rtl" : "ltr"}
              className={`pointer-events-none absolute inset-y-0 start-0 end-0 flex items-center overflow-hidden px-3 text-[length:clamp(11px,6.2cqi,14px)] leading-[1.15] sm:px-4 ${
                dark ? "text-white/55" : "text-gray-400"
              }`}
            >
              {placeholder}
            </span>
          )}
        </div>
        <CurrencySelect
          className={`cursor-pointer border-s bg-transparent px-2.5 text-sm font-bold outline-none ${
            dark ? "border-white/15 text-white" : "border-gray-200 text-navy-800"
          }`}
          value={currency}
          onChange={onCurrencyChange}
          label={currencyLabel}
        />
      </div>
      {error ? (
        <p role="alert" className={`mt-1.5 text-xs font-semibold ${dark ? "text-rose-300" : "text-red-600"}`}>
          {error}
        </p>
      ) : (
        hint && <p className={`mt-1.5 text-xs ${dark ? "text-white/60" : "text-navy-500"}`}>{hint}</p>
      )}
    </div>
    )
  );
}

/**
 * The two tabs on the panel's top edge — "I know where" / "suggest one".
 *
 * Lifted half out of the panel so they read as the thing everything below
 * depends on. Solid, not translucent: they overlap the photograph and have
 * to stay legible over any of them.
 */
export function EdgeTabs<T extends string>({
  dark,
  label,
  value,
  onChange,
  tabs,
}: {
  dark: boolean;
  label: string;
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; icon: IconName; title: string; hint: string }[];
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`relative z-10 mx-auto -mt-9 mb-6 grid w-full max-w-xl grid-cols-2 gap-1.5 rounded-2xl p-1.5 shadow-[0_12px_32px_-12px_rgba(4,24,47,0.6)] ring-1 ${
        dark ? "bg-navy-990 ring-white/15" : "bg-white ring-mist-200"
      }`}
    >
      {tabs.map((t) => {
        const active = value === t.value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`flex min-w-0 items-center justify-center gap-2.5 rounded-xl px-2 py-2.5 text-center min-[360px]:px-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 sm:px-4 ${
              active
                ? "bg-sun-400 text-navy-950 shadow-[var(--shadow-sun)]"
                : dark
                  ? "text-white/80 hover:bg-white/10 hover:text-white"
                  : "text-navy-700 hover:bg-mist-50"
            }`}
          >
            <span
              className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-full sm:flex ${
                active ? "bg-navy-950/10" : dark ? "bg-white/10" : "bg-mist-100"
              }`}
            >
              <Icon name={t.icon} className="h-[1.125rem] w-[1.125rem]" />
            </span>
            <span className="min-w-0">
              {/* On a phone the title may take two lines: "I know my
                  destination" ran out of its tab in English (owner, 29 Oct). */}
              <span className="flex items-center justify-center gap-1.5 text-sm font-extrabold leading-tight [text-wrap:balance] sm:whitespace-nowrap sm:text-base">
                <Icon name={t.icon} className="h-4 w-4 shrink-0 max-[359px]:hidden sm:hidden" />
                <span className="min-w-0">{t.title}</span>
              </span>
              <span
                className={`hidden text-2xs leading-snug sm:block sm:truncate sm:text-xs ${active ? "text-navy-950/70" : "opacity-60"}`}
              >
                {t.hint}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}


/**
 * The optional preferences, folded into one card the traveller opens.
 *
 * Laid out in full they made the form a screen taller than it needs to be,
 * and most searches change none of them. Folded, the card still says what
 * it holds and — once something is chosen — what is chosen ("طيران مباشر ·
 * آسيا"), so nothing set is ever out of sight. It opens by itself when a
 * search arrives with preferences already set. The gold edge is there so
 * it reads as something to open, not as a footnote.
 */
export function PreferencesPanel({
  dark,
  title,
  hint,
  chosen,
  children,
}: {
  dark: boolean;
  title: string;
  /** Shown when nothing is chosen: "اختيارية · اضغط لتخصيص بحثك". */
  hint: string;
  /** Labels of what is chosen, in order. */
  chosen: string[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(chosen.length > 0);
  return (
    <div
      className={`mt-5 overflow-hidden rounded-2xl ring-1 transition ${
        dark
          ? open
            ? "bg-white/[0.06] ring-sun-400/50"
            : "bg-white/[0.04] ring-sun-400/30"
          : open
            ? "bg-sun-50/70 ring-sun-300"
            : "bg-sun-50/50 ring-sun-200"
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sun-400"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-400 text-navy-950" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-[1.1rem] w-[1.1rem]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-extrabold ${dark ? "text-white" : "text-navy-900"}`}>{title}</span>
          <span className={`block text-xs font-semibold leading-snug ${chosen.length ? (dark ? "text-sun-300" : "text-sun-800") : dark ? "text-white/55" : "text-navy-500"}`}>
            {chosen.length ? chosen.join(" · ") : hint}
          </span>
        </span>
        {chosen.length > 0 && (
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-sun-400 px-1.5 text-xs font-extrabold text-navy-950">
            {chosen.length}
          </span>
        )}
        <svg
          viewBox="0 0 24 24"
          className={`h-5 w-5 shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""} ${dark ? "text-white/70" : "text-navy-500"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {/* grid-rows 0fr → 1fr: the card grows to its content, smoothly. */}
      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden" inert={!open}>
          <div className={`flex flex-col gap-4 border-t px-3.5 pb-4 pt-3.5 ${dark ? "border-white/10" : "border-sun-200"}`}>{children}</div>
        </div>
      </div>
    </div>
  );
}

/** A row of choice chips — the same look for stars, room type, continents. */
export function ChoiceChips<T extends string | number>({
  dark,
  options,
  isOn,
  onPick,
}: {
  dark: boolean;
  options: { value: T; label: string; disabled?: boolean }[];
  isOn: (v: T) => boolean;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = isOn(o.value);
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            onClick={() => onPick(o.value)}
            className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-bold ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 disabled:cursor-not-allowed disabled:opacity-40 ${
              on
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

/**
 * How many rooms (owner, 27 Oct): a − / + stepper after the travellers. One
 * room per adult at most — every room needs a grown-up to book it.
 */
export function RoomsStepper({
  dark,
  value,
  max,
  onChange,
  label,
  less,
  more,
}: {
  dark: boolean;
  value: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
  less: string;
  more: string;
}) {
  const btn = `grid h-10 w-10 place-items-center rounded-full text-lg font-black transition disabled:opacity-35 ${
    dark ? "bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20" : "bg-white text-navy-900 ring-1 ring-mist-300 hover:ring-navy-400"
  }`;
  return (
    <div>
      <FieldLabel dark={dark} icon="bed">
        {label}
      </FieldLabel>
      <div
        className={`flex h-12 items-center justify-between rounded-xl px-2 ring-1 ${dark ? "bg-white/[0.06] ring-white/15" : "bg-white ring-mist-200"}`}
      >
        <button type="button" className={btn} aria-label={less} disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>
          −
        </button>
        <output aria-live="polite" className={`font-display text-lg font-extrabold ${dark ? "text-white" : "text-navy-950"}`}>
          {value}
        </output>
        <button type="button" className={btn} aria-label={more} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          +
        </button>
      </div>
    </div>
  );
}
