/* A student's folder, the view-model (docs/design-locks.md, "The staff room"). Pure: no React,
   no DOM, so tests/staffroom_folder_logic.mjs runs it under Node's type stripping (the value
   imports are relative and carry ".ts" for that reason).

   Everything here reads the /detail payload as the server sends it and says only what it
   carries: a null is a gap in words, never a 0; every rate keeps its count; a trend is the
   server's own trajectory, never one worked out here. */
import type { CaseResult, Mastery, MasteryScale, StudentDetail } from "@/hooks/useAdmin";
import type {
  Attempt, Axis, Band, Cell, Flag, Offender, StudentInsight, Trajectory, TrajectoryBand,
} from "@/aurora/lib/insight";
import type { AttemptDatum, WeekDatum } from "./charts";
import { rankFindings } from "../../aurora/lib/reportFindings.ts";
import { masteryRows } from "../../aurora/components/admin/masteryView.ts";
import { subScoreText, subScoreTitle } from "../../aurora/lib/caseGrade.ts";
import { displayName } from "../../aurora/lib/displayName.ts";
import { bandWord } from "./board.ts";
import { lastActiveLabel, plural, sgDayKey, sgShortDate, sgTime } from "./format.ts";

/** The station pass line. Mirrors OSCE_PASS_MARK in tools/api/routers/cases.py; the frontend
    has no exported copy of it, so change both together. */
export const PASS_MARK = 60;

/** /detail reads `db.get_sessions(student_id, limit=30)` (tools/api/routers/admin.py,
    admin_student_detail), so `sessions` is the last 30 and no more. */
export const SESSIONS_READ_CAP = 30;

/** Answers a flashcard topic needs before it can be called weak. Mirrors _MIN_REVIEWS_FOR_WEAK
    in tools/api/routers/admin.py, which gates the same topics in the server's own sentence. */
export const MIN_REVIEWS_FOR_WEAK = 5;
const WEAK_BELOW = 65;

/* ── the API payload → the shape the two documents read ──────────────────────────────
   /detail sends snake_case (tools/supervisor/student_insight.py); the builders read the
   camelCase StudentInsight (aurora/lib/insight.ts). This is the only place the two meet.

   Every null that MEANS something crosses unchanged. A missing cohort baseline stays null,
   because a 0 would read as "the cohort scored nothing"; a missing offender denominator
   stays null, because a number there prints a fraction the payload never supported. */
const num = (v: unknown): number => Number(v ?? 0);
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? (v as Record<string, unknown>[]) : [];

// All five `band_for` values, "absent" included: it is the Cell() default the backend hands
// to any topic missing from one axis. Narrowing it to "thin" here would make a topic with NO
// data on an axis indistinguishable from one with too little.
const BANDS = ["thin", "weak", "developing", "strong", "absent"];

function toCell(v: unknown): Cell {
  const c = (v ?? {}) as Record<string, unknown>;
  const band = String(c.band ?? "");
  // `value` is null exactly when the band is "absent", and "absent" carries n === 0, so every
  // renderer's `n` guard fires before anything reads the 0 this coerces to. An unknown band
  // falls back to "absent", never "thin": it is not evidence, and "thin" would let it print.
  return { value: num(c.value), n: num(c.n), band: (BANDS.includes(band) ? band : "absent") as Band };
}

function toTrajectory(v: unknown): Trajectory {
  const t = (v ?? {}) as Record<string, unknown>;
  return {
    band: String(t.band ?? "insufficient") as TrajectoryBand,
    delta: numOrNull(t.delta), n: num(t.n), needed: num(t.needed),
    firstMean: numOrNull(t.first_mean), secondMean: numOrNull(t.second_mean),
  };
}

function toOffender(o: Record<string, unknown>): Offender {
  return {
    action: String(o.action ?? ""), missed: num(o.missed), critical: Boolean(o.critical),
    // Null on the critical path: missed_critical carries no denominator at all.
    appeared: numOrNull(o.appeared),
  };
}

export function toInsight(raw: Record<string, unknown>): StudentInsight {
  const ml = (raw.mark_loss ?? {}) as Record<string, unknown>;
  const lost = (ml.lost ?? {}) as Record<string, unknown>;
  const shares = (ml.shares ?? {}) as Record<string, unknown>;
  const excluded = (raw.excluded ?? {}) as Record<string, unknown>;
  return {
    topics: list(raw.topics).map((t) => ({
      topic: String(t.topic ?? ""), flag: String(t.flag ?? "") as Flag,
      flashcards: toCell(t.flashcards), station: toCell(t.station), retention: toCell(t.retention),
    })),
    contrasts: list(raw.contrasts).map((c) => ({
      topic: String(c.topic ?? ""), axis: String(c.axis ?? "") as Axis,
      student: num(c.student), cohortMean: numOrNull(c.cohort_mean),
      peers: num(c.peers), label: String(c.label ?? ""),
    })),
    markLoss: {
      lost: { checklist: num(lost.checklist), consult: num(lost.consult), judgement: num(lost.judgement) },
      totalLost: num(ml.total_lost),
      shares: { checklist: num(shares.checklist), consult: num(shares.consult), judgement: num(shares.judgement) },
      attempts: num(ml.attempts), excludedLegacy: num(ml.excluded_legacy),
    },
    offenders: list(raw.offenders).map(toOffender),
    criticalOffenders: list(raw.critical_offenders).map(toOffender),
    osceTrajectory: toTrajectory(raw.osce_trajectory),
    flashcardTrajectory: toTrajectory(raw.flashcard_trajectory),
    consultations: list(raw.consultations).map((c) => ({
      label: String(c.label ?? ""), count: num(c.count),
      lastSeen: String(c.last_seen ?? ""), derived: Boolean(c.derived),
    })),
    excluded: { unmappedCase: num(excluded.unmapped_case), unscored: num(excluded.unscored) },
  };
}

/** A station as a trainer knows it: its title and its patient (two titles are used twice). The
    id is only for a case the library no longer has. */
const stationName = (c: { case_id?: unknown; case_title?: unknown; patient_name?: unknown }) =>
  [c.case_title, c.patient_name].filter(Boolean).join(" · ") || String(c.case_id ?? "") || "—";

/** GET /api/admin/student/{id}/attempts → the per-step ledger both documents read. */
export function toAttempts(body: unknown): Attempt[] {
  return list((body as Record<string, unknown> | null)?.attempts).map((a) => ({
    caseId: String(a.case_id ?? ""), station: stationName(a), completedAt: String(a.completed_at ?? ""),
    totalScore: num(a.total_score), passed: Boolean(a.passed),
    score100: numOrNull(a.score_100), safe: a.safe == null ? null : Boolean(a.safe),
    checklistCoverage: numOrNull(a.checklist_coverage),
    consultTechnique: numOrNull(a.consult_technique),
    judgementSafety: numOrNull(a.judgement_safety),
    gradeScale: numOrNull(a.grade_scale),
    missedCritical: Array.isArray(a.missed_critical) ? a.missed_critical.map(String) : [],
    coaching: (a.coaching ?? null) as Record<string, unknown> | null,
    // null and [] are different claims and both survive this mapping: null means the attempt
    // predates migration 019 and has no ledger, [] means the case genuinely resolved zero
    // checklist steps. Collapsing either way asserts a record we lack.
    checklistDetail: a.checklist_detail == null ? null
      : list(a.checklist_detail).map((s) => ({
          stepNumber: num(s.step_number), action: String(s.action ?? ""),
          phase: String(s.phase ?? ""), critical: Boolean(s.critical),
          performed: Boolean(s.performed), skipped: Boolean(s.skipped),
        })),
  }));
}

/** The masthead both documents carry. `full_name` is student_consent's and can be blank, so
    the id stands in rather than heading a document with nothing. */
export function reportMeta(d: Pick<StudentDetail, "student_id" | "full_name" | "email" | "role">, now: Date = new Date()) {
  return {
    studentId: d.student_id, fullName: d.full_name || d.student_id,
    email: d.email, role: d.role, dateStr: now.toLocaleString(),
  };
}

/** EyeBot-<Kind>-<id8>-<yyyy-mm-dd>.html, the console's existing download convention. */
export function reportFileName(kind: string, studentId: string, now: Date = new Date()): string {
  return `EyeBot-${kind}-${studentId.slice(0, 8)}-${now.toISOString().slice(0, 10)}.html`;
}

/** The on-demand AI summary's words, or what to say when none came back. */
export function narrativeText(body: unknown): string {
  const n = String((body as Record<string, unknown> | null)?.narrative ?? "").trim();
  return n || "No AI summary came back just now. The findings under What to do still stand.";
}

/* ── Who ─────────────────────────────────────────────────────────────────── */
export function folderName(d: Pick<StudentDetail, "full_name" | "email">): string {
  return displayName(d.full_name || d.email, "Unnamed student");
}

const DISCIPLINE_NAMES: Record<string, string> = {
  OA: "Ophthalmic Assistant", OT: "Ophthalmic Technician", PSA: "Patient Service Associate",
};

/** "OA" and "Ophthalmic Assistant"; an unrecognised role keeps its code with no name, and a
    blank role is nothing. */
export function disciplineOfRole(role: string | null | undefined): { code: string; name: string } | null {
  const code = String(role ?? "").trim();
  if (!code) return null;
  const up = code.toUpperCase();
  return DISCIPLINE_NAMES[up] ? { code: up, name: DISCIPLINE_NAMES[up] } : { code, name: "" };
}

/** This student's band on the at-risk list, if they are flagged (it carries only high and
    medium). Nothing when they are not on it or the list has not loaded. */
export function bandFor(
  rows: { student_id: string; band: string }[] | null | undefined, studentId: string,
): { band: "high" | "medium"; word: string } | null {
  const row = (rows ?? []).find((r) => String(r.student_id) === studentId);
  if (!row || (row.band !== "high" && row.band !== "medium")) return null;
  return { band: row.band, word: bandWord(row.band) };
}

/* ── The four facts ──────────────────────────────────────────────────────── */
export interface Fact { key: string; k: string; v: string; sub?: string }

export function factsView(d: Pick<StudentDetail, "last_active" | "session_count" | "streak" | "cases">, now: number | Date = Date.now()): Fact[] {
  const cases = d.cases ?? [];
  const stations = new Set(cases.map((c) => String(c.case_id ?? "")));
  // A station counts as passed if ANY attempt on it passed: the server's own rule in
  // _build_student_findings, and what "completed" means everywhere else in the product.
  const passed = new Set(cases.filter((c) => c.passed).map((c) => String(c.case_id ?? "")));
  const streak = Number(d.streak ?? 0);
  return [
    { key: "last", k: "Last active", v: lastActiveLabel(d.last_active, now) },
    { key: "sessions", k: "Sessions", v: String(Number(d.session_count ?? 0)) },
    { key: "streak", k: "Check-in streak", v: plural(streak, "day") },
    {
      key: "stations", k: "Stations done", v: String(stations.size),
      sub: cases.length ? `${passed.size} passed · ${plural(cases.length, "attempt")}` : undefined,
    },
  ];
}

/* ── What to do ─────────────────────────────────────────────────────────── */
export interface FindingItem { n: number; kind: string; claim: string; evidence: string; next: string; safety: boolean }

/** Every finding rankFindings makes, most important first, all of them. Null when the
    insight could not be assembled (`insight: null`), which is a different fact from "nothing
    to act on" (an empty list). */
export function findingsView(raw: Record<string, unknown> | null | undefined): FindingItem[] | null {
  if (!raw) return null;
  // Word for word, except the first letter: a claim that opens on a topic tag
  // ("intraocular pressure is known…") starts a sentence on the page.
  const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return rankFindings(toInsight(raw)).map((f, i) => ({
    n: i + 1, kind: f.kind, claim: sentence(f.claim), evidence: f.evidence, next: f.action,
    safety: f.kind === "critical_safety",
  }));
}

/* ── Their level ─────────────────────────────────────────────────────────── */
const SCALE_NAMES: Record<string, string> = {
  osce_mastery: "Stations", flashcard_mastery: "Recall", retention_mastery: "Retention",
};

export interface ScaleView {
  key: string; label: string;
  /** Rounded 0–100, or null: "No data yet", never 0. */
  value: number | null;
  valueLabel: string;
  /** The cohort's rounded mean, or null when there is no one to compare with. */
  cohort: number | null;
  sentence: string;
  aria: string;
}

/** "7 below the cohort (61, from 22 peers)". Rounds first and subtracts after, as masteryRows
    does, so the sentence never fails its own arithmetic. Peers are `peers_n` (the students the
    mean is OF), never `cohort_n`, which counts this student too. */
export function scaleSentence(s: MasteryScale | null | undefined): string {
  const value = typeof s?.value === "number" ? Math.round(s.value) : null;
  const avg = s && typeof s.cohort_avg === "number" && s.peers_n >= 1 ? Math.round(s.cohort_avg) : null;
  const of = avg === null || !s ? "" : `${avg}, from ${plural(s.peers_n, "peer")}`;
  if (value === null) return avg === null ? "No data yet" : `No data yet (cohort ${of})`;
  // The server's delta still decides WHETHER there is a comparison; it just isn't the number.
  if (avg === null || s?.delta == null) return "No cohort figure yet";
  const d = value - avg;
  if (d === 0) return `Level with the cohort (${of})`;
  return `${Math.abs(d)} ${d > 0 ? "above" : "below"} the cohort (${of})`;
}

/** The three scales, through masteryRows (which owns which scales exist and their order).
    [] when `mastery` is null: the folder then says why instead of drawing anything. */
export function scaleViews(mastery: Mastery | null | undefined): ScaleView[] {
  if (!mastery) return [];
  return masteryRows(mastery).map((r) => {
    const s = mastery[r.key as keyof Mastery];
    const label = SCALE_NAMES[r.key] ?? r.label;
    const value = typeof s.value === "number" ? Math.round(s.value) : null;
    const cohort = typeof s.cohort_avg === "number" && s.peers_n >= 1 ? Math.round(s.cohort_avg) : null;
    const sentence = scaleSentence(s);
    return {
      key: r.key, label, value, valueLabel: r.valueLabel, cohort, sentence,
      aria: `${label}: ${value === null ? "no data yet" : `${value} out of 100`}; ${
        cohort === null ? "no cohort figure yet" : `cohort average ${cohort} from ${plural(s.peers_n, "peer")}`}`,
    };
  });
}

/* ── Stations ────────────────────────────────────────────────────────────── */
/** "12 Dec", with the year only when it is not this (Singapore) year. "—" for no date. */
export function dateLabel(v: string | null | undefined, now: number | Date = Date.now()): string {
  const key = sgDayKey(v);
  if (!key) return "—";
  const short = sgShortDate(v);
  return key.slice(0, 4) === sgDayKey(now).slice(0, 4) ? short : `${short} ${key.slice(0, 4)}`;
}

export interface AttemptRow {
  key: string; id: string; when: string; station: string;
  /** "63/100", or "24/40" for an attempt from before the /100 grade. */
  score: string;
  passed: boolean;
  sub: string; subTitle: string;
  safety: "Safe" | "Unsafe" | "—";
  missed: string[];
}

const timeOf = (v: string | null | undefined) => {
  const t = Date.parse(String(v ?? ""));
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
};

export function attemptsView(cases: CaseResult[] | null | undefined, now: number | Date = Date.now()) {
  const all = (cases ?? []).map((c, i) => ({ c, i, t: timeOf(c.completed_at) }));
  const rows: AttemptRow[] = [...all]
    .sort((a, b) => b.t - a.t || a.i - b.i)
    .map(({ c, i }) => ({
      key: `${c.case_id}-${i}`,
      id: String(c.case_id ?? ""),
      when: dateLabel(c.completed_at, now),
      station: stationName(c),
      // score_100 is the Tier-2 scale; attempts before it only ever had /40.
      score: typeof c.score_100 === "number" ? `${c.score_100}/100` : `${c.total_score}/40`,
      passed: Boolean(c.passed),
      // Denominators, always: two scoring eras store bare integers (caseGrade.ts).
      sub: subScoreText(c), subTitle: subScoreTitle(c),
      safety: c.safe === undefined || c.safe === null ? "—" : c.safe ? "Safe" : "Unsafe",
      missed: (c.missed_critical ?? []).map(String).filter(Boolean),
    }));
  // The chart draws only attempts with a /100 score, oldest first. A /40 attempt came off a
  // different instrument, so it is listed in the table and counted, never drawn as a dot.
  const points: AttemptDatum[] = [...all]
    .filter(({ c }) => typeof c.score_100 === "number")
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map(({ c }) => ({
      label: dateLabel(c.completed_at, now), value: c.score_100 as number,
      passed: Boolean(c.passed), caseLabel: c.case_title || String(c.case_id ?? "") || undefined,
    }));
  return { rows, points, legacy: all.length - points.length };
}

/** The last `max` points, and how many there were: a chart of forty dots prints forty
    overlapping numbers, so the chart keeps the latest few and the table keeps them all. */
export function lastPoints(points: AttemptDatum[], max: number) {
  return { shown: points.slice(-Math.max(1, max)), total: points.length };
}

export function attemptsTitle(points: AttemptDatum[]): string {
  if (!points.length) return "No scored station attempts";
  const passed = points.filter((p) => p.passed).length;
  return `${plural(points.length, "station score")} from ${points[0].label} to ${points[points.length - 1].label}; ${passed} passed; pass mark ${PASS_MARK}`;
}

const TRAJECTORY_WORD: Record<string, string> = {
  improving: "Improving", steady: "Steady", declining: "Going backwards",
};

/** The insight's own OSCE trajectory in words, or null when the payload has none. Never a
    trend of our own: osce_analysis.trajectory pools the halves and owns the dead band. */
export function trajectoryWords(raw: Record<string, unknown> | null | undefined): string | null {
  if (!raw || raw.osce_trajectory == null) return null;
  const t = toTrajectory(raw.osce_trajectory);
  if (t.band === "insufficient") {
    return `Not enough scored attempts for a trend yet (${t.n} so far, ${t.needed} needed)`;
  }
  const word = TRAJECTORY_WORD[t.band];
  if (!word) return null;
  const halves = t.firstMean != null && t.secondMean != null
    ? ` · first half ${Math.round(t.firstMean)}, second ${Math.round(t.secondMean)}` : "";
  return `${word} over ${plural(t.n, "attempt")}${halves}`;
}

/* ── Days active ─────────────────────────────────────────────────────────── */
const DAY = 86_400_000;
const keyMs = (key: string) => Date.parse(`${key}T00:00:00Z`);
const msKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const keyLabel = (key: string) => sgShortDate(`${key}T12:00:00+08:00`);

/**
 * Days active in each of the last `weeks` weeks: Monday-start weeks on the Singapore
 * calendar, the current one "so far". A day counts once, however much happened in it, when
 * it holds a session (`sessions[].timestamp`) or a finished station (`cases[].completed_at`).
 * `gap` says so when the 30-session read cannot reach back to the window's start, because
 * then the early weeks may be short of tutor days we were never sent.
 */
export function daysActiveView(
  d: Pick<StudentDetail, "sessions" | "cases">, now: number | Date = Date.now(), weeks = 5,
): { weeks: WeekDatum[]; title: string; gap: string | null } {
  const today = sgDayKey(now);
  if (!today) return { weeks: [], title: "", gap: null };
  const t = keyMs(today);
  const monday = t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
  const start = monday - (weeks - 1) * 7 * DAY;
  const sessionDays = (d.sessions ?? []).map((s) => sgDayKey(s.timestamp)).filter(Boolean);
  const days = new Set(
    [...sessionDays, ...(d.cases ?? []).map((c) => sgDayKey(c.completed_at))].filter((k) => k && k <= today),
  );
  const out: WeekDatum[] = Array.from({ length: weeks }, (_, i) => {
    const from = start + i * 7 * DAY;
    let n = 0;
    for (let j = 0; j < 7; j++) if (days.has(msKey(from + j * DAY))) n++;
    return { label: keyLabel(msKey(from)), days: n, partial: i === weeks - 1 };
  });
  const last = out[out.length - 1];
  const title = `Days active per week, last ${weeks} weeks: ${out.slice(0, -1).map((w) => w.days).join(", ")}, then ${last.days} so far this week`;
  let gap: string | null = null;
  if ((d.sessions ?? []).length >= SESSIONS_READ_CAP && sessionDays.length) {
    const oldest = sessionDays.reduce((a, b) => (a < b ? a : b));
    if (oldest > msKey(start)) {
      gap = `Sessions before ${keyLabel(oldest)} aren't counted: the folder reads their last ${SESSIONS_READ_CAP}.`;
    }
  }
  return { weeks: out, title, gap };
}

/* ── Topics ──────────────────────────────────────────────────────────────── */
const nice = (t: string) => String(t).replace(/_/g, " ");

export interface CardTopic { topic: string; pct: number; correct: number; total: number; thin: boolean; weak: boolean }
export interface RetentionTopic { topic: string; pct: number }

export function topicsView(d: Pick<StudentDetail, "weak_topics" | "missed_findings" | "flashcard_accuracy" | "retention_scores">) {
  const cards: CardTopic[] = Object.entries(d.flashcard_accuracy ?? {})
    .filter(([, a]) => a && Number(a.total) > 0)
    .map(([topic, a]) => {
      const total = Number(a.total), correct = Number(a.correct ?? 0);
      const pct = Math.max(0, Math.min(100, Math.round(Number(a.pct ?? 0)))); // pct is 0–100
      const thin = total < MIN_REVIEWS_FOR_WEAK;
      return { topic: nice(topic), pct, correct, total, thin, weak: !thin && pct < WEAK_BELOW };
    })
    // Lowest first, and a topic too thin to judge after every one that isn't.
    .sort((a, b) => Number(a.thin) - Number(b.thin) || a.pct - b.pct || b.total - a.total || a.topic.localeCompare(b.topic));
  const retention: RetentionTopic[] = Object.entries(d.retention_scores ?? {})
    .filter(([, s]) => typeof s === "number" && Number.isFinite(s))
    .map(([topic, s]) => ({ topic: nice(topic), pct: Math.max(0, Math.min(100, Math.round(s * 100))) })) // 0–1
    .sort((a, b) => a.pct - b.pct || a.topic.localeCompare(b.topic));
  return {
    weak: (d.weak_topics ?? []).map((t) => nice(String(t))).filter(Boolean),
    missed: (d.missed_findings ?? []).map(String).filter(Boolean),
    cards, retention,
  };
}

/* ── Sessions ────────────────────────────────────────────────────────────── */
export function sessionsView(sessions: StudentDetail["sessions"] | null | undefined, now: number | Date = Date.now()) {
  return (sessions ?? []).map((s, i) => ({
    key: `${s.session_id || "s"}-${i}`,
    when: dateLabel(s.timestamp, now),
    time: sgTime(s.timestamp),
    topic: String(s.topic ?? "").trim() || "—",
  }));
}
