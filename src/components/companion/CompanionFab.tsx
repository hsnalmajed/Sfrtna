"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { latestOpenConv } from "@/lib/companion2/conv";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useDictionary } from "@/lib/dict/context";
import { useCompanionPreview } from "@/lib/companionPreview";
import Icon from "@/components/ui/Icon";
import type { Locale } from "@/lib/types";

/**
 * «رفيق السفر»'s way in (owner 9 Dec, picked from two mockups): a gold button
 * floating at the screen's start edge, like the help assistants of other
 * sites. «رأيك» keeps the other edge (FeedbackHost, `end-3`), so neither
 * covers the other; in the app both rise over the bottom bar
 * (`lift-over-tabbar`). Open: compass + name + one line; once the page is
 * scrolled it folds to the compass alone, and opens again at the top.
 * Preview only (`?companion=1`).
 *
 * Not on pages where a traveller is mid-task with controls of their own at
 * the bottom: the companion itself, the results pages (they carry the way
 * back, ReturnPill, and the hotel page's price bar) and the full-screen maps.
 */
const HIDDEN = /^\/(ar|en)\/(companion|results|hotel-results|discover-results|multicity-results|my-map|maps)(\/|$)/;
const FOLD_AT = 160;

/** The open trip of «رفيق السفر» on this device, as `id|place` ("" = none): the button then leads back to it. */
function subscribeTrip(on: () => void) {
  window.addEventListener("storage", on);
  window.addEventListener("pageshow", on);
  return () => {
    window.removeEventListener("storage", on);
    window.removeEventListener("pageshow", on);
  };
}
function openTrip(): string {
  try {
    const o = latestOpenConv(window.localStorage, Date.now());
    const place = o ? (o.conv.trip.city?.label ?? o.conv.trip.country?.label ?? "") : "";
    return o && place ? `${o.id}|${place}` : "";
  } catch {
    return "";
  }
}
const PULSED = "sfr-companion-pulsed";

export default function CompanionFab() {
  const on = useCompanionPreview();
  const pathname = usePathname() || "";
  const locale: Locale = useParams().locale === "en" ? "en" : "ar";
  const d = useDictionary();
  const t = d.companion;
  const trip = useSyncExternalStore(subscribeTrip, openTrip, () => "");
  const [tripId, tripPlace] = trip ? [trip.slice(0, trip.indexOf("|")), trip.slice(trip.indexOf("|") + 1)] : ["", ""];
  const [folded, setFolded] = useState(false);
  // The gold ring beats on the first page of a visit only, never on every page.
  const [pulse, setPulse] = useState(() => {
    try {
      return typeof window !== "undefined" && !window.sessionStorage.getItem(PULSED);
    } catch {
      return false;
    }
  });
  const shown = on && !HIDDEN.test(pathname);

  useEffect(() => {
    if (!shown) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      setFolded(window.scrollY > FOLD_AT);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [shown, pathname]);

  useEffect(() => {
    if (!shown || !pulse) return;
    try {
      window.sessionStorage.setItem(PULSED, "1");
    } catch {
      /* private mode: it beats again next visit, nothing worse */
    }
    const id = window.setTimeout(() => setPulse(false), 7500);
    return () => window.clearTimeout(id);
  }, [shown, pulse]);

  if (!shown) return null;
  return (
    <Link
      href={tripId ? `/${locale}/companion?v=2&c=${tripId}&from=fab` : `/${locale}/companion`}
      prefetch={false}
      aria-label={tripId ? d.companion2.fabContinue.replace("{place}", tripPlace) : t.fabAria}
      data-companion-fab-trip={tripId || undefined}
      data-companion-fab={folded ? "folded" : "open"}
      className={`lift-over-tabbar fixed bottom-4 start-3 z-[50] inline-flex h-[3.25rem] max-w-[calc(100vw-7.5rem)] items-center gap-2 rounded-full border-2 border-white/85 bg-gradient-to-br from-[#ffd27a] to-[#f2a51f] text-navy-990 shadow-[0_12px_28px_-10px_rgba(0,0,0,0.6)] transition-[padding] duration-200 hover:brightness-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/60 active:scale-95 print:hidden ${
        folded ? "px-1" : "ps-1.5 pe-4"
      } ${pulse ? "sfr-pulse" : ""}`}
    >
      <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy-950 text-[#f8b840]">
        <Icon name="compass" className="h-[1.35rem] w-[1.35rem]" />
      </span>
      {!folded && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[15px] font-black">{tripId ? d.companion2.fabContinue.replace("{place}", tripPlace) : t.title}</span>
          <span className="truncate text-[11px] font-bold opacity-80">{tripId ? d.companion2.fabContinueHint : t.fabHint}</span>
        </span>
      )}
    </Link>
  );
}
