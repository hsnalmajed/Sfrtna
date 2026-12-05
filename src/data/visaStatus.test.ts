// Regression tests for visaStatusFor (audit 4 Dec 2026): an arrangement whose
// `until` day has passed must never keep showing its old category.
// Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { VISA_STATUS, visaStatusFor } from "./visaStatus.ts";

test("unknown country → undefined", () => {
  assert.equal(visaStatusFor("ZZ", "2026-12-04"), undefined);
});

test("announced change applies from its `from` day (Montenegro, 1 Nov 2026)", () => {
  assert.equal(visaStatusFor("ME", "2026-10-31")?.category, "free");
  const after = visaStatusFor("ME", "2026-11-01");
  assert.equal(after?.category, "required");
  // The successor inherits the day the source was read, not the global default.
  assert.equal(after?.checked, VISA_STATUS.ME.checked);
});

test("an expired `until` with no successor is no longer shown", () => {
  for (const [code, s] of Object.entries(VISA_STATUS)) {
    if (!s.until || s.then) continue;
    const dayAfter = new Date(Date.parse(s.until) + 86_400_000).toISOString().slice(0, 10);
    assert.equal(visaStatusFor(code, s.until)?.category, s.category, `${code} on its last day`);
    assert.equal(visaStatusFor(code, dayAfter), undefined, `${code} the day after ${s.until}`);
  }
});

test("every entry has an official source and a quote", () => {
  for (const [code, s] of Object.entries(VISA_STATUS)) {
    assert.match(s.source, /^https:\/\//, `${code} source`);
    assert.ok(s.quote.length > 10, `${code} quote`);
  }
});
