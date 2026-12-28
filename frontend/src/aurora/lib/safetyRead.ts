/* What a finished station may say about safety: one wording for the debrief and the report.
 * `safe` is null when the station marks no critical step. Nothing was checked then, and "no
 * critical step missed" would read as a pass. */
export interface SafetyRead { tone: "ok" | "bad" | "none"; word: string; note: string; line: string }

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
    line: `Critical step missed: ${step ?? "a must-do safety step"}.` };
}
