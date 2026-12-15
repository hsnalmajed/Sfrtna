"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useDictionary } from "@/lib/dict/context";
import { useCompanionPreview } from "@/lib/companionPreview";
import { ID_PARAM, latestConversationId } from "@/lib/companion/state";
import { latestOpenConv } from "@/lib/companion2/conv";
import type { Locale } from "@/lib/types";

/**
 * On a results page opened by «رفيق السفر» (`cmp=1`): a small pill back to
 * the conversation, where the answers wait to be changed. The flights page
 * moves its address into the fragment for the partner's widget
 * (FlightMetasearch), so the mark is looked for in both places.
 */
function subscribe(on: () => void) {
  window.addEventListener("hashchange", on);
  window.addEventListener("popstate", on);
  return () => {
    window.removeEventListener("hashchange", on);
    window.removeEventListener("popstate", on);
  };
}
function back(): string {
  const { search, hash } = window.location;
  const marked = new URLSearchParams(search).get("cmp") === "1" || new URLSearchParams(hash.slice(1)).get("cmp") === "1";
  if (!marked) return "";
  // An open trip of the new conversation (owner 15 Dec) is the way back; else the first one's.
  const v2 = latestOpenConv(window.localStorage, Date.now());
  if (v2) return `?v=2&c=${v2.id}&from=pill`;
  const id = latestConversationId(window.localStorage, Date.now());
  // A conversation of the first companion opens in it (?v=1); the journey is the default (owner 15 Dec).
  return id ? `?v=1&${ID_PARAM}=${id}` : "?";
}

export default function ReturnPill() {
  const locale: Locale = useParams().locale === "en" ? "en" : "ar";
  const t = useDictionary().companion;
  const on = useCompanionPreview();
  const query = useSyncExternalStore(subscribe, back, () => "");
  if (!on || !query) return null;
  return (
    <Link
      href={`/${locale}/companion${query === "?" ? "" : query}`}
      aria-label={t.returnPillAria}
      data-companion-return
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] start-3 z-[60] inline-flex min-h-11 items-center gap-1.5 rounded-full bg-navy-900 px-4 text-[14px] font-bold text-white shadow-lg ring-2 ring-sun-400 transition hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-4 sm:bottom-6"
    >
      <span aria-hidden="true">🧭</span>
      {t.returnPill}
    </Link>
  );
}
