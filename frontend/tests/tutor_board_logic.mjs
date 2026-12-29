/* The Tutor's board, the parts that are pure (docs/design-locks.md, "Tutor (/chat), Iris's
   classroom", locked 2026-12-15).
   Run: node --experimental-strip-types frontend/tests/tutor_board_logic.mjs

   Four rules a screenshot cannot hold:
   1. the five starters are the ones the Tutor has always offered, word for word, and each
      card's two authored lines join back into that question;
   2. "whose turn is it" comes from the reply itself: a reply that only asks back is a nudge,
      a reply that answers is not, and the could-not-reach-the-service note is neither;
   3. Iris says one thing at a time, in a fixed order of precedence;
   4. the chalk tally bundles in fives;
   5. a reply that did not finish can be asked for again, and a screen reader hears each new
      reply once, when it is finished. */
import assert from "node:assert";

const { STARTERS, starterText, isNudge, irisLine, tallyGroups, ago, notePreview, canAskAgain, spokenReply } = await import("../src/components/tutor/board.ts");

// 1. Starters. A card is a button, and a button's label may not wrap, so the break is authored.
assert.deepStrictEqual(STARTERS.map(starterText), [
  "Explain slit-lamp technique",
  "Describe normal OCT layers",
  "How do I measure IOP?",
  "What is the cup-to-disc ratio?",
  "Explain LogMAR visual acuity",
], "the five starters changed wording");
assert.strictEqual(new Set(STARTERS.map((s) => s.glyph)).size, 5, "every card has its own glyph");
for (const s of STARTERS) {
  assert.ok(s.lines.every((l) => l.trim().length > 0 && l.length <= 18), `"${starterText(s)}": a card line is empty or too long to fit a card`);
}

// 2. A nudge is a reply that starts with the 💭 marker and has no answer after it.
assert.strictEqual(isNudge("💭 What happens to a cornea when you press on it?"), true);
assert.strictEqual(isNudge("💭 Good thinking.\n\nGoldmann flattens a 3.06 mm circle of cornea."), false, "a reply that goes on to answer is not a nudge");
assert.strictEqual(isNudge("Goldmann flattens a 3.06 mm circle of cornea."), false);
assert.strictEqual(isNudge(""), false, "a reply with nothing in it yet is not a nudge");
assert.strictEqual(isNudge("💭 "), false, "a bare marker (the first token of a stream) is not a nudge yet");

// 3. Iris's bubble. Nothing before a conversation; then cheer > thinking > whose turn.
const NUDGE = "💭 Where would you start looking?";
const ANSWER = "Start at the lid margin and work inwards.";
const say = (s) => irisLine({ phase: "chat", cheering: false, busy: false, lastReply: null, ...s });
assert.strictEqual(say({ phase: "landing", lastReply: NUDGE }), null, "the greeting has no bubble");
assert.strictEqual(say({ cheering: true, busy: true, lastReply: NUDGE }), "good", "the cheer comes first");
assert.strictEqual(say({ busy: true, lastReply: NUDGE }), "think", "while a reply is on its way she is thinking, whatever came before");
assert.strictEqual(say({ lastReply: NUDGE }), "turn", "after a nudge it is the student's turn");
assert.strictEqual(say({ lastReply: ANSWER }), "more", "after an answer it is not");
assert.strictEqual(say({ lastReply: null }), null, "after a failed reply she says nothing");

// 4. The tally: four strokes and a strike make five.
assert.deepStrictEqual(tallyGroups(0), []);
assert.deepStrictEqual(tallyGroups(3), [{ strokes: 3, full: false }]);
assert.deepStrictEqual(tallyGroups(5), [{ strokes: 4, full: true }]);
assert.deepStrictEqual(tallyGroups(12), [{ strokes: 4, full: true }, { strokes: 4, full: true }, { strokes: 2, full: false }]);
assert.deepStrictEqual(tallyGroups(-2), []);
assert.deepStrictEqual(tallyGroups(Number.NaN), []);
const marks = (n) => tallyGroups(n).reduce((sum, g) => sum + g.strokes + (g.full ? 1 : 0), 0);
for (let n = 0; n <= 23; n++) assert.strictEqual(marks(n), n, `${n} questions drew ${marks(n)} marks`);

// How long ago a saved note was touched.
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
assert.strictEqual(ago(NOW - 20_000, NOW), "just now");
assert.strictEqual(ago(NOW - 5 * 60_000, NOW), "5m ago");
assert.strictEqual(ago(NOW - 2 * 3_600_000, NOW), "2h ago");
assert.strictEqual(ago(NOW - 26 * 3_600_000, NOW), "yesterday");
assert.strictEqual(ago(NOW - 3 * 86_400_000, NOW), "3d ago");
assert.strictEqual(ago(NOW + 60_000, NOW), "", "a note from the future (a clock change) shows no age");

// A saved note quotes the tutor's last line. If that line was a nudge, the marker that opens
// it is the reply parser's business, not something to read on a note.
assert.strictEqual(notePreview("💭 What do you think the eye pushes back with?"), "What do you think the eye pushes back with?");
assert.strictEqual(notePreview("  💭What next?"), "What next?");
assert.strictEqual(notePreview("The lens focuses light."), "The lens focuses light.", "an answer is quoted as it is");
assert.strictEqual(notePreview("Think 💭 first"), "Think 💭 first", "only a marker that opens the line is dropped");
assert.strictEqual(notePreview(undefined), "", "a conversation saved without a preview shows none");

// 5. Asking again: only for the newest reply, and only when the same question can be sent.
const q = { type: "user", id: "1", text: "What is LogMAR?" };
const a = (o) => ({ type: "ai", id: "2", content: "LogMAR is", ...o });
assert.strictEqual(canAskAgain([q, a({ ending: "cut" })]), true);
assert.strictEqual(canAskAgain([q, a({ ending: "failed" })]), true);
assert.strictEqual(canAskAgain([q, a()]), false, "a whole reply has nothing to ask again");
assert.strictEqual(canAskAgain([q, a({ ending: "cut" }), q]), false, "the conversation moved on");
assert.strictEqual(canAskAgain([]), false);
assert.strictEqual(canAskAgain([{ ...q, imageCount: 1 }, a({ ending: "cut" })]), false, "the picture is gone from a reopened chat, so it would be a different question");
assert.strictEqual(canAskAgain([{ ...q, imageCount: 1, images: [{}] }, a({ ending: "cut" })]), true);

// What a screen reader is told. Nothing while it is written, then all of it, once.
assert.strictEqual(spokenReply(a({ fresh: true }), true), "", "silent while the words arrive");
assert.strictEqual(spokenReply(a({ fresh: true, content: "💭 What do you think?" }), false), "What do you think?");
assert.strictEqual(spokenReply(a({ fresh: true, ending: "cut" }), false), "LogMAR is. This reply was cut off.");
assert.strictEqual(spokenReply(a(), false), "", "a reopened conversation does not read itself out");
assert.strictEqual(spokenReply(q, false), "", "the student knows what they asked");
assert.strictEqual(spokenReply(undefined, false), "");

console.log("PASS: the Tutor's board keeps its starters, its turn rule, Iris's line and the tally");
