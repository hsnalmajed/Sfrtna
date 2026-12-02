"use client";

import { useEffect } from "react";

/**
 * A person's tap on one of our partner exits (/api/go/…) gets the time of the
 * tap added to the link (`tap=`), just before the browser opens it. The exit
 * sends on at once a tap from our pages; a bare link fetched by a robot that
 * collected it (GetYourGuide counted ~1,700 such «visitors» on 14 and 30 Nov,
 * with no click of ours) gets a «continue» page instead (edge-guard.js
 * refuseRobotExit). The iPhone app opens exits in a Safari sheet that sends
 * no referrer, so the stamp is what tells its taps apart. Nothing about the
 * visitor is added: only the time.
 */
export default function ExitStamp() {
  useEffect(() => {
    const stamp = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      let u: URL;
      try {
        u = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (u.origin !== window.location.origin || !u.pathname.startsWith("/api/go/")) return;
      u.searchParams.set("tap", Date.now().toString(36));
      a.href = u.toString();
    };
    // pointerdown too: a long-press «open in new tab» reads the link before click.
    document.addEventListener("pointerdown", stamp, { capture: true });
    document.addEventListener("click", stamp, { capture: true });
    document.addEventListener("auxclick", stamp, { capture: true });
    return () => {
      document.removeEventListener("pointerdown", stamp, { capture: true });
      document.removeEventListener("click", stamp, { capture: true });
      document.removeEventListener("auxclick", stamp, { capture: true });
    };
  }, []);
  return null;
}
