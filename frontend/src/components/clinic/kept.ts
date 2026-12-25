/* What a day in the clinic keeps between days (docs/design-locks.md, "A day in the clinic",
 * criterion 11 and "Built (phase 2e)").
 *
 * A step answered wrong or "Not sure" is kept on this device with the day. From another day
 * on it is owed: its procedure is booked where the pool has it, and that patient is asked
 * that step (day.ts's `pickPatients` and `planDay` take what `asksBack` gives), until an
 * answer on another day is right. At most half a day's questions are asked again
 * (`mostBack`): the rest of the day is new, and what is owed past that waits, oldest first. A right answer on the day of the miss settles nothing:
 * the night between is the practice.
 *
 * Nothing here leaves the device, and nothing is kept but a procedure's name, a step's
 * number and a day. No count and no score: how often a step was missed, or how a day went,
 * is not written anywhere. The record carries a mark of whose it is, made from the
 * student's id and not holding it, so on a shared phone another student's misses are never
 * mine, and mine are not written over theirs: the device holds a record a student, up to
 * `STUDENTS` of them. The mark can be made again from the id by anyone who has it: it keeps
 * the id off the device's record, and is no secret. Every rule is held by tests/clinic_kept_logic.mjs. The vision drill
 * keeps its misses the same way (components/vision/kept.ts). */
import { LEDGER, askable, seedOf, type Ledger, type Patient } from "./day.ts";

export const KEPT_KEY = "eyebot_clinic_missed";
/** A miss kept: the checklist, the step that was still to do, and the day it was missed. */
export interface Miss { procedure: string; step: number; day: string }
/** A question as this file knows it: a checklist and the step asked. */
export interface Asked { procedure: string; step: number }

const DAY = 86_400_000;
/** The Singapore calendar day of a moment, "YYYY-MM-DD". */
export function dayOf(now: number): string { return new Date(now + 8 * 3_600_000).toISOString().slice(0, 10); }
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

/** A mark of whose record it is: the same for one student every time, and not their id. */
export function whoOf(studentId: string): string { return seedOf(studentId).toString(36); }
const isMark = (w: unknown): w is string => typeof w === "string" && /^[0-9a-z]{1,7}$/.test(w);

/** How many students' misses one device holds. */
export const STUDENTS = 8;

const same = (a: Asked, b: Asked) => a.procedure === b.procedure && a.step === b.step;

/* The misses in a list as it was read: steps the ledger asks, one entry a step (the first),
   and nothing but a procedure, a step and a day. Held to the ledger and not to a student's
   pool, so that one student's read never drops what another may be asked. */
function misses(list: unknown, ledger: Ledger): Miss[] {
  const out: Miss[] = [];
  if (!Array.isArray(list)) return out;
  for (const m of list as Array<Partial<Miss> | null>) {
    if (!m || typeof m !== "object" || typeof m.procedure !== "string" || !Number.isInteger(m.step) || !isDay(m.day)) continue;
    const q = { procedure: m.procedure, step: m.step as number };
    if (!ledger.checklists.find((c) => c.procedure === q.procedure)?.asks.some((a) => a.step === q.step)) continue;
    if (out.some((o) => same(o, q))) continue;
    out.push({ ...q, day: m.day });
  }
  return out;
}

/* Every student's record on the device: the one whose record changed last, then `others` in the
   order they last answered. One record a mark, the first. */
function records(raw: string | null, ledger: Ledger): Array<{ who: string; missed: Miss[] }> {
  let v: unknown;
  try { v = JSON.parse(raw ?? "null"); } catch { return []; }
  if (!v || typeof v !== "object") return [];
  const others = (v as { others?: unknown }).others;
  const out: Array<{ who: string; missed: Miss[] }> = [];
  for (const r of [v, ...(Array.isArray(others) ? others : [])] as Array<{ who?: unknown; missed?: unknown } | null>) {
    if (!r || typeof r !== "object" || !isMark(r.who) || out.some((o) => o.who === r.who)) continue;
    out.push({ who: r.who, missed: misses(r.missed, ledger) });
    if (out.length > STUDENTS) break; // no record written here holds more: the rest is not read
  }
  return out;
}

/** What is kept for this student. Anything unreadable, or another student's, is nothing kept. */
export function readKept(raw: string | null, who: string, ledger: Ledger = LEDGER): Miss[] {
  return records(raw, ledger).find((r) => r.who === who)?.missed ?? [];
}

/** The device's record once `missed` is what is kept for this student: mine, and beside it
 *  the other students' misses as they were read, the one whose record changed last first.
 *  `STUDENTS` may hold misses: past that the one whose record changed longest ago goes. A student with nothing
 *  kept takes no place, beside me or as me. With nothing kept for me it is what `forget`
 *  gives: no mark of mine with nothing under it, and null where nobody else has a miss. */
export function put(raw: string | null, who: string, missed: readonly Miss[], ledger: Ledger = LEDGER): string | null {
  if (missed.length === 0) return forget(raw, who, ledger);
  const others = records(raw, ledger).filter((r) => r.who !== who && r.missed.length > 0).slice(0, STUDENTS - 1);
  return JSON.stringify({ who, missed, ...(others.length > 0 ? { others } : {}) });
}

/** The device's record once this student's misses are forgotten: nothing of theirs, the mark
 *  too. Every other student's misses are as they were read and in their order, the first of
 *  them at the head. Null where nobody else has a miss kept: the entry itself is removed. */
export function forget(raw: string | null, who: string, ledger: Ledger = LEDGER): string | null {
  const [head, ...others] = records(raw, ledger).filter((r) => r.who !== who && r.missed.length > 0).slice(0, STUDENTS);
  return head ? JSON.stringify({ ...head, ...(others.length > 0 ? { others } : {}) }) : null;
}

/** The misses owed today: every miss of another day, the oldest first. */
export function owed(missed: readonly Miss[], today: string): Miss[] {
  return missed.filter((m) => m.day !== today).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** What is kept after one answer, begun with `missed` kept: an answer that is not right is
 *  kept with today's day (once a step), and a right one lets go of a miss of another day. */
export function keep(missed: readonly Miss[], asked: Asked, right: boolean, today: string): Miss[] {
  const was = missed.find((m) => same(m, asked));
  if (right) return was && was.day !== today ? missed.filter((m) => m !== was) : [...missed];
  if (was && was.day === today) return [...missed];
  return [...missed.filter((m) => m !== was), { procedure: asked.procedure, step: asked.step, day: today }];
}

/** How many of a day's questions may be asked again: half, and one where the day has a
 *  single patient. A student who misses most questions would else meet nothing new: with no
 *  bound one who says "Not sure" every time met eight steps of 132 in sixty days. */
export function mostBack(patients: number): number { return Math.max(1, Math.floor(patients / 2)); }

/* A miss this pool cannot be asked today is kept all the same, and waits. Its procedure may be
   back in the pool another day, and a step whose sentence was edited is asked again once the
   ledger has read the new sentence. Dropping what a checklist in hand is not asked would also
   take steps nobody edited: a full stop added to one sentence un-asks 35 other steps over 354
   such edits (2026-12-25), since a question needs fair neighbours. The key that forgets is
   the way to be rid of a step. */
/** Of the misses given (in the order given: `owed`'s, the oldest first), the ones this pool
 *  can be asked today: a step still asked of a checklist a patient of the pool is on, one a
 *  procedure, since a patient is asked one question, and `most` at most. The rest wait. */
export function asksBack(missed: readonly Miss[], pool: readonly Patient[], most = Infinity, ledger: Ledger = LEDGER): Miss[] {
  const out: Miss[] = [];
  const can = new Map<string, Set<number>>();
  for (const m of missed) {
    if (out.length >= most) break;
    if (out.some((o) => o.procedure === m.procedure)) continue;
    if (!can.has(m.procedure)) {
      const patient = pool.find((p) => p.procedure === m.procedure);
      can.set(m.procedure, new Set(patient ? askable(patient.procedure, patient.steps, ledger).map((s) => s.number) : []));
    }
    if (can.get(m.procedure)!.has(m.step)) out.push(m);
  }
  return out;
}

/** Whether a list holds a step. */
export function holds(missed: readonly Miss[], asked: Asked): boolean { return missed.some((m) => same(m, asked)); }

/** How long ago a miss was, in the screen's words: "yesterday", "3 days ago", or "before"
 *  when the day is not one that has passed. */
export function since(day: string, today: string): string {
  const n = Math.round((Date.parse(today) - Date.parse(day)) / DAY);
  return n === 1 ? "yesterday" : n > 1 ? `${n} days ago` : "before";
}
