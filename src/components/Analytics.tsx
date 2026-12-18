"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import {
  appPlatform,
  CONSENT_KEY,
  CONSENT_OPEN_EVENT,
  countStat,
  GA_ID,
  isMeasuredHost,
  lastSearchContext,
  pageType,
  readConsent,
  saveConsent,
  track,
  type ConsentChoice,
} from "@/lib/analytics";
import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import { isIosApp, isIosClean, useIosApp } from "@/lib/iosClean";
import { reportError, startPulse } from "@/lib/pulse";

/**
 * GA4 tag, the site-wide click listener and the consent banner.
 *
 * The tag is loaded on sfrtna.com only. Consent defaults to "denied" for
 * analytics storage before the tag reads anything, so until a visitor
 * accepts, GA4 runs cookieless (Consent Mode v2) — no identifier is stored
 * on their device. A stored "granted" from an earlier visit is applied in
 * the same first breath, before the config call, so returning visitors are
 * not counted as new.
 */

/** Booking partners by host, for links that do not carry data-partner. */
const PARTNER_HOSTS: [RegExp, string][] = [
  [/(^|\.)stay22\.com$/, "stay22"],
  [/(^|\.)booking\.com$/, "booking"],
  [/(^|\.)expedia\./, "expedia"],
  [/(^|\.)agoda\.com$/, "agoda"],
  [/(^|\.)hotels\.com$/, "hotels.com"],
  [/(^|\.)trip\.com$/, "trip.com"],
  [/(^|\.)(zenhotels|ratehawk)\.com$/, "zenhotels"],
  [/(^|\.)viator\.com$/, "viator"],
  [/(^|\.)(aviasales\.[a-z]+|tp\.media|tpwgt\.com|travelpayouts\.com|jetradar\.com)$/, "aviasales"],
  [/(^|\.)almosafer\.com$/, "almosafer"],
  [/(^|\.)skyscanner\./, "skyscanner"],
];

const RESULTS_PAGES = new Set(["results", "discover-results", "multicity-results", "hotel-results"]);

function partnerOf(a: HTMLAnchorElement): string | null {
  if (a.dataset.partner) return a.dataset.partner;
  let url: URL;
  try {
    url = new URL(a.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin === window.location.origin) {
    const go = url.pathname.match(/^\/api\/go\/([a-z0-9-]+)/);
    return go ? go[1] : null;
  }
  for (const [re, name] of PARTNER_HOSTS) if (re.test(url.hostname)) return name;
  return null;
}

function onClick(e: MouseEvent) {
  // composedPath reaches inside the flight widget's open shadow root, where
  // a plain e.target would only show the widget's host element.
  const path = e.composedPath();
  const page = pageType(window.location.pathname);

  for (const node of path) {
    if (!(node instanceof Element)) continue;

    // Declarative events: <button data-track="map_download" data-track-format="gpx">
    const named = node.getAttribute("data-track");
    if (named) {
      const params: Record<string, string> = { page_type: page };
      for (const attr of Array.from(node.attributes)) {
        if (attr.name.startsWith("data-track-")) params[attr.name.slice(11).replace(/-/g, "_")] = attr.value;
      }
      track(named, params);
      return;
    }

    if (node instanceof HTMLAnchorElement && node.href) {
      const partner = partnerOf(node);
      if (!partner) return;
      let host = "";
      try {
        host = new URL(node.href, window.location.href).hostname;
      } catch {
        /* keep empty */
      }
      track("partner_click", {
        partner,
        product: node.dataset.product,
        placement: node.dataset.placement,
        link_domain: host,
        page_type: page,
        in_widget: path.some((n) => n instanceof Element && n.id === "tpwl-tickets") || undefined,
        // Only a click on the results page belongs to the search behind it.
        ...(RESULTS_PAGES.has(page) ? lastSearchContext() : {}),
      });
      return;
    }
  }
}

/** Once per visit (tab session): where it came from, on what, in which language. */
function countVisit(locale: Locale): void {
  try {
    if (sessionStorage.getItem("sfr-visit")) return;
    sessionStorage.setItem("sfr-visit", "1");
  } catch {
    return; // no session storage: we could not tell visits apart, so count nothing
  }
  const q = new URLSearchParams(window.location.search);
  let source = q.get("utm_source") || "";
  if (!source && document.referrer) {
    try {
      const h = new URL(document.referrer).hostname.replace(/^www\./, "");
      if (!h.endsWith("sfrtna.com")) source = h;
    } catch {
      /* unreadable referrer */
    }
  }
  const inApp = document.documentElement.classList.contains("in-app");
  countStat([
    ["visit", inApp ? "app" : "web"],
    ["platform", appPlatform()],
    ["device", window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop"],
    ["source", source || (inApp ? "app" : "direct")],
    ["lang", locale],
    ["page", pageType(window.location.pathname)],
  ]);
}

export default function Analytics({ locale }: { locale: Locale }) {
  const [measured, setMeasured] = useState(false);
  const [askConsent, setAskConsent] = useState(false);
  const t = useDictionary().consent;

  useEffect(() => {
    if (!isMeasuredHost()) return;
    // iPhone app: Google Analytics only when the user tapped «Allow» in
    // Apple's App Tracking Transparency prompt (Apple 5.1.2(i), 25 Nov 2026
    // — see lib/iosClean.ts); that answer IS the consent, so no cookie
    // banner in the app. Otherwise only our own anonymous counts
    // (countStat → /api/stats: no identifier, no cookie) run.
    const ios = isIosApp();
    if (!ios || !isIosClean()) {
      if (ios) saveConsent("granted");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- host is only known in the browser
      setMeasured(true);
      setAskConsent(!ios && readConsent() === null);
    }
    document.addEventListener("click", onClick, { capture: true });
    countVisit(locale);
    // Control centre: «pages open now» (one anonymous ping a minute while visible).
    const stopPulse = startPulse();
    // Middle-click / ctrl-click on a partner link opens it too.
    document.addEventListener("auxclick", onClick, { capture: true });
    const reopen = () => setAskConsent(true);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    // Anything that breaks in a visitor's browser reaches GA4 as an
    // "exception" (owner, 20 Oct: "know whatever breaks on the site or app").
    // At most ten a page, the message cut short, no addresses or values.
    let reported = 0;
    const report = (description: string, fatal: boolean) => {
      // The control centre's own error log too (src/lib/pulse.ts, 3 a page).
      reportError(description);
      if (reported++ >= 10) return;
      track("exception", {
        description: description.replace(/https?:\/\/\S+/g, "<url>").slice(0, 120),
        fatal,
        page_path: window.location.pathname,
        app: appPlatform(),
      });
    };
    const onError = (e: ErrorEvent) => {
      // Errors inside partners' widgets (another origin) carry no message.
      if (!e.message || e.message === "Script error.") return;
      report(e.message, true);
    };
    const onRejection = (e: PromiseRejectionEvent) => report(String((e.reason as Error)?.message ?? e.reason), false);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      stopPulse();
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("auxclick", onClick, { capture: true });
      window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
    };
  }, [locale]);

  function choose(choice: ConsentChoice) {
    saveConsent(choice);
    setAskConsent(false);
  }

  if (!measured) return null;

  return (
    <>
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
var c=null;try{c=localStorage.getItem('${CONSENT_KEY}');}catch(e){}
gtag('consent','default',{analytics_storage:c==='granted'?'granted':'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
gtag('set','ads_data_redaction',true);
gtag('set','user_properties',{app_platform:/SfrtnaApp\\/Android/.test(navigator.userAgent)?'android_app':/SfrtnaApp\\/iOS/.test(navigator.userAgent)?'ios_app':'web'});
gtag('js',new Date());gtag('config','${GA_ID}');`}
      </Script>
      <Script id="ga4" src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="lazyOnload" />

      {askConsent && (
        <div
          role="dialog"
          data-consent-banner=""
          aria-live="polite"
          aria-label={t.title}
          className="lift-over-tabbar fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl rounded-2xl bg-navy-990 p-4 text-sm text-white shadow-2xl ring-1 ring-white/10 sm:p-5"
        >
          <p className="font-bold">{t.title}</p>
          <p className="mt-1.5 leading-relaxed text-white/70">
            {t.body}{" "}
            <a href={`/${locale}/privacy`} className="font-semibold text-sun-300 underline underline-offset-2">
              {t.more}
            </a>
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => choose("granted")}
              className="flex-1 rounded-xl bg-sun-400 px-4 py-2.5 font-bold text-navy-990 transition hover:bg-sun-300"
            >
              {t.accept}
            </button>
            <button
              type="button"
              onClick={() => choose("denied")}
              className="flex-1 rounded-xl bg-white/10 px-4 py-2.5 font-bold text-white ring-1 ring-white/20 transition hover:bg-white/15"
            >
              {t.reject}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Footer link that reopens the banner so a visitor can change their mind. */
export function ConsentSettingsButton({ label, className }: { label: string; className?: string }) {
  // No cookie choice to make in the iPhone app (nothing is stored there).
  if (useIosApp() !== false) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
      className={className ?? "text-white/60 transition hover:text-sun-300"}
    >
      {label}
    </button>
  );
}
