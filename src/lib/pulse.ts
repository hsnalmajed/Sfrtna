// Control centre, batch 2 (owner 18 Dec 2026), from the browser:
//   - «pages open now»: an open, VISIBLE page says «still here» once a
//     minute (between seconds 15 and 45 of the device's minute, so one ping
//     lands in one server minute). Nothing identifies the page or the person:
//     the server only adds one to that minute's count.
//   - what broke: a page error is sent (cleaned: no address, e-mail or long
//     number) with the page's path and where it runs (web / ios / android),
//     at most 3 a page.
// Both go through /api/stats as a beacon: the page never waits for them.
import { appPlatform, isMeasuredHost, sendStats } from "@/lib/analytics";

const PING_EVERY_MS = 10_000;

/** Starts the once-a-minute «still here»; returns its stop. */
export function startPulse(): () => void {
  if (!isMeasuredHost()) return () => undefined;
  let last = -1;
  const tick = () => {
    if (document.visibilityState !== "visible") return;
    const now = new Date();
    const minute = Math.floor(now.getTime() / 60_000);
    const sec = now.getSeconds();
    if (minute === last || sec < 15 || sec > 45) return;
    last = minute;
    sendStats({ live: 1 });
  };
  tick();
  const id = window.setInterval(tick, PING_EVERY_MS);
  return () => window.clearInterval(id);
}

let sent = 0;

/** One page error for the control centre's error log (at most 3 a page). */
export function reportError(message: string): void {
  if (!isMeasuredHost() || sent >= 3) return;
  const msg = message
    .replace(/https?:\/\/\S+/gi, "<url>")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
    .replace(/\d{5,}/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  if (!msg) return;
  sent++;
  sendStats({ e: [[appPlatform(), msg, window.location.pathname]] });
}
