/* The recognition drill: which condition is this picture? (docs/design-locks.md, "Through
 * their eyes", the drill.)
 *
 * The drill is the vision screen with the name, the sentences and the switches hidden. This
 * module decides what may be asked, so that a question is fair: the picture a student is
 * looking at is never also the picture of a wrong option.
 *   - What a condition looks like in a view is the operations drawn there, with the three
 *     blurs as one: effects.ts draws them as the same bytes.
 *   - Two conditions are alike when some view draws both the same. They are never one
 *     question, whichever of them is the answer.
 *   - A condition whose picture leaves out what tells it apart is not asked at all.
 * It holds no words about a condition: what it says of a picture is plan.ts's line.
 * tests/vision_drill_logic.mjs holds every rule here, against the pictures themselves. */
import { BLURS } from "./effects.ts";
import { OFFERED, VIEWS, plan, type LedgerCondition, type View } from "./plan.ts";

/** Never asked as a picture alone, and never offered: acute angle closure's picture leaves
 *  out the pain, the red eye and the nausea (the lock). */
export const NEVER_ALONE: readonly string[] = ["angle-closure"];
/** The options a question has, the answer among them. */
export const CHOICES = 4;
/** The patients never missed that the owed misses are mixed with at the start of a round. */
export const MIXED = 3;

const NONE: ReadonlySet<string> = new Set();

/** What the condition's picture is in a view, apart from its name: the operations drawn, in
 *  the order they are drawn, a blur of any kind as "blur". Empty where the view is clear. */
export function look(c: LedgerCondition, view: View): string {
  const ops = plan(c, view, NONE, false).ops.map((k) => (BLURS.includes(k) ? "blur" : k));
  return ops.filter((k, i) => ops.indexOf(k) === i).join(" ");
}

/** Whether some view draws both conditions the same. */
export function alike(a: LedgerCondition, b: LedgerCondition): boolean {
  return VIEWS.some((v) => look(a, v.id) !== "" && look(a, v.id) === look(b, v.id));
}

/* The kinds that take or bend a part of the picture; every other is over the whole of it. */
const PART: readonly string[] = ["distortion", "sideLoss", "tunnel", "centreLoss", "curtain"];
const inPart = (c: LedgerCondition) => c.effects.some((e) => PART.includes(e.kind));

/** Whether two conditions are the same sort of trouble: in a part of the picture for both,
 *  or over the whole of it for both. A wrong option that is kin is the one worth ruling out. */
export function kin(a: LedgerCondition, b: LedgerCondition): boolean {
  return inPart(a) === inPart(b);
}

/** The conditions the drill asks, in the screen's order whatever order they come in. */
export function asked(conditions: LedgerCondition[]): LedgerCondition[] {
  return OFFERED.filter((id) => !NEVER_ALONE.includes(id))
    .map((id) => conditions.find((c) => c.id === id))
    .filter((c): c is LedgerCondition => c !== undefined);
}

/** The picture in words, for a student who cannot see it: the screen's own line with the
 *  name taken off. */
export function said(c: LedgerCondition, view: View): string {
  return plan(c, view, NONE, false).line.slice(c.name.length + 2);
}

/** What a condition draws in a view, as a sentence of its own: the line with the name and the
 *  place taken off. After a wrong answer the two names each carry theirs, side by side. */
export function here(c: LedgerCondition, view: View): string {
  const place = VIEWS.find((v) => v.id === view)!.place;
  const words = said(c, view).slice(place.length + 2);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/* A small seeded generator (mulberry32), so a round can be made again from its seed. */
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

/** A question. `back` marks a patient asked a second time, after a miss. */
export interface Question { id: string; view: View; options: string[]; back?: true }

/** The answer "not sure": never an option, a miss with nothing said. */
export const NOT_SURE = "not-sure";

/* The options of a question about `c`: the answer, the conditions in `keep`, and others that
   are not alike to it, to make four: two of its kin where it has them, counting the kept. */
function optionsFor(c: LedgerCondition, pool: LedgerCondition[], roll: () => number, keep: LedgerCondition[] = []): string[] {
  const beside = pool.filter((o) => o.id !== c.id && !alike(c, o));
  if (beside.length < CHOICES - 1) throw new Error(`${c.id} cannot stand beside ${CHOICES - 1} others: only ${beside.length} are not alike to it`);
  const free = beside.filter((o) => !keep.includes(o));
  const near = shuffled(free.filter((o) => kin(c, o)), roll).slice(0, Math.max(0, Math.min(2 - keep.filter((o) => kin(c, o)).length, CHOICES - 1 - keep.length)));
  const rest = shuffled(free.filter((o) => !near.includes(o)), roll).slice(0, CHOICES - 1 - keep.length - near.length);
  return shuffled([c, ...keep, ...near, ...rest], roll).map((o) => o.id);
}
const changedBy = (c: LedgerCondition) => VIEWS.filter((v) => look(c, v.id) !== "").map((v) => v.id);

/** A miss owed from another day: the condition, and where kept, the view it was missed on and
 *  the condition it was mistaken for. An id alone is a miss with neither. */
export type Early = string | { id: string; view?: View; chosen?: string };

/** A round: every asked condition once, in the seed's order. Each opens on a view the
 *  condition changes, and is offered beside three conditions that are not alike to it: two
 *  of its kin where it has them, and one of any sort. The conditions in `early` (kept.ts's
 *  owed misses) are asked early: among the first few patients, they and `MIXED` others, each
 *  in a place the seed gives, so that where a patient comes says less of whether it was
 *  missed (less, not nothing: the lock's phase 6). The others keep the seed's order around
 *  them. An owed miss comes back as a second try does (phase 7): on another view than the
 *  one it was missed on, where the condition changes more than one, and beside the condition
 *  it was mistaken for, where that may still stand beside it. */
export function round(conditions: LedgerCondition[], seed: number, early: readonly Early[] = []): Question[] {
  const pool = asked(conditions);
  const roll = dice(seed);
  const order = shuffled(pool, roll);
  const misses = early.map((e) => (e && typeof e === "object" ? e : { id: e as string }));
  const owed = [...new Set(misses.map((m) => m.id))].map((id) => pool.find((c) => c.id === id)).filter((c): c is LedgerCondition => c !== undefined);
  const others = order.filter((c) => !owed.includes(c));
  /* With nothing owed no place is drawn, and the round is the seed's own. */
  const places = owed.length > 0 ? shuffled(pool.slice(0, owed.length + MIXED).map((_, i) => i), roll).slice(0, owed.length) : [];
  return pool.map((_, i) => (places.includes(i) ? owed[places.indexOf(i)] : others.shift()!)).map((c) => {
    /* The first record of a condition is the one asked from, as it is the one read. */
    const was = misses.find((m) => m.id === c.id);
    const changed = changedBy(c), elsewhere = changed.filter((v) => v !== was?.view);
    const views = elsewhere.length > 0 ? elsewhere : changed;
    const view = views[Math.floor(roll() * views.length)];
    /* (A condition is alike to itself, so the answer is never kept beside itself.) */
    const keep = pool.filter((o) => o.id === was?.chosen && !alike(c, o));
    return { id: c.id, view, options: optionsFor(c, pool, roll, keep) };
  });
}

/** The round as it stands after some answers: the ten, then every miss among them asked once
 *  more, in the order missed. A return opens on another view where the condition changes more
 *  than one, and stands beside the condition it was mistaken for (nothing, after "not sure").
 *  It is made from the seed, its place and what was said, so a later answer changes nothing
 *  already asked; a return missed again is not asked a third time.
 *  `waits` says the last patient's miss is kept on the device (kept.ts). Then that patient,
 *  missed with no other miss, does not come back: a second try straight after its own answer
 *  tests nothing, and the next day asks it (phase 9). Unkept, it comes back as it did. */
export function queue(conditions: LedgerCondition[], seed: number, answers: readonly string[], opening: readonly Early[] = [], waits = false): Question[] {
  const pool = asked(conditions);
  const first = round(conditions, seed, opening);
  const out = [...first];
  answers.slice(0, first.length).forEach((chosen, i) => {
    const q = first[i];
    if (chosen !== NOT_SURE && !q.options.includes(chosen)) throw new Error(`"${chosen}" is not an option of question ${i + 1}`);
    if (chosen === q.id) return;
    if (waits && i === first.length - 1 && out.length === first.length) return;
    const c = pool.find((o) => o.id === q.id)!;
    const roll = dice((seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0);
    const changed = changedBy(c), elsewhere = changed.filter((v) => v !== q.view);
    const views = elsewhere.length > 0 ? elsewhere : changed;
    const view = views[Math.floor(roll() * views.length)];
    const keep = pool.filter((o) => o.id === chosen);
    out.push({ id: c.id, view, options: optionsFor(c, pool, roll, keep), back: true });
  });
  return out;
}

export interface Tally { right: number; done: number; of: number; missed: Array<{ id: string; chosen: string; again?: boolean }> }

/** The score so far: `answers[i]` is the answer to the round's i-th question. The score is
 *  the first asking's: a return changes no count, and its miss keeps whether it was right. */
export function tally(questions: Question[], answers: readonly string[]): Tally {
  const missed: Tally["missed"] = [];
  let right = 0;
  answers.forEach((chosen, i) => {
    const q = questions[i];
    if (chosen !== NOT_SURE && !q.options.includes(chosen)) throw new Error(`"${chosen}" is not an option of question ${i + 1}`);
    if (q.back) missed.find((m) => m.id === q.id)!.again = chosen === q.id;
    else if (chosen === q.id) right += 1;
    else missed.push({ id: q.id, chosen });
  });
  return { right, done: answers.length, of: questions.filter((q) => !q.back).length, missed };
}
