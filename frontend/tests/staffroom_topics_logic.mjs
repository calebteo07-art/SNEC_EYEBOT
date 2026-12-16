/* Pure unit test for the staff room's Topics view-model (docs/design-locks.md, "The staff
   room"). No React, no DOM: node --experimental-strip-types frontend/tests/staffroom_topics_logic.mjs

   What these assertions defend:
     1. topicTotals sums over EVERY group, confident and thin, so the Topics total line and
        the Today printout agree; a null rate adds neither its count nor its denominator;
     2. only confident groups are ranked (rankTopics' order, per pool, never blended across
        OA & PSA and OT); thin groups sit beneath, alphabetical, unranked;
     3. the scales: pass and safety rates are 0–1 (count = rate × n), flashcard accuracy is
        0–100 (rounded, never multiplied); a null is "—", never 0;
     4. most missed steps: per (group, step), ordered by the students figure we print, the
        step text word for word. */
import assert from "node:assert/strict";
import {
  topicTotals, totalsLine, topicSections, isConfident, passedOf, safetyOf, recallOf, fraction,
  missedSteps, topMissed, missLine, NO_DATA,
} from "../src/components/staffroom/topicsView.ts";

let failures = 0;
function test(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`  FAIL ${name}\n       ${e.message}`); }
}

function osce(o = {}) {
  return {
    attempts: 0, students: 0, avg_score: null, scored_n: 0, pass_rate: null, graded_n: 0,
    safety_fail_rate: null, safety_gradable_n: 0, missed_top: [], legacy_excluded: 0,
    by_difficulty: { beginner: 0, intermediate: 0, advanced: 0 }, ...o,
  };
}
function group(topic_group, label, o = {}) {
  return {
    topic_group, label, pool: o.pool ?? "CLINICAL", osce: osce(o.osce), flashcard: o.flashcard ?? null,
    weakness_score: o.weakness_score ?? null, low_confidence: o.low_confidence ?? true, signals_present: [],
  };
}

// Rates exactly as the server rounds them: round(k / n, 3).
const r3 = (k, n) => Math.round((k / n) * 1000) / 1000;

const IOP = group("iop", "Intraocular Pressure", {
  weakness_score: 0.61, low_confidence: false,
  osce: { attempts: 14, students: 9, pass_rate: r3(4, 12), graded_n: 12, safety_fail_rate: r3(1, 12), safety_gradable_n: 12,
          missed_top: [{ step: "Disinfect the tonometer prism", count: 7, students: 6 }, { step: "Check the drum", count: 8, students: 3 }] },
  flashcard: { accuracy: 61.4, n: 180, students: 20 },
});
const PUPIL = group("pupil", "Pupil Dilation", {
  weakness_score: 0.52, low_confidence: false,
  osce: { attempts: 11, students: 8, pass_rate: r3(5, 11), graded_n: 11, safety_fail_rate: r3(2, 11), safety_gradable_n: 11,
          missed_top: [{ step: "Ask about angle-closure signs", count: 5, students: 5 }] },
  flashcard: { accuracy: 70, n: 96, students: 14 },
});
const VA = group("va", "Visual Acuity", {
  weakness_score: 0.4, low_confidence: false,
  osce: { attempts: 9, students: 7, pass_rate: r3(6, 9), graded_n: 9, safety_fail_rate: 0, safety_gradable_n: 9 },
});
const OCT = group("oct", "OCT Imaging", {   // thin, scored
  weakness_score: 0.9, low_confidence: true,
  osce: { attempts: 4, students: 2, pass_rate: r3(3, 4), graded_n: 4, safety_fail_rate: r3(1, 4), safety_gradable_n: 4,
          missed_top: [{ step: "Clean the chin rest", count: 2, students: 2 }] },
  flashcard: { accuracy: 58, n: 24, students: 3 },
});
const FIELDS = group("fields", "Visual Fields", {   // thin, unscored, attempts but no grades
  osce: { attempts: 2, students: 2 },
});
const KNOW = group("knowledge_general", "General knowledge", {   // flashcards only, thin
  weakness_score: 0.3, low_confidence: true, flashcard: { accuracy: 40, n: 3, students: 1 },
});
const OT1 = group("ot_refraction", "Refraction", {
  pool: "OT", weakness_score: 0.7, low_confidence: false,
  osce: { attempts: 6, students: 4, pass_rate: r3(2, 6), graded_n: 6, safety_fail_rate: r3(1, 5), safety_gradable_n: 5,
          missed_top: [{ step: "Fog the fellow eye", count: 6, students: 4 }] },
});

const ALL = [IOP, PUPIL, VA, OCT, FIELDS, KNOW, OT1];
const data = (topics, discipline = "all", flashcard = "ok") => ({
  discipline, days: 30, topics,
  totals: { students_in_pool: 46, students_with_osce_data: 0, students_with_flashcard_data: 0, osce_attempts: 0,
            osce_students: 0, unclassified_students: 0, unclassified_attempts: 0, staff_excluded: 0, unknown_tag_attempts: 0 },
  sources: { osce: "ok", flashcard },
});

console.log("staffroom topics logic");

test("topicTotals sums confident AND thin groups, every pool", () => {
  const t = topicTotals(ALL);
  // passed: 4 + 5 + 6 + 3 + 2 (OT) = 20 of 12 + 11 + 9 + 4 + 6 = 42
  // safety: 1 + 2 + 0 + 1 + 1 = 5 of 12 + 11 + 9 + 4 + 5 = 41
  assert.deepEqual(t, { passed: 20, graded: 42, safetyFails: 5, safetyGradable: 41 });
  // The sum of each row's printed fraction equals the total: the counts add up.
  const rows = ALL.map(passedOf).filter(Boolean);
  assert.equal(rows.reduce((s, f) => s + f.n, 0), t.passed);
  assert.equal(rows.reduce((s, f) => s + f.d, 0), t.graded);
  const safe = ALL.map(safetyOf).filter(Boolean);
  assert.equal(safe.reduce((s, f) => s + f.n, 0), t.safetyFails);
  assert.equal(safe.reduce((s, f) => s + f.d, 0), t.safetyGradable);
});

test("topicTotals is null-safe: a null rate adds neither count nor denominator", () => {
  const odd = group("odd", "Odd", { osce: { pass_rate: null, graded_n: 7, safety_fail_rate: null, safety_gradable_n: 3 } });
  assert.deepEqual(topicTotals([odd]), { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 });
  assert.deepEqual(topicTotals([IOP, odd]), topicTotals([IOP]));
  assert.deepEqual(topicTotals(null), { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 });
  assert.deepEqual(topicTotals(undefined), { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 });
  assert.deepEqual(topicTotals([]), { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 });
  // A group with no osce block at all (a malformed row) is skipped, not a crash.
  assert.deepEqual(topicTotals([{ ...IOP, osce: undefined }]), { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 });
});

test("topicTotals recovers exact counts from 3-dp rates up to large n", () => {
  for (const n of [1, 3, 7, 61, 199, 640]) for (const k of [0, 1, Math.floor(n / 3), n]) {
    const g = group("g", "G", { osce: { pass_rate: r3(k, n), graded_n: n, safety_fail_rate: r3(k, n), safety_gradable_n: n } });
    assert.deepEqual(topicTotals([g]), { passed: k, graded: n, safetyFails: k, safetyGradable: n }, `${k}/${n}`);
  }
});

test("the total line carries both counts and the window, and never a fake zero", () => {
  assert.equal(totalsLine(topicTotals(ALL), 30), "20 of 42 stations passed, 5 of 41 safety fails, last 30 days");
  assert.equal(totalsLine(topicTotals([]), 90), "No stations graded, no safety-graded stations, last 90 days");
});

test("only confident groups are ranked, per pool, in rankTopics' order", () => {
  const secs = topicSections(data(ALL));
  assert.deepEqual(secs.map((s) => s.title), ["OA & PSA", "OT"]);
  assert.deepEqual(secs[0].ranked.map((t) => t.topic_group), ["iop", "pupil", "va"]);
  assert.deepEqual(secs[1].ranked.map((t) => t.topic_group), ["ot_refraction"]);
  // OCT has the highest score of all (0.9) but is thin, so it is never ranked.
  assert.ok(!secs[0].ranked.includes(OCT));
  assert.ok(secs.every((s) => s.ranked.every(isConfident)));
});

test("thin groups are listed beneath, alphabetical, with nothing dropped", () => {
  const secs = topicSections(data(ALL));
  assert.deepEqual(secs[0].thin.map((t) => t.label), ["General knowledge", "OCT Imaging", "Visual Fields"]);
  assert.equal(secs[1].thin.length, 0);
  const shown = secs.flatMap((s) => [...s.ranked, ...s.thin]);
  assert.equal(shown.length, ALL.length, "every group the totals count is on the board");
});

test("one discipline is one section; an unknown pool still gets a section", () => {
  const ot = topicSections(data([OT1], "ot"));
  assert.deepEqual(ot.map((s) => s.title), ["OT"]);
  const stray = group("x", "Stray", { pool: "MYSTERY", osce: { pass_rate: 0.5, graded_n: 2 } });
  const secs = topicSections(data([IOP, stray], "oa_psa"));
  assert.deepEqual(secs.map((s) => s.pool), ["CLINICAL", "MYSTERY"]);
  assert.equal(secs.flatMap((s) => [...s.ranked, ...s.thin]).length, 2);
});

test("scales: 0–1 rates become counts, 0–100 accuracy is rounded, never multiplied", () => {
  assert.deepEqual(passedOf(IOP), { n: 4, d: 12, rate: r3(4, 12) });
  assert.equal(fraction(passedOf(IOP)), "4 of 12");
  assert.equal(fraction(safetyOf(IOP)), "1 of 12");
  assert.deepEqual(recallOf(IOP), { pct: 61, n: 180 });
  assert.deepEqual(recallOf(PUPIL), { pct: 70, n: 96 });
  // A bar's fill is the 0–1 rate, clamped.
  assert.ok(passedOf(IOP).rate > 0.33 && passedOf(IOP).rate < 0.34);
  // safety_fail_rate 0 over 9 is a real "0 of 9", not a gap.
  assert.equal(fraction(safetyOf(VA)), "0 of 9");
});

test("a null is a gap: '—', never 0", () => {
  assert.equal(passedOf(FIELDS), null);
  assert.equal(fraction(passedOf(FIELDS)), NO_DATA);
  assert.equal(fraction(safetyOf(FIELDS)), NO_DATA);
  assert.equal(recallOf(FIELDS), null, "no flashcard block");
  assert.equal(recallOf(VA), null, "flashcard null");
  assert.equal(recallOf(group("f", "F", { flashcard: { accuracy: null, n: 0, students: 0 } })), null);
  assert.equal(recallOf(group("f", "F", { flashcard: { accuracy: 0, n: 0, students: 0 } })), null, "n 0 is no data");
  assert.deepEqual(recallOf(group("f", "F", { flashcard: { accuracy: 0, n: 12, students: 3 } })), { pct: 0, n: 12 }, "a real 0% over 12");
  assert.equal(passedOf(group("g", "G", { osce: { pass_rate: 0.5, graded_n: 0 } })), null);
});

test("a group's most missed step is the one most students missed, quoted exactly", () => {
  // The server orders by misses (8 > 7), but the row prints students, so 6 students wins.
  assert.equal(topMissed(IOP).step, "Disinfect the tonometer prism");
  assert.equal(missLine(IOP, 30), "“Disinfect the tonometer prism”, 6 students");
  assert.equal(missLine(VA, 30), "No critical step missed by more than one student");
  assert.equal(missLine(KNOW, 90), "No stations, last 90 days");
  assert.equal(topMissed(KNOW), null);
});

test("most missed steps: per group and step, by students, then misses, then name", () => {
  const steps = missedSteps(ALL);
  assert.deepEqual(steps.map((s) => [s.step, s.students, s.group]), [
    ["Disinfect the tonometer prism", 6, "Intraocular Pressure"],
    ["Ask about angle-closure signs", 5, "Pupil Dilation"],
    ["Fog the fellow eye", 4, "Refraction"],
    ["Check the drum", 3, "Intraocular Pressure"],
    ["Clean the chin rest", 2, "OCT Imaging"],
  ]);
  assert.equal(missedSteps(ALL, 2).length, 2);
  // The same step under two groups stays two rows: adding them could count a student twice.
  const a = group("a", "A", { osce: { missed_top: [{ step: "Hand hygiene", count: 3, students: 3 }] } });
  const b = group("b", "B", { osce: { missed_top: [{ step: "Hand hygiene", count: 2, students: 2 }] } });
  assert.deepEqual(missedSteps([a, b]).map((s) => [s.step, s.students, s.group]), [["Hand hygiene", 3, "A"], ["Hand hygiene", 2, "B"]]);
  assert.deepEqual(missedSteps([]), []);
  assert.deepEqual(missedSteps(null), []);
});

if (failures) { console.error(`\n${failures} failing`); process.exit(1); }
console.log("PASS: staffroom topics logic");
