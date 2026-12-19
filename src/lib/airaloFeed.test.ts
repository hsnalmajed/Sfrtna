import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePlan } from "./airaloFeed.ts";

const detail = (k: string, v: string) => `<g:product_detail><g:attribute_name>${k}</g:attribute_name>\n <g:attribute_value>${v}</g:attribute_value></g:product_detail>`;
const item = (o: Partial<Record<"price" | "stock" | "dest" | "data" | "days" | "link" | "type" | "kyc", string>> = {}) => `
 <g:price>${o.price ?? "15.00 USD"}</g:price><g:availability>${o.stock ?? "in_stock"}</g:availability>
 ${detail("Destinations", o.dest ?? "Local")}${detail("Data package", o.data ?? "10 GB")}${detail("Validity", o.days ?? "30 days")}
 ${detail("Supported networks", "Turk Telekom (5G)")}${detail("Plan type", o.type ?? "Data")}${detail("eKYC Details", o.kyc ?? "No")}
 <g:link><![CDATA[${o.link ?? "https://www.airalo.com/turkey-esim/merhaba-30days-10gb?currency=USD"}]]></g:link>`;

test("a plan is read with its own price, data, days, network and page", () => {
  assert.deepEqual(parsePlan(item()), { page: "turkey-esim", plan: { id: "merhaba-30days-10gb", gb: 10, days: 30, usd: 15, net: "Turk Telekom (5G)" } });
  assert.equal(parsePlan(item({ data: "Unlimited GB" }))?.plan.gb, null);
  assert.equal(parsePlan(item({ type: "Data, Calls, and Texts" }))?.plan.voice, true);
  assert.equal(parsePlan(item({ kyc: "Yes" }))?.plan.kyc, true);
});

test("nothing without a clear live price, in stock, for one country, on Airalo's own site", () => {
  for (const bad of [{ price: "" }, { price: "0.00 USD" }, { price: "15.00 EUR" }, { stock: "out_of_stock" }, { dest: "Regional" }, { days: "" }, { data: "" }, { link: "https://evil.example/turkey-esim/x" }, { link: "https://www.airalo.com/turkey-esim/a%2Fb" }])
    assert.equal(parsePlan(item(bad)), null, JSON.stringify(bad));
});
