/* The reward queue's rules (frontend/src/aurora/rewards/rewardQueue.ts).
   Run: node --experimental-strip-types frontend/tests/reward_queue_logic.mjs

   The Tutor holds the queue while a reply is being written, so the "first question" reward
   opens after the answer instead of on top of it (Tutor lock, 2026-12-15). The rule is only
   worth having if it also holds the SECOND time: a reward queued twice is still one reward,
   and a release with nothing queued opens nothing. */
import assert from "node:assert";

const { queueReward, nextReward } = await import("../src/aurora/rewards/rewardQueue.ts");

const first = { id: "ach-first_chat" };
const level = { id: "level-8" };

// Queued once, however many times it is granted.
let queue = queueReward([], first);
queue = queueReward(queue, first);
assert.deepStrictEqual(queue, [first], "the same reward was queued twice");
queue = queueReward(queue, level);
assert.deepStrictEqual(queue, [first, level]);

// While a screen holds, nothing opens. Two holds need two releases.
assert.strictEqual(nextReward(queue, null, 1), null, "a reward opened over a held screen");
assert.strictEqual(nextReward(queue, null, 2), null);
// Released: the oldest opens, and only one at a time.
assert.strictEqual(nextReward(queue, null, 0), first);
assert.strictEqual(nextReward(queue.slice(1), first, 0), null, "a second reward opened while one was showing");
assert.strictEqual(nextReward(queue.slice(1), null, 0), level);

// The repeat case: the second question grants nothing new, so its release opens nothing.
assert.strictEqual(nextReward([], null, 0), null);

console.log("PASS: a reward is queued once, shows one at a time, and waits for a hold to be released");
