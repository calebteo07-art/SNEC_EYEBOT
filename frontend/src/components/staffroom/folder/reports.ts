/* The folder's writes and on-demand reads: the two report downloads, the AI summary and the
   staff note. Each runs only on a click; nothing here rides the 30 s poll. */
import type { StudentDetail } from "@/hooks/useAdmin";
import type { Attempt } from "@/aurora/lib/insight";
import { buildStudentReportHtml } from "@/aurora/lib/studentReportExport";
import { buildOsceDossierHtml } from "@/aurora/lib/osceDossierExport";
import { narrativeText, reportFileName, reportMeta, toAttempts, toInsight } from "../folderView";

const at = (studentId: string) => `/api/admin/student/${encodeURIComponent(studentId)}`;

/** The per-step ledger, fetched only when a download is clicked. It is ~5 KB per attempt and
    /detail is polled every 30 s, so it must never ride along with the poll. */
async function fetchAttempts(studentId: string): Promise<Attempt[]> {
  const r = await fetch(`${at(studentId)}/attempts`, { credentials: "include" });
  if (!r.ok) throw new Error(`attempts ${r.status}`);
  return toAttempts(await r.json());
}

/** One self-contained, print-to-PDF HTML file. The anchor is attached before the click and the
    URL revoked on a timer: Firefox ignores a click on a detached anchor, and revoking in the same
    tick can cancel the download. */
function download(html: string, filename: string) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* No insight, no document. /detail fail-softs to `insight: null` when the assembler throws, and
   a document built from that is not empty: it is a page of honest-state lines ("No cohort
   baseline", "Not enough attempts to call a trend") that read as findings about the student
   when the truth is that our analysis failed. The buttons are disabled for the same reason.

   A failed attempts fetch degrades to [], which is NOT "no attempts": both builders cross-check
   the insight's own attempt counts and say "could not be loaded", never a false absence. */
export async function downloadStudentReport(data: StudentDetail, note: string): Promise<void> {
  if (!data.insight) return;
  const insight = toInsight(data.insight);
  const attempts = await fetchAttempts(data.student_id).catch(() => []);
  download(buildStudentReportHtml({ meta: reportMeta(data), insight, attempts, note }),
           reportFileName("Student", data.student_id));
}

export async function downloadOsceDossier(data: StudentDetail): Promise<void> {
  if (!data.insight) return;
  const insight = toInsight(data.insight);
  const attempts = await fetchAttempts(data.student_id).catch(() => []);
  download(buildOsceDossierHtml({ meta: reportMeta(data), insight, attempts }),
           reportFileName("OSCE-Dossier", data.student_id));
}

/** The AI summary: a PAID Gemini call behind /insights, so it runs on a click and never on
    open. Throws on a failed request so the folder can offer the button again. */
export async function draftSummary(studentId: string): Promise<string> {
  const r = await fetch(`${at(studentId)}/insights`, { credentials: "include" });
  if (!r.ok) throw new Error(`insights ${r.status}`);
  return narrativeText(await r.json());
}

/** Throws on anything but a 2xx, so "Saved" is only ever said about a saved note. */
export async function saveStaffNote(studentId: string, note: string): Promise<void> {
  const r = await fetch(`/api/supervisor/student/${encodeURIComponent(studentId)}/note`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    credentials: "include", body: JSON.stringify({ note }),
  });
  if (!r.ok) throw new Error(`note ${r.status}`);
}
