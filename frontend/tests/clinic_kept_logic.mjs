/* A day in the clinic: what the device keeps between days (src/components/clinic/kept.ts),
 * and how the engine brings it back (pickPatients' `first`, planDay's `back`).
 *
 * A step answered wrong or "Not sure" is kept on the device with the day. From another day
 * on it is owed: where its procedure can be booked it is, and that patient is asked that
 * step, until an answer on another day is right. Nothing else is kept: no count, no score
 * (docs/design-locks.md, "A day in the clinic", criterion 11).
 *
 * 1. What is written: a mark of the student, and for each miss a procedure, a step number
 *    and a day. Read back, only what the ledger asks is a miss, once each, and only mine.
 * 2. `keep`, one answer at a time: a miss is kept with today; a right answer lets go of a
 *    miss of another day and never of today's; nothing else moves.
 * 3. `owed`: the misses of another day, the oldest first. `since`, in the screen's words.
 * 4. A shared device: a record a student, eight at most, mine never over another's, and
 *    an empty-handed student takes nobody's place. `forget` takes mine off the device, the
 *    mark with it, and leaves every other record as it was. `put` with nothing kept writes
 *    what `forget` writes: a student whose last owed step is let go leaves no mark.
 * 5. `asksBack`: of the misses owed, the ones this pool can be asked, one a procedure, the
 *    oldest, and `mostBack` of them at most: half a day.
 * 6. The plan: a patient on an owed procedure is asked the owed step, set as any question
 *    is (by `settings`' chances, the options in any order), and every other patient's
 *    question is the seed's own. With nothing owed the day is the seed's own.
 * 7. The pick: an owed procedure is booked where the seed alone would have left it out, and
 *    its place in the day says nothing. Where the seed books it anyway, the day is the
 *    seed's own.
 * 8. What bringing a step back gives away, one run of sixty days each, held where it is. To
 *    a student who remembers nothing, nothing. To one who knows no order and remembers
 *    every sentence that was ever the answer they missed, a little over half: most
 *    questions asked again show a second such sentence, and only the order tells them
 *    apart. A student who remembers exactly what the device does (which step of which
 *    procedure is still owed) is right every time, by definition: that is the practice, and
 *    no score is kept of it. And the bound: half a day at most is asked again, so a student
 *    who says "Not sure" every time still meets more than a hundred steps.
 * 9. Why a kept step the pool cannot be asked today is never dropped: it is asked when its
 *    sentence is as the ledger has it again, and one sentence edited un-asks other steps.
 *
 * Run: node --experimental-strip-types frontend/tests/clinic_kept_logic.mjs */
import assert from "node:assert";
import { LEDGER, PATIENTS, askable, pickPatients, planDay, settings } from "../src/components/clinic/day.ts";
import { KEPT_KEY, STUDENTS, asksBack, dayOf, forget, holds, keep, mostBack, owed, put, readKept, since, whoOf } from "../src/components/clinic/kept.ts";
import { pool } from "./_clinic_pool.mjs";

const POOL = pool();
const NCT = "Non-Contact Tonometry";
const HIST = "History Taking";
const stepsOf = (procedure) => POOL.find((p) => p.procedure === procedure).steps;
const asked = (procedure) => askable(procedure, stepsOf(procedure)).map((s) => s.number);
const [nctA, nctB, nctC] = asked(NCT);
const [histA] = asked(HIST);
assert.ok(nctC !== undefined && histA !== undefined, "the two checklists the examples use have questions");
const ME = whoOf("S1234567");
const D1 = "2026-12-23", D2 = "2026-12-24", D3 = "2026-12-25";

/* ── 1 · what is written, and what is read back ── */
assert.equal(KEPT_KEY, "eyebot_clinic_missed");
assert.equal(dayOf(Date.UTC(2026, 11, 24, 15, 59)), "2026-12-24", "the day is Singapore's: 23:59 there");
assert.equal(dayOf(Date.UTC(2026, 11, 24, 16, 0)), "2026-12-25", "and midnight there is the next");
assert.match(ME, /^[0-9a-z]{1,7}$/);
assert.equal(whoOf("S1234567"), ME, "the same student, the same mark");
assert.notEqual(whoOf("S1234568"), ME);
assert.ok(!ME.includes("1234567"), "the mark does not hold the id");
assert.equal(ME, "1p2nitq", "it is the id's FNV-1a in base 36: made again from the id, and not read back into it");

const one = [{ procedure: NCT, step: nctA, day: D1 }];
const written = put(null, ME, one);
assert.deepEqual(JSON.parse(written), { who: ME, missed: one }, "a mark and the misses, nothing else");
assert.deepEqual(readKept(written, ME), one);
assert.deepEqual(readKept(written, whoOf("someone else")), [], "another student's misses are not mine");
for (const raw of [null, "", "{", "null", "7", "[]", JSON.stringify({ who: ME }), JSON.stringify({ who: ME, missed: "x" }), JSON.stringify({ who: 7, missed: one })]) {
  assert.deepEqual(readKept(raw, ME), [], `nothing kept in ${raw}`);
}
/* Only what the ledger asks, with a real day, once, and no key but the three. */
const notAsked = stepsOf(NCT).map((s) => s.number).find((n) => !LEDGER.checklists.find((c) => c.procedure === NCT).asks.some((a) => a.step === n));
assert.ok(notAsked !== undefined, "the example needs a step the ledger does not ask");
const messy = JSON.stringify({ who: ME, score: 7, missed: [
  { procedure: NCT, step: nctA, day: D1, count: 3, right: 5 },
  { procedure: NCT, step: nctA, day: D2 },
  { procedure: NCT, step: notAsked, day: D1 },
  { procedure: "No such procedure", step: 1, day: D1 },
  { procedure: NCT, step: String(nctB), day: D1 },
  { procedure: NCT, step: nctB, day: "2026-02-30" },
  { procedure: NCT, step: nctB, day: "yesterday" },
  null, 7, "x",
  { procedure: HIST, step: histA, day: D2 },
] });
assert.deepEqual(readKept(messy, ME), [{ procedure: NCT, step: nctA, day: D1 }, { procedure: HIST, step: histA, day: D2 }], "the first of a step, a step the ledger asks, a day that is one");
assert.deepEqual(JSON.parse(put(messy, ME, readKept(messy, ME))), { who: ME, missed: [{ procedure: NCT, step: nctA, day: D1 }, { procedure: HIST, step: histA, day: D2 }] }, "written again, the count and the score are gone");

/* ── 2 · one answer at a time ── */
const q = (procedure, step) => ({ procedure, step });
assert.deepEqual(keep([], q(NCT, nctA), false, D1), one, "a miss is kept with the day");
assert.deepEqual(keep([], q(NCT, nctA), true, D1), [], "a right answer keeps nothing");
assert.deepEqual(keep(one, q(NCT, nctA), true, D1), one, "a right answer on the day of the miss settles nothing");
assert.deepEqual(keep(one, q(NCT, nctA), true, D2), [], "a right answer on another day lets it go");
assert.deepEqual(keep(one, q(NCT, nctA), false, D2), [{ procedure: NCT, step: nctA, day: D2 }], "missed again, it is kept with the new day, once");
assert.deepEqual(keep(one, q(NCT, nctA), false, D1), one, "missed twice in a day, once");
const three = [{ procedure: NCT, step: nctA, day: D1 }, { procedure: HIST, step: histA, day: D1 }, { procedure: NCT, step: nctB, day: D2 }];
assert.deepEqual(keep(three, q(HIST, histA), true, D3), [three[0], three[2]], "only the step answered is let go");
assert.deepEqual(keep(three, q(NCT, nctC), true, D3), three, "a right answer on a step never missed moves nothing");
assert.notEqual(nctB, histA, "the example needs two different numbers");
assert.deepEqual(keep(three, q(HIST, nctB), true, D3), three, "a step is its procedure's: the same number on another checklist is another step");
assert.deepEqual(keep(three, q(NCT, nctC), false, D3), [...three, { procedure: NCT, step: nctC, day: D3 }]);
assert.deepEqual(keep([{ procedure: NCT, step: nctA, day: D3 }], q(NCT, nctA), true, D1), [], "another day is any other day: a clock set back lets go too");
assert.ok(holds(three, q(NCT, nctB)) && !holds(three, q(NCT, nctC)) && !holds(three, q(HIST, nctB)), "a list holds a step by its procedure and its number");
{
  const before = JSON.stringify(three);
  keep(three, q(NCT, nctA), true, D3);
  keep(three, q(NCT, nctA), false, D3);
  assert.equal(JSON.stringify(three), before, "the list given is never changed");
}

/* ── 3 · what is owed, and how long ago ── */
assert.deepEqual(owed(three, D3), [three[0], three[1], three[2]], "every miss of another day, the oldest first");
assert.deepEqual(owed([three[2], three[0]], D3), [three[0], three[2]]);
assert.deepEqual(owed(three, D2), [three[0], three[1]], "today's miss is not owed today");
assert.deepEqual(owed(three, D1), [three[2]], "a miss dated another day is owed, whichever side of today the clock puts it");
assert.equal(since(D2, D3), "yesterday");
assert.equal(since(D1, D3), "2 days ago");
assert.equal(since("2026-11-25", D3), "30 days ago");
assert.equal(since(D3, D3), "before");
assert.equal(since(D3, D1), "before", "a day that has not passed is only 'before'");

/* ── 4 · a shared device ── */
const mark = (i) => whoOf(`student ${i}`);
const missOf = (i) => [{ procedure: NCT, step: asked(NCT)[i % asked(NCT).length], day: D1 }];
{
  let raw = null;
  for (let i = 0; i < STUDENTS; i += 1) raw = put(raw, mark(i), missOf(i));
  for (let i = 0; i < STUDENTS; i += 1) assert.deepEqual(readKept(raw, mark(i)), missOf(i), `student ${i} finds their own among ${STUDENTS}`);
  assert.equal(JSON.parse(raw).who, mark(STUDENTS - 1), "the one who answered last is first");
  /* A ninth with a miss: the one who answered longest ago goes. */
  const ninth = put(raw, mark(STUDENTS), missOf(STUDENTS));
  assert.deepEqual(readKept(ninth, mark(0)), [], "past eight the oldest record goes");
  for (let i = 1; i <= STUDENTS; i += 1) assert.deepEqual(readKept(ninth, mark(i)), missOf(i));
  /* A ninth with nothing kept takes no place: nobody goes. */
  const empty = put(raw, mark(STUDENTS), []);
  for (let i = 0; i < STUDENTS; i += 1) assert.deepEqual(readKept(empty, mark(i)), missOf(i), "an empty-handed ninth pushes nobody out");
  assert.deepEqual(readKept(empty, mark(STUDENTS)), []);
  /* One of the eight lets go of everything: the other seven stay, and a new one has room. */
  const gone = put(raw, mark(3), []);
  for (let i = 0; i < STUDENTS; i += 1) assert.deepEqual(readKept(gone, mark(i)), i === 3 ? [] : missOf(i));
  const room = put(gone, mark(STUDENTS), missOf(STUDENTS));
  for (let i = 0; i <= STUDENTS; i += 1) assert.deepEqual(readKept(room, mark(i)), i === 3 ? [] : missOf(i), "and nobody was pushed out for the place it left");
  /* Mine written again is mine once. */
  const again = put(put(raw, mark(2), three), mark(2), one);
  assert.deepEqual(readKept(again, mark(2)), one);
  assert.equal(JSON.stringify(again).split(mark(2)).length - 1, 1, "one record a student");
  /* A record written by hand with a mark twice: the first is that student's. */
  const twice = JSON.stringify({ who: mark(0), missed: missOf(0), others: [{ who: mark(0), missed: missOf(5) }, { who: mark(1), missed: missOf(1) }, { who: mark(1), missed: missOf(6) }] });
  assert.deepEqual(JSON.parse(put(twice, ME, one)).others, [{ who: mark(0), missed: missOf(0) }, { who: mark(1), missed: missOf(1) }], "one record a mark, the first read");
  /* A record whose mark is no mark is nobody's, and a record with more students than this
     file writes is read no further than it would have written. */
  const odd = JSON.stringify({ who: mark(0), missed: missOf(0), others: [{ who: "Not A Mark!", missed: missOf(1) }, { who: "", missed: missOf(2) }, { who: mark(2), missed: missOf(2) }] });
  assert.deepEqual(JSON.parse(put(odd, ME, one)).others, [{ who: mark(0), missed: missOf(0) }, { who: mark(2), missed: missOf(2) }]);
  const crowd = JSON.stringify({ who: mark(0), missed: missOf(0), others: Array.from({ length: 20 }, (_, i) => ({ who: mark(i + 1), missed: missOf(i + 1) })) });
  assert.equal(JSON.parse(put(crowd, ME, one)).others.length, STUDENTS - 1, "eight records at most, mine among them");
  assert.equal(JSON.parse(put(crowd, ME, [])).others.length, STUDENTS - 1, "and with nothing of mine, eight of theirs: a head and seven");
  assert.deepEqual(readKept(crowd, mark(3)), missOf(3));
  assert.deepEqual(readKept(crowd, mark(15)), [], "a record past the ninth is not read");
  /* Whatever was beside the others' misses is not carried. */
  const dirty = JSON.stringify({ who: mark(0), missed: missOf(0), score: 3, others: [{ who: mark(1), missed: [{ ...missOf(1)[0], count: 9 }], right: 4 }] });
  assert.deepEqual(JSON.parse(put(dirty, ME, one)), { who: ME, missed: one, others: [{ who: mark(0), missed: missOf(0) }, { who: mark(1), missed: missOf(1) }] });

  /* `forget`: what the device holds once a student has asked it to forget their misses.
     Nothing of theirs, the mark too; everyone else's as it was, in the order it was. */
  assert.equal(forget(put(null, ME, three), ME), null, "alone on the device: nothing is left to hold, and the screen removes the entry");
  assert.equal(forget(null, ME), null);
  assert.equal(forget("{not json", ME), null, "what cannot be read is nobody's, and goes");
  const mineFirst = put(raw, ME, three); // me, then students 7, 6, … 1 (0 was pushed out)
  const without = forget(mineFirst, ME);
  assert.ok(!without.includes(ME), "my mark is not on the device");
  assert.deepEqual(readKept(without, ME), []);
  assert.deepEqual(JSON.parse(without), { who: mark(7), missed: missOf(7), others: [6, 5, 4, 3, 2, 1].map((i) => ({ who: mark(i), missed: missOf(i) })) }, "the one who answered before me is first again, the rest in their order");
  /* Mine in the middle: the head stays the head, and the two sides close up. */
  const middle = forget(raw, mark(4));
  assert.deepEqual(JSON.parse(middle), { who: mark(7), missed: missOf(7), others: [6, 5, 3, 2, 1, 0].map((i) => ({ who: mark(i), missed: missOf(i) })) });
  /* One other student: a record with no `others` at all. */
  assert.deepEqual(JSON.parse(forget(put(put(null, mark(1), missOf(1)), ME, one), ME)), { who: mark(1), missed: missOf(1) });
  /* A student who was never here: the others are as they were, and written as this file writes. */
  assert.deepEqual(JSON.parse(forget(raw, ME)), JSON.parse(raw));
  assert.deepEqual(JSON.parse(forget(dirty, ME)), { who: mark(0), missed: missOf(0), others: [{ who: mark(1), missed: missOf(1) }] }, "and nothing but misses is carried");
  /* An empty-handed record at the head (a student whose last owed step was let go) is no
     record: it is not promoted, and with nobody else nothing is held. */
  const hollow = JSON.stringify({ who: mark(2), missed: [], others: [{ who: mark(1), missed: missOf(1) }] });
  assert.deepEqual(JSON.parse(forget(hollow, ME)), { who: mark(1), missed: missOf(1) });
  assert.equal(forget(JSON.stringify({ who: mark(2), missed: [] }), ME), null);
  /* `put` with nothing kept writes what `forget` writes, to the byte: no mark with nothing
     under it, the next record at the head, and no entry at all where nobody else has a miss.
     (Until 2026-12-25 it wrote `{who, missed: []}` at the head: a mark no key took off.) */
  assert.equal(put(null, ME, []), null, "nothing kept and nobody else: no entry");
  assert.equal(put(put(null, ME, one), ME, []), null, "the last owed step let go: the entry goes");
  assert.equal(put(JSON.stringify({ who: ME, missed: [] }), ME, []), null);
  for (const [name, r] of Object.entries({ raw, mineFirst, crowd, dirty, hollow, twice, odd, messy })) {
    for (const w of [ME, mark(0), mark(1), mark(4), mark(7)]) assert.equal(put(r, w, []), forget(r, w), `nothing kept for a student of "${name}" is that student forgotten`);
  }
  const letGo = put(mineFirst, ME, keep(one, q(NCT, nctA), true, D3));
  assert.ok(!letGo.includes(ME), "my mark is not on the device once nothing of mine is");
  assert.deepEqual(JSON.parse(letGo), { who: mark(7), missed: missOf(7), others: [6, 5, 4, 3, 2, 1].map((i) => ({ who: mark(i), missed: missOf(i) })) }, "and the one who answered before me is first again");
  assert.deepEqual(readKept(put(letGo, ME, one), ME), one, "with room for a miss after");
  /* Forgotten, the student is as one who never played: nothing owed, and room for a miss. */
  assert.deepEqual(owed(readKept(without, ME), D3), []);
  assert.deepEqual(readKept(put(without, ME, one), ME), one);
  /* Never more than the device holds: from a record written by hand with twenty. */
  const left = JSON.parse(forget(crowd, mark(0)));
  assert.equal(1 + left.others.length, STUDENTS);
  assert.equal(left.who, mark(1));
  const strangers = JSON.parse(forget(crowd, ME));
  assert.equal(1 + strangers.others.length, STUDENTS, "and from one I was never in");
  assert.equal(strangers.who, mark(0));
}

/* ── 5 · of the misses owed, the ones this pool can be asked ── */
const histOnly = POOL.filter((p) => p.procedure === HIST);
assert.deepEqual(asksBack(three, POOL), [three[0], three[1]], "one a procedure, the oldest: a patient is asked one question");
assert.deepEqual(asksBack([three[2], three[0], three[1]], POOL), [three[2], three[1]], "the order given is the order kept");
assert.deepEqual(asksBack(three, histOnly), [three[1]], "a procedure the pool cannot book is not asked back");
assert.deepEqual(asksBack(three, []), []);
/* Half a day at most, the oldest first; one where the day is one patient. */
assert.deepEqual([1, 2, 3, 4, 7, 8].map(mostBack), [1, 1, 1, 2, 3, 4]);
assert.deepEqual(asksBack(three, POOL, 1), [three[0]], "past the most a day asks again, the rest wait");
assert.deepEqual(asksBack(three, POOL, 2), [three[0], three[1]]);
assert.deepEqual(asksBack([three[2], three[0], three[1]], POOL, 1), [three[2]]);
assert.deepEqual(asksBack(three, POOL, 0), []);
{
  /* A sentence edited since: the step is no longer asked of this checklist, and the next
     owed step of the procedure is. */
  const edited = POOL.map((p) => (p.procedure === NCT ? { ...p, steps: p.steps.map((s) => (s.number === nctA ? { ...s, action: `${s.action} (edited)` } : s)) } : p));
  assert.deepEqual(asksBack(three, edited), [three[1], three[2]], "a step whose sentence has changed gives its place to the next owed");
}

/* ── 6 · the plan ── */
const SEEDS = Array.from({ length: 400 }, (_, i) => (i * 2654435761 + 97) >>> 0);
const questionOf = (day, procedure) => day.visits.find((v) => v.patient.procedure === procedure)?.decisions[0];
let returned = 0;
for (const seed of SEEDS.slice(0, 120)) {
  const patients = pickPatients(POOL, seed);
  const own = planDay(patients, seed);
  assert.deepEqual(planDay(patients, seed, true, LEDGER, []), own, "with nothing owed the day is the seed's own");
  /* One owed step on each of two booked procedures, and one on a procedure not booked. */
  const [first, second] = patients;
  const absent = POOL.find((p) => !patients.some((x) => x.procedure === p.procedure));
  const pick = (p, n) => { const list = askable(p.procedure, p.steps); return { procedure: p.procedure, step: list[(seed + n) % list.length].number }; };
  const back = [pick(first, 0), pick(second, 1), pick(absent, 2)];
  const day = planDay(patients, seed, true, LEDGER, back);
  assert.deepEqual(planDay(patients, seed, true, LEDGER, back), day, "made again from its seed and what is owed");
  day.visits.forEach((visit, i) => {
    const [d] = visit.decisions;
    const owes = back.find((b) => b.procedure === visit.patient.procedure);
    if (!owes) { assert.deepEqual(d, own.visits[i].decisions[0], "every other patient's question is the seed's own"); return; }
    returned += 1;
    assert.equal(d.step, owes.step, "the patient on an owed procedure is asked the owed step");
    const ways = settings(visit.patient.procedure, visit.patient.steps, owes.step);
    const beside = d.options.filter((o) => o.why !== "next").map((o) => o.step).sort((a, b) => a - b);
    assert.ok(ways.some((w) => (w.after?.number ?? null) === d.after && w.beside.map((o) => o.step).sort((a, b) => a - b).join() === beside.join()), "set in one of the ways any question on that step is set");
    assert.equal(d.options.filter((o) => o.why === "next").length, 1);
    assert.equal(visit.booked, own.visits[i].booked, "booked when the seed booked them");
  });
  /* Two owed on one procedure: the first in the list. One the checklist cannot be asked: the seed's own. */
  const list = askable(first.procedure, first.steps);
  if (list.length >= 2) {
    const two = planDay(patients, seed, true, LEDGER, [{ procedure: first.procedure, step: list[1].number }, { procedure: first.procedure, step: list[0].number }]);
    assert.equal(two.visits[0].decisions[0].step, list[1].number, "of two owed on one procedure, the first given");
  }
  const none = first.steps.find((s) => !list.includes(s));
  if (none) assert.deepEqual(planDay(patients, seed, true, LEDGER, [{ procedure: first.procedure, step: none.number }]), own, "a step the checklist cannot be asked is not brought back");
  assert.deepEqual(planDay(patients, seed, true, LEDGER, [{ procedure: first.procedure, step: 9999 }]), own);
}
assert.equal(returned, 240);

/* A returned question is set by `settings`' chances, and its answer is in any place. One
   step with several ways, over many days. */
{
  const patient = POOL.find((p) => p.procedure === NCT);
  const step = asked(NCT).map((n) => ({ n, ways: settings(NCT, patient.steps, n) })).filter((x) => x.ways.length >= 3 && x.ways.length <= 12).sort((a, b) => b.ways.length - a.ways.length)[0];
  assert.ok(step, "the example needs a step with a few settings");
  const N = 6000;
  const keyOf = (after, beside) => `${after ?? "-"}:${[...beside].sort((a, b) => a - b).join()}`;
  const seen = new Map();
  const place = [0, 0, 0];
  for (let i = 0; i < N; i += 1) {
    const [d] = planDay([patient], (i * 40503 + 11) >>> 0, true, LEDGER, [{ procedure: NCT, step: step.n }]).visits[0].decisions;
    assert.equal(d.step, step.n);
    const k = keyOf(d.after, d.options.filter((o) => o.why !== "next").map((o) => o.step));
    seen.set(k, (seen.get(k) ?? 0) + 1);
    place[d.options.findIndex((o) => o.why === "next")] += 1;
  }
  for (const w of step.ways) {
    const got = (seen.get(keyOf(w.after?.number ?? null, w.beside.map((o) => o.step))) ?? 0) / N;
    const sd = Math.sqrt((w.chance * (1 - w.chance)) / N);
    assert.ok(Math.abs(got - w.chance) < 4 * sd + 1e-9, `a setting of chance ${w.chance.toFixed(3)} came ${got.toFixed(3)}`);
  }
  for (const n of place) assert.ok(Math.abs(n / N - 1 / 3) < 4 * Math.sqrt(2 / 9 / N), `the answer is in each place a third of the time, not ${(n / N).toFixed(3)}`);
}

/* ── 7 · the pick ── */
const kinds = [...new Set(POOL.map((p) => p.procedure))];
assert.ok(kinds.length > PATIENTS, "the whole pool has more procedures than a day books");
let pulled = 0, already = 0;
const places = Array.from({ length: PATIENTS }, () => 0);
for (const seed of SEEDS) {
  const own = pickPatients(POOL, seed);
  assert.deepEqual(pickPatients(POOL, seed, PATIENTS, LEDGER, []), own, "nothing owed: the seed's own day");
  const inDay = own.map((p) => p.procedure);
  const out = kinds.filter((k) => !inDay.includes(k)).sort();
  /* An owed procedure the seed books anyway: the seed's own day, in its order. */
  assert.deepEqual(pickPatients(POOL, seed, PATIENTS, LEDGER, [inDay[seed % PATIENTS]]), own, "an owed procedure already booked changes nothing");
  assert.deepEqual(pickPatients(POOL, seed, PATIENTS, LEDGER, ["No such procedure"]), own);
  already += 1;
  /* One the seed left out: it is booked, eight patients still, eight procedures. */
  const want = out[seed % out.length];
  const day = pickPatients(POOL, seed, PATIENTS, LEDGER, [want, inDay[0]]);
  assert.deepEqual(pickPatients([...POOL].reverse(), seed, PATIENTS, LEDGER, [want, inDay[0]]), day, "whatever order the cases come in");
  assert.equal(day.length, PATIENTS);
  assert.equal(new Set(day.map((p) => p.procedure)).size, PATIENTS, "a different procedure each");
  const at = day.findIndex((p) => p.procedure === want);
  assert.ok(at >= 0, "the owed procedure is booked");
  assert.ok(day.some((p) => p.procedure === inDay[0]), "and so is the other owed one");
  assert.equal(day.filter((p) => own.includes(p)).length, PATIENTS - 1, "one patient gives up a place, and the rest are the seed's");
  places[at] += 1;
  pulled += 1;
  /* More owed than a day books: the first eight given. */
  const many = [...out, ...inDay].slice(0, PATIENTS + 2);
  assert.deepEqual(pickPatients(POOL, seed, PATIENTS, LEDGER, many).map((p) => p.procedure).sort(), many.slice(0, PATIENTS).sort(), "past eight owed procedures, the first eight");
  /* Fewer procedures than places: every procedure is booked anyway, and the day is the seed's. */
  const few = POOL.filter((p) => [NCT, HIST].includes(p.procedure));
  assert.deepEqual(pickPatients(few, seed, PATIENTS, LEDGER, [HIST]), pickPatients(few, seed));
  assert.deepEqual(pickPatients(few, seed, 2, LEDGER, [HIST]), pickPatients(few, seed, 2));
}
/* The owed patient's place in the day says nothing: each place an eighth of the time. With
   the pulled-in patient left where the cut put them (the last place) this reads 400. */
const expected = pulled / PATIENTS;
const chi = places.reduce((n, got) => n + (got - expected) ** 2 / expected, 0);
assert.ok(chi < 24.3, `the owed patient's place is even (chi-square ${chi.toFixed(1)} on 7, under 24.3; places ${places.join(" ")})`);
assert.ok(Math.max(...places) < 2 * expected, "and no place has it twice as often as another would");

/* ── 8 · what bringing a step back gives away ── */
/* Sixty days of a student who knows no order. "Blank" picks an option by a roll. "Recalls"
   picks the first option on screen that was ever the answer to a question they missed,
   else by the roll. */
function term(recalls, unsure = false) {
  let roll = 12345;
  const dice = () => { roll = (roll * 1664525 + 1013904223) >>> 0; return roll / 4294967296; };
  let kept = [];
  const key = new Set();
  const tally = { back: 0, backRight: 0, fresh: 0, two: 0, met: new Set(), most: 0 };
  for (let n = 0; n < 60; n += 1) {
    const today = dayOf(Date.UTC(2027, 0, 1 + n));
    const seed = (n * 7919 + 3) >>> 0;
    const back = asksBack(owed(kept, today), POOL, mostBack(PATIENTS));
    const day = planDay(pickPatients(POOL, seed, PATIENTS, LEDGER, back.map((b) => b.procedure)), seed, true, LEDGER, back);
    assert.ok(back.length <= 4, "four of a day's eight questions at most are asked again");
    tally.most = Math.max(tally.most, back.length);
    assert.ok(back.every((b) => day.visits.some((v) => v.patient.procedure === b.procedure && v.decisions[0].step === b.step)), "every step owed that can be asked is asked that day");
    for (const { patient, decisions: [d] } of day.visits) {
      const isBack = back.some((b) => b.procedure === patient.procedure && b.step === d.step);
      const met = d.options.filter((o) => key.has(`${patient.procedure}\n${o.step}`));
      const chosen = unsure ? null : ((recalls ? met[0] : undefined) ?? d.options[Math.floor(dice() * d.options.length)]).step;
      const right = chosen === d.step;
      tally.met.add(`${patient.procedure}\n${d.step}`);
      if (isBack) { tally.back += 1; tally.backRight += right ? 1 : 0; tally.two += met.length > 1 ? 1 : 0; } else tally.fresh += 1;
      if (!right) key.add(`${patient.procedure}\n${d.step}`);
      kept = keep(kept, { procedure: patient.procedure, step: d.step }, right, today);
    }
  }
  return { ...tally, kept: kept.length };
}
const blank = term(false);
const recalls = term(true);
assert.ok(blank.back > 150 && blank.fresh >= 240, `the blank student met ${blank.back} questions asked again and ${blank.fresh} others: half of every day is new`);
const blankBack = blank.backRight / blank.back;
assert.ok(Math.abs(blankBack - 1 / 3) < 4 * Math.sqrt(2 / 9 / blank.back), `a student who remembers nothing is right on a question asked again as often as chance: ${(100 * blankBack).toFixed(1)}%`);
assert.ok(recalls.back > 150);
const recallsBack = recalls.backRight / recalls.back;
assert.ok(recallsBack > 0.42 && recallsBack < 0.66, `one who remembers every sentence that was an answer they missed is right about half the time on a question asked again: ${(100 * recallsBack).toFixed(1)}%`);
assert.ok(recalls.two / recalls.back > 0.6, "because most of those questions show two such sentences");
/* The student the bound is for: "Not sure" every time. Half of every day is still new. */
const lost = term(false, true);
assert.equal(lost.most, 4);
assert.equal(lost.back, 59 * 4, "from the second day on, four asked again and four new");
assert.ok(lost.met.size >= 100, `a student who says "Not sure" every time still meets ${lost.met.size} different steps in sixty days`);

/* ── 9 · a kept step the pool cannot be asked today waits, and is never dropped ── */
{
  const reword = (n) => POOL.map((p) => (p.procedure === NCT ? { ...p, steps: p.steps.map((s) => (s.number === n ? { ...s, action: `${s.action}.` } : s)) } : p));
  const press = (raw, step, right, today) => put(raw, ME, keep(readKept(raw, ME), step, right, today));
  const held = put(null, ME, one);
  /* The sentence edited: not asked today, kept through my answers, and asked again the day
     the sentence is as the ledger has it. */
  assert.deepEqual(asksBack(owed(readKept(held, ME), D3), reword(nctA)), [], "the example: a kept step whose sentence was edited is not asked");
  const after = press(press(held, q(HIST, histA), true, D3), q(NCT, nctC), false, D3);
  assert.deepEqual(readKept(after, ME), [one[0], { procedure: NCT, step: nctC, day: D3 }], "it is kept through a right answer and a miss beside it");
  assert.deepEqual(asksBack(owed(readKept(after, ME), D3), POOL), one, "and asked again once the sentence is the ledger's");
  /* One sentence edited can un-ask a step nobody edited (a question needs fair neighbours):
     a rule that dropped what today's checklist is not asked would take those too. */
  const everywhere = [...new Set(POOL.map((p) => p.procedure))].reduce((sum, name) => {
    const steps = stepsOf(name), was = askable(name, steps).map((s) => s.number);
    return sum + steps.reduce((n, e) => { const now = askable(name, steps.map((s) => (s.number === e.number ? { ...s, action: `${s.action}.` } : s))).map((s) => s.number); return n + was.filter((x) => x !== e.number && !now.includes(x)).length; }, 0);
  }, 0);
  assert.ok(everywhere > 0, `a full stop added to one sentence un-asks other steps too: ${everywhere} over the pool's checklists`);
}

console.log(`clinic kept logic: all assertions passed (asked again, a student who remembers nothing is right ${(100 * blankBack).toFixed(1)}% of ${blank.back}, with ${blank.kept} kept after sixty days; one who remembers every missed answer ${(100 * recallsBack).toFixed(1)}% of ${recalls.back}, two such on screen in ${(100 * recalls.two / recalls.back).toFixed(0)}%; "Not sure" every time: ${lost.met.size} steps met, ${lost.kept} kept; the owed patient's place over ${pulled} days: ${places.join(" ")}, chi-square ${chi.toFixed(1)})`);
