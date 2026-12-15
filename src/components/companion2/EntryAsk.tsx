"use client";

import { useDictionary } from "@/lib/dict/context";
import { entryQuestion, type Entry } from "@/lib/companion2/journey";
import { CardFrame } from "./LiveCards";
import { TOOL_ICON, toolWord } from "./parts";

type Words = ReturnType<typeof useDictionary>["companion2"];

/**
 * A booking's first choices, as the site's forms ask them (owner 15 Dec):
 * the route, then «عندي وجهة» or «اقترح لي وجهة»; hotels: by name, a city,
 * or a suggestion. Each tap answers one question; the engine's questions
 * follow in the same place once these are done.
 */
export default function EntryAsk({ e, a, onAnswer }: { e: Entry; a: string[]; onAnswer: (value: string) => void }) {
  const d = useDictionary();
  const t = d.companion2;
  const q = entryQuestion(e, a);
  if (!q) return null;
  const question = { route: t.entryRoute, mode: t.entryMode, hotelMode: t.entryHotelMode }[q.key];
  // What he chose already, shown as his answers above the question.
  const chosen = a.map((v) => {
    const all = [...(entryQuestion(e, [])?.chips ?? []), ...(entryQuestion(e, a.slice(0, 1))?.chips ?? [])];
    const c = all.find((x) => x.value === v);
    return c ? (t[c.labelKey as keyof Words] as string) : "";
  });
  return (
    <CardFrame icon={TOOL_ICON[e]} title={toolWord(e, d)} sub={t.needFromYou}>
      <div className="space-y-2.5 p-3.5" data-c2-entry={q.key}>
        {chosen.filter(Boolean).length > 0 && (
          <p className="flex flex-wrap gap-1.5" data-c2-entry-chosen>
            {chosen.filter(Boolean).map((c) => (
              <span key={c} className="rounded-full bg-navy-800 px-3 py-1 text-[12.5px] font-semibold text-white">
                {c}
              </span>
            ))}
          </p>
        )}
        <p className="text-[14.5px] font-bold text-navy-900">{question}</p>
        <div className="flex flex-wrap gap-2">
          {q.chips.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => onAnswer(c.value)}
              data-entry-choice={c.value}
              className="min-h-11 rounded-full bg-white px-4 text-[14px] font-bold text-navy-900 ring-1 ring-navy-200 transition hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sun-500"
            >
              {t[c.labelKey as keyof Words] as string}
            </button>
          ))}
        </div>
      </div>
    </CardFrame>
  );
}
