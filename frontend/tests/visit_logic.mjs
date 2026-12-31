/* Pure unit test for the 3-minute visit's rules and its three patients.
   Run: node --experimental-strip-types frontend/tests/visit_logic.mjs

   Who the patients are and what they say is checked against cases/*.json, so a visit can't
   drift from the station it is cut from. The steps' order is SNEC's checklist's; those rows
   are never committed, so each step carries its checklist number and must only go up. */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { actOf, emotionOf } from "../src/aurora/clinic/acting.ts";
import { TOOLS, VISITS, clock, hears, nudgeFor, spoken, stepsRight } from "../src/aurora/visit/visits.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const caseOf = (id) => JSON.parse(readFileSync(path.join(ROOT, "cases", `${id}.json`), "utf8"));
const birthday = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

assert.equal(VISITS.length, 3);
for (const v of VISITS) {
  const c = caseOf(v.caseId), said = v.steps.map((s) => s.says).join(" ");
  // Open to every guest: a Foundational case an OA may see.
  assert.equal(c.difficulty, "beginner", v.caseId);
  assert.ok(["OA", "any"].includes(c.role), v.caseId);
  assert.equal(v.patient, c.patient.name);
  assert.ok(v.patient.includes(v.name));
  assert.equal(v.age, c.patient.age);
  assert.ok(v.face.includes(c.patient.gender === "male" ? "_male_" : "_female_"));
  assert.ok(said.includes(birthday(c.patient.date_of_birth)), `${v.name} gives another birthday`);

  // Five steps, in the checklist's own order, and no more of it than there is.
  assert.equal(v.steps.length, 5);
  const at = v.steps.map((s) => s.step);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), `${v.name}'s steps are out of order`);
  assert.ok(at.at(-1) <= v.outOf);

  for (const s of v.steps) {
    assert.ok(TOOLS[s.tool], s.tool);
    assert.ok(s.cue.length <= 52, `too long to read at a glance: ${s.cue}`);
    assert.ok(s.says.length <= 90, `too long for the bubble: ${s.says}`);
    assert.equal(s.tool === "talk", !!s.line, "a talking step, and only that, has a line to borrow");
    if (s.line) {
      assert.ok(hears(s, s.line), `the borrowed line is not heard: ${s.line}`);
      assert.ok(!hears(s, "hello") && !hears(s, "   "), `anything at all passes: ${s.cue}`);
    } else assert.ok(actOf(TOOLS[s.tool].does), `${s.tool} moves nothing in the room`);
  }
  assert.ok(new Set(v.steps.map((s) => s.tool)).size >= 4, "a visit uses most of the desk");
}

const [nigel, ong, chua] = VISITS;
// What the visit says was measured is what the case says.
assert.match(caseOf(nigel.caseId).investigations.ishihara_colour_vision, /9 out of 10/);
assert.match(nigel.steps.map((s) => s.result ?? "").join(" "), /9 of the 10/);
const iop = caseOf(ong.caseId).examination_findings.iop;
assert.match(ong.steps.at(-1).result, new RegExp(`right ${parseInt(iop.right)}, left\\s${parseInt(iop.left)}`, "i"));
assert.match(caseOf(chua.caseId).management.immediate[0], /operated \(right\) eye/);
assert.match(chua.steps.at(-1).cue, /right eye/);
// A guest never tells a patient what a result means.
for (const v of VISITS) assert.ok(!/\b(normal|pass|fail|healthy|colou?r blind)\b/i.test(v.steps.map((s) => `${s.cue} ${s.done} ${s.result ?? ""}`).join(" ") + v.note));
// Glasses go on for the plates and come off for the puff of air.
assert.deepEqual([nigel.glasses, nigel.steps.find((s) => "glasses" in s).glasses], [false, true]);
assert.deepEqual([ong.glasses, ong.steps.find((s) => "glasses" in s).glasses], [true, false]);
assert.equal(chua.glasses, undefined);

// They feel what they say.
assert.equal(emotionOf(ong.opens), "worried");
assert.equal(emotionOf(ong.steps[1].says), "relieved");
assert.equal(emotionOf(chua.opens), "unsure");

// Free typing: many ways to say the same thing, and a near miss is not it.
const heard = (v, i, yes, no) => { for (const t of yes) assert.ok(hears(v.steps[i], t), t); for (const t of no) assert.ok(!hears(v.steps[i], t), t); };
heard(nigel, 2, ["do u wear glasses", "Are you wearing your spectacles today?", "any contact lenses?"], ["how are you", "what course"]);
heard(ong, 1, ["dont be scared", "it wont hurt", "just a small PUFF of air", "very fast one, no pain"], ["ok", "what is your name"]);
heard(ong, 3, ["take off ur specs", "remove your glasses please"], ["sit down please"]);
heard(chua, 1, ["any allergies?", "are you allergic to anything"], ["are you okay"]);
heard(chua, 3, ["look up", "Look at the ceiling please", "dont blink ah"], ["look at me", "i will wake you up"]);

// A wrong thing gets a kind answer, never a penalty, and talking is never wrong.
assert.equal(nudgeFor(nigel, 0, "rub"), null);
assert.equal(nudgeFor(nigel, 0, "talk"), null);
assert.match(nudgeFor(nigel, 0, "plates"), /not yet/i);
assert.match(nudgeFor(nigel, 1, "rub"), /done/i);
assert.match(nudgeFor(nigel, 0, "drops"), /different test/i);
assert.match(nudgeFor(nigel, 2, "record"), /not yet/i, "the record is needed again later");

// The live patient's line is used only when it is one: never a notice, never the canned text.
const py = readFileSync(path.join(ROOT, "tools/shared/gemini_client.py"), "utf8");
const canned = [...py.match(/"case": \(([\s\S]*?)\n    \),/)[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`)).join("");
assert.ok(canned.startsWith("HISTORY"), "found the canned reply");
for (const t of ["", "  ", canned, "[MOCK] hello", "(I'm having trouble reaching the service right now.)", "Please keep the conversation focused on this clinical case.", "x".repeat(400)]) assert.equal(spoken(t), null, t.slice(0, 40));
assert.equal(spoken('  "Yes, I wear glasses."  '), "Yes, I wear glasses.");
assert.equal(spoken("Yes lah. (nods) I wear them."), "Yes lah. (nods) I wear them.");

assert.deepEqual([clock(0), clock(9), clock(65), clock(161.9), clock(-3)], ["0:00", "0:09", "1:05", "2:41", "0:00"]);
assert.equal(stepsRight([1, 1, 3]), 3, "two slips on one step are one step");
assert.equal(stepsRight([]), 5);
console.log("PASS: visit_logic");
