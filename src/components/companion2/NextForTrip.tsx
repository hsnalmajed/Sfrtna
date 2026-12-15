"use client";

import { useEffect, useState } from "react";
import { trackCompanion } from "@/lib/analytics";
import { useDictionary } from "@/lib/dict/context";
import type { Tool } from "@/lib/companion2/journey";
import Icon from "@/components/ui/Icon";
import { btnLine } from "./LiveCards";
import { TOOL_ICON, ToolGrid, toolWord } from "./parts";

/**
 * «التالي لرحلتك» (owner 15 Dec): what this trip can still use, in the order
 * for what he just did — four first, «المزيد» for the rest, every service
 * one tap away («كل الخدمات»), and «انتهيت» to close the trip.
 */
export default function NextForTrip({ tools, onPick, onFinish }: { tools: Tool[]; onPick: (t: Tool) => void; onFinish: () => void }) {
  const d = useDictionary();
  const t = d.companion2;
  const [more, setMore] = useState(false);
  const [all, setAll] = useState(false);
  const shown = more ? tools : tools.slice(0, 4);
  // Counted once per list shown: what we offered after this step.
  const offered = tools.slice(0, 4).join(",");
  useEffect(() => {
    if (offered) offered.split(",").forEach((x) => trackCompanion("next", `offered:${x}`));
  }, [offered]);
  return (
    <section className="space-y-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-mist-200" data-c2-next-trip>
      <h3 className="font-display text-[15.5px] font-extrabold text-navy-900">{t.nextForTrip}</h3>
      {shown.length > 0 && (
        <ul className="grid grid-cols-2 gap-2">
          {shown.map((tool) => (
            <li key={tool}>
              <button
                type="button"
                onClick={() => {
                  trackCompanion("next", `took:${tool}`);
                  onPick(tool);
                }}
                className="flex min-h-[48px] w-full items-center gap-2 rounded-xl bg-mist-50 px-3 text-start text-[13.5px] font-bold text-navy-900 ring-1 ring-mist-200 hover:ring-navy-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sun-400/50"
                data-next-trip={tool}
              >
                <Icon name={TOOL_ICON[tool]} className="h-[18px] w-[18px] shrink-0 text-navy-600" />
                <span className="min-w-0">{toolWord(tool, d)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {!more && tools.length > 4 && (
          <button type="button" className={btnLine} onClick={() => setMore(true)} data-c2-next-more>
            {t.nextMore}
          </button>
        )}
        <button type="button" className={btnLine} onClick={() => setAll((x) => !x)} aria-expanded={all} data-c2-next-all>
          {t.nextAll}
        </button>
        <button type="button" className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-navy-900 px-4 text-[14px] font-bold text-white hover:bg-navy-800" onClick={onFinish} data-c2-finish>
          {t.finish}
        </button>
      </div>
      {all && <ToolGrid onPick={onPick} compact />}
    </section>
  );
}
