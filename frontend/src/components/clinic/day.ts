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
 *     "you have just done this, what is next". The stands that fit are each as likely as
 *     another.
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
 *     the draw's: (1) 41 sentences are on more than one checklist ("Perform hand hygiene."; fifteen
 *     shared by biometry and the OCT), so about one question in ten shows a sentence a
 *     verdict printed earlier that day, and on those memory is right about 38%. That is
 *     mostly knowledge that carries. (2) The right answer is the longest of the three more
 *     often than a third of the time: by length alone, 40%. (3) Over many days a student
 *     who remembers only how often each sentence was the answer is right 46% of the time
 *     by day 30 (55% while the wrong options were drawn evenly from shorter lists; see the
 *     next point). That 46% is two memories spoiling each other. Whether a step is named
 *     is on screen, and the same student keeping the memory apart for the two kinds of
 *     question is right 72% of the time: 95% where no step is named and 63% where one is.
 *     Within a checklist none of the "not yet" steps beside a question with no step named
 *     is ever the answer to one. One who remembers which sentence was the answer beside
 *     each step named is right 81% of the time: an answer key, filling up. (4) A list of
 *     words written blind ("greet" is early, "record" is late) is right 43% of the time
 *     where no step is named (66% before); a list fitted to the other twenty checklists,
 *     by a student who has never played, 88% there, 68% where a step is named and 74%
 *     overall (some of their sentences are this checklist's own). A question comes out
 *     one of four ways: no step named and the answer the first of the three in the
 *     checklist's order (30% of questions); a step named and the answer the first (26%),
 *     the middle (25%) or the last (19%). Nine steps are only ever the answer (seven
 *     wipes before a test, which nothing is read as coming before, and the visual field's
 *     first two).
 *   - So the score is practice and is not kept. I measured four other ways of setting the
 *     questions against the students of (3) and (4) (the openers never asked; a step with
 *     two "not yet" steps asked with no step named half the time, or every time; both):
 *     the memory kept apart stayed between 63% and 81% and the fitted list between 68% and
 *     78%. A right answer cannot tell a student who knows the order from one who remembers
 *     the key or how visits tend to go. A day's result says how the day went. It is not
 *     evidence that a student knows eye care, and a screen keeps, sends and compares no
 *     score (docs/design-locks.md, "A day in the clinic", criterion 11). The numbers are
 *     held in frontend/tests/clinic_day_logic.mjs, section 2c (solo/JOURNAL.md,
 *     2026-12-24, forty-ninth and fiftieth runs).
 *   - The step asked is drawn from the steps of the checklist that the ledger asks and
 *     that have a fair question, each as likely as another. The wrong options are drawn from what may stand beside it, and not
 *     evenly (`settings`). A step counts one over the number of questions it can stand
 *     beside, so that a step with few places is not on screen mostly as the answer; a step
 *     the ledger never asks, which is never the answer, counts an eighth of that; and a
 *     "not yet" step counts half for each place down the list, to an eighth, so that the
 *     steps beside the one asked are more often its near neighbours than the far end of the
 *     visit. The numbers are mine, chosen among a dozen settings that came out within a
 *     point or two of each other (solo/JOURNAL.md, 2026-12-24, forty-ninth run). The plan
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
 *  for, and (ids being different) the same whatever order they come in.
 *
 *  `first` is the procedures owed a question from another day (kept.ts), the oldest first.
 *  Where the seed alone would leave one out, it is booked in place of the last procedure
 *  the seed drew that is not owed, and the day's order is drawn again: left where the cut
 *  put it, the patient brought in would always be the last, and the last question's answer
 *  the one a student missed before. Where the seed books every owed procedure anyway, and
 *  with nothing owed, the day is the seed's own. */
export function pickPatients(pool: readonly Patient[], seed: number, count = PATIENTS, ledger: Ledger = LEDGER, first: readonly string[] = []): Patient[] {
  const roll = dice(seed);
  const able = pool.filter((p) => askable(p.procedure, p.steps, ledger).length > 0).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const kinds = shuffled([...new Set(able.map((p) => p.procedure))].sort(), roll);
  const firsts = kinds.map((kind) => {
    const of = able.filter((p) => p.procedure === kind);
    return of[Math.floor(roll() * of.length)];
  });
  const own = [...firsts, ...shuffled(able.filter((p) => !firsts.includes(p)), roll)].slice(0, count);
  const owed = [...new Set(first)].filter((kind) => kinds.includes(kind));
  if (owed.every((kind) => own.some((p) => p.procedure === kind))) return own;
  const booked = [...owed, ...kinds.filter((kind) => !owed.includes(kind))].slice(0, count);
  return shuffled(firsts.filter((p) => booked.includes(p.procedure)), roll);
}

/** One way a question can be set: the step named as done, the two steps beside the next
 *  one, and how likely the draw is to take it. A question's settings add up to one. */
export interface Setting { after: Step | null; beside: Option[]; chance: number }

/** A step the ledger never asks counts this much less, beside a question, than one it asks. */
export const RARE = 8;
/** Each place down a question's "not yet" list halves a step's chance, for this many places. */
export const HALVINGS = 3;

/* How much each step counts when a question's wrong options are drawn. One over the number
   of questions it can stand beside: a step that fits few questions would be on screen
   mostly as the answer, and a student who remembered only that would be right. A step the
   ledger never asks is never the answer, so it counts an eighth: it can still be met. */
function weights(readings: readonly Reading[]): Map<number, number> {
  const reach = new Map<number, number>();
  for (const a of readings) for (const s of new Set([...a.later, ...a.stands.flatMap((x) => x.done)])) reach.set(s.number, (reach.get(s.number) ?? 0) + 1);
  const asked = new Set(readings.map((a) => a.step.number));
  return new Map([...reach].map(([n, r]) => [n, (asked.has(n) ? 1 : 1 / RARE) / r]));
}

/* Every way to set a question. One "not yet" and one "done" where a stand proves one, with
   that stand's step named; else two "not yet", with the last of the step's "done" named
   where it has any; else (a step the ledger reads nothing as after) two "done" of a stand
   that proves two. The stands that fit are each as likely as another. Under a stand a pair
   is as likely as its two steps' weights multiplied, and a "not yet" step counts half as
   much for each place down the list, to an eighth: the steps soon after the one asked are
   the ones a student has to know apart, and a far one ("switch off the machine") is told
   by how any appointment goes. */
function settingsOf({ later, done, stands }: Reading, weight: ReadonlyMap<number, number>): Setting[] {
  type Drawn = Option & { w: number };
  const notYet = later.map((s, i): Drawn => ({ step: s.number, why: "later", w: weight.get(s.number)! / 2 ** Math.min(i, HALVINGS) }));
  const behind = (stand: Stand) => stand.done.map((s): Drawn => ({ step: s.number, why: "done", w: weight.get(s.number)! }));
  const pairs = (list: Drawn[]) => list.flatMap((x, i) => list.slice(i + 1).map((y): [Drawn, Drawn] => [x, y]));
  const fit = later.length > 0 ? stands : stands.filter((s) => s.done.length >= CHOICES - 1);
  const groups = fit.length === 0
    ? [{ after: done.at(-1) ?? null, sets: pairs(notYet) }]
    : fit.map((stand) => ({ after: stand.after, sets: later.length > 0 ? notYet.flatMap((x) => behind(stand).map((y): [Drawn, Drawn] => [x, y])) : pairs(behind(stand)) }));
  return groups.flatMap(({ after, sets }) => {
    const total = sets.reduce((n, [x, y]) => n + x.w * y.w, 0);
    return sets.map(([x, y]): Setting => ({ after, beside: [{ step: x.step, why: x.why }, { step: y.step, why: y.why }], chance: (x.w * y.w) / total / groups.length }));
  });
}

/* The questions a checklist has, each with its settings. The plan and `settings` both read
   this, so what one is tested to do the other does. */
function questions(procedure: string, steps: readonly Step[], ledger: Ledger): { step: Step; ways: Setting[] }[] {
  const can = read(procedure, steps, ledger).filter((a) => a.fair);
  const weight = weights(can);
  return can.map((a) => ({ step: a.step, ways: settingsOf(a, weight) }));
}

/** Every way the question about step `number` can be set, with its chance. Empty for a step
 *  that is not asked. */
export function settings(procedure: string, steps: readonly Step[], number: number, ledger: Ledger = LEDGER): Setting[] {
  if (!steps.some((s) => s.number === number)) throw new RangeError(`the checklist has no step ${number}`);
  return questions(procedure, steps, ledger).find((q) => q.step.number === number)?.ways ?? [];
}

/* A patient's question: one step of those the ledger asks, each as likely as another, set
   in one of its ways by their chances. Three rolls and the shuffle's: the step, the
   setting, the order of the options. `back` is a step owed from another day: where the
   checklist can still be asked it, it is the step asked, set as any question is. The
   step's roll is spent all the same, so the patients after are asked what the seed alone
   would ask them. */
function decisionFor(patient: Patient, roll: () => number, ledger: Ledger, timed: boolean, back: number | undefined): Decision {
  const { steps } = patient;
  if (!Number.isInteger(patient.minutes) || patient.minutes <= 0) throw new RangeError(`${patient.id} is booked for ${patient.minutes} minutes`);
  const seen = new Set<number>();
  for (const s of steps) {
    if (seen.has(s.number)) throw new RangeError(`${patient.id} has step ${s.number} twice`);
    seen.add(s.number);
  }
  const can = questions(patient.procedure, steps, ledger);
  if (can.length === 0) throw new RangeError(`${patient.id} has nothing to ask: the ledger allows no question on its checklist as it stands`);
  const drawn = can[Math.floor(roll() * can.length)];
  const asked = can.find((q) => q.step.number === back) ?? drawn;
  const { ways } = asked;
  let left = roll();
  const way = ways.find((w) => (left -= w.chance) < 0) ?? ways[ways.length - 1];
  const options = shuffled<Option>([{ step: asked.step.number, why: "next" }, ...way.beside], roll);
  const action = new Map(steps.map((s) => [s.number, s.action]));
  const shown = [...options.map((o) => o.step), ...(way.after ? [way.after.number] : [])];
  const allowance = timed ? allowanceFor(shown.reduce((n, at) => n + wordsIn(action.get(at)!), 0)) : null;
  return { step: asked.step.number, after: way.after?.number ?? null, share: patient.minutes * 60, allowance, options };
}

/* What sets the plan's stream apart from the pick's, which is the seed's own. */
const PLAN = 0x9e3779b9;

/** The day: the patients in the order given, each booked for the second the one before is
 *  due to leave. `timed` false is the day with no timer: no question has an allowance.
 *  `back` is the steps owed from another day (kept.ts's `asksBack`): a patient on one's
 *  procedure is asked it, the first given where there are two. Nothing in the plan says
 *  which question was brought back: a screen says so after the answer, never before. */
export function planDay(patients: readonly Patient[], seed: number, timed = true, ledger: Ledger = LEDGER, back: readonly { procedure: string; step: number }[] = []): Day {
  const roll = dice(seed ^ PLAN);
  if (new Set(patients.map((p) => p.id)).size !== patients.length) throw new RangeError("a patient is booked twice in one day");
  let booked = 0;
  const visits = patients.map((patient) => {
    const visit: Visit = { patient, booked, decisions: [decisionFor(patient, roll, ledger, timed, back.find((b) => b.procedure === patient.procedure)?.step)] };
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
 *  a student who has learnt which kinds come first is right about 60 times in 100. Nothing here stops a screen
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
