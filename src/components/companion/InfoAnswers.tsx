"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { cityPagePath, seasonsQuery } from "@/lib/companion/scenarios";
import type { CompanionState } from "@/lib/companion/types";
import type { SeasonPick } from "@/app/api/companion/seasons/route";
import { CLASS_DOT } from "@/lib/travelSeason/labels";
import { visaCheckedAt, visaStatusFor } from "@/data/visaStatus";
import { IATA_TRAVEL_CENTRE_URL, SAUDI_MOFA_URL, directVisaUrl, flagImageUrl, officialVisaUrl } from "@/lib/visaProviders";
import { CURRENCIES } from "@/lib/currencies";

const card = "mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-mist-200 shadow-sm";
const linkBtn =
  "mt-3 inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[14px] font-bold text-sea-700 ring-1 ring-mist-300 hover:bg-mist-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500";
const busy = <div className="h-24 animate-pulse rounded-2xl bg-mist-100" aria-busy="true" />;

function day(iso: string, locale: Locale): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * «مواسم السفر»: every destination at its best in the month (the «متى أسافر؟»
 * page's own rule), 24 at a time as he scrolls; a card opens the city.
 */
export function SeasonsAnswer({ state, locale }: { state: CompanionState; locale: Locale }) {
  const dict = useDictionary();
  const t = dict.companion;
  const q = seasonsQuery(state, locale);
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ key: string; items: SeasonPick[] | null } | null>(null);
  const [limit, setLimit] = useState(24);
  const [tail, setTail] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!q) return;
    let live = true;
    const k = `${q}#${tries}`;
    fetch(`/api/companion/seasons?${q}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ items: SeasonPick[] }>) : Promise.reject(new Error("failed"))))
      .then((j) => live && setGot({ key: k, items: j.items }))
      .catch(() => live && setGot({ key: k, items: null }));
    return () => {
      live = false;
    };
  }, [q, tries]);
  useEffect(() => {
    if (!tail) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setLimit((n) => n + 24), { rootMargin: "800px 0px" });
    io.observe(tail);
    return () => io.disconnect();
  }, [tail, limit]);
  if (!q || !state.slots.month) return null;
  const month = dict.citySeasons.monthNames[state.slots.month - 1];
  const items = got?.key === `${q}#${tries}` ? got.items : undefined;
  const nf = locale === "ar" ? "ar-SA-u-nu-latn" : "en-US";
  const temp = (p: SeasonPick) =>
    p.high === null ? "" : p.low === null ? `${Math.round(p.high)}°` : dict.travelSeasons.highLow.replace("{low}", String(Math.round(p.low))).replace("{high}", String(Math.round(p.high)));
  return (
    <div className={card} data-companion-answer="seasons">
      {items === undefined && busy}
      {items === null && (
        <div role="alert">
          <p className="text-[14px] font-semibold text-rose-700">{t.planFailed}</p>
          <button type="button" onClick={() => setTries((n) => n + 1)} className={linkBtn}>
            {t.tryAgain}
          </button>
        </div>
      )}
      {items && (
        <>
          <p className="mb-3 text-[15px] font-extrabold text-navy-900" data-companion-count={items.length}>
            🌤️ {(items.length ? t.seasonsCount.replace("{n}", items.length.toLocaleString(nf)) : t.seasonsNone).replace("{month}", month)}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.slice(0, limit).map((p) => (
              <li key={`${p.code}-${p.slug}`}>
                <Link target="_blank" rel="noopener noreferrer"
                  href={cityPagePath(locale, { country: p.code, slug: p.slug })}
                  className="flex min-h-11 items-start gap-2.5 rounded-xl bg-mist-50 p-2.5 ring-1 ring-mist-200 transition hover:ring-sun-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={flagImageUrl(p.code, 80)} alt="" loading="lazy" className="mt-0.5 h-5 w-7 shrink-0 rounded-sm object-cover ring-1 ring-black/10" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-extrabold leading-snug text-navy-900">
                      {p.name} <span className="font-semibold text-navy-500">· {p.country}</span>
                    </span>
                    <span className="mt-0.5 block text-[12px] font-bold text-emerald-700">
                      {CLASS_DOT[p.cls]} {dict.travelSeasons.classes[p.cls]}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-navy-600">
                      {[p.icon && p.season ? `${p.icon} ${p.season}` : p.season, temp(p)].filter(Boolean).join(" · ")}
                    </span>
                    {p.highlight && (
                      <span className="mt-0.5 block text-[12px] leading-snug text-navy-600">
                        {p.highlightIcon} {p.highlight}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {limit < items.length && (
            <div ref={setTail} className="mt-2 flex justify-center">
              <button type="button" onClick={() => setLimit((n) => n + 96)} className={linkBtn}>
                {t.seasonsMore.replace("{n}", (items.length - limit).toLocaleString(nf))}
              </button>
            </div>
          )}
        </>
      )}
      <Link target="_blank" rel="noopener noreferrer" href={`/${locale}/seasons`} className={`${linkBtn} me-2`}>
        {t.seasonsAll}
      </Link>
    </div>
  );
}

/**
 * «التأشيرة» (owner F2, 9 Dec): for a Saudi passport, the type only from the
 * sourced, dated visa data, with «تأكّد قبل السفر»; then where to apply
 * (official sites and Direct). A country not in the data, or another
 * passport: no type at all — the official places to check.
 */
export function VisaAnswer({ state, locale }: { state: CompanionState; locale: Locale }) {
  const dict = useDictionary();
  const t = dict.companion;
  const country = state.slots.country;
  if (!country) return null;
  const saudi = state.slots.nationality === "sa";
  const status = saudi ? visaStatusFor(country.code) : undefined;
  const label = status
    ? { free: dict.visa.statusFree, arrival: dict.visa.statusArrival, eta: dict.visa.statusEta, required: dict.visa.statusRequired }[status.category]
    : "";
  const tone = status ? { free: "text-emerald-700", arrival: "text-sea-700", eta: "text-sun-700", required: "text-rose-700" }[status.category] : "";
  const portal = officialVisaUrl(country.code);
  const out = "inline-flex min-h-11 items-center rounded-xl px-4 text-[14px] font-bold ring-1 ring-mist-300 hover:bg-mist-100";
  return (
    <div className={card} data-companion-answer="visa" data-visa={status?.category ?? "none"}>
      {saudi ? (
        <>
          <p className="text-[13px] font-bold text-navy-600">🛂 {t.visaFor.replace("{country}", country.label)}</p>
          {status ? (
            <>
              <p className={`mt-1 text-[20px] font-extrabold ${tone}`}>{label}</p>
              <p className="mt-1 text-[12px] text-navy-600">{t.visaChecked.replace("{date}", day(visaCheckedAt(status), locale))}</p>
              <a
                href={status.source}
                target="_blank"
                rel="noopener noreferrer"
                className="-ms-2 inline-flex min-h-11 items-center rounded-lg px-2 text-[13px] font-bold text-sea-700 underline underline-offset-2 hover:bg-mist-100"
              >
                {t.visaSource} ↗
              </a>
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-semibold leading-snug text-amber-900 ring-1 ring-amber-200">⚠️ {t.visaVerify}</p>
            </>
          ) : (
            <p className="mt-1 text-[14px] font-semibold text-navy-800">{t.visaUnknown.replace("{country}", country.label)}</p>
          )}
          <ApplyLinks code={country.code} name={country.label} locale={locale} />
          <Link target="_blank" rel="noopener noreferrer" href={`/${locale}/visa/${country.code}`} className={linkBtn}>
            {t.visaDetails}
          </Link>
        </>
      ) : (
        <>
          <p className="text-[14px] font-semibold text-navy-800">{t.visaOther}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={IATA_TRAVEL_CENTRE_URL} target="_blank" rel="noopener noreferrer" className={`${out} text-navy-900`}>
              ✈️ {t.visaIata} ↗
            </a>
            {portal?.startsWith("https://") && (
              <a href={portal} target="_blank" rel="noopener noreferrer" className={`${out} text-navy-900`}>
                🏛 {t.visaPortal.replace("{country}", country.label)} ↗
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Where to check and where to apply — the same doors as the visa pages
 * (VisaOfficialLinks, which is server-side words): IATA's Travel Centre, the
 * Saudi foreign ministry, the country's verified portal and Direct.
 */
function ApplyLinks({ code, name, locale }: { code: string; name: string; locale: Locale }) {
  const v = useDictionary().visa;
  const official = officialVisaUrl(code);
  const direct = directVisaUrl(code, locale);
  const row = "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-center text-[14px] font-bold transition";
  return (
    <div className="mt-3 space-y-2" data-visa-links>
      <a href={IATA_TRAVEL_CENTRE_URL} target="_blank" rel="noopener noreferrer" className={`${row} bg-navy-900 text-white hover:bg-navy-800`}>
        ✈️ {v.iataButton.replace("{country}", name)} ↗
      </a>
      <a href={SAUDI_MOFA_URL} target="_blank" rel="noopener noreferrer" className={`${row} text-navy-900 ring-1 ring-mist-300 hover:bg-mist-100`}>
        🇸🇦 {v.checkMofa} ↗
      </a>
      {official?.startsWith("https://") && (
        <a href={official} target="_blank" rel="noopener noreferrer" className={`${row} text-navy-900 ring-1 ring-mist-300 hover:bg-mist-100`}>
          🏛 {v.badgeOfficial} · {v.applyOfficial} ↗
        </a>
      )}
      {direct && (
        <a href={direct} target="_blank" rel="noopener noreferrer" className={`${row} bg-sun-400 text-navy-950 hover:bg-sun-300`}>
          📄 {v.badgeDirect} · {v.applyDirect} ↗
        </a>
      )}
      <p className="text-[12px] leading-relaxed text-navy-500">{official || direct ? v.applyExternalNote : v.noApplyRoute}</p>
    </div>
  );
}

/** «العملة»: the live rate and the amount converted; no rate → said, no number. */
export function CurrencyAnswer({ state, locale }: { state: CompanionState; locale: Locale }) {
  const t = useDictionary().companion;
  const m = state.slots.money;
  const key = m ? `${m.from}-${m.to}` : "";
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<{ key: string; rate: number | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!m) return;
    let live = true;
    const k = `${m.from}-${m.to}#${tries}`;
    fetch(`/api/rates?from=${m.from}&to=${m.to}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ rate: number | null }>) : Promise.reject(new Error("failed"))))
      .then((j) => live && setGot({ key: k, rate: j.rate, failed: false }))
      .catch(() => live && setGot({ key: k, rate: null, failed: true }));
    return () => {
      live = false;
    };
  }, [m, tries]);
  if (!m) return null;
  const res = got?.key === `${key}#${tries}` ? got : undefined;
  const dec = (code: string) => CURRENCIES.find((c) => c.code === code)?.decimals ?? 2;
  const fmt = (v: number, d: number) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return (
    <div className={card} data-companion-answer="currency">
      {!res && busy}
      {res && res.rate !== null && (
        <>
          <p className="text-[12px] font-bold text-navy-500">{t.moneyLive}</p>
          <p className="mt-1 text-[22px] font-extrabold text-navy-950" dir="ltr" data-companion-converted>
            {fmt(Number(m.amount), 0)} {m.from} = {fmt(Number(m.amount) * res.rate, dec(m.to))} {m.to}
          </p>
          <p className="mt-1 text-[13px] font-semibold text-navy-600" dir="ltr">
            {t.moneyRate.replace("{from}", m.from).replace("{rate}", fmt(res.rate, Math.max(2, dec(m.to)) + 2)).replace("{to}", m.to)}
          </p>
        </>
      )}
      {res && res.rate === null && (
        <div role="alert">
          <p className="text-[14px] font-semibold text-navy-800">{t.moneyNoRate}</p>
          {res.failed && (
            <button type="button" onClick={() => setTries((n) => n + 1)} className={linkBtn}>
              {t.tryAgain}
            </button>
          )}
        </div>
      )}
      <Link target="_blank" rel="noopener noreferrer" href={`/${locale}/currency?${new URLSearchParams({ from: m.from, to: m.to })}`} className={`${linkBtn} me-2`}>
        {t.moneyOpen}
      </Link>
    </div>
  );
}
