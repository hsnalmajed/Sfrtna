"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale, TravelerCounts } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import type { ClientDictionary } from "@/lib/dict/clientSections";
import { countLabel } from "@/lib/format";
import { formStyles, type FormTone } from "@/lib/formTone";
import { keepPopoverOnScreen } from "@/lib/popover";
import Icon from "@/components/ui/Icon";

const MAX_ADULTS = 9;
const MAX_CHILDREN = 6;
const MAX_INFANTS = 4;
const DEFAULT_CHILD_AGE = 6;

/**
 * "بالغان · 3 أطفال" — the party, in Arabic that a native speaker wrote.
 *
 * This used to concatenate a number and one of two words, which is how
 * English counts. It produced "2 بالغين": the three-and-up plural stuck to a
 * pair, where Arabic has a dual. Each noun now carries all four shapes and
 * the number is inside the string, because for one and two it disappears.
 */
function summarize(value: TravelerCounts, dict: ClientDictionary): string {
  const t = dict.travelers;
  const parts: string[] = [
    countLabel(value.adults, {
      one: t.adultOne,
      two: t.adultTwo,
      few: t.adultFew,
      many: t.adultMany,
    }),
  ];
  if (value.childrenAges.length > 0) {
    parts.push(
      countLabel(value.childrenAges.length, {
        one: t.childOne,
        two: t.childTwo,
        few: t.childFew,
        many: t.childMany,
      })
    );
  }
  if (value.infants > 0) {
    parts.push(
      countLabel(value.infants, {
        one: t.infantOne,
        two: t.infantTwo,
        few: t.infantFew,
        many: t.infantMany,
      })
    );
  }
  return parts.join(" · ");
}

function Counter({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <div>
        <p className="text-sm font-semibold text-gray-800">{label}</p>
        <p className="text-xs text-gray-400">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
        >
          −
        </button>
        <span className="w-4 text-center text-sm font-semibold text-gray-900">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function TravelersPicker({
  value,
  onChange,
  tone = "light",
  rooms,
  cabin,
  flat,
  sheetTitle,
}: {
  /** The short forms (Wego's look): an icon, a caption and the party, no box. */
  flat?: string;
  /** The sheet's heading (flat only), e.g. «المسافرون ودرجة السفر». */
  sheetTitle?: string;
  /** Flights: the cabin lives with the party, as on Wego («1 adult · Economy»). */
  cabin?: { value: string; label: string; options: { value: string; label: string }[]; onChange: (v: string) => void };
  /**
   * Hotels: the rooms count lives with the party, as on Booking ("2 adults ·
   * 1 room"), at most one room per adult.
   */
  rooms?: { value: number; max: number; onChange: (n: number) => void };
  /** Kept for callers; the words come from useDictionary(). */
  locale: Locale;
  value: TravelerCounts;
  onChange: (next: TravelerCounts) => void;
  /** Only the trigger changes; the counter popover stays light. */
  tone?: FormTone;
}) {
  const dict = useDictionary();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      // The sheet is drawn at the end of the page (a portal), outside this
      // box: a tap inside it is not «outside» (owner 4 Dec: every + / −
      // and cabin tap closed the sheet).
      const t = e.target as Element | null;
      if (t?.closest?.("[data-party-sheet]")) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // The trigger follows the form's tone; the counter popover below stays
  // light, because a floating white panel reads over anything and a dark one
  // over a photograph does not.
  const inputClass = formStyles(tone).input;

  return (
    <div className="relative" ref={containerRef}>
      {flat ? (
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full min-w-0 items-center gap-2.5 px-3.5 py-2.5 text-start focus-visible:outline-none">
          <Icon name="users" className={`h-5 w-5 shrink-0 ${tone === "dark" ? "text-sun-400" : "text-sun-600"}`} />
          <span className="min-w-0">
            <span className={`block text-[11px] font-semibold ${tone === "dark" ? "text-white/55" : "text-navy-500"}`}>{flat}</span>
            {/* People, then rooms/cabin on their own line: one cut line hid
                the cabin («بالغان · اقت…») and the rooms («… · غر…») on a
                phone's half row (audit 4 Dec). */}
            <span className={`line-clamp-2 text-[14px] font-bold leading-snug ${tone === "dark" ? "text-white" : "text-navy-950"}`}>
              {summarize(value, dict)}
            </span>
            {(rooms || cabin) && (
              <span className={`block text-[12px] font-semibold leading-snug ${tone === "dark" ? "text-white/80" : "text-navy-700"}`}>
                {[
                  rooms && countLabel(rooms.value, { one: dict.travelers.roomOne, two: dict.travelers.roomTwo, few: dict.travelers.roomFew, many: dict.travelers.roomMany }),
                  cabin && (cabin.options.find((o) => o.value === cabin.value)?.label ?? ""),
                ].filter(Boolean).join(" · ")}
              </span>
            )}
          </span>
        </button>
      ) : (
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${inputClass} flex items-center justify-between text-start`}
      >
        <span className="truncate">
          {summarize(value, dict)}
          {rooms &&
            ` · ${countLabel(rooms.value, { one: dict.travelers.roomOne, two: dict.travelers.roomTwo, few: dict.travelers.roomFew, many: dict.travelers.roomMany })}`}
          {cabin && ` · ${cabin.options.find((o) => o.value === cabin.value)?.label ?? ""}`}
        </span>
        <Icon
          name="chevron"
          className={`h-4 w-4 transition ${open ? "rotate-180" : ""} ${tone === "dark" ? "text-white/55" : "text-navy-400"}`}
        />
      </button>
      )}

      {open && flat && (
        <PartySheet
          title={sheetTitle ?? flat}
          value={value}
          rooms={rooms}
          cabin={cabin}
          onDone={(v, r, c) => {
            onChange(v);
            if (rooms && r !== undefined) rooms.onChange(r);
            if (cabin && c !== undefined) cabin.onChange(c);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {open && !flat && (
        <div
          ref={keepPopoverOnScreen}
          className="absolute z-20 mt-2 w-full max-w-[calc(100vw-1.5rem)] sm:w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-xl divide-y divide-gray-100"
        >
          <Counter
            label={dict.travelers.adults}
            hint={dict.travelers.adultsHint}
            value={value.adults}
            min={1}
            max={MAX_ADULTS}
            onChange={(adults) => onChange({ ...value, adults })}
          />
          <div className="py-2">
            <Counter
              label={dict.travelers.children}
              hint={dict.travelers.childrenHint}
              value={value.childrenAges.length}
              min={0}
              max={MAX_CHILDREN}
              onChange={(count) => {
                const next = [...value.childrenAges];
                while (next.length < count) next.push(DEFAULT_CHILD_AGE);
                while (next.length > count) next.pop();
                onChange({ ...value, childrenAges: next });
              }}
            />
            {value.childrenAges.length > 0 && (
              <div className="mt-1 space-y-1.5 ps-1">
                {value.childrenAges.map((age, i) => (
                  <div key={i} className="flex items-center justify-between text-xs text-gray-600">
                    <span>
                      {dict.travelers.childAgeLabel} {i + 1}
                    </span>
                    <select
                      value={age}
                      onChange={(e) => {
                        const next = [...value.childrenAges];
                        next[i] = Number(e.target.value);
                        onChange({ ...value, childrenAges: next });
                      }}
                      className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
                    >
                      {Array.from({ length: 12 }, (_, y) => y + 1).map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
          <Counter
            label={dict.travelers.infants}
            hint={dict.travelers.infantsHint}
            value={value.infants}
            min={0}
            max={MAX_INFANTS}
            onChange={(infants) => onChange({ ...value, infants })}
          />
          {rooms && (
            <Counter
              label={dict.travelers.rooms}
              hint={dict.travelers.roomsHint}
              value={Math.min(rooms.value, rooms.max)}
              min={1}
              max={rooms.max}
              onChange={rooms.onChange}
            />
          )}
          {cabin && (
            <div className="py-3">
              <p className="mb-2 text-sm font-semibold text-gray-800">{cabin.label}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {cabin.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={o.value === cabin.value}
                    onClick={() => cabin.onChange(o.value)}
                    className={`rounded-lg px-2 py-2 text-xs font-bold ring-1 transition ${
                      o.value === cabin.value ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-gray-200 hover:ring-navy-300"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-3 w-full rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-900 transition"
          >
            {dict.travelers.done}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The party and the cabin as one sheet, the way Wego asks it (owner, 4 Dec):
 * up from the bottom on a phone, a card in the middle wider; ✕ leaves
 * everything as it was, ✓ keeps the changes.
 */
function PartySheet({
  title,
  value,
  rooms,
  cabin,
  onDone,
  onClose,
}: {
  title: string;
  value: TravelerCounts;
  rooms?: { value: number; max: number; onChange: (n: number) => void };
  cabin?: { value: string; label: string; options: { value: string; label: string }[]; onChange: (v: string) => void };
  onDone: (v: TravelerCounts, rooms?: number, cabin?: string) => void;
  onClose: () => void;
}) {
  const dict = useDictionary();
  const t = dict.travelers;
  const [draft, setDraft] = useState(value);
  const [roomsDraft, setRoomsDraft] = useState(rooms?.value ?? 1);
  const [cabinDraft, setCabinDraft] = useState(cabin?.value ?? "");
  const maxRooms = rooms ? Math.max(1, Math.min(rooms.max, draft.adults)) : 1;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const row = (label: string, hint: string, n: number, min: number, max: number, set: (n: number) => void, icon: "users" | "bed" = "users") => (
    <div className="flex items-center gap-3 py-3">
      <Icon name={icon} className="h-5 w-5 shrink-0 text-sun-400" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-white">{label}</p>
        <p className="text-xs text-white/50">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`− ${label}`}
          onClick={() => set(Math.max(min, n - 1))}
          disabled={n <= min}
          className="grid h-9 w-9 place-items-center rounded-full text-lg font-bold text-white ring-1 ring-white/40 transition hover:ring-sun-400 disabled:opacity-25"
        >
          −
        </button>
        <span className="w-5 text-center text-[15px] font-extrabold tabular-nums text-white">{n}</span>
        <button
          type="button"
          aria-label={`+ ${label}`}
          onClick={() => set(Math.min(max, n + 1))}
          disabled={n >= max}
          className="grid h-9 w-9 place-items-center rounded-full text-lg font-bold text-white ring-1 ring-white/40 transition hover:ring-sun-400 disabled:opacity-25"
        >
          +
        </button>
      </div>
    </div>
  );

  return createPortal(
    <div data-party-sheet className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={t.done} onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
      <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-navy-950 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 text-white shadow-2xl ring-1 ring-white/10 sm:max-w-md sm:rounded-3xl sm:pt-4">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/25 sm:hidden" />
        <div className="flex items-center justify-between gap-3 py-2">
          <button type="button" onClick={onClose} aria-label="✕" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
            ✕
          </button>
          <p className="flex-1 text-center font-display text-[17px] font-extrabold">{title}</p>
          <button
            type="button"
            onClick={() => onDone(draft, rooms ? Math.min(roomsDraft, maxRooms) : undefined, cabin ? cabinDraft : undefined)}
            aria-label={t.done}
            className="grid h-10 w-10 place-items-center rounded-full bg-sun-400 text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300"
          >
            <Icon name="check" className="h-5 w-5" strokeWidth={2.6} />
          </button>
        </div>

        <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-white/50">{t.label}</p>
        <div className="divide-y divide-white/10">
          {row(t.adults, t.adultsHint, draft.adults, 1, MAX_ADULTS, (adults) => setDraft((d) => ({ ...d, adults })))}
          <div>
            {row(t.children, t.childrenHint, draft.childrenAges.length, 0, MAX_CHILDREN, (count) =>
              setDraft((d) => {
                const next = [...d.childrenAges];
                while (next.length < count) next.push(DEFAULT_CHILD_AGE);
                while (next.length > count) next.pop();
                return { ...d, childrenAges: next };
              })
            )}
            {draft.childrenAges.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pb-3 ps-8">
                {draft.childrenAges.map((age, i) => (
                  <label key={i} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.06] px-3 py-2 text-xs text-white/70 ring-1 ring-white/10">
                    {t.childAgeLabel} {i + 1}
                    <select
                      value={age}
                      onChange={(e) =>
                        setDraft((d) => {
                          const next = [...d.childrenAges];
                          next[i] = Number(e.target.value);
                          return { ...d, childrenAges: next };
                        })
                      }
                      className="rounded-md bg-navy-900 px-1.5 py-0.5 text-xs font-bold text-white outline-none"
                    >
                      {Array.from({ length: 12 }, (_, y) => y + 1).map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
          </div>
          {row(t.infants, t.infantsHint, draft.infants, 0, MAX_INFANTS, (infants) => setDraft((d) => ({ ...d, infants })))}
          {rooms && row(t.rooms, t.roomsHint, Math.min(roomsDraft, maxRooms), 1, maxRooms, setRoomsDraft, "bed")}
        </div>

        {cabin && (
          <>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-white/50">{cabin.label}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {cabin.options.map((o) => {
                const on = o.value === cabinDraft;
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setCabinDraft(o.value)}
                    className={`rounded-xl px-2 py-2.5 text-[13px] font-bold ring-1 transition ${
                      on ? "bg-sun-400/15 text-sun-300 ring-sun-400" : "text-white/80 ring-white/15 hover:ring-white/35"
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => onDone(draft, rooms ? Math.min(roomsDraft, maxRooms) : undefined, cabin ? cabinDraft : undefined)}
          className="mt-5 w-full rounded-xl bg-sun-400 py-3 text-[15px] font-extrabold text-navy-950 shadow-[var(--shadow-sun)] hover:bg-sun-300"
        >
          {t.done}
        </button>
      </div>
    </div>,
    document.body
  );
}
