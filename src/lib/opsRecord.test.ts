// Control centre, batch 2 (src/lib/opsRecord.ts): what a page error may keep,
// and that recording never throws outside Cloudflare.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanErrorPath, cleanErrorText, recordAnswer, recordClientErrors, recordLive } from "./opsRecord.ts";

test("an error text keeps no address, e-mail or long number", () => {
  assert.equal(
    cleanErrorText("Failed https://sfrtna.com/ar/hotel?x=1 for a.b@c.com booking 1234567 at 12"),
    "Failed <url> for <email> booking # at 12",
  );
  assert.equal(cleanErrorText("line1\nline2\t\tend"), "line1 line2 end");
  assert.equal(cleanErrorText("x".repeat(400)).length, 160);
  assert.equal(cleanErrorText(42), "");
});

test("a page path keeps the path only, ids folded", () => {
  assert.equal(cleanErrorPath("/ar/hotel/123456789?checkIn=2027-01-01#top"), "/ar/hotel/#");
  assert.equal(cleanErrorPath("https://evil.example/x"), "");
  assert.equal(cleanErrorPath(undefined), "");
});

test("client errors: known sources only, 3 a beacon, empty dropped", () => {
  const req = new Request("https://sfrtna.com/api/stats", { method: "POST" });
  assert.equal(recordClientErrors(req, [["web", "TypeError: x", "/ar"], ["ios", "boom", "/en"], ["api", "spoofed", "/"], ["web", "", "/"]]), 2);
  assert.equal(recordClientErrors(req, Array.from({ length: 9 }, () => ["android", "e", "/ar"])), 3);
  assert.equal(recordClientErrors(req, "nope"), 0);
});

test("recording outside Cloudflare does nothing and never throws", () => {
  const req = new Request("https://sfrtna.com/api/x");
  assert.doesNotThrow(() => recordLive(req));
  assert.doesNotThrow(() => recordAnswer(req, "hotel", "Madinah", 0));
});
