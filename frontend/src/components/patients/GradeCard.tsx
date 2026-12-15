/* Iris's grade of a technique, whole (docs/design-locks.md, "type mode" amendment): the
 * verdict, her tip, what was covered, what is still missing, and her model answer behind a
 * disclosure. The same card in type mode's script and on the clipboard's "Said so far". */
import { verdictWords, type Grade } from "./consult.ts";

export function GradeCard({ grade }: { grade: Grade }) {
  return (
    <div className="pt-grade" data-verdict={grade.verdict} data-testid="grade-card">
      <span className="pt-grade__verdict">{verdictWords(grade.verdict)}</span>
      {grade.coaching ? <span>{grade.coaching}</span> : null}
      {grade.covered.length ? (
        <span className="pt-grade__line"><b>Covered:</b> {grade.covered.join("; ")}</span>
      ) : null}
      {grade.missing.length ? (
        <span className="pt-grade__line" data-miss="true"><b>Missing:</b> {grade.missing.join("; ")}</span>
      ) : null}
      {grade.model ? (
        <details className="pt-grade__model" data-testid="grade-model">
          <summary>Iris&rsquo;s model answer</summary>
          <p>{grade.model}</p>
        </details>
      ) : null}
    </div>
  );
}
