"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useIosApp } from "@/lib/iosClean";

/**
 * Stay22 LinkSwap: turns plain Booking/Agoda/Expedia/Trip.com links into
 * affiliate links. Loaded only on the result pages, where such links can
 * appear, and only after the page has loaded (owner, 13 Oct 2026: "the site
 * is slow and buttons don't respond on the phone" — measured on an emulated
 * phone, this script alone held the main thread 0.7 s on every page and
 * 3.9 s on the home page, while no link it could rewrite was there; our
 * hotel links already go through Allez and our redirects). The lmaID is a
 * public account id, not a secret.
 *
 * No pop-ups, ever (owner: «no ads»). The same script carries Stay22's
 * «Nova», which on a tap opens a partner page in a new tab or a 1×1 window
 * behind ours («undertab», «overpop», «underpop»): a Booking.com tab with
 * another affiliate id opened by itself during the 4 Dec 2026 audit. Its code
 * (letmeallez.js, read 5 Dec) opens nothing when all three are listed in
 * params.nova.disabledMediums (canOverPop/canUnderPop/canUnderTab → false).
 */
export const STAY22_NO_POPUPS = ["undertab", "overpop", "underpop"] as const;

export default function Stay22LinkSwap() {
  const path = usePathname() || "";
  // Never in the iPhone app: a partner script in our page (lib/iosClean.ts).
  const ios = useIosApp();
  if (ios !== false) return null;
  if (!/\/(results|hotel-results)(\/|$)/.test(path)) return null;
  return (
    <>
      <Script id="stay22-params" strategy="lazyOnload">
        {`window.Stay22=window.Stay22||{};window.Stay22.params={lmaID:'6abee21c6e93226dc14e814b',nova:{disabledMediums:${JSON.stringify(STAY22_NO_POPUPS)}}};`}
      </Script>
      <Script id="stay22-lma" src="https://scripts.stay22.com/letmeallez.js" strategy="lazyOnload" />
    </>
  );
}
