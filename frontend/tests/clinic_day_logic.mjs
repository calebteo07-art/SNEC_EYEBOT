/* A day in the clinic: the engine's rules (src/components/clinic/day.ts).
 *
 * The day is a list of booked patients, each a case with its own checklist. For each one the
 * engine asks a few times "what comes next?", and a clinic clock runs on the answers. This
 * holds the rules to the real checklists (the snapshot in tests/fixtures), to the ledger of
 * what may be asked (src/components/clinic/asks.json, its quotes held to the snapshot by
 * tests/cases/test_clinic_asks.py) and to the cases in cases/ that name a checklist.
 *
 * 1. The engine asks what the ledger lists and nothing else: a step is a question only if
 *    the ledger asks it, and the steps beside it are the ledger's for that step. A step is
 *    shown only while the checklist in hand says the ledger's words for it, once, and (for a
 *    step beside the one asked) on the side of it the ledger read.
 * 1b. A question names one step as done, `after`, and a "done" option is offered only
 *    where the ledger proves it by that: `after` is a step the ledger lists as done at the
 *    step asked, and the option a step the ledger reads as before `after`. A step that cannot
 *    have two such options beside it is not asked. This holds the engine to that rule; that
 *    the rule is fair was read by a person (solo/JOURNAL.md, 2026-12-24), not tested.
 * 2. A plan is made again from its seed. Every option is a step of that patient's checklist,
 *    one is next, and the questions are half critical steps and half not where the ledger
 *    has that many of each.
 * 2b. A wrong option a patient has been shown is not repeated while a fresh one is left. A
 *    step is shown once it has been an option or the step named as done in one of that
 *    patient's earlier questions. A wrong option that has been shown stands beside a question
 *    only when no step of its kind that has not been shown is left. This holds the rule, and
 *    what it buys over 2,000 days: taken all together a shown option and a fresh one are right
 *    about as often, and choosing by "shown" alone is less of a tell than under a plain draw.
 *    It is not closed: by the question's place the tilt is still there (the second question
 *    favours the fresh option, the fourth the shown one), and a student who remembers what an
 *    option was, or its number, does about as well as before (solo/JOURNAL.md, 2026-12-24).
 * 3. The clock is the clinic's. A patient answered right and in time takes exactly the minutes
 *    the case gives, so a perfect day ends on time and nobody waits. A wrong answer costs the
 *    step again, "not sure" and a slow one too, and the patients behind wait that long. "In
 *    time" is the question's own allowance, which grows with its words; a day with no timer
 *    has none.
 * 4. Every decision counts the same. A critical step missed is a wrong choice at one, never
 *    "not sure", and the summary tells the two apart.
 * 5. The day's patients are picked from a seed, a different procedure each where there are
 *    enough.
 *
 * Run: node --experimental-strip-types frontend/tests/clinic_day_logic.mjs */
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  CHOICES, DECISIONS, LEDGER, PATIENTS,
  allowanceFor, answer, askable, candidates, clock, facing, open, pickPatients, planDay, seedOf, summary, waiting,
} from "../src/components/clinic/day.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const snapshot = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/procedure_checklists.json"), "utf8"));
const ledger = JSON.parse(readFileSync(path.join(ROOT, "frontend/src/components/clinic/asks.json"), "utf8"));
const stepsOf = (name) => {
  const c = snapshot.find((x) => x.procedure_name === name);
  return c.steps.map((s) => ({ number: s.step_number, action: s.action, critical: s.critical, category: s.category }));
};
const names = snapshot.map((c) => c.procedure_name);
assert.equal(names.length, 21, "the snapshot's 21 checklists");
assert.deepEqual(LEDGER, ledger, "the engine's ledger is the file");
assert.deepEqual(ledger.checklists.map((c) => c.procedure), names, "an entry for each");
const entryOf = (name) => ledger.checklists.find((c) => c.procedure === name);
const ICARE_NAME = "I-Care Competency";

/* The cases that name one of those checklists: the day's real patients. */
const cases = readdirSync(path.join(ROOT, "cases")).filter((f) => f.endsWith(".json")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(ROOT, "cases", f), "utf8")));
const real = cases.filter((c) => names.includes(c.checklist_procedure)).map((c) => ({
  id: c.case_id, name: c.patient.name, procedure: c.checklist_procedure, minutes: c.estimated_minutes, steps: stepsOf(c.checklist_procedure),
}));
assert.equal(real.length, 70, "70 cases name a checklist in the snapshot");
/* The ones that can be booked: the ledger gives their checklist a patient's questions. */
const bookable = real.filter((p) => p.procedure !== "Humphrey Visual Field");
assert.equal(bookable.length, 68, "all but the two visual fields, which have three fair questions (1b)");

const words = (s) => s.action.toLowerCase().replace(/\s+/g, " ").trim();
const nums = (steps) => steps.map((s) => s.number);

/* ── 1 · what may stand beside the next step ── */
assert.equal(CHOICES, 3, "three options a question: a phone shows three long steps without a scroll");
assert.equal(DECISIONS, 4, "four questions a patient");
assert.equal(PATIENTS, 4, "four patients a day: sixteen questions");

/* The whole ledger, on the checklists it was read from: the steps asked are the ledger's, the
   steps beside each are the ledger's, and there is no other. */
/* Four steps the ledger asks have no fair question (1b), each spelled out further down. */
const UNFAIR = { "Amsler Grid Testing": [11], "Cornea Topography": [7], "Humphrey Visual Field": [13], "I-Care Competency": [12] };
let listed = 0;
for (const name of names) {
  const steps = stepsOf(name);
  const entry = entryOf(name);
  assert.deepEqual(nums(askable(name, steps)), entry.asks.map((a) => a.step).filter((n) => !(UNFAIR[name] ?? []).includes(n)), `${name}: the steps asked are the ledger's, in the checklist's order, less the ones with no fair question`);
  for (const step of steps) {
    const ask = entry.asks.find((a) => a.step === step.number);
    const { later, done } = candidates(name, steps, step.number);
    assert.deepEqual(nums(later), ask ? ask.later : [], `${name} ${step.number}: "not yet" is what the ledger lists, and nothing it does not`);
    assert.deepEqual(nums(done), ask ? ask.done : [], `${name} ${step.number}: "done" is what the ledger lists, and nothing it does not`);
    listed += later.length + done.length;
  }
}
assert.equal(listed, ledger.checklists.reduce((n, c) => n + c.asks.reduce((m, a) => m + a.later.length + a.done.length, 0), 0));
/* Some of it spelled out on the checklists themselves, so that the loop above is not all
   there is. Dilation, at "instil the drop" (12): closing the eye, the waste and the record
   come after; the order, the identity, the right eye, the drops and the allergy are behind. */
const dilation = stepsOf("Eye Drop Instillation and Dilation");
assert.deepEqual(nums(candidates("Eye Drop Instillation and Dilation", dilation, 12).later), [13, 14, 16]);
assert.deepEqual(nums(candidates("Eye Drop Instillation and Dilation", dilation, 12).done), [1, 3, 4, 5, 6]);
assert.deepEqual(nums(candidates("Eye Drop Instillation and Dilation", dilation, 3).done), [], "nothing must come before identifying the patient");
assert.deepEqual(candidates("Eye Drop Instillation and Dilation", dilation, 10), { later: [], done: [], stands: [] }, "seating is not asked");
assert.throws(() => candidates("Eye Drop Instillation and Dilation", dilation, 99), RangeError, "a step the checklist does not have");
/* The lens meter: the three rows that clean the optical surfaces (3, 4, 9) are never shown. */
const lens = stepsOf("Lens Meter Investigation");
assert.deepEqual(nums(askable("Lens Meter Investigation", lens)), [1, 5, 6, 7, 8]);
assert.deepEqual(nums(candidates("Lens Meter Investigation", lens, 8).done), [1, 5, 6, 7]);
assert.deepEqual(nums(candidates("Lens Meter Investigation", lens, 8).later), [10]);
/* Basic biometry is written as lists: no piece of one ("Patient Name", "Before touching a
   patient") is a question or stands beside one. */
const biometry = stepsOf("Basic Biometry");
assert.deepEqual(nums(askable("Basic Biometry", biometry)), [2, 15, 17, 22, 24, 26]);
assert.deepEqual(nums(candidates("Basic Biometry", biometry, 17).later), [22, 24, 26, 28]);
assert.deepEqual(nums(candidates("Basic Biometry", biometry, 17).done), [2]);
/* The Humphrey visual field: its two headings (6, 7) stand beside a step and are not asked. */
const humphrey = stepsOf("Humphrey Visual Field");
assert.deepEqual(nums(askable("Humphrey Visual Field", humphrey)), [1, 3, 4], "13 has no fair question (1b)");
assert.deepEqual(nums(candidates("Humphrey Visual Field", humphrey, 13).done), [1, 3, 6, 7]);
/* What the review of the ledger took out, held by number. Non-contact tonometry: "around three
   readings" (17) is the pressing of 16 again, and the two wipes are not set against each other. */
const nct = stepsOf("Non-Contact Tonometry");
assert.deepEqual(nums(candidates("Non-Contact Tonometry", nct, 16).later), [21, 22, 24]);
assert.deepEqual(candidates("Non-Contact Tonometry", nct, 17), { later: [], done: [], stands: [] });
assert.deepEqual([nums(candidates("Non-Contact Tonometry", nct, 6).later), nums(candidates("Non-Contact Tonometry", nct, 6).done)], [[16, 24], []]);
/* History taking: no question of the interview is itself asked. */
assert.deepEqual(nums(askable("History Taking", stepsOf("History Taking"))), [1, 3, 4, 28, 29]);
/* How many steps of each checklist can be asked, written down so a change to the ledger or
   the snapshot is seen. 146 of 388. */
assert.deepEqual(Object.fromEntries(names.map((n) => [n, askable(n, stepsOf(n)).length])), {
  "Aberrometry Investigation": 8, "Amsler Grid Testing": 6, "Auto Kerato-Refractometry (SOP)": 7, "Basic Biometry": 6, "Cirrus OCT": 6,
  "Cornea Topography": 4, "Distance Vision Testing LogMAR": 9, "Endothelial Cell Count Investigation": 10, "Eye Drop Instillation and Dilation": 10,
  "Flare Cell Measurement Investigation": 9, "History Taking": 5, "Humphrey Visual Field": 3, "I-Care Competency": 4, "Instillation of Eye Drops": 8,
  "Ishihara Colour Vision Testing": 7, "Lens Meter Investigation": 5, "Macula Potential (Acuity Test) Investigation": 9, "Near Vision Testing (SOP)": 8,
  "Non-Contact Tonometry": 10, "Non-Contact Tonometry (SOP)": 7, "PFAER and Fall Risk Assessment": 5,
});
assert.deepEqual(askable("A checklist nobody has read", lens), [], "a checklist the ledger does not have is not asked");

/* A checklist that is no longer the one that was read. I-Care: 6 has 12 and 14 after it;
   12 has 14 after it and 6, 7 and 8 behind. */
const ICARE = ICARE_NAME;
const icare = stepsOf(ICARE);
assert.deepEqual(nums(askable(ICARE, icare)), [6, 8, 9, 14], "12 has one step after it and nothing proves a step behind it (1b)");
assert.deepEqual(nums(candidates(ICARE, icare, 6).later), [12, 14]);
assert.deepEqual([nums(candidates(ICARE, icare, 12).later), nums(candidates(ICARE, icare, 12).done)], [[14], [6, 7, 8]]);
const edit = (steps, number, change) => steps.map((s) => (s.number === number ? { ...s, ...change } : s));
/* A sentence that changed is shown nowhere: not asked, and beside nothing. */
const reworded = edit(icare, 14, { action: "Document the IOP reading and the time onto the EMR." });
assert.deepEqual(nums(askable(ICARE, reworded)), [], "14 is not asked, and 6, 8 and 9 are left with one step after them");
assert.deepEqual([nums(candidates(ICARE, reworded, 12).later), nums(candidates(ICARE, reworded, 12).done)], [[], [6, 7, 8]]);
assert.deepEqual(nums(candidates(ICARE, reworded, 6).later), [12], "what the ledger still says of a step that is no longer asked");
/* A step beside a question is held to its quote like the step asked: 7 stands behind 12. */
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to the patient." }), 12).done), [6, 8], "one word more");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to patient" }), 12).done), [6, 8], "a full stop less");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to patient. Smile." }), 12).done), [6, 8], "the same beginning");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 14, { action: `${icare[13].action} Sign it.` }), 12).later), []);
/* Capitals and spacing are not a change of sentence. */
const respaced = edit(icare, 14, { action: `  ${icare[13].action.toUpperCase().replace(/ /g, "  ")} ` });
assert.deepEqual(nums(askable(ICARE, respaced)), [6, 8, 9, 14]);
/* A step taken out is like one that changed. */
assert.deepEqual(nums(askable(ICARE, icare.filter((s) => s.number !== 14))), []);
/* Words the checklist now has twice are shown nowhere: nobody could tell the two apart. */
const doubled = [...icare, { ...icare[5], number: 15 }];
assert.deepEqual(nums(askable(ICARE, doubled)), [8, 9, 14], "6 is said twice: not asked");
assert.deepEqual(nums(candidates(ICARE, doubled, 9).done), [], "and beside nothing");
assert.deepEqual(nums(candidates(ICARE, doubled, 12).done), [7, 8]);
/* A "not yet" said twice is dropped like a "done" said twice, and capitals do not hide a twin. */
assert.deepEqual(nums(candidates(ICARE, [...icare, { ...icare[13], number: 15 }], 12).later), []);
assert.deepEqual(nums(candidates(ICARE, [...icare, { ...icare[13], number: 15, action: icare[13].action.toUpperCase() }], 12).later), []);
assert.deepEqual(nums(candidates(ICARE, [...icare, { ...icare[6], number: 15, action: `  ${icare[6].action.toLowerCase()}` }], 12).done), [6, 8]);
/* A "not yet" that has moved before the step asked is dropped, and a "done" moved after it. */
const early = [icare[13], ...icare.slice(0, 13)];
assert.deepEqual(nums(candidates(ICARE, early, 12).later), [], "14 now comes first");
assert.deepEqual(nums(askable(ICARE, early)), [], "14 itself has nothing behind it any more, and 6, 8 and 9 have one step after them");
const lateSix = [...icare.filter((s) => s.number !== 6), icare[5]];
assert.deepEqual(nums(candidates(ICARE, lateSix, 12).done), [7, 8], "6 now comes last");
assert.deepEqual(nums(askable(ICARE, lateSix)), [8, 9, 14], "and has nothing after it");
assert.deepEqual(nums(candidates(ICARE, lateSix, 9).done), []);
assert.deepEqual(nums(askable(ICARE, [...icare].reverse())), [], "upside down, nothing the ledger read holds");

/* A ledger of one's own, for the checklists made up below. */
const plain = [
  { number: 1, action: "Check the order", critical: true, category: "documentation" },
  { number: 2, action: "Measure the eye", critical: true, category: "clinical_assessment" },
  { number: 3, action: "Record the reading", critical: false, category: "documentation" },
  { number: 4, action: "Clean the machine", critical: false, category: "infection_control" },
  { number: 5, action: "Send the patient on", critical: false, category: "post_procedure" },
];
const toy = (procedure, steps, asks) => ({ checklists: [{ procedure, words: Object.fromEntries(steps.map((s) => [s.number, s.action])), asks }] });
const TOY = toy("x", plain, [{ step: 2, later: [3, 5], done: [1] }, { step: 1, later: [2, 3], done: [] }, { step: 3, later: [5], done: [] }]);
assert.deepEqual(nums(askable("x", plain, TOY)), [1, 2], "in the checklist's order, and 3 has one step beside it: not asked");
assert.deepEqual(nums(candidates("x", plain, 2, TOY).later), [3, 5]);
/* Whatever order the ledger lists them in, the steps beside come in the checklist's. */
const BACKWARDS = toy("x", plain, [{ step: 3, later: [5, 4], done: [2, 1] }]);
assert.deepEqual([nums(candidates("x", plain, 3, BACKWARDS).later), nums(candidates("x", plain, 3, BACKWARDS).done)], [[4, 5], [1, 2]]);
assert.deepEqual(askable("x", plain), [], "the real ledger has no such checklist");
/* A ledger that sets a step beside itself shows it once, as the step asked. */
const ITSELF = toy("x", plain, [{ step: 2, later: [2, 3, 5], done: [2, 1] }]);
assert.deepEqual([nums(candidates("x", plain, 2, ITSELF).later), nums(candidates("x", plain, 2, ITSELF).done)], [[3, 5], [1]]);
/* A ledger that names a step with no quote shows nothing of it. */
const unquoted = { checklists: [{ ...TOY.checklists[0], words: { 1: "Check the order", 2: "Measure the eye", 3: "Record the reading" } }] };
assert.deepEqual(nums(candidates("x", plain, 2, unquoted).later), [3]);

/* ── 1b · where the student is ── */
/* A stand is a step the screen can name as done (`after`) with the "done" steps it proves:
   both are the ledger's "done" for the step asked, the proved one comes before `after` in the
   checklist, and the ledger reads it as before `after`, from either end (`after` lists it as
   done, or it lists `after` as later). Worked out again here from the file, not asked of the
   engine. */
const shape = (stands) => stands.map((s) => [s.after.number, nums(s.done)]);
let proved = 0;
const kinds = { mixed: 0, later: 0, done: 0, none: 0 };
for (const name of names) {
  const steps = stepsOf(name);
  const entry = entryOf(name);
  const byStep = new Map(entry.asks.map((a) => [a.step, a]));
  const before = (x, y) => Boolean(byStep.get(y)?.done.includes(x) || byStep.get(x)?.later.includes(y));
  for (const ask of entry.asks) {
    const want = ask.done.map((a) => [a, ask.done.filter((d) => d < a && before(d, a))]).filter(([, d]) => d.length > 0);
    assert.deepEqual(shape(candidates(name, steps, ask.step).stands), want, `${name} ${ask.step}: the stands`);
    proved += want.length;
    const kind = ask.later.length > 0 && want.length > 0 ? "mixed" : ask.later.length >= 2 ? "later" : want.some(([, d]) => d.length >= 2) ? "done" : "none";
    kinds[kind] += 1;
    assert.equal(nums(askable(name, steps)).includes(ask.step), kind !== "none", `${name} ${ask.step}: asked if and only if two fair options can stand beside it`);
    if (kind === "none") assert.ok(UNFAIR[name].includes(ask.step));
  }
}
assert.deepEqual(kinds, { mixed: 43, later: 78, done: 25, none: 4 }, "what kind of question each of the 150 can be");
assert.equal(proved, 127, "stands in the whole ledger");
/* Spelled out. The lens meter's "read the power" (8): with the lens placed (6) the machine is
   on (1) and the glasses identified (5). */
assert.deepEqual(shape(candidates("Lens Meter Investigation", lens, 8).stands), [[5, [1]], [6, [1, 5]], [7, [1, 6]]]);
assert.deepEqual(shape(candidates("Lens Meter Investigation", lens, 5).stands), [], "one step behind it: nothing to prove it by");
/* Dilation's drop (12): the order (1) and the identity (3) are behind the allergy check (4);
   nothing in the ledger sets 4 against 5, so neither proves the other. */
assert.deepEqual(shape(candidates("Eye Drop Instillation and Dilation", dilation, 12).stands), [[4, [1, 3]], [5, [1]], [6, [1, 3]]]);
/* The four with no fair question. The visual field's cleaning (13) has nothing read as after
   it, and only one step behind it is proved by another; the other three have one step after
   them and none proved. */
assert.deepEqual(shape(candidates("Humphrey Visual Field", humphrey, 13).stands), [[6, [1]]]);
assert.deepEqual(candidates("Humphrey Visual Field", humphrey, 13).later, []);
assert.deepEqual([nums(candidates(ICARE_NAME, stepsOf(ICARE_NAME), 12).later), candidates(ICARE_NAME, stepsOf(ICARE_NAME), 12).stands], [[14], []]);
assert.deepEqual([nums(candidates("Amsler Grid Testing", stepsOf("Amsler Grid Testing"), 11).later), candidates("Amsler Grid Testing", stepsOf("Amsler Grid Testing"), 11).stands], [[13], []]);
assert.deepEqual([nums(candidates("Cornea Topography", stepsOf("Cornea Topography"), 7).later), candidates("Cornea Topography", stepsOf("Cornea Topography"), 7).stands], [[8], []]);

/* On made-up checklists. Two steps behind the one asked and nothing read between them: no
   stand, and with one step after it the question is not asked. */
const LOOSE = toy("x", plain, [{ step: 3, later: [5], done: [1, 2] }]);
assert.deepEqual(candidates("x", plain, 3, LOOSE).stands, []);
assert.deepEqual(askable("x", plain, LOOSE), []);
/* Read from the far end: 2 lists 1 as done. */
const FROM_DONE = toy("x", plain, [{ step: 3, later: [5], done: [1, 2] }, { step: 2, later: [], done: [1] }]);
assert.deepEqual(shape(candidates("x", plain, 3, FROM_DONE).stands), [[2, [1]]]);
assert.deepEqual(nums(askable("x", plain, FROM_DONE)), [3], "3 is asked now, and 2 (one step beside it) is not: its reading still counts");
/* Read from the near end: 1 lists 2 as later. */
const FROM_LATER = toy("x", plain, [{ step: 3, later: [5], done: [1, 2] }, { step: 1, later: [2], done: [] }]);
assert.deepEqual(shape(candidates("x", plain, 3, FROM_LATER).stands), [[2, [1]]]);
/* The reading is of those two steps: one about 4 proves nothing about 2. */
assert.deepEqual(candidates("x", plain, 3, toy("x", plain, [{ step: 3, later: [5], done: [1, 2] }, { step: 4, later: [], done: [1] }, { step: 1, later: [4], done: [] }])).stands, []);
/* `after` and what it proves are both "done" for the step asked: 2 is read as after 1, and
   is not listed behind 3, so it is not shown with 3 at all. */
assert.deepEqual(candidates("x", plain, 3, toy("x", plain, [{ step: 3, later: [4, 5], done: [1] }, { step: 2, later: [], done: [1] }])).stands, []);
/* A reading stands only while its own sentences do: with 2 reworded, 2 is no stand; with 1
   reworded there is nothing left to prove. */
assert.deepEqual(candidates("x", edit(plain, 2, { action: "Measure both eyes" }), 3, FROM_DONE).stands, []);
assert.deepEqual(candidates("x", edit(plain, 1, { action: "Check the order form" }), 3, FROM_DONE).stands, []);
/* And only in the order it was read: with 2 moved before 1 the ledger's "1 is done at 2" no
   longer holds, and 2 does not prove 1. */
const swapped = [plain[1], plain[0], ...plain.slice(2)];
assert.deepEqual(candidates("x", swapped, 3, FROM_DONE).stands, []);
assert.deepEqual(candidates("x", swapped, 3, FROM_LATER).stands, []);
/* Two proved by one stand make a last step's question; one proved does not. */
const LAST = toy("x", plain, [{ step: 5, later: [], done: [1, 2, 3] }, { step: 3, later: [], done: [1, 2] }]);
assert.deepEqual(shape(candidates("x", plain, 5, LAST).stands), [[3, [1, 2]]]);
assert.deepEqual(nums(askable("x", plain, LAST)), [5]);
const LAST_ONE = toy("x", plain, [{ step: 5, later: [], done: [1, 2, 3] }, { step: 3, later: [], done: [1] }, { step: 2, later: [], done: [1] }]);
assert.deepEqual(shape(candidates("x", plain, 5, LAST_ONE).stands), [[2, [1]], [3, [1]]], "two stands of one are not one stand of two");
assert.deepEqual(askable("x", plain, LAST_ONE), []);

/* ── 2 · the plan ── */
const SEEDS = Array.from({ length: 60 }, (_, i) => seedOf(`day ${i}`));
assert.equal(seedOf("2026-12-24 a"), seedOf("2026-12-24 a"), "a seed is its text's");
assert.equal(seedOf("a"), 0xe40c292c, "FNV-1a, to the bit: a named day stays the day it was");
assert.notEqual(seedOf("2026-12-24 a"), seedOf("2026-12-24 b"));
assert.notEqual(seedOf("2026-12-24 a"), seedOf("2026-12-25 a"));
for (const text of ["", "a", "2026-12-24 a", "é漢"]) assert.ok(Number.isInteger(seedOf(text)) && seedOf(text) >= 0 && seedOf(text) <= 0xffffffff, "a seed is 32 bits");

const byNumber = (patient) => new Map(patient.steps.map((s) => [s.number, s]));
const place = [0, 0, 0];
const met2 = { mixed: 0, later: 0, done: 0 };
const pairs = (n) => (n * (n - 1)) / 2;
const beside = new Map();
const met = new Set();
const visitAsked = (day) => day.visits[0].decisions.map((d) => d.step);
const allowances = new Map();
/* Words as a reader counts them: runs of letters between spaces. */
const count = (text) => (text.match(/\S+/g) ?? []).length;
/* Two checklists have no case yet (the endothelial cell count and the I-Care): a patient is
   made up for each, so every checklist is planned. */
const uncased = names.filter((n) => !real.some((p) => p.procedure === n));
assert.deepEqual(uncased, ["Endothelial Cell Count Investigation", "I-Care Competency"]);
const everyone = [...real, ...uncased.map((n) => ({ id: `none ${n}`, name: "-", procedure: n, minutes: 10, steps: stepsOf(n) }))];
for (const seed of SEEDS) {
  for (const patient of everyone) {
    const day = planDay([patient], seed);
    for (const n of visitAsked(day)) met.add(`${patient.procedure} ${n}`);
    assert.deepEqual(planDay([patient], seed), day, "the same seed plans the same day");
    const [visit] = day.visits;
    const steps = byNumber(patient);
    const can = askable(patient.procedure, patient.steps);
    assert.equal(visit.decisions.length, Math.min(DECISIONS, can.length));
    const asked = visit.decisions.map((d) => d.step);
    assert.deepEqual(asked, [...new Set(asked)].sort((a, b) => a - b), "a patient's questions are different steps, in the checklist's order");
    assert.ok(asked.every((n) => nums(can).includes(n)), `${patient.id}: a step the ledger does not ask`);
    /* Half critical and half not; where one kind runs short the other fills its places. */
    const critical = can.filter((s) => s.critical).length;
    const others = can.length - critical;
    const wantCritical = Math.min(critical, DECISIONS - Math.min(others, DECISIONS / 2));
    assert.equal(asked.filter((n) => steps.get(n).critical).length, wantCritical, `${patient.id}: ${wantCritical} of its ${critical} critical steps are asked`);
    assert.equal(visit.decisions.length, Math.min(DECISIONS, wantCritical + others));
    for (const d of visit.decisions) {
      const step = steps.get(d.step);
      assert.equal(d.options.length, CHOICES);
      assert.deepEqual(d.options.filter((o) => o.why === "next").map((o) => o.step), [d.step], "one option is next, and it is the step asked");
      assert.equal(new Set(d.options.map((o) => o.step)).size, CHOICES, "three different steps");
      assert.equal(new Set(d.options.map((o) => words(steps.get(o.step)))).size, CHOICES, "in three different sentences");
      const { later, done, stands } = candidates(patient.procedure, patient.steps, d.step);
      /* Where the student is: nothing, or a step the ledger reads as done at the step asked,
         and never one of the options. */
      assert.ok(d.after === null || nums(done).includes(d.after), `${patient.id} ${d.step}: \`after\` is not a "done" of the step asked`);
      assert.ok(d.options.every((o) => o.step !== d.after), "the step named as done is not offered");
      const stand = stands.find((s) => s.after.number === d.after);
      for (const o of d.options) {
        if (o.why === "later") assert.ok(nums(later).includes(o.step), "a \"not yet\" option is one the rule allows");
        if (o.why === "done") assert.ok(stand && nums(stand.done).includes(o.step), `${patient.id} ${d.step}: a "done" option that \`after\` does not prove`);
      }
      /* One of each where the ledger can prove a "done", by the last stand there is. Else two
         that come later, with the last of the step's "done" named where it has any. Else (a
         step with nothing read as after it) two proved by the last stand that proves two. */
      const whys = d.options.map((o) => o.why).sort().join(" ");
      let can;
      if (later.length > 0 && stands.length > 0) {
        assert.equal(whys, "done later next", `${patient.id} ${d.step}: both sides can be shown and one is not`);
        assert.equal(d.after, stands.at(-1).after.number, `${patient.id} ${d.step}: the nearest stand is the one named`);
        met2.mixed += 1;
        can = later.length * stand.done.length;
      } else if (later.length >= 2) {
        assert.equal(whys, "later later next");
        assert.equal(d.after, done.length > 0 ? done[done.length - 1].number : null, `${patient.id} ${d.step}: the last step behind is named, where there is one`);
        met2.later += 1;
        can = pairs(later.length);
      } else {
        assert.equal(whys, "done done next");
        assert.equal(d.after, stands.filter((s) => s.done.length >= 2).at(-1).after.number, `${patient.id} ${d.step}: the nearest stand that proves two`);
        met2.done += 1;
        can = pairs(stand.done.length);
      }
      place[d.options.findIndex((o) => o.why === "next")] += 1;
      const key = `${patient.procedure} ${d.step}`;
      if (!beside.has(key)) beside.set(key, { seen: new Set(), can });
      beside.get(key).seen.add(`${d.after} ${d.options.filter((o) => o.why !== "next").map((o) => o.step).sort().join(" ")}`);
      assert.equal(d.share * visit.decisions.length, patient.minutes * 60, "the questions share the patient's minutes evenly, in whole seconds");
      assert.ok(Number.isInteger(d.share));
      /* The allowance is the rule over the words shown: the three options and the step named. */
      const read = [...d.options.map((o) => o.step), ...(d.after === null ? [] : [d.after])].reduce((n, at) => n + count(steps.get(at).action), 0);
      assert.equal(d.allowance, Math.min(120, Math.max(30, 5 * Math.ceil((10 + 0.4 * read) / 5 - 1e-9))), `${patient.id} ${d.step}: ${read} words`);
      allowances.set(d.allowance, (allowances.get(d.allowance) ?? 0) + 1);
    }
  }
}
assert.ok(met2.mixed > 1000 && met2.later > 1000 && met2.done > 500, `all three kinds of question are met (${JSON.stringify(met2)})`);
/* The allowances met, on the real checklists: more than one, and each inside the rule's ends. */
assert.ok(allowances.size >= 5 && Math.min(...allowances.keys()) === 30 && Math.max(...allowances.keys()) <= 120 && [...allowances.keys()].every((a) => a % 5 === 0), `the allowances met: ${JSON.stringify([...allowances].sort((a, b) => a[0] - b[0]))}`);
/* The steps beside the next one are drawn, not the first that fit: a question with more
   than two ways to be set is met in more than one. */
const drawn = [...beside.values()].filter((b) => b.can > 2);
assert.ok(drawn.length > 100 && drawn.filter((b) => b.seen.size > 1).length / drawn.length > 0.95, "the wrong options change from day to day");
/* Every question the ledger allows is met on some day. */
const allAsks = ledger.checklists.flatMap((c) => c.asks.filter((a) => !(UNFAIR[c.procedure] ?? []).includes(a.step)).map((a) => `${c.procedure} ${a.step}`));
assert.equal(allAsks.length, 146);
assert.deepEqual(allAsks.filter((k) => !met.has(k)), [], "a question the ledger allows is never asked");
assert.equal(met.size, allAsks.length);
/* The mix, spelled out. History taking has one critical step: it is always asked, with three
   drawn from the other four. */
const history = bookable.find((p) => p.procedure === "History Taking");
const historyDays = SEEDS.map((seed) => planDay([history], seed).visits[0].decisions.map((d) => d.step));
assert.ok(historyDays.every((d) => d[0] === 1));
assert.equal(new Set(historyDays.map((d) => d.join(" "))).size, 4, "every three of the four");
/* The lens meter has four critical steps and one other: the other is always asked, with
   three of the four. */
const lensCase = bookable.find((p) => p.procedure === "Lens Meter Investigation");
const lensDays = SEEDS.map((seed) => planDay([lensCase], seed).visits[0].decisions.map((d) => d.step));
assert.ok(lensDays.every((d) => d[0] === 1 && d.length === 4));
assert.equal(new Set(lensDays.map((d) => d.join(" "))).size, 4, "every three of the four");
/* Non-contact tonometry has three critical steps and seven others: two and two, so a
   measuring step (12, 15, 16) is asked on some days. */
const nctCase = bookable.find((p) => p.procedure === "Non-Contact Tonometry");
const nctDays = SEEDS.map((seed) => planDay([nctCase], seed).visits[0].decisions.map((d) => d.step));
assert.ok(nctDays.every((d) => d.filter((n) => [3, 6, 21].includes(n)).length === 2));
assert.ok(nctDays.filter((d) => d.some((n) => [12, 15, 16].includes(n))).length > 20);
/* A long checklist that changed after it was read, through the plan itself: with the record
   (24) reworded, no day shows it, as a question or beside one. */
const nctEdited = { ...nctCase, steps: edit(nctCase.steps, 24, { action: "Record the readings." }) };
for (const seed of SEEDS) for (const d of planDay([nctEdited], seed).visits[0].decisions) assert.ok(d.options.every((o) => o.step !== 24) && d.after !== 24);
assert.ok(SEEDS.some((seed) => planDay([nctCase], seed).visits[0].decisions.some((d) => d.options.some((o) => o.step === 24))), "and unchanged it is shown");
/* The right answer is in no habitual place. */
const all = place[0] + place[1] + place[2];
for (const n of place) assert.ok(n / all > 0.3 && n / all < 0.37, `the next step is in each place a third of the time (${place.map((x) => (x / all).toFixed(3))})`);
/* Another seed is another day. */
const sample = bookable.filter((p) => p.minutes === 15).slice(0, 4);
const shapes = new Set(SEEDS.map((seed) => JSON.stringify(planDay(sample, seed).visits.map((v) => v.decisions))));
assert.ok(shapes.size > 55, `sixty seeds plan ${shapes.size} different days of the same four patients`);

/* The bookings: each patient at the minute the one before is due to leave. */
const four = planDay(sample, 7);
assert.equal(four.seed, 7);
assert.equal(four.timed, true);
assert.deepEqual(four.visits.map((v) => v.patient.id), sample.map((p) => p.id), "the patients in the order given");
assert.deepEqual(sample.map((p) => p.minutes), [15, 15, 15, 15]);
assert.deepEqual(four.visits.map((v) => v.booked), [0, 900, 1800, 2700]);
assert.deepEqual(four.visits.flatMap((v) => v.decisions.map((d) => d.share)), Array(16).fill(225));
const untimed = planDay(sample, 7, false);
assert.equal(untimed.timed, false, "a day with no timer");
assert.ok(untimed.visits.every((v) => v.decisions.every((d) => d.allowance === null)), "has no allowance on any question");
assert.deepEqual(untimed.visits.map((v) => v.decisions.map((d) => ({ ...d, allowance: 0 }))), four.visits.map((v) => v.decisions.map((d) => ({ ...d, allowance: 0 }))), "and is otherwise the same day");
assert.deepEqual(planDay([], 7).visits, [], "an empty day is a day");
assert.throws(() => planDay([{ ...sample[0], steps: plain }], 7), (e) => e instanceof RangeError && /nothing to ask/.test(e.message), "a patient with nothing the ledger asks is refused, not seen in silence");
assert.throws(() => planDay([{ ...sample[0], procedure: "A checklist nobody has read" }], 7), (e) => e instanceof RangeError && /nothing to ask/.test(e.message));
assert.throws(() => planDay([{ ...sample[0], steps: [...plain, plain[0]] }], 7), (e) => e instanceof RangeError && /step 1 twice/.test(e.message), "two steps with one number cannot be told apart");
assert.throws(() => planDay([sample[0], sample[1], sample[0]], 7), RangeError, "one patient booked twice in a day");
for (const minutes of [0, -5, 12.5, NaN]) assert.throws(() => planDay([{ ...sample[0], minutes }], 7), RangeError, `a booking of ${minutes} minutes`);
/* The checklist's order is the order its steps come in, whatever their numbers: these go
   40, 10, 30, 20, 50, and the two that can be asked are asked 40 then 10. */
const renumber = { 1: 40, 2: 10, 3: 30, 4: 20, 5: 50 };
const gappedSteps = plain.map((s) => ({ ...s, number: renumber[s.number] }));
const GAPPED = toy("x", gappedSteps, [{ step: 10, later: [30, 50], done: [40] }, { step: 40, later: [10, 30], done: [] }]);
const gapped = planDay([{ id: "gapped", name: "G", procedure: "x", minutes: 10, steps: gappedSteps }], 3, true, GAPPED);
assert.deepEqual(gapped.visits[0].decisions.map((d) => d.step), [40, 10]);
assert.equal(gapped.visits[0].decisions[0].after, null, "nothing is behind the first");
assert.equal(gapped.visits[0].decisions[1].after, 40, "and what is done is what comes before in that order");
/* The last "done" is the last in the checklist's order, not the highest number: behind 30
   are 40 and then 10. */
const GAPPED_TWO = toy("x", gappedSteps, [{ step: 30, later: [20, 50], done: [40, 10] }]);
assert.equal(planDay([{ id: "gapped", name: "G", procedure: "x", minutes: 10, steps: gappedSteps }], 3, true, GAPPED_TWO).visits[0].decisions[0].after, 10);
assert.equal(facing(answer(open(gapped), null, 0)).after, gappedSteps[0], "the question in front gives the step itself");
/* A short checklist is asked as far as it goes: the toy ledger asks two of its steps. */
const short = planDay([{ id: "short", name: "S", procedure: "x", minutes: 10, steps: plain }], 3, true, TOY);
assert.deepEqual(short.visits[0].decisions.map((d) => d.step), [1, 2]);
assert.deepEqual(short.visits[0].decisions.map((d) => d.share), [300, 300]);
assert.deepEqual(short.visits[0].decisions[0].options.map((o) => o.step).sort(), [1, 2, 3], "one side only: both of its steps");
/* 1 is behind 2 and nothing proves it by another step: 1 is named as done, never offered. */
assert.deepEqual(short.visits[0].decisions[1].options.map((o) => [o.step, o.why]).sort(), [[2, "next"], [3, "later"], [5, "later"]]);
assert.deepEqual(short.visits[0].decisions.map((d) => d.after), [null, 1]);
/* A whole checklist with the readings between its steps (FULL, below, has them): on every
   day 3 is asked after 2 with 1 as done and 5 as not yet, and 5 after 3 with 1 and 2 as done. */
const PROVED = toy("x", plain, [{ step: 1, later: [2, 3], done: [] }, { step: 2, later: [3, 5], done: [1] }, { step: 3, later: [5], done: [1, 2] }, { step: 5, later: [], done: [1, 2, 3] }]);
for (const seed of SEEDS) {
  const [, two, three, five] = planDay([{ id: "proved", name: "P", procedure: "x", minutes: 10, steps: plain }], seed, true, PROVED).visits[0].decisions;
  assert.deepEqual([two.after, two.options.map((o) => [o.step, o.why]).sort()], [1, [[2, "next"], [3, "later"], [5, "later"]]]);
  assert.deepEqual([three.after, three.options.map((o) => [o.step, o.why]).sort()], [2, [[1, "done"], [3, "next"], [5, "later"]]]);
  assert.deepEqual(five.options.map((o) => [o.step, o.why]).sort(), [[1, "done"], [2, "done"], [5, "next"]]);
  assert.equal(five.after, 3, "the one stand that proves two");
}
/* Where more than one step can be named it is the nearest. Dilation's drop (12) could
   stand after the allergy check (4), the drops check (5) or the eye check (6): it is 6, and
   each step 6 proves is offered on some day. */
const dilationCase = bookable.find((p) => p.procedure === "Eye Drop Instillation and Dilation");
const drops = new Set(Array.from({ length: 200 }, (_, i) => seedOf(`drop ${i}`)).flatMap((seed) => planDay([dilationCase], seed).visits[0].decisions
  .filter((d) => d.step === 12).map((d) => `${d.after} proves ${d.options.find((o) => o.why === "done").step}`)));
assert.deepEqual([...drops].sort(), ["6 proves 1", "6 proves 3"]);
/* The nearest stand that fits is not always the last step behind. Here 4 is the last "done"
   of 5 and proves nothing, and 3 proves two: 3 is named, and 4 is not shown. */
const NEAR = toy("x", plain, [{ step: 5, later: [], done: [1, 2, 3, 4] }, { step: 3, later: [], done: [1, 2] }]);
for (const seed of SEEDS) {
  const [five] = planDay([{ id: "near", name: "N", procedure: "x", minutes: 10, steps: plain }], seed, true, NEAR).visits[0].decisions;
  assert.deepEqual([five.after, five.options.map((o) => o.step).sort()], [3, [1, 2, 5]]);
}
/* Nor always the last stand: here 4 proves one and 3 proves two, and a question with
   nothing after it needs two. */
const NEAR_ONE = toy("x", plain, [{ step: 5, later: [], done: [1, 2, 3, 4] }, { step: 3, later: [], done: [1, 2] }, { step: 4, later: [], done: [1] }]);
assert.deepEqual(shape(candidates("x", plain, 5, NEAR_ONE).stands), [[3, [1, 2]], [4, [1]]]);
for (const seed of SEEDS) {
  const [five] = planDay([{ id: "near", name: "N", procedure: "x", minutes: 10, steps: plain }], seed, true, NEAR_ONE).visits[0].decisions;
  assert.deepEqual([five.after, five.options.map((o) => o.step).sort()], [3, [1, 2, 5]]);
}
/* A step the ledger lists twice counts once: no option comes twice. */
const TWICE = toy("x", plain, [{ step: 1, later: [3, 3, 5, 5], done: [] }, { step: 5, later: [], done: [1, 1, 2, 2, 3] }, { step: 3, later: [], done: [1, 2, 2] }]);
assert.deepEqual([nums(candidates("x", plain, 1, TWICE).later), nums(candidates("x", plain, 5, TWICE).done), shape(candidates("x", plain, 5, TWICE).stands)], [[3, 5], [1, 2, 3], [[3, [1, 2]]]]);
assert.deepEqual(candidates("x", plain, 1, toy("x", plain, [{ step: 1, later: [3, 3], done: [] }])).later.length, 1);
assert.deepEqual(askable("x", plain, toy("x", plain, [{ step: 1, later: [3, 3], done: [] }])), [], "one step after it, said twice, is one");

assert.throws(() => planDay([{ id: "short", name: "S", procedure: "x", minutes: 10, steps: plain }], 3), RangeError, "without that ledger there is nothing to ask");
for (let n = 1; n <= DECISIONS; n += 1) for (const p of real) assert.ok(Number.isInteger((p.minutes * 60) / n), "any number of questions shares whole seconds");

/* ── 3 and 4 · the clock, the queue and the score ── */
/* The allowance: ten seconds to decide and 0.4 s a word, up to the next five, from 30 to 120. */
for (const [n, seconds] of [[0, 30], [50, 30], [51, 35], [62, 35], [63, 40], [75, 40], [76, 45], [131, 65], [166, 80], [274, 120], [275, 120], [276, 120], [5000, 120]]) assert.equal(allowanceFor(n), seconds, `${n} words`);
for (const bad of [-1, 1.5, NaN, Infinity]) assert.throws(() => allowanceFor(bad), RangeError, `${bad} words`);
/* The words are the three options' and the step named's, counted between spaces. Step 1 has
   forty (and stray spaces at both ends), step 5 twenty-nine, the rest three: the first
   question shows 1, 2 and 3 (46 words: 30 s) and the second 2, 3 and 5 with 1 named (75
   words: 40 s to the word; 35 without it would be 30 s, and one stray space counted as a word
   45 s). */
const wordy = plain.map((s) => (s.number === 1 ? { ...s, action: `  ${Array(40).fill("word").join("   ")} ` } : s.number === 5 ? { ...s, action: Array(29).fill("word").join(" ") } : s));
const wordyDay = planDay([{ id: "wordy", name: "W", procedure: "x", minutes: 10, steps: wordy }], 3, true, toy("x", wordy, TOY.checklists[0].asks));
assert.deepEqual(wordyDay.visits[0].decisions.map((d) => [d.step, d.after, d.allowance]), [[1, null, 30], [2, 1, 40]]);
/* A tab and a line break part words as a space does, and a sentence of nothing has none:
   step 1 is forty words on tabs and lines, step 5 is blank, and the count is 40 + 3 + 3 + 0. */
const odd = plain.map((s) => (s.number === 1 ? { ...s, action: Array(40).fill("word").join("\t\n") } : s.number === 5 ? { ...s, action: " " } : s));
assert.deepEqual(planDay([{ id: "odd", name: "O", procedure: "x", minutes: 10, steps: odd }], 3, true, toy("x", odd, TOY.checklists[0].asks)).visits[0].decisions.map((d) => d.allowance), [30, 30]);
const oddMore = odd.map((s) => (s.number === 3 ? { ...s, action: Array(32).fill("word").join(" ") } : s));
assert.deepEqual(planDay([{ id: "odd", name: "O", procedure: "x", minutes: 10, steps: oddMore }], 3, true, toy("x", oddMore, TOY.checklists[0].asks)).visits[0].decisions.map((d) => d.allowance), [40, 40], "75 words each (40 + 3 + 32, and 3 + 32 + 0 with the 40 named): 40 s to the word, and the second 45 s were the blank step one word");
/* Through the plan to the far end: no real question has more than 166 words (80 s). With a
   step of 300, the second question is allowed 120 s and no more. */
const vast = plain.map((s) => (s.number === 1 ? { ...s, action: Array(300).fill("word").join(" ") } : s));
assert.deepEqual(planDay([{ id: "vast", name: "V", procedure: "x", minutes: 10, steps: vast }], 3, true, toy("x", vast, TOY.checklists[0].asks)).visits[0].decisions.map((d) => d.allowance), [120, 120]);
const long = plain.map((s) => (s.number === 1 ? { ...s, action: Array(200).fill("word").join(" ") } : s));
assert.deepEqual(planDay([{ id: "long", name: "L", procedure: "x", minutes: 10, steps: long }], 3, true, toy("x", long, TOY.checklists[0].asks)).visits[0].decisions.map((d) => d.allowance), [95, 95], "206 words and 209: 95 s each, past anything a real question has");
const right = (state) => facing(state).decision.step;
const wrong = (state) => facing(state).decision.options.find((o) => o.why !== "next").step;
const play = (day, pick) => {
  let state = open(day);
  for (let i = 0; facing(state); i += 1) state = pick(state, i);
  return state;
};

/* A perfect day ends on time and nobody waits. */
const start = open(four);
assert.equal(clock(start), 0);
assert.deepEqual(waiting(start), []);
assert.deepEqual(summary(start), { finished: false, asked: 0, right: 0, wrong: 0, unsure: 0, slow: 0, safe: 0, over: 0, lost: { wrong: 0, unsure: 0, slow: 0 }, patients: [], misses: [] });
const first = facing(start);
assert.equal(first.visit, 0);
assert.equal(first.index, 0);
assert.equal(first.patient, sample[0]);
assert.equal(first.decision, four.visits[0].decisions[0]);
assert.equal(first.after, first.decision.after === null ? null : sample[0].steps.find((s) => s.number === first.decision.after), "the step named as done, as the checklist has it");
assert.ok(!("done" in first), "and not the list of every step before: a screen that printed it would give the \"done\" option away");
const perfect = play(four, (s) => answer(s, right(s), 5));
assert.equal(facing(perfect), null);
assert.equal(clock(perfect), 3600, "four patients of fifteen minutes: an hour");
const done = summary(perfect);
assert.equal(done.finished, true);
assert.equal(done.asked, 16);
assert.equal(done.right, 16);
assert.equal(done.safe, 4);
assert.equal(done.over, 0);
assert.deepEqual([done.wrong, done.unsure, done.slow, done.lost], [0, 0, 0, { wrong: 0, unsure: 0, slow: 0 }]);
assert.deepEqual(done.misses, []);
assert.deepEqual(done.patients.map((p) => [p.patient.id, p.asked, p.right, p.safe, p.took, p.waited, p.missedCritical.length]),
  sample.map((p) => [p.id, 4, 4, true, 900, 0, 0]));
assert.deepEqual(waiting(perfect), []);

/* One wrong answer costs its step again, and everyone behind waits that long. */
const slip = play(four, (s, i) => answer(s, i === 1 ? wrong(s) : right(s), 5));
assert.equal(clock(slip), 3825);
const slipped = summary(slip);
assert.equal(slipped.right, 15);
assert.equal(slipped.over, 225);
assert.deepEqual([slipped.wrong, slipped.unsure, slipped.slow, slipped.lost], [1, 0, 0, { wrong: 225, unsure: 0, slow: 0 }]);
assert.deepEqual(slipped.patients.map((p) => [p.right, p.took, p.waited]), [[3, 1125, 0], [4, 900, 225], [4, 900, 225], [4, 900, 225]]);
assert.equal(slipped.misses.length, 1);
const miss = slipped.misses[0];
assert.equal(miss.patient, sample[0]);
assert.equal(miss.step.number, four.visits[0].decisions[1].step);
assert.equal(miss.chosen.number, four.visits[0].decisions[1].options.find((o) => o.why !== "next").step);
assert.equal(miss.why, four.visits[0].decisions[1].options.find((o) => o.why !== "next").why, "a miss says whether the step chosen was done already or not yet due");
assert.equal(miss.after?.number ?? null, four.visits[0].decisions[1].after, "and which step the screen had named as done");
/* On every question of the four patients, and some name a step that is not the first. */
const missAfters = new Set();
four.visits.flatMap((v) => v.decisions).forEach((d, at) => {
  const [m] = summary(play(four, (st, i) => answer(st, i === at ? null : right(st), 5))).misses;
  assert.equal(m.after?.number ?? null, d.after);
  if (m.after) { assert.equal(m.after, m.patient.steps.find((x) => x.number === d.after)); missAfters.add(m.patient.steps.indexOf(m.after)); }
});
assert.ok([...missAfters].some((i) => i > 0), "a step named that is not the checklist's first");

/* A slow answer costs the same and is no miss. The question's allowance is in time; past it
   is slow. */
const allowed = four.visits.flatMap((v) => v.decisions.map((d) => d.allowance));
const edge = play(four, (s, i) => answer(s, right(s), i === 0 ? allowed[0] : 5));
assert.equal(clock(edge), 3600, "the allowance to the second is in time");
assert.equal(summary(edge).slow, 0);
const slow = play(four, (s, i) => answer(s, right(s), i === 0 ? allowed[0] + 0.5 : 5));
assert.equal(clock(slow), 3825);
assert.equal(summary(slow).right, 16);
assert.deepEqual(summary(slow).misses, []);
assert.deepEqual([summary(slow).wrong, summary(slow).unsure, summary(slow).slow, summary(slow).lost], [0, 0, 1, { wrong: 0, unsure: 0, slow: 225 }]);
assert.deepEqual(summary(slow).patients.map((p) => p.waited), [0, 225, 225, 225]);
/* Wrong and slow is both, and each is counted where it was lost. */
const both = play(four, (s, i) => answer(s, i === 0 ? wrong(s) : right(s), i === 0 ? allowed[0] + 1 : 5));
assert.equal(clock(both), 3600 + 450);
assert.deepEqual([summary(both).wrong, summary(both).slow, summary(both).lost, summary(both).over], [1, 1, { wrong: 225, unsure: 0, slow: 225 }, 450]);
/* The allowance is each question's own: every answer given a second past the shortest
   allowance of the day, and the slow ones are the questions that allow no more than that. An
   answer in no time at all is an answer. */
assert.ok(new Set(allowed).size > 1, `the day's questions have different allowances (${allowed})`);
const least = Math.min(...allowed);
const shortest = allowed.filter((a) => a === least).length;
assert.ok(shortest < 16);
const pressed = play(four, (s) => answer(s, right(s), least + 1));
assert.equal(summary(pressed).slow, shortest);
assert.equal(clock(pressed), 3600 + 225 * shortest);
assert.equal(clock(play(four, (s) => answer(s, right(s), 0))), 3600);
/* With no timer nothing is slow. */
assert.equal(clock(play(untimed, (s) => answer(s, right(s), 100000))), 3600);
assert.equal(summary(play(untimed, (s) => answer(s, right(s), 100000))).slow, 0);
for (const bad of [-1, NaN, Infinity]) assert.throws(() => answer(open(untimed), right(open(untimed)), bad), RangeError, `${bad} seconds, timer or none`);
/* "Not sure" is a miss with nothing chosen. It moves the clock as a wrong answer does, and
   the summary counts it apart from one. */
const unsure = play(four, (s, i) => answer(s, i === 0 ? null : right(s), 5));
assert.equal(clock(unsure), 3825);
assert.equal(summary(unsure).misses.length, 1);
assert.equal(summary(unsure).misses[0].chosen, null);
assert.equal(summary(unsure).misses[0].why, "not-sure");
assert.deepEqual([summary(unsure).right, summary(unsure).wrong, summary(unsure).unsure, summary(unsure).lost], [15, 0, 1, { wrong: 0, unsure: 225, slow: 0 }]);
assert.deepEqual(summary(unsure).patients.map((p) => p.unsure), [1, 0, 0, 0]);
assert.deepEqual(summary(slip).patients.map((p) => p.unsure), [0, 0, 0, 0], "a wrong answer is not one");
/* Slow as well, it is both. */
assert.deepEqual(summary(play(four, (s, i) => answer(s, i === 0 ? null : right(s), i === 0 ? allowed[0] + 1 : 5))).lost, { wrong: 0, unsure: 225, slow: 225 });

/* The waiting room: a booked patient whose time has come and who is not in the chair. All of
   the first patient's four wrong: 450 seconds an answer, and the second is due at 900. */
let room = open(four);
room = answer(room, wrong(room), 5);
assert.equal(clock(room), 450);
assert.deepEqual(waiting(room), []);
room = answer(room, wrong(room), 5);
assert.deepEqual(waiting(room).map((w) => [w.patient.id, w.since]), [[sample[1].id, 0]], "due at this very second: in the room");
room = answer(room, wrong(room), 5);
assert.deepEqual(waiting(room).map((w) => [w.patient.id, w.since]), [[sample[1].id, 450]]);
room = answer(room, wrong(room), 5);
assert.equal(clock(room), 1800);
assert.equal(facing(room).visit, 1, "the second patient is in the chair");
assert.deepEqual(waiting(room).map((w) => [w.patient.id, w.since]), [[sample[2].id, 0]], "and no longer in the room; the third is due");
assert.deepEqual(summary(room).patients.map((p) => [p.asked, p.right, p.took]), [[4, 0, 1800]], "a patient not yet answered for is not in the summary");
assert.equal(summary(room).finished, false);
assert.equal(summary(room).over, 0, "a day is over time only once it has ended");
/* Even with the clock already past the last booking's end: fifteen answers wrong and slow
   (121 seconds is past any allowance). */
let late = open(four);
for (let i = 0; i < 15; i += 1) late = answer(late, wrong(late), 121);
assert.ok(clock(late) > 3600 && facing(late) !== null);
assert.equal(summary(late).over, 0);
assert.equal(summary(answer(late, right(late), 5)).over, 15 * 675 + 225 - 3600);
/* A miss names its own patient: the third's, here. */
const third = summary(play(four, (s, i) => answer(s, i === 9 ? wrong(s) : right(s), 5)));
assert.equal(third.misses[0].patient, sample[2]);
assert.deepEqual(third.patients.map((p) => p.right), [4, 4, 3, 4]);

/* A critical step missed is a wrong choice at one: that patient is not safe. A missed other
   step is only a miss, and so is "not sure" at a critical step: asking risks nobody. */
const mixed = bookable.find((p) => { const c = askable(p.procedure, p.steps).filter((s) => s.critical).length; return c > 0 && c < DECISIONS; });
assert.ok(mixed, "a case whose questions are critical and not");
const mixedDay = planDay([mixed], 11);
const stepOf = byNumber(mixed);
const criticalAt = mixedDay.visits[0].decisions.findIndex((d) => stepOf.get(d.step).critical);
const plainAt = mixedDay.visits[0].decisions.findIndex((d) => !stepOf.get(d.step).critical);
assert.ok(criticalAt >= 0 && plainAt >= 0);
const plainMiss = summary(play(mixedDay, (s, i) => answer(s, i === plainAt ? wrong(s) : right(s), 5)));
assert.deepEqual([plainMiss.safe, plainMiss.patients[0].safe, plainMiss.patients[0].missedCritical.length, plainMiss.misses.length], [1, true, 0, 1]);
const criticalWrong = summary(play(mixedDay, (s, i) => answer(s, i === criticalAt ? wrong(s) : right(s), 5)));
assert.deepEqual([criticalWrong.safe, criticalWrong.patients[0].safe, nums(criticalWrong.patients[0].missedCritical)], [0, false, [mixedDay.visits[0].decisions[criticalAt].step]]);
const criticalUnsure = summary(play(mixedDay, (s, i) => answer(s, i === criticalAt ? null : right(s), 5)));
assert.deepEqual([criticalUnsure.safe, criticalUnsure.patients[0].safe, criticalUnsure.patients[0].missedCritical, criticalUnsure.patients[0].unsure], [1, true, [], 1]);
assert.deepEqual(criticalUnsure.misses.map((m) => [m.step.number, m.step.critical, m.why]), [[mixedDay.visits[0].decisions[criticalAt].step, true, "not-sure"]], "it is still listed, as what it was");
assert.equal(clock(play(mixedDay, (s, i) => answer(s, i === criticalAt ? null : right(s), 5))), clock(play(mixedDay, (s, i) => answer(s, i === criticalAt ? wrong(s) : right(s), 5))), "and it costs the clock what the wrong choice costs");
/* Slow at a critical step, and right: nothing is missed. */
assert.deepEqual(summary(play(mixedDay, (s, i) => answer(s, right(s), i === criticalAt ? 500 : 5))).patients[0].missedCritical, []);

/* What cannot be answered. */
assert.throws(() => answer(start, 999, 5), RangeError, "a step that is not one of the options");
for (const bad of [-1, NaN, Infinity]) assert.throws(() => answer(start, right(start), bad), RangeError, `${bad} seconds`);
assert.equal(answer(perfect, 1, 5), perfect, "a press after the last answer changes nothing");
assert.equal(answer(perfect, 999, NaN), perfect, "whatever the press was");
/* An answer makes a new state and leaves the old one as it was. */
const before = JSON.stringify(start);
const after = answer(start, right(start), 5);
assert.notEqual(after, start);
assert.equal(JSON.stringify(start), before);
assert.equal(after.day, start.day, "the plan is the same plan");

/* Any play of any day keeps the books: random answers, random seconds, every seed. */
let roll = 1;
let namedInPlay = 0;
const rand = () => { roll = (Math.imul(roll, 1103515245) + 12345) >>> 0; return roll / 4294967296; };
for (const seed of SEEDS) {
  const patients = pickPatients(bookable, seed);
  const day = planDay(patients, seed, seed % 3 !== 0);
  let state = open(day);
  let cost = 0, answered = 0, rights = 0, unsures = 0, slows = 0;
  const lost = { wrong: 0, unsure: 0, slow: 0 };
  const criticalWrongs = new Map();
  while (facing(state)) {
    const f = facing(state);
    assert.ok(clock(state) >= day.visits[f.visit].booked, "nobody is called before their booking");
    assert.equal(f.after, f.decision.after === null ? null : f.patient.steps.find((x) => x.number === f.decision.after), "the step named is the patient's own");
    if (f.after) namedInPlay += 1;
    const r = rand();
    const chosen = r < 0.1 ? null : r < 0.6 ? f.decision.step : f.decision.options[Math.floor(rand() * CHOICES)].step;
    const seconds = rand() * 90;
    const isRight = chosen === f.decision.step;
    assert.equal(f.decision.allowance === null, !day.timed);
    const isSlow = day.timed && seconds > f.decision.allowance;
    cost += f.decision.share * (1 + (isRight ? 0 : 1) + (isSlow ? 1 : 0));
    answered += 1;
    rights += isRight ? 1 : 0;
    unsures += chosen === null ? 1 : 0;
    slows += isSlow ? 1 : 0;
    if (isSlow) lost.slow += f.decision.share;
    if (chosen === null) lost.unsure += f.decision.share;
    else if (!isRight) lost.wrong += f.decision.share;
    if (chosen !== null && !isRight && f.patient.steps.find((x) => x.number === f.decision.step).critical) criticalWrongs.set(f.patient.id, [...(criticalWrongs.get(f.patient.id) ?? []), f.decision.step]);
    state = answer(state, chosen, seconds);
    assert.equal(clock(state), cost, "the clock is the sum of what the answers cost");
    for (const w of waiting(state)) assert.ok(w.since >= 0);
    const sum = summary(state);
    assert.equal(sum.asked, answered);
    assert.equal(sum.right, rights);
    assert.equal(sum.misses.length, answered - rights);
    assert.deepEqual([sum.unsure, sum.wrong, sum.slow], [unsures, answered - rights - unsures, slows], "every answer is right, wrong or not sure, and slow or not");
    assert.deepEqual(sum.lost, lost);
    assert.equal(sum.lost.wrong + sum.lost.unsure + sum.lost.slow, cost - day.visits.flatMap((v) => v.decisions).slice(0, answered).reduce((n, d) => n + d.share, 0), "what was lost is what the clock is ahead of a perfect day");
    assert.equal(sum.patients.reduce((n, p) => n + p.unsure, 0), unsures);
    assert.equal(sum.misses.filter((m) => m.why === "not-sure").length, unsures);
    assert.equal(sum.patients.reduce((n, p) => n + p.took, 0), cost, "the patients' times add up to the clock");
    assert.equal(sum.safe, sum.patients.filter((p) => p.safe).length);
    for (const p of sum.patients) {
      assert.ok(p.waited >= 0);
      assert.equal(p.safe, p.missedCritical.length === 0);
      assert.ok(p.missedCritical.every((s) => s.critical));
      assert.deepEqual(nums(p.missedCritical), criticalWrongs.get(p.patient.id) ?? [], "the critical steps missed are the wrong choices at one, and no \"not sure\"");
    }
    for (const m of sum.misses) assert.ok(m.chosen === null ? m.why === "not-sure" : ["later", "done"].includes(m.why));
  }
  const end = summary(state);
  assert.equal(end.finished, true);
  assert.equal(end.asked, day.visits.reduce((n, v) => n + v.decisions.length, 0));
  assert.equal(end.over, clock(state) - patients.reduce((n, p) => n + p.minutes * 60, 0));
  assert.ok(end.over >= 0);
  assert.equal(end.over, end.lost.wrong + end.lost.unsure + end.lost.slow, "the minutes over, split by cause");
  /* A patient waits exactly as long as the ones before ran over. */
  let late = 0;
  end.patients.forEach((p, i) => {
    assert.equal(p.waited, late, `patient ${i} waits what the patients before lost`);
    late += p.took - p.patient.minutes * 60;
  });
}

assert.ok(namedInPlay > 300, `questions that name a step were met in play (${namedInPlay})`);

/* ── 5 · the day's patients ── */
for (const role of ["OA", "OT", "PSA"]) {
  const pool = real.filter((p) => p.id.startsWith(`case_${role.toLowerCase()}_`));
  const kinds = new Set(pool.map((p) => p.procedure)).size;
  assert.ok(kinds >= PATIENTS, `${role}: ${kinds} procedures among ${pool.length} cases`);
  const days = new Set();
  for (const seed of SEEDS) {
    const picked = pickPatients(pool, seed);
    assert.deepEqual(pickPatients(pool, seed), picked, "the same seed picks the same patients");
    assert.deepEqual(pickPatients([...pool].reverse(), seed), picked, "whatever order the cases come in");
    assert.equal(picked.length, PATIENTS);
    assert.equal(new Set(picked.map((p) => p.id)).size, PATIENTS, "nobody is booked twice");
    assert.equal(new Set(picked.map((p) => p.procedure)).size, PATIENTS, "four different procedures where there are four");
    assert.ok(picked.every((p) => pool.includes(p)));
    days.add(picked.map((p) => p.id).join(" "));
  }
  assert.ok(days.size > 50, `${role}: sixty seeds book ${days.size} different days`);
}
/* Fewer procedures than patients: every procedure once, then others of the same. */
const twoKinds = real.filter((p) => ["Non-Contact Tonometry", "History Taking"].includes(p.procedure));
for (const seed of SEEDS) {
  const picked = pickPatients(twoKinds, seed);
  assert.equal(picked.length, PATIENTS);
  assert.equal(new Set(picked.map((p) => p.id)).size, PATIENTS);
  assert.deepEqual([...new Set(picked.slice(0, 2).map((p) => p.procedure))].sort(), ["History Taking", "Non-Contact Tonometry"], "the two procedures there are come first, one each");
}
/* A patient with fewer questions than a patient's full number is never booked, nor one whose
   checklist the ledger does not have. */
const thin = { id: "thin", name: "T", procedure: "x", minutes: 10, steps: plain };
const WITH_TOY = { checklists: [...ledger.checklists, ...TOY.checklists] };
assert.equal(askable("x", plain, WITH_TOY).length, 2);
for (const seed of SEEDS) assert.ok(!pickPatients([thin, ...twoKinds], seed, PATIENTS, WITH_TOY).includes(thin));
for (const seed of SEEDS) assert.ok(!pickPatients([thin, ...twoKinds], seed).includes(thin));
/* The ledger handed in is the one that decides: with four questions for the made-up
   checklist its patient is booked, and never by the real ledger. */
const FULL = toy("x", plain, [{ step: 1, later: [2, 3], done: [] }, { step: 2, later: [3, 5], done: [1] }, { step: 3, later: [5], done: [1, 2] }, { step: 5, later: [], done: [1, 2, 3] }]);
assert.deepEqual(pickPatients([thin], 1, PATIENTS, FULL), [thin]);
assert.deepEqual(pickPatients([thin], 1), []);
assert.equal(pickPatients(real, 1, 100).length, 68, "the two visual fields are not booked: three fair questions (1b)");
assert.ok(pickPatients(real, 1, 100).every((p) => bookable.includes(p)));
assert.deepEqual(pickPatients([thin], 1), []);
assert.deepEqual(pickPatients(real.slice(0, 2), 1).length, 2, "fewer cases than a day: all of them");
assert.equal(pickPatients(real, 5, 6).length, 6, "a longer day when asked for");

/* ── 2b · what a patient has been shown ── */
/* On made-up checklists first. Seven steps; 1 is asked beside 5 and 6, and they are then
   shown. 2 has 3, 5, 6 and 7 after it: the two not shown (3 and 7) stand beside it on every
   day. 3 has only 5 and 6, both shown: it is still asked, beside them. */
const seven = [1, 2, 3, 4, 5, 6, 7].map((number) => ({ number, action: `Do the thing numbered ${number}`, critical: false, category: "procedure" }));
const shownTo = { id: "shown", name: "S", procedure: "x", minutes: 10, steps: seven };
const stepsShown = (d) => d.options.map((o) => o.step).sort((x, y) => x - y);
const FRESH = toy("x", seven, [{ step: 1, later: [5, 6], done: [] }, { step: 2, later: [3, 5, 6, 7], done: [] }, { step: 3, later: [5, 6], done: [] }]);
for (const seed of SEEDS) {
  const [first, second, third] = planDay([shownTo], seed, true, FRESH).visits[0].decisions;
  assert.deepEqual(stepsShown(first), [1, 5, 6]);
  assert.deepEqual(stepsShown(second), [2, 3, 7], "the two not shown stand beside it, never 5 or 6");
  assert.deepEqual(stepsShown(third), [3, 5, 6], "nothing fresh is left: it is asked beside what was shown");
}
/* One fresh step and two shown: the fresh one always, and either of the others. */
const ONE_FRESH = toy("x", seven, [{ step: 1, later: [5, 6], done: [] }, { step: 2, later: [5, 6, 7], done: [] }]);
const mates = new Set();
for (const seed of SEEDS) {
  const second = stepsShown(planDay([shownTo], seed, true, ONE_FRESH).visits[0].decisions[1]);
  assert.ok(second.includes(7), "the one step not shown is taken");
  mates.add(second.find((n) => n === 5 || n === 6));
}
assert.deepEqual([...mates].sort(), [5, 6], "and what was shown is drawn, not taken in order");
/* The step named as done has been shown too. 3 is asked with 1 named (nothing is proved done
   before 1, so both options are "not yet"). 5 is then asked with 4 named, which proves 1 and
   2 done: 1 has been shown, so 2 is the "done" option on every day. */
const NAMED = toy("x", seven, [{ step: 3, later: [6, 7], done: [1] }, { step: 4, later: [], done: [1, 2] }, { step: 5, later: [6, 7], done: [1, 2, 4] }]);
assert.deepEqual(nums(askable("x", seven, NAMED)), [3, 5]);
for (const seed of SEEDS) {
  const [first, second] = planDay([shownTo], seed, true, NAMED).visits[0].decisions;
  assert.equal(first.after, 1);
  assert.ok(first.options.every((o) => o.step !== 1), "1 is named and is not an option");
  assert.equal(second.after, 4);
  assert.deepEqual(second.options.filter((o) => o.why === "done").map((o) => o.step), [2], "1 was named as done, so 2 is the fresh one");
}
/* A "done" option that has been shown is still offered where the stand proves no other. */
const NAMED_ONE = toy("x", seven, [{ step: 3, later: [6, 7], done: [1] }, { step: 4, later: [], done: [1] }, { step: 5, later: [6, 7], done: [1, 4] }]);
for (const seed of SEEDS) assert.deepEqual(planDay([shownTo], seed, true, NAMED_ONE).visits[0].decisions[1].options.filter((o) => o.why === "done").map((o) => o.step), [1]);
/* What one patient was shown is nothing to the next: two patients on one checklist are each
   asked 2 beside 3 and 7. */
for (const seed of SEEDS) {
  for (const v of planDay([shownTo, { ...shownTo, id: "shown too" }], seed, true, FRESH).visits) assert.deepEqual(stepsShown(v.decisions[1]), [2, 3, 7]);
}

/* On the real days. The rule itself, for every question: a wrong option that has been shown
   means every step of its kind the ledger allows there has been shown, or stands beside it. */
const DAYS = 2000;
const blank = () => ({ later: 0, shown: 0, shownRight: 0, fresh: 0, freshRight: 0, same: 0, oneShown: [0, 0], oneFresh: [0, 0], allShown: 0 });
/* Counted for all later questions together (0), and for the second, third and fourth. */
const tallies = [blank(), blank(), blank(), blank()];
const offered = new Set();
for (let d = 0; d < DAYS; d += 1) {
  const seed = seedOf(`shown ${d}`);
  const day = planDay(pickPatients(real, seed), seed);
  for (const { patient, decisions } of day.visits) {
    const shown = new Set();
    decisions.forEach((q, k) => {
      const can = candidates(patient.procedure, patient.steps, q.step);
      const stand = can.stands.find((s) => s.after.number === q.after);
      for (const why of ["later", "done"]) {
        const picked = q.options.filter((o) => o.why === why).map((o) => o.step);
        for (const n of picked) offered.add(`${patient.procedure} ${q.step} ${why} ${n}`);
        if (picked.length === 0) continue;
        const pool = nums(why === "later" ? can.later : stand.done);
        assert.ok(picked.every((n) => pool.includes(n)));
        const left = pool.filter((n) => !shown.has(n) && !picked.includes(n));
        assert.ok(left.length === 0 || picked.every((n) => !shown.has(n)), `${patient.id}, step ${q.step}: a "${why}" option already shown (${picked}) while ${left} had not been`);
      }
      if (k > 0) {
        const flags = q.options.map((o) => shown.has(o.step));
        const n = flags.filter(Boolean).length;
        const rightShown = shown.has(q.step);
        for (const tally of [tallies[0], tallies[k]]) {
          tally.later += 1;
          tally.shown += n;
          tally.fresh += CHOICES - n;
          if (rightShown) tally.shownRight += 1; else tally.freshRight += 1;
          if (n === 0 || n === CHOICES) tally.same += 1;
          if (n === CHOICES) tally.allShown += 1;
          if (n === 1) tally.oneShown[rightShown ? 0 : 1] += 1;
          if (n === 2) tally.oneFresh[rightShown ? 1 : 0] += 1;
        }
      }
      for (const o of q.options) shown.add(o.step);
      if (q.after !== null) shown.add(q.after);
    });
  }
}
const tally = tallies[0];
/* All later questions together: a shown option and a fresh one are right about as often,
   within five points. Under a plain draw they were 24% and 47% (a fresh option was the answer
   twice as often). */
const pShown = tally.shownRight / tally.shown;
const pFresh = tally.freshRight / tally.fresh;
assert.ok(Math.abs(pShown - pFresh) < 0.05, `an option already shown is right ${(100 * pShown).toFixed(1)}% of the time, one not shown ${(100 * pFresh).toFixed(1)}%`);
/* The best anyone can do who knows only which options were shown: with all three alike, a
   guess; with one unlike the others, whichever of "the odd one" and "one of the pair" is
   right more often there. Chance is one in three. Without the question's place the plain
   draw gave 46.1% and this gives under 37.3%. */
const bestOf = (t) => t.same / CHOICES + Math.max(t.oneShown[0], t.oneShown[1] / 2) + Math.max(t.oneFresh[0], t.oneFresh[1] / 2);
const best = bestOf(tally) / tally.later;
assert.ok(best < 1 / 3 + 0.04, `choosing by "shown" alone is right ${(100 * best).toFixed(1)}% of the time`);
/* A student knows which question of a patient's four this is, and by that the tell is still
   there: the second question favours the fresh option and the fourth the shown one. Held as
   it is, under the plain draw's 46.3%, so that a change which makes it worse is seen. */
const byPlace = (bestOf(tallies[1]) + bestOf(tallies[2]) + bestOf(tallies[3])) / tally.later;
assert.ok(byPlace < 0.42, `choosing by "shown" and the question's place is right ${(100 * byPlace).toFixed(1)}% of the time`);
assert.ok(byPlace > best, "the question's place tells more than nothing: if this fails, say so above and tighten the bound");
/* The cost: questions whose three options have all been shown are a few more than under a
   plain draw (26%), because fresh steps are spent sooner. Capped here. */
assert.ok(tally.allShown / tally.later < 0.33, `${(100 * tally.allShown / tally.later).toFixed(1)}% of later questions show three options already shown`);
/* Every step the ledger sets after a bookable step is offered there on some day. Of the 481
   options a plain draw offers, two are never offered now: the fall-risk assessment's category
   (23) is never asked beside "done" 2 or 16. Of its checklist's five questions 3 is the one
   that is not a critical step, so it is always asked, with 2 named as done. 16 has been
   shown by then as well: where 2 and 3 are both asked they show 16, 22, 23 and 25 between
   them (the second takes what the first did not), and where 2 is not, 22 is asked with 16
   named. 21 is shown nowhere before 23. Each of the two is still offered as "done" elsewhere
   (beside 25). The count is these days' own: a change to the ledger or the cases moves it,
   and is a reason to look again. */
for (const p of bookable.filter((x, i) => bookable.findIndex((y) => y.procedure === x.procedure) === i)) {
  for (const s of askable(p.procedure, p.steps)) {
    for (const l of candidates(p.procedure, p.steps, s.number).later) assert.ok(offered.has(`${p.procedure} ${s.number} later ${l.number}`), `${p.procedure}: ${l.number} is never offered beside ${s.number}`);
  }
}
const FALLS = "PFAER and Fall Risk Assessment";
assert.equal(offered.size, 479, "the options offered over 2,000 days: the plain draw's 481 but two");
for (const n of [2, 16]) {
  assert.ok(!offered.has(`${FALLS} 23 done ${n}`));
  assert.ok(offered.has(`${FALLS} 25 done ${n}`), `${n} is offered as done elsewhere`);
}
assert.ok(offered.has(`${FALLS} 22 done 2`) && offered.has(`${FALLS} 23 done 21`));

/* One patient's plan written out, so that a change to the dice (one roll more or fewer) is
   seen even where every rule still holds. */
assert.equal("null>16l 24l 1n | null>24l 6n 16l | 7>3d 21l 16n | 16>7d 3d 21n", planDay([nctCase], 7).visits[0].decisions.map((d) => `${d.after}>${d.options.map((o) => `${o.step}${o.why[0]}`).join(" ")}`).join(" | "));

console.log("clinic day logic: all assertions passed");
