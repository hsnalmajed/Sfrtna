"use client";

import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { TripSummary as Summary } from "@/lib/companion/summary";
import { intentWords } from "./CompanionStart";

function day(iso: string, locale: Locale): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * «ملخص رحلتك» (design §7.6): what was done for this trip, from what the
 * conversation holds — no price and no pick (those live on the results and
 * partner pages, which tell us nothing back). Each results search opens again
 * with live prices.
 */
export default function TripSummary({ summary, locale }: { summary: Summary; locale: Locale }) {
  const t = useDictionary().companion;
  const words = intentWords(t);
  type Fact = { k: string; label: string; value: string };
  const facts = ([
    summary.city ? { k: "city", label: t.summaryCity, value: summary.city.label } : null,
    summary.depart
      ? { k: "dates", label: t.summaryDates, value: summary.ret ? `${day(summary.depart, locale)} ${locale === "ar" ? "←" : "→"} ${day(summary.ret, locale)}` : day(summary.depart, locale) }
      : null,
    summary.pax ? { k: "pax", label: t.summaryPax, value: String(summary.pax) } : null,
  ] as (Fact | null)[]).filter((x): x is Fact => x !== null);

  return (
    <section className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-mist-200 shadow-sm" data-companion-summary aria-labelledby="companion-summary-title">
      <h2 id="companion-summary-title" className="text-[15px] font-extrabold text-navy-900">
        🧳 {t.summaryTitle}
      </h2>
      {facts.length > 0 && (
        <dl className="mt-2 flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <div key={f.k} className="min-w-0 max-w-full rounded-lg bg-mist-50 px-2.5 py-1.5 ring-1 ring-mist-200" data-summary-fact={f.k}>
              <dt className="text-[11.5px] font-semibold text-navy-500">{f.label}</dt>
              <dd className="break-words text-[13.5px] font-bold text-navy-900">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 text-[12.5px] font-bold text-navy-600">{t.summaryDone}</p>
      <ul className="mt-1.5 divide-y divide-mist-100">
        {summary.steps.map((s, n) => (
          <li key={`${s.intent}-${n}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5" data-summary-step={s.intent}>
            <span className="min-w-0 text-[14px] font-semibold text-navy-900">
              <span aria-hidden="true" className="text-sea-600">
                ✓{" "}
              </span>
              {words[s.intent][0]}
            </span>
            {s.href ? (
              <Link target="_blank" rel="noopener noreferrer"
                href={s.href}
                data-summary-open
                className="inline-flex min-h-[44px] items-center rounded-lg px-3 text-[13px] font-bold text-sea-700 underline underline-offset-2 hover:bg-mist-100"
              >
                {t.summaryOpen}
              </Link>
            ) : s.here ? (
              <span className="text-[12.5px] font-semibold text-navy-500">{t.summaryHere}</span>
            ) : null}
          </li>
        ))}
      </ul>
      {summary.followUps > 0 && <p className="mt-1.5 text-[12.5px] font-semibold text-navy-600">{t.summaryFollowed.replace("{n}", String(summary.followUps))}</p>}
      <p className="mt-2 text-[12px] leading-relaxed text-navy-500">{t.summaryNote}</p>
    </section>
  );
}
