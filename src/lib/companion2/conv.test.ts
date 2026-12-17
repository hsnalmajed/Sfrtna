// «رفيق السفر» journey (owner 15 Dec): what he opened, «حجزت؟» on return, «انتهيت».
import { test } from "node:test";
import assert from "node:assert/strict";
import { BOOKABLE, EMPTY_CONV, answerBooked, finish, latestOpenConv, markExit, parseConv, reopen, saveConv, shouldAskBooked, type Conv, type KeyStore } from "./conv.ts";

const T0 = Date.UTC(2027, 0, 1, 9);
const TODAY = "2027-01-01";
const ISTANBUL = { country: "TR", slug: "istanbul", label: "إسطنبول" };
const TRIP: Conv = { ...EMPTY_CONV, trip: { city: ISTANBUL, dates: { depart: "2027-01-12", ret: "2027-01-18" } } };
const HOTEL_EXIT = { i: "hotels" as const, at: T0, label: "سويس أوتيل", h: "/ar/hotel-results?hmode=known&open=1&cmp=1" };

function memStore(): KeyStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

test("an exit is asked about once he is back (after 3 s), and once only", () => {
  const c = markExit(TRIP, HOTEL_EXIT);
  assert.equal(shouldAskBooked(c, T0 + 1_000, TODAY), false, "not while he is still leaving");
  assert.equal(shouldAskBooked(c, T0 + 5_000, TODAY), true);
  const yes = answerBooked(c, true);
  assert.equal(shouldAskBooked(yes, T0 + 6_000, TODAY), false);
  assert.deepEqual(yes.booked, ["hotels"]);
  const notYet = answerBooked(c, false);
  assert.equal(shouldAskBooked(notYet, T0 + 6_000, TODAY), false);
  assert.deepEqual(notYet.booked, []);
});

test("a booking answered twice is kept once", () => {
  const once = answerBooked(markExit(TRIP, HOTEL_EXIT), true);
  const twice = answerBooked(markExit(once, { ...HOTEL_EXIT, at: T0 + 60_000 }), true);
  assert.deepEqual(twice.booked, ["hotels"]);
});

test("no «حجزت؟» for an old exit or once the trip has started", () => {
  const c = markExit(TRIP, HOTEL_EXIT);
  assert.equal(shouldAskBooked(c, T0 + 8 * 86_400_000, "2027-01-09"), false, "older than 7 days");
  assert.equal(shouldAskBooked(c, T0 + 5_000, "2027-01-13"), false, "after the first day");
  const noDates = markExit({ ...EMPTY_CONV, trip: { city: ISTANBUL } }, HOTEL_EXIT);
  assert.equal(shouldAskBooked(noDates, T0 + 5_000, TODAY), true);
});

test("only what can be booked is an exit", () => {
  assert.deepEqual([...BOOKABLE].sort(), ["activities", "car", "combo", "esim", "flights", "hotel", "hotels", "services", "suggestHotel"]);
  for (const i of ["plan", "visa", "currency", "seasons", "destinations"] as const) {
    assert.equal(markExit(TRIP, { ...HOTEL_EXIT, i }).exit, undefined, i);
  }
});

test("«انتهيت» closes the trip; it can be opened again", () => {
  const store = memStore();
  const done = finish(TRIP, T0);
  assert.equal(done.finished, T0);
  saveConv(store, "abcdefghij", done, T0);
  assert.equal(latestOpenConv(store, T0 + 1_000), null);
  const again = reopen(done);
  assert.equal(again.finished, undefined);
  saveConv(store, "abcdefghij", again, T0 + 2_000);
  assert.equal(latestOpenConv(store, T0 + 3_000)?.id, "abcdefghij");
  assert.equal(latestOpenConv(store, T0 + 3_000, "abcdefghij"), null);
});

test("a conversation without a place is not offered to resume", () => {
  const store = memStore();
  saveConv(store, "aaaaaaaaaa", EMPTY_CONV, T0);
  assert.equal(latestOpenConv(store, T0 + 1_000), null);
});

test("stored before the journey (no booked list): read with none; bad parts dropped", () => {
  const old = parseConv({ v: 2, trip: {}, turns: [], picks: [] });
  assert.deepEqual(old?.booked, []);
  const bad = parseConv({
    v: 2,
    trip: {},
    turns: [{ k: "a1", state: { v: 1, intent: "flights", slots: {}, skipped: [], done: false }, entry: { e: "boats", a: [1] } }],
    picks: [],
    booked: ["hotels", "spaceship", "hotels"],
    exit: { i: "hotels", at: "yesterday", label: "x" },
    finished: "soon",
  });
  assert.deepEqual(bad?.booked, ["hotels"]);
  assert.equal(bad?.exit, undefined);
  assert.equal(bad?.finished, undefined);
  assert.equal(bad?.turns[0].entry, undefined);
  const kept = parseConv({ ...markExit(TRIP, HOTEL_EXIT), turns: [{ k: "a2", state: { v: 1, intent: null, slots: {}, skipped: [], done: false }, entry: { e: "flights", a: ["oneway"] } }] });
  assert.deepEqual(kept?.exit, { ...HOTEL_EXIT, d: "2027-01-12" });
  assert.deepEqual(kept?.turns[0].entry, { e: "flights", a: ["oneway"] });
});

test("an exit to another site keeps no address (only our own pages are kept)", () => {
  const c = parseConv(markExit(TRIP, { ...HOTEL_EXIT, h: "https://partner.example/book" }));
  assert.equal(c?.exit?.h, undefined);
  assert.equal(c?.exit?.label, "سويس أوتيل");
});

test("the start screen's own services (eSIM, car hire, destinations) are kept as turns", () => {
  const empty = { v: 1, intent: null, slots: {}, skipped: [], done: false };
  const c = parseConv({ v: 2, trip: {}, picks: [], turns: [{ k: "e1", state: empty, tool: "esim" }, { k: "e2", state: empty, tool: "boats" }] });
  assert.deepEqual(
    c?.turns.map((t) => t.tool),
    ["esim"],
  );
});

test("a destination chosen from the suggestions is kept with its turn; a bad one is dropped", () => {
  const empty = { v: 1, intent: "suggest", slots: {}, skipped: [], done: false };
  const c = parseConv({
    v: 2,
    trip: {},
    picks: [],
    turns: [
      { k: "s1", state: empty, chosen: { country: "TR", slug: "istanbul", label: "إسطنبول", airport: "IST" } },
      { k: "s2", state: empty, chosen: { label: "تبليسي", airport: "TBS" } },
      { k: "s3", state: empty, chosen: { label: "x", airport: "nope", slug: "../etc" } },
    ],
  });
  assert.deepEqual(c?.turns[0].chosen, { country: "TR", slug: "istanbul", label: "إسطنبول", airport: "IST" });
  assert.deepEqual(c?.turns[1].chosen, { label: "تبليسي", airport: "TBS" });
  assert.equal(c?.turns[2].chosen, undefined);
});

test("the device's trips for the welcome: open ones first, then finished, newest first, none without a place", async () => {
  const { listConvs } = await import("./conv.ts");
  const store = memStore();
  const at = (c: Conv, id: string, t: number) => saveConv(store, id, c, t);
  at(TRIP, "aaaaaaaaaa", T0);
  at(finish(TRIP, T0), "bbbbbbbbbb", T0 + 10);
  at({ ...TRIP, trip: { city: { country: "AE", slug: "dubai", label: "دبي" } } }, "cccccccccc", T0 + 20);
  at(EMPTY_CONV, "dddddddddd", T0 + 30);
  const list = listConvs(store, T0 + 100, "cccccccccc");
  assert.deepEqual(
    list.map((x) => x.id),
    ["aaaaaaaaaa", "bbbbbbbbbb"],
  );
  assert.deepEqual(
    listConvs(store, T0 + 100).map((x) => x.id),
    ["cccccccccc", "aaaaaaaaaa", "bbbbbbbbbb"],
  );
});

test("review fix: a past trip's dates dropped on load still close «حجزت؟» (the exit keeps its first day)", () => {
  const c = markExit(TRIP, HOTEL_EXIT);
  const stored = parseConv(JSON.parse(JSON.stringify(c)));
  assert.ok(stored);
  // The page drops a past trip's dates on load (dropPastTrip): the exit still knows its day.
  const loaded: Conv = { ...stored, trip: { city: ISTANBUL } };
  assert.equal(shouldAskBooked(loaded, T0 + 5_000, "2027-01-13"), false, "after the first day, dates gone");
  assert.equal(shouldAskBooked(loaded, T0 + 5_000, "2027-01-12"), true, "on the first day");
});

test("each service's state (owner 16 Dec): none → clicked_partner → confirmed; «ليس بعد» keeps it clicked and is not asked again", async () => {
  const { bookStatus, setSkipped, skippedTools } = await import("./conv.ts");
  assert.equal(bookStatus(TRIP, "hotels"), "none");
  const out = markExit(TRIP, HOTEL_EXIT);
  assert.equal(bookStatus(out, "hotels"), "clicked_partner");
  const notYet = answerBooked(out, false);
  assert.equal(bookStatus(notYet, "hotels"), "clicked_partner");
  assert.equal(shouldAskBooked(notYet, T0 + 9_000, TODAY), false, "«ليس بعد» is not asked again for the same tap");
  const yes = answerBooked(out, true);
  assert.equal(bookStatus(yes, "hotels"), "confirmed");
  assert.equal(yes.st, undefined, "confirmed lives in `booked` only");
  const skipped = setSkipped(TRIP, "esim", true);
  assert.equal(bookStatus(skipped, "esim"), "skipped");
  assert.deepEqual(skippedTools(skipped), ["esim"]);
  assert.equal(bookStatus(setSkipped(skipped, "esim", false), "esim"), "none");
  assert.equal(setSkipped(yes, "hotels", true), yes, "a booked service is never set aside");
  // Kept and read back; a bad state is dropped, not the conversation.
  const back = parseConv(JSON.parse(JSON.stringify({ ...skipped, st: { ...skipped.st, flights: "c", nope: "c", hotels: "x" } })));
  assert.deepEqual(back?.st, { esim: "s", flights: "c" });
});

test("arriving without an id opens his newest open conversation, never a blank one by itself", async () => {
  const { latestActiveConv } = await import("./conv.ts");
  const store = memStore();
  assert.equal(latestActiveConv(store, T0), null);
  // A service under way with no place yet still counts.
  const asking: Conv = { ...EMPTY_CONV, turns: [{ k: "a1", state: { v: 1, intent: "flights", slots: {}, skipped: [], done: false } }] };
  saveConv(store, "aaaaaaaaaa", asking, T0);
  saveConv(store, "bbbbbbbbbb", finish(TRIP, T0), T0 + 1_000);
  assert.equal(latestActiveConv(store, T0 + 2_000)?.id, "aaaaaaaaaa", "a finished trip is not reopened by itself");
  saveConv(store, "cccccccccc", EMPTY_CONV, T0 + 3_000);
  assert.equal(latestActiveConv(store, T0 + 4_000)?.id, "aaaaaaaaaa", "an empty one is not «his conversation»");
});
