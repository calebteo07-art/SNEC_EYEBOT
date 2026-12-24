/* A day in the clinic: the engine's rules (src/components/clinic/day.ts).
 *
 * The day is a list of booked patients, each a case with its own checklist. For each one the
 * engine asks once "what comes next?", and a clinic clock runs on the answers. This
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
 * 2. A plan is made again from its seed. A patient is asked one question: a step the ledger
 *    asks, each as likely as another. Every option is a step of that patient's checklist and
 *    one is next.
 * 2b. What a verdict prints of a checklist is not asked about again that day: one question a
 *    patient, and a day's patients on different checklists. A student who knows no eye care and remembers
 *    every verdict of the day (each sentence, its number and what it was) is right about as
 *    often as chance, at every place in the day. Four questions a patient gave that student
 *    68% of the later ones (solo/JOURNAL.md, 2026-12-24). What is left: a sentence two
 *    checklists share can be met twice in a day, and choosing by an option's length alone
 *    is right more often than chance. Both are held where they are.
 * 2c. Memory over many days is played by six students who know no eye care, and held
 *    where it is. It is not closed, and it is why the score is not kept: see the section.
 * 2d. How a question is set: every way, with its chance, to the number.
 * 3. The clock is the clinic's. A patient answered right and in time takes exactly the minutes
 *    the case gives, so a perfect day ends on time and nobody waits. A wrong answer costs the
 *    patient's minutes again, "not sure" and a slow one too, and the patients behind wait that long. "In
 *    time" is the question's own allowance, which grows with its words; a day with no timer
 *    has none.
 * 4. Every decision counts the same. A critical step missed is a wrong choice at one, never
 *    "not sure", and the summary tells the two apart.
 * 5. The day's patients are picked from a seed, a different procedure each where there are
 *    enough, and a procedure with many cases no more often than one with a single case.
 *
 * Run: node --experimental-strip-types frontend/tests/clinic_day_logic.mjs */
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  CHOICES, HALVINGS, LEDGER, PATIENTS, RARE,
  allowanceFor, answer, askable, candidates, clock, facing, open, pickPatients, planDay, seedOf, settings, summary, waiting,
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
const bookable = real.filter((p) => askable(p.procedure, p.steps).length > 0);
assert.equal(bookable.length, 70, "every one of them: the two visual fields too, which have three fair questions (1b)");

const words = (s) => s.action.toLowerCase().replace(/\s+/g, " ").trim();
const nums = (steps) => steps.map((s) => s.number);

/* ── 1 · what may stand beside the next step ── */
assert.equal(CHOICES, 3, "three options a question: a phone shows three long steps without a scroll");
assert.equal(PATIENTS, 8, "eight patients a day, one question each");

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
assert.deepEqual([nums(candidates("Non-Contact Tonometry", nct, 6).later), nums(candidates("Non-Contact Tonometry", nct, 6).done)], [[16, 22, 24], []], "the waste (22) is after it, carried through 16; the other wipe (21) is not beside it");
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

/* A checklist that is no longer the one that was read. I-Care: 6 has 9, 12 and 14 after it
   (9 carried through: the order is behind the explaining); 12 has 14 after it and 6, 7 and 8
   behind. */
const ICARE = ICARE_NAME;
const icare = stepsOf(ICARE);
assert.deepEqual(nums(askable(ICARE, icare)), [6, 8, 9, 14], "12 has one step after it and nothing proves a step behind it (1b)");
assert.deepEqual(nums(candidates(ICARE, icare, 6).later), [9, 12, 14]);
assert.deepEqual([nums(candidates(ICARE, icare, 12).later), nums(candidates(ICARE, icare, 12).done)], [[14], [6, 7, 8]]);
const edit = (steps, number, change) => steps.map((s) => (s.number === number ? { ...s, ...change } : s));
/* A sentence that changed is shown nowhere: not asked, and beside nothing. */
const reworded = edit(icare, 14, { action: "Document the IOP reading and the time onto the EMR." });
assert.deepEqual(nums(askable(ICARE, reworded)), [6], "14 is not asked, 8 and 9 are left with one step after them, and 6 still has two");
assert.deepEqual([nums(candidates(ICARE, reworded, 12).later), nums(candidates(ICARE, reworded, 12).done)], [[], [6, 7, 8]]);
assert.deepEqual(nums(candidates(ICARE, reworded, 6).later), [9, 12]);
assert.deepEqual(nums(candidates(ICARE, reworded, 8).later), [12], "what the ledger still says of a step that is no longer asked");
/* A step beside a question is held to its quote like the step asked: 7 stands behind 12. */
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to the patient." }), 12).done), [6, 8], "one word more");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to patient" }), 12).done), [6, 8], "a full stop less");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to patient. Smile." }), 12).done), [6, 8], "the same beginning");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 14, { action: `${icare[13].action} Sign it.` }), 12).later), []);
/* Capitals and spacing are not a change of sentence. */
const respaced = edit(icare, 14, { action: `  ${icare[13].action.toUpperCase().replace(/ /g, "  ")} ` });
assert.deepEqual(nums(askable(ICARE, respaced)), [6, 8, 9, 14]);
/* A step taken out is like one that changed. */
assert.deepEqual(nums(askable(ICARE, icare.filter((s) => s.number !== 14))), [6]);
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
assert.deepEqual(nums(askable(ICARE, early)), [6], "14 itself has nothing behind it any more, 8 and 9 have one step after them, and 6 keeps two");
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
assert.equal(proved, 152, "stands in the whole ledger (127 before its readings were carried through)");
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
/* A patient has one question, and it is drawn. So a rule about one step's question is held
   on the days that ask it: the patient planned on many seeds. */
const MANY = Array.from({ length: 240 }, (_, i) => seedOf(`ask ${i}`));
const asksOf = (patient, step, book = LEDGER, seeds = MANY) => seeds.map((seed) => planDay([patient], seed, true, book).visits[0].decisions[0]).filter((d) => d.step === step);
/* Every question a patient is asked over those seeds, once each: the step, the step named
   and the allowance. */
const questions = (patient, book) => [...new Set(MANY.map((seed) => { const [d] = planDay([patient], seed, true, book).visits[0].decisions; return JSON.stringify([d.step, d.after, d.allowance]); }))].sort().map((q) => JSON.parse(q));
const allowances = new Map();
/* Words as a reader counts them: runs of letters between spaces. */
const count = (text) => (text.match(/\S+/g) ?? []).length;
/* Two checklists have no case yet (the endothelial cell count and the I-Care): a patient is
   made up for each, so every checklist is planned. */
const uncased = names.filter((n) => !real.some((p) => p.procedure === n));
assert.deepEqual(uncased, ["Endothelial Cell Count Investigation", "I-Care Competency"]);
const everyone = [...real, ...uncased.map((n) => ({ id: `none ${n}`, name: "-", procedure: n, minutes: 10, steps: stepsOf(n) }))];
for (const seed of MANY) {
  for (const patient of everyone) {
    const day = planDay([patient], seed);
    for (const n of visitAsked(day)) met.add(`${patient.procedure} ${n}`);
    assert.deepEqual(planDay([patient], seed), day, "the same seed plans the same day");
    const [visit] = day.visits;
    const steps = byNumber(patient);
    const can = askable(patient.procedure, patient.steps);
    assert.equal(visit.decisions.length, 1, "one question a patient");
    const asked = visit.decisions.map((d) => d.step);
    assert.ok(asked.every((n) => nums(can).includes(n)), `${patient.id}: a step the ledger does not ask`);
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
      /* One of each where the ledger can prove a "done", by one of the stands there are. Else
         two that come later, with the last of the step's "done" named where it has any. Else
         (a step with nothing read as after it) two proved by a stand that proves two. */
      const whys = d.options.map((o) => o.why).sort().join(" ");
      let can;
      if (later.length > 0 && stands.length > 0) {
        assert.equal(whys, "done later next", `${patient.id} ${d.step}: both sides can be shown and one is not`);
        assert.ok(stand, `${patient.id} ${d.step}: the step named is a stand's`);
        met2.mixed += 1;
        can = stands.reduce((n, x) => n + later.length * x.done.length, 0);
      } else if (later.length >= 2) {
        assert.equal(whys, "later later next");
        assert.equal(d.after, done.length > 0 ? done[done.length - 1].number : null, `${patient.id} ${d.step}: the last step behind is named, where there is one`);
        met2.later += 1;
        can = pairs(later.length);
      } else {
        assert.equal(whys, "done done next");
        assert.ok(stand && stand.done.length >= 2, `${patient.id} ${d.step}: a stand that proves two`);
        met2.done += 1;
        can = stands.reduce((n, x) => n + pairs(x.done.length), 0);
      }
      /* And it is one of the question's settings: as many as the rule above allows. */
      const ways = settings(patient.procedure, patient.steps, d.step);
      assert.equal(ways.length, can, `${patient.id} ${d.step}: the ways it can be set`);
      assert.ok(ways.some((w) => (w.after?.number ?? null) === d.after && w.beside.every((o) => d.options.some((x) => x.step === o.step && x.why === o.why))), `${patient.id} ${d.step}: set in a way that is not one of its settings`);
      const key = `${patient.procedure} ${d.step}`;
      if (!beside.has(key)) beside.set(key, { seen: new Set(), can });
      beside.get(key).seen.add(`${d.after} ${d.options.filter((o) => o.why !== "next").map((o) => o.step).sort().join(" ")}`);
      assert.equal(d.share, patient.minutes * 60, "the question is the patient's whole visit, in seconds");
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
/* The step asked is drawn evenly: one patient of each checklist on 2,000 seeds, and each
   step the ledger asks is the question about as often as another (within four standard
   deviations of an even draw), whether or not it is a critical step. (One patient, because
   two patients planned alone on one seed are dealt the same first roll.) */
const EVEN = 2000;
for (const name of names) {
  const patient = everyone.find((p) => p.procedure === name);
  const can = askable(name, patient.steps);
  const times = new Map();
  const firstOption = new Map();
  for (let i = 0; i < EVEN; i += 1) {
    const { step, options } = planDay([patient], seedOf(`even ${i}`)).visits[0].decisions[0];
    times.set(step, (times.get(step) ?? 0) + 1);
    if (options[0].step === step) firstOption.set(step, (firstOption.get(step) ?? 0) + 1);
    place[options.findIndex((o) => o.why === "next")] += 1;
  }
  /* And each step's answer is the first option a third of the times it is asked. */
  for (const [step, n] of times) assert.ok(Math.abs((firstOption.get(step) ?? 0) - n / CHOICES) < 4 * Math.sqrt(n * 2 / 9), `${name} ${step}: the answer is the first option ${firstOption.get(step) ?? 0} times in ${n}`);
  const even = EVEN / can.length;
  for (const step of can) assert.ok(Math.abs((times.get(step.number) ?? 0) - even) < 4 * Math.sqrt(even * (1 - 1 / can.length)), `${name} ${step.number}: asked ${times.get(step.number) ?? 0} times in ${EVEN}, where an even draw gives ${even.toFixed(0)}`);
}
/* History taking has one critical step in five: it is asked on about a fifth of days, not
   on every one. */
const history = bookable.find((p) => p.procedure === "History Taking");
const historyFirst = MANY.filter((seed) => planDay([history], seed).visits[0].decisions[0].step === 1).length / MANY.length;
assert.ok(historyFirst > 0.1 && historyFirst < 0.3, `History Taking's one critical step is the question on ${(100 * historyFirst).toFixed(0)}% of days`);
const nctCase = bookable.find((p) => p.procedure === "Non-Contact Tonometry");
/* A long checklist that changed after it was read, through the plan itself: with the record
   (24) reworded, no day shows it, as a question or beside one. */
const nctEdited = { ...nctCase, steps: edit(nctCase.steps, 24, { action: "Record the readings." }) };
for (const seed of MANY) for (const d of planDay([nctEdited], seed).visits[0].decisions) assert.ok(d.options.every((o) => o.step !== 24) && d.after !== 24);
assert.ok(MANY.some((seed) => planDay([nctCase], seed).visits[0].decisions.some((d) => d.options.some((o) => o.step === 24))), "and unchanged it is shown");
/* The right answer is in no habitual place: over those 2,000 seeds. (A patient planned alone
   is dealt the same rolls as any other on that seed, so the 240 seeds above are 240 draws
   of the place and no more.) */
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
assert.deepEqual(four.visits.map((v) => v.decisions.map((d) => d.share)), Array(4).fill([900]), "one question each, worth the visit");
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
const gappedPatient = { id: "gapped", name: "G", procedure: "x", minutes: 10, steps: gappedSteps };
assert.deepEqual(nums(askable("x", gappedSteps, GAPPED)), [40, 10]);
assert.deepEqual(questions(gappedPatient, GAPPED).map(([step, after]) => [step, after]), [[10, 40], [40, null]], "nothing is behind the first, and what is done is what comes before in that order");
/* The last "done" is the last in the checklist's order, not the highest number: behind 30
   are 40 and then 10. */
const GAPPED_TWO = toy("x", gappedSteps, [{ step: 30, later: [20, 50], done: [40, 10] }]);
assert.equal(planDay([{ id: "gapped", name: "G", procedure: "x", minutes: 10, steps: gappedSteps }], 3, true, GAPPED_TWO).visits[0].decisions[0].after, 10);
const gappedDay = MANY.map((seed) => planDay([gappedPatient], seed, true, GAPPED)).find((day) => day.visits[0].decisions[0].step === 10);
assert.equal(facing(open(gappedDay)).after, gappedSteps[0], "the question in front gives the step itself");
/* A short checklist is asked as far as it goes: the toy ledger asks two of its steps. */
const shortPatient = { id: "short", name: "S", procedure: "x", minutes: 10, steps: plain };
assert.deepEqual(questions(shortPatient, TOY).map(([step, after]) => [step, after]), [[1, null], [2, 1]], "either of the two, and never the third");
for (const d of asksOf(shortPatient, 1, TOY)) {
  assert.equal(d.share, 600);
  assert.deepEqual(d.options.map((o) => o.step).sort(), [1, 2, 3], "one side only: both of its steps");
}
/* 1 is behind 2 and nothing proves it by another step: 1 is named as done, never offered. */
for (const d of asksOf(shortPatient, 2, TOY)) assert.deepEqual(d.options.map((o) => [o.step, o.why]).sort(), [[2, "next"], [3, "later"], [5, "later"]]);
assert.ok(asksOf(shortPatient, 1, TOY).length > 60 && asksOf(shortPatient, 2, TOY).length > 60);
/* A whole checklist with the readings between its steps (FULL, below, has them): on every
   day 3 is asked after 2 with 1 as done and 5 as not yet, and 5 after 3 with 1 and 2 as done. */
const PROVED = toy("x", plain, [{ step: 1, later: [2, 3], done: [] }, { step: 2, later: [3, 5], done: [1] }, { step: 3, later: [5], done: [1, 2] }, { step: 5, later: [], done: [1, 2, 3] }]);
const provedPatient = { id: "proved", name: "P", procedure: "x", minutes: 10, steps: plain };
const set = (d) => [d.after, d.options.map((o) => [o.step, o.why]).sort()];
for (const [step, want] of [[2, [1, [[2, "next"], [3, "later"], [5, "later"]]]], [3, [2, [[1, "done"], [3, "next"], [5, "later"]]]], [5, [3, [[1, "done"], [2, "done"], [5, "next"]]]]]) {
  const asked = asksOf(provedPatient, step, PROVED);
  assert.ok(asked.length > 30, `${step} is asked on some days`);
  for (const d of asked) assert.deepEqual(set(d), want, step === 5 ? "the one stand that proves two" : undefined);
}
/* Where more than one step can be named, each is named on some day. Dilation's drop (12)
   can stand after the eye check (4), the drops check (5) or the allergy check (6), and each
   step each of them proves is offered. (The nearest alone was named before, and only its
   "done" steps were ever shown: 145 of the 276 the ledger listed.) */
const dilationCase = bookable.find((p) => p.procedure === "Eye Drop Instillation and Dilation");
const drops = new Set(Array.from({ length: 200 }, (_, i) => seedOf(`drop ${i}`)).flatMap((seed) => planDay([dilationCase], seed).visits[0].decisions
  .filter((d) => d.step === 12).map((d) => `${d.after} proves ${d.options.find((o) => o.why === "done").step}`)));
assert.deepEqual([...drops].sort(), ["4 proves 1", "4 proves 3", "5 proves 1", "6 proves 1", "6 proves 3"]);
/* A stand that fits is not always the last step behind. Here 4 is the last "done" of 5 and
   proves nothing, and 3 proves two: 3 is named, and 4 is not shown. */
const NEAR = toy("x", plain, [{ step: 5, later: [], done: [1, 2, 3, 4] }, { step: 3, later: [], done: [1, 2] }]);
for (const seed of SEEDS) {
  const [five] = planDay([{ id: "near", name: "N", procedure: "x", minutes: 10, steps: plain }], seed, true, NEAR).visits[0].decisions;
  assert.deepEqual([five.after, five.options.map((o) => o.step).sort()], [3, [1, 2, 5]]);
}
/* Nor is every stand one that fits: here 4 proves one and 3 proves two, and a question with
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
for (const p of real) assert.ok(Number.isInteger(p.minutes) && p.minutes > 0, "a case's minutes are whole");

/* ── 3 and 4 · the clock, the queue and the score ── */
/* The allowance: ten seconds to decide and 0.4 s a word, up to the next five, from 30 to 120. */
for (const [n, seconds] of [[0, 30], [50, 30], [51, 35], [62, 35], [63, 40], [75, 40], [76, 45], [131, 65], [166, 80], [274, 120], [275, 120], [276, 120], [5000, 120]]) assert.equal(allowanceFor(n), seconds, `${n} words`);
for (const bad of [-1, 1.5, NaN, Infinity]) assert.throws(() => allowanceFor(bad), RangeError, `${bad} words`);
/* The words are the three options' and the step named's, counted between spaces. Step 1 has
   forty (and stray spaces at both ends), step 5 twenty-nine, the rest three: the
   question about 1 shows 1, 2 and 3 (46 words: 30 s) and the one about 2 shows 2, 3 and 5 with 1 named (75
   words: 40 s to the word; 35 without it would be 30 s, and one stray space counted as a word
   45 s). */
const wordy = plain.map((s) => (s.number === 1 ? { ...s, action: `  ${Array(40).fill("word").join("   ")} ` } : s.number === 5 ? { ...s, action: Array(29).fill("word").join(" ") } : s));
assert.deepEqual(questions({ id: "wordy", name: "W", procedure: "x", minutes: 10, steps: wordy }, toy("x", wordy, TOY.checklists[0].asks)), [[1, null, 30], [2, 1, 40]]);
/* A tab and a line break part words as a space does, and a sentence of nothing has none:
   step 1 is forty words on tabs and lines, step 5 is blank, and the count is 40 + 3 + 3 + 0. */
const odd = plain.map((s) => (s.number === 1 ? { ...s, action: Array(40).fill("word").join("\t\n") } : s.number === 5 ? { ...s, action: " " } : s));
assert.deepEqual(questions({ id: "odd", name: "O", procedure: "x", minutes: 10, steps: odd }, toy("x", odd, TOY.checklists[0].asks)).map((q) => q[2]), [30, 30]);
const oddMore = odd.map((s) => (s.number === 3 ? { ...s, action: Array(32).fill("word").join(" ") } : s));
assert.deepEqual(questions({ id: "odd", name: "O", procedure: "x", minutes: 10, steps: oddMore }, toy("x", oddMore, TOY.checklists[0].asks)).map((q) => q[2]), [40, 40], "75 words each (40 + 3 + 32, and 3 + 32 + 0 with the 40 named): 40 s to the word, and the second 45 s were the blank step one word");
/* Through the plan to the far end: no real question has more than 166 words (80 s). With a
   step of 300, either question is allowed 120 s and no more. */
const vast = plain.map((s) => (s.number === 1 ? { ...s, action: Array(300).fill("word").join(" ") } : s));
assert.deepEqual(questions({ id: "vast", name: "V", procedure: "x", minutes: 10, steps: vast }, toy("x", vast, TOY.checklists[0].asks)).map((q) => q[2]), [120, 120]);
const long = plain.map((s) => (s.number === 1 ? { ...s, action: Array(200).fill("word").join(" ") } : s));
assert.deepEqual(questions({ id: "long", name: "L", procedure: "x", minutes: 10, steps: long }, toy("x", long, TOY.checklists[0].asks)).map((q) => q[2]), [95, 95], "206 words and 209: 95 s each, past anything a real question has");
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
assert.equal(first.index, 0, "a patient's one question");
assert.equal(first.patient, sample[0]);
assert.equal(first.decision, four.visits[0].decisions[0]);
assert.equal(first.after, first.decision.after === null ? null : sample[0].steps.find((s) => s.number === first.decision.after), "the step named as done, as the checklist has it");
assert.ok(!("done" in first), "and not the list of every step before: a screen that printed it would give the \"done\" option away");
const perfect = play(four, (s) => answer(s, right(s), 5));
assert.equal(facing(perfect), null);
assert.equal(clock(perfect), 3600, "four patients of fifteen minutes: an hour");
const done = summary(perfect);
assert.equal(done.finished, true);
assert.equal(done.asked, 4);
assert.equal(done.right, 4);
assert.equal(done.safe, 4);
assert.equal(done.over, 0);
assert.deepEqual([done.wrong, done.unsure, done.slow, done.lost], [0, 0, 0, { wrong: 0, unsure: 0, slow: 0 }]);
assert.deepEqual(done.misses, []);
assert.deepEqual(done.patients.map((p) => [p.patient.id, p.asked, p.right, p.safe, p.took, p.waited, p.missedCritical.length]),
  sample.map((p) => [p.id, 1, 1, true, 900, 0, 0]));
assert.deepEqual(waiting(perfect), []);

/* One wrong answer costs the patient's minutes again, and everyone behind waits that long. */
const slip = play(four, (s, i) => answer(s, i === 1 ? wrong(s) : right(s), 5));
assert.equal(clock(slip), 4500);
const slipped = summary(slip);
assert.equal(slipped.right, 3);
assert.equal(slipped.over, 900);
assert.deepEqual([slipped.wrong, slipped.unsure, slipped.slow, slipped.lost], [1, 0, 0, { wrong: 900, unsure: 0, slow: 0 }]);
assert.deepEqual(slipped.patients.map((p) => [p.right, p.took, p.waited]), [[1, 900, 0], [0, 1800, 0], [1, 900, 900], [1, 900, 900]]);
assert.equal(slipped.misses.length, 1);
const miss = slipped.misses[0];
const [missed] = four.visits[1].decisions;
assert.equal(miss.patient, sample[1]);
assert.equal(miss.step.number, missed.step);
assert.equal(miss.chosen.number, missed.options.find((o) => o.why !== "next").step);
assert.equal(miss.why, missed.options.find((o) => o.why !== "next").why, "a miss says whether the step chosen was done already or not yet due");
assert.equal(miss.after?.number ?? null, missed.after, "and which step the screen had named as done");
/* On every question of the four patients on every seed, and some name a step that is not the
   checklist's first. */
const missAfters = new Set();
for (const seed of SEEDS) {
  const day = planDay(sample, seed);
  day.visits.flatMap((v) => v.decisions).forEach((d, at) => {
    const [m] = summary(play(day, (st, i) => answer(st, i === at ? null : right(st), 5))).misses;
    assert.equal(m.after?.number ?? null, d.after);
    if (m.after) { assert.equal(m.after, m.patient.steps.find((x) => x.number === d.after)); missAfters.add(m.patient.steps.indexOf(m.after)); }
  });
}
assert.ok([...missAfters].some((i) => i > 0), "a step named that is not the checklist's first");

/* A slow answer costs the same and is no miss. The question's allowance is in time; past it
   is slow. */
const allowed = four.visits.flatMap((v) => v.decisions.map((d) => d.allowance));
const edge = play(four, (s, i) => answer(s, right(s), i === 0 ? allowed[0] : 5));
assert.equal(clock(edge), 3600, "the allowance to the second is in time");
assert.equal(summary(edge).slow, 0);
const slow = play(four, (s, i) => answer(s, right(s), i === 0 ? allowed[0] + 0.5 : 5));
assert.equal(clock(slow), 4500);
assert.equal(summary(slow).right, 4);
assert.deepEqual(summary(slow).misses, []);
assert.deepEqual([summary(slow).wrong, summary(slow).unsure, summary(slow).slow, summary(slow).lost], [0, 0, 1, { wrong: 0, unsure: 0, slow: 900 }]);
assert.deepEqual(summary(slow).patients.map((p) => p.waited), [0, 900, 900, 900]);
/* Wrong and slow is both, and each is counted where it was lost. */
const both = play(four, (s, i) => answer(s, i === 0 ? wrong(s) : right(s), i === 0 ? allowed[0] + 1 : 5));
assert.equal(clock(both), 3600 + 1800);
assert.deepEqual([summary(both).wrong, summary(both).slow, summary(both).lost, summary(both).over], [1, 1, { wrong: 900, unsure: 0, slow: 900 }, 1800]);
/* The allowance is each question's own: on a day whose questions allow different times,
   every answer is given a second past the shortest allowance, and the slow ones are the
   questions that allow no more than that. An answer in no time at all is an answer. */
const varied = SEEDS.map((seed) => planDay(sample, seed)).find((day) => new Set(day.visits.map((v) => v.decisions[0].allowance)).size > 2);
assert.ok(varied, "a day of the four whose questions have three different allowances");
const variedAllowed = varied.visits.map((v) => v.decisions[0].allowance);
const least = Math.min(...variedAllowed);
const shortest = variedAllowed.filter((a) => a === least).length;
assert.ok(shortest < 4);
const pressed = play(varied, (s) => answer(s, right(s), least + 1));
assert.equal(summary(pressed).slow, shortest);
assert.equal(clock(pressed), 3600 + 900 * shortest);
assert.equal(clock(play(four, (s) => answer(s, right(s), 0))), 3600);
/* With no timer nothing is slow. */
assert.equal(clock(play(untimed, (s) => answer(s, right(s), 100000))), 3600);
assert.equal(summary(play(untimed, (s) => answer(s, right(s), 100000))).slow, 0);
for (const bad of [-1, NaN, Infinity]) assert.throws(() => answer(open(untimed), right(open(untimed)), bad), RangeError, `${bad} seconds, timer or none`);
/* "Not sure" is a miss with nothing chosen. It moves the clock as a wrong answer does, and
   the summary counts it apart from one. */
const unsure = play(four, (s, i) => answer(s, i === 0 ? null : right(s), 5));
assert.equal(clock(unsure), 4500);
assert.equal(summary(unsure).misses.length, 1);
assert.equal(summary(unsure).misses[0].chosen, null);
assert.equal(summary(unsure).misses[0].why, "not-sure");
assert.deepEqual([summary(unsure).right, summary(unsure).wrong, summary(unsure).unsure, summary(unsure).lost], [3, 0, 1, { wrong: 0, unsure: 900, slow: 0 }]);
assert.deepEqual(summary(unsure).patients.map((p) => p.unsure), [1, 0, 0, 0]);
assert.deepEqual(summary(slip).patients.map((p) => p.unsure), [0, 0, 0, 0], "a wrong answer is not one");
/* Slow as well, it is both. */
assert.deepEqual(summary(play(four, (s, i) => answer(s, i === 0 ? null : right(s), i === 0 ? allowed[0] + 1 : 5))).lost, { wrong: 0, unsure: 900, slow: 900 });

/* The waiting room: a booked patient whose time has come and who is not in the chair. A
   right answer in time and nobody waits. The first patient answered wrong takes 1,800
   seconds: the second (booked at 900) is called into the chair, and the third (booked at
   1,800) is due at that very second. */
assert.deepEqual(waiting(answer(start, right(start), 5)), [], "on time: the third is not due for 900 seconds");
let room = answer(start, wrong(start), 5);
assert.equal(clock(room), 1800);
assert.equal(facing(room).visit, 1, "the second patient is in the chair");
assert.deepEqual(waiting(room).map((w) => [w.patient.id, w.since]), [[sample[2].id, 0]], "and not in the room; the third is due at this very second, and is");
assert.deepEqual(summary(room).patients.map((p) => [p.asked, p.right, p.took, p.waited]), [[1, 0, 1800, 0]], "a patient not yet answered for is not in the summary");
/* The second wrong and slow as well: 2,700 seconds more. The third is in the chair 2,700
   late, and the fourth (booked at 2,700) has waited 1,800. */
room = answer(room, wrong(room), 121);
assert.equal(clock(room), 4500);
assert.equal(facing(room).visit, 2);
assert.deepEqual(waiting(room).map((w) => [w.patient.id, w.since]), [[sample[3].id, 1800]]);
assert.deepEqual(summary(room).patients.map((p) => p.waited), [0, 900]);
assert.equal(summary(room).finished, false);
assert.equal(summary(room).over, 0, "a day is over time only once it has ended");
/* Even with the clock already past the last booking's end: three answers wrong and slow
   (121 seconds is past any allowance). */
let late = open(four);
for (let i = 0; i < 3; i += 1) late = answer(late, wrong(late), 121);
assert.ok(clock(late) > 3600 && facing(late) !== null);
assert.equal(summary(late).over, 0);
assert.equal(summary(answer(late, right(late), 5)).over, 3 * 2700 + 900 - 3600);
/* A miss names its own patient: the third's, here. */
const third = summary(play(four, (s, i) => answer(s, i === 2 ? wrong(s) : right(s), 5)));
assert.equal(third.misses[0].patient, sample[2]);
assert.deepEqual(third.patients.map((p) => p.right), [1, 1, 0, 1]);

/* A critical step missed is a wrong choice at one: that patient is not safe. A missed other
   step is only a miss, and so is "not sure" at a critical step: asking risks nobody. */
const mixed = bookable.find((p) => { const c = askable(p.procedure, p.steps).filter((s) => s.critical).length; return c > 0 && c < askable(p.procedure, p.steps).length; });
assert.ok(mixed, "a case whose questions are critical and not");
const stepOf = byNumber(mixed);
const mixedDays = SEEDS.map((seed) => planDay([mixed], seed));
const criticalDay = mixedDays.find((day) => stepOf.get(day.visits[0].decisions[0].step).critical);
const plainDay = mixedDays.find((day) => !stepOf.get(day.visits[0].decisions[0].step).critical);
assert.ok(criticalDay && plainDay, "a day that asks a critical step, and one that asks another");
const plainMiss = summary(play(plainDay, (s) => answer(s, wrong(s), 5)));
assert.deepEqual([plainMiss.safe, plainMiss.patients[0].safe, plainMiss.patients[0].missedCritical.length, plainMiss.misses.length], [1, true, 0, 1]);
const criticalStep = criticalDay.visits[0].decisions[0].step;
const criticalWrong = summary(play(criticalDay, (s) => answer(s, wrong(s), 5)));
assert.deepEqual([criticalWrong.safe, criticalWrong.patients[0].safe, nums(criticalWrong.patients[0].missedCritical)], [0, false, [criticalStep]]);
const criticalUnsure = summary(play(criticalDay, (s) => answer(s, null, 5)));
assert.deepEqual([criticalUnsure.safe, criticalUnsure.patients[0].safe, criticalUnsure.patients[0].missedCritical, criticalUnsure.patients[0].unsure], [1, true, [], 1]);
assert.deepEqual(criticalUnsure.misses.map((m) => [m.step.number, m.step.critical, m.why]), [[criticalStep, true, "not-sure"]], "it is still listed, as what it was");
assert.equal(clock(play(criticalDay, (s) => answer(s, null, 5))), clock(play(criticalDay, (s) => answer(s, wrong(s), 5))), "and it costs the clock what the wrong choice costs");
/* Slow at a critical step, and right: nothing is missed. */
assert.deepEqual(summary(play(criticalDay, (s) => answer(s, right(s), 500))).patients[0].missedCritical, []);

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
const kindsIn = (pool) => new Set(pool.map((p) => p.procedure)).size;
assert.equal(kindsIn(real), 19, "the cases are on 19 of the 21 checklists");
for (const [role, pool] of [["all", real], ...["OA", "OT", "PSA"].map((r) => [r, real.filter((p) => p.id.startsWith(`case_${r.toLowerCase()}_`))])]) {
  const want = Math.min(PATIENTS, kindsIn(pool));
  assert.ok(want >= 4 && pool.length >= PATIENTS, `${role}: ${kindsIn(pool)} procedures among ${pool.length} cases`);
  const days = new Set();
  for (const seed of SEEDS) {
    const picked = pickPatients(pool, seed);
    assert.deepEqual(pickPatients(pool, seed), picked, "the same seed picks the same patients");
    assert.deepEqual(pickPatients([...pool].reverse(), seed), picked, "whatever order the cases come in");
    assert.equal(picked.length, PATIENTS);
    assert.equal(new Set(picked.map((p) => p.id)).size, PATIENTS, "nobody is booked twice");
    assert.equal(kindsIn(picked), want, "a different procedure each where there are that many, and every procedure there is where there are not");
    assert.equal(kindsIn(picked.slice(0, want)), want, "the different procedures come first");
    assert.ok(picked.every((p) => pool.includes(p)));
    days.add(picked.map((p) => p.id).join(" "));
  }
  assert.ok(days.size > 50, `${role}: sixty seeds book ${days.size} different days`);
}
assert.equal(kindsIn(pickPatients(real, 1)), PATIENTS, "from all the cases, eight different procedures");
/* Fewer procedures than patients: every procedure once, then others of the same. */
const twoKinds = real.filter((p) => ["Non-Contact Tonometry", "History Taking"].includes(p.procedure));
assert.ok(twoKinds.length >= PATIENTS);
for (const seed of SEEDS) {
  const picked = pickPatients(twoKinds, seed);
  assert.equal(picked.length, PATIENTS);
  assert.equal(new Set(picked.map((p) => p.id)).size, PATIENTS);
  assert.deepEqual([...new Set(picked.slice(0, 2).map((p) => p.procedure))].sort(), ["History Taking", "Non-Contact Tonometry"], "the two procedures there are come first, one each");
}
/* The others are drawn too, not taken in the cases' order: with room for one of them, each
   case that is not a procedure's first pick is that one on some seed. */
assert.ok(twoKinds.length > 6);
assert.equal(new Set(MANY.map((seed) => pickPatients(twoKinds, seed, 3)[2].id)).size, twoKinds.length, `every one of the ${twoKinds.length} cases is the third patient on some seed`);
/* The procedure is drawn and then its case: over 2,000 days each of the 19 procedures is
   booked on about 8 days in 19, the one with fourteen cases no more than one with a single
   case. (Drawn by case, dilation was in 96 days of 100 and aberrometry in 16.) And within a
   procedure every case is booked. */
const PICKS = 4000;
const bookedKind = new Map();
const bookedCase = new Map();
const firstKind = new Map();
for (let d = 0; d < PICKS; d += 1) {
  const seed = seedOf(`pick ${d}`);
  const picked = pickPatients(real, seed);
  picked.forEach((p, i) => {
    bookedKind.set(p.procedure, (bookedKind.get(p.procedure) ?? 0) + 1);
    bookedCase.set(p.id, (bookedCase.get(p.id) ?? 0) + 1);
    if (i === 0) firstKind.set(p.procedure, (firstKind.get(p.procedure) ?? 0) + 1);
  });
}
assert.equal(bookedKind.size, 19);
for (const [name, n] of bookedKind) assert.ok(Math.abs(n / PICKS - PATIENTS / 19) < 0.04, `${name} is booked on ${(100 * n / PICKS).toFixed(0)}% of days, where an even draw gives 42%`);
for (const [name, n] of firstKind) assert.ok(n / PICKS < 0.067, `${name} is the day's first patient on ${(100 * n / PICKS).toFixed(1)}% of days, where an even draw gives 5.3%`);
assert.equal(firstKind.size, 19, "any procedure can open the day");
assert.equal(bookedCase.size, real.length, "every case is booked on some day");
/* Within a procedure each case is booked about as often as another. */
for (const p of real) {
  const cases = real.filter((x) => x.procedure === p.procedure).length;
  const even = bookedKind.get(p.procedure) / cases;
  assert.ok(Math.abs(bookedCase.get(p.id) - even) <= 4 * Math.sqrt(even * (1 - 1 / cases)), `${p.id} is booked ${bookedCase.get(p.id)} times, where an even draw among its procedure's ${cases} cases gives ${even.toFixed(0)}`);
}
/* The plan does not draw from the stream that picked the patients. Four cases on one
   made-up checklist with four steps to ask: the pick's first roll chooses the case and the
   plan's first roll chooses the step. From one stream the second case would always be asked
   the second step (and over real days the first patient was asked some steps half as often
   as others); apart, they agree one time in four. */
const STREAMS = toy("x", plain, [{ step: 1, later: [2, 3], done: [] }, { step: 2, later: [3, 5], done: [1] }, { step: 3, later: [5], done: [1, 2] }, { step: 5, later: [], done: [1, 2, 3] }]);
const fourCases = ["a", "b", "c", "d"].map((id) => ({ id, name: id, procedure: "x", minutes: 10, steps: plain }));
assert.deepEqual(nums(askable("x", plain, STREAMS)), [1, 2, 3, 5]);
const agree = MANY.filter((seed) => {
  const [picked] = pickPatients(fourCases, seed, 1, STREAMS);
  return fourCases.indexOf(picked) === [1, 2, 3, 5].indexOf(planDay([picked], seed, true, STREAMS).visits[0].decisions[0].step);
}).length;
assert.ok(agree > MANY.length / 4 - 27 && agree < MANY.length / 4 + 27, `the case picked and the step asked agree on ${agree} of ${MANY.length} seeds, where two streams give ${MANY.length / 4}`);
/* A patient whose checklist the ledger has a question for is booked, and one whose checklist
   it does not have is not. The ledger handed in is the one that decides. */
const thin = { id: "thin", name: "T", procedure: "x", minutes: 10, steps: plain };
const WITH_TOY = { checklists: [...ledger.checklists, ...TOY.checklists] };
assert.equal(askable("x", plain, WITH_TOY).length, 2);
for (const seed of SEEDS) assert.ok(pickPatients([thin, ...twoKinds], seed, PATIENTS, WITH_TOY).includes(thin), "a third procedure, with its one case");
for (const seed of SEEDS) assert.ok(!pickPatients([thin, ...twoKinds], seed).includes(thin));
const NOTHING_FAIR = toy("x", plain, [{ step: 3, later: [5], done: [] }]);
assert.deepEqual(askable("x", plain, NOTHING_FAIR), [], "one step after it: no fair question");
assert.deepEqual(pickPatients([thin], 1, PATIENTS, NOTHING_FAIR), [], "a checklist the ledger asks nothing fair of is not booked");
assert.deepEqual(pickPatients([thin], 1, PATIENTS, TOY), [thin]);
assert.deepEqual(pickPatients([thin], 1), []);
assert.equal(pickPatients(real, 1, 100).length, 70, "every case, the two visual fields among them");
assert.deepEqual(pickPatients(real.slice(0, 2), 1).length, 2, "fewer cases than a day: all of them");
assert.equal(pickPatients(real, 5, 6).length, 6, "a shorter day when asked for");

/* ── 2b · nothing a verdict printed is on screen again that day ── */
/* The rule, on 4,000 real days: eight patients on eight checklists, one question each. So no
   step number a verdict printed belongs to a later question's checklist. */
const DAYS = 4000;
const said = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();
/* What a student who knows no eye care can still use. Each is a way of telling the three
   options apart without reading them for sense; the student learns on the even days which
   kind of option is right most often (by the patient's place in the day too) and is scored
   on the odd days. A tie among options of the best kind is a coin.
   - "met": whether the option's sentence was printed by an earlier verdict that day.
   - "was": what that verdict said it was (next, not yet due, done already, the step named).
   - "number": the step number it was printed with, in fives.
   - "length": whether it is the longest, the middle or the shortest of the three. */
const TELLS = ["met", "was", "number", "length"];
const learned = Object.fromEntries(TELLS.map((t) => [t, new Map()]));
const exam = [];
const offered = new Set();
let repeated = 0;
for (let d = 0; d < DAYS; d += 1) {
  const seed = seedOf(`verdicts ${d}`);
  const picked = pickPatients(real, seed);
  const day = planDay(picked, seed);
  assert.equal(day.visits.length, PATIENTS);
  assert.equal(kindsIn(picked), PATIENTS, "a day's patients are on different checklists");
  const memory = new Map();
  day.visits.forEach(({ patient, decisions }, place) => {
    assert.equal(decisions.length, 1, "one question a patient");
    const [q] = decisions;
    const text = new Map(patient.steps.map((x) => [x.number, said(x.action)]));
    const lengths = q.options.map((o) => count(text.get(o.step)));
    const ranked = [...lengths].sort((a, b) => a - b);
    const mem = (o) => memory.get(text.get(o.step));
    const again = q.options.some(mem);
    if (again) repeated += 1;
    const row = { place, again, right: q.options.findIndex((o) => o.why === "next"), sees: {
      met: q.options.map((o) => (mem(o) ? "met" : "new")),
      was: q.options.map((o) => mem(o)?.was ?? "new"),
      number: q.options.map((o) => (mem(o) ? `n${Math.floor(mem(o).number / 5)}` : "new")),
      length: q.options.map((o, i) => `l${ranked.indexOf(lengths[i])}`),
    } };
    row.key = Object.fromEntries(TELLS.map((t) => [t, `${place}|${[...row.sees[t]].sort().join(",")}`]));
    if (d % 2 === 0) {
      for (const t of TELLS) {
        const table = learned[t].get(row.key[t]) ?? new Map();
        learned[t].set(row.key[t], table);
        row.sees[t].forEach((kind, i) => { const c = table.get(kind) ?? [0, 0]; c[1] += 1; if (i === row.right) c[0] += 1; table.set(kind, c); });
      }
    } else exam.push(row);
    /* The verdict: the four steps shown, each with its number and what it was. */
    for (const o of q.options) { memory.set(text.get(o.step), { was: o.why, number: o.step }); if (o.why !== "next") offered.add(`${patient.procedure} ${q.step} ${o.why} ${o.step}`); }
    if (q.after !== null) memory.set(text.get(q.after), { was: "named", number: q.after });
  });
}
const againScore = Object.fromEntries(TELLS.map((t) => [t, [0, 0]]));
const scores = Object.fromEntries(TELLS.map((t) => [t, Array.from({ length: PATIENTS + 1 }, () => [0, 0])]));
for (const row of exam) {
  for (const t of TELLS) {
    const table = learned[t].get(row.key[t]);
    const rate = (kind) => { const c = table?.get(kind); return c ? c[0] / c[1] : 1 / CHOICES; };
    const top = Math.max(...row.sees[t].map(rate));
    const picks = row.sees[t].map((kind, i) => (rate(kind) === top ? i : -1)).filter((i) => i >= 0);
    const score = picks.includes(row.right) ? 1 / picks.length : 0;
    for (const at of [0, row.place + 1]) { scores[t][at][0] += score; scores[t][at][1] += 1; }
    if (row.again) { againScore[t][0] += score; againScore[t][1] += 1; }
  }
}
const pct = (t, at) => scores[t][at][0] / scores[t][at][1];
const told = TELLS.map((t) => `${t} ${(100 * pct(t, 0)).toFixed(1)}%`).join(", ");
/* Memory tells next to nothing: over the day within three points of chance, and at no place
   in the day more than five above it (a place has 2,000 questions: a point either way is
   noise). With four questions a patient the same student scored 68% on a patient's later
   questions and 96% on the fourth. */
for (const t of ["met", "was", "number"]) {
  assert.ok(pct(t, 0) < 1 / CHOICES + 0.03, `a student who knows nothing, by what the day's verdicts printed: ${told}`);
  for (let at = 1; at <= PATIENTS; at += 1) assert.ok(pct(t, at) < 0.38, `by "${t}" at patient ${at}: ${(100 * pct(t, at)).toFixed(1)}%`);
}
/* The little there is comes from sentences two checklists share ("Perform hand hygiene."; biometry and
   the OCT have fifteen in common). About one question in ten shows a sentence a verdict
   printed earlier that day, and on those the student who remembers what it was is right a
   little more often than chance (38%; 42% before a step's chance followed how many
   questions it can stand beside): knowledge that carries from one procedure to its
   sibling. Held on both sides, so that this stops saying so once it is no longer true. */
const share = repeated / (DAYS * PATIENTS);
assert.ok(share > 0.06 && share < 0.14, `${(100 * share).toFixed(1)}% of questions show a sentence met earlier that day`);
const carried = Math.max(...["was", "number"].map((t) => againScore[t][0] / againScore[t][1]));
assert.ok(carried > 1 / CHOICES && carried < 0.45, `on those questions memory is right ${(100 * carried).toFixed(1)}% of the time`);
/* What is left is in the sentences themselves and was always there: the right answer is not
   as often the shortest of the three. Choosing by length alone is right about 40 times in
   100. Held under 45 so that a change which makes it worse is seen, and above chance so
   that this stops saying so once it is no longer true. */
assert.ok(pct("length", 0) < 0.45, `choosing by length alone: ${told}`);
assert.ok(pct("length", 0) > 1 / CHOICES + 0.03, "length tells more than nothing: if this fails, say so above and in the engine");
/* Every wrong option the rule allows beside a step can be met there: the steps set after
   it, and the steps proved done by any stand that fits. Exactly, from the settings: each
   has a chance, and none under one asking in 250 (the rarest is a far step the ledger never
   asks, 1 in 175). And by the days played above: nothing is offered that the rule does not
   allow, and every option with a chance of 1 in 20 or more was met. */
const allowedBeside = new Map();
for (const name of names) {
  const steps = stepsOf(name);
  for (const step of askable(name, steps)) {
    const { later, stands } = candidates(name, steps, step.number);
    const fit = later.length > 0 ? stands : stands.filter((x) => x.done.length >= CHOICES - 1);
    const ways = settings(name, steps, step.number);
    const chance = (why, n) => ways.filter((w) => w.beside.some((o) => o.step === n && o.why === why)).reduce((sum, w) => sum + w.chance, 0);
    for (const l of later) allowedBeside.set(`${name} ${step.number} later ${l.number}`, { name, step: l.number, chance: chance("later", l.number) });
    for (const stand of fit) for (const x of stand.done) allowedBeside.set(`${name} ${step.number} done ${x.number}`, { name, step: x.number, chance: chance("done", x.number) });
    assert.equal(new Set(ways.flatMap((w) => w.beside.map((o) => `${o.why} ${o.step}`))).size, [...allowedBeside.keys()].filter((k) => k.startsWith(`${name} ${step.number} `)).length, `${name} ${step.number}: a setting shows a step the rule does not allow`);
  }
}
assert.equal(allowedBeside.size, 712, "the wrong options there are to meet on the 21 checklists");
const rarest = Math.min(...[...allowedBeside.values()].map((o) => o.chance));
assert.ok(rarest > 1 / 250, `the rarest option is met once in ${(1 / rarest).toFixed(0)} askings of its question`);
assert.deepEqual([...offered].filter((k) => !allowedBeside.has(k)), [], "an option is offered that the rule does not allow");
const casedKinds = new Set(bookable.map((p) => p.procedure));
assert.deepEqual([...allowedBeside].filter(([k, o]) => o.chance >= 1 / 20 && casedKinds.has(o.name) && !offered.has(k)).map(([k]) => k), [], "an option the rule gives one chance in twenty is never offered");
assert.ok(offered.size > 600, `${offered.size} of them were met on the 19 checklists with a case`);

/* The steps that are asked and stand beside no other question: on screen, each is always
   the answer. Seven wipes before a test (nothing is read as coming before one, and a wipe is
   never "done"), and the visual field's order check and identity, which have each other
   and one explaining to stand beside. */
const besideSomething = new Set([...allowedBeside.values()].map((o) => `${o.name} ${o.step}`));
assert.deepEqual(names.flatMap((name) => nums(askable(name, stepsOf(name))).filter((n) => !besideSomething.has(`${name} ${n}`)).map((n) => `${name} ${n}`)), [
  "Auto Kerato-Refractometry (SOP) 8", "Cirrus OCT 8", "Distance Vision Testing LogMAR 7", "Humphrey Visual Field 1", "Humphrey Visual Field 3", "Ishihara Colour Vision Testing 4",
  "Near Vision Testing (SOP) 7", "Non-Contact Tonometry 6", "Non-Contact Tonometry (SOP) 7",
]);

/* ── 2d · how a question is set ── */
/* Its settings, to the number, on a made-up checklist. 1 is asked with 2, 3, 4 and 5 after
   it; 2 is asked with 3 and 5 after it. A step counts one over the number of questions it
   can stand beside (2: one; 3 and 5: two; 4: one), an eighth of that if the ledger never
   asks it (3, 4 and 5), and half for each place down the list. So beside 1: step 2 counts
   1, step 3 1/16 halved, step 4 1/8 quartered, step 5 1/16 cut to an eighth. A pair is as
   likely as the two multiplied: 128, 128, 32, 4, 1 and 1 inParts of 294. */
assert.deepEqual([RARE, HALVINGS], [8, 3]);
const WEIGHED = toy("x", plain, [{ step: 1, later: [2, 3, 4, 5], done: [] }, { step: 2, later: [3, 5], done: [1] }]);
const inParts = (ways, of) => ways.map((w) => [w.after?.number ?? null, ...w.beside.map((o) => `${o.step}${o.why[0]}`), Math.round(w.chance * of * 1e9) / 1e9]);
assert.deepEqual(inParts(settings("x", plain, 1, WEIGHED), 294), [[null, "2l", "3l", 128], [null, "2l", "4l", 128], [null, "2l", "5l", 32], [null, "3l", "4l", 4], [null, "3l", "5l", 1], [null, "4l", "5l", 1]]);
assert.deepEqual(inParts(settings("x", plain, 2, WEIGHED), 1), [[1, "3l", "5l", 1]], "one way: 1 is named, and is not an option");
assert.deepEqual(settings("x", plain, 3, WEIGHED), [], "a step that is not asked has none");
assert.throws(() => settings("x", plain, 9, WEIGHED), RangeError);
/* Past the fourth place a step counts as the fourth does. Seven steps, the first asked and
   the rest after it, none of them asked: 1, 1/2, 1/4, 1/8, 1/8, 1/8. */
const sevenSteps = Array.from({ length: 7 }, (_, i) => ({ number: i + 1, action: `Act ${i + 1}`, critical: false, category: "clinical_assessment" }));
const FAR = toy("y", sevenSteps, [{ step: 1, later: [2, 3, 4, 5, 6, 7], done: [] }]);
const farWays = new Map(settings("y", sevenSteps, 1, FAR).map((w) => [w.beside.map((o) => o.step).join(" "), w.chance]));
assert.equal(farWays.size, 15);
const alike = (x, y) => Math.abs(x - y) < 1e-12;
assert.ok(alike(farWays.get("2 3") / farWays.get("2 4"), 2) && alike(farWays.get("2 4") / farWays.get("2 5"), 2) && alike(farWays.get("2 5"), farWays.get("2 6")) && alike(farWays.get("2 6"), farWays.get("2 7")), "halved three times and no more");
assert.ok(alike(farWays.get("5 6"), farWays.get("6 7")));
/* The stands that fit are each as likely as another, whatever their steps weigh; under one
   stand a pair is as likely as its weights multiplied. 5 can stand after 3 (which proves 1
   and 2) or after 4 (which proves 1, 2 and 3): half each. 1 and 2 can stand beside two
   questions (4 and 5) and 3 beside one, so under 4 a pair with 3 in it is twice as likely
   as 1 with 2: a tenth, a fifth and a fifth. */
const STANDS = toy("x", plain, [{ step: 5, later: [], done: [1, 2, 3, 4] }, { step: 3, later: [], done: [1, 2] }, { step: 4, later: [], done: [1, 2, 3] }]);
const fiveWays = settings("x", plain, 5, STANDS);
assert.deepEqual(fiveWays.map((w) => [w.after.number, w.beside.map((o) => o.step).join(" ")]), [[3, "1 2"], [4, "1 2"], [4, "1 3"], [4, "2 3"]]);
assert.ok(fiveWays.every((w) => w.beside.every((o) => o.why === "done")));
assert.deepEqual(nums(askable("x", plain, STANDS)), [4, 5], "3 has nothing to prove a step by");
assert.ok(alike(fiveWays[0].chance, 1 / 2), "the stand after 3 has one pair, and half the chance");
assert.ok(alike(fiveWays[1].chance, 1 / 10) && alike(fiveWays[2].chance, 1 / 5) && alike(fiveWays[3].chance, 1 / 5));
/* One of each kind: the "not yet" and the "done" are drawn apart, by their own weights. */
const MIXED = toy("x", plain, [{ step: 1, later: [2], done: [] }, { step: 2, later: [3], done: [1] }, { step: 3, later: [4, 5], done: [1, 2] }]);
assert.deepEqual(inParts(settings("x", plain, 3, MIXED), 3), [[2, "4l", "1d", 2], [2, "5l", "1d", 1]], "5 is a place further than 4: half as likely");
/* A real one, to the number. I-Care's order check (6) has the explaining (9), the
   measurement (12) and the record (14) after it. 9 is asked and stands beside this question
   alone: 1. 12 stands beside three questions and is not asked (the ledger lists it, and
   it has no fair question of its own): 1/24, halved. 14 is asked and stands beside three:
   1/3, quartered. In parts of 61: 12, 48 and 1. */
assert.deepEqual(inParts(settings(ICARE, icare, 6), 61), [[null, "9l", "12l", 12], [null, "9l", "14l", 48], [null, "12l", "14l", 1]]);
/* Halved by the place in the question's own list, not by how far down the checklist the
   step is: 1 has 2, 4 and 5 after it (3 is not listed), none of them asked, each beside this
   question alone. 1, 1/2 and 1/4: the pairs are 4, 2 and 1 parts of 7. */
assert.deepEqual(inParts(settings("x", plain, 1, toy("x", plain, [{ step: 1, later: [2, 4, 5], done: [] }])), 7), [[null, "2l", "4l", 4], [null, "2l", "5l", 2], [null, "4l", "5l", 1]]);
/* The whole rule worked out again here, from what `candidates` and `askable` give, for every
   question of the 21 checklists: a "done" step's weight in a question of one of each kind,
   a step beside five questions or more, a step never asked, every stand. */
let weighed = 0;
for (const name of names) {
  const steps = stepsOf(name);
  const can = nums(askable(name, steps));
  const besideEach = can.map((n) => candidates(name, steps, n));
  const weightOf = (n) => (can.includes(n) ? 1 : 1 / 8) / besideEach.filter((c) => nums(c.later).includes(n) || c.stands.some((x) => nums(x.done).includes(n))).length;
  can.forEach((n, at) => {
    const { later, done, stands } = besideEach[at];
    const notYet = nums(later).map((x, i) => [`${x}l`, weightOf(x) / [1, 2, 4, 8][Math.min(i, 3)]]);
    const fit = later.length > 0 ? stands : stands.filter((x) => x.done.length >= 2);
    const two = (list) => list.flatMap((x, i) => list.slice(i + 1).map((y) => [x, y]));
    const groups = fit.length === 0 ? [[done.length > 0 ? done[done.length - 1].number : null, two(notYet)]] : fit.map((x) => {
      const behind = nums(x.done).map((d) => [`${d}d`, weightOf(d)]);
      return [x.after.number, later.length > 0 ? notYet.flatMap((l) => behind.map((d) => [l, d])) : two(behind)];
    });
    const want = new Map();
    for (const [after, sets] of groups) {
      const total = sets.reduce((sum, [x, y]) => sum + x[1] * y[1], 0);
      for (const [x, y] of sets) want.set(`${after} ${x[0]} ${y[0]}`, (x[1] * y[1]) / total / groups.length);
    }
    const got = new Map(settings(name, steps, n).map((w) => [`${w.after?.number ?? null} ${w.beside.map((o) => `${o.step}${o.why[0]}`).join(" ")}`, w.chance]));
    assert.deepEqual([...got.keys()].sort(), [...want.keys()].sort(), `${name} ${n}: its settings`);
    for (const [key, chance] of want) assert.ok(alike(got.get(key), chance), `${name} ${n} set as ${key}: ${got.get(key)}, where the rule gives ${chance}`);
    weighed += want.size;
  });
}
assert.ok(weighed > 1500, `${weighed} settings weighed`);
/* On the real checklists every question's settings add up to one, and none has no chance. */
for (const name of names) {
  const steps = stepsOf(name);
  for (const step of askable(name, steps)) {
    const ways = settings(name, steps, step.number);
    assert.ok(ways.length > 0 && ways.every((w) => w.chance > 0 && w.beside.length === CHOICES - 1), `${name} ${step.number}`);
    assert.ok(alike(ways.reduce((n, w) => n + w.chance, 0), 1), `${name} ${step.number}: the chances add up to one`);
  }
  for (const step of steps) if (!nums(askable(name, steps)).includes(step.number)) assert.deepEqual(settings(name, steps, step.number), []);
}
/* And the plan draws by them. Dilation's drop (12) on 12,000 seeds: each of its settings is
   met about as often as its chance says (within four standard deviations). */
const dropWays = settings("Eye Drop Instillation and Dilation", dilation, 12);
const dropMet = new Map();
let dropAsked = 0;
for (let i = 0; i < 12000; i += 1) {
  const [d] = planDay([dilationCase], seedOf(`set ${i}`)).visits[0].decisions;
  if (d.step !== 12) continue;
  dropAsked += 1;
  const key = `${d.after} ${d.options.filter((o) => o.why !== "next").map((o) => o.step).sort((x, y) => x - y).join(" ")}`;
  dropMet.set(key, (dropMet.get(key) ?? 0) + 1);
}
assert.ok(dropAsked > 1000 && dropWays.length >= 10, `the drop was asked ${dropAsked} times and has ${dropWays.length} settings`);
for (const w of dropWays) {
  const key = `${w.after.number} ${w.beside.map((o) => o.step).sort((x, y) => x - y).join(" ")}`;
  const want = dropAsked * w.chance;
  assert.ok(Math.abs((dropMet.get(key) ?? 0) - want) < 4 * Math.sqrt(want * (1 - w.chance)) + 1, `the drop set as ${key}: ${dropMet.get(key) ?? 0} times, where its chance gives ${want.toFixed(0)}`);
}
assert.ok(Math.max(...dropWays.map((w) => w.chance)) / Math.min(...dropWays.map((w) => w.chance)) > 3, "and its settings are not all alike, so the check above can tell a weighted draw from an even one");

/* ── 2c · what many days give away ── */
/* Two students who know no eye care, each over 32 days of eight patients, scored on days 28
   to 32. A tie is a coin.
   - "often": remembers, for every sentence seen as an option, how often it was the answer,
     and picks the one that was most often (a sentence not yet seen counts as a third).
   - "ever": remembers only which sentences have been an answer, and picks one of those.
   And one who has never seen the game: where no step is named as done the answer is the
   earliest of three, so a list of words written blind ("greet" is early, "record" is late)
   picks the option that sounds earliest.
   Before, "often" was right 55% of the time, "ever" 40%, and the word list 66% where no
   step is named. Now 46%, 37% and 43%. The ledger's readings carried through (a before b
   and b before c: a before c, each pair read) set steps that had only ever been answers
   beside other questions, and the draw did the rest (a step counts less the more questions
   it can stand beside, a step never asked an eighth, a "not yet" step half for each place
   down the list). I had set myself under 45% for the first and the last (solo/BACKLOG.md,
   item 6, phase 2c-iv): the word list is there and "often" is a point short. Held on both
   sides, so that a change either way is seen and this stops saying so once it is no
   longer true.
   These three students are not the ceiling. Three more are played here, and none of them
   is near chance (solo/JOURNAL.md, 2026-12-24, forty-ninth and fiftieth runs):
   - "apart": the "often" memory kept apart for questions with and without a step named,
     which is on screen. 72% by day 30: 95% where no step is named and 63% where one is.
     Within a checklist none of the "not yet" steps beside a question with no step named
     is ever the answer to one (across checklists, one sentence that the two eye-drop
     checklists share is both). So this student knows nothing of order: it has learnt
     which sentences are answers. The 46% of "often" was the two memories spoiling each
     other, not a fair draw.
   - "pair": remembers, for each step named (or none), which sentence was the answer, and
     picks the one that was most often. 81%. That is an answer key filling up: the review
     found it right 96 times in 100 where the pair had been met and 29 where it had not.
   - "fitted": has never played, and has read the other twenty checklists. Each word has
     a place (0 where a checklist opens, 1 where it ends: the mean over the steps of the
     other twenty that have it, for a word in two or more), and a sentence the mean of its
     words'. Where no step is named it picks the sentence that sounds earliest, 88%; where
     one is, the earliest that sounds later than the step named, 68%. Some of the other
     twenty's sentences are this checklist's own, word for word: with those left out of
     the fit the review measured 69% overall.
   A question comes out one of four ways, counted below: no step named and the answer the
   first of the three in the checklist's order (30% of questions); a step named and the
   answer the first (26%), the middle (one "done" beside it, 25%) or the last (two "done",
   19%). I tried four other ways of setting the questions against these students (the
   openers never asked; any step with two "not yet" steps asked half the time with no
   step named, or every time; both): "apart" stayed between 63% and 81% and "fitted"
   between 68% and 78%. So I stopped trying to close them by the draw. A right answer
   here cannot tell a student who knows the order from one who remembers the key or how
   visits tend to go, and that is the reason the score is not kept: a day's result is the
   day's, and no number here is evidence that a student knows eye care
   (docs/design-locks.md, "A day in the clinic", criterion 11). All of it is held on both
   sides, so that a change to the draw or the ledger shows here and the sentences above
   stop being printed once they are false. And nine steps are only ever the answer
   (below). */
const EARLY = ["introduce", "greet", "identity", "identify", "wash", "switch on", "explain", "confirm", "request", "prepare", "seat", "ask", "check", "remove the dust", "consent", "allerg"];
const LATE = ["record", "document", "file", "print", "save", "disinfect", "clean", "wipe", "switch off", "dispose", "discard", "thank", "inform", "advise", "repeat", "left eye", "result", "review", "at the end"];
const sounds = (text) => { const e = EARLY.filter((w) => text.includes(w)).length, l = LATE.filter((w) => text.includes(w)).length; return e + l === 0 ? 0.5 : l / (e + l); };
const best = (values) => { const top = Math.max(...values); return values.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0); };
const tally = { often: [0, 0], ever: [0, 0], words: [0, 0] };
/* "apart", "pair" and "fitted", each counted over all questions, those with no step named
   (`bare`) and those with one (`named`). */
const told2 = {};
/* How each question was set: which of the three, in the checklist's order, the answer is. */
const forms = { "none named, first": 0, "one named, first": 0, "one named, middle": 0, "one named, last": 0 };
const count2 = (who, form, got) => { for (const k of [who, `${who} ${form}`]) { told2[k] ??= [0, 0]; told2[k][0] += got; told2[k][1] += 1; } };
const wordsOf = (text) => text.match(/[a-z']+/g) ?? [];
/* For each checklist, the places of words in the other twenty. */
const PLACES = new Map(names.map((name) => {
  const sums = new Map();
  for (const other of names) {
    if (other === name) continue;
    const steps = stepsOf(other);
    steps.forEach((x, i) => { for (const w of new Set(wordsOf(said(x.action)))) { const e = sums.get(w) ?? [0, 0]; sums.set(w, [e[0] + i / (steps.length - 1), e[1] + 1]); } });
  }
  return [name, new Map([...sums].filter(([, [, n]]) => n >= 2).map(([w, [sum, n]]) => [w, sum / n]))];
}));
const PLACED = new Map();
const placeOf = (procedure, text) => {
  const key = `${procedure} > ${text}`;
  if (!PLACED.has(key)) { const at = wordsOf(text).map((w) => PLACES.get(procedure).get(w)).filter((v) => v !== undefined); PLACED.set(key, at.length === 0 ? 0.5 : at.reduce((a, b) => a + b, 0) / at.length); }
  return PLACED.get(key);
};
/* Spelled out once, so that the list is not only its own arithmetic: read from the other
   twenty checklists, "identity" is checked as a visit opens and "disinfect" comes near its
   end. */
const DILATION = "Eye Drop Instillation and Dilation";
const placed = (w) => PLACES.get(DILATION).get(w);
assert.ok(placed("identity") > 0.05 && placed("identity") < 0.2 && placed("disinfect") > 0.75 && placed("disinfect") < 0.95, `the fitted list's places: ${placed("identity")}, ${placed("disinfect")}`);
const STUDENTS = 150;
const SCORED = 28;
const UNTIL = 32;
let everWrong = 0;
let neverAsked = 0;
for (let student = 0; student < STUDENTS; student += 1) {
  const memory = new Map();
  const apart = new Map();
  const pair = new Map();
  for (let d = 1; d <= UNTIL; d += 1) {
    const seed = seedOf(`student ${student} day ${d}`);
    const seen = [];
    for (const { patient, decisions: [q] } of planDay(pickPatients(real, seed), seed).visits) {
      const text = new Map(patient.steps.map((x) => [x.number, said(x.action)]));
      const options = q.options.map((o) => text.get(o.step));
      const right = q.options.findIndex((o) => o.why === "next");
      const score = (picks) => (picks.includes(right) ? 1 / picks.length : 0);
      const form = q.after === null ? "bare" : "named";
      const dones = q.options.filter((o) => o.why === "done").length;
      forms[q.after === null ? "none named, first" : `one named, ${["first", "middle", "last"][dones]}`] += 1;
      const named = q.after === null ? "" : text.get(q.after);
      const places = options.map((k) => placeOf(patient.procedure, k));
      const from = q.after === null ? -1 : placeOf(patient.procedure, named);
      count2("fitted", form, score(best(places.map((v) => (v > from ? -v : -2)))));
      if (d >= SCORED) {
        count2("apart", form, score(best(options.map((k) => { const [was, shown] = apart.get(`${form} ${k}`) ?? [0, 0]; return (was + 1) / (shown + 3); }))));
        count2("pair", form, score(best(options.map((k) => pair.get(`${named} > ${k}`) ?? 0))));
        tally.often[0] += score(best(options.map((k) => { const [was, shown] = memory.get(k) ?? [0, 0]; return (was + 1) / (shown + 3); })));
        tally.ever[0] += score(best(options.map((k) => ((memory.get(k)?.[0] ?? 0) > 0 ? 1 : 0))));
        tally.often[1] += 1;
        tally.ever[1] += 1;
      }
      if (q.after === null) {
        tally.words[0] += score(best(options.map((k) => -sounds(k))));
        tally.words[1] += 1;
      }
      for (const o of q.options) if (o.why !== "next") { everWrong += 1; if (!met.has(`${patient.procedure} ${o.step}`)) neverAsked += 1; }
      seen.push([options, right, form, named]);
    }
    /* What a day's verdicts print is remembered at the day's end. */
    for (const [options, right, form, named] of seen) {
      options.forEach((k, i) => { for (const [book, key] of [[memory, k], [apart, `${form} ${k}`]]) { const c = book.get(key) ?? [0, 0]; book.set(key, [c[0] + (i === right ? 1 : 0), c[1] + 1]); } });
      const key = `${named} > ${options[right]}`;
      pair.set(key, (pair.get(key) ?? 0) + 1);
    }
  }
}
const rate = (t) => tally[t][0] / tally[t][1];
const many = `by day 30 "often" ${(100 * rate("often")).toFixed(1)}%, "ever" ${(100 * rate("ever")).toFixed(1)}%; a blind word list where no step is named ${(100 * rate("words")).toFixed(1)}%; ${(100 * neverAsked / everWrong).toFixed(0)}% of wrong options are steps never asked`;
assert.ok(tally.often[1] === STUDENTS * (UNTIL - SCORED + 1) * PATIENTS && tally.words[1] > 5000, "the students played");
assert.ok(rate("often") < 0.48 && rate("ever") < 0.39 && rate("words") < 0.48, many);
assert.ok(rate("often") > 0.42 && rate("words") > 0.4, `better than I wrote above: say so there, in the engine and in the backlog (${many})`);
const rate2 = (k) => told2[k][0] / told2[k][1];
const p2 = (k) => `${(100 * rate2(k)).toFixed(1)}%`;
const ceilings = `"apart" ${p2("apart")} (no step named ${p2("apart bare")}, one named ${p2("apart named")}), "pair" ${p2("pair")}, "fitted" ${p2("fitted")} (${p2("fitted bare")}, ${p2("fitted named")})`;
assert.ok(told2.apart[1] === tally.often[1] && told2.pair[1] === tally.often[1] && told2.fitted[1] === STUDENTS * UNTIL * PATIENTS && told2["apart bare"][1] > 1000, "the three were played");
/* The four ways a question comes out, by their shares of all the questions drawn. */
const shares = Object.entries(forms).map(([k, n]) => `${k} ${(100 * n / told2.fitted[1]).toFixed(0)}%`).join(", ");
const shareOf = (k) => forms[k] / told2.fitted[1];
assert.ok(Object.values(forms).reduce((a, b) => a + b, 0) === told2.fitted[1], "every question is one of the four");
assert.ok(Math.abs(shareOf("none named, first") - 0.30) < 0.03 && Math.abs(shareOf("one named, first") - 0.26) < 0.03 && Math.abs(shareOf("one named, middle") - 0.25) < 0.03 && Math.abs(shareOf("one named, last") - 0.19) < 0.03, `how the questions come out has moved: say so above, in the engine and in the lock (${shares})`);
const within = (k, low, high) => rate2(k) > low && rate2(k) < high;
assert.ok(within("apart", 0.70, 0.76) && within("apart bare", 0.92, 0.98) && within("apart named", 0.61, 0.67), `the memory kept apart has moved: say so above, in the engine and in the lock (${ceilings})`);
assert.ok(within("pair", 0.78, 0.84), `the answer key remembered has moved: say so above, in the engine, in the lock and in the backlog (${ceilings})`);
assert.ok(within("fitted", 0.71, 0.77) && within("fitted bare", 0.85, 0.91) && within("fitted named", 0.65, 0.71), `the fitted word list has moved: say so above, in the engine and in the lock (${ceilings})`);

/* One day's plan written out, so that a change to the dice (one roll more or fewer) is seen
   even where every rule still holds. */
const written = (day) => day.visits.map((v) => v.decisions.map((d) => `${d.step}: ${d.after}>${d.options.map((o) => `${o.step}${o.why[0]}`).join(" ")}`).join(" | ")).join(" / ");
assert.equal(written(planDay([nctCase, history], 7)), "24: 7>1d 24n 3d / 3: 1>9l 3n 28l");

console.log(`clinic day logic: all assertions passed (a student who knows nothing: ${told}; a sentence met earlier in ${(100 * share).toFixed(1)}% of questions, memory right ${(100 * carried).toFixed(1)}% there; ${many}; ${ceilings}; the answer is: ${shares})`);
