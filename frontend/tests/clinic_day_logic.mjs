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
 *    step beside the one asked) on the side of it the ledger read. A question left with
 *    fewer than two beside it is not asked.
 * 2. A plan is made again from its seed. Every option is a step of that patient's checklist,
 *    one is next, and the questions are half critical steps and half not where the ledger
 *    has that many of each.
 * 3. The clock is the clinic's. A patient answered right and in time takes exactly the minutes
 *    the case gives, so a perfect day ends on time and nobody waits. A wrong answer costs the
 *    step again, a slow one too, and the patients behind wait that long.
 * 4. Every decision counts the same, and a critical step missed, by a wrong choice or by "not
 *    sure", is a patient not safe.
 * 5. The day's patients are picked from a seed, a different procedure each where there are
 *    enough.
 *
 * Run: node --experimental-strip-types frontend/tests/clinic_day_logic.mjs */
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  ALLOWANCE, CHOICES, DECISIONS, LEDGER, PATIENTS,
  answer, askable, candidates, clock, facing, open, pickPatients, planDay, seedOf, summary, waiting,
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

/* The cases that name one of those checklists: the day's real patients. */
const cases = readdirSync(path.join(ROOT, "cases")).filter((f) => f.endsWith(".json")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(ROOT, "cases", f), "utf8")));
const real = cases.filter((c) => names.includes(c.checklist_procedure)).map((c) => ({
  id: c.case_id, name: c.patient.name, procedure: c.checklist_procedure, minutes: c.estimated_minutes, steps: stepsOf(c.checklist_procedure),
}));
assert.equal(real.length, 70, "70 cases name a checklist in the snapshot");
/* Every one of them can be booked: the ledger gives each checklist a patient's questions. */
const bookable = real;

const words = (s) => s.action.toLowerCase().replace(/\s+/g, " ").trim();
const nums = (steps) => steps.map((s) => s.number);

/* ── 1 · what may stand beside the next step ── */
assert.equal(CHOICES, 3, "three options a question: a phone shows three long steps without a scroll");
assert.equal(DECISIONS, 4, "four questions a patient");
assert.equal(PATIENTS, 4, "four patients a day: sixteen questions");
assert.equal(ALLOWANCE, 30, "thirty seconds a question: sixteen fit eight minutes");

/* The whole ledger, on the checklists it was read from: the steps asked are the ledger's, the
   steps beside each are the ledger's, and there is no other. */
let listed = 0;
for (const name of names) {
  const steps = stepsOf(name);
  const entry = entryOf(name);
  assert.deepEqual(nums(askable(name, steps)), entry.asks.map((a) => a.step), `${name}: the steps asked are the ledger's, in the checklist's order`);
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
assert.deepEqual(candidates("Eye Drop Instillation and Dilation", dilation, 10), { later: [], done: [] }, "seating is not asked");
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
assert.deepEqual(nums(askable("Humphrey Visual Field", humphrey)), [1, 3, 4, 13]);
assert.deepEqual(nums(candidates("Humphrey Visual Field", humphrey, 13).done), [1, 3, 6, 7]);
/* What the review of the ledger took out, held by number. Non-contact tonometry: "around three
   readings" (17) is the pressing of 16 again, and the two wipes are not set against each other. */
const nct = stepsOf("Non-Contact Tonometry");
assert.deepEqual(nums(candidates("Non-Contact Tonometry", nct, 16).later), [21, 22, 24]);
assert.deepEqual(candidates("Non-Contact Tonometry", nct, 17), { later: [], done: [] });
assert.deepEqual([nums(candidates("Non-Contact Tonometry", nct, 6).later), nums(candidates("Non-Contact Tonometry", nct, 6).done)], [[16, 24], []]);
/* History taking: no question of the interview is itself asked. */
assert.deepEqual(nums(askable("History Taking", stepsOf("History Taking"))), [1, 3, 4, 28, 29]);
/* How many steps of each checklist can be asked, written down so a change to the ledger or
   the snapshot is seen. 150 of 388. */
assert.deepEqual(Object.fromEntries(names.map((n) => [n, askable(n, stepsOf(n)).length])), {
  "Aberrometry Investigation": 8, "Amsler Grid Testing": 7, "Auto Kerato-Refractometry (SOP)": 7, "Basic Biometry": 6, "Cirrus OCT": 6,
  "Cornea Topography": 5, "Distance Vision Testing LogMAR": 9, "Endothelial Cell Count Investigation": 10, "Eye Drop Instillation and Dilation": 10,
  "Flare Cell Measurement Investigation": 9, "History Taking": 5, "Humphrey Visual Field": 4, "I-Care Competency": 5, "Instillation of Eye Drops": 8,
  "Ishihara Colour Vision Testing": 7, "Lens Meter Investigation": 5, "Macula Potential (Acuity Test) Investigation": 9, "Near Vision Testing (SOP)": 8,
  "Non-Contact Tonometry": 10, "Non-Contact Tonometry (SOP)": 7, "PFAER and Fall Risk Assessment": 5,
});
assert.deepEqual(askable("A checklist nobody has read", lens), [], "a checklist the ledger does not have is not asked");

/* A checklist that is no longer the one that was read. I-Care: 6 has 12 and 14 after it;
   12 has 14 after it and 6, 7 and 8 behind. */
const ICARE = "I-Care Competency";
const icare = stepsOf(ICARE);
assert.deepEqual(nums(askable(ICARE, icare)), [6, 8, 9, 12, 14]);
assert.deepEqual(nums(candidates(ICARE, icare, 6).later), [12, 14]);
assert.deepEqual([nums(candidates(ICARE, icare, 12).later), nums(candidates(ICARE, icare, 12).done)], [[14], [6, 7, 8]]);
const edit = (steps, number, change) => steps.map((s) => (s.number === number ? { ...s, ...change } : s));
/* A sentence that changed is shown nowhere: not asked, and beside nothing. */
const reworded = edit(icare, 14, { action: "Document the IOP reading and the time onto the EMR." });
assert.deepEqual(nums(askable(ICARE, reworded)), [9, 12], "14 is not asked, and 6 and 8 are left with one step beside them");
assert.deepEqual([nums(candidates(ICARE, reworded, 12).later), nums(candidates(ICARE, reworded, 12).done)], [[], [6, 7, 8]]);
assert.deepEqual(candidates(ICARE, reworded, 6), { later: [], done: [] });
/* A step beside a question is held to its quote like the step asked: 7 stands behind 12. */
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to the patient." }), 12).done), [6, 8], "one word more");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to patient" }), 12).done), [6, 8], "a full stop less");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 7, { action: "Introduce self to patient. Smile." }), 12).done), [6, 8], "the same beginning");
assert.deepEqual(nums(candidates(ICARE, edit(icare, 14, { action: `${icare[13].action} Sign it.` }), 12).later), []);
/* Capitals and spacing are not a change of sentence. */
const respaced = edit(icare, 14, { action: `  ${icare[13].action.toUpperCase().replace(/ /g, "  ")} ` });
assert.deepEqual(nums(askable(ICARE, respaced)), [6, 8, 9, 12, 14]);
/* A step taken out is like one that changed. */
assert.deepEqual(nums(askable(ICARE, icare.filter((s) => s.number !== 14))), [9, 12]);
/* Words the checklist now has twice are shown nowhere: nobody could tell the two apart. */
const doubled = [...icare, { ...icare[5], number: 15 }];
assert.deepEqual(nums(askable(ICARE, doubled)), [8, 9, 12, 14], "6 is said twice: not asked");
assert.deepEqual(nums(candidates(ICARE, doubled, 9).done), [], "and beside nothing");
assert.deepEqual(nums(candidates(ICARE, doubled, 12).done), [7, 8]);
/* A "not yet" said twice is dropped like a "done" said twice, and capitals do not hide a twin. */
assert.deepEqual(nums(candidates(ICARE, [...icare, { ...icare[13], number: 15 }], 12).later), []);
assert.deepEqual(nums(candidates(ICARE, [...icare, { ...icare[13], number: 15, action: icare[13].action.toUpperCase() }], 12).later), []);
assert.deepEqual(nums(candidates(ICARE, [...icare, { ...icare[6], number: 15, action: `  ${icare[6].action.toLowerCase()}` }], 12).done), [6, 8]);
/* A "not yet" that has moved before the step asked is dropped, and a "done" moved after it. */
const early = [icare[13], ...icare.slice(0, 13)];
assert.deepEqual(nums(candidates(ICARE, early, 12).later), [], "14 now comes first");
assert.deepEqual(nums(askable(ICARE, early)), [9, 12], "14 itself has nothing behind it any more, and 6 and 8 have one step after them");
const lateSix = [...icare.filter((s) => s.number !== 6), icare[5]];
assert.deepEqual(nums(candidates(ICARE, lateSix, 12).done), [7, 8], "6 now comes last");
assert.deepEqual(nums(askable(ICARE, lateSix)), [8, 9, 12, 14], "and has nothing after it");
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

/* ── 2 · the plan ── */
const SEEDS = Array.from({ length: 60 }, (_, i) => seedOf(`day ${i}`));
assert.equal(seedOf("2026-12-24 a"), seedOf("2026-12-24 a"), "a seed is its text's");
assert.equal(seedOf("a"), 0xe40c292c, "FNV-1a, to the bit: a named day stays the day it was");
assert.notEqual(seedOf("2026-12-24 a"), seedOf("2026-12-24 b"));
assert.notEqual(seedOf("2026-12-24 a"), seedOf("2026-12-25 a"));
for (const text of ["", "a", "2026-12-24 a", "é漢"]) assert.ok(Number.isInteger(seedOf(text)) && seedOf(text) >= 0 && seedOf(text) <= 0xffffffff, "a seed is 32 bits");

const byNumber = (patient) => new Map(patient.steps.map((s) => [s.number, s]));
const place = [0, 0, 0];
let both = 0, oneSided = 0;
const beside = new Map();
const met = new Set();
const visitAsked = (day) => day.visits[0].decisions.map((d) => d.step);
/* Two checklists have no case yet (the endothelial cell count and the I-Care): a patient is
   made up for each, so every checklist is planned. */
const uncased = names.filter((n) => !real.some((p) => p.procedure === n));
assert.deepEqual(uncased, ["Endothelial Cell Count Investigation", "I-Care Competency"]);
const everyone = [...bookable, ...uncased.map((n) => ({ id: `none ${n}`, name: "-", procedure: n, minutes: 10, steps: stepsOf(n) }))];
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
      const { later, done } = candidates(patient.procedure, patient.steps, d.step);
      for (const o of d.options) {
        if (o.why === "later") assert.ok(nums(later).includes(o.step), "a \"not yet\" option is one the rule allows");
        if (o.why === "done") assert.ok(nums(done).includes(o.step), "a \"done\" option is one the rule allows");
      }
      /* One of each where the checklist has both, so a middle step is told from both sides. */
      const whys = d.options.map((o) => o.why).sort().join(" ");
      if (later.length > 0 && done.length > 0) { assert.equal(whys, "done later next", `${patient.id} ${d.step}: both sides exist and one is not used`); both += 1; }
      else { assert.ok(["later later next", "done done next"].includes(whys), whys); oneSided += 1; }
      place[d.options.findIndex((o) => o.why === "next")] += 1;
      const key = `${patient.procedure} ${d.step}`;
      if (!beside.has(key)) beside.set(key, { seen: new Set(), can: later.length > 0 && done.length > 0 ? later.length * done.length : later.length + done.length });
      beside.get(key).seen.add(d.options.filter((o) => o.why !== "next").map((o) => o.step).sort().join(" "));
      assert.equal(d.share * visit.decisions.length, patient.minutes * 60, "the questions share the patient's minutes evenly, in whole seconds");
      assert.ok(Number.isInteger(d.share));
    }
  }
}
assert.ok(both > 1000 && oneSided > 1000, `both kinds of question are met (${both}, ${oneSided})`);
/* The steps beside the next one are drawn, not the first that fit: a question with more than
   two to draw from is met with more than one pair. */
const drawn = [...beside.values()].filter((b) => b.can > 2);
assert.ok(drawn.length > 100 && drawn.filter((b) => b.seen.size > 1).length / drawn.length > 0.95, "the wrong options change from day to day");
/* Every question the ledger allows is met on some day. */
const allAsks = ledger.checklists.flatMap((c) => c.asks.map((a) => `${c.procedure} ${a.step}`));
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
for (const seed of SEEDS) for (const d of planDay([nctEdited], seed).visits[0].decisions) assert.ok(d.options.every((o) => o.step !== 24));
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
assert.equal(four.allowance, ALLOWANCE);
assert.deepEqual(four.visits.map((v) => v.patient.id), sample.map((p) => p.id), "the patients in the order given");
assert.deepEqual(sample.map((p) => p.minutes), [15, 15, 15, 15]);
assert.deepEqual(four.visits.map((v) => v.booked), [0, 900, 1800, 2700]);
assert.deepEqual(four.visits.flatMap((v) => v.decisions.map((d) => d.share)), Array(16).fill(225));
assert.equal(planDay(sample, 7, null).allowance, null, "a day with no time limit on a question");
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
const gapped = planDay([{ id: "gapped", name: "G", procedure: "x", minutes: 10, steps: gappedSteps }], 3, ALLOWANCE, GAPPED);
assert.deepEqual(gapped.visits[0].decisions.map((d) => d.step), [40, 10]);
assert.deepEqual(nums(facing(answer(open(gapped), null, 0)).done), [40], "and what is done is what comes before in that order");
/* A short checklist is asked as far as it goes: the toy ledger asks two of its steps. */
const short = planDay([{ id: "short", name: "S", procedure: "x", minutes: 10, steps: plain }], 3, ALLOWANCE, TOY);
assert.deepEqual(short.visits[0].decisions.map((d) => d.step), [1, 2]);
assert.deepEqual(short.visits[0].decisions.map((d) => d.share), [300, 300]);
assert.deepEqual(short.visits[0].decisions[0].options.map((o) => o.step).sort(), [1, 2, 3], "one side only: both of its steps");
const second = short.visits[0].decisions[1].options;
assert.equal(second.find((o) => o.why === "done").step, 1);
assert.ok([3, 5].includes(second.find((o) => o.why === "later").step));
assert.throws(() => planDay([{ id: "short", name: "S", procedure: "x", minutes: 10, steps: plain }], 3), RangeError, "without that ledger there is nothing to ask");
for (let n = 1; n <= DECISIONS; n += 1) for (const p of real) assert.ok(Number.isInteger((p.minutes * 60) / n), "any number of questions shares whole seconds");

/* ── 3 and 4 · the clock, the queue and the score ── */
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
assert.deepEqual(summary(start), { finished: false, asked: 0, right: 0, safe: 0, over: 0, patients: [], misses: [] });
const first = facing(start);
assert.equal(first.visit, 0);
assert.equal(first.index, 0);
assert.equal(first.patient, sample[0]);
assert.equal(first.decision, four.visits[0].decisions[0]);
assert.deepEqual(nums(first.done), nums(sample[0].steps.filter((s) => s.number < first.decision.step)), "what is done is every step before the one asked");
const perfect = play(four, (s) => answer(s, right(s), 5));
assert.equal(facing(perfect), null);
assert.equal(clock(perfect), 3600, "four patients of fifteen minutes: an hour");
const done = summary(perfect);
assert.equal(done.finished, true);
assert.equal(done.asked, 16);
assert.equal(done.right, 16);
assert.equal(done.safe, 4);
assert.equal(done.over, 0);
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
assert.deepEqual(slipped.patients.map((p) => [p.right, p.took, p.waited]), [[3, 1125, 0], [4, 900, 225], [4, 900, 225], [4, 900, 225]]);
assert.equal(slipped.misses.length, 1);
const miss = slipped.misses[0];
assert.equal(miss.patient, sample[0]);
assert.equal(miss.step.number, four.visits[0].decisions[1].step);
assert.equal(miss.chosen.number, four.visits[0].decisions[1].options.find((o) => o.why !== "next").step);
assert.equal(miss.why, four.visits[0].decisions[1].options.find((o) => o.why !== "next").why, "a miss says whether the step chosen was done already or not yet due");

/* A slow answer costs the same and is no miss. Thirty seconds is in time; past it is slow. */
const edge = play(four, (s, i) => answer(s, right(s), i === 0 ? 30 : 5));
assert.equal(clock(edge), 3600, "thirty seconds is in time");
const slow = play(four, (s, i) => answer(s, right(s), i === 0 ? 30.5 : 5));
assert.equal(clock(slow), 3825);
assert.equal(summary(slow).right, 16);
assert.deepEqual(summary(slow).misses, []);
assert.deepEqual(summary(slow).patients.map((p) => p.waited), [0, 225, 225, 225]);
/* Wrong and slow is both. */
assert.equal(clock(play(four, (s, i) => answer(s, i === 0 ? wrong(s) : right(s), i === 0 ? 31 : 5))), 3600 + 450);
/* The allowance is the day's own, and an answer in no time at all is an answer. */
const brisk = planDay(sample, 7, 10);
assert.equal(clock(play(brisk, (s) => answer(s, right(s), 10))), 3600);
assert.equal(clock(play(brisk, (s, i) => answer(s, right(s), i === 0 ? 11 : 0))), 3825);
/* With no allowance nothing is slow. */
assert.equal(clock(play(planDay(sample, 7, null), (s) => answer(s, right(s), 100000))), 3600);
/* "Not sure" is a miss with nothing chosen. */
const unsure = play(four, (s, i) => answer(s, i === 0 ? null : right(s), 5));
assert.equal(clock(unsure), 3825);
assert.equal(summary(unsure).misses[0].chosen, null);
assert.equal(summary(unsure).misses[0].why, "not-sure");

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
/* Even with the clock already past the last booking's end: fifteen answers wrong and slow. */
let late = open(four);
for (let i = 0; i < 15; i += 1) late = answer(late, wrong(late), 31);
assert.ok(clock(late) > 3600 && facing(late) !== null);
assert.equal(summary(late).over, 0);
assert.equal(summary(answer(late, right(late), 5)).over, 15 * 675 + 225 - 3600);
/* A miss names its own patient: the third's, here. */
const third = summary(play(four, (s, i) => answer(s, i === 9 ? wrong(s) : right(s), 5)));
assert.equal(third.misses[0].patient, sample[2]);
assert.deepEqual(third.patients.map((p) => p.right), [4, 4, 3, 4]);

/* A missed critical step is a patient not safe; a missed other step is only a miss. */
const mixed = bookable.find((p) => { const c = askable(p.procedure, p.steps).filter((s) => s.critical).length; return c > 0 && c < DECISIONS; });
assert.ok(mixed, "a case whose questions are critical and not");
const mixedDay = planDay([mixed], 11);
const stepOf = byNumber(mixed);
const criticalAt = mixedDay.visits[0].decisions.findIndex((d) => stepOf.get(d.step).critical);
const plainAt = mixedDay.visits[0].decisions.findIndex((d) => !stepOf.get(d.step).critical);
assert.ok(criticalAt >= 0 && plainAt >= 0);
const plainMiss = summary(play(mixedDay, (s, i) => answer(s, i === plainAt ? wrong(s) : right(s), 5)));
assert.deepEqual([plainMiss.safe, plainMiss.patients[0].safe, plainMiss.patients[0].missedCritical.length, plainMiss.misses.length], [1, true, 0, 1]);
const criticalMiss = summary(play(mixedDay, (s, i) => answer(s, i === criticalAt ? null : right(s), 5)));
assert.deepEqual([criticalMiss.safe, criticalMiss.patients[0].safe], [0, false]);
assert.deepEqual(nums(criticalMiss.patients[0].missedCritical), [mixedDay.visits[0].decisions[criticalAt].step]);
/* A wrong choice misses it as "not sure" does. */
const criticalWrong = summary(play(mixedDay, (s, i) => answer(s, i === criticalAt ? wrong(s) : right(s), 5)));
assert.deepEqual([criticalWrong.safe, nums(criticalWrong.patients[0].missedCritical)], [0, [mixedDay.visits[0].decisions[criticalAt].step]]);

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
const rand = () => { roll = (Math.imul(roll, 1103515245) + 12345) >>> 0; return roll / 4294967296; };
for (const seed of SEEDS) {
  const patients = pickPatients(bookable, seed);
  const day = planDay(patients, seed, seed % 3 === 0 ? null : ALLOWANCE);
  let state = open(day);
  let cost = 0, answered = 0, rights = 0;
  while (facing(state)) {
    const f = facing(state);
    assert.ok(clock(state) >= day.visits[f.visit].booked, "nobody is called before their booking");
    const r = rand();
    const chosen = r < 0.1 ? null : r < 0.6 ? f.decision.step : f.decision.options[Math.floor(rand() * CHOICES)].step;
    const seconds = rand() * 60;
    const isRight = chosen === f.decision.step;
    const isSlow = day.allowance !== null && seconds > day.allowance;
    cost += f.decision.share * (1 + (isRight ? 0 : 1) + (isSlow ? 1 : 0));
    answered += 1;
    rights += isRight ? 1 : 0;
    state = answer(state, chosen, seconds);
    assert.equal(clock(state), cost, "the clock is the sum of what the answers cost");
    for (const w of waiting(state)) assert.ok(w.since >= 0);
    const sum = summary(state);
    assert.equal(sum.asked, answered);
    assert.equal(sum.right, rights);
    assert.equal(sum.misses.length, answered - rights);
    assert.equal(sum.patients.reduce((n, p) => n + p.took, 0), cost, "the patients' times add up to the clock");
    assert.equal(sum.safe, sum.patients.filter((p) => p.safe).length);
    for (const p of sum.patients) {
      assert.ok(p.waited >= 0);
      assert.equal(p.safe, p.missedCritical.length === 0);
      assert.ok(p.missedCritical.every((s) => s.critical));
    }
    for (const m of sum.misses) assert.ok(m.chosen === null ? m.why === "not-sure" : ["later", "done"].includes(m.why));
  }
  const end = summary(state);
  assert.equal(end.finished, true);
  assert.equal(end.asked, day.visits.reduce((n, v) => n + v.decisions.length, 0));
  assert.equal(end.over, clock(state) - patients.reduce((n, p) => n + p.minutes * 60, 0));
  assert.ok(end.over >= 0);
  /* A patient waits exactly as long as the ones before ran over. */
  let late = 0;
  end.patients.forEach((p, i) => {
    assert.equal(p.waited, late, `patient ${i} waits what the patients before lost`);
    late += p.took - p.patient.minutes * 60;
  });
}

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
assert.equal(pickPatients(real, 1, 100).length, 70);
assert.deepEqual(pickPatients([thin], 1), []);
assert.deepEqual(pickPatients(real.slice(0, 2), 1).length, 2, "fewer cases than a day: all of them");
assert.equal(pickPatients(real, 5, 6).length, 6, "a longer day when asked for");

console.log("clinic day logic: all assertions passed");
