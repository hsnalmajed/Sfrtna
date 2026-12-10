import { NextResponse } from "next/server";
import { aiConfigured, aiJson } from "@/lib/ai/provider";
import { takeAi } from "@/lib/ai/quota";
import { readJson, writeJson } from "@/lib/edgeCache";
import { searchAirports } from "@/lib/airports";
import { findCountry } from "@/lib/countries";
import { AGENT_SCHEMA, agentInstructions, cleanAgentAnswer, type AgentRaw } from "@/lib/companion2/agent";
import type { AgentReading } from "@/lib/companion2/read";

export const dynamic = "force-dynamic";

const MAX_TEXT = 500;
const MAX_CONTEXT = 200;
/** The same words, trip and day are read once (no second bill on a refresh). */
const CACHE_SECONDS = 24 * 3600;

type Answer = { ok: true; reading: AgentReading } | { ok: false; reason: "off" | "busy" | "bad_request" | "error" };

/**
 * «رفيق السفر» v2's agent: a message the device could not read, with the
 * trip told so far, turned into the tools to run (up to three) and their
 * fields. Never a reply, price, availability, visa status or fact: the page
 * runs the site's own live engines. Sent only after the traveller's «موافق»,
 * under the companion's daily and monthly caps (AI_CAPS.companion). Always
 * HTTP 200: the AI off or a spent cap is a plain «not understood».
 */
export async function POST(request: Request) {
  const reply = (a: Answer) => NextResponse.json(a, { headers: { "Cache-Control": "no-store" } });
  const body = (await request.json().catch(() => ({}))) as { text?: unknown; locale?: unknown; context?: unknown };
  const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[<>{}`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
  const text = clean(body.text, MAX_TEXT + 1);
  if (text.length < 2 || text.length > MAX_TEXT) return reply({ ok: false, reason: "bad_request" });
  const context = clean(body.context, MAX_CONTEXT);
  if (!aiConfigured()) return reply({ ok: false, reason: "off" });
  const locale = body.locale === "en" ? "en" : "ar";
  const today = new Date().toISOString().slice(0, 10);

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${text.toLowerCase()}|${context}`));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = `companion-agent:v1:${locale}:${today}:${hash}`;
  const cached = await readJson<AgentReading>(key);
  if (cached) return reply({ ok: true, reading: cached });

  if (!(await takeAi("companion"))) return reply({ ok: false, reason: "busy" });
  const r = await aiJson<AgentRaw>({
    system: agentInstructions(today, context),
    user: text,
    schemaName: "companion_agent",
    schema: AGENT_SCHEMA as unknown as Record<string, unknown>,
    search: false,
    effort: "low",
    timeoutMs: 20_000,
  });
  if ("error" in r) {
    console.error("companion agent", r.error);
    return reply({ ok: false, reason: "error" });
  }
  // The cost is measured from these: tokens in and out per message.
  console.log("companion ai usage", JSON.stringify({ route: "agent", model: r.model, ...r.usage }));
  const reading = cleanAgentAnswer(
    r.data,
    today,
    (city) => searchAirports(city, 8).find((a) => a.cityEn.toLowerCase() === city.toLowerCase())?.iata ?? null,
    (code) => Boolean(findCountry(code)),
  );
  await writeJson(key, reading, CACHE_SECONDS);
  return reply({ ok: true, reading });
}
