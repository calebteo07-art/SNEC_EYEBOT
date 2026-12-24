/* A day in the clinic: the engine. No screen, no network, no words of its own.
 *
 * A day is a list of booked patients. Each is a case with the checklist the station grades
 * it against. For each patient the engine asks once "what comes next?" and runs a
 * clinic clock on the answers.
 *
 *   - What is asked is the ledger's (asks.json), and nothing else. I read every sentence of
 *     the 21 checklists and wrote down which steps are one act with one place in the order,
 *     and for each of them which steps can only come after it ("not yet") and which must
 *     come before it and are not done again ("done"). A rule over categories was tried first
 *     and was not fair: it asked about pieces of lists and offered steps a clinician could
 *     defend (solo/JOURNAL.md, 2026-12-24).
 *   - The ledger quotes each step it names. A step is shown only while the checklist in hand
 *     still says those words, and says them once; a step beside a question only while it is
 *     still on the side of the step asked where the ledger read it. A sentence someone edits
 *     drops out of the game until it is read again, and takes with it any question it leaves
 *     short. The reading is a judgement, reviewed once (solo/JOURNAL.md, 2026-12-24): the
 *     tests hold its floors, not its fairness.
 *   - A question says where the student is with one step, `after`: a step the ledger reads
 *     as done at the step asked. A "done" option is fair only beside it. Without it a student
 *     who knows that the option must come before the step asked cannot tell whether it has
 *     been done, and either answer is right. So a "done" option is offered only with an
 *     `after` that the ledger reads as coming after the option (a stand). Where no stand
 *     exists the wrong options are both "not yet", which needs no place to be fair, and a
 *     step with no two fair options beside it is not asked. `after` is a fact and not the
 *     step just before: other steps can lie between it and the step asked (the fall-risk
 *     score is asked after "history of falls", four assessments early). So what a screen may
 *     say is "this is done; of these three, which is still to do and comes first", and never
 *     "you have just done this, what is next". The stand taken is the nearest to the step
 *     asked that fits.
 *   - A patient is asked one question, and a day's patients are on different checklists
 *     where the pool has that many. So what a verdict prints of one checklist (its steps,
 *     their numbers, what each was) is not asked about again that day. Four questions a
 *     patient were tried first: a checklist is too short to give four questions twelve
 *     different steps (19 of 20 were), the questions came in the checklist's order, and a
 *     student who knew no eye care and remembered the verdicts was right on 68% of a
 *     patient's later questions and 96% of the fourth. With a verdict that names only the
 *     first of the three and the step chosen that was 58%; with the questions out of order
 *     as well, 54%; with two questions a patient, 48%. Two questions that share no step
 *     would have closed it, and two checklists have no such pair and six more have three or
 *     fewer. With one question the same student is right 34% of the time, and chance is 33%
 *     (solo/JOURNAL.md, 2026-12-24, forty-sixth to forty-eighth runs).
 *   - What that does not close, each measured by the review of this change and none of it
 *     the draw's: (1) 38 sentences are on more than one checklist ("Wash hands"; fifteen
 *     shared by biometry and the OCT), so about one question in eleven shows a sentence a
 *     verdict printed earlier that day, and on those memory is right about 44%. That is
 *     mostly knowledge that carries. (2) The right answer is the longest of the three more
 *     often than a third of the time: by length alone, 40%. (3) Over many days a student
 *     who remembers only which sentences tend to be the answer reaches about 56% by day 30,
 *     because a fifth of the wrong options are steps the ledger never asks and the answer
 *     is the earliest of the three 57% of the time. (4) Where no step is named the answer
 *     is the checklist's opener among later steps, and plain sense of how any appointment
 *     goes ("greet" before "record") is right three times in four. The last two are the
 *     ledger's to mend, before a student's score is taken to mean eye care.
 *   - The step asked is drawn from all the ledger asks of the checklist, each as likely
 *     as another, and the wrong options are drawn from what may stand beside it. The plan
 *     draws from its own stream and not the one that picked the patients: from one stream
 *     the day's first patient was asked some steps half as often as others.
 *   - The clock is the clinic's, in seconds. A patient answered right and in time takes
 *     exactly the minutes the case gives (`estimated_minutes`), so a perfect day ends on time
 *     and nobody waits. A wrong answer costs the patient's minutes again, "not sure" and a slow answer
 *     too, and the patients booked behind wait that long.
 *   - "In time" is the question's own allowance: real seconds that grow with the words
 *     there are to read (`allowanceFor`). A day planned with no timer has none.
 *   - Scoring borrows two ideas from the station (tools/cases/station_score.py): every
 *     decision counts the same, and a critical step missed marks the patient. The station
 *     grades steps performed, not their order: this is the game's rule, not its. A critical
 *     step is missed by a wrong choice and never by "not sure": a guess risks the patient,
 *     and saying so does not.
 *
 * Every sentence a student reads is a step's own `action`; the engine deals in step numbers.
 * A checklist's order is the order its steps are given in. frontend/tests/clinic_day_logic.mjs holds
 * the rules here against the real checklists and cases, and tests/cases/test_clinic_asks.py
 * holds the ledger's quotes to the checklists. */
import asks from "./asks.json" with { type: "json" };

export interface Step { number: number; action: string; critical: boolean; category: string }
/** A booked patient: a case, the checklist it resolves to, and the minutes the case gives. */
export interface Patient { id: string; name: string; procedure: string; minutes: number; steps: Step[] }

/** Why an option is what it is: the next step, one not due yet, or one already done. */
export type Why = "next" | "later" | "done";
export interface Option { step: number; why: Why }
/** A question: the step that is next, the step the screen names as done (null where the
 *  ledger has none behind it), the options in the order shown, the clinic seconds it takes
 *  when answered right and in time, and the real seconds that is "in time" (null on a day
 *  with no timer). */
export interface Decision { step: number; after: number | null; options: Option[]; share: number; allowance: number | null }
/** A patient's place in the day: `booked` is the clinic second they are due. `decisions`
 *  holds the patient's one question (the clock and the summary count by question). */
export interface Visit { patient: Patient; booked: number; decisions: Decision[] }
/** `timed` is whether the day's questions have an allowance. */
export interface Day { seed: number; timed: boolean; visits: Visit[] }

/** The options a question has, the next step among them. */
export const CHOICES = 3;
/** The patients a day books, one question each. */
export const PATIENTS = 8;

/** The real seconds a question may take before it is slow, by the words it shows (the step
 *  named as done and the three options): ten seconds to decide and 0.4 s a word, rounded up
 *  to five seconds, never under 30 or over 120. A flat 30 s could not be read in at 200
 *  words a minute for one question in ten. The numbers are the lock's, unmeasured on a
 *  student. (In whole numbers, so that no rounding of 0.4 moves a step.) */
export function allowanceFor(words: number): number {
  if (!Number.isInteger(words) || words < 0) throw new RangeError(`a question shows a whole number of words, not ${words}`);
  return Math.min(120, Math.max(30, 5 * Math.ceil((50 + 2 * words) / 25)));
}
const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The ledger: for each checklist, the steps that may be asked, the steps that may stand
 *  beside each, and the sentence of every step named. */
export interface Ledger {
  checklists: { procedure: string; words: { [number: string]: string | undefined }; asks: { step: number; later: number[]; done: number[] }[] }[];
}
export const LEDGER: Ledger = asks;

/* A sentence as it is compared: capitals and spacing aside. Kept by sentence, of which the
   checklists have a few hundred: a day reads the same ones over and over. */
const SAID = new Map<string, string>();
function said(text: string): string {
  let out = SAID.get(text);
  if (out === undefined) {
    out = text.toLowerCase().replace(/\s+/g, " ").trim();
    SAID.set(text, out);
  }
  return out;
}

/** A step the screen can name as done, and the "done" steps that proves: the ledger reads
 *  each of them as coming before `after`. */
export interface Stand { after: Step; done: Step[] }
interface Reading { step: Step; later: Step[]; done: Step[]; stands: Stand[]; fair: boolean }

/* The ledger read against the checklist in hand: each step the ledger asks, in the
   checklist's order, with what may stand beside it. A named step stands only where the
   checklist has that number, says the ledger's words there, and says them nowhere else. A
   "not yet" that no longer comes after the step asked is dropped, a "done" that no longer
   comes before it too, and a step listed twice counts once. One step is read as before another where the later one lists it as
   done or it lists the later one as not yet, by what is left of those lists. A question is
   fair with one option of each kind, two "not yet", or two "done" proved by one stand. */
function read(procedure: string, steps: readonly Step[], ledger: Ledger): Reading[] {
  const entry = ledger.checklists.find((c) => c.procedure === procedure);
  if (!entry) return [];
  const words = steps.map((s) => said(s.action));
  const count = new Map<string, number>();
  for (const w of words) count.set(w, (count.get(w) ?? 0) + 1);
  const at = (number: number) => {
    const i = steps.findIndex((s) => s.number === number);
    const quote = entry.words[String(number)];
    return i >= 0 && quote !== undefined && words[i] === said(quote) && count.get(words[i]) === 1 ? i : -1;
  };
  const held = new Map<number, { later: number[]; done: number[] }>();
  for (const ask of entry.asks) {
    const i = at(ask.step);
    if (i < 0) continue;
    const once = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);
    held.set(i, { later: once(ask.later.map(at).filter((j) => j > i)), done: once(ask.done.map(at).filter((j) => j >= 0 && j < i)) });
  }
  const before = (x: number, y: number) => Boolean(held.get(y)?.done.includes(x) || held.get(x)?.later.includes(y));
  const pick = (list: number[]) => list.map((j) => steps[j]);
  return [...held.entries()].sort(([a], [b]) => a - b).map(([i, { later, done }]) => {
    const stands = done.map((a) => ({ after: steps[a], done: pick(done.filter((d) => before(d, a))) })).filter((s) => s.done.length > 0);
    const fair = (later.length > 0 && stands.length > 0) || later.length >= CHOICES - 1 || stands.some((s) => s.done.length >= CHOICES - 1);
    return { step: steps[i], later: pick(later), done: pick(done), stands, fair };
  });
}

/** What the ledger still says of step `number`, each list in checklist order: the steps that
 *  come after it, the steps done by then, and the stands among those. All empty for a step
 *  the ledger does not ask. Whether it makes a question is `askable`'s to say. */
export function candidates(procedure: string, steps: readonly Step[], number: number, ledger: Ledger = LEDGER): { later: Step[]; done: Step[]; stands: Stand[] } {
  if (!steps.some((s) => s.number === number)) throw new RangeError(`the checklist has no step ${number}`);
  const found = read(procedure, steps, ledger).find((a) => a.step.number === number);
  return { later: found?.later ?? [], done: found?.done ?? [], stands: found?.stands ?? [] };
}

/** The steps a question can be about, in the checklist's order: the ones the ledger asks
 *  that two fair options can stand beside. */
export function askable(procedure: string, steps: readonly Step[], ledger: Ledger = LEDGER): Step[] {
  return read(procedure, steps, ledger).filter((a) => a.fair).map((a) => a.step);
}

/** A seed from a text (FNV-1a), so a day can be named: a date and a student. */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/* A small seeded generator (mulberry32), so a day can be made again from its seed. */
function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(items: readonly T[], roll: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The day's patients: a different procedure each where there are enough, then others. The
 *  procedures are drawn first and then a case of each, so a procedure with many cases is
 *  booked no more often than one with a single case. Only cases the ledger has a question
 *  for, and (ids being different) the same whatever order they come in. */
export function pickPatients(pool: readonly Patient[], seed: number, count = PATIENTS, ledger: Ledger = LEDGER): Patient[] {
  const roll = dice(seed);
  const able = pool.filter((p) => askable(p.procedure, p.steps, ledger).length > 0).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const kinds = shuffled([...new Set(able.map((p) => p.procedure))].sort(), roll);
  const firsts = kinds.map((kind) => {
    const of = able.filter((p) => p.procedure === kind);
    return of[Math.floor(roll() * of.length)];
  });
  return [...firsts, ...shuffled(able.filter((p) => !firsts.includes(p)), roll)].slice(0, count);
}

/* A patient's question: one step of those the ledger asks, each as likely as another.
   Beside it: one "not yet" and one "done" where a stand proves one, the last such stand
   named as `after`; else two "not yet", with the last of the step's "done" named where it
   has any; else (a step the ledger reads nothing as after) two "done" of the last stand
   that proves two. Each kind is drawn. */
function decisionFor(patient: Patient, roll: () => number, ledger: Ledger, timed: boolean): Decision {
  const { steps } = patient;
  if (!Number.isInteger(patient.minutes) || patient.minutes <= 0) throw new RangeError(`${patient.id} is booked for ${patient.minutes} minutes`);
  const seen = new Set<number>();
  for (const s of steps) {
    if (seen.has(s.number)) throw new RangeError(`${patient.id} has step ${s.number} twice`);
    seen.add(s.number);
  }
  const can = read(patient.procedure, steps, ledger).filter((a) => a.fair);
  if (can.length === 0) throw new RangeError(`${patient.id} has nothing to ask: the ledger allows no question on its checklist as it stands`);
  const { step, later, done, stands } = can[Math.floor(roll() * can.length)];
  const drawn = (list: readonly Step[], why: Why) => shuffled(list, roll).map((s): Option => ({ step: s.number, why }));
  const notYet = drawn(later, "later");
  let after: Step | null = done.length > 0 ? done[done.length - 1] : null;
  let beside = notYet.slice(0, CHOICES - 1);
  const stand = (notYet.length > 0 ? stands : stands.filter((s) => s.done.length >= CHOICES - 1)).at(-1);
  if (stand) {
    after = stand.after;
    beside = [...notYet.slice(0, 1), ...drawn(stand.done, "done")].slice(0, CHOICES - 1);
  }
  const options = shuffled<Option>([{ step: step.number, why: "next" }, ...beside], roll);
  const action = new Map(steps.map((s) => [s.number, s.action]));
  const shown = [...options.map((o) => o.step), ...(after ? [after.number] : [])];
  const allowance = timed ? allowanceFor(shown.reduce((n, at) => n + wordsIn(action.get(at)!), 0)) : null;
  return { step: step.number, after: after?.number ?? null, share: patient.minutes * 60, allowance, options };
}

/* What sets the plan's stream apart from the pick's, which is the seed's own. */
const PLAN = 0x9e3779b9;

/** The day: the patients in the order given, each booked for the second the one before is
 *  due to leave. `timed` false is the day with no timer: no question has an allowance. */
export function planDay(patients: readonly Patient[], seed: number, timed = true, ledger: Ledger = LEDGER): Day {
  const roll = dice(seed ^ PLAN);
  if (new Set(patients.map((p) => p.id)).size !== patients.length) throw new RangeError("a patient is booked twice in one day");
  let booked = 0;
  const visits = patients.map((patient) => {
    const visit: Visit = { patient, booked, decisions: [decisionFor(patient, roll, ledger, timed)] };
    booked += patient.minutes * 60;
    return visit;
  });
  return { seed, timed, visits };
}

/** One answer: the step chosen (null is "not sure"), whether it took longer than the
 *  question's allowance, and what it cost in clinic seconds. */
export interface Answer { chosen: number | null; right: boolean; slow: boolean; cost: number }
/** A day being played: the plan and the answers so far. Never changed, only made again. */
export interface State { day: Day; answers: Answer[] }

export function open(day: Day): State {
  return { day, answers: [] };
}

/** The clinic clock, in seconds: what the answers so far have cost. */
export function clock(state: State): number {
  return state.answers.reduce((n, a) => n + a.cost, 0);
}

/* Where the nth answer of a day belongs. */
function at(day: Day, n: number): { visit: number; index: number } | null {
  let left = n;
  for (let visit = 0; visit < day.visits.length; visit += 1) {
    const { length } = day.visits[visit].decisions;
    if (left < length) return { visit, index: left };
    left -= length;
  }
  return null;
}

/** The question in front of the student, or null once the day has ended. `after` is the one
 *  step a screen names as done (the decision's, as the checklist has it). A screen prints no
 *  other step from before the one asked: a "done" option is among them, and so are steps the
 *  ledger never shows. Nor a step's `category` or `critical` before the answer: by category
 *  alone a student who knows nothing is right 48 times in 100. Nothing here stops a screen
 *  that reads `patient.steps` for itself. */
export interface Facing { visit: number; index: number; patient: Patient; decision: Decision; after: Step | null }
export function facing(state: State): Facing | null {
  const where = at(state.day, state.answers.length);
  if (!where) return null;
  const { patient, decisions } = state.day.visits[where.visit];
  const decision = decisions[where.index];
  return { ...where, patient, decision, after: patient.steps.find((s) => s.number === decision.after) ?? null };
}

/** Answer the question in front: a step among its options, or null for "not sure". `seconds`
 *  is the real time the answer took. The patient's minutes are spent once, once
 *  more for an answer that is not right ("not sure" among them) and once more for a slow one.
 *  After the day has ended a press changes nothing. */
export function answer(state: State, chosen: number | null, seconds: number): State {
  const f = facing(state);
  if (!f) return state;
  if (chosen !== null && !f.decision.options.some((o) => o.step === chosen)) throw new RangeError(`step ${chosen} is not an option of this question`);
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError(`an answer takes zero seconds or more, not ${seconds}`);
  const right = chosen === f.decision.step;
  const slow = f.decision.allowance !== null && seconds > f.decision.allowance;
  const cost = f.decision.share * (1 + (right ? 0 : 1) + (slow ? 1 : 0));
  return { day: state.day, answers: [...state.answers, { chosen, right, slow, cost }] };
}

/** The waiting room: who is due and not yet in the chair, and for how many seconds. */
export function waiting(state: State): { patient: Patient; since: number }[] {
  const f = facing(state);
  if (!f) return [];
  const now = clock(state);
  return state.day.visits.slice(f.visit + 1).filter((v) => v.booked <= now).map((v) => ({ patient: v.patient, since: now - v.booked }));
}

/** An answer that was not right: the step that was next, the step the screen had named as
 *  done, the step chosen (null for "not sure"), and whether that one was not due yet or done
 *  already. */
export interface Miss { patient: Patient; step: Step; after: Step | null; chosen: Step | null; why: "later" | "done" | "not-sure" }
/** A patient answered for. `unsure` counts the "not sure" answers, which
 *  are not right and not wrong. `waited` is the seconds between the booking and the chair;
 *  `missedCritical` is the critical steps a wrong choice was made at (never "not sure"), and
 *  `safe` is that there are none. */
export interface PatientResult { patient: Patient; asked: number; right: number; unsure: number; missedCritical: Step[]; safe: boolean; took: number; waited: number }
/** The clinic seconds lost so far, by cause: an answer both wrong and slow is in two. */
export interface Lost { wrong: number; unsure: number; slow: number }
/** The day so far. Every answer is right, wrong or "not sure" (`unsure`), and `slow` counts
 *  the slow ones of any kind. `safe` counts the patients with no critical step missed so far,
 *  the one in the chair among them; an empty day is finished. `lost` adds up to what the
 *  clock is ahead of a perfect day. `over` is how late the day ended, and stays 0 until it has:
 *  it is then `lost`'s sum. `misses` are the wrong answers and the "not sure", in order. */
export interface Summary { finished: boolean; asked: number; right: number; wrong: number; unsure: number; slow: number; safe: number; over: number; lost: Lost; patients: PatientResult[]; misses: Miss[] }

export function summary(state: State): Summary {
  const { day, answers } = state;
  const patients: PatientResult[] = [];
  const misses: Miss[] = [];
  const lost: Lost = { wrong: 0, unsure: 0, slow: 0 };
  let n = 0;
  let now = 0;
  for (const visit of day.visits) {
    if (n >= answers.length) break;
    const { patient } = visit;
    const result: PatientResult = { patient, asked: 0, right: 0, unsure: 0, missedCritical: [], safe: true, took: 0, waited: now - visit.booked };
    for (const decision of visit.decisions) {
      if (n >= answers.length) break;
      const a = answers[n];
      n += 1;
      result.asked += 1;
      result.took += a.cost;
      if (a.slow) lost.slow += decision.share;
      if (a.right) { result.right += 1; continue; }
      if (a.chosen === null) { result.unsure += 1; lost.unsure += decision.share; } else lost.wrong += decision.share;
      const step = patient.steps.find((s) => s.number === decision.step)!;
      const chosen = a.chosen === null ? null : patient.steps.find((s) => s.number === a.chosen)!;
      const why = a.chosen === null ? "not-sure" : (decision.options.find((o) => o.step === a.chosen)!.why as "later" | "done");
      misses.push({ patient, step, after: patient.steps.find((s) => s.number === decision.after) ?? null, chosen, why });
      if (step.critical && chosen) result.missedCritical.push(step);
    }
    result.safe = result.missedCritical.length === 0;
    now += result.took;
    patients.push(result);
  }
  const finished = at(day, answers.length) === null;
  const due = day.visits.reduce((t, v) => t + v.patient.minutes * 60, 0);
  return {
    finished,
    asked: answers.length,
    right: answers.filter((a) => a.right).length,
    wrong: answers.filter((a) => !a.right && a.chosen !== null).length,
    unsure: answers.filter((a) => a.chosen === null).length,
    slow: answers.filter((a) => a.slow).length,
    safe: patients.filter((p) => p.safe).length,
    over: finished ? now - due : 0,
    lost,
    patients,
    misses,
  };
}
