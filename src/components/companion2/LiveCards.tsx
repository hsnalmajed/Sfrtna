"use client";

import { useDictionary } from "@/lib/dict/context";
import Icon from "@/components/ui/Icon";

/** The card's frame: a title row, the rows, then one footer row of actions. */
export function CardFrame({ icon, title, sub, children, foot }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; sub?: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-[0_6px_24px_-16px_rgba(4,24,47,0.45)] ring-1 ring-mist-200" data-c2-card>
      <header className="flex items-center gap-2.5 border-b border-mist-100 px-3.5 py-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-50 text-navy-700">
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-extrabold leading-tight text-navy-900">{title}</h3>
          {sub && <p className="line-clamp-2 text-[12px] text-navy-500">{sub}</p>}
        </div>
      </header>
      {children}
      {foot && <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-mist-100 bg-mist-50/60 px-3.5 py-2.5">{foot}</footer>}
    </section>
  );
}

const btnSun = "inline-flex min-h-[44px] items-center justify-center rounded-xl bg-sun-400 px-4 text-[14px] font-bold text-navy-990 hover:bg-sun-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50";
const btnLine = "inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-[14px] font-semibold text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-300/50";
export { btnSun, btnLine };

/**
 * Flights (owner 15 Dec): the search told back in one card, and one button
 * to the site's own results page — the same search, every seller, the live
 * prices there. The flight partner's widget runs only on a page of its own,
 * so the list is not drawn in the conversation; on his return the
 * conversation asks «حجزت؟» and goes on.
 */
export function FlightHandoff({ title, route, lines, href, onOpen, onHere }: { title: string; route: string; lines: string[]; href: string; onOpen: (href: string) => void; onHere?: () => void }) {
  const t = useDictionary().companion2;
  return (
    <CardFrame
      icon="plane"
      title={title}
      sub={t.readyFor}
      foot={
        // Owner 16 Dec: the flights are seen here (our results page in a sheet over the
        // conversation), and «عرض كل الرحلات» opens that page itself with the same search.
        <div className="flex w-full flex-col gap-2">
          {onHere && (
            <button type="button" onClick={onHere} className={`${btnSun} w-full`} data-c2-flights-here>
              {t.flightsHere}
            </button>
          )}
          {/* A new tab (owner 17 Dec): the conversation never leaves this one. */}
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => onOpen(href)} className={`${onHere ? btnLine : btnSun} w-full`} data-c2-flights-open>
            {onHere ? t.viewAllFlights : t.showFlights}
          </a>
        </div>
      }
    >
      <div className="space-y-2 px-3.5 py-3" data-c2-flights>
        {route && <p className="font-display text-[16px] font-extrabold text-navy-900">{route}</p>}
        <ul className="flex flex-wrap gap-1.5">
          {lines.filter(Boolean).map((l) => (
            <li key={l} className="rounded-full bg-navy-50 px-2.5 py-1 text-[12.5px] font-semibold text-navy-700">
              {l}
            </li>
          ))}
        </ul>
      </div>
    </CardFrame>
  );
}

/** A link that leaves for a partner: another site, or our own exits (/api/go/…). */
export function isOutbound(href: string): boolean {
  try {
    const u = new URL(href, window.location.href);
    return u.origin !== window.location.origin || u.pathname.startsWith("/api/go/");
  } catch {
    return false;
  }
}

/**
 * Around answers whose cards lead to partners (tours, transfers): a tap on
 * one is remembered for «حجزت؟» (owner 16 Dec); the link itself opens as it
 * always does (a new tab, our tag).
 */
export function ExitCapture({ onOut, children }: { onOut: (label: string, href: string) => void; children: React.ReactNode }) {
  return (
    <div
      onClickCapture={(e) => {
        const a = (e.target as Element | null)?.closest?.("a");
        if (a && a.href && isOutbound(a.href)) onOut((a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80), a.href);
      }}
    >
      {children}
    </div>
  );
}
