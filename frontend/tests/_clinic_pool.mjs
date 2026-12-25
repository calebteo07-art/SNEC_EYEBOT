/* The pool a day in the clinic books from, as GET /api/cases/day gives it to staff: every
 * case in cases/ that names a checklist in the snapshot (tests/fixtures), with that
 * checklist's steps. Shared by the logic tests and the browser harness, so the day one
 * plans is the day the other reads. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
export const snapshot = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/procedure_checklists.json"), "utf8"));
const stepsOf = (name) => snapshot.find((x) => x.procedure_name === name).steps
  .map((s) => ({ number: s.step_number, action: s.action, critical: s.critical, category: s.category }));
const names = snapshot.map((c) => c.procedure_name);

export function pool() {
  return readdirSync(path.join(ROOT, "cases")).filter((f) => f.endsWith(".json")).sort()
    .map((f) => JSON.parse(readFileSync(path.join(ROOT, "cases", f), "utf8")))
    .filter((c) => names.includes(c.checklist_procedure))
    .map((c) => ({ id: c.case_id, name: c.patient.name, age: Number(c.patient.age), procedure: c.checklist_procedure, minutes: c.estimated_minutes, steps: stepsOf(c.checklist_procedure) }));
}
