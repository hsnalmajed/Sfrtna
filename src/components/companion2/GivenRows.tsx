"use client";

import { useDictionary } from "@/lib/dict/context";
import type { Locale } from "@/lib/types";
import { airportShort } from "@/lib/airports";
import type { CompanionState, SlotId } from "@/lib/companion/types";
import { stepsFor } from "@/lib/companion/scenarios";
import { wordAt } from "@/components/companion/StepInput";
import type { Given } from "@/lib/companion2/steps";
import { fill } from "./parts";

type Dict = ReturnType<typeof useDictionary>;

const day = (iso: string, locale: Locale) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", { day: "numeric", month: "short" }) : "";

/** One answer, told back in a few words. */
export function answerText(slot: SlotId, s: CompanionState, locale: Locale, d: Dict): string {
  const t = d.companion2;
  const t1 = d.companion;
  const x = s.slots;
  const arrow = locale === "ar" ? " ← " : " → ";
  switch (slot) {
    case "tripRoute": {
      const r = x.tripRoute;
      if (r === "multicity") return s.intent === "suggest" ? t1.routeCountries : t.entryMulticity;
      return r === "oneway" ? t.entryOneway : t.entryRoundtrip;
    }
    case "origin":
      return x.origin ? airportShort(x.origin.code, x.origin.label, locale) : "";
    case "destination":
      return [x.origin ? airportShort(x.origin.code, x.origin.label, locale) : "", x.destination ? airportShort(x.destination.code, x.destination.label, locale) : ""].filter(Boolean).join(arrow);
    case "dates":
      return [day(x.dates?.depart ?? "", locale), day(x.dates?.ret ?? "", locale)].filter(Boolean).join(" – ");
    case "legs":
      return (x.legs ?? [])
        .map((l, i) => `${airportShort(i === 0 ? x.origin?.code ?? l.origin ?? "" : l.origin || x.legs![i - 1].destination, "", locale)}${arrow}${airportShort(l.destination, "", locale)} ${day(l.date, locale)}`)
        .join(" · ");
    case "travelers": {
      const p = x.travelers?.party;
      if (!p) return "";
      const n = p.adults + p.childrenAges.length + p.infants;
      const kids = p.childrenAges.length + p.infants;
      const cabin = s.intent === "flights" || s.intent === "combo" ? d.form.cabins[x.travelers!.cabin] : "";
      return [fill(t.p1Pax, { n }), kids ? fill(t.p1Children, { n: kids }) : "", cabin].filter(Boolean).join(" · ");
    }
    case "budget":
      return x.budget ? `${Number(x.budget.amount).toLocaleString("en-US")} ${x.budget.currency}` : "";
    case "hotelBudget":
      return x.hotelBudget ? `${Number(x.hotelBudget).toLocaleString("en-US")} ${x.budget?.currency ?? ""}`.trim() : "";
    case "flightPrefs":
      return x.flightPrefs?.directOnly ? t.p1DirectOnly : t.p1NoPref;
    case "stops":
      return x.stops ? String(x.stops) : t.p1StopsAuto;
    case "suggestWith":
      return x.suggestWith === "combo" ? t1.withCombo : t1.withFlight;
    case "suggestPrefs": {
      const p = x.suggestPrefs;
      if (!p) return t.p1NoPref;
      const words = [
        ...p.continents.map((c) => d.attractions.continents[c]),
        ...p.categories.map((c) => d.categories[c]),
        ...p.seasonKinds.map((k) => d.filters.seasonKinds[k]),
      ];
      return words.length ? words.join("، ") : t.p1NoPref;
    }
    case "city":
      return x.city?.text ?? "";
    case "hotelName":
      return [x.hotelName?.label || x.hotelName?.name, x.hotelName?.areaLabel].filter(Boolean).join(" · ");
    case "hotelOut":
      return day(x.hotelOut ?? "", locale);
    case "cityRef":
      return x.cityRef?.label ?? "";
    case "country":
      return x.country?.label ?? "";
    case "hotelPrefs": {
      const p = x.hotelPrefs;
      if (!p) return t.p1NoPref;
      const words = [p.minStars ? `${p.minStars}★+` : "", p.breakfast ? d.hotelPrefs.breakfastYes : ""].filter(Boolean);
      return words.length ? words.join(" · ") : t.p1NoPref;
    }
    case "interests":
      return (x.interests ?? []).map((k) => d.smart.interests[k].replace(/^\S+\s/, "")).join("، ") || t.p1NoPref;
    case "month":
      return x.month ? d.citySeasons.monthNames[x.month - 1] : "";
    case "seasonPrefs": {
      const p = x.seasonPrefs;
      const words = p ? [...p.continents.map((c) => d.attractions.continents[c]), ...p.seasonKinds.map((k) => d.filters.seasonKinds[k])] : [];
      return words.length ? words.join("، ") : t.p1NoPref;
    }
    case "money":
      return x.money ? `${x.money.amount || "1"} ${x.money.from} ${arrow.trim()} ${x.money.to}` : "";
    default: {
      // A chips step: the chip's own words.
      const step = stepsFor(s).find((st) => st.slot === slot);
      const v = (x as Record<string, unknown>)[slot];
      const chip = step?.chips?.find((c) => c.value === String(v));
      return chip ? wordAt(d, chip.labelKey) : "✓";
    }
  }
}

/**
 * The answers already given, one short line each with a small «تعديل»
 * (owner 17 Dec, phase 1): the question being asked stays the only card.
 */
export default function GivenRows({
  given,
  state,
  locale,
  head,
  onEdit,
  told,
}: {
  given: Given[];
  state: CompanionState;
  locale: Locale;
  /** The trip parts these answers came from (not asked again), for the checks. */
  told?: string;
  /** Lines before the engine's (the route and the way, chosen first). */
  head?: { key: string; label: string; value: string; onEdit?: () => void }[];
  onEdit?: (slot: SlotId) => void;
}) {
  const d = useDictionary();
  const t = d.companion2;
  const labels = t.p1Sum as Record<string, string>;
  const rows = [
    ...(head ?? []),
    ...given.map((g) => ({
      key: g.step.slot,
      label: labels[g.step.slot] ?? labels.other,
      value: g.skipped ? t.p1Skipped : answerText(g.step.slot, state, locale, d),
      onEdit: onEdit ? () => onEdit(g.step.slot) : undefined,
    })),
  ];
  if (!rows.length) return null;
  return (
    <ul className="divide-y divide-mist-100 border-b border-mist-100 bg-mist-50/70" data-c2-given data-c2-from-trip={told || undefined}>
      {rows.map((r) => (
        <li key={r.key} className="flex min-h-[40px] items-center gap-2 px-3.5 py-1" data-c2-given-row={r.key}>
          <span className="w-[5.5rem] shrink-0 text-[12px] font-semibold text-navy-500">{r.label}</span>
          <span className="min-w-0 flex-1 break-words text-[13.5px] font-bold text-navy-900">{r.value}</span>
          {r.onEdit && (
            <button type="button" onClick={r.onEdit} className="min-h-[36px] shrink-0 rounded-lg px-2.5 text-[12.5px] font-bold text-sea-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500" data-c2-given-edit={r.key}>
              {t.p1Edit}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
