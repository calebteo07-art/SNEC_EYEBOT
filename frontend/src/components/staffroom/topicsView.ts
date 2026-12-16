/* The Topics view-model (docs/design-locks.md, "The staff room"). Pure: no React, no DOM, so
   tests/staffroom_topics_logic.mjs runs it under Node's type stripping.

   Scales, because they differ inside one row: pass_rate and safety_fail_rate are 0–1,
   flashcard.accuracy is 0–100 (cohort_analytics emits db.get_topic_accuracy's `pct`). A
   null is a gap and renders "—", never 0. */
import type { CohortAnalytics, TopicGroupRow } from "@/hooks/useAdmin";
import { rankTopics, sectionsFor } from "../../aurora/components/admin/cohortAnalyticsView.ts";
import { countFromRate01, plural } from "./format.ts";

export const NO_DATA = "—";

export interface TopicTotals { passed: number; graded: number; safetyFails: number; safetyGradable: number }

/**
 * The cohort's station figures summed over EVERY group, confident and thin alike, so the
 * Topics total line and the Today printout (which imports this) print the same "38 of 61".
 * A count is reconstructed from its rate (rate × n is an integer by construction), and a
 * group's denominator joins the sum only when its rate is non-null: under D13 a null rate
 * means a zero denominator anyway, and counting attempts whose outcome we can't know would
 * make passed / graded stop being a true ratio.
 */
export function topicTotals(topics: TopicGroupRow[] | null | undefined): TopicTotals {
  const t: TopicTotals = { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 };
  for (const g of topics ?? []) {
    const o = g?.osce;
    if (!o) continue;
    const passed = countFromRate01(o.pass_rate, o.graded_n);
    if (passed !== null && o.graded_n > 0) {
      t.passed += passed;
      t.graded += o.graded_n;
    }
    const fails = countFromRate01(o.safety_fail_rate, o.safety_gradable_n);
    if (fails !== null && o.safety_gradable_n > 0) {
      t.safetyFails += fails;
      t.safetyGradable += o.safety_gradable_n;
    }
  }
  return t;
}

/** "38 of 61 stations passed, 5 of 58 safety fails, last 30 days": the board's total line. */
export function totalsLine(t: TopicTotals, days: number): string {
  const passed = t.graded > 0 ? `${t.passed} of ${t.graded} stations passed` : "No stations graded";
  const safety = t.safetyGradable > 0 ? `${t.safetyFails} of ${t.safetyGradable} safety fails` : "no safety-graded stations";
  return `${passed}, ${safety}, last ${days} days`;
}

/** Only a group whose score cleared the confidence floor is ranked; everything else is thin. */
export function isConfident(t: TopicGroupRow): boolean {
  return t.weakness_score !== null && !t.low_confidence;
}

export interface TopicSection { pool: string; title: string; ranked: TopicGroupRow[]; thin: TopicGroupRow[] }

/**
 * The board's sections: one per pool the discipline covers (OA & PSA, OT), never one blended
 * ranking, because the two curricula are disjoint (D2, sectionsFor). Confident groups keep
 * rankTopics' order; thin groups go alphabetically, so their order implies no rank.
 * A group in a pool sectionsFor doesn't know still gets a section of its own: the total line
 * sums every group, so the rows beneath it must show every group too.
 */
export function topicSections(data: CohortAnalytics): TopicSection[] {
  const base = sectionsFor(data);
  const known = new Set(base.map((s) => s.pool));
  const extra = [...new Set(data.topics.map((t) => t.pool).filter((p) => !known.has(p)))];
  const all = [
    ...base,
    ...extra.map((pool) => ({ pool, title: pool, topics: rankTopics(data.topics.filter((t) => t.pool === pool)) })),
  ];
  return all.map((s) => ({
    pool: s.pool,
    title: s.title,
    ranked: s.topics.filter(isConfident),
    thin: s.topics.filter((t) => !isConfident(t)).sort((a, b) => a.label.localeCompare(b.label)),
  }));
}

export interface Fraction { n: number; d: number }

/** Stations passed, "7 of 12", with the 0–1 rate for the bar; null when nothing was graded. */
export function passedOf(t: TopicGroupRow): (Fraction & { rate: number }) | null {
  const o = t.osce;
  const n = countFromRate01(o.pass_rate, o.graded_n);
  if (n === null || o.pass_rate === null || o.graded_n <= 0) return null;
  return { n, d: o.graded_n, rate: Math.min(1, Math.max(0, o.pass_rate)) };
}

/** Safety fails, "3 of 12"; null when no attempt was safety-graded. */
export function safetyOf(t: TopicGroupRow): Fraction | null {
  const o = t.osce;
  const n = countFromRate01(o.safety_fail_rate, o.safety_gradable_n);
  if (n === null || o.safety_gradable_n <= 0) return null;
  return { n, d: o.safety_gradable_n };
}

/** Recall: flashcard.accuracy is ALREADY 0–100, so it is rounded, never multiplied. */
export function recallOf(t: TopicGroupRow): { pct: number; n: number } | null {
  const f = t.flashcard;
  if (!f || f.accuracy === null || !Number.isFinite(f.accuracy) || f.n <= 0) return null;
  return { pct: Math.round(f.accuracy), n: f.n };
}

export const fraction = (f: Fraction | null): string => (f ? `${f.n} of ${f.d}` : NO_DATA);

export interface MissedStep { step: string; students: number; count: number; group: string; topic: string }

/** Most missed first by the figure we print (students), then by misses, then by name. */
function byStudents(a: MissedStep, b: MissedStep): number {
  return b.students - a.students || b.count - a.count || a.step.localeCompare(b.step) || a.group.localeCompare(b.group);
}

function stepsOf(t: TopicGroupRow): MissedStep[] {
  return (t.osce?.missed_top ?? []).map((m) => ({
    step: m.step, students: m.students, count: m.count, group: t.label, topic: t.topic_group,
  }));
}

/**
 * A group's most missed step, picked by the number of students who missed it, because that
 * is the number the row prints (the server orders missed_top by misses). The server only
 * sends steps missed by two or more students, and the step text word for word.
 */
export function topMissed(t: TopicGroupRow): MissedStep | null {
  return stepsOf(t).sort(byStudents)[0] ?? null;
}

/**
 * "Most missed steps" across the groups on the board. One row per (group, step): the same
 * step under two groups stays two rows, since adding their student counts could count one
 * student twice (missedPanel's rule). Thin groups count: a step two students missed is a
 * fact however thin the group's scores are.
 */
export function missedSteps(topics: TopicGroupRow[] | null | undefined, limit = 5): MissedStep[] {
  return (topics ?? []).flatMap(stepsOf).sort(byStudents).slice(0, limit);
}

/** The line under a group's name: its most missed step quoted exactly, or why there is none.
    missed_top holds critical steps only, so the empty case says "critical". */
export function missLine(t: TopicGroupRow, days: number): string {
  const m = topMissed(t);
  if (m) return `“${m.step}”, ${plural(m.students, "student")}`;
  if (t.osce.attempts > 0) return "No critical step missed by more than one student";
  return `No stations, last ${days} days`;
}
