"use client";

import { useEffect, useRef, useState } from "react";
import { useDictionary } from "@/lib/dict/context";

/** Our results page in embed mode (no header, footer, bars): the layout's first script reads `embed=1` inside a frame. */
export const embedHref = (href: string) => `${href}${href.includes("?") ? "&" : "?"}embed=1`;

/** A link that leaves for a seller: another site, or our own exits (/api/go/…). */
function outbound(href: string, origin: string): boolean {
  try {
    const u = new URL(href, origin);
    return u.origin !== origin || u.pathname.startsWith("/api/go/");
  } catch {
    return false;
  }
}

/**
 * Flights inside the companion (owner 16 Dec, decision 1): the site's own
 * flight results page — every seller, live prices, best / cheapest / fastest,
 * the budget kept strictly — shown in a sheet over the conversation, so he
 * never leaves it to see them. The partner's widget runs on that page as it
 * always does (a page of our own, same origin). A seller he taps opens in a
 * new tab, as on the page; the tap is noticed here (links, or the widget's
 * own `window.open`) and remembered for «حجزت؟».
 */
export default function FlightSheet({ href, title, onClose, onOut }: { href: string; title: string; onClose: () => void; onOut: (label: string, href: string) => void }) {
  const t = useDictionary().companion2;
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const out = useRef(onOut);
  useEffect(() => {
    out.current = onOut;
  }, [onOut]);

  // The page under the sheet stays still; Escape closes it.
  useEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // Each page shown in the frame is watched once (a new search inside it is a new document).
  const watched = useRef(new WeakSet<Document>());
  const watch = () => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    try {
      const doc = w.document;
      // The frame's first, empty document, or one still being read: not yet.
      if (doc.URL === "about:blank" || doc.readyState === "loading" || watched.current.has(doc)) return;
      watched.current.add(doc);
      setReady(true);
      const origin = w.location.origin;
      // Links, also inside the widget's shadow root (the path crosses it).
      w.document.addEventListener(
        "click",
        (e) => {
          // The frame's own elements are not this window's HTMLAnchorElement: read the tag instead.
          const a = e.composedPath().find((n) => (n as Element).tagName === "A" && Boolean((n as HTMLAnchorElement).href)) as HTMLAnchorElement | undefined;
          if (a && outbound(a.href, origin)) out.current((a.textContent || "").trim().slice(0, 80), a.href);
        },
        true,
      );
      // The widget may open the seller itself.
      const open = w.open.bind(w);
      w.open = (url?: string | URL, target?: string, features?: string) => {
        const u = url ? String(url) : "";
        if (u && outbound(u, origin)) out.current("", u);
        return open(url, target, features);
      };
    } catch {
      // Not our page (cannot happen: same origin); the sheet still shows it.
      setReady(true);
    }
  };
  // `load` waits for every file of the partner's widget: a seller tapped before it would be
  // missed. The page is watched as soon as it can be read, then again on each `load`.
  const watchRef = useRef(watch);
  useEffect(() => {
    watchRef.current = watch;
  });
  useEffect(() => {
    const id = window.setInterval(() => watchRef.current(), 250);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-mist-50" role="dialog" aria-modal="true" aria-label={title} data-c2-flight-sheet>
      <div className="flex items-center gap-2 border-b border-mist-200 bg-navy-900 px-3 pb-2 pt-[calc(0.5rem+var(--safe-area-inset-top,0px))] text-white">
        <button type="button" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-400" aria-label={t.close} data-c2-sheet-close>
          <span aria-hidden="true" className="text-[20px] font-bold leading-none">✕</span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-extrabold">{title}</p>
          <p className="truncate text-[11.5px] text-navy-100">{t.sheetHint}</p>
        </div>
        <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl px-3 text-[12.5px] font-bold text-sun-300 ring-1 ring-white/25 hover:bg-white/10" data-c2-sheet-full>
          {t.openFullPage}
        </a>
      </div>
      <div className="relative min-h-0 flex-1">
        {!ready && (
          <p className="absolute inset-x-0 top-6 flex items-center justify-center gap-2 text-[14px] font-semibold text-navy-700" aria-busy="true">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-sun-500 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
            {t.loadingFlights}
          </p>
        )}
        <iframe ref={frame} src={embedHref(href)} title={title} onLoad={watch} className="h-full w-full border-0" data-c2-flight-frame />
      </div>
    </div>
  );
}
