"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Locale } from "@/lib/types";
import { useDictionary } from "@/lib/dict/context";
import DateRangeInput from "@/components/DateRangeInput";
import HotelCityInput from "@/components/HotelCityInput";
import SmartPlanView from "@/components/smart/SmartPlanView";
import { track } from "@/lib/analytics";
import type { PlanAnswers, SmartPlan } from "@/lib/ai/plan";
import type { RouteOptions } from "@/lib/routePlan";

const COMPANY = ["solo", "couple", "family_kids", "family_adults", "friends", "seniors"] as const;
const INTERESTS = ["famous", "history", "islamic", "museums", "art", "oldtown", "nature", "mountains", "beaches", "relax", "kids", "malls", "souqs", "food", "modern", "photo", "night", "churches"] as const;
const PACE = ["relaxed", "balanced", "packed"] as const;
const START = ["early", "normal", "late"] as const;
const FOOD = ["local", "international", "fine", "quick"] as const;
const MOVE = ["walk_transit", "taxi", "car"] as const;
const SPEND = ["budget", "mid", "luxury"] as const;
const DAY_PART = ["morning", "noon", "evening"] as const;
const NEEDS = ["prayer", "avoid_crowds", "free_first", "less_walking", "stroller", "wheelchair"] as const;

type Step = "where" | "dates" | "split" | "company" | "interests" | "day" | "food" | "move" | "about";

/** Opens the planner on a city page from anywhere on it (e.g. «أنشئ لي خطة»). */
export const SMART_OPEN_EVENT = "sfr-smart-open";

const blank: PlanAnswers = {
  company: "couple",
  interests: ["famous"],
  pace: "balanced",
  start: "normal",
  lateNights: false,
  halalOnly: true,
  food: ["local"],
  vegetarian: false,
  move: "taxi",
  spend: "mid",
  firstVisit: true,
  note: "",
  arrive: "morning",
  leave: "evening",
  needs: ["prayer"],
};

/**
 * «خطتي الذكية»: short questions (one screen each, tap answers), then the
 * plan (src/lib/guidePlan.ts — our own engine on our stored guide). Two forms:
 *   - on a city page: a card that opens the questions full screen;
 *   - standalone (travel tools → the trip plan, the app's «المزيد»): the
 *     questions on the page itself, the city asked first.
 */
export default function SmartPlanner({
  locale,
  code: fixedCode,
  slug: fixedSlug,
  cityName: fixedName,
  standalone = false,
  initial,
}: {
  locale: Locale;
  code?: string;
  slug?: string;
  cityName?: string;
  standalone?: boolean;
  /** Standalone: a city and dates already known (from a search). */
  initial?: { code?: string; slug?: string; cityName?: string; from?: string; to?: string };
}) {
  const t = useDictionary().smart;
  /** Days per city (owner 19 Nov): what the city needs and the cities he could add, fetched after the dates. */
  const [route, setRoute] = useState<RouteOptions | null>(null);
  const [splitStage, setSplitStage] = useState<"ask" | "main" | "others">("ask");
  const [wantMore, setWantMore] = useState<boolean | null>(null);
  const [mainDays, setMainDays] = useState(0);
  const [extra, setExtra] = useState<Record<string, number>>({});
  const offerSplit = Boolean(route && route.options.length && route.days - route.needs >= 2);
  const steps: Step[] = useMemo(() => {
    const list: Step[] = ["dates", ...(offerSplit ? (["split"] as const) : []), "company", "interests", "day", "food", "move", "about"];
    return standalone ? ["where", ...list] : list;
  }, [standalone, offerSplit]);
  const [city, setCity] = useState<{ code: string; slug: string; name: string } | null>(
    fixedSlug && fixedCode ? { code: fixedCode, slug: fixedSlug, name: fixedName ?? "" } : initial?.slug && initial.code ? { code: initial.code, slug: initial.slug, name: initial.cityName ?? "" } : null
  );
  const [cityText, setCityText] = useState(initial?.cityName ?? "");
  const [ready, setReady] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [from, setFrom] = useState(initial?.from ?? "");
  const [to, setTo] = useState(initial?.to ?? "");
  const [a, setA] = useState<PlanAnswers>(blank);
  const [state, setState] = useState<"ask" | "building" | "done" | "error">("ask");
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<SmartPlan | null>(null);
  const [tick, setTick] = useState(0);
  /** A saved plan reopened: its stops by key (swaps made before saving). */
  const [savedKeys, setSavedKeys] = useState<string[][] | undefined>(undefined);
  /** The answers the shown plan was built from. */
  const [built, setBuilt] = useState<PlanAnswers | null>(null);

  // The days this city needs and the cities he could add, for the question after the dates.
  useEffect(() => {
    const n = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1 : 0;
    if (!city || ready !== true || n < 3 || n > 14) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no question without a city and dates
      setRoute(null);
      return;
    }
    let live = true;
    fetch("/api/ai/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preview: true, code: city.code, slug: city.slug, from, to, locale, answers: blank }),
    })
      .then((r) => r.json() as Promise<{ ok: boolean; options?: RouteOptions | null }>)
      .then((j) => {
        if (!live) return;
        const o = j.options ?? null;
        setRoute(o);
        setSplitStage("ask");
        setWantMore(null);
        if (o) {
          setMainDays(o.needs);
          setExtra(Object.fromEntries(o.pick.map((p) => [p.slug, p.days])));
        }
      })
      .catch(() => live && setRoute(null));
    return () => {
      live = false;
    };
  }, [city, ready, from, to, locale]);

  /** The approved split as the plan takes it: the city first, the left-over days back to it. */
  const splitAnswer = (): PlanAnswers["split"] => {
    if (!route) return undefined;
    const others = route.options.filter((o) => extra[o.slug]).map((o) => ({ slug: o.slug, days: extra[o.slug] }));
    const used = others.reduce((n, c) => n + c.days, 0);
    return [{ slug: city!.slug, days: route.days - used }, ...others];
  };

  // Is the plan ready for this city (our guide has its places written up)?
  useEffect(() => {
    if (!city) return;
    let live = true;
    fetch(`/api/ai/status?city=${encodeURIComponent(city.slug)}`)
      .then((r) => r.json() as Promise<{ on: boolean }>)
      .then((j) => live && setReady(j.on))
      .catch(() => live && setReady(false));
    return () => {
      live = false;
    };
  }, [city]);

  // City page: dates from the address, and «أنشئ لي» (or ?mode=auto) opens it.
  useEffect(() => {
    if (standalone) return;
    const q = new URLSearchParams(window.location.search);
    const f = q.get("from");
    const tt = q.get("to");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once
    if (f && /^\d{4}-\d{2}-\d{2}$/.test(f)) setFrom(f);
    if (tt && /^\d{4}-\d{2}-\d{2}$/.test(tt)) setTo(tt);
    if (q.get("mode") === "auto") setOpen(true);
    const onOpen = () => setOpen(true);
    window.addEventListener(SMART_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(SMART_OPEN_EVENT, onOpen);
  }, [standalone]);

  // «افتح» on a saved smart plan (حسابي → ?saved=<id>): rebuilt from its
  // answers and dates, with the swaps made before saving.
  useEffect(() => {
    if (standalone || !city || ready !== true) return;
    const id = new URLSearchParams(window.location.search).get("saved");
    if (!id) return;
    let live = true;
    fetch("/api/plans", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ ok: boolean; plans?: { id: string; plan: { source: string; slug: string; from: string; to: string; days: string[][]; smart?: { answers: PlanAnswers } } }[] }>)
      .then((j) => {
        const saved = j.plans?.find((p) => p.id === id)?.plan;
        if (!live || !saved || saved.source !== "smart" || !saved.smart || saved.slug !== city.slug) return;
        setA(saved.smart.answers);
        setFrom(saved.from);
        setTo(saved.to);
        setOpen(true);
        void build({ answers: saved.smart.answers, from: saved.from, to: saved.to, keys: saved.days });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the city is known to be ready
  }, [standalone, city, ready]);

  // The full-screen layer: questions on a city page; the plan everywhere.
  const layer = open || state === "done";
  useEffect(() => {
    if (!layer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Printing the plan prints only the plan (globals.css → plan-open).
    document.body.classList.add("plan-open");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && state !== "building" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.body.classList.remove("plan-open");
      window.removeEventListener("keydown", onKey);
    };
  });

  useEffect(() => {
    if (state !== "building") return;
    const id = window.setInterval(() => setTick((n) => n + 1), 700);
    return () => window.clearInterval(id);
  }, [state]);

  function close() {
    setOpen(false);
    if (state === "done") setState("ask");
  }

  const days = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1 : 0;
  const can = useMemo(() => {
    const s = steps[step];
    if (s === "where") return Boolean(city) && ready === true;
    if (s === "dates") return days >= 1 && days <= 14;
    if (s === "interests") return a.interests.length > 0;
    if (s === "split") return splitStage !== "ask" || wantMore !== null;
    return true;
  }, [steps, step, city, ready, days, a.interests.length, splitStage, wantMore]);

  /** «التالي»: inside the days question it walks its own three screens first. */
  function next() {
    if (steps[step] === "split" && route) {
      if (splitStage === "ask" && wantMore) return setSplitStage("main");
      if (splitStage === "ask" && wantMore === false) {
        setA({ ...a, route: "single", split: undefined });
        return setStep(step + 1);
      }
      if (splitStage === "main") {
        // All the days in the city: one city after all.
        if (mainDays >= route.days) {
          setA({ ...a, route: "single", split: undefined });
          return setStep(step + 1);
        }
        // Keep only what still fits the days left, nearest first.
        let left = route.days - mainDays;
        const fit: Record<string, number> = {};
        for (const o of route.options) {
          const d = Math.min(extra[o.slug] ?? 0, left);
          if (d > 0) {
            fit[o.slug] = d;
            left -= d;
          }
        }
        setExtra(fit);
        return setSplitStage("others");
      }
      const split = splitAnswer();
      setA({ ...a, route: split && split.length > 1 ? "multi" : "single", split: split && split.length > 1 ? split : undefined });
      return setStep(step + 1);
    }
    setStep(step + 1);
  }
  function back() {
    if (steps[step] === "split" && splitStage !== "ask") return setSplitStage(splitStage === "others" ? "main" : "ask");
    setStep(step - 1);
  }

  async function build(over?: { answers?: PlanAnswers; from?: string; to?: string; keys?: string[][] }) {
    if (!city) return;
    const answers = over?.answers ?? a;
    const f = over?.from ?? from;
    const tt = over?.to ?? to;
    setState("building");
    setTick(0);
    track("ai_plan_start", { city: city.slug, days, standalone, route: answers.route ?? "multi" });
    const started = Date.now();
    try {
      const res = await fetch("/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: city.code, slug: city.slug, from: f, to: tt, locale, answers }),
      });
      const j = (await res.json()) as { ok: boolean; plan?: SmartPlan; reason?: string };
      if (j.ok && j.plan) {
        // A short moment on the building screen, so the steps can be read.
        await new Promise((r) => setTimeout(r, Math.max(0, 2600 - (Date.now() - started))));
        setPlan(j.plan);
        setBuilt(answers);
        setSavedKeys(over?.keys);
        setState("done");
        track("ai_plan_done", { city: city.slug, days, interests: a.interests.join(","), needs: (a.needs ?? []).join(",") });
        return;
      }
      setError(j.reason === "busy" ? t.busy : j.reason === "off" ? t.off : t.failed);
    } catch {
      setError(t.failed);
    }
    track("service_failure", { service: "ai_plan" });
    setState("error");
  }

  if (!standalone && (!city || ready !== true)) return null;

  const chip = (sel: boolean) =>
    `min-h-11 rounded-2xl px-4 py-2.5 text-sm font-bold ring-1 transition text-start ${
      sel ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-900 ring-mist-300 hover:ring-navy-300"
    }`;
  const toggle = <K extends "interests" | "food" | "needs">(k: K, v: string, max: number) =>
    setA((p) => {
      const list = (p[k] ?? []) as string[];
      const next = list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v];
      return { ...p, [k]: next };
    });
  const dayPart = (key: "arrive" | "leave") => (
    <div className="mt-2 grid grid-cols-3 gap-2">
      {DAY_PART.map((d) => (
        <button key={d} type="button" className={`${chip(a[key] === d)} !px-2 text-center`} onClick={() => setA({ ...a, [key]: d })}>
          {t.dayPart[d]}
        </button>
      ))}
    </div>
  );

  const question = (() => {
    switch (steps[step]) {
      case "where":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.whereQ}</h3>
            <p className="mt-1 text-sm text-navy-500">{t.whereHint}</p>
            <div className="mt-4">
              <HotelCityInput
                id="smart-city"
                locale={locale}
                value={cityText}
                onType={(v) => {
                  setCityText(v);
                  setCity(null);
                  setReady(null);
                }}
                onPick={(c, cc) => {
                  const nm = locale === "ar" ? c.nameAr : c.nameEn;
                  setCityText(nm);
                  setReady(null);
                  setCity({ code: cc, slug: c.slug, name: nm });
                }}
                placeholder={t.whereQ}
                className="w-full rounded-2xl border border-mist-300 bg-white px-4 py-3 text-base text-navy-900 outline-none focus:border-sun-400 focus:ring-4 focus:ring-sun-400/20"
              />
            </div>
            {city && ready === false && (
              <div className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
                <p>{t.notReady}</p>
                <Link href={`/${locale}/attractions/${city.code}/${city.slug}#trip-plan`} className="mt-2 inline-block font-extrabold text-sea-700 hover:underline">
                  {t.notReadyLink.replace("{city}", city.name)} ←
                </Link>
              </div>
            )}
          </>
        );
      case "split": {
        if (!route) return null;
        const fill = (x: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((s2, [k, v]) => s2.split(`{${k}}`).join(String(v)), x);
        const nDays = (n: number) => fill(n === 1 ? t.split.day1 : n === 2 ? t.split.day2 : n <= 10 ? t.split.daysFew : t.split.daysMany, { n });
        const stepper = (value: number, set: (n: number) => void, min: number, max: number, label: string) => (
          <div className="flex items-center gap-2" role="group" aria-label={label}>
            <button type="button" onClick={() => set(Math.max(min, value - 1))} disabled={value <= min} aria-label={t.split.less} className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl font-extrabold text-navy-900 ring-1 ring-mist-300 disabled:opacity-40">
              −
            </button>
            <span className="min-w-20 text-center text-base font-extrabold text-navy-950" aria-live="polite">
              {nDays(value)}
            </span>
            <button type="button" onClick={() => set(Math.min(max, value + 1))} disabled={value >= max} aria-label={t.split.more} className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl font-extrabold text-navy-900 ring-1 ring-mist-300 disabled:opacity-40">
              +
            </button>
          </div>
        );
        const v = { city: route.city, country: route.country, needs: nDays(route.needs), days: nDays(route.days), left: nDays(route.days - route.needs) };
        if (splitStage === "ask")
          return (
            <>
              <h3 className="font-display text-xl font-extrabold text-navy-950">{fill(t.split.askQ, v)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-navy-600">{fill(t.split.askHint, v)}</p>
              <div className="mt-4 grid gap-2">
                <button type="button" className={chip(wantMore === true)} onClick={() => setWantMore(true)}>
                  {fill(t.split.yes, v)}
                </button>
                <button type="button" className={chip(wantMore === false)} onClick={() => setWantMore(false)}>
                  {fill(t.split.no, v)}
                </button>
              </div>
            </>
          );
        if (splitStage === "main")
          return (
            <>
              <h3 className="font-display text-xl font-extrabold text-navy-950">{fill(t.split.mainQ, v)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-navy-600">{fill(t.split.mainHint, v)}</p>
              <div className="mt-5 flex justify-center">{stepper(mainDays, setMainDays, 1, route.days, route.city)}</div>
              {mainDays !== route.needs && (
                <button type="button" onClick={() => setMainDays(route.needs)} className="mx-auto mt-3 block text-sm font-bold text-sea-700 underline">
                  {fill(t.split.backToOurs, v)}
                </button>
              )}
            </>
          );
        const leftNow = route.days - mainDays - route.options.reduce((n, o) => n + (extra[o.slug] ?? 0), 0);
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{fill(t.split.othersQ, { ...v, left: nDays(route.days - mainDays) })}</h3>
            <p className="mt-2 text-sm leading-relaxed text-navy-600">{fill(t.split.othersHint, v)}</p>
            <ul className="mt-4 space-y-2">
              {route.options.map((o) => {
                const on = Boolean(extra[o.slug]);
                return (
                  <li key={o.slug} className={`rounded-2xl bg-white p-3 ring-1 ${on ? "ring-navy-900" : "ring-mist-300"}`}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && leftNow < 1}
                        onChange={() => setExtra((p) => (on ? Object.fromEntries(Object.entries(p).filter(([k]) => k !== o.slug)) : { ...p, [o.slug]: Math.max(1, Math.min(o.needs, leftNow)) }))}
                        className="h-5 w-5 accent-navy-900"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-extrabold text-navy-950">{o.name}</span>
                        <span className="block text-xs text-navy-500">{fill(t.split.optionLine, { needs: nDays(o.needs), km: o.km })}</span>
                      </span>
                    </label>
                    {on && <div className="mt-2 flex justify-end">{stepper(extra[o.slug], (n) => setExtra((p) => ({ ...p, [o.slug]: n })), 1, extra[o.slug] + leftNow, o.name)}</div>}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 rounded-2xl bg-sea-50 px-4 py-3 text-sm font-bold text-navy-800 ring-1 ring-sea-100">
              {leftNow > 0 ? fill(t.split.leftToCity, { ...v, left: nDays(leftNow) }) : t.split.allGiven}
            </p>
          </>
        );
      }
      case "dates":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.datesQ}</h3>
            <p className="mt-1 text-sm text-navy-500">{t.datesHint}</p>
            <div className="mt-4">
              <DateRangeInput
                purpose="trip"
                locale={locale}
                departDate={from}
                returnDate={to}
                withReturn
                onChange={({ departDate, returnDate }) => {
                  setFrom(departDate);
                  setTo(returnDate);
                }}
              />
            </div>
            {days > 1 && (
              <>
                <p className="mt-5 text-sm font-bold text-navy-800">{t.arriveQ}</p>
                {dayPart("arrive")}
                <p className="mt-4 text-sm font-bold text-navy-800">{t.leaveQ}</p>
                {dayPart("leave")}
              </>
            )}
          </>
        );
      case "company":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.companyQ}</h3>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {COMPANY.map((c) => (
                <button key={c} type="button" className={chip(a.company === c)} onClick={() => setA({ ...a, company: c })}>
                  {t.company[c]}
                </button>
              ))}
            </div>
            {a.company === "family_kids" && (
              <div className="mt-5">
                <p className="text-sm font-bold text-navy-800">{t.kidsAgesQ}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Array.from({ length: 18 }, (_, n) => n).map((n) => {
                    const sel = (a.kidsAges ?? []).includes(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={sel}
                        onClick={() => setA({ ...a, kidsAges: sel ? (a.kidsAges ?? []).filter((x) => x !== n) : [...(a.kidsAges ?? []), n].slice(0, 6) })}
                        className={`h-10 w-10 rounded-full text-sm font-bold ring-1 ${sel ? "bg-sun-400 text-navy-950 ring-sun-400" : "bg-white text-navy-800 ring-mist-300"}`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        );
      case "interests":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.interestsQ}</h3>
            <p className="mt-1 text-sm text-navy-500">{t.interestsHint}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {INTERESTS.map((i) => (
                <button key={i} type="button" aria-pressed={a.interests.includes(i)} className={chip(a.interests.includes(i))} onClick={() => toggle("interests", i, 8)}>
                  {t.interests[i]}
                </button>
              ))}
            </div>
          </>
        );
      case "day":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.paceQ}</h3>
            <div className="mt-3 grid gap-2">
              {PACE.map((p) => (
                <button key={p} type="button" className={chip(a.pace === p)} onClick={() => setA({ ...a, pace: p })}>
                  {t.pace[p]}
                </button>
              ))}
            </div>
            <h3 className="mt-6 font-display text-lg font-extrabold text-navy-950">{t.startQ}</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {START.map((s) => (
                <button key={s} type="button" className={`${chip(a.start === s)} !px-2 text-center`} onClick={() => setA({ ...a, start: s })}>
                  {t.start[s]}
                </button>
              ))}
            </div>
            <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 ring-1 ring-mist-300">
              <input type="checkbox" checked={a.lateNights} onChange={(e) => setA({ ...a, lateNights: e.target.checked })} className="h-5 w-5 accent-navy-900" />
              <span className="text-sm font-bold text-navy-900">{t.lateNights}</span>
            </label>
          </>
        );
      case "food":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.foodQ}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={a.halalOnly} className={chip(a.halalOnly)} onClick={() => setA({ ...a, halalOnly: !a.halalOnly })}>
                {a.halalOnly ? "✓ " : ""}
                {t.halalOnly}
              </button>
              <button type="button" aria-pressed={a.vegetarian} className={chip(a.vegetarian)} onClick={() => setA({ ...a, vegetarian: !a.vegetarian })}>
                {a.vegetarian ? "✓ " : ""}
                {t.vegetarian}
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {FOOD.map((f) => (
                <button key={f} type="button" aria-pressed={a.food.includes(f)} className={chip(a.food.includes(f))} onClick={() => toggle("food", f, 4)}>
                  {a.food.includes(f) ? "✓ " : ""}
                  {t.food[f]}
                </button>
              ))}
            </div>
          </>
        );
      case "move":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.moveQ}</h3>
            <div className="mt-3 grid gap-2">
              {MOVE.map((m) => (
                <button key={m} type="button" className={chip(a.move === m)} onClick={() => setA({ ...a, move: m })}>
                  {t.move[m]}
                </button>
              ))}
            </div>
            <h3 className="mt-6 font-display text-lg font-extrabold text-navy-950">{t.spendQ}</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {SPEND.map((s) => (
                <button key={s} type="button" className={`${chip(a.spend === s)} text-center`} onClick={() => setA({ ...a, spend: s })}>
                  {t.spend[s]}
                </button>
              ))}
            </div>
          </>
        );
      case "about":
        return (
          <>
            <h3 className="font-display text-xl font-extrabold text-navy-950">{t.firstVisitQ}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className={chip(a.firstVisit)} onClick={() => setA({ ...a, firstVisit: true })}>
                {t.firstVisitYes}
              </button>
              <button type="button" className={chip(!a.firstVisit)} onClick={() => setA({ ...a, firstVisit: false })}>
                {t.firstVisitNo}
              </button>
            </div>
            <h3 className="mt-6 font-display text-lg font-extrabold text-navy-950">{t.needsQ}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {NEEDS.map((n) => {
                const sel = (a.needs ?? []).includes(n);
                return (
                  <button key={n} type="button" aria-pressed={sel} className={chip(sel)} onClick={() => toggle("needs", n, NEEDS.length)}>
                    {sel ? "✓ " : ""}
                    {t.needs[n]}
                  </button>
                );
              })}
            </div>
          </>
        );
    }
  })();

  const last = step === steps.length - 1;
  const title = t.title.replace("{city}", city?.name ?? "");

  const building = (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <div className="sfr-flight-track mb-6 w-full max-w-xs" aria-hidden="true" />
      <p className="font-display text-xl font-extrabold text-navy-950">{t.building}</p>
      <ul className="mt-5 space-y-2 text-start">
        {t.buildingSteps.map((s, i) => {
          const at = Math.min(tick, t.buildingSteps.length - 1);
          return (
            <li key={s} className={`flex items-center gap-2 text-sm font-bold ${i < at ? "text-emerald-700" : i === at ? "text-navy-900" : "text-navy-300"}`}>
              <span aria-hidden="true">{i < at ? "✓" : i === at ? "•" : "○"}</span>
              {s}
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-xs text-navy-500">{t.buildingNote}</p>
    </div>
  );

  const questions = (
    <>
      <div className={standalone ? "" : "flex-1 overflow-y-auto px-4 py-5"}>
        <div className="mx-auto max-w-lg">
          {step === 0 && <p className="mb-5 rounded-2xl bg-sea-50 px-4 py-3 text-sm leading-relaxed text-navy-800 ring-1 ring-sea-100">{t.intro}</p>}
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-mist-200" aria-hidden="true">
            <div className="h-full rounded-full bg-sun-400 transition-all" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </div>
          <p className="mb-2 text-xs font-bold text-navy-500">{t.stepOf.replace("{n}", String(step + 1)).replace("{total}", String(steps.length))}</p>
          {question}
          {state === "error" && (
            <p role="alert" className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>
      <div className={standalone ? "mt-6" : "border-t border-mist-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"}>
        <div className="mx-auto flex max-w-lg gap-2">
          {step > 0 && (
            <button type="button" onClick={back} className="min-h-12 rounded-full px-5 font-bold text-navy-700 ring-1 ring-mist-300">
              {t.back}
            </button>
          )}
          <button
            type="button"
            disabled={!can}
            onClick={() => (last ? build() : next())}
            className="min-h-12 flex-1 rounded-full bg-sun-400 px-5 font-extrabold text-navy-950 shadow-[var(--shadow-sun)] transition hover:bg-sun-300 disabled:opacity-50"
          >
            {last ? (state === "error" ? t.retry : t.build) : t.next}
          </button>
        </div>
      </div>
    </>
  );

  const overlay = (
    <div className="plan-root fixed inset-0 z-[75] flex flex-col bg-mist-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex items-center justify-between gap-3 bg-navy-950 px-4 py-3 text-white print:hidden">
        <p className="min-w-0 truncate font-display text-base font-extrabold">✨ {title}</p>
        {state !== "building" && (
          <button type="button" onClick={close} aria-label={t.close} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
            ✕
          </button>
        )}
      </div>
      {state === "done" && plan ? (
        <div className="flex-1 overflow-y-auto">
          <SmartPlanView
            key={plan.generatedAt}
            locale={locale}
            plan={plan}
            answers={built ?? a}
            initialKeys={savedKeys}
            onRoute={(route) => {
              const next = { ...(built ?? a), route };
              setA(next);
              void build({ answers: next });
            }}
            onNew={() => {
              setPlan(null);
              setState("ask");
              setStep(0);
              if (standalone) setOpen(false);
            }}
          />
        </div>
      ) : state === "building" ? (
        building
      ) : (
        questions
      )}
    </div>
  );

  if (standalone) {
    return (
      <>
        <div className="rounded-3xl bg-white p-5 shadow-[var(--shadow-card)] ring-1 ring-navy-950/5 sm:p-7">{state === "building" ? building : questions}</div>
        {state === "done" && plan && createPortal(overlay, document.body)}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (state === "error") setState("ask");
        }}
        className="flex min-w-0 flex-[1_1_9.5em] items-start gap-2 rounded-2xl bg-sun-400 px-3 py-2.5 text-start text-navy-950 shadow-[var(--shadow-sun)] ring-1 ring-sun-400 transition hover:bg-sun-300"
      >
        <span className="text-xl leading-none" aria-hidden="true">
          🤖
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-display text-sm font-extrabold leading-snug">
            {t.cardTitle}
            <span className="rounded-full bg-navy-950 px-1.5 py-px text-[10px] font-extrabold text-sun-300">{t.badge}</span>
          </span>
          <span className="mt-0.5 block text-[11px] leading-snug text-navy-900/75">{t.cardHint}</span>
        </span>
      </button>
      {layer && createPortal(overlay, document.body)}
    </>
  );
}
