import { NextResponse } from "next/server";
import { estimateBudget, STYLES, type EstimateLeg, type EstimateRequest, type Style } from "@/lib/ai/budgetEstimate";
import { CONTINENTS, type Continent } from "@/lib/countries";

export const dynamic = "force-dynamic";

const IATA = /^[A-Z]{3}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LEGS = 5;

/**
 * «كم أحتاج؟» (the /budget page) and «ميزانية رحلتي» (رفيق السفر): live
 * flight + hotel for the trip, daily spending from sources. A return trip, a
 * one way (`tripRoute: "oneway"`, `to` = the last hotel night's check-out),
 * several cities (`legs`), or a named hotel (`hotel`).
 */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim().toUpperCase() : "");
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const origin = str(b.origin);
  const destination = str(b.destination);
  const from = typeof b.from === "string" ? b.from : "";
  const to = typeof b.to === "string" ? b.to : "";
  const today = new Date().toISOString().slice(0, 10);
  const adults = Number(b.adults);
  const ages = Array.isArray(b.childrenAges) ? b.childrenAges.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 17).slice(0, 6) : [];
  const infants = Math.min(4, Math.max(0, Math.round(Number(b.infants) || 0)));
  const currency = /^[A-Z]{3}$/.test(str(b.currency)) ? str(b.currency) : "SAR";
  const style: Style = STYLES.includes(b.style as Style) ? (b.style as Style) : "mid";
  const continents = Array.isArray(b.continents) ? (b.continents.filter((c) => (CONTINENTS as string[]).includes(c as string)) as Continent[]) : [];
  const tripRoute = b.tripRoute === "oneway" || b.tripRoute === "multicity" ? b.tripRoute : "roundtrip";
  const rooms = Number.isInteger(b.rooms) ? Math.min(9, Math.max(1, b.rooms as number)) : undefined;
  const hotelIn = b.hotel && typeof b.hotel === "object" ? (b.hotel as Record<string, unknown>) : null;
  const hotel = hotelIn && text(hotelIn.name, 160) ? { name: text(hotelIn.name, 160), area: text(hotelIn.area, 160) } : null;
  const legs: EstimateLeg[] = Array.isArray(b.legs)
    ? b.legs.slice(0, MAX_LEGS + 1).map((l) => {
        const x = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
        return { origin: str(x.origin), destination: str(x.destination), date: typeof x.date === "string" ? x.date : "" };
      })
    : [];
  const nights = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const multi = tripRoute === "multicity";
  const legsOk =
    !multi ||
    (legs.length >= 2 &&
      legs.length <= MAX_LEGS &&
      legs[0].origin === origin &&
      legs.every((l, i) => IATA.test(l.origin) && IATA.test(l.destination) && DAY.test(l.date) && l.date >= today && (i === 0 || l.date >= legs[i - 1].date)) &&
      legs[0].date === from &&
      to >= legs[legs.length - 1].date);
  if (
    (origin && !IATA.test(origin)) ||
    (destination && !IATA.test(destination)) ||
    (!origin && !destination && !hotel) ||
    (multi && !origin) ||
    !legsOk ||
    !DAY.test(from) ||
    !DAY.test(to) ||
    from < today ||
    // Several cities may end at home on the last flight's day; every other trip has a night.
    !(nights >= (multi ? 0 : 1) && nights <= (multi ? 60 : 30)) ||
    !(Number.isInteger(adults) && adults >= 1 && adults <= 9)
  ) {
    return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  }
  const req: EstimateRequest = {
    origin,
    destination: hotel || multi ? "" : destination,
    continents,
    from,
    to,
    adults,
    childrenAges: ages,
    infants,
    currency,
    style,
    directOnly: b.directOnly === true,
    locale: b.locale === "en" ? "en" : "ar",
    tripRoute,
    ...(multi ? { legs } : {}),
    ...(hotel && !multi ? { hotel } : {}),
    ...(rooms ? { rooms } : {}),
    daily: b.daily !== false,
  };
  const result = await estimateBudget(req);
  if (!result) return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503 });
  return NextResponse.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
}
