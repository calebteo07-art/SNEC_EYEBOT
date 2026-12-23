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

export interface Question { id: string; view: View; options: string[] }

/** A round: every asked condition once, in the seed's order. Each opens on a view the
 *  condition changes, and is offered beside three conditions that are not alike to it: two
 *  of its kin where it has them, and one of any sort. */
export function round(conditions: LedgerCondition[], seed: number): Question[] {
  const pool = asked(conditions);
  const roll = dice(seed);
  return shuffled(pool, roll).map((c) => {
    const beside = pool.filter((o) => o.id !== c.id && !alike(c, o));
    if (beside.length < CHOICES - 1) throw new Error(`${c.id} cannot stand beside ${CHOICES - 1} others: only ${beside.length} are not alike to it`);
    const changed = VIEWS.filter((v) => look(c, v.id) !== "");
    const view = changed[Math.floor(roll() * changed.length)].id;
    const near = shuffled(beside.filter((o) => kin(c, o)), roll).slice(0, 2);
    const rest = shuffled(beside.filter((o) => !near.includes(o)), roll).slice(0, CHOICES - 1 - near.length);
    const options = shuffled([c, ...near, ...rest], roll).map((o) => o.id);
    return { id: c.id, view, options };
  });
}

export interface Tally { right: number; done: number; of: number; missed: Array<{ id: string; chosen: string }> }

/** The score so far: `answers[i]` is the option chosen for the round's i-th question. */
export function tally(questions: Question[], answers: readonly string[]): Tally {
  const missed: Tally["missed"] = [];
  answers.forEach((chosen, i) => {
    const q = questions[i];
    if (!q.options.includes(chosen)) throw new Error(`"${chosen}" is not an option of question ${i + 1}`);
    if (chosen !== q.id) missed.push({ id: q.id, chosen });
  });
  return { right: answers.length - missed.length, done: answers.length, of: questions.length, missed };
}
