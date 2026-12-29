/* Rewards that could not be sent (public/sw.js, src/lib/rewards.ts): each goes out later with the
 * same one-time id and the name of the student who earned it, leaves the queue only once the server
 * has it, and is never offered to whoever happens to be signed in. Runs the real service worker. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ownReward, REWARD_KEPT_MS } from "../src/lib/rewards.ts";

const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const DAY = 24 * 60 * 60_000;

/** The worker, with `queue` in its store. `answer(body)` is the server: a status, or null for no network. */
function worker(queue, answer) {
  const rows = new Map(queue.map((item, i) => [i + 1, item]));
  const later = (result) => { const req = { result }; queueMicrotask(() => req.onsuccess?.()); return req; };
  const store = {
    getAll: () => later([...rows.values()]),
    getAllKeys: () => later([...rows.keys()]),
    delete: (key) => { rows.delete(key); return later(undefined); },
  };
  const db = { transaction: () => ({ objectStore: () => store }), close() {} };
  const on = {}, sent = [];
  const scope = {
    self: { addEventListener: (type, fn) => { on[type] = fn; }, location: { origin: "http://t" }, skipWaiting() {}, clients: { claim() {} } },
    indexedDB: { open: () => later(db) }, caches: {}, URL, Response, Promise, Date, JSON,
    fetch: async (_url, init) => {
      const body = JSON.parse(init.body);
      sent.push(body);
      const status = answer(body);
      if (status === null) throw new TypeError("Failed to fetch");
      return { ok: status >= 200 && status < 300, status };
    },
  };
  vm.runInNewContext(sw, scope);
  const fire = async (type, event) => {
    let work;
    on[type]({ ...event, waitUntil: (p) => { work = p; } });
    return work;
  };
  return { sent, left: () => [...rows.values()], sync: () => fire("sync", { tag: "sync-gamification" }), nudge: () => fire("message", { data: "send-waiting-rewards" }) };
}
const waiting = (receipt, student_id = "ann", age = 0) => ({ xp_delta: 5, hearts_used: 0, receipt, student_id, queued_at: Date.now() - age });
const ids = (items) => items.map((i) => i.receipt);

// Three waiting: every one is sent once and all three leave. The old replay deleted by position
// after the positions had moved, so one was paid twice and another was lost.
{
  const w = worker([waiting("a"), waiting("b"), waiting("c")], () => 200);
  await w.sync();
  assert.deepEqual(ids(w.sent), ["a", "b", "c"]);
  assert.deepEqual(w.left(), []);
}
// The middle one is refused for now: only it stays.
{
  const w = worker([waiting("a"), waiting("b"), waiting("c")], (b) => (b.receipt === "b" ? 503 : 200));
  await w.sync();
  assert.deepEqual(ids(w.left()), ["b"]);
}
// Somebody else is signed in, or nobody is: the reward waits for its student.
for (const status of [401, 409, 429]) {
  const w = worker([waiting("a")], () => status);
  await w.sync();
  assert.deepEqual(ids(w.left()), ["a"], `${status} says nothing about the reward`);
  assert.equal(w.sent[0].student_id, "ann", "the server is told whose it is");
}
// One the server can never take does not come back for ever.
{
  const w = worker([waiting("a")], () => 422);
  await w.sync();
  assert.deepEqual(w.left(), []);
}
// No network: nothing is lost, and the browser is told to try again.
{
  const w = worker([waiting("a"), waiting("b")], () => null);
  await assert.rejects(w.sync(), "a resolved sync is never retried");
  assert.deepEqual(ids(w.left()), ["a", "b"]);
}
// Queued before rewards had names, or too long ago for the server to know a repeat: dropped unsent.
{
  const w = worker([{ xp_delta: 5, hearts_used: 0 }, waiting("old", "ann", REWARD_KEPT_MS + 1000), waiting("new")], () => 200);
  await w.sync();
  assert.deepEqual(ids(w.sent), ["new"]);
  assert.deepEqual(w.left(), []);
}
assert.ok(REWARD_KEPT_MS <= DAY);
assert.ok(sw.includes(`REWARD_KEPT_MS = ${REWARD_KEPT_MS / 3_600_000} * 60 * 60 * 1000`), "the worker and the page agree on how long");
// A page can ask for it too: Safari and Firefox have no background sync.
{
  const w = worker([waiting("a")], () => 200);
  await w.nudge();
  assert.deepEqual(w.left(), []);
  const offline = worker([waiting("a")], () => null);
  await offline.nudge();
  assert.deepEqual(ids(offline.left()), ["a"]);
}

// Each reward gets its own id, once, and keeps it.
const one = ownReward({ xp_delta: 5 }, "ann"), two = ownReward({ xp_delta: 5 }, "ann");
assert.equal(one.student_id, "ann");
assert.ok(one.receipt.length >= 16 && one.receipt.length <= 64 && one.receipt !== two.receipt);
assert.equal(ownReward(one, "ann").receipt, one.receipt, "a second try is the same reward");

console.log("reward_replay_logic: ok");
