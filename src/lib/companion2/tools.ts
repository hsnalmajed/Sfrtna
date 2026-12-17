/**
 * «رفيق السفر» — ServiceTools (owner 16 Dec, architecture §2.3): one clean
 * function per service, each calling the site's OWN endpoint or data (the
 * single source of truth) and answering in one structured shape. Today the
 * guided conversation draws these results; later the same functions are the
 * tools an LLM calls (`TOOL_MANIFEST` is their description) — nothing here
 * knows which one asked.
 *
 * Rules kept here, whoever calls: no price is ever made up (a result is
 * `priced` only when a live figure came from the partner), unpriced partners
 * are said to be unpriced, the visa status comes only from our checked data
 * (Saudi passport) with its source and date, never a guess.
 *
 * The site's data and `fetch` come in through `ToolDeps`, so `node --test`
 * covers it; src/lib/companion2/siteTools.ts binds the real ones.
 */

import { cityPagePath, resultsPath, seasonsQuery, toBudgetAsk, toPlanAsk } from "../companion/scenarios.ts";
import type { CompanionState } from "../companion/types.ts";
import type { IataResolver } from "../searchUrls.ts";

export type ToolName =
  | "searchFlights"
  | "searchHotels"
  | "getHotelDetails"
  | "searchPackages"
  | "suggestDestinations"
  | "browseDestinations"
  | "getSeasons"
  | "calculateBudget"
  | "generateItinerary"
  | "getActivities"
  | "getTripServices"
  | "checkVisa"
  | "convertCurrency";

export interface PartnerLinkOut {
  partner: string;
  name: string;
  /** Always our own exit (/api/go/…) or a partner search: opened in a new tab with our tag. */
  href: string;
}

export interface ActivityOut {
  code: string;
  title: string;
  photo?: string;
  /** The partner's live «from» price, when it gave one. */
  price: { amount: number; currency: string } | null;
  rating?: number;
  reviews?: number;
  minutes?: number;
  href: string;
}

export interface VisaOut {
  country: string;
  passport: "SA" | "other";
  /** Only for a Saudi passport and a country in our checked data; otherwise null = «تحقّق من المصادر الرسمية». */
  status: { category: "free" | "arrival" | "eta" | "required"; source: string; checked: string; until?: string } | null;
  /** Where to apply: official sources first, then the agencies we list. */
  apply: { kind: "official" | "agency"; name: string; href: string }[];
}

export type ToolResult =
  /** The site's own results page, drawn in the conversation by that page's own body (same requests, same prices). */
  | { kind: "page"; tool: ToolName; href: string; viewAllHref: string; priced: true }
  | { kind: "activities"; tool: ToolName; items: ActivityOut[]; viewAllHref: string; priced: boolean }
  | { kind: "partners"; tool: ToolName; groups: { need: string; links: PartnerLinkOut[] }[]; viewAllHref: string; priced: false }
  | { kind: "visa"; tool: ToolName; visa: VisaOut; viewAllHref: string }
  | { kind: "rate"; tool: ToolName; from: string; to: string; rate: number; amount: number; result: number; updatedAt: string | null }
  | { kind: "seasons"; tool: ToolName; items: unknown[]; viewAllHref: string }
  | { kind: "json"; tool: ToolName; data: unknown; viewAllHref?: string }
  /** Nothing to show: said plainly, never filled with a guess. */
  | { kind: "none"; tool: ToolName; reason: "not_ready" | "no_data" | "no_rate" | "failed" | "no_guide" };

export interface ToolDeps {
  locale: "ar" | "en";
  fetch: typeof fetch;
  iata: IataResolver;
  /** tripEssentials.servicesFor (+ car hire for the dates, + compensation). */
  servicesFor(country: string, city: string, cityNameEn: string): { kind: string; links: PartnerLinkOut[] }[];
  carHire(airport: string, from: string, to: string): PartnerLinkOut[];
  compensation: PartnerLinkOut;
  /** data/visaStatus.ts, Saudi passport only. */
  visaFor(country: string): { category: "free" | "arrival" | "eta" | "required"; source: string; checked: string; until?: string } | null;
  officialVisa(country: string): string | undefined;
  agencyVisa(country: string): string | undefined;
}

/** What each tool is for (the LLM's tool list later; the flows' «which tool answers» now). */
export const TOOL_MANIFEST: Record<ToolName, { description: string; input: string[] }> = {
  searchFlights: { description: "Flights for a route and dates; every seller, live prices, on the site's flight results.", input: ["origin", "destination", "dates", "travelers", "budget?", "flightPrefs?"] },
  searchHotels: { description: "Hotels in a city (or one named hotel) for dates and a party; every site's live price.", input: ["city|hotelName", "dates", "travelers", "budget?", "hotelPrefs?"] },
  getHotelDetails: { description: "One hotel's page: photos, rooms, each room's sellers.", input: ["hotelHref"] },
  searchPackages: { description: "Flight + hotel: the flight results and the destination's hotels, two bookings.", input: ["origin", "destination", "dates", "travelers", "hotelBudget?"] },
  suggestDestinations: { description: "Destinations within a flight budget, with live fares.", input: ["origin", "dates", "travelers", "budget"] },
  browseDestinations: { description: "Continents, countries and our cities to browse.", input: ["country?"] },
  getSeasons: { description: "Destinations at their best in a month.", input: ["month", "seasonPrefs?"] },
  calculateBudget: { description: "A trip's cost from live prices only (flight + hotel).", input: ["route", "origin", "destination|hotel", "dates", "travelers", "style"] },
  generateItinerary: { description: "A day-by-day plan from our own city guide (prayer times, PDF).", input: ["city", "dates", "company", "interests?", "pace?"] },
  getActivities: { description: "Tours and tickets in a city with live prices.", input: ["city", "budget?"] },
  getTripServices: { description: "Airport transfer (live prices), eSIM, car hire, luggage storage, flight compensation partners (links, no price).", input: ["city"] },
  checkVisa: { description: "Visa status for a Saudi passport from our checked data with its source, and where to apply.", input: ["country", "passport"] },
  convertCurrency: { description: "An amount at today's exchange rate.", input: ["from", "to", "amount"] },
};

const servicesHref = (locale: string, country: string, city?: string) => `/${locale}/services?${new URLSearchParams({ code: country, ...(city ? { city } : {}) })}`;

function page(tool: ToolName, s: CompanionState, d: ToolDeps): ToolResult {
  const href = resultsPath(s, d.locale, d.iata);
  return href ? { kind: "page", tool, href, viewAllHref: href, priced: true } : { kind: "none", tool, reason: "not_ready" };
}

/** Flights, hotels, flight + hotel, suggestions: the site's own results (the page body draws them in the conversation). */
export const searchFlights = (s: CompanionState, d: ToolDeps) => page("searchFlights", s, d);
export const searchHotels = (s: CompanionState, d: ToolDeps) => page("searchHotels", s, d);
export const searchPackages = (s: CompanionState, d: ToolDeps) => page("searchPackages", s, d);
export const suggestDestinations = (s: CompanionState, d: ToolDeps) => page("suggestDestinations", s, d);

export function getHotelDetails(hotelHref: string): ToolResult {
  // Our own hotel page only (/ar/… or /en/…), never another site.
  return /^\/(ar|en)\/[^/\\]/.test(hotelHref) ? { kind: "page", tool: "getHotelDetails", href: hotelHref, viewAllHref: hotelHref, priced: true } : { kind: "none", tool: "getHotelDetails", reason: "not_ready" };
}

export function browseDestinations(d: ToolDeps, country?: string): ToolResult {
  return { kind: "json", tool: "browseDestinations", data: { country: country ?? null }, viewAllHref: `/${d.locale}/attractions` };
}

/** Every partner for the city's needs (links, no price) + flight compensation; transfer prices come from getActivities(q: transfer). */
export function getTripServices(input: { country: string; city: string; cityNameEn: string; airport?: string; dates?: { from: string; to: string } }, d: ToolDeps, needs?: string[]): ToolResult {
  const groups = d.servicesFor(input.country, input.city, input.cityNameEn).map((g) => ({ need: g.kind, links: g.links }));
  const cars = input.airport && input.dates ? d.carHire(input.airport, input.dates.from, input.dates.to) : [];
  if (cars.length) {
    const row = groups.find((g) => g.need === "car");
    if (row) row.links = [...row.links, ...cars];
    else groups.push({ need: "car", links: cars });
  }
  groups.push({ need: "compensation", links: [d.compensation] });
  const kept = needs ? groups.filter((g) => needs.includes(g.need)) : groups;
  return kept.length
    ? { kind: "partners", tool: "getTripServices", groups: kept, viewAllHref: servicesHref(d.locale, input.country, input.city), priced: false }
    : { kind: "none", tool: "getTripServices", reason: "no_data" };
}

export function checkVisa(input: { country: string; passport: "SA" | "other" }, d: ToolDeps): ToolResult {
  const status = input.passport === "SA" ? d.visaFor(input.country) : null;
  const apply: VisaOut["apply"] = [];
  const official = d.officialVisa(input.country);
  if (official) apply.push({ kind: "official", name: "official", href: official });
  const agency = d.agencyVisa(input.country);
  if (agency) apply.push({ kind: "agency", name: "Direct", href: agency });
  return { kind: "visa", tool: "checkVisa", visa: { country: input.country, passport: input.passport, status, apply }, viewAllHref: `/${d.locale}/visa` };
}

async function getJson<T>(d: ToolDeps, url: string, init?: RequestInit): Promise<T | null> {
  try {
    const r = await d.fetch(url, init);
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

export async function convertCurrency(input: { from: string; to: string; amount: number }, d: ToolDeps): Promise<ToolResult> {
  if (!/^[A-Z]{3}$/.test(input.from) || !/^[A-Z]{3}$/.test(input.to) || !(input.amount > 0)) return { kind: "none", tool: "convertCurrency", reason: "not_ready" };
  const j = await getJson<{ rate: number | null; updatedAt?: string | null }>(d, `/api/rates?from=${input.from}&to=${input.to}`);
  if (!j || typeof j.rate !== "number" || !(j.rate > 0)) return { kind: "none", tool: "convertCurrency", reason: "no_rate" };
  return { kind: "rate", tool: "convertCurrency", from: input.from, to: input.to, rate: j.rate, amount: input.amount, result: Math.round(input.amount * j.rate * 100) / 100, updatedAt: j.updatedAt ?? null };
}

/** Tours and tickets (or the airport transfer, `q: "airport transfer"`) at the partner's live price. */
export async function getActivities(input: { country: string; city: string; q?: string; n?: number }, d: ToolDeps): Promise<ToolResult> {
  const p = new URLSearchParams({ city: input.city, n: String(input.n ?? 12) });
  if (input.q) p.set("q", input.q);
  const j = await getJson<{ ok: boolean; offers?: { code: string; title: string; photo?: string; priceFrom?: number; currency: string; rating?: number; reviewCount?: number; durationMinutes?: number; url: string }[] }>(d, `/api/viator/offers?${p}`);
  if (!j) return { kind: "none", tool: "getActivities", reason: "failed" };
  const items: ActivityOut[] = (j.ok ? (j.offers ?? []) : []).map((o) => ({
    code: o.code,
    title: o.title,
    photo: o.photo,
    price: typeof o.priceFrom === "number" && o.priceFrom > 0 ? { amount: o.priceFrom, currency: o.currency } : null,
    rating: o.rating,
    reviews: o.reviewCount,
    minutes: o.durationMinutes,
    href: o.url,
  }));
  const viewAllHref = input.q ? servicesHref(d.locale, input.country, input.city) : cityPagePath(d.locale, { country: input.country, slug: input.city }, { view: "activities" });
  return items.length ? { kind: "activities", tool: "getActivities", items, viewAllHref, priced: items.some((i) => i.price) } : { kind: "none", tool: "getActivities", reason: "no_data" };
}

export async function getSeasons(s: CompanionState, d: ToolDeps): Promise<ToolResult> {
  const q = seasonsQuery(s, d.locale);
  if (!q) return { kind: "none", tool: "getSeasons", reason: "not_ready" };
  const j = await getJson<{ items: unknown[] }>(d, `/api/companion/seasons?${q}`);
  if (!j) return { kind: "none", tool: "getSeasons", reason: "failed" };
  return j.items.length ? { kind: "seasons", tool: "getSeasons", items: j.items, viewAllHref: `/${d.locale}/seasons` } : { kind: "none", tool: "getSeasons", reason: "no_data" };
}

export async function generateItinerary(s: CompanionState, d: ToolDeps): Promise<ToolResult> {
  const ask = toPlanAsk(s, d.locale);
  if (!ask) return { kind: "none", tool: "generateItinerary", reason: "not_ready" };
  const j = await getJson<{ ok: boolean; plan?: unknown; reason?: string }>(d, "/api/ai/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ask) });
  if (!j) return { kind: "none", tool: "generateItinerary", reason: "failed" };
  if (!j.ok || !j.plan) return { kind: "none", tool: "generateItinerary", reason: j.reason === "noguide" ? "no_guide" : "failed" };
  return { kind: "json", tool: "generateItinerary", data: j.plan, viewAllHref: cityPagePath(d.locale, { country: ask.code, slug: ask.slug }, { view: "plan" }) };
}

/** Live prices only (the budget engine refuses to estimate): needs the traveller's AI consent where daily costs are asked. */
export async function calculateBudget(s: CompanionState, d: ToolDeps, daily = false): Promise<ToolResult> {
  const ask = toBudgetAsk(s);
  if (!ask) return { kind: "none", tool: "calculateBudget", reason: "not_ready" };
  const j = await getJson<{ ok?: boolean; result?: unknown }>(d, "/api/budget-estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...ask, locale: d.locale, daily }) });
  if (!j?.ok || !j.result) return { kind: "none", tool: "calculateBudget", reason: "failed" };
  return { kind: "json", tool: "calculateBudget", data: j.result };
}
