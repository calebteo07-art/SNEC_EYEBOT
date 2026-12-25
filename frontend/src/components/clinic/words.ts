/* A day in the clinic: every sentence the screen says that is not a step's own.
 *
 * The engine (day.ts) deals in step numbers and has no words. The lock (docs/design-locks.md,
 * "A day in the clinic") fixes the frame words by the question's form, because the first
 * wording drawn was false for 45% of questions. They are all here, as functions of the
 * engine's own values, so that one logic test (frontend/tests/clinic_words_logic.mjs) can
 * read every one over every question. The screen (DayScreen.tsx) writes nothing of its own
 * about a question, an answer or the day: only its loading and error lines and two labels.
 *
 * What a sentence here may say:
 *   - The step named as done is a fact and not the step before: "Done.", never "just done".
 *   - The right answer is the first of the options that are still to do. Where no option is
 *     done that is "the first of these three". Where one is, it is not: the done option
 *     comes before it in the checklist. So the reason is written by the form, with the
 *     numbers the verdict's list shows.
 *   - Never "next", "just done", "first to do" or "comes next" about a step.
 *   - A cost is the game's rule and is said as one: "the clinic clock moves".
 *   - "Critical step missed", never "not safe".
 *   - Clinic time is minutes. Real seconds are printed once: "10 seconds left".
 *   - That a question is asked again from an earlier day is said after its answer and never
 *     before it: before, it would point at the answer. The sheet says only that the day has
 *     such questions, with no count. That a step is kept, or let go, is said only once the
 *     device has been read back. */
import type { Answer, Decision, Patient, State, Step, Summary, Visit } from "./day.ts";
import { clock } from "./day.ts";

/** The first booking of the day, in minutes after midnight. The clinic's clock is drawn
 *  from here: the engine's second 0 is 09:00. */
export const OPENS = 9 * 60;

const two = (n: number) => String(n).padStart(2, "0");
/** Whole clinic minutes in a number of clinic seconds. */
export const mins = (seconds: number) => Math.floor(seconds / 60);
/** A clinic second as the wall clock shows it: "09:27". */
export function timeOf(seconds: number): string {
  const m = OPENS + mins(seconds);
  return `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;
}

/* ── The sheet before the day opens, and the frame round it ── */
export const TITLE = "A day in the clinic";
export const PRACTICE = "Practice day";
export const KEPT = "No score is kept.";
export const OPEN_KEY = "Open the clinic";
export const NEXT_KEY = "Call the next patient";
export const CLOSE_KEY = "Close the clinic";
export const AGAIN_KEY = "Another day";
export const TIMED = "Timed";
export const UNTIMED = "No timer";
export const NOT_SURE = "Not sure";
export const TEN_LEFT = "10 seconds left";
export const BACK_KEY = "Back to the patient";
export const SHEET_KEY = "The day sheet";
export const NOBODY = "No patient can be booked yet.";
export const NOBODY_WHY = "The day books from the patients you have unlocked in the waiting room, and none of them has a procedure with questions yet.";
/** What the day is, said once on the sheet before it opens. */
export function rules(patients: number, timed: boolean): string {
  const many = patients === 1 ? "One patient, one question" : `${patients} patients, one question each`;
  return `${many}, about the order of the patient's procedure. A wrong answer or "${NOT_SURE}" costs the patient's minutes again${timed ? ", and so does a slow one" : ""}. The patients booked behind wait that long.`;
}
/** On the sheet, where the day asks again a step kept from another day (kept.ts): that it
 *  does, and never which question or how many past "one". `KEEPS` is said on every sheet,
 *  before anything is written. */
export const KEEPS = "A step you miss is kept on this device, to be asked again another day.";
export const backToday = (asked: number) => (asked === 1 ? "One of today's questions is a step you missed on an earlier day." : "Some of today's questions are steps you missed on an earlier day.");
/** Under the sheet's rows, where the device holds a step of this student's: what is kept,
 *  and a key that forgets it. Never which steps or how many. Asked once more in place;
 *  `back` is whether today's day asks a kept step, and so is planned again without it.
 *  `forgotLine` is said only once the device, read back, holds no step of the student's. */
export const KEPT_TITLE = "Kept on this device";
export const KEPT_REST = "Steps you missed, to be asked again another day.";
export const FORGET_KEY = "Forget my missed steps";
export const forgetAsk = (back: boolean) => `Forget the steps kept for you on this device?${back ? " Today will be planned again without them." : ""}`;
export const KEEP_KEY = "Keep them";
export const FORGET_YES = "Forget them";
export const forgotLine = (back: boolean) => `Forgotten. No step of yours is kept on this device.${back ? " Today was planned again without them." : ""}`;
export const FORGET_FAILED = "This device could not forget them. Your missed steps may still be kept.";
export const practiceLine = (timed: boolean) => `${PRACTICE} · ${timed ? "timed" : "no timer"}`;

/* ── The question ── */
/** The patient's line: who, how old, what for. */
export const patientLine = (p: { name: string; age: number; procedure: string }) => `${p.name}, ${p.age} · ${p.procedure}`;
/** "Booked 09:15." and, where the patient was called a minute or more after it, how late. */
export function calledLine(visit: Visit, now: number): string {
  const late = mins(now - visit.booked);
  return late >= 1 ? `Booked ${timeOf(visit.booked)}. Called ${late} min late.` : `Booked ${timeOf(visit.booked)}.`;
}

/** Where the student is in the checklist, by the question's form. With a step named the
 *  screen prints "Done.", the step's sentence and `BETWEEN`; with none, one of two lines. */
export const DONE = "Done.";
export const BETWEEN = "Other steps may lie between.";
export const NOTHING_DONE = "Nothing is done yet.";
/* Not "Partway through the checklist.", the first wording: read over the 26 questions that
   have no step named and are not the checklist's first, it said steps were done that the
   ledger would not call done (a wipe that may come before the patient is called, a first
   step that is no act). This says only what is known. */
export const PARTWAY = "Earlier steps may be done.";
export function stateLine(patient: Patient, decision: Decision): string {
  if (decision.after !== null) return DONE;
  return patient.steps[0].number === decision.step ? NOTHING_DONE : PARTWAY;
}

export const ASK_NONE_DONE = "None of these three is done yet. Which comes first?";
export const ASK_SOME_DONE = "Which of these is still to do, and comes first?";
/** The heading over the options. Without the first a student cannot tell whether an option
 *  is done; over a done option "still to do" is the question. */
export function heading(decision: Decision): string {
  return decision.options.some((o) => o.why === "done") ? ASK_SOME_DONE : ASK_NONE_DONE;
}

/* ── The verdict ── */
const stepsList = (numbers: number[]) => (numbers.length === 1 ? `Step ${numbers[0]} is` : `Steps ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]} are`);

/** Why the answer is the answer, in the numbers of the verdict's list. Three forms: no
 *  option done (the answer is the first of the three); one done and one not yet (the answer
 *  is between them); two done (the answer is the only one still to do). */
export function reasonRight(decision: Decision): string {
  const done = decision.options.filter((o) => o.why === "done").map((o) => o.step).sort((a, b) => a - b);
  const later = decision.options.filter((o) => o.why === "later").map((o) => o.step).sort((a, b) => a - b);
  if (done.length === 0) return `Step ${decision.step} is the first of these three.`;
  if (later.length === 0) return `${stepsList(done)} done. Step ${decision.step} is the one still to do.`;
  return `${stepsList(done)} done, and step ${decision.step} comes before step ${later[0]}.`;
}

export interface Verdict { heading: string; reason: string; cost: string; critical: string | null }
export const CRITICAL = "Critical step missed.";
/** What an answer was, as the verdict's heading and the sheet's row say it. */
export function outcome(decision: Decision, answer: Answer): "Right" | "Not yet due" | "Done already" | "Not sure" {
  if (answer.right) return "Right";
  if (answer.chosen === null) return NOT_SURE;
  return decision.options.find((o) => o.step === answer.chosen)!.why === "done" ? "Done already" : "Not yet due";
}
/** The verdict on one answer: what it was, why, what it cost, and whether a critical step
 *  was missed (a wrong choice at one; never "Not sure"). */
export function verdict(patient: Patient, decision: Decision, answer: Answer): Verdict {
  const what = outcome(decision, answer);
  const reason = what === "Not yet due" ? `Step ${decision.step} comes before step ${answer.chosen}.`
    : what === "Done already" ? `Step ${answer.chosen} comes before step ${decision.after}, which is done.`
      : reasonRight(decision);
  /* What it cost beside what the visit takes anyway: the sheet's row says only the second
     ("15 min over"), and the two numbers side by side read as a contradiction without it. */
  const moved = `the clinic clock moves ${mins(answer.cost)} min, ${mins(answer.cost - decision.share)} min over.`;
  const why = [what === "Right" ? null : what === NOT_SURE ? NOT_SURE : "Wrong answer", answer.slow ? (what === "Right" ? "Slow" : "slow") : null].filter(Boolean);
  const cost = why.length === 0 ? `The clinic clock moves ${mins(answer.cost)} min.` : `${why.join(", and ")}: ${moved}`;
  const step = patient.steps.find((s) => s.number === decision.step)!;
  return { heading: `${what}.`, reason, cost, critical: step.critical && what !== "Right" && what !== NOT_SURE ? CRITICAL : null };
}

/** Under the verdict of a question asked again: when it was missed (`since` is kept.ts's
 *  "yesterday", "3 days ago" or "before") and, where the device took the write (`written`),
 *  what becomes of it. A right answer lets it go; any other keeps it for another day. Not
 *  "it will not be brought back": the day may ask the step by chance, and a new miss keeps
 *  it again. */
export function backLine(since: string, right: boolean, written: boolean): string {
  const from = `You missed this step ${since === "before" ? "on an earlier day" : since}.`;
  if (!written) return from;
  return right ? `${from} Right this time: it is no longer kept.` : `${from} It stays kept, to be asked again another day.`;
}

/** A step of the verdict's list, with what it was. */
export interface Shown { step: Step; tag: "Done" | "Still to do, first" | "Not yet due"; chosen: boolean; critical: boolean }
/** Beside the step asked, once it is answered, where the checklist marks it critical: so
 *  "Critical step missed." names its step. Never before the answer. */
export const CRITICAL_TAG = "Critical step";
export const LIST_TITLE = "These steps, in the checklist's order";
export const LIST_NOTE = "Other steps may lie between them.";
export const YOURS = "Your answer";
/** The steps a question showed (its options and the step named as done) in the checklist's
 *  order, each with its tag. Nothing else of the checklist. */
export function shown(patient: Patient, decision: Decision, answer: Answer): Shown[] {
  const tagOf = new Map<number, Shown["tag"]>(decision.options.map((o) => [o.step, o.why === "next" ? "Still to do, first" : o.why === "done" ? "Done" : "Not yet due"]));
  if (decision.after !== null) tagOf.set(decision.after, "Done");
  return patient.steps.filter((s) => tagOf.has(s.number)).map((step) => ({ step, tag: tagOf.get(step.number)!, chosen: step.number === answer.chosen, critical: step.critical && step.number === decision.step }));
}

/* ── The sheet's rows and the strip ── */
/** One row's state, in words. Answered: what the answer was and the minutes it cost over the
 *  visit's own. Not yet: where the patient is against the clinic clock. `chair` is the place
 *  of the patient whose question is on screen, or null on the sheet before the day opens. */
export function rowState(state: State, index: number, chair: number | null): string {
  const visit = state.day.visits[index];
  const answer = state.answers[index];
  if (answer) {
    const decision = visit.decisions[0];
    const what = outcome(decision, answer);
    const over = mins(answer.cost - decision.share);
    const said = `${what}${answer.slow ? ", slow" : ""}`;
    return over > 0 ? `${said} · ${over} min over` : `${said}.`;
  }
  const now = clock(state);
  const late = mins(now - visit.booked);
  if (index === chair) return late >= 1 ? `In the chair. Called ${late} min late.` : "In the chair.";
  if (visit.booked > now) return "Booked.";
  return late >= 1 ? `Waiting ${late} min.` : "Due now.";
}
/** Whether a row's patient had a critical step missed. */
export function rowCritical(state: State, index: number): boolean {
  const answer = state.answers[index];
  if (!answer || answer.right || answer.chosen === null) return false;
  const { patient, decisions } = state.day.visits[index];
  return patient.steps.find((s) => s.number === decisions[0].step)!.critical;
}

/** The strip over a question or a verdict: the clinic time, how late, who has waited a
 *  minute or more behind the patient in the chair, and which patient this is. `at` is the
 *  patient's place in the day (0 for the first), `called` the clinic second they were
 *  called. Over a question "late" is how late this patient was called; over the verdict it
 *  is how late the clinic now runs, so that what the answer cost shows where it is said. */
export function strip(state: State, at: number, called: number): { time: string; late: string; waiting: string; place: string } {
  const now = clock(state);
  const visits = state.day.visits;
  const answered = state.answers.length > at;
  const late = mins(answered ? now - visits[at].booked - visits[at].decisions[0].share : called - visits[at].booked);
  const queue = visits.slice(at + 1).filter((v) => mins(now - v.booked) >= 1).length;
  return {
    time: timeOf(now),
    late: late >= 1 ? `${late} min late` : "on time",
    waiting: queue === 0 ? "nobody waiting" : `${queue} waiting`,
    place: `Patient ${at + 1} of ${visits.length}`,
  };
}

/* ── The summary ── */
export function closedLine(s: Summary): string {
  const over = mins(s.over);
  return over === 0 ? "The clinic closed on time." : `The clinic closed ${over} ${over === 1 ? "minute" : "minutes"} late.`;
}
export const rightLine = (s: Summary) => `${s.right} of ${s.asked} right.`;
export function criticalLine(s: Summary): string {
  const missed = s.patients.filter((p) => !p.safe);
  if (missed.length === 0) return "No critical step missed.";
  return `Critical steps missed: ${missed.reduce((n, p) => n + p.missedCritical.length, 0)} (${missed.map((p) => p.patient.name).join(", ")}).`;
}
/** The minutes over, split by cause. An answer both wrong and slow is in two. */
export function lostLine(s: Summary, timed: boolean): string {
  const parts = [`wrong answers ${mins(s.lost.wrong)} min`, `"${NOT_SURE}" ${mins(s.lost.unsure)} min`];
  if (timed) parts.push(`slow answers ${mins(s.lost.slow)} min`);
  return `Minutes over: ${parts.join(", ")}.`;
}
export const missesTitle = (s: Summary) => (s.misses.length === 0 ? "No step out of place" : s.misses.length === 1 ? "1 step out of place" : `${s.misses.length} steps out of place`);
/** Under the summary's misses, once the device holds every one of them. */
export const KEPT_MISSES = "These steps are kept on this device, to be asked again another day.";
export const MISS_FIRST = "Still to do, first of the three";
export const MISS_CHOSE = "You chose";
export const missWhy = (why: "later" | "done" | "not-sure") => (why === "later" ? "Not yet due" : why === "done" ? "Done already" : NOT_SURE);

/* ── The summary's debrief: each miss in its place in the checklist ── */
/** A row of a miss's stretch that the question showed, with what it was. The step asked says
 *  "of the three" in full: rows the question never showed stand above it here. */
export interface Marked { kind: "step"; step: Step; tag: "Done" | typeof NAMED | typeof MISS_FIRST | "Not yet due"; chosen: boolean; critical: boolean }
/** The step the question named as done, told apart from an option that was done. */
export const NAMED = "Named as done";
/** The rows between two marked ones, which the question did not show. */
export interface Run { kind: "run"; steps: Step[]; folded: boolean }
/** A run of more rows than this is folded behind its label. */
export const OPEN_RUN = 3;
/** A miss in its place: every row of the checklist from the first step the question showed
 *  to the last, in the checklist's order. The checklist's own sentences and nothing about
 *  why: the checklists give no reason, and a case's notes are its station's marking key. */
export function stretch(patient: Patient, decision: Decision, answer: Answer): (Marked | Run)[] {
  const marked = new Map(shown(patient, decision, answer).map((r) => [r.step.number, r]));
  const at = patient.steps.map((s, i) => (marked.has(s.number) ? i : -1)).filter((i) => i >= 0);
  const parts: (Marked | Run)[] = [];
  for (const step of patient.steps.slice(at[0], at[at.length - 1] + 1)) {
    const row = marked.get(step.number);
    const last = parts[parts.length - 1];
    if (row) parts.push({ kind: "step", step, tag: step.number === decision.after ? NAMED : row.tag === "Still to do, first" ? MISS_FIRST : row.tag, chosen: row.chosen, critical: row.critical });
    else if (last?.kind === "run") { last.steps.push(step); last.folded = last.steps.length > OPEN_RUN; } else parts.push({ kind: "run", steps: [step], folded: false });
  }
  return parts;
}
const ends = (parts: readonly (Marked | Run)[]) => [parts[0], parts[parts.length - 1]].map((p) => (p as Marked).step.number);
export const stretchTitle = (parts: readonly (Marked | Run)[]) => `Steps ${ends(parts)[0]} to ${ends(parts)[1]} of the checklist, in its order`;
export const STRETCH_THREE = "The marked steps were the question's three options.";
export const STRETCH_NAMED = "The marked steps were in the question: its three options, and the step it named as done.";
export const STRETCH_OTHERS = "The others lie between them in the checklist, and the question said nothing of them.";
/** What the marks are, and what a row without one is: neither done nor still to do, as far
 *  as the question said. */
export function stretchNote(parts: readonly (Marked | Run)[]): string {
  const marks = parts.some((p) => p.kind === "step" && p.tag === NAMED) ? STRETCH_NAMED : STRETCH_THREE;
  return parts.some((p) => p.kind === "run") ? `${marks} ${STRETCH_OTHERS}` : marks;
}
export const runLabel = (steps: readonly { number: number }[]) => (steps.length === 1 ? `Step ${steps[0].number}` : `Steps ${steps[0].number} to ${steps[steps.length - 1].number}`);
