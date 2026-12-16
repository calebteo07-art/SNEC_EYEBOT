/* The Today board's view-model (docs/design-locks.md, "The staff room"). Pure: no React, no
   DOM, so tests/staffroom_logic.mjs runs it under Node's type stripping.

   Two rules carry the design. The evidence on a card is the risk model's own sentence,
   reasons[0].detail, word for word: nothing is parsed or paraphrased, so the card can never
   say more than the server knows. And the next step comes from a FIXED map over the
   model's factor names (tools/supervisor/risk_model.py), total over every name it emits, so
   a card never ends in a blank. */
import type { AtRiskRow, Discipline, RosterRow } from "@/hooks/useAdmin";
import { riskRows } from "../../aurora/components/admin/riskRowView.ts";

/** Every factor tools/supervisor/risk_model.py can put in `reasons`. The logic test pins
    this list against the Python source, so a new factor there fails a test here. */
export const RISK_FACTORS = [
  "osce_failure", "safety", "flashcard", "inactivity", "streak_broken", "weak_breadth", "never_started",
] as const;

const NEXT: Record<(typeof RISK_FACTORS)[number], string> = {
  osce_failure: "Book a supervised station",
  safety: "Watch them do the safety step",
  flashcard: "Go over the weak topics together",
  inactivity: "Message them to check in",
  streak_broken: "Message them to check in",
  weak_breadth: "Go over the weak topics together",
  never_started: "Help them make a start",
};
/** For a factor this build has never heard of: a neutral step, never a blank. */
export const FALLBACK_STEP = "Open their folder and look";

export function nextStep(factor: string | undefined): string {
  return (factor && (NEXT as Record<string, string>)[factor]) || FALLBACK_STEP;
}

/** Severity words, never deadlines: the score cannot promise "today". */
export function bandWord(band: string): string {
  return band === "high" ? "Priority" : band === "medium" ? "Watch" : "";
}

/** Roster role → the switch's discipline. OA and PSA share a pool (role_scope.py). */
export function disciplineOf(role: string | undefined): Discipline | null {
  const r = (role ?? "").trim().toUpperCase();
  if (r === "OA" || r === "PSA") return "oa_psa";
  if (r === "OT") return "ot";
  return null;
}

export const BOARD_MAX = 8;

export interface BoardCard {
  studentId: string;
  name: string;
  /** "OA" | "OT" | "PSA" from the roster, or "" when the roster has no row for them. */
  role: string;
  band: string;
  bandWord: string;
  /** reasons[0].detail verbatim; "" only for a row with no positive reason at all. */
  evidence: string;
  /** The other reasons' details, verbatim, heaviest first (riskRows keeps three at most). */
  also: string[];
  next: string;
}

export interface Board {
  cards: BoardCard[];
  /** Flagged students in scope: the board's N. */
  total: number;
  /** Of those, how many are `high`: the board's K and the Today tab's badge. */
  priority: number;
  /** The overflow line: how many are not on the board, and how many of those are high. */
  more: number;
  morePriority: number;
  /** False when a discipline is chosen but the roster read failed, so the board could not
      follow the switch and shows everyone; the board then wears "All disciplines". */
  scoped: boolean;
}

/**
 * The board, in the risk model's order (band, then score, then name: riskRows), cut to `max`.
 * A flagged student whose discipline the roster cannot tell is shown under "All" only: under
 * a chosen discipline we cannot claim they belong to it.
 */
export function boardView(
  rows: AtRiskRow[] | null | undefined,
  roster: RosterRow[] | null | undefined,
  discipline: Discipline,
  max = BOARD_MAX,
): Board {
  const roleById = new Map<string, string>();
  for (const r of roster ?? []) roleById.set(String(r.student_id), String(r.role ?? "").trim().toUpperCase());
  const canScope = discipline === "all" || Array.isArray(roster);

  const all = riskRows(rows)
    .filter((r) => r.band === "high" || r.band === "medium")
    .filter((r) => !canScope || discipline === "all" || disciplineOf(roleById.get(r.studentId)) === discipline)
    .map<BoardCard>((r) => ({
      studentId: r.studentId,
      name: r.nameLabel,
      role: roleById.get(r.studentId) ?? "",
      band: r.band,
      bandWord: bandWord(r.band),
      evidence: r.reasons[0]?.detail ?? "",
      also: r.reasons.slice(1).map((x) => x.detail).filter(Boolean),
      next: nextStep(r.reasons[0]?.factor),
    }));

  const cards = all.slice(0, Math.max(0, max));
  const rest = all.slice(cards.length);
  return {
    cards,
    total: all.length,
    priority: all.filter((c) => c.band === "high").length,
    more: rest.length,
    morePriority: rest.filter((c) => c.band === "high").length,
    scoped: canScope,
  };
}
