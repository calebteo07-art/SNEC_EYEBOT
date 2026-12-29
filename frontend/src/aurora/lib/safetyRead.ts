/* What a finished station may say about safety: one wording for the debrief and the report.
 * `safe` is null when the station marks no critical step. Nothing was checked then, and "no
 * critical step missed" would read as a pass. */
export interface SafetyRead { tone: "ok" | "bad" | "none"; word: string; note: string; line: string }

/** What the score means against the pass line. Over it with a critical step missed is a fact
 *  about the marks, not a clean pass. */
export function passLine(score: number, mark: number, safe: boolean | null): string {
  if (score < mark) return `${mark - score} more to pass.`;
  return safe === false ? "Your marks clear it, but you missed a critical step." : "You passed this consult.";
}

/** The debrief's title. Only a pass is a consult complete. */
export function debriefTitle(score: number, mark: number, safe: boolean | null): string {
  if (score < mark) return "Not passed yet";
  return safe === false ? "Critical step missed" : "Consult complete";
}

export function safetyRead(safe: boolean | null, missedCritical: string[]): SafetyRead {
  if (safe === null) {
    return { tone: "none", word: "Not checked", note: "this station marks no critical step",
      line: "Safety was not checked: this station marks no critical step." };
  }
  if (safe) {
    return { tone: "ok", word: "Passed", note: "no critical step missed",
      line: "Safety check passed: no critical step missed." };
  }
  const step = missedCritical[0];
  return { tone: "bad", word: "Flagged", note: step ?? "a critical step was missed",
    // Most checklist steps already end in a full stop.
    line: `Critical step missed: ${(step ?? "a must-do safety step").trim().replace(/[.\s]+$/, "")}.` };
}
