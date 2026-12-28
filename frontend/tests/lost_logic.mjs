/* Pure unit test for the lost, error and empty states (docs/design-locks.md, "404, error and
   empty states", acceptance criteria 1-3 and 5). lostModel.ts is React-free; run under Node
   type stripping:
     node --experimental-strip-types frontend/tests/lost_logic.mjs

   Covers: which doors are lit and which words and keys the 404 has, signed in, signed out and
   before anyone knows; that every failed note says what failed and asks for a reload while no
   empty note ever says "failed"; and that the code a crash shows never carries its message. */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { RELOAD_INSTRUCTION } from "../src/aurora/lib/apiError.ts";
import { ROOMS, PLACES, NOTES, CRASH, STAFF_404, STAFF_CRASH, lostWords, errorCode, isStaffRole } from "../src/components/lost/lostModel.ts";

const FE = path.resolve(import.meta.dirname, "..");

// ── The rooms: five doors, the five tabs, each to a route that exists, each with art on disk. ──
assert.deepStrictEqual(ROOMS, ["home", "cards", "patients", "tutor", "league"]);
assert.deepStrictEqual(ROOMS.map((p) => PLACES[p].href), ["/homepage", "/flashcards", "/cases", "/chat", "/leaderboard"]);
for (const p of ROOMS) {
  readFileSync(path.join(FE, "src/app/(shell)", PLACES[p].href, "page.tsx"), "utf8"); // throws when the route is gone
}
for (const [name, place] of Object.entries(PLACES)) {
  assert.ok(readFileSync(path.join(FE, "public", place.art)).length > 1000, `${name}'s art is on disk`);
  assert.ok(place.label.length <= 9, `${name}'s sign fits its door`);
}

// ── The 404 (criterion 1): one sentence, one gold key, and only doors that open. ──
const inside = lostWords(true);
const outside = lostWords(false);
const unknown = lostWords(null);
assert.deepStrictEqual(inside.lit, ROOMS, "signed in, every door is lit");
assert.deepStrictEqual(inside.key, { label: "Continue home", href: "/homepage" });
assert.deepStrictEqual(inside.doors, ["cards", "patients", "tutor", "league"], "Home is the gold key, the other four follow");
assert.deepStrictEqual(outside.lit, ["home"], "signed out, only the way in is lit");
assert.deepStrictEqual(outside.key, { label: "Sign in", href: "/" });
assert.deepStrictEqual(outside.doors, []);
// Before the browser knows who this is, the key works for both and promises neither.
assert.deepStrictEqual(unknown.key, { label: "Continue home", href: "/" });
assert.deepStrictEqual(unknown.lit, ["home"]);
assert.deepStrictEqual(unknown.doors, []);
assert.ok(!/sign in/i.test(unknown.line), "nobody is told to sign in before we know they are out");
for (const w of [inside, outside, unknown]) assert.match(w.line, /doesn’t exist, or the link is old/);

// ── The notes (criterion 3): failed says so and asks for the reload; empty never does. ──
const failed = Object.entries(NOTES).filter(([, n]) => n.kind === "failed");
const empty = Object.entries(NOTES).filter(([, n]) => n.kind === "empty");
assert.deepStrictEqual(failed.map(([k]) => k).sort(), ["casesFailed", "checkinFailed", "consultFailed", "decksFailed", "leagueFailed", "questsFailed", "streakFailed"]);
assert.deepStrictEqual(empty.map(([k]) => k).sort(), ["casesEmpty", "consultLocked", "consultMissing", "leagueEmpty"]);
for (const [name, n] of failed) {
  assert.match(n.line, /^Couldn’t (load|open) /, `${name} names what failed`);
  assert.ok(n.line.endsWith(RELOAD_INSTRUCTION), `${name} ends with the reload`);
  assert.strictEqual(n.tag, undefined, `${name}: a dark door carries no sign`);
}
for (const [name, n] of empty) {
  assert.ok(!/fail|couldn.t|error|reload|lights out/i.test(`${n.title} ${n.line} ${n.tag}`), `${name} never reads as a failure`);
  assert.ok(n.tag, `${name} has a sign on its door`);
}
for (const [name, n] of Object.entries(NOTES)) {
  assert.ok(PLACES[n.place], `${name} has a door`);
  assert.ok(!/—|\boops\b|!!|sorry/i.test(`${n.title} ${n.line}`), `${name} is plain`);
}
// The consult fails before it starts, so nothing can be forfeited, and the card says so.
for (const [name, n] of failed) assert.match(n.line, /\b(safe|lost|still plays)\./, `${name}: says what is safe`);
assert.match(NOTES.consultFailed.line, /No Lumens lost\./);
assert.match(NOTES.decksFailed.line, /review mix still plays/);

// ── The crash code (criterion 2): short, stable, and never the message. ──
const boom = new TypeError("Cannot read properties of undefined (reading 'student_email')");
assert.match(errorCode(boom), /^[0-9A-F]{6}$/);
assert.strictEqual(errorCode(boom), errorCode(new TypeError(boom.message)), "the same fault gives the same code");
assert.notStrictEqual(errorCode(boom), errorCode(new TypeError("Cannot read properties of null")), "another fault gives another");
assert.notStrictEqual(errorCode(boom), errorCode(new RangeError(boom.message)));
// A server error reaches the browser with its message stripped and a digest instead.
const digest = (d) => Object.assign(new Error("An error occurred in the Server Components render."), { digest: d });
assert.notStrictEqual(errorCode(digest("111")), errorCode(digest("222")));
for (const odd of [null, undefined, "a string", 42, {}, { message: null }]) assert.match(errorCode(odd), /^[0-9A-F]{6}$/, `${String(odd)} still gets a code`);
for (const words of [CRASH, STAFF_404, STAFF_CRASH]) {
  assert.ok(!/error:|undefined|exception/i.test(`${words.title} ${words.line}`));
}

// ── Who gets the staff room's note. ──
assert.deepStrictEqual(["admin", "trainer", "student", "", undefined].map(isStaffRole), [true, true, false, false, false]);

console.log("PASS: lost states (doors, words, notes and crash codes)");
