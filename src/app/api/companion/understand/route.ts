import { NextResponse } from "next/server";
import { aiConfigured, aiJson } from "@/lib/ai/provider";
import { takeAi } from "@/lib/ai/quota";
import { readJson, writeJson } from "@/lib/edgeCache";
import { searchAirports } from "@/lib/airports";
import { findCountry } from "@/lib/countries";
import { AI_SCHEMA, aiInstructions, cleanAiAnswer, type AiRaw, type AiReading } from "@/lib/companion/aiReading";

export const dynamic = "force-dynamic";

/** The longest request read (the box takes the same). */
const MAX_TEXT = 500;
/** The same words on the same day are read once (no second bill on a refresh). */
const CACHE_SECONDS = 24 * 3600;

type Answer = { ok: true; reading: AiReading } | { ok: false; reason: "off" | "busy" | "bad_request" | "error" };

/**
 * «رفيق السفر»: a typed request the device could not read, read by the AI
 * into a service and its answers (design §7.4). Never a price, availability,
 * visa status or fact: the reply is fields only, checked here and again on
 * the page. Sent only after the traveller's «موافق». Always HTTP 200, so a
 * spent cap or the AI being off is a plain «not understood», not an error.
 */
export async function POST(request: Request) {
  const reply = (a: Answer) => NextResponse.json(a, { headers: { "Cache-Control": "no-store" } });
  const body = (await request.json().catch(() => ({}))) as { text?: unknown; locale?: unknown };
  const text = typeof body.text === "string" ? body.text.replace(/[<>]/g, "").replace(/\s+/g, " ").trim() : "";
  if (text.length < 2 || text.length > MAX_TEXT) return reply({ ok: false, reason: "bad_request" });
  if (!aiConfigured()) return reply({ ok: false, reason: "off" });
  const locale = body.locale === "en" ? "en" : "ar";
  const today = new Date().toISOString().slice(0, 10);

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.toLowerCase()));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = `companion-understand:v1:${locale}:${today}:${hash}`;
  const cached = await readJson<AiReading>(key);
  if (cached) return reply({ ok: true, reading: cached });

  if (!(await takeAi("companion"))) return reply({ ok: false, reason: "busy" });
  const r = await aiJson<AiRaw>({
    system: aiInstructions(today),
    user: text,
    schemaName: "companion_request",
    schema: AI_SCHEMA as unknown as Record<string, unknown>,
    search: false,
    effort: "low",
    timeoutMs: 20_000,
  });
  if ("error" in r) {
    console.error("companion ai", r.error);
    return reply({ ok: false, reason: "error" });
  }
  // The cost is measured from these (design §7.4): tokens in and out per request.
  console.log("companion ai usage", JSON.stringify({ model: r.model, ...r.usage }));
  const reading = cleanAiAnswer(
    r.data,
    today,
    // Only an airport of that very city (the list also matches countries and airport names: no guess).
    (city) => searchAirports(city, 8).find((a) => a.cityEn.toLowerCase() === city.toLowerCase())?.iata ?? null,
    (code) => Boolean(findCountry(code)),
  );
  await writeJson(key, reading, CACHE_SECONDS);
  return reply({ ok: true, reading });
}
