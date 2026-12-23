/* What the drill remembers between rounds (docs/design-locks.md, "Through their eyes", phase 4).
 *
 * A first asking missed is kept on this device with the day it was missed. From another day
 * on it is owed: it is asked early in the round (drill.ts's `round` takes the owed misses and
 * mixes them among the first few patients), until a first asking on another day gets it
 * right. A second try settles nothing, and nor does a right answer on the day of the miss:
 * the night between is the practice.
 *
 * The view it was missed on and the answer given are kept with it (phase 7), so that a day
 * on it comes back as a second try does: on another view, beside what it was mistaken for.
 * A record written before that has neither, and is asked as it always was.
 *
 * Nothing here leaves the device, and nothing is kept but a condition's id, a day, a view's
 * id and the id of the condition answered. The
 * record carries a mark of whose it is, made from the student's id and not holding it, so on
 * a shared phone another student's misses are never mine. Every rule is held by
 * tests/vision_drill_logic.mjs, section 9 (rules 9 and 10). */
import { NOT_SURE, type Question } from "./drill.ts";
import { VIEWS, type View } from "./plan.ts";

export const KEPT_KEY = "eyebot_vision_missed";
/** A miss kept: `view` is the view it was asked on, `chosen` the condition answered ("not
 *  sure" said nothing, and keeps none). */
export interface Miss { id: string; day: string; view?: View; chosen?: string }

const DAY = 86_400_000;
/** The Singapore calendar day of a moment, "YYYY-MM-DD". */
export function dayOf(now: number): string { return new Date(now + 8 * 3_600_000).toISOString().slice(0, 10); }
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

/** A mark of whose record it is: the same for one student every time, and not their id. */
export function whoOf(studentId: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < studentId.length; i += 1) h = Math.imul(h ^ studentId.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/** What is kept for this student, of the conditions the drill asks. Anything unreadable, or
 *  another student's, is nothing kept. One entry a condition: the first read. */
export function readKept(raw: string | null, who: string, ids: readonly string[]): Miss[] {
  let v: unknown;
  try { v = JSON.parse(raw ?? "null"); } catch { return []; }
  const rec = v as { who?: unknown; missed?: unknown } | null;
  if (!rec || typeof rec !== "object" || rec.who !== who || !Array.isArray(rec.missed)) return [];
  const out: Miss[] = [];
  for (const m of rec.missed as Array<Partial<Miss> | null>) {
    if (!m || typeof m !== "object" || typeof m.id !== "string" || !ids.includes(m.id) || !isDay(m.day)) continue;
    if (out.some((o) => o.id === m.id)) continue;
    const view = VIEWS.find((v) => v.id === m.view)?.id;
    const chosen = typeof m.chosen === "string" && m.chosen !== m.id && ids.includes(m.chosen) ? m.chosen : undefined;
    out.push({ id: m.id, day: m.day, ...(view ? { view } : {}), ...(chosen ? { chosen } : {}) });
  }
  return out;
}

/** The misses owed today: every miss of another day, the oldest first. (The round asks
 *  them early, each in a place its seed gives: this order is not the order asked.) */
export function owed(missed: readonly Miss[], today: string): Miss[] {
  return missed.filter((m) => m.day !== today).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** What is kept after some answers of a round begun with `missed` kept: a first asking missed
 *  is kept with today's day, the view it was asked on and the answer given, and one got right
 *  lets go of a miss of another day. */
export function keep(missed: readonly Miss[], questions: readonly Question[], answers: readonly string[], today: string): Miss[] {
  let out = [...missed];
  answers.forEach((chosen, i) => {
    const q = questions[i];
    if (q.back) return;
    const was = out.find((m) => m.id === q.id);
    if (chosen === q.id) { if (was && was.day !== today) out = out.filter((m) => m !== was); }
    else if (chosen === NOT_SURE || q.options.includes(chosen)) {
      if (was) out = out.filter((m) => m !== was);
      out.push({ id: q.id, day: today, view: q.view, ...(chosen === NOT_SURE ? {} : { chosen }) });
    }
  });
  return out;
}

/** How long ago a miss was, in the screen's words: "yesterday", "3 days ago", or "before"
 *  when the day is not one that has passed. */
export function since(day: string, today: string): string {
  const n = Math.round((Date.parse(today) - Date.parse(day)) / DAY);
  return n === 1 ? "yesterday" : n > 1 ? `${n} days ago` : "before";
}
