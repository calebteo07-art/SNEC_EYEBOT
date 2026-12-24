/* A day in the clinic: the engine's rules (src/components/clinic/day.ts).
 *
 * The day is a list of booked patients, each a case with its own checklist. For each one the
 * engine asks a few times "what comes next?", and a clinic clock runs on the answers. This
 * holds the rules to the real checklists (the snapshot in tests/fixtures, with the server's
 * phases from _clinic_phases.json, itself held by tests/cases/test_clinic_day_phases.py) and
 * to the cases in cases/ that name one of them.
 *
 * 1. The wrong options are steps of the same
 *    checklist from another phase: one that is not due yet (an act on the patient, or what
 *    follows it), or one already done. Never a step one may rightly repeat (cleaning hands,
 *    reassuring), and never words the checklist has twice. A checklist without all three
 *    phases is not asked. This is a floor and not yet fair enough for a student: day.ts says
 *    what a reading of the sentences found.
 * 2. A plan is made again from its seed. Every option is a step of that patient's checklist,
 *    one is next, and the critical steps are asked before any other.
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
  ALLOWANCE, CHOICES, DECISIONS, PATIENTS,
  answer, askable, candidates, clock, facing, open, pickPatients, planDay, seedOf, summary, waiting,
} from "../src/components/clinic/day.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const snapshot = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/procedure_checklists.json"), "utf8"));
const phases = JSON.parse(readFileSync(path.join(import.meta.dirname, "_clinic_phases.json"), "utf8"));
const stepsOf = (name) => {
  const c = snapshot.find((x) => x.procedure_name === name);
  return c.steps.map((s, i) => ({ number: s.step_number, action: s.action, critical: s.critical, category: s.category, phase: phases[name][i] }));
};
const names = snapshot.map((c) => c.procedure_name);
assert.equal(names.length, 21, "the snapshot's 21 checklists");
assert.deepEqual(Object.keys(phases).sort(), [...names].sort(), "a list of phases for each");

/* The cases that name one of those checklists: the day's real patients. */
const cases = readdirSync(path.join(ROOT, "cases")).filter((f) => f.endsWith(".json")).sort()
  .map((f) => JSON.parse(readFileSync(path.join(ROOT, "cases", f), "utf8")));
const real = cases.filter((c) => names.includes(c.checklist_procedure)).map((c) => ({
  id: c.case_id, name: c.patient.name, procedure: c.checklist_procedure, minutes: c.estimated_minutes, steps: stepsOf(c.checklist_procedure),
}));
assert.equal(real.length, 70, "70 cases name a checklist in the snapshot");
/* Two of them name the Humphrey visual field, which is not asked (section 1). */
const bookable = real.filter((p) => p.procedure !== "Humphrey Visual Field");
assert.equal(bookable.length, 68);

const words = (s) => s.action.toLowerCase().replace(/\s+/g, " ").trim();
const nums = (steps) => steps.map((s) => s.number);

/* ── 1 · what may stand beside the next step ── */
assert.equal(CHOICES, 3, "three options a question: a phone shows three long steps without a scroll");
assert.equal(DECISIONS, 4, "four questions a patient");
assert.equal(PATIENTS, 4, "four patients a day: sixteen questions");
assert.equal(ALLOWANCE, 30, "thirty seconds a question: sixteen fit eight minutes");

const LATER_OK = (cat) => cat.startsWith("clinical_") || ["medication", "post_procedure", "documentation"].includes(cat);
const DONE_NO = ["infection_control", "patient_education"];
for (const name of names) {
  const steps = stepsOf(name);
  const count = new Map();
  for (const s of steps) count.set(words(s), (count.get(words(s)) ?? 0) + 1);
  for (const step of steps) {
    const { later, done } = candidates(steps, step.number);
    for (const s of later) {
      assert.ok(s.phase > step.phase, `${name} ${step.number}: "not yet" is a step of a later phase (${s.number})`);
      assert.ok(LATER_OK(s.category), `${name} ${step.number}: "not yet" is an act on the patient or what follows it, never ${s.category} (${s.number})`);
    }
    for (const s of done) {
      assert.ok(s.phase < step.phase, `${name} ${step.number}: "done" is a step of an earlier phase (${s.number})`);
      assert.ok(!DONE_NO.includes(s.category), `${name} ${step.number}: a step one may rightly repeat is never "done" (${s.number}, ${s.category})`);
    }
    for (const s of [...later, ...done]) assert.equal(count.get(words(s)), 1, `${name} ${step.number}: words the checklist has twice are never an option (${s.number})`);
    /* Nothing that passes the rule is left out: the lists are the rule, whole. */
    assert.deepEqual(nums(later), nums(steps.filter((s) => s.phase > step.phase && LATER_OK(s.category) && count.get(words(s)) === 1)), `${name} ${step.number}: every "not yet" there is`);
    assert.deepEqual(nums(done), nums(steps.filter((s) => s.phase < step.phase && !DONE_NO.includes(s.category) && count.get(words(s)) === 1)), `${name} ${step.number}: every "done" there is`);
  }
}
/* Spelled out once on the checklists themselves, so the rule above cannot be wrong together
   with the code. Dilation: 1 to 4 prepare, 5 to 13 are the procedure, 14 to 16 come after. */
const dilation = stepsOf("Eye Drop Instillation and Dilation");
assert.deepEqual(phases["Eye Drop Instillation and Dilation"], [1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3]);
/* Before "identify the patient": preparing the drops, positioning, instilling, and what
   follows. Not the allergy check (6, a safety check), the explaining (7, 8), the hand hygiene
   (9, 14). */
assert.deepEqual(nums(candidates(dilation, 3).later), [5, 10, 11, 12, 13, 15, 16]);
assert.deepEqual(nums(candidates(dilation, 3).done), [], "nothing is done before the first phase");
/* At "instil the drop": after it only what phase 3 has (not its hand hygiene), and behind it
   the four checks of phase 1. */
assert.deepEqual(nums(candidates(dilation, 12).later), [15, 16]);
assert.deepEqual(nums(candidates(dilation, 12).done), [1, 2, 3, 4]);
assert.deepEqual(nums(candidates(dilation, 16).later), [], "nothing is later than the last phase");
assert.deepEqual(nums(candidates(dilation, 16).done), [1, 2, 3, 4, 5, 6, 10, 11, 12, 13], "behind the last phase: everything but the explaining and the hand hygiene");
/* Non-contact tonometry, at "position the patient" (8): introducing oneself (2) and explaining
   (4) are filed as patient education, 5 and 6 are infection control. */
const nct = stepsOf("Non-Contact Tonometry");
assert.deepEqual(nums(candidates(nct, 8).done), [1, 3, 7]);
assert.deepEqual(nums(candidates(nct, 8).later), [23, 24]);
/* A step in the same phase is never an option, whatever it is: the order inside a phase is
   not always the only right one. */
const flat = [1, 2, 3, 4].map((n) => ({ number: n, action: `Act ${n}`, critical: false, category: "clinical_assessment", phase: 2 }));
assert.deepEqual(candidates(flat, 1), { later: [], done: [] });
assert.deepEqual(askable(flat), [], "a checklist of one phase has nothing fair to ask");
/* Words the checklist has twice, in any case or spacing. */
const twice = [
  { number: 1, action: "Check the order", critical: true, category: "documentation", phase: 1 },
  { number: 2, action: "Measure the eye", critical: true, category: "clinical_assessment", phase: 2 },
  { number: 3, action: "Record the reading", critical: false, category: "documentation", phase: 3 },
  { number: 4, action: "check  the ORDER", critical: false, category: "documentation", phase: 3 },
  { number: 5, action: "Send the patient on", critical: false, category: "post_procedure", phase: 3 },
];
assert.deepEqual(nums(candidates(twice, 2).later), [3, 5]);
assert.deepEqual(nums(candidates(twice, 2).done), [], "step 1's words are step 4's too");
assert.deepEqual(nums(askable(twice)), [1, 2], "a step is asked where two others can stand beside it");
assert.throws(() => candidates(twice, 9), RangeError, "a step the checklist does not have");
/* The database files one real step under "clinical_", a category cut short (the server's
   phase split reads it as the procedure too). The snapshot has none, so it is spelled here. */
const cut = twice.map((s) => (s.number === 2 ? { ...s, category: "clinical_" } : s));
assert.deepEqual(nums(candidates(cut, 1).later), [2, 3, 5]);
assert.deepEqual(nums(candidates(cut.map((s) => (s.number === 2 ? { ...s, category: "equipment" } : s)), 1).later), [3, 5], "and a machine set up early is not offered as too soon");

/* A checklist the server could not split into three phases is not asked. The Humphrey visual
   field has no step filed as the procedure, so its "phase 1" runs to the cleaning after the
   test, and its last two steps would be the wrong options of every question. */
assert.deepEqual([...new Set(phases["Humphrey Visual Field"])], [1, 3]);
assert.deepEqual(askable(stepsOf("Humphrey Visual Field")), []);
assert.deepEqual(names.filter((n) => [1, 2, 3].some((ph) => !phases[n].includes(ph))), ["Humphrey Visual Field"], "the only one");
assert.deepEqual(askable(twice.filter((s) => s.phase !== 3).concat({ ...twice[2], number: 6, phase: 2 }, { ...twice[4], number: 7, phase: 2 })), [], "no third phase: nothing");
/* Every step of every other real checklist can be asked today: each number is the
   checklist's length, written down so a change to the rule or the snapshot is seen. */
assert.deepEqual(Object.fromEntries(names.map((n) => [n, askable(stepsOf(n)).length])), {
  "Aberrometry Investigation": 21, "Amsler Grid Testing": 13, "Auto Kerato-Refractometry (SOP)": 16, "Basic Biometry": 28, "Cirrus OCT": 26,
  "Cornea Topography": 13, "Distance Vision Testing LogMAR": 22, "Endothelial Cell Count Investigation": 20, "Eye Drop Instillation and Dilation": 16,
  "Flare Cell Measurement Investigation": 17, "History Taking": 29, "Humphrey Visual Field": 0, "I-Care Competency": 14, "Instillation of Eye Drops": 14,
  "Ishihara Colour Vision Testing": 13, "Lens Meter Investigation": 10, "Macula Potential (Acuity Test) Investigation": 19, "Near Vision Testing (SOP)": 15,
  "Non-Contact Tonometry": 24, "Non-Contact Tonometry (SOP)": 17, "PFAER and Fall Risk Assessment": 25,
});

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
for (const seed of SEEDS) {
  for (const patient of bookable) {
    const day = planDay([patient], seed);
    assert.deepEqual(planDay([patient], seed), day, "the same seed plans the same day");
    const [visit] = day.visits;
    const steps = byNumber(patient);
    const can = askable(patient.steps);
    assert.equal(visit.decisions.length, Math.min(DECISIONS, can.length));
    const asked = visit.decisions.map((d) => d.step);
    assert.deepEqual(asked, [...new Set(asked)].sort((a, b) => a - b), "a patient's questions are different steps, in the checklist's order");
    /* The critical steps first: none is left out while another step is asked. */
    const critical = can.filter((s) => s.critical).map((s) => s.number);
    if (critical.length >= DECISIONS) assert.ok(asked.every((n) => critical.includes(n)), `${patient.id}: a step that is not critical is asked while critical ones are not`);
    else assert.ok(critical.every((n) => asked.includes(n)), `${patient.id}: a critical step is left out`);
    for (const d of visit.decisions) {
      const step = steps.get(d.step);
      assert.equal(d.options.length, CHOICES);
      assert.deepEqual(d.options.filter((o) => o.why === "next").map((o) => o.step), [d.step], "one option is next, and it is the step asked");
      assert.equal(new Set(d.options.map((o) => o.step)).size, CHOICES, "three different steps");
      assert.equal(new Set(d.options.map((o) => words(steps.get(o.step)))).size, CHOICES, "in three different sentences");
      const { later, done } = candidates(patient.steps, d.step);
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
/* Where critical steps do not fill a patient's questions, the others are drawn too. */
const history = bookable.find((p) => p.procedure === "History Taking");
assert.ok(new Set(SEEDS.map((seed) => planDay([history], seed).visits[0].decisions.map((d) => d.step).join(" "))).size > 40, "one critical step and three drawn from twenty-eight");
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
assert.throws(() => planDay([{ ...sample[0], steps: flat }], 7), (e) => e instanceof RangeError && /nothing to ask/.test(e.message), "a patient with nothing fair to ask is refused, not seen in silence");
assert.throws(() => planDay([{ ...sample[0], steps: [...twice, twice[0]] }], 7), (e) => e instanceof RangeError && /step 1 twice/.test(e.message), "two steps with one number cannot be told apart");
assert.throws(() => planDay([sample[0], sample[1], sample[0]], 7), RangeError, "one patient booked twice in a day");
for (const minutes of [0, -5, 12.5, NaN]) assert.throws(() => planDay([{ ...sample[0], minutes }], 7), RangeError, `a booking of ${minutes} minutes`);
/* The checklist's order is the order its steps come in, whatever their numbers: these go
   40, 10, 30, 20, 50, and the two that can be asked are asked 40 then 10. */
const renumber = { 1: 40, 2: 10, 3: 30, 4: 20, 5: 50 };
const gapped = planDay([{ id: "gapped", name: "G", procedure: "x", minutes: 10, steps: twice.map((s) => ({ ...s, number: renumber[s.number] })) }], 3);
assert.deepEqual(gapped.visits[0].decisions.map((d) => d.step), [40, 10]);
assert.deepEqual(nums(facing(answer(open(gapped), null, 0)).done), [40], "and what is done is what comes before in that order");
/* A short checklist is asked as far as it goes: `twice` has two askable steps. */
const short = planDay([{ id: "short", name: "S", procedure: "x", minutes: 10, steps: twice }], 3);
assert.deepEqual(short.visits[0].decisions.map((d) => d.step), [1, 2]);
assert.deepEqual(short.visits[0].decisions.map((d) => d.share), [300, 300]);
assert.deepEqual(short.visits[0].decisions[1].options.map((o) => o.step).sort(), [2, 3, 5]);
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
const mixed = bookable.find((p) => { const c = askable(p.steps).filter((s) => s.critical).length; return c > 0 && c < DECISIONS; });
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
/* A patient with fewer askable steps than a patient's questions is never booked. */
const thin = { id: "thin", name: "T", procedure: "thin", minutes: 10, steps: twice };
for (const seed of SEEDS) assert.ok(!pickPatients([thin, ...twoKinds], seed).includes(thin));
for (const seed of SEEDS) assert.ok(pickPatients(real, seed, 68).every((p) => p.procedure !== "Humphrey Visual Field"), "nor one whose checklist is not asked");
assert.equal(pickPatients(real, 1, 100).length, 68);
assert.deepEqual(pickPatients([thin], 1), []);
assert.deepEqual(pickPatients(real.slice(0, 2), 1).length, 2, "fewer cases than a day: all of them");
assert.equal(pickPatients(real, 5, 6).length, 6, "a longer day when asked for");

console.log("clinic day logic: all assertions passed");
