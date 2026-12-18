"use client";

import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import type { Trip } from "@/lib/companion2/trip";
import type { OwnTool } from "@/lib/companion2/conv";
import { CardFrame, btnSun } from "./LiveCards";
import { TOOL_ICON, fill, placeOf, toolWord } from "./parts";

/** Our services page for the trip's place: only what is known goes in the address. */
export function servicesHref(locale: Locale, trip: Trip): string {
  const code = trip.city?.country ?? trip.country?.code ?? "";
  const q = new URLSearchParams();
  if (code) q.set("code", code);
  if (code && trip.city?.slug) q.set("city", trip.city.slug);
  const qs = q.toString();
  return `/${locale}/services${qs ? `?${qs}` : ""}`;
}

/**
 * eSIM, car hire and destinations (owner 15 Dec): no live price of ours
 * yet, so one card that opens the site's own page — no list, no figure.
 */
export default function ServiceLinkCard({ tool, trip, locale, onOpen }: { tool: OwnTool; trip: Trip; locale: Locale; onOpen: (href: string) => void }) {
  const d = useDictionary();
  const t = d.companion2;
  const place = placeOf(trip);
  const href = tool === "destinations" ? `/${locale}/attractions` : servicesHref(locale, trip);
  const text = tool === "esim" ? t.esimText : tool === "car" ? t.carText : t.destinationsText;
  return (
    <CardFrame icon={TOOL_ICON[tool]} title={toolWord(tool, d)} sub={place && tool !== "destinations" ? fill(t.serviceFor, { place }) : undefined}>
      <div className="space-y-3 p-3.5" data-c2-service={tool}>
        <p className="text-[14px] leading-relaxed text-navy-800">{text}</p>
        <Link target="_blank" rel="noopener noreferrer" href={href} onClick={() => onOpen(href)} className={`${btnSun} w-full`} data-c2-service-open={tool}>
          {tool === "destinations" ? t.openDestinations : t.openServices}
        </Link>
      </div>
    </CardFrame>
  );
}
