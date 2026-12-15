import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanStatKey, companionKey, finishKey } from "./statsShared.ts";

test("a companion key keeps its parts after the stats cleaner (: and > become . and -)", () => {
  assert.equal(cleanStatKey(companionKey("suggest:choose")), "suggest.choose");
  assert.equal(cleanStatKey(companionKey("flights>hotels")), "flights-hotels");
  assert.equal(cleanStatKey(companionKey("took:esim")), "took.esim");
});

test("services done at «انتهيت»: 0 to 8 as they are, 9 or more as one row", () => {
  assert.equal(finishKey(0), "0");
  assert.equal(finishKey(3), "3");
  assert.equal(finishKey(9), "9 or more");
  assert.equal(finishKey(14), "9 or more");
  assert.equal(cleanStatKey(finishKey(12)), "9 or more");
});
