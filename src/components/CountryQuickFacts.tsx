import Link from "next/link";
import type { Locale } from "@/lib/types";

/**
 * What a traveller needs in the first screen of a country page.
 *
 * Every fact here is one the site already holds: the best months from the
 * country's own guide, the currency from the converter's list, and the flight
 * time from the origin airports we cover. Nothing is invented, and a fact we
 * do not have is left out rather than filled with a plausible guess — a wrong
 * flight time is worse than no flight time.
 */
export interface QuickFact {
  icon: string;
  label: string;
  value: string;
  /** Turns the value into a link — the currency converter, say. */
  href?: string;
  /** A line under the value — the riyal rate and its converter, say. */
  extra?: React.ReactNode;
  /** A long value (every best month by name): a smaller, lighter line. */
  small?: boolean;
  /** Needs a phone's whole width (the best months, the currency and its converter). */
  wide?: boolean;
}

// Static class names, so Tailwind sees them: how many columns the facts take
// on a wider screen. On a phone two small tiles share a row.
const COLS: Record<number, string> = {
  1: "sm:grid-cols-1",
  2: "sm:grid-cols-2",
  3: "md:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

/**
 * The phone's rows: two short facts side by side, a wide one alone, and a
 * short one left without a partner stretched over the row (an empty half
 * would show the grey of the hairlines). Wide facts wait for the next pair,
 * so «كم يوماً» and the flight time share the first row.
 */
function phoneRows<T extends { wide?: boolean }>(items: T[]): { item: T; full: boolean }[] {
  const out: { item: T; full: boolean }[] = [];
  const wide: T[] = [];
  let half: T | null = null;
  for (const it of items) {
    if (it.wide) {
      if (half) wide.push(it);
      else out.push({ item: it, full: true });
      continue;
    }
    if (half) {
      out.push({ item: half, full: false }, { item: it, full: false });
      half = null;
      for (const w of wide.splice(0)) out.push({ item: w, full: true });
    } else half = it;
  }
  if (half) out.push({ item: half, full: true });
  for (const w of wide) out.push({ item: w, full: true });
  return out;
}

/**
 * One panel rather than a row of loose cards: the facts sit side by side,
 * separated by hairlines. On a phone each is a small tile — a small icon
 * beside its label, the value under them — two to a row (owner 8 Dec: the
 * list of one fact a row took two-thirds of the screen); from 640 px up each
 * is an icon beside its label and value, as before.
 */
export default function CountryQuickFacts({
  locale,
  facts,
  heading,
  lead,
}: {
  locale: Locale;
  facts: QuickFact[];
  heading: string;
  /** The first cell of the row (the visa on a country page). */
  lead?: React.ReactNode;
}) {
  if (facts.length === 0 && !lead) return null;
  const arrow = locale === "ar" ? "←" : "→";
  type Cell = { kind: "lead"; wide?: false } | { kind: "fact"; fact: QuickFact; wide?: boolean };
  const cells: Cell[] = [...(lead ? [{ kind: "lead" as const }] : []), ...facts.map((f) => ({ kind: "fact" as const, fact: f, wide: f.wide }))];
  const rows = phoneRows(cells);
  // Visa + cities + currency (the order the phone's rows put them in): the
  // two cells with a button get the room, the short «43 مدينة» gives it up.
  const visaRow = lead && facts.length === 2 && rows[1]?.item.kind === "fact" && !rows[1].item.wide;

  return (
    <section className="mb-8">
      <p className="eyebrow mb-3">{heading}</p>
      <div className="card overflow-hidden">
        {/* The lead (the visa) is the first cell of the same row, not a row
            of its own: on a wide screen visa, currency and cities sit side
            by side (owner, 7 Oct). */}
        <div
          className={`grid ${cells.length > 1 ? "grid-cols-2" : "grid-cols-1"} gap-px bg-mist-200 ${
            lead && facts.length === 2
              ? visaRow
                ? "md:grid-cols-[1.3fr_0.7fr_1.3fr]"
                : "md:grid-cols-[1.3fr_1.3fr_0.7fr]"
              : COLS[Math.min(facts.length + (lead ? 1 : 0), 4)]
          }`}
        >
          {rows.map(({ item, full }) => {
            const span = full && cells.length > 1 ? "col-span-2 md:col-span-1" : "";
            if (item.kind === "lead") {
              return (
                <div key="lead" className={`flex bg-white [&>*]:flex-1 ${span}`}>
                  {lead}
                </div>
              );
            }
            const f = item.fact;
            const body = (
              <>
                <span
                  className="shrink-0 text-[15px] leading-none sm:row-span-3 sm:grid sm:h-11 sm:w-11 sm:place-items-center sm:rounded-xl sm:bg-sea-50 sm:text-xl sm:ring-1 sm:ring-sea-100"
                  aria-hidden="true"
                >
                  {f.icon}
                </span>
                <span className="min-w-0 text-[11px] font-semibold leading-tight text-navy-500 sm:text-xs">{f.label}</span>
                <span
                  className={`col-span-2 block leading-snug text-navy-900 sm:col-span-1 sm:col-start-2 ${
                    f.small ? "text-[13px] font-bold" : "text-[14px] font-extrabold sm:text-[15px]"
                  }`}
                >
                  {f.value}
                  {f.href && (
                    <span className="ms-1.5 text-navy-300 transition group-hover:text-brand-600" aria-hidden="true">
                      {arrow}
                    </span>
                  )}
                </span>
                {f.extra && <span className="col-span-2 mt-1 block sm:col-span-1 sm:col-start-2">{f.extra}</span>}
              </>
            );
            // Phone: icon and label on one line, the value under them. Wider:
            // the icon beside the three lines.
            const cell = `grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-1.5 gap-y-0.5 bg-white px-3 py-2.5 sm:content-center sm:gap-x-3.5 sm:gap-y-0.5 sm:px-5 sm:py-4 ${span}`;

            return f.href ? (
              <Link key={f.label} href={f.href} className={`${cell} group transition hover:bg-mist-50`} lang={locale}>
                {body}
              </Link>
            ) : (
              <div key={f.label} className={cell}>
                {body}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
