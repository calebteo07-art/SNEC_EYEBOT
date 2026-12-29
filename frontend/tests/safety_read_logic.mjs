/* What a finished station may say about safety. Run:
   node --experimental-strip-types frontend/tests/safety_read_logic.mjs

   Some stations mark no critical step. The debrief and the downloaded report both read that as
   "Safety check passed", though nothing had been checked. */
import assert from "node:assert";
import { debriefTitle, passLine, safetyRead } from "../src/aurora/lib/safetyRead.ts";
import { buildSessionHtml } from "../src/aurora/lib/sessionExport.ts";

const none = safetyRead(null, []);
const ok = safetyRead(true, []);
const bad = safetyRead(false, ["Confirm the patient's identity"]);

assert.strictEqual(none.tone, "none");
assert.match(none.line, /not checked/i);
assert.ok(!/passed/i.test(none.line + none.word + none.note), "nothing was checked, so nothing passed");
assert.strictEqual(ok.tone, "ok");
assert.match(ok.line, /Safety check passed/);
assert.strictEqual(bad.tone, "bad");
assert.match(bad.line, /Critical step missed: Confirm the patient's identity\./);
assert.match(safetyRead(false, []).line, /Critical step missed/, "unsafe with no name still says so");
// The checklist writes its steps with a full stop, and the debrief added another.
assert.ok(safetyRead(false, ["Check for allergies by asking the patient."]).line.endsWith("asking the patient."), "one full stop, not two");
assert.ok(!safetyRead(false, ["Check for allergies by asking the patient."]).line.endsWith(".."), "one full stop, not two");

// A score over the line with a critical step missed is not congratulated as a clean pass.
assert.strictEqual(passLine(78, 60, true), "You passed this consult.");
assert.strictEqual(passLine(78, 60, null), "You passed this consult.");
assert.ok(!/you passed/i.test(passLine(86, 60, false)) && /critical step/.test(passLine(86, 60, false)));
assert.strictEqual(passLine(48, 60, false), "12 more to pass.");
assert.strictEqual(passLine(60, 60, true), "You passed this consult.");

// The debrief's title says how it went: a fail read "Consult complete" on the same gold as a pass.
for (const safe of [true, null]) assert.strictEqual(debriefTitle(60, 60, safe), "Consult complete");
for (const safe of [true, null, false]) assert.strictEqual(debriefTitle(59, 60, safe), "Not passed yet");
assert.strictEqual(debriefTitle(86, 60, false), "Critical step missed", "the marks clear it, so it is not called a fail either");

const report = (safe, missedCritical = []) => buildSessionHtml({
  meta: { caseId: "C1", caseTitle: "t", patientName: "p", patientAge: 50, topic: "Red eye", difficulty: "beginner", studentName: "s", dateStr: "d" },
  score: { score100: 78, verdict: "Solid", safe, missedCritical, buckets: [] },
  summary: { highlights: [], didWrong: [], missed: [], focus: "" }, checklist: [], patientTranscript: [], actionTranscript: [],
});
assert.ok(!/Safety check passed|no critical step (was )?missed/i.test(report(null)), "the report must not claim a check either");
assert.match(report(null), /Not checked/);
assert.match(report(true), /Safety check passed/);
assert.ok(!/passed/i.test(report(false, ["x"]).replace(/<style[\s\S]*?<\/style>/, "")), "an unsafe report says passed nowhere");
assert.match(report(false, ["Check <allergy>"]), /Critical step missed: Check &lt;allergy&gt;/, "and it still escapes the step");

console.log("safety_read_logic: all assertions passed");
