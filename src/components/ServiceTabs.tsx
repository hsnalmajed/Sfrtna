"use client";

import { useState } from "react";
import PartnerLink from "@/components/PartnerLink";
import ViatorOffers from "@/components/ViatorOffers";
import type { Locale } from "@/lib/types";

export type ServiceRow = {
  key: string;
  icon: string;
  title: string;
  links: { partner: string; name: string; href: string }[];
};

/**
 * The trip's services as small tabs, one need shown at a time (owner 8 Dec,
 * item 3: «قبل أن تسافر» was a long list in the app). Every partner of the
 * need in view stays a button, on as many lines as it needs (never cut off
 * the side of a phone), with live Viator prices under tours and transfers.
 */
export default function ServiceTabs({ rows, locale, citySlug }: { rows: ServiceRow[]; locale: Locale; citySlug: string }) {
  const [on, setOn] = useState(rows[0]?.key ?? "");
  const row = rows.find((r) => r.key === on) ?? rows[0];
  if (!row) return null;
  const panelId = `svc-${citySlug}-panel`;
  return (
    <div className="mt-3">
      {/* Small tiles, three a row on a phone (five on a wide screen): the
          icon over the need's name, the number of sites in the corner. */}
      <div role="tablist" className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
        {rows.map((r) => {
          const sel = r.key === row.key;
          return (
            <button
              key={r.key}
              type="button"
              role="tab"
              id={`svc-${citySlug}-${r.key}`}
              aria-selected={sel}
              aria-controls={panelId}
              onClick={() => setOn(r.key)}
              className={`relative flex min-h-[3.75rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-center text-[11px] font-bold leading-tight ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400 ${
                sel ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-mist-200 hover:ring-navy-300"
              }`}
            >
              <span aria-hidden="true" className="text-base leading-none">
                {r.icon}
              </span>
              <span className="break-words">{r.title}</span>
              <span
                className={`absolute end-1 top-1 rounded-full px-1 text-[9px] font-black leading-[1.1rem] tabular-nums ${sel ? "bg-white/20" : "bg-mist-100 text-navy-600"}`}
              >
                {r.links.length}
              </span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={`svc-${citySlug}-${row.key}`} className="mt-2.5 rounded-2xl bg-mist-50/70 p-3 ring-1 ring-mist-200">
        <div className="flex flex-wrap gap-1.5">
          {row.links.map((l) => (
            <PartnerLink
              key={l.partner}
              partner={l.partner}
              href={l.href}
              data-product={row.key}
              data-placement="trip_services"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-bold text-navy-900 ring-1 ring-mist-200 transition hover:ring-sea-300"
            >
              <span dir="ltr">{l.name}</span>
              <span aria-hidden="true" className="text-sea-600">
                {locale === "ar" ? "↖" : "↗"}
              </span>
            </PartnerLink>
          ))}
        </div>
        {(row.key === "transfer" || row.key === "activity") && (
          <div className="mt-2.5">
            <ViatorOffers key={row.key} locale={locale} city={citySlug} q={row.key === "transfer" ? "airport transfer" : undefined} n={4} compact hideEmpty />
          </div>
        )}
      </div>
    </div>
  );
}
