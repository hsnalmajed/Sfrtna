// «رفيق السفر»: the conversation is kept in the device's storage under a short id (owner 9 Dec).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isConversationId, latestConversationId, loadConversation, newConversationId, parseState, saveConversation, type KeyStore } from "./state.ts";
import { answer, startState } from "./scenarios.ts";

function memoryStore(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

const DAY = 86_400_000;
const full = () => {
  let s = startState("combo");
  s = answer(s, "tripRoute", "multicity");
  s = answer(s, "origin", { code: "RUH", label: "الرياض" });
  s = answer(s, "legs", [
    { origin: "RUH", destination: "IST", date: "2026-12-17" },
    { origin: "IST", destination: "CDG", date: "2026-12-20" },
    { origin: "CDG", destination: "BCN", date: "2026-12-23" },
    { origin: "BCN", destination: "FCO", date: "2026-12-26" },
    { origin: "FCO", destination: "ATH", date: "2026-12-29" },
    { origin: "ATH", destination: "RUH", date: "2027-01-02" },
  ]);
  s = answer(s, "travelers", { party: { adults: 2, childrenAges: [4, 9], infants: 1 }, cabin: "business", rooms: 2 });
  return s;
};

test("a saved conversation comes back the same under its id", () => {
  const store = memoryStore();
  const id = newConversationId(() => 0.5);
  assert.ok(isConversationId(id));
  saveConversation(store, id, full(), 1000);
  assert.deepEqual(loadConversation(store, id, 2000), full());
});

test("the address stays short: only the 10-character id travels", () => {
  const id = newConversationId();
  assert.match(id, /^[a-z0-9]{10}$/);
});

test("unreadable or foreign values read as no conversation, never a crash", () => {
  assert.equal(parseState(null), null);
  assert.equal(parseState("%%%"), null);
  assert.equal(parseState("{}"), null);
  assert.equal(parseState(JSON.stringify({ ...full(), v: 2 })), null);
  assert.equal(parseState(JSON.stringify({ ...full(), intent: "cruise" })), null);
  assert.equal(parseState(JSON.stringify({ ...full(), slots: { origin: "RUH" } })), null);
  assert.equal(parseState(JSON.stringify({ ...full(), slots: { secret: 1 } })), null);
  const store = memoryStore();
  store.setItem("sfr-companion:abcdefghij", "not json");
  assert.equal(loadConversation(store, "abcdefghij", 0), null);
  assert.equal(loadConversation(store, "../../etc", 0), null);
});

test("older than 30 days is gone; only the newest 5 are kept", () => {
  const store = memoryStore();
  saveConversation(store, "aaaaaaaaaa", full(), 0);
  assert.equal(loadConversation(store, "aaaaaaaaaa", 31 * DAY), null);
  for (let i = 0; i < 7; i++) saveConversation(store, `bbbbbbbbb${i}`, full(), 40 * DAY + i);
  const kept = [...store.map.keys()].filter((k) => k.startsWith("sfr-companion:")).sort();
  assert.deepEqual(kept, ["b2", "b3", "b4", "b5", "b6"].map((x) => `sfr-companion:bbbbbbbbb${x.slice(1)}`));
  assert.equal(latestConversationId(store, 40 * DAY + 10), "bbbbbbbbb6");
});

test("a full or blocked storage does not break the conversation", () => {
  const broken: KeyStore = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => {},
    key: () => null,
    length: 0,
  };
  assert.doesNotThrow(() => saveConversation(broken, "abcdefghij", full(), 0));
  assert.equal(loadConversation(broken, "abcdefghij", 0), null);
  assert.equal(latestConversationId(broken, 0), null);
});
