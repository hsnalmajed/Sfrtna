"use client";

import { useEffect, useState } from "react";
import { trackCompanion } from "@/lib/analytics";
import { useDictionary } from "@/lib/dict/context";
import type { Tool } from "@/lib/companion2/journey";
import Icon from "@/components/ui/Icon";
import { btnLine } from "./LiveCards";
import { TOOL_ICON, ToolGrid, fill, toolCard } from "./parts";

const FIRST = 6;

/**
 * «أكمل رحلتك إلى …» (owner 17 Dec): under every service and on his return —
 * what the trip can still use, in the order for what he just did (after a
 * flight: hotel · plan · transfer · activities · eSIM · visa), each with one
 * line; «المزيد», every service one tap away («كل الخدمات»), and
 * «انتهيت من رحلتي (حفظ وإغلاق)». The next service starts from the trip:
 * nothing he told is asked again.
 */
export default function ContinueTrip({ place, tools, onPick, onFinish }: { place: string; tools: Tool[]; onPick: (t: Tool) => void; onFinish: () => void }) {
  const d = useDictionary();
  const t = d.companion2;
  const words = t.cont as Record<string, readonly [string, string] | undefined>;
  const [more, setMore] = useState(false);
  const [all, setAll] = useState(false);
  const shown = more ? tools : tools.slice(0, FIRST);
  const offered = tools.slice(0, FIRST).join(",");
  useEffect(() => {
    if (offered) offered.split(",").forEach((x) => trackCompanion("next", `offered:${x}`));
  }, [offered]);
  return (
    <section className="space-y-3 rounded-2xl bg-white p-3.5 shadow-[0_6px_24px_-16px_rgba(4,24,47,0.45)] ring-1 ring-sun-300" data-c2-continue data-c2-next-trip>
      <h3 className="font-display text-[16px] font-extrabold text-navy-900">{place ? fill(t.contTitle, { place }) : t.contTitleNone}</h3>
      {shown.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {shown.map((tool) => {
            const [name, line] = words[tool] ?? toolCard(tool, d);
            return (
              <li key={tool}>
                <button
                  type="button"
                  onClick={() => {
                    trackCompanion("next", `took:${tool}`);
                    onPick(tool);
                  }}
                  className="flex min-h-[56px] w-full items-center gap-3 rounded-xl bg-mist-50 px-3 py-2 text-start ring-1 ring-mist-200 hover:ring-navy-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50"
                  data-next-trip={tool}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-navy-700 ring-1 ring-mist-200">
                    <Icon name={TOOL_ICON[tool]} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-extrabold text-navy-900">{fill(name, { place })}</span>
                    <span className="block text-[12.5px] leading-snug text-navy-600">{line}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {!more && tools.length > FIRST && (
          <button type="button" className={btnLine} onClick={() => setMore(true)} data-c2-next-more>
            {t.nextMore}
          </button>
        )}
        <button type="button" className={btnLine} onClick={() => setAll((x) => !x)} aria-expanded={all} data-c2-next-all>
          {t.nextAll}
        </button>
      </div>
      {all && <ToolGrid onPick={onPick} compact />}
      <button type="button" onClick={onFinish} className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-navy-900 px-4 text-[14.5px] font-bold text-white hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50" data-c2-finish>
        {t.contFinish}
      </button>
    </section>
  );
}
