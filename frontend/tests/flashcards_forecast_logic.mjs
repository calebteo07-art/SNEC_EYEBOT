/* Pure unit test for the memory forecast's words (Flashcards lock, solo amendments 2026-12-21
   and 2026-12-30). forecast.ts is dependency-free (no React). Run under Node type stripping:
     node --experimental-strip-types frontend/tests/flashcards_forecast_logic.mjs

   The forecast is only worth showing if it never says more than it knows. What this file pins
   is the wording: "about" on every chance of recall, "at least" over a read that stopped at its
   bound, nothing at all from a read that failed or a student with no reviewed cards, and no
   crash on a degraded payload. It pins too that the view counts no cards to review: how many
   are due is the server's count by date, and that count alone picks tonight's deck. */
import assert from "node:assert";
import { forecastView } from "../src/components/flashcards/forecast.ts";
import { reviewLine, tonightsDeck, TONIGHT_WHY } from "../src/components/flashcards/rules.ts";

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

// ── what it says ────────────────────────────────────────────────────────────
const exact = forecastView(base);
assert.strictEqual(exact.recall, "86%");
assert.strictEqual(exact.headline, "You'd recall about 86% of your 142 reviewed cards today.", "every chance of recall is 'about'");
assert.strictEqual(exact.weekLine, "Left alone, about 71% in a week.");
assert.strictEqual(forecastView({ ...base, reviewed: 1 }).headline, "You'd recall about 86% of your 1 reviewed card today.");

// ── it counts no cards: the payload's `slipping` reaches no word of the view ──
assert.deepStrictEqual(Object.keys(exact).sort(), ["headline", "recall", "weekLine"], "the view is a recall, its sentence and the week");
for (const slipping of [0, 1, 14, 142, -3, 3.7, "9", 1e21, undefined]) {
  assert.deepStrictEqual(forecastView({ ...base, slipping }), exact, `slipping: ${slipping} changes nothing the poster says`);
}
for (const estimated of [0, 142, undefined, "0"]) {
  assert.deepStrictEqual(forecastView({ ...base, estimated }), exact, "nor does how many are estimates: no count is left to be a floor");
}

// ── a read that hit its bound, or does not say it did not, counts "at least" ──
const bound = forecastView({ ...base, complete: false, reviewed: 5000 });
assert.strictEqual(bound.headline, "You'd recall about 86% of at least 5,000 reviewed cards today.", "an incomplete read counts 'at least'");
for (const complete of [undefined, null, 1, "true"]) {
  assert.match(forecastView({ ...base, complete }).headline, /of at least 142 reviewed cards/, `complete: ${complete} is not a whole read`);
}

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
assert.ok(forecastView({ ...base, reviewed: 1e308 }).headline.length < 80, "a number that is no count cannot flood the poster");

// ── tonight's deck is picked by the due count, and by nothing of the forecast's ──
{
  const sets = [
    { topic_key: "glaucoma", label: "Glaucoma", decks_completed: 0, deck_count: 5 },
    { topic_key: "red_eye", label: "Red eye", decks_completed: 2, deck_count: 5 },
  ];
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], null, 1), { key: null, why: "due" }, "one card due outranks a weak spot");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], null, 0), { key: "glaucoma", why: "weak" }, "none due, the old order");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], null), { key: "glaucoma", why: "weak" }, "a count not read yet, the old order");
  assert.deepStrictEqual(tonightsDeck(sets, ["glaucoma"], "red_eye", 200), { key: "red_eye", why: "asked" }, "a deck asked for by link still wins");
  assert.strictEqual(TONIGHT_WHY.due, "Due today");
  assert.ok(!("slipping" in TONIGHT_WHY), "no tag for a count the poster no longer shows");
  assert.strictEqual(reviewLine(4), "4 cards due, weakest first");
  assert.strictEqual(reviewLine(1), "1 card due, weakest first");
}

console.log("flashcards_forecast_logic: all assertions passed");
