/* Pure unit test for the memory forecast's words (Flashcards lock, solo amendment 2026-12-21).
   forecast.ts is dependency-free (no React). Run under Node type stripping:
     node --experimental-strip-types frontend/tests/flashcards_forecast_logic.mjs

   The forecast is only worth showing if it never says more than it knows. Under the default
   scheduler the slipping count is a floor, so what this file pins is the wording: "at least"
   wherever the count is a floor, "about" on every chance of recall, nothing at all from a
   read that failed or a student with no reviewed cards, and no crash on a degraded payload.
   It also pins the one rule the forecast adds to tonight's deck. */
import assert from "node:assert";
import { forecastView, isFloor } from "../src/components/flashcards/forecast.ts";
import { tonightsDeck, TONIGHT_WHY, SLIPPING_ROUND } from "../src/components/flashcards/rules.ts";

const day = (d, recall, slipping) => ({ day: d, recall, slipping });
const base = {
  reviewed: 142, estimated: 0, complete: true, recall_now: 0.8621, slipping: 14,
  days: [day(0, 0.8621, 14), day(1, 0.84, 19), day(2, 0.82, 22), day(3, 0.8, 26), day(4, 0.78, 30), day(5, 0.76, 33), day(6, 0.73, 37), day(7, 0.7149, 41)],
  topics: [], next: [],
};

// ── nothing to say ──────────────────────────────────────────────────────────
// A failed read arrives as undefined: no view, so the poster stays the plain one. It must
// never fall through to "nothing has slipped".
assert.strictEqual(forecastView(undefined), null, "no data, no forecast");
assert.strictEqual(forecastView(null), null);
assert.strictEqual(forecastView("down"), null);
assert.strictEqual(forecastView({}), null, "a payload without the numbers is no forecast");
assert.strictEqual(forecastView({ ...base, recall_now: Number.NaN }), null, "a recall that is not a number is no forecast");
assert.strictEqual(forecastView({ ...base, recall_now: "0.9" }), null);
assert.strictEqual(forecastView({ reviewed: 0, estimated: 0, complete: true, recall_now: null, slipping: 0, days: [] }), null,
  "nothing reviewed yet is no forecast");

// ── stored memory, a complete read: the count is the count ──────────────────
const exact = forecastView(base);
assert.strictEqual(exact.floor, false);
assert.strictEqual(exact.recall, "86%");
assert.strictEqual(exact.headline, "You'd recall about 86% of your 142 reviewed cards today.", "every chance of recall is 'about'");
assert.strictEqual(exact.slipping, "14 cards have slipped to 90% or under and come first");
assert.strictEqual(exact.short, "14 cards have slipped");
assert.strictEqual(exact.slipped, 14);
assert.strictEqual(exact.tally, "14 slipped");
assert.strictEqual(exact.weekLine, "Left alone, about 71% in a week.");

// ── the floor: most cards read from SM-2 columns, or a read that hit its bound ──
assert.strictEqual(isFloor({ reviewed: 10, estimated: 5, complete: true }), false, "half is not most");
assert.strictEqual(isFloor({ reviewed: 10, estimated: 6, complete: true }), true);
assert.strictEqual(isFloor({ reviewed: 10, estimated: 0, complete: false }), true, "an incomplete read is a floor");
const sm2 = forecastView({ ...base, estimated: 142 });
assert.strictEqual(sm2.floor, true);
assert.strictEqual(sm2.slipping, "At least 14 cards have slipped to 90% or under and come first");
assert.strictEqual(sm2.short, "At least 14 cards have slipped");
assert.strictEqual(sm2.tally, "14+ slipped");
assert.strictEqual(forecastView({ ...base, slipping: 1, estimated: 142 }).slipping, "At least 1 card has slipped to 90% or under and comes first");
assert.strictEqual(forecastView({ ...base, slipping: 1 }).slipping, "1 card has slipped to 90% or under and comes first");
const bound = forecastView({ ...base, complete: false, reviewed: 5000 });
assert.strictEqual(bound.headline, "You'd recall about 86% of at least 5,000 reviewed cards today.", "an incomplete read counts 'at least'");
assert.strictEqual(bound.slipping, "At least 14 cards have slipped to 90% or under and come first");
// A payload that does not say is a floor: a bare number has to be earned.
for (const [what, over] of [["no estimate count", { estimated: undefined }], ["an estimate that is text", { estimated: "0" }],
  ["no word on completeness", { complete: undefined }], ["complete: null", { complete: null }], ["complete: 1", { complete: 1 }]]) {
  const v = forecastView({ ...base, ...over });
  assert.strictEqual(v.floor, true, `${what} is a floor`);
  assert.strictEqual(v.tally, "14+ slipped", what);
  assert.match(v.slipping, /^At least /, what);
}
assert.match(forecastView({ ...base, complete: undefined }).headline, /of at least 142 reviewed cards/);

// ── zero slipped: no sentence, because zero proves nothing ──────────────────
for (const estimated of [0, 142]) {
  const zero = forecastView({ ...base, slipping: 0, estimated });
  assert.strictEqual(zero.slipping, null, "no claim that nothing has slipped, and none about what is due");
  assert.strictEqual(zero.short, null);
  assert.strictEqual(zero.tally, null);
  assert.strictEqual(zero.headline, exact.headline, "the recall still stands");
}
assert.strictEqual(forecastView({ ...base, reviewed: 1, slipping: 0 }).headline, "You'd recall about 86% of your 1 reviewed card today.");

// ── the week line only when the week says something ─────────────────────────
assert.strictEqual(forecastView({ ...base, days: [] }).weekLine, null);
assert.strictEqual(forecastView({ ...base, days: [day(0, 0.5, 1)] }).weekLine, null, "today alone is not a week");
assert.strictEqual(forecastView({ ...base, days: base.days.map((d) => ({ ...d, recall: 0.8621 })) }).weekLine, null, "no fall, no line");
assert.strictEqual(forecastView({ ...base, days: "nope" }).weekLine, null, "a degraded payload draws no week");
assert.strictEqual(forecastView({ ...base, days: [day(0, 0.86, 1), null] }).weekLine, null);
assert.strictEqual(forecastView({ ...base, days: [day(0, 0.86, 1), { day: 7 }] }).weekLine, null);
assert.strictEqual(forecastView({ ...base, days: base.days.slice(0, 4) }).weekLine, null, "'in a week' is said of day 7 and no other");

// ── numbers stay in range whatever arrives ──────────────────────────────────
assert.strictEqual(forecastView({ ...base, recall_now: 1.7 }).recall, "100%");
assert.strictEqual(forecastView({ ...base, recall_now: -2 }).recall, "0%");
assert.strictEqual(forecastView({ ...base, slipping: -3 }).slipped, 0);
assert.strictEqual(forecastView({ ...base, slipping: 3.7 }).short, "3 cards have slipped");
assert.strictEqual(forecastView({ ...base, slipping: "9" }).slipped, 0);
assert.strictEqual(forecastView({ ...base, slipping: 1e21 }).slipped, 142, "no more cards can have slipped than were reviewed");
assert.ok(forecastView({ ...base, reviewed: 1e308 }).headline.length < 80, "a number that is no count cannot flood the poster");

// ── tonight's deck: a full round of slipped cards comes before a new deck ────
{
  const sets = [
    { topic_key: "glaucoma", label: "Glaucoma", decks_completed: 0, deck_count: 5 },
    { topic_key: "red_eye", label: "Red eye", decks_completed: 2, deck_count: 5 },
  ];
  assert.strictEqual(SLIPPING_ROUND, 10, "a round is ten cards");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], null, 10), { key: null, why: "slipping" },
    "ten slipped cards outrank a weak spot");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], null, 9), { key: "glaucoma", why: "weak" },
    "fewer than a round and the review mix would be padded with new cards: the old order stands");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], "red_eye", 200), { key: "red_eye", why: "asked" },
    "a deck asked for by link still wins");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], null), { key: "glaucoma", why: "weak" }, "no forecast, the old order");
  assert.deepStrictEqual(tonightsDeck(sets, [], null, Number.NaN), { key: "red_eye", why: "started" });
  assert.strictEqual(TONIGHT_WHY.slipping, "Slipping");
}

console.log("flashcards_forecast_logic: all assertions passed");
