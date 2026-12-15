/* Pure unit test for the waiting room's rules (docs/design-locks.md, "Patients, the waiting
   room", acceptance criteria 1-3). queue.ts is React-free; run under Node type stripping:
     node --experimental-strip-types frontend/tests/waiting_room_logic.mjs

   Covers: queue numbers (unique, tier digit + place over the whole list, never moved by a lens
   or a search), the rows of seats in journeySections order, who is picked (never a locked
   patient), the board's tallies, the signs' and the chart's counts against what the hall
   shows, and where CALL IN goes. */
import assert from "node:assert";
import {
  tierDigit, queueNumbers, hallRows, visibleRows, firstCallable, arrivalPick, repick, callable,
  tally, clinicSigns, regionCounts, lensName, consultUrl, callLine, seatLabel, seatState,
  MODE_LINE, SEEN_HINT,
} from "../src/components/waiting/queue.ts";
import {
  ALL_LENS, REGIONS, filterCases, searchCases, toggleRegion, toggleTopic,
} from "../src/aurora/lib/caseFilter.ts";

const mk = (case_id, difficulty, topic, title, set_key, name, extra = {}) => ({
  case_id, title, difficulty, topic, estimated_minutes: 12, set_key, set_label: set_key.toUpperCase(),
  patient: { name, age: 60, presenting_complaint: `${title} complaint` }, ...extra,
});
// Server order, deliberately interleaved: tiers mixed, a seen patient early, a locked one in
// the first tier, an unknown tier, two sets.
const POOL = [
  mk("C1", "intermediate", "Glaucoma", "Sudden painful red eye", "iop", "Mdm Tan"),
  mk("C2", "beginner", "Cataract", "Gradual vision loss", "periop", "Mr Lim"),
  mk("C3", "beginner", "Cataract", "Post-op review", "periop", "Mr Ong", { completed: true }),
  mk("C4", "advanced", "Retina", "Flashes and floaters", "triage", "Ms Wong", { locked: true, unlock_hint: "Finish 2 Developing patients in Triage first." }),
  mk("C5", "beginner", "Glaucoma optic disc", "Disc check", "iop", "Mr Ng", { locked: true, unlock_hint: "Finish 2 Foundational patients first." }),
  mk("C6", "mystery", "Cornea", "Dry eye", "triage", "Ms Lee"),
  mk("C7", "intermediate", "Macula", "Wavy lines", "iop", "Mdm Lee", { completed: true }),
  mk("C8", "BEGINNER", "Lens", "New glasses", "periop", "Ethan"),
];

// ── Queue numbers (criterion 3) ──
assert.deepStrictEqual([tierDigit("beginner"), tierDigit("Intermediate"), tierDigit("advanced"), tierDigit("mystery"), tierDigit(undefined)], [1, 2, 3, 4, 4]);
const NUM = queueNumbers(POOL);
assert.deepStrictEqual(Object.fromEntries(NUM), {
  C1: 2001, C2: 1001, C3: 1002, C4: 3001, C5: 1003, C6: 4001, C7: 2002, C8: 1004,
}, "tier digit, then place in that tier in the server's order; seen and locked keep theirs");
assert.strictEqual(new Set(NUM.values()).size, POOL.length, "queue numbers are unique in the pool");
assert.strictEqual(queueNumbers([...POOL, POOL[0]]).size, POOL.length, "a repeated case keeps its first number");

// ── Rows of seats, in journeySections order ──
const ROWS = hallRows(POOL);
assert.deepStrictEqual(ROWS.map((r) => r.kind), ["found", "dev", "adv", "more", "seen"]);
assert.deepStrictEqual(ROWS.map((r) => r.series), ["1000s", "2000s", "3000s", "4000s", "✓"]);
assert.deepStrictEqual(ROWS.map((r) => r.label), ["Foundational", "Developing", "Advanced", "More patients", "Seen"]);
assert.strictEqual(ROWS[4].hint, SEEN_HINT);
assert.strictEqual(ROWS[0].hint, "Build the basics");
assert.deepStrictEqual(ROWS.map((r) => r.count), ["3 waiting", "1 waiting", "1 waiting", "1 waiting", "2 seen"]);
assert.deepStrictEqual(ROWS[0].items.map((c) => c.case_id), ["C2", "C5", "C8"], "a locked patient keeps its tier seat");
assert.deepStrictEqual(ROWS[4].items.map((c) => c.case_id), ["C3", "C7"], "the seen sit last");
assert.deepStrictEqual(POOL.map(seatState), ["open", "open", "seen", "locked", "locked", "open", "seen", "open"]);
assert.strictEqual(seatState({ locked: true, completed: true }), "locked", "locked beats seen");

// ── Who is picked (criterion 1) ──
assert.strictEqual(firstCallable(ROWS).case_id, "C2", "first callable in seat order");
const allLocked = POOL.map((c) => (c.completed ? c : { ...c, locked: true }));
assert.strictEqual(firstCallable(hallRows(allLocked)).case_id, "C3", "with every tier locked, a seen patient is the one to replay");
assert.strictEqual(firstCallable(hallRows(POOL.filter((c) => c.locked))), undefined, "nobody callable → no pick");
assert.strictEqual(arrivalPick(POOL, null), "C2", "arrival picks the first callable");
assert.strictEqual(arrivalPick(POOL, "C6"), "C6", "back from a consult with an open patient: they stay picked");
assert.strictEqual(arrivalPick(POOL, "C4"), "C2", "a remembered patient who is locked is never picked");
assert.strictEqual(arrivalPick(POOL, "C3"), "C2", "a remembered patient now seen gives way to the next");
assert.strictEqual(arrivalPick(POOL, "gone"), "C2", "a remembered patient who left the pool gives way");
assert.strictEqual(arrivalPick([], null), null, "an empty pool picks nobody");
assert.strictEqual(callable(POOL[3]), false);
assert.strictEqual(callable(POOL[2]), true, "a seen patient can be called again");
assert.strictEqual(callable(undefined), false);
// Lens changes: the pick stays while it is on show, else the first callable on show.
const optic = { region: "optic", topic: null };
assert.strictEqual(repick("C1", visibleRows(POOL, optic, "")), "C1", "C1 (glaucoma) is on show under Optic disc");
assert.strictEqual(repick("C2", visibleRows(POOL, optic, "")), "C1", "hidden → the first callable on show");
assert.strictEqual(repick("C2", visibleRows(POOL, { region: "retina", topic: null }, "")), "C2", "only a locked patient on show → the pick stays");
assert.strictEqual(repick("C2", visibleRows(POOL, ALL_LENS, "zzz")), "C2", "no match → the pick stays");
assert.strictEqual(repick("C2", visibleRows(POOL, ALL_LENS, "ethan")), "C8", "a search that hides the pick moves it to the match");
for (const lens of [ALL_LENS, optic, { region: "all", topic: "triage" }]) {
  const p = repick("C4", visibleRows(POOL, lens, ""));
  assert.ok(p === "C4" || callable(POOL.find((c) => c.case_id === p)), "repick never lands on a locked patient it chose");
}

// ── What the hall shows, and every count beside it (criterion 2) ──
const LENSES = [ALL_LENS, ...REGIONS.map((r) => toggleRegion(ALL_LENS, r.id)), ...["iop", "periop", "triage"].map((k) => toggleTopic(ALL_LENS, k))];
for (const lens of LENSES) {
  for (const q of ["", "eye", "mr", "nothing-matches"]) {
    const shown = visibleRows(POOL, lens, q).flatMap((r) => r.items.map((c) => c.case_id)).sort();
    const want = searchCases(filterCases(POOL, lens), q).map((c) => c.case_id).sort();
    assert.deepStrictEqual(shown, want, `tickets = searchCases(filterCases()) for ${JSON.stringify(lens)} "${q}"`);
    // Numbers never move under a lens or a search.
    for (const r of visibleRows(POOL, lens, q)) for (const c of r.items) assert.strictEqual(queueNumbers(POOL).get(c.case_id), NUM.get(c.case_id));
  }
}
const RC = regionCounts(POOL);
for (const r of REGIONS) assert.strictEqual(RC[r.id], filterCases(POOL, { region: r.id, topic: null }).length, `chart count for ${r.id}`);
assert.strictEqual(RC.optic, 2, "glaucoma + optic disc");

// Signs: from /api/cases/topics in its order, counted from the cases, empty ones not hung.
const TOPICS = [
  { set_key: "triage", label: "Triage & Referral", total: 2, completed: 0 },
  { set_key: "periop", label: "Pre & Post-Operative Care", total: 3, completed: 3 },
  { set_key: "drops", label: "Eye Drop Instillation", total: 0, completed: 0 },
  { set_key: "iop", label: "Intraocular Pressure", total: 3, completed: 1 },
];
const SIGNS = clinicSigns(TOPICS, POOL);
assert.deepStrictEqual(SIGNS.map((s) => [s.key, s.count, s.done]), [["triage", 2, false], ["periop", 3, true], ["iop", 3, false]]);
for (const s of SIGNS) assert.strictEqual(s.count, filterCases(POOL, { region: "all", topic: s.key }).length, `sign count for ${s.key}`);
// The /topics read failed: signs come from the cases, ticked only when every patient is seen.
const FB = clinicSigns(null, POOL);
assert.deepStrictEqual(FB.map((s) => s.key), ["iop", "periop", "triage"], "fallback: first-seen order from the cases");
assert.deepStrictEqual(FB.map((s) => s.done), [false, false, false]);
assert.deepStrictEqual(clinicSigns(null, [POOL[2]]).map((s) => s.done), [true], "a set of seen patients is ticked");
assert.deepStrictEqual(clinicSigns([{ set_key: "ghost", label: "Ghost", total: 4, completed: 0 }], POOL), [], "a set none of the cases are in is not hung");

// ── The board ──
assert.deepStrictEqual(tally(POOL), { waiting: 6, seen: 2 }, "waiting counts the locked; seen is the passed");
assert.deepStrictEqual(tally([]), { waiting: 0, seen: 0 });
assert.strictEqual(lensName(ALL_LENS, SIGNS), "Whole clinic");
assert.strictEqual(lensName(optic, SIGNS), "Optic disc");
assert.strictEqual(lensName({ region: "all", topic: "periop" }, SIGNS), "Pre & Post-Operative Care");

// ── The counter (criterion 4's addresses) ──
assert.strictEqual(consultUrl("C001", "type"), "/cases/C001/talk?mode=type");
assert.strictEqual(consultUrl("C001", "talk"), "/cases/C001/talk");
assert.strictEqual(consultUrl("a b/c", "talk"), "/cases/a%20b%2Fc/talk", "an id is one path segment");
assert.strictEqual(MODE_LINE.type, "You type. The patient writes back.");
assert.strictEqual(MODE_LINE.talk, "You talk. The patient answers out loud.");
assert.strictEqual(callLine(1001, "Mr Lim"), "1001, Mr Lim, please!");
assert.strictEqual(callLine(undefined, "Mr Lim"), "Mr Lim, please!");
assert.match(seatLabel(POOL[1], 1001, "Pre & Post-Operative Care"), /^1001 Mr Lim, 60\. “Gradual vision loss complaint”\. Pre & Post-Operative Care, about 12 minutes\.$/);
assert.match(seatLabel(POOL[3], 3001, "x"), /Not yet: Finish 2 Developing patients in Triage first\.$/);
assert.match(seatLabel(POOL[2], 1002, "x"), /Seen.*no Lumens/);

console.log("waiting_room_logic: all assertions passed");
