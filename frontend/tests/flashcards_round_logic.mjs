/* Pure unit test for the game-show round (docs/design-locks.md, Flashcards lock 2026-12-15).
     node --experimental-strip-types frontend/tests/flashcards_round_logic.mjs

   The round is a reducer so the things that must happen ONCE can be proven without a browser:
   a card is scored once however many presses arrive, the combo follows the lock's rule, the
   stake shown before an answer is what a right answer pays, and a deck ends once. */
import assert from "node:assert";
import { startRound, roundReducer } from "../src/components/flashcards/round.ts";
import {
  roundPassed,
  tonightsDeck, weakKeys, heatFor, stakeFor, lumensPaid, hostLine,
} from "../src/components/flashcards/rules.ts";

const card = (over = {}) => ({
  id: 1, stem: "Q", options: ["a", "b", "c", "d"], correct: [0], qtype: "single", kind: "theory",
  explanation: "because", requiresExplanation: false, tag: "glaucoma", difficulty: "medium",
  card_id: "c1", repetitions: 0, easiness: 2.5, interval_days: 1, ...over,
});
const deck = (n, over = {}) => Array.from({ length: n }, (_, i) => card({ id: i + 1, card_id: `c${i + 1}`, ...over }));
const run = (state, ...actions) => actions.reduce(roundReducer, state);
const right = [{ type: "lock", selected: [0] }, { type: "rolled" }, { type: "next" }];
const wrong = [{ type: "lock", selected: [1] }, { type: "rolled" }, { type: "next" }];

// 1) A card is scored once: a second lock in the same task changes nothing.
{
  const once = run(startRound(deck(3)), { type: "lock", selected: [0] });
  const twice = run(once, { type: "lock", selected: [0] }, { type: "lock", selected: [1] });
  assert.strictEqual(twice, once, "a locked card ignores every further lock");
  assert.strictEqual(once.marks.length, 1);
  assert.strictEqual(once.results.length, 1);
  assert.strictEqual(once.pot, 6, "medium card, no combo yet");
  assert.strictEqual(once.combo, 1);
  assert.strictEqual(once.phase, "roll");
}

// 2) Combo: x2 at two in a row, x3 at five; the multiplier lands on the card that reaches it.
{
  let s = startRound(deck(10));
  const paid = [];
  for (let i = 0; i < 6; i++) {
    s = run(s, { type: "lock", selected: [0] });
    paid.push(s.paid);
    s = run(s, { type: "rolled" }, { type: "next" });
  }
  assert.deepStrictEqual(paid, [6, 12, 12, 12, 18, 18]);
  assert.strictEqual(s.combo, 6, "the combo survives the next card");
  assert.strictEqual(s.best, 6);
  // A miss takes it to zero, pays the consolation and never deducts.
  const before = s.pot;
  s = run(s, { type: "lock", selected: [2] });
  assert.strictEqual(s.combo, 0);
  assert.strictEqual(s.paid, 2);
  assert.strictEqual(s.pot, before + 2);
  assert.strictEqual(s.best, 6, "the best run is remembered");
  assert.strictEqual(s.missed.length, 1);
  // The run starts again from one.
  s = run(s, { type: "rolled" }, { type: "next" }, { type: "lock", selected: [0] });
  assert.strictEqual(s.combo, 1);
  assert.strictEqual(s.paid, 6);
}

// 3) The stake shown before an answer is what a right answer then pays.
{
  let s = startRound(deck(10, { difficulty: "hard" }));
  for (let i = 0; i < 7; i++) {
    const stake = stakeFor(s.cards[s.idx], s.combo);
    s = run(s, { type: "lock", selected: [0] });
    assert.strictEqual(s.paid, stake, `card ${i + 1}`);
    s = run(s, { type: "rolled" }, { type: "next" });
  }
}

// 4) Select-all is all or nothing.
{
  const multi = deck(1, { qtype: "multi", correct: [0, 2] });
  assert.strictEqual(run(startRound(multi), { type: "lock", selected: [2, 0] }).correct, true);
  assert.strictEqual(run(startRound(multi), { type: "lock", selected: [0] }).correct, false);
  assert.strictEqual(run(startRound(multi), { type: "lock", selected: [0, 1, 2] }).correct, false);
  assert.strictEqual(run(startRound(multi), { type: "lock", selected: [] }).phase, "ask", "nothing picked locks nothing");
}

// 5) A deck ends once: NEXT pressed twice on the last card, then again after the end.
{
  const last = run(startRound(deck(2)), ...right, { type: "lock", selected: [0] }, { type: "rolled" });
  const done = run(last, { type: "next" });
  assert.strictEqual(done.phase, "done");
  assert.strictEqual(run(done, { type: "next" }, { type: "next" }, { type: "lock", selected: [0] }), done);
  assert.strictEqual(done.results.length, 2);
  // NEXT before the verdict is on the board does nothing either.
  const early = run(startRound(deck(2)), { type: "lock", selected: [0] });
  assert.strictEqual(run(early, { type: "next" }), early);
}

// 6) A card that asks for a reason is scored at the lock, and waits for REVEAL.
{
  const s = run(startRound(deck(2, { requiresExplanation: true })), { type: "lock", selected: [0] });
  assert.strictEqual(s.phase, "reason");
  assert.strictEqual(s.pot, 6);
  assert.strictEqual(run(s, { type: "rolled" }), s, "no verdict before REVEAL");
  assert.strictEqual(run(s, { type: "reveal" }).phase, "roll");
}

// 7) A tutor hand-off card: show, then mark yourself. Base pay only, marked once.
{
  const free = deck(2, { options: [], correct: [], freeText: true });
  let s = run(startRound(free), { type: "lock", selected: [0] });
  assert.strictEqual(s.phase, "ask", "there is nothing to lock on a hand-off card");
  s = run(s, { type: "show" }, { type: "rolled" });
  assert.strictEqual(s.phase, "verdict");
  assert.strictEqual(run(s, { type: "next" }), s, "it must be marked first");
  const marked = run(s, { type: "mark", got: true });
  assert.strictEqual(marked.idx, 1);
  assert.strictEqual(marked.pot, 6);
  assert.strictEqual(marked.combo, 1);
  const again = run(marked, { type: "mark", got: true });
  assert.strictEqual(again, marked, "the second card is not on its answer yet");
  // Two in a row would be x2 on a scored card; a self-marked card never multiplies.
  const two = run(marked, { type: "show" }, { type: "rolled" }, { type: "mark", got: true });
  assert.strictEqual(two.pot, 12);
  assert.strictEqual(two.phase, "done");
}

// 8) A drill is a new round: the pot and the combo start again.
{
  const s = run(startRound(deck(3)), ...right, ...right, ...wrong);
  const drill = startRound(s.missed);
  assert.strictEqual(drill.cards.length, 1);
  assert.deepStrictEqual([drill.pot, drill.combo, drill.best, drill.marks.length], [0, 0, 0, 0]);
  assert.deepStrictEqual(drill.cards.map((c) => c.id), [1], "drill cards are renumbered from one");
}

// 9) What goes to /complete is one row a card, each with its topic and what it paid.
{
  const s = run(startRound([card({ tag: "" }), card({ id: 2, card_id: "c2" })]), ...right, ...wrong);
  assert.deepStrictEqual(s.results.map((r) => [r.card_id, r.correct, r.topic_tag, r.score]),
    [["c1", true, "general", 6], ["c2", false, "glaucoma", 2]]);
  assert.deepStrictEqual(s.byTopic, { general: { seen: 1, missed: 0 }, glaucoma: { seen: 1, missed: 1 } });
}

// 10) Heat: one a multiplier.
assert.deepStrictEqual([0, 1, 2, 4, 5, 9].map(heatFor), [0, 0, 1, 1, 2, 2]);

// 11) Coins fly by what the server paid, never for a practice round.
assert.strictEqual(lumensPaid({ sent: 98, before: 1240, after: 1387, practice: false }), 147, "a boost pays more than was sent");
assert.strictEqual(lumensPaid({ sent: 98, before: 1240, after: 1240, practice: false }), 0, "the server paid nothing");
assert.strictEqual(lumensPaid({ sent: 98, before: null, after: 1338, practice: false }), 98, "no balance to compare: what was sent");
assert.strictEqual(lumensPaid({ sent: 98, before: 1240, after: 0, practice: false }), 98, "the server could not read the balance");
assert.strictEqual(lumensPaid({ sent: 98, before: 1240, after: 140, practice: false }), 98, "a stale balance proves nothing");
assert.strictEqual(lumensPaid({ sent: 98, before: 1240, after: 9000, practice: false }), 98, "an impossible jump is a stale balance too");
assert.strictEqual(lumensPaid({ sent: 98, before: 1240, after: 1338, practice: true }), 0);

// 12) Tonight's deck: asked for, then cards due for review, the first weak spot not cleared,
//     started, fresh, review.
{
  const sets = [
    { topic_key: "triage", label: "Triage", decks_completed: 5, deck_count: 5 },
    { topic_key: "glaucoma", label: "Glaucoma", decks_completed: 0, deck_count: 5 },
    { topic_key: "red_eye", label: "Red eye", decks_completed: 2, deck_count: 5 },
    { topic_key: "iop_nct", label: "IOP and tonometry", decks_completed: 0, deck_count: 5 },
  ];
  assert.deepStrictEqual(tonightsDeck(sets, ["iop_nct"], "red_eye"), { key: "red_eye", why: "asked" });
  assert.deepStrictEqual(tonightsDeck(sets, ["iop_nct"], "not_mine"), { key: "iop_nct", why: "weak" });
  assert.deepStrictEqual(tonightsDeck(sets, ["Triage", "IOP and Tonometry"], null), { key: "iop_nct", why: "weak" },
    "a cleared weak spot is skipped, and a weak spot may arrive as a label");
  assert.deepStrictEqual(tonightsDeck(sets, ["Glaucoma staging"], null), { key: "red_eye", why: "started" },
    "a name that is not one of my decks is not guessed at");
  assert.deepStrictEqual(tonightsDeck(sets.filter((s) => s.topic_key !== "red_eye"), [], null), { key: "glaucoma", why: "fresh" });
  assert.deepStrictEqual(tonightsDeck([sets[0]], [], null), { key: null, why: "review" });
  assert.deepStrictEqual(tonightsDeck([], [], null), { key: null, why: "review" });
  assert.deepStrictEqual(tonightsDeck(sets, ["iop_nct"], null, 1), { key: null, why: "due" }, "one card due is offered before a new deck");
  assert.deepStrictEqual(tonightsDeck(sets, ["iop_nct"], "red_eye", 12), { key: "red_eye", why: "asked" }, "a deck asked for still wins");
  assert.deepStrictEqual(tonightsDeck(sets, ["iop_nct"], null, 0), { key: "iop_nct", why: "weak" });
  assert.deepStrictEqual([...weakKeys(sets, ["Triage", "iop_nct", "Cataract grading"])], ["triage", "iop_nct"]);
}

// 12b) Six out of ten is a pass, at any length, and nothing answered is not.
assert.deepStrictEqual([[6, 10], [10, 10], [5, 10], [0, 10], [3, 5], [1, 2], [0, 0]].map(([r, n]) => roundPassed(r, n)),
  [true, true, false, false, true, false, false]);

// 13) Iris says what just happened, in words, and names the burst at the old counts.
{
  const say = (combo, correct) => hostLine({ phase: "verdict", correct, combo, idx: 3, total: 10 });
  assert.match(say(2, true), /DOUBLE UP/);
  assert.match(say(4, true), /ON FIRE/);
  assert.match(say(6, true), /UNSTOPPABLE/);
  assert.match(say(10, true), /GODLIKE/);
  assert.match(say(1, true), /1 in a row|One in a row|Right/i);
  assert.ok(say(0, false).length > 0);
  assert.doesNotMatch(Object.values({ a: say(0, false), b: say(3, true) }).join(" "), /no AI|not AI|without AI/i);
}

console.log("flashcards_round_logic: ok");
