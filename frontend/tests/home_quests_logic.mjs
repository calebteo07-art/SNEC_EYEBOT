/* Home's quest board, the parts that are pure (docs/design-locks.md, Home lock 2026-12-14).
   Run: node --experimental-strip-types frontend/tests/home_quests_logic.mjs

   Three invariants a screenshot cannot hold:
   1. every quest launches the right place, and a quest with no place (or a metric this build
      has never heard of) gets NO key rather than a wrong one;
   2. there is exactly one primary key: the first claimable quest, else the first unfinished
      quest that has somewhere to go, else none (Free play takes it);
   3. a payout only flies when the server GRANTED it: never on a repeat, never on a failure. */
import assert from "node:assert";

const { questPlace, primaryQuest, grantedLumens } = await import("../src/components/home/quests.ts");
const { coinCount, flyLumens, subscribeFlight } = await import("../src/components/game/flight.ts");

// 1. Places. `metric` is the additive field on GET /api/home (tools/gamification/quests.py).
assert.strictEqual(questPlace("flashcards").href, "/flashcards");
assert.strictEqual(questPlace("topic:glaucoma").href, "/flashcards", "a topic quest is a deck quest");
assert.strictEqual(questPlace("osce").href, "/cases");
assert.strictEqual(questPlace("tutor").href, "/chat");
assert.strictEqual(questPlace("xp").href, null, "an XP quest is earned anywhere: no key");
assert.strictEqual(questPlace(undefined).href, null, "an old payload with no metric gets no key");
assert.strictEqual(questPlace("something_new").href, null, "an unknown metric gets no key, not a guess");
for (const m of ["flashcards", "topic:x", "osce", "tutor", "xp", undefined, "??"]) {
  assert.match(questPlace(m).art, /^\/brand\/home\/icon-[a-z]+\.webp$/, `every quest has art (${m})`);
}

// 2. The one primary key.
const q = (o) => ({ kind: "k", title: "t", target: 1, reward_xp: 10, progress: 0, complete: false, claimed: false, ...o });
assert.strictEqual(primaryQuest(null), null, "no quests, no primary");
assert.strictEqual(primaryQuest([]), null);
assert.strictEqual(
  primaryQuest([q({ metric: "osce" }), q({ complete: true, metric: "xp" }), q({ complete: true })]), 1,
  "a claimable quest outranks an earlier one that is only startable",
);
assert.strictEqual(
  primaryQuest([q({ complete: true, claimed: true }), q({ metric: "xp" }), q({ metric: "tutor" })]), 2,
  "with nothing to claim, the first unfinished quest that has a place",
);
assert.strictEqual(
  primaryQuest([q({ complete: true, claimed: true }), q({ metric: "xp" }), q({})]), null,
  "nothing to claim and nowhere to go: the board has no primary",
);
assert.strictEqual(primaryQuest([q({ complete: true, claimed: true })]), null, "all claimed: none");

// 3. What a claim response is worth.
assert.strictEqual(grantedLumens({ ok: true, already_claimed: false, reward_xp: 40 }, 10), 40, "the server's figure wins");
assert.strictEqual(grantedLumens({ ok: true, already_claimed: false }, 10), 10, "else the quest's own");
assert.strictEqual(grantedLumens({ ok: true, already_claimed: true, reward_xp: 40 }, 10), 0, "a repeat pays nothing");
assert.strictEqual(grantedLumens({ ok: false, already_claimed: false, reward_xp: 40 }, 10), 0, "a refusal pays nothing");

// The flight bus: a burst that reads, capped so a phone keeps its frames, silent for nothing.
assert.strictEqual(coinCount(0), 0);
assert.strictEqual(coinCount(-5), 0);
assert.strictEqual(coinCount(NaN), 0);
assert.strictEqual(coinCount(10), 5, "a small payout still bursts");
assert.strictEqual(coinCount(60), 8);
assert.strictEqual(coinCount(5000), 10, "a big one is capped");
const seen = [];
const off = subscribeFlight((f) => seen.push(f));
assert.strictEqual(flyLumens({ x: 1, y: 2, amount: 0 }), 0, "nothing granted, nothing flies");
assert.strictEqual(seen.length, 0);
assert.strictEqual(flyLumens({ x: 1, y: 2, amount: 40 }), 1);
assert.deepStrictEqual(seen, [{ x: 1, y: 2, amount: 40 }]);
off();
assert.strictEqual(flyLumens({ x: 1, y: 2, amount: 40 }), 0, "no HUD mounted is not an error");
assert.strictEqual(seen.length, 1);

console.log("PASS: home quests (places, the one primary key, granted payouts) and the Lumens flight bus");
