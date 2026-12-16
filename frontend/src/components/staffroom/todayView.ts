/* Today's view-model (docs/design-locks.md, "The staff room"): the board's plaque and foot
   line at both widths, the whiteboard's "Teach next", the printout's three figures, and the
   trend's points and sentence. Pure: no React, no DOM, so tests/staffroom_today_logic.mjs
   runs it under Node's type stripping. Named todayView, not today, because Windows file
   lookup is case-blind: "./Today" would resolve to a today.ts before Today.tsx.

   Scales, because they differ by endpoint: topic-group rates are 0–1 (flashcard.accuracy
   is 0–100), trend rates are 0–100. A null is a gap ("—"), never a 0, and every rate
   travels with its count. */
import type { Cohort, Discipline, PerformanceTrend, TopicGroupRow } from "@/hooks/useAdmin";
import type { Board } from "./board";
import type { TrendDatum } from "./charts";
import type { TopicTotals } from "./topicsView";
import { countFromRate01, pct100, plural, sgShortDate } from "./format.ts";
import { rankTopics } from "../../aurora/components/admin/cohortAnalyticsView.ts";
import { windowDelta } from "../../aurora/components/admin/performanceTrendView.ts";
// The Topics page's own pick, so the whiteboard and Topics always quote the same step.
import { topMissed } from "./topicsView.ts";

/** The window Today reads the cohort over: the whiteboard, the station figures, the trend. */
export const WINDOW_DAYS = 30;
/** How many cards a phone shows before the rest go into the foot line. */
export const PHONE_CARDS = 4;
/** How many topic groups the whiteboard ranks. */
export const TEACH_MAX = 3;

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/* ── The cork board ─────────────────────────────────────────────────────── */

/** "4 priority", or "none priority" for a zero (the mock's words). */
export function priorityWords(k: number): string {
  return k > 0 ? `${k} priority` : "none priority";
}

/** The plaque's count: "10 · 4 priority". */
export function plaqueCount(board: Pick<Board, "total" | "priority">): string {
  return `${board.total} · ${priorityWords(board.priority)}`;
}

export interface Foot {
  /** Flagged students not on the board at this width, and how many of them are `high`. */
  more: number;
  morePriority: number;
  /** "6 more to watch" or, with nobody left over, "See them all in Students". */
  lead: string;
  /** "2 priority" / "none priority"; null when nobody is left over. */
  tail: string | null;
}

/** The foot line when the first `shown` cards are on the board. */
export function footLine(board: Pick<Board, "cards" | "total" | "priority">, shown: number): Foot {
  const on = board.cards.slice(0, Math.max(0, Math.min(shown, board.cards.length)));
  const more = Math.max(0, board.total - on.length);
  const morePriority = Math.max(0, board.priority - on.filter((c) => c.band === "high").length);
  if (more === 0) return { more, morePriority: 0, lead: "See them all in Students", tail: null };
  return { more, morePriority, lead: `${more} more to watch`, tail: priorityWords(morePriority) };
}

/** Both widths at once: CSS shows the wide line above 700 px and the phone line below. */
export function footLines(board: Pick<Board, "cards" | "total" | "priority">): { wide: Foot; phone: Foot } {
  return { wide: footLine(board, board.cards.length), phone: footLine(board, PHONE_CARDS) };
}

const DISCIPLINE_WORD: Record<string, string> = { oa_psa: "OA & PSA", ot: "OT" };

/** The empty board's line. Under a chosen discipline it names it: someone in the other
    discipline may well need you, and "Nobody needs you" would say otherwise. */
export function emptyLine(discipline: Discipline): string {
  const d = DISCIPLINE_WORD[discipline];
  return d ? `Nobody in ${d} needs you right now` : "Nobody needs you right now";
}

/* ── The whiteboard ─────────────────────────────────────────────────────── */

const POOL_WORD: Record<string, string> = { CLINICAL: "OA & PSA", OT: "OT" };

export interface TeachTopic {
  group: string;
  label: string;
  /** "OA & PSA" or "OT"; the page shows it only under All, where both pools share one list. */
  pool: string;
  /** The most-missed critical step, verbatim, and how many students missed it (topMissed). */
  missed: { step: string; students: number } | null;
  /** The counts behind the rates, in order: missed by, passed, safety fails, recall. */
  facts: string[];
}

export interface ThinTopic { group: string; label: string; evidence: string }

export interface Whiteboard {
  teach: TeachTopic[];
  /** Low-confidence groups, unranked (by name), each with what it rests on. */
  thin: ThinTopic[];
}

function teachTopic(t: TopicGroupRow): TeachTopic {
  const o = t.osce;
  const top = topMissed(t);
  const facts: string[] = [];
  if (top) facts.push(`missed by ${plural(top.students, "student")}`);
  const passed = o && o.graded_n > 0 ? countFromRate01(o.pass_rate, o.graded_n) : null;
  if (o && passed !== null) facts.push(`passed ${passed} of ${o.graded_n} stations`);
  const fails = o && o.safety_gradable_n > 0 ? countFromRate01(o.safety_fail_rate, o.safety_gradable_n) : null;
  if (o && fails !== null) facts.push(`safety fails ${fails} of ${o.safety_gradable_n}`);
  // flashcard.accuracy is the one 0–100 rate in a topic-group row.
  const f = t.flashcard;
  if (f && f.n > 0 && finite(f.accuracy) !== null) facts.push(`recall ${pct100(f.accuracy)} of ${plural(f.n, "answer")}`);
  if (facts.length) facts[0] = facts[0][0].toUpperCase() + facts[0].slice(1);
  return {
    group: t.topic_group,
    label: t.label,
    pool: POOL_WORD[t.pool] ?? "",
    missed: top ? { step: top.step, students: top.students } : null,
    facts,
  };
}

function thinEvidence(t: TopicGroupRow): string {
  const parts: string[] = [];
  const attempts = t.osce?.attempts ?? 0;
  const answers = t.flashcard?.n ?? 0;
  if (attempts > 0) parts.push(plural(attempts, "station"));
  if (answers > 0) parts.push(plural(answers, "answer"));
  return parts.join(", ") || "nothing yet";
}

/**
 * "Teach next": the TEACH_MAX weakest CONFIDENT groups in rankTopics order (a non-null
 * weakness and not low_confidence), and every low-confidence group unranked beneath. Thin
 * data is never ranked: a group off two attempts would otherwise top the board.
 */
export function whiteboard(topics: TopicGroupRow[] | null | undefined, max = TEACH_MAX): Whiteboard {
  const rows = (Array.isArray(topics) ? topics : []).filter(
    (t): t is TopicGroupRow => !!t && typeof t === "object" && typeof t.label === "string",
  );
  const confident = (t: TopicGroupRow) => finite(t.weakness_score) !== null && !t.low_confidence;
  return {
    teach: rankTopics(rows.filter(confident)).slice(0, Math.max(0, max)).map(teachTopic),
    thin: rows
      .filter((t) => !confident(t))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((t) => ({ group: t.topic_group, label: t.label, evidence: thinEvidence(t) })),
  };
}

/* ── The printout ───────────────────────────────────────────────────────── */

export interface Figure { key: "active" | "pass" | "safety"; label: string; value: string; detail: string }

/** n of d as a whole percentage that never rounds a real count to a false 0% or 100%. */
export function pctOf(n: number, d: number): string {
  if (!(d > 0)) return "—";
  const r = Math.round((n / d) * 100);
  if (n > 0 && r === 0) return "<1%";
  if (n < d && r === 100) return ">99%";
  return `${r}%`;
}

/** Active this week, cohort-wide (the cohort endpoint takes no discipline). */
export function activeFigure(cohort: Pick<Cohort, "total" | "active_this_week"> | null | undefined): Figure {
  const label = "Active this week";
  const total = finite(cohort?.total);
  const active = finite(cohort?.active_this_week);
  if (total === null || total <= 0 || active === null) return { key: "active", label, value: "—", detail: "no students yet" };
  return { key: "active", label, value: String(active), detail: `of ${total} · last 7 days` };
}

/** Station pass rate over the window, from the same topic totals the Topics page adds up. */
export function passFigure(t: TopicTotals, days = WINDOW_DAYS): Figure {
  const label = "Station pass rate";
  if (!(t.graded > 0)) return { key: "pass", label, value: "—", detail: `no scored stations in ${days} days` };
  return { key: "pass", label, value: pctOf(t.passed, t.graded), detail: `${t.passed} of ${t.graded} · last ${days} days` };
}

/** Safety fails over the window. Its own denominator: only stations with a safety step. */
export function safetyFigure(t: TopicTotals, days = WINDOW_DAYS): Figure {
  const label = "Safety fails";
  if (!(t.safetyGradable > 0)) return { key: "safety", label, value: "—", detail: `no station with a safety step in ${days} days` };
  return {
    key: "safety", label, value: pctOf(t.safetyFails, t.safetyGradable),
    detail: `${t.safetyFails} of ${t.safetyGradable} with a safety step · last ${days} days`,
  };
}

/* ── The trend ──────────────────────────────────────────────────────────── */

export type Measure = "avg_score" | "pass_rate";

export const MEASURES: { key: Measure; label: string; title: string; unit: string }[] = [
  { key: "avg_score", label: "Average", title: "Average station score", unit: "" },
  { key: "pass_rate", label: "Pass rate", title: "Station pass rate", unit: "%" },
];

/** One series of the chart: a bucket with nothing scored stays null (a gap), never 0. */
export function trendData(data: Pick<PerformanceTrend, "points" | "period"> | null | undefined, measure: Measure): TrendDatum[] {
  const points = Array.isArray(data?.points) ? data.points : [];
  const week = data?.period === "week";
  return points.map((p) => ({
    label: week ? `w/c ${sgShortDate(p?.date)}` : sgShortDate(p?.date),
    value: finite(p?.[measure]),
    n: finite(p?.n) ?? 0,
  }));
}

/** The heading over the chart: "Average station score, per day". */
export function trendTitle(measure: Measure, period: PerformanceTrend["period"] | undefined): string {
  const m = MEASURES.find((x) => x.key === measure) ?? MEASURES[0];
  return `${m.title}, per ${period === "week" ? "week" : "day"}`;
}

/**
 * The sentence under the chart, from the WINDOW (pooled halves of the scored rows,
 * server-side), never from points[last]. It is about the average score whichever series is
 * drawn, so it says so.
 */
export function trendSentence(data: PerformanceTrend | null | undefined, days = WINDOW_DAYS): string | null {
  const t = data?.window?.trajectory;
  if (!t) return null;
  const delta = windowDelta(data ?? undefined);
  if (delta) return `Average score ${delta}`;
  const n = finite(t.n) ?? 0;
  if (n === 0) return `No scored stations in the last ${days} days, so no direction yet`;
  return `Too few scored stations for a direction yet: ${n} of the ${t.needed} needed`;
}
