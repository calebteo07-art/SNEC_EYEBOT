/* A day in the clinic: the words (src/components/clinic/words.ts).
 *
 * The engine has no words; the screen writes none of its own. Every sentence that is not a
 * step's own is made in words.ts from the engine's values, and this holds each one to the
 * question's form (docs/design-locks.md, "A day in the clinic", criterion 1) over every
 * question of 200 real days, each answered every way it can be.
 *
 * 1. The state line and the heading, by the form: a step named or none, a "done" option or
 *    none. Each is spelled out here as a literal, and what it claims is checked against the
 *    checklist's own order, not against words.ts.
 * 2. The verdict: what the answer was, the reason in the numbers of the list, the cost, and
 *    "Critical step missed." for a wrong choice at a critical step and never for "Not sure".
 *    Every number a reason names is a step of the list, and every "comes before" is true
 *    of the checklist.
 * 3. The list: the options and the step named, in the checklist's order, nothing else, and
 *    no step from before the one asked but those (criterion 2).
 * 4. No frame sentence says "next", "just done", "first to do" or "comes next" of a step.
 * 5. The clock's words: the wall time, a row's state, the strip, and the summary's lines
 *    against the engine's own summary over days played at random.
 * 6. What is said of a step asked again from another day, each sentence spelled out.
 *
 * Run: node --experimental-strip-types frontend/tests/clinic_words_logic.mjs */
import assert from "node:assert";
import { answer, clock, facing, open, pickPatients, planDay, summary } from "../src/components/clinic/day.ts";
import * as W from "../src/components/clinic/words.ts";
import { pool } from "./_clinic_pool.mjs";

const POOL = pool();
const DAYS = 200;
/* A generator of this file's own, so the days answered at random can be made again. */
function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

/* ── 0 · the literals, once ── */
assert.equal(W.DONE, "Done.");
assert.equal(W.BETWEEN, "Other steps may lie between.");
assert.equal(W.NOTHING_DONE, "Nothing is done yet.");
assert.equal(W.PARTWAY, "Earlier steps may be done.");
assert.equal(W.ASK_NONE_DONE, "None of these three is done yet. Which comes first?");
assert.equal(W.ASK_SOME_DONE, "Which of these is still to do, and comes first?");
assert.equal(W.CRITICAL, "Critical step missed.");
assert.equal(W.LIST_NOTE, "Other steps may lie between them.");
assert.equal(W.NOT_SURE, "Not sure");
assert.equal(W.TEN_LEFT, "10 seconds left");
assert.equal(W.PRACTICE, "Practice day");
assert.equal(W.KEPT, "No score is kept.");
assert.equal(W.CRITICAL_TAG, "Critical step");

/* ── 1 to 4 · every question of 200 days, answered every way ── */
const BANNED = /\bnext\b|just done|first (still )?to do|comes next/i;
const forms = { "none named, first": 0, "none named, later": 0, "named, no done option": 0, "named, one done": 0, "named, two done": 0 };
const outcomes = { Right: 0, "Not yet due": 0, "Done already": 0, "Not sure": 0 };
const runs = { open: 0, folded: 0, none: 0 };
let questions = 0, criticals = 0;
for (let seed = 1; seed <= DAYS; seed += 1) {
  const day = planDay(pickPatients(POOL, seed), seed, seed % 2 === 0);
  for (const visit of day.visits) {
    const { patient } = visit;
    const [decision] = visit.decisions;
    questions += 1;
    const place = new Map(patient.steps.map((s, i) => [s.number, i]));
    const before = (a, b) => place.get(a) < place.get(b);
    const done = decision.options.filter((o) => o.why === "done").map((o) => o.step);
    const later = decision.options.filter((o) => o.why === "later").map((o) => o.step);
    const asked = patient.steps.find((s) => s.number === decision.step);

    /* The state line. */
    const line = W.stateLine(patient, decision);
    if (decision.after !== null) {
      assert.equal(line, "Done.", "a step is named: the line is \"Done.\"");
      assert.ok(before(decision.after, decision.step), "and the step named is before the one asked");
    } else if (place.get(decision.step) === 0) {
      assert.equal(line, "Nothing is done yet.");
      forms["none named, first"] += 1;
    } else {
      assert.equal(line, "Earlier steps may be done.");
      forms["none named, later"] += 1;
    }

    /* The heading. */
    const head = W.heading(decision);
    if (done.length === 0) {
      assert.equal(head, "None of these three is done yet. Which comes first?");
      assert.ok(decision.options.every((o) => o.step === decision.step || before(decision.step, o.step)), "and the answer is the first of the three");
      if (decision.after !== null) forms["named, no done option"] += 1;
    } else {
      assert.equal(head, "Which of these is still to do, and comes first?");
      assert.notEqual(decision.after, null, "a done option is only shown with a step named");
      assert.ok(done.every((d) => before(d, decision.after)), "every done option is before the step named");
      assert.ok(later.every((l) => before(decision.step, l)), "and the answer is before every option not yet due");
      forms[done.length === 1 ? "named, one done" : "named, two done"] += 1;
    }
    assert.equal(done.length + later.length, 2);

    /* Every answer: the three options and "Not sure", in time and slow. */
    for (const chosen of [...decision.options.map((o) => o.step), null]) {
      for (const slow of [false, true]) {
        if (slow && decision.allowance === null) continue;
        const seconds = slow ? decision.allowance + 1 : 0;
        const state = answer({ day: { ...day, visits: [visit] }, answers: [] }, chosen, seconds);
        const [a] = state.answers;
        const v = W.verdict(patient, decision, a);
        const what = chosen === decision.step ? "Right" : chosen === null ? "Not sure" : done.includes(chosen) ? "Done already" : "Not yet due";
        outcomes[what] += 1;
        assert.equal(W.outcome(decision, a), what);
        assert.equal(v.heading, `${what}.`);

        /* The reason, by the form, and true of the checklist. */
        if (what === "Not yet due") {
          assert.equal(v.reason, `Step ${decision.step} comes before step ${chosen}.`);
          assert.ok(before(decision.step, chosen));
        } else if (what === "Done already") {
          assert.equal(v.reason, `Step ${chosen} comes before step ${decision.after}, which is done.`);
          assert.ok(before(chosen, decision.after));
        } else if (done.length === 0) {
          assert.equal(v.reason, `Step ${decision.step} is the first of these three.`);
        } else if (done.length === 1) {
          assert.equal(v.reason, `Step ${done[0]} is done, and step ${decision.step} comes before step ${later[0]}.`);
          assert.ok(before(done[0], decision.step) && before(decision.step, later[0]));
        } else {
          const [x, y] = [...done].sort((p, q) => p - q);
          assert.equal(v.reason, `Steps ${x} and ${y} are done. Step ${decision.step} is the one still to do.`);
          assert.equal(later.length, 0);
        }

        /* The cost: the game's rule, in clinic minutes. */
        const m = patient.minutes;
        const expected = what === "Right" && !slow ? `The clinic clock moves ${m} min.`
          : what === "Right" ? `Slow: the clinic clock moves ${2 * m} min, ${m} min over.`
            : what === "Not sure" ? (slow ? `Not sure, and slow: the clinic clock moves ${3 * m} min, ${2 * m} min over.` : `Not sure: the clinic clock moves ${2 * m} min, ${m} min over.`)
              : slow ? `Wrong answer, and slow: the clinic clock moves ${3 * m} min, ${2 * m} min over.` : `Wrong answer: the clinic clock moves ${2 * m} min, ${m} min over.`;
        assert.equal(v.cost, expected);

        /* A critical step is missed by a wrong choice at one, never by "Not sure". */
        const missed = asked.critical && (what === "Not yet due" || what === "Done already");
        assert.equal(v.critical, missed ? "Critical step missed." : null);
        assert.equal(summary(state).patients[0].safe, !missed, "and the engine's summary agrees");
        if (missed) criticals += 1;

        /* The list: the options and the step named, in the checklist's order, and nothing
           else. So no step from before the one asked is printed but those (criterion 2). */
        const list = W.shown(patient, decision, a);
        const want = [...decision.options.map((o) => o.step), ...(decision.after === null ? [] : [decision.after])].sort((p, q) => place.get(p) - place.get(q));
        assert.deepEqual(list.map((r) => r.step.number), want);
        for (const row of list) {
          const tag = row.step.number === decision.step ? "Still to do, first" : row.step.number === decision.after || done.includes(row.step.number) ? "Done" : "Not yet due";
          assert.equal(row.tag, tag);
          assert.equal(row.chosen, row.step.number === chosen);
          assert.equal(row.critical, row.step.number === decision.step && asked.critical, "only the step asked is marked critical, where the checklist marks it");
        }

        /* The stretch (phase 3, the summary's debrief): every row of the checklist from the
           first step the question showed to the last, in its order, none twice and none
           left out. The rows the question showed carry the list's own facts; the step asked
           says "of the three" in full, because here undone rows the question never showed
           stand above it. What lies between is a run, folded only when it is long. */
        const parts = W.stretch(patient, decision, a);
        const numbers = parts.flatMap((p) => (p.kind === "step" ? [p.step.number] : p.steps.map((x) => x.number)));
        const [lo, hi] = [place.get(want[0]), place.get(want[want.length - 1])];
        assert.deepEqual(numbers, patient.steps.slice(lo, hi + 1).map((x) => x.number), "the checklist's rows from the first shown to the last, in its order");
        assert.deepEqual(parts.filter((p) => p.kind === "step").map((p) => p.step.number), want, "the marked rows are the steps the question showed");
        assert.ok(parts[0].kind === "step" && parts[parts.length - 1].kind === "step", "a stretch begins and ends on a step the question showed");
        parts.forEach((p, i) => {
          if (p.kind === "step") {
            /* The step the question named is told apart from an option that was done: the
               card no longer prints it on a line of its own. */
            const tag = p.step.number === decision.step ? "Still to do, first of the three" : p.step.number === decision.after ? "Named as done" : done.includes(p.step.number) ? "Done" : "Not yet due";
            assert.equal(p.tag, tag);
            assert.equal(p.chosen, p.step.number === chosen);
            assert.equal(p.critical, p.step.number === decision.step && asked.critical);
            return;
          }
          assert.ok(p.steps.length > 0 && parts[i - 1].kind === "step" && parts[i + 1].kind === "step", "a run is never empty and lies between two marked rows");
          assert.ok(p.steps.every((x) => !want.includes(x.number)), "no row of a run was in the question");
          assert.equal(p.folded, p.steps.length > 3, "a run of more than three rows is folded");
          const [x, y] = [p.steps[0].number, p.steps[p.steps.length - 1].number];
          assert.equal(W.runLabel(p.steps), p.steps.length === 1 ? `Step ${x}` : `Steps ${x} to ${y}`);
          runs[p.folded ? "folded" : "open"] += 1;
        });
        assert.equal(W.stretchTitle(parts), `Steps ${want[0]} to ${want[want.length - 1]} of the checklist, in its order`);
        assert.equal(W.stretchNote(parts), `${decision.after === null ? "The marked steps were the question's three options." : "The marked steps were in the question: its three options, and the step it named as done."} The others lie between them in the checklist, and the question said nothing of them.`);
        assert.equal(parts.filter((p) => p.kind === "step" && p.tag !== "Named as done").length, 3, "three options, whatever else is marked");
        if (parts.every((p) => p.kind === "step")) runs.none += 1;
        const firstToDo = list.findIndex((r) => r.tag === "Still to do, first");
        assert.ok(list.slice(0, firstToDo).every((r) => r.tag === "Done") && list.slice(firstToDo + 1).every((r) => r.tag === "Not yet due"), "the list reads done, then the answer, then not yet");
        /* Every number a reason names is on the list. */
        for (const n of v.reason.match(/\d+/g).map(Number)) assert.ok(want.includes(n), `the reason names step ${n}, which the list does not show`);

        for (const text of [line, head, v.heading, v.reason, v.cost, ...list.map((r) => r.tag)]) assert.ok(!BANNED.test(text), `"${text}" says what the lock forbids`);
      }
    }
  }
}
assert.equal(questions, DAYS * 8);
for (const [form, n] of Object.entries(forms)) assert.ok(n > 20, `the form "${form}" was met ${n} times in ${DAYS} days: too few to have been read`);
for (const [what, n] of Object.entries(outcomes)) assert.ok(n > 1000, `${what}: ${n}`);
assert.ok(criticals > 100, "critical steps were missed, and said");

/* One question of each form spelled out whole, so that the loop above is not all there is. */
{
  const find = (test) => {
    for (let seed = 1; seed <= DAYS; seed += 1) {
      const day = planDay(pickPatients(POOL, seed), seed);
      const visit = day.visits.find((v) => test(v.decisions[0], v.patient));
      if (visit) return { patient: visit.patient, decision: visit.decisions[0] };
    }
    throw new Error("no such question in 200 days");
  };
  const say = ({ patient, decision }, chosen) => W.verdict(patient, decision, { chosen, right: chosen === decision.step, slow: false, cost: patient.minutes * 60 * (chosen === decision.step ? 1 : 2) });
  const one = find((d) => d.options.filter((o) => o.why === "done").length === 1);
  const wrongDone = one.decision.options.find((o) => o.why === "done").step;
  const wrongLater = one.decision.options.find((o) => o.why === "later").step;
  assert.ok(wrongDone < one.decision.after && one.decision.after < one.decision.step && one.decision.step < wrongLater, "done option, the step named, the answer, not yet: in that order");
  assert.equal(say(one, one.decision.step).reason, `Step ${wrongDone} is done, and step ${one.decision.step} comes before step ${wrongLater}.`);
  assert.equal(say(one, wrongDone).heading, "Done already.");
  assert.equal(say(one, wrongLater).heading, "Not yet due.");
  assert.equal(say(one, null).heading, "Not sure.");
  assert.equal(say(one, null).reason, say(one, one.decision.step).reason, "\"Not sure\" is told the reason a right answer is");
}

/* ── 5 · the clock's words ── */
assert.equal(W.OPENS, 540, "the first booking is at 09:00");
assert.equal(W.timeOf(0), "09:00");
assert.equal(W.timeOf(27 * 60), "09:27");
assert.equal(W.timeOf(27 * 60 + 59), "09:27", "clinic time is whole minutes");
assert.equal(W.timeOf(3 * 3600 + 5 * 60), "12:05");
assert.equal(W.timeOf(15 * 3600), "00:00", "a day that runs past midnight still reads as a time");
assert.equal(W.mins(119), 1);
assert.equal(W.practiceLine(true), "Practice day · timed");
assert.equal(W.practiceLine(false), "Practice day · no timer");
assert.ok(W.rules(8, true).startsWith("8 patients, one question each, about the order of the patient's procedure.") && W.rules(8, true).includes("and so does a slow one"));
assert.ok(!W.rules(8, false).includes("slow"), "a day with no timer says nothing of slow answers");
assert.ok(W.rules(1, false).startsWith("One patient, one question,"));

/* Days played at random: the rows, the strip and the summary's lines against the engine. */
for (let seed = 1; seed <= DAYS; seed += 1) {
  const roll = dice(seed);
  const timed = seed % 3 !== 0;
  const day = planDay(pickPatients(POOL, seed), seed, timed);
  let state = open(day);
  const n = day.visits.length;
  assert.deepEqual(day.visits.map((_, i) => W.rowState(state, i, null)), ["Due now.", ...Array(n - 1).fill("Booked.")], "before the day opens: the first is due, the rest are booked");
  let over = 0;
  for (let at = 0; at < n; at += 1) {
    const f = facing(state);
    const called = clock(state);
    const visit = day.visits[at];
    const late = Math.floor((called - visit.booked) / 60);
    assert.equal(late * 60, over, "a patient is called as late as the answers before have cost");
    /* The question's strip and its row. */
    const s = W.strip(state, at, called);
    assert.equal(s.place, `Patient ${at + 1} of ${n}`);
    assert.equal(s.late, late >= 1 ? `${late} min late` : "on time");
    assert.equal(W.rowState(state, at, at), late >= 1 ? `In the chair. Called ${late} min late.` : "In the chair.");
    assert.equal(W.calledLine(visit, called), late >= 1 ? `Booked ${W.timeOf(visit.booked)}. Called ${late} min late.` : `Booked ${W.timeOf(visit.booked)}.`);
    const behind = day.visits.slice(at + 1).map((v, i) => W.rowState(state, at + 1 + i, at));
    const waitingRows = behind.filter((r) => /^Waiting \d+ min\.$/.test(r)).length;
    assert.equal(s.waiting, waitingRows === 0 ? "nobody waiting" : `${waitingRows} waiting`, "the strip counts the rows that say Waiting");
    for (const [i, r] of behind.entries()) {
      const v = day.visits[at + 1 + i];
      const w = Math.floor((called - v.booked) / 60);
      assert.equal(r, v.booked > called ? "Booked." : w >= 1 ? `Waiting ${w} min.` : "Due now.");
    }
    if (late === 0) assert.equal(waitingRows, 0, "nobody waits behind a patient called on time");

    const options = f.decision.options.map((o) => o.step);
    const pick = roll();
    const chosen = pick < 0.5 ? f.decision.step : pick < 0.85 ? options[Math.floor(roll() * 3)] : null;
    const slow = timed && roll() < 0.2;
    state = answer(state, chosen, slow ? f.decision.allowance + 0.5 : 1);
    const a = state.answers[at];
    const extra = (a.cost - f.decision.share) / 60;
    over += extra * 60;
    const what = W.outcome(f.decision, a);
    assert.equal(W.rowState(state, at, at), extra > 0 ? `${what}${a.slow ? ", slow" : ""} · ${extra} min over` : "Right.", "an answered row says what the answer was and what it cost over the visit");
    assert.equal(W.strip(state, at, called).late, over >= 60 ? `${over / 60} min late` : "on time", "the verdict's strip says how late the clinic now runs: what every answer so far has cost");
    assert.equal(W.strip(state, at, called).time, W.timeOf(clock(state)));
    const sum = summary(state);
    assert.equal(W.rowCritical(state, at), !sum.patients[at].safe);
  }
  const sum = summary(state);
  assert.ok(sum.finished);
  assert.equal(W.closedLine(sum), over === 0 ? "The clinic closed on time." : over === 60 ? "The clinic closed 1 minute late." : `The clinic closed ${over / 60} minutes late.`);
  assert.equal(W.rightLine(sum), `${sum.right} of ${n} right.`);
  const rows = day.visits.map((_, i) => W.rowState(state, i, null));
  assert.equal(rows.filter((r) => r === "Right." || r.startsWith("Right, slow")).length, sum.right, "the rows that say Right are the summary's right answers");
  assert.equal(rows.reduce((t, r) => t + Number(/· (\d+) min over$/.exec(r)?.[1] ?? 0), 0) * 60, sum.over, "the rows' minutes over add up to how late the clinic closed");
  const lost = W.lostLine(sum, timed);
  assert.equal(lost, timed
    ? `Minutes over: wrong answers ${sum.lost.wrong / 60} min, "Not sure" ${sum.lost.unsure / 60} min, slow answers ${sum.lost.slow / 60} min.`
    : `Minutes over: wrong answers ${sum.lost.wrong / 60} min, "Not sure" ${sum.lost.unsure / 60} min.`);
  assert.equal(lost.match(/\d+/g).map(Number).reduce((x, y) => x + y, 0) * 60, sum.over, "the split adds up to the minutes over");
  const missed = sum.patients.filter((p) => !p.safe);
  assert.equal(W.criticalLine(sum), missed.length === 0 ? "No critical step missed." : `Critical steps missed: ${missed.length} (${missed.map((p) => p.patient.name).join(", ")}).`);
  assert.equal(W.missesTitle(sum), sum.misses.length === 0 ? "No step out of place" : sum.misses.length === 1 ? "1 step out of place" : `${sum.misses.length} steps out of place`);
  assert.equal(sum.misses.length, n - sum.right, "a miss for every answer that was not right: the heading's count is the rows under it");
}
assert.equal(W.MISS_FIRST, "Still to do, first of the three");
for (const text of [W.rules(8, true), W.rules(8, false), W.LIST_TITLE, W.LIST_NOTE, W.MISS_FIRST, W.MISS_CHOSE, W.YOURS, W.KEPT, W.CRITICAL_TAG, W.BETWEEN]) assert.ok(!BANNED.test(text) && !/first still to do/i.test(text), `"${text}" says what the lock forbids`);
/* The stretch, spelled out once on a checklist made by hand: 2 was named as done, 5 asked,
   3 and 9 beside it. 4 is one row and printed; 6 to 8 are three and printed; a fourth folds. */
{
  const steps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ number: n, action: `Act ${n}.`, critical: n === 5, category: "" }));
  const patient = { id: "x", name: "X", procedure: "P", minutes: 10, steps };
  const decision = { step: 5, after: 2, options: [{ step: 9, why: "later" }, { step: 5, why: "next" }, { step: 3, why: "done" }], share: 600, allowance: null };
  const parts = W.stretch(patient, decision, { chosen: 9, right: false, slow: false, cost: 1200 });
  assert.deepEqual(parts.map((p) => (p.kind === "step" ? `${p.step.number} ${p.tag}${p.critical ? " critical" : ""}${p.chosen ? " chosen" : ""}` : `${W.runLabel(p.steps)}${p.folded ? " folded" : ""}`)),
    ["2 Named as done", "3 Done", "Step 4", "5 Still to do, first of the three critical", "Steps 6 to 8", "9 Not yet due chosen"]);
  assert.equal(W.stretchTitle(parts), "Steps 2 to 9 of the checklist, in its order");
  const far = W.stretch(patient, { ...decision, options: [{ step: 10, why: "later" }, { step: 5, why: "next" }, { step: 3, why: "done" }] }, { chosen: null, right: false, slow: false, cost: 1200 });
  assert.deepEqual(far.map((p) => (p.kind === "step" ? p.step.number : `${W.runLabel(p.steps)}${p.folded ? " folded" : ""}`)), [2, 3, "Step 4", 5, "Steps 6 to 9 folded", 10]);
  assert.ok(far.every((p) => p.kind !== "step" || !p.chosen), "\"Not sure\" chose no row");
  const tight = W.stretch(patient, { ...decision, after: null, options: [{ step: 4, why: "later" }, { step: 5, why: "later" }, { step: 3, why: "next" }], step: 3 }, { chosen: 4, right: false, slow: false, cost: 1200 });
  assert.equal(W.stretchNote(tight), "The marked steps were the question's three options.", "the others are spoken of only where there are any");
  assert.equal(W.stretchNote(far), "The marked steps were in the question: its three options, and the step it named as done. The others lie between them in the checklist, and the question said nothing of them.");
  assert.equal(W.OPEN_RUN, 3);
}
for (const text of [W.NAMED, W.STRETCH_NAMED, W.STRETCH_THREE, W.STRETCH_OTHERS, W.stretchTitle([{ kind: "step", step: { number: 2 } }, { kind: "step", step: { number: 9 } }]), W.runLabel([{ number: 4 }]), W.runLabel([{ number: 6 }, { number: 8 }])]) assert.ok(!BANNED.test(text) && !/first still to do|\bwhy\b|because/i.test(text), `"${text}" says what the lock forbids`);
assert.equal(W.missWhy("later"), "Not yet due");
assert.equal(W.missWhy("done"), "Done already");
assert.equal(W.missWhy("not-sure"), "Not sure");

/* ── 6 · what is asked again from another day (kept.ts) ── */
/* Each sentence spelled out. What is kept or let go is said only where the device took the
   write, and never a count past "one". */
assert.equal(W.backToday(1), "One of today's questions is a step you missed on an earlier day.");
for (const n of [2, 3, 8]) assert.equal(W.backToday(n), "Some of today's questions are steps you missed on an earlier day.");
assert.equal(W.KEEPS, "A step you miss is kept on this device, to be asked again another day.");
assert.equal(W.backLine("yesterday", true, true), "You missed this step yesterday. Right this time: it is no longer kept.");
assert.equal(W.backLine("yesterday", false, true), "You missed this step yesterday. It stays kept, to be asked again another day.");
assert.equal(W.backLine("3 days ago", true, true), "You missed this step 3 days ago. Right this time: it is no longer kept.");
assert.equal(W.backLine("before", false, true), "You missed this step on an earlier day. It stays kept, to be asked again another day.");
assert.equal(W.backLine("yesterday", true, false), "You missed this step yesterday.");
assert.equal(W.backLine("3 days ago", false, false), "You missed this step 3 days ago.");
assert.equal(W.backLine("before", true, false), "You missed this step on an earlier day.");
assert.equal(W.KEPT_MISSES, "These steps are kept on this device, to be asked again another day.");
/* The key that forgets what is kept: every sentence and label, and that today is said to
   be planned again only where it is. */
assert.equal(W.KEPT_TITLE, "Kept on this device");
assert.equal(W.KEPT_REST, "Steps you missed, to be asked again another day.");
assert.equal(W.FORGET_KEY, "Forget my missed steps");
assert.equal(W.forgetAsk(true), "Forget the steps kept for you on this device? Today will be planned again without them.");
assert.equal(W.forgetAsk(false), "Forget the steps kept for you on this device?");
assert.equal(W.KEEP_KEY, "Keep them");
assert.equal(W.FORGET_YES, "Forget them");
assert.equal(W.forgotLine(true), "Forgotten. No step of yours is kept on this device. Today was planned again without them.");
assert.equal(W.forgotLine(false), "Forgotten. No step of yours is kept on this device.");
assert.equal(W.FORGET_FAILED, "This device could not forget them. Your missed steps may still be kept.");
assert.notEqual(W.FORGET_KEY, W.FORGET_YES, "the resting key and the key that forgets are told apart by their words");
for (const text of [W.KEPT_TITLE, W.KEPT_REST, W.FORGET_KEY, W.forgetAsk(true), W.forgetAsk(false), W.KEEP_KEY, W.FORGET_YES, W.forgotLine(true), W.forgotLine(false), W.FORGET_FAILED, W.KEEPS, W.backToday(1), W.backToday(2), W.KEPT_MISSES, ...["yesterday", "3 days ago", "before"].flatMap((since) => [true, false].flatMap((right) => [true, false].map((written) => W.backLine(since, right, written))))]) {
  assert.ok(!BANNED.test(text), `"${text}" says what the lock forbids`);
  assert.ok(!/score|\bcount\b/i.test(text) && !/\d/.test(text.replace(/\d+ days ago/, "")), `"${text}" gives a number that is not a day`);
}

console.log(`clinic words: ${questions} questions of ${DAYS} days, each answered every way; forms ${JSON.stringify(forms)}; ${criticals} critical steps missed and said; runs between marked rows ${JSON.stringify(runs)}. All hold.`);
/* No real question shows steps with nothing between them (none: 0): that form is held on
   the checklist made by hand, above. */
assert.ok(runs.open > 0 && runs.folded > 0, "the days played have runs printed and runs folded");
