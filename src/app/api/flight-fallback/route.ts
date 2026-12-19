import { NextResponse } from "next/server";
import { recordAnswer } from "@/lib/opsRecord";
import { googleFlights } from "@/lib/providers/serpapi";
import { mergeFlights } from "@/lib/flightMerge";
import { flightRows, recordSupply } from "@/lib/supply";
import { sdConfigured, sdFlights, sdLastError, sdSkyscannerProbe, skyFlights, skyLastWhy } from "@/lib/providers/scrapingdog";

export const dynamic = "force-dynamic";

const CODE = /^[A-Z]{3}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Live flight prices when the flight partner's search cannot be reached
 * (see googleFlights in serpapi.ts). 204 when there is nothing to show —
 * no allowance left, or nothing found — and the page offers links instead.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const origin = (q.get("origin") || "").toUpperCase();
  const destination = (q.get("destination") || "").toUpperCase();
  const departDate = q.get("departDate") || "";
  const returnDate = q.get("returnDate") || "";
  if (!CODE.test(origin) || !CODE.test(destination) || origin === destination || !DAY.test(departDate) || (returnDate && !DAY.test(returnDate))) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const n = (k: string, max: number) => Math.max(0, Math.min(max, Number(q.get(k)) || 0));
  const currency = /^[A-Z]{3}$/.test(q.get("currency") || "") ? (q.get("currency") as string) : "SAR";
  const ask = {
    origin,
    destination,
    departDate,
    returnDate: returnDate || undefined,
    adults: Math.max(1, n("adults", 9)),
    children: n("children", 8),
    infants: n("infants", 4),
    currency,
    locale: (q.get("locale") === "en" ? "en" : "ar") as "ar" | "en",
    directOnly: q.get("directOnly") === "true",
    // The cabin chosen in the form (was always economy here: a Business
    // search from Riyadh showed Economy fares).
    cabin: (["comfort", "business", "first"].includes(q.get("cabin") || "") ? q.get("cabin") : "economy") as "economy" | "comfort" | "business" | "first",
    childrenAges: (q.get("ages") || "")
      .split(",")
      .filter((x) => x.trim() !== "")
      .map((x) => Number(x))
      .filter((x) => Number.isInteger(x) && x >= 0 && x < 18)
      .slice(0, 8),
  };
  // Source probe (own spending check only): Skyscanner through Scrapingdog.
  if (
    q.get("probe") === "sky" &&
    process.env.SMOKE_TOKEN &&
    request.headers.get("x-sfrtna-smoke") === process.env.SMOKE_TOKEN &&
    request.headers.get("x-sfrtna-spend") === "1"
  ) {
    return NextResponse.json(await sdSkyscannerProbe(ask), { headers: { "Cache-Control": "no-store" } });
  }
  // Our page checks (smoke token, no spend header) read cached answers only
  // (isOwnCheck in each provider), so an empty answer there proves nothing
  // about the sources. Say so, for the check alone (8 Dec 2026: the release
  // gate read «no flight» as a provider failure on every run; the real,
  // spending flight search runs once a day in scripts/monitor.mjs).
  const cacheOnly =
    Boolean(process.env.SMOKE_TOKEN) &&
    request.headers.get("x-sfrtna-smoke") === process.env.SMOKE_TOKEN &&
    request.headers.get("x-sfrtna-spend") !== "1";
  // Paid-per-search source first (cheap, prepaid); SerpApi's small free
  // allowance stays for the destination explorer, and answers when the
  // first one is not set up, is out of credit, or finds nothing.
  // sky=1 (the iPhone app with tracking refused, 2 Dec): Skyscanner first —
  // every seller of every flight, within its daily cap.
  // merge=1 (a visitor who allowed tracking, with the partner's list on
  // screen): Skyscanner only, within its own cap — nothing else is spent.
  // sellers=1 (19 Dec 2026, Riyadh showed one Google button a flight): the
  // same, within the whole daily cap, for a visitor whose flights come from us
  // alone. The page asks it beside the plain call, so the first fares are on
  // screen while the sellers are still answering.
  if (q.get("merge") === "1" || q.get("sellers") === "1") {
    const extra = await skyFlights(ask, q.get("sellers") !== "1");
    const mine =
      Boolean(process.env.SMOKE_TOKEN) &&
      request.headers.get("x-sfrtna-smoke") === process.env.SMOKE_TOKEN &&
      request.headers.get("x-sfrtna-spend") === "1";
    if (extra && extra.flights.length > 0) {
      // Control centre: every seller and airline priced for this visitor (src/lib/supply.ts).
      recordSupply(request, flightRows(extra.flights, `${origin}-${destination}`, "Skyscanner"));
      return NextResponse.json(extra, { headers: { "Cache-Control": "no-store" } });
    }
    if (mine) return NextResponse.json({ check: { via: "none", sdError: skyLastWhy() } });
    return new NextResponse(null, { status: 204, headers: cacheOnly ? { "x-sfr-check": "cache-only" } : {} });
  }
  // Server-Timing (audit 4 Dec): first prices took 20–30 s and nothing showed
  // which source spent the time. Names only (sky/sd/serp) and milliseconds —
  // readable in the browser's network panel, no data source named to visitors
  // beyond these codes.
  const timing: string[] = [];
  const timed = async <T,>(name: string, run: () => Promise<T>): Promise<T> => {
    const t0 = Date.now();
    try {
      return await run();
    } finally {
      timing.push(`${name};dur=${Date.now() - t0}`);
    }
  };
  // Every authorised source asked for this visitor answers together, in
  // parallel, and the answers are merged (audit 5 Dec 2026: the first source
  // with any flight used to end the search, so cheaper fares and other
  // sellers from the next source were never seen). Same itinerary once, at
  // its lowest price, every seller kept (lib/flightMerge.ts). SerpApi stays
  // last, only when both are empty: its small free allowance also serves the
  // destination explorer.
  const [sky, sd] = await Promise.all([
    q.get("sky") === "1" ? timed("s1", () => skyFlights(ask)) : Promise.resolve(null),
    timed("s2", () => sdFlights(ask)),
  ]);
  const answers = [sky, sd].filter((a): a is NonNullable<typeof a> => Boolean(a && a.flights.length > 0));
  const first = answers.length === 0 ? null : answers.length === 1 ? answers[0] : { ...answers[0], flights: mergeFlights(...answers.map((a) => a.flights)) };
  const result = first ?? (await timed("s3", () => googleFlights(ask)));
  // Which source answered: for our own site check only, never for visitors.
  // (Only the source check that spends on purpose: page checks keep the 204.)
  const own =
    Boolean(process.env.SMOKE_TOKEN) &&
    request.headers.get("x-sfrtna-smoke") === process.env.SMOKE_TOKEN &&
    request.headers.get("x-sfrtna-spend") === "1";
  const check = own ? { via: first ? [answers.includes(sky as never) && "sky", answers.includes(sd as never) && "sd"].filter(Boolean).join("+") : result ? "serp" : "none", sdOn: sdConfigured(), sdError: `${sdLastError()} | sky: ${skyLastWhy() || "ok"}` } : undefined;
  const st = timing.join(", ");
  // Control centre: this answer, empty or not (src/lib/opsRecord.ts; own checks skipped there).
  recordAnswer(request, "flight", `${origin}-${destination}`, result?.flights.length ?? 0);
  if (!result || result.flights.length === 0) {
    if (own) return NextResponse.json({ check }, { status: 200, headers: { "Server-Timing": st } });
    return new NextResponse(null, { status: 204, headers: { "Server-Timing": st, ...(cacheOnly ? { "x-sfr-check": "cache-only" } : {}) } });
  }
  // Control centre: every seller and airline priced for this visitor (src/lib/supply.ts).
  // A flight without a seller list carries Google Flights' own price.
  recordSupply(request, flightRows(result.flights, `${origin}-${destination}`, "Google Flights"));
  return NextResponse.json(own ? { ...result, check } : result, { headers: { "Cache-Control": "no-store", "Server-Timing": st } });
}
