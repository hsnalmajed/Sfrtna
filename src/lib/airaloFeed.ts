/** One item of Airalo's price feed, read as a plan we can show (src/lib/airalo.ts reads the file). */

export interface EsimPlan {
  /** The plan's own page under the country's («merhaba-30days-10gb»). */
  id: string;
  /** GB, or null when unlimited. */
  gb: number | null;
  days: number;
  usd: number;
  /** The network it uses, as Airalo writes it («Turk Telekom (5G)»). */
  net?: string;
  /** Calls and texts included, not data only. */
  voice?: true;
  /** The seller asks for an identity check before it works. */
  kyc?: true;
}

/** Plan page names we accept in a link of ours (also checked in /api/go/tp). */
export const ESIM_ID = /^[a-z0-9][a-z0-9.+-]{0,119}$/;

const tag = (x: string, k: string) => (new RegExp(`<g:${k}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</g:${k}>`).exec(x)?.[1] ?? "").trim();
const attr = (x: string, name: string) =>
  (new RegExp(`<g:attribute_name>${name}</g:attribute_name>\\s*<g:attribute_value>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</g:attribute_value>`).exec(x)?.[1] ?? "").trim();

/** One feed item as a country's plan; null when it is not one we can show (regional, sold out, no clear price). */
export function parsePlan(item: string): { page: string; plan: EsimPlan } | null {
  if (tag(item, "availability") !== "in_stock" || attr(item, "Destinations") !== "Local") return null;
  const link = /^https:\/\/www\.airalo\.com\/([a-z0-9-]+-esim)\/([^/?#]+)/.exec(tag(item, "link"));
  const price = /^(\d+(?:\.\d+)?) USD$/.exec(tag(item, "price"));
  const days = /^(\d+) days?$/i.exec(attr(item, "Validity"));
  const data = /^(Unlimited|\d+(?:\.\d+)?) (GB|MB)$/i.exec(attr(item, "Data package"));
  if (!link || !ESIM_ID.test(link[2]) || !price || Number(price[1]) <= 0 || !days || !data) return null;
  const gb = /^unlimited$/i.test(data[1]) ? null : Number(data[1]) / (/mb/i.test(data[2]) ? 1024 : 1);
  const net = attr(item, "Supported networks").replace(/&amp;/g, "&").slice(0, 80);
  return {
    page: link[1],
    plan: {
      id: link[2],
      gb,
      days: Number(days[1]),
      usd: Number(price[1]),
      ...(net ? { net } : {}),
      ...(/call/i.test(attr(item, "Plan type")) ? { voice: true as const } : {}),
      ...(/^yes$/i.test(attr(item, "eKYC Details")) ? { kyc: true as const } : {}),
    },
  };
}
