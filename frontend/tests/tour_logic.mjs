/* The first-login tour's rules (docs/design-locks.md, "Bring it into focus"). Pure: no browser.
   Run: node --experimental-strip-types frontend/tests/tour_logic.mjs
   The card and the two patients are checked against the real deck and the real cases, so an edit
   to either one fails here instead of showing a student something the app no longer says. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CARD, LINES, PICKS, TURNS } from "../src/components/tour/lines.ts";
import { act, canGo, closePick, FIRST, forward, goTo, keepPick, openPick, readPick, STOPS, tourDue, turnFor } from "../src/components/tour/tour.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
let passed = 0;
const it = (name, fn) => { fn(); passed += 1; console.log("  ✓", name); };

/* ── When it starts ── */
const due = { signedIn: true, mustChangePassword: false, customized: false, seen: false, pathname: "/homepage" };
it("starts for a new student on Home", () => assert.equal(tourDue(due), true));
it("never starts behind the forced password card", () => assert.equal(tourDue({ ...due, mustChangePassword: true }), false));
it("never starts twice", () => assert.equal(tourDue({ ...due, seen: true }), false));
it("never starts for a returning student on a new device", () => assert.equal(tourDue({ ...due, customized: true }), false));
it("waits while the avatar is still loading", () => assert.equal(tourDue({ ...due, customized: undefined }), false));
it("starts on Home only, and only signed in", () => {
  assert.equal(tourDue({ ...due, pathname: "/studio" }), false);
  assert.equal(tourDue({ ...due, signedIn: false }), false);
});

/* ── The four stops ── */
it("has four stops, in order", () => assert.deepEqual(STOPS, ["patients", "flashcards", "tutor", "turn"]));
it("walks forward one stop at a time, never past the last", () => {
  let at = FIRST;
  assert.deepEqual(at, { stop: 0, did: null, done: 0 });
  for (const n of [1, 2, 3]) { at = forward(act(at, 0)); assert.deepEqual(at, { stop: n, did: null, done: n }); }
  assert.equal(forward(at).stop, 3);
});
it("an earlier lens takes you back to do it again, keeps every tick, and lets you return", () => {
  const at = goTo({ stop: 2, did: null, done: 2 }, 0);
  assert.deepEqual(at, { stop: 0, did: null, done: 2 });
  assert.deepEqual([0, 1, 2, 3].map((i) => canGo(at, i)), [false, true, true, false]);
  assert.deepEqual(act(at, 0), { stop: 0, did: 0, done: 2 });
});
it("a stop you have not got to takes you nowhere", () => {
  const at = { stop: 1, did: null, done: 1 };
  for (const i of [1, 2, 3, 4, -1]) assert.equal(goTo(at, i), at);
});

/* ── Stop 4, by role ── */
it("gives each role its own turn", () => {
  assert.equal(turnFor("student", "OA"), "fatimah");
  assert.equal(turnFor("student", "PSA"), "fatimah");
  assert.equal(turnFor("student", "OT"), "koh");
  assert.equal(turnFor("student", null), "fatimah");
  for (const role of ["trainer", "admin"]) for (const sr of ["OA", "OT", null]) assert.equal(turnFor(role, sr), "staff");
});
it("the patients are the real ones, never locked, and in that role's list", () => {
  for (const [key, role] of [["fatimah", "PSA"], ["koh", "OT"]]) {
    const t = TURNS[key];
    const c = JSON.parse(read(`cases/${t.caseId}.json`));
    assert.equal(c.role, role, `${t.caseId} is a ${role} case`);
    assert.equal(c.difficulty, "beginner", `${t.caseId} is Foundational`);
    const who = c.patient;
    assert.equal(t.patient, who.name);
    assert.ok(t.name.startsWith(`${who.name.split(" ").slice(0, 2).join(" ")}, ${who.age}`), `${t.name} is ${who.name}, ${who.age}`);
  }
});

/* ── The pick that waits ── */
const HER = TURNS.fatimah.caseId, HIM = TURNS.koh.caseId;
const cases = [{ case_id: HER, locked: false }, { case_id: HIM, locked: false }];
it("is kept for one student and read by no other", () => {
  const raw = keepPick("S001", "patient");
  assert.equal(readPick(raw, "S001"), "patient");
  assert.equal(readPick(raw, "S002"), null);
  assert.equal(readPick(raw, undefined), null);
});
it("ignores anything it did not write", () => {
  for (const raw of [null, "", "{", "null", "[]", '{"for":"S001"}', '{"for":"S001","go":"https://example.com"}', '{"for":"S001","go":"toString"}']) assert.equal(readPick(raw, "S001"), null);
});
it("opens the briefing of the right patient, by a full page load", () => {
  assert.deepEqual(openPick("patient", "fatimah", cases, "type"), { href: `/cases/${HER}/talk?mode=type`, load: true });
  assert.deepEqual(openPick("patient", "koh", cases, "talk"), { href: `/cases/${HIM}/talk`, load: true });
});
it("opens the decks and the staff room without one", () => {
  assert.deepEqual(openPick("deck", "fatimah", null, "type"), { href: "/flashcards", load: false });
  assert.deepEqual(openPick("deck", "staff", null, "type"), { href: "/flashcards", load: false });
  assert.deepEqual(openPick("staff", "staff", null, "type"), { href: "/admin", load: false });
});
it("drops a patient who is locked, missing or not in the list", () => {
  assert.equal(openPick("patient", "fatimah", [{ case_id: HER, locked: true }], "type"), "drop");
  assert.equal(openPick("patient", "fatimah", [], "type"), "drop");
  assert.equal(openPick("patient", "koh", [cases[0]], "type"), "drop");
});
it("waits when the list could not be read", () => assert.equal(openPick("patient", "fatimah", null, "type"), "wait"));
it("drops a door the person no longer has", () => {
  assert.equal(openPick("staff", "fatimah", cases, "type"), "drop"); // no longer staff
  assert.equal(openPick("patient", "staff", cases, "type"), "drop"); // staff now
});
it("a passed patient is still opened", () =>
  assert.equal(openPick("patient", "fatimah", [{ case_id: HER, locked: false, completed: true }], "type").load, true));
it("a replay with no patient to open goes to the waiting room, never nowhere", () => {
  assert.deepEqual(closePick("patient", "fatimah", [], "type"), { href: "/cases", load: false });
  assert.deepEqual(closePick("patient", "fatimah", null, "type"), { href: `/cases/${HER}/talk?mode=type`, load: true });
  assert.deepEqual(closePick("deck", "koh", null, "type"), { href: "/flashcards", load: false });
});

/* ── The words ── */
it("the card is word for word from the distance vision deck", () => {
  const deck = read("tools/flashcards/static_cards.py");
  const at = deck.indexOf(CARD.stem);
  assert.ok(at > 0, "the stem is in the deck");
  const card = deck.slice(at, at + 900);
  for (const o of CARD.options) assert.ok(card.includes(`'${o}'`), `the deck has: ${o}`);
  const key = Number(/'correct': \[(\d)\]/.exec(card)[1]);
  const deckOrder = CARD.options.toSorted((a, b) => card.indexOf(`'${a}'`) - card.indexOf(`'${b}'`));
  assert.equal(CARD.options[CARD.right], deckOrder[key], "and the same right answer");
  assert.notEqual(CARD.right, 0, "the answer that opens with the focus ring is not the right one");
  assert.ok(card.includes(CARD.why), "the reason is the deck's own");
  assert.equal(CARD.options.length, 4);
});
it("stop 4 never names the method: knowing when to use the pinhole is a marked point", () => {
  const words = JSON.stringify(TURNS, (k, v) => (k === "caseId" ? undefined : v)).toLowerCase();
  for (const w of ["pinhole", "refract", "acuity", "snellen", "glasses"]) assert.ok(!words.includes(w), `stop 4 says "${w}"`);
});
it("a wrong answer is met kindly", () => {
  assert.match(LINES.flashcards.wrong, /fine/);
  const said = [];
  JSON.stringify(LINES, (k, v) => { if (typeof v === "string") said.push(v); return v; });
  assert.deepEqual(said.filter((v) => /wrong|incorrect|fail/i.test(v)), []);
});
it("the tutor asks back, whichever question is picked", () => {
  assert.equal(PICKS.length, 2);
  for (const p of PICKS) assert.ok(p.ask.endsWith("?") && p.back.endsWith("?"));
});
it("every word lives in lines.ts", () => {
  for (const f of ["Tour.tsx", "Machine.tsx", "TourProvider.tsx", "tour.ts"]) {
    const src = read(`frontend/src/components/tour/${f}`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const said = [...src.matchAll(/>\s*([A-Z][a-z]+(?: [a-z']+){2,}[.?!]?)\s*</g)].map((m) => m[1]);
    assert.deepEqual(said, [], `${f} carries words of its own`);
  }
});

console.log(`PASS: tour logic (${passed})`);
