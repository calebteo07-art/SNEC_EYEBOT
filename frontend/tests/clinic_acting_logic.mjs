/* Pure unit test for the clinic's acting rules: what the drawn patient feels, who they are,
   how long their mouth moves, and which thing in the room each hands-on step moves.
   Run: node --experimental-strip-types frontend/tests/clinic_acting_logic.mjs

   The step table is checked against `_MANUAL_LABELS` in tools/cases/examination_actions.py,
   so a chip added there fails here until somebody decides what the room does for it. "Nothing"
   is a fine answer, but it has to be written down. */
import assert from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { actOf, emotionOf, isNotice, lookOf, sayMs } from "../src/aurora/clinic/acting.ts";

const FE = path.resolve(import.meta.dirname, "..");

// ── Moods, from the patient's own words.
for (const [line, mood] of [
  ["Will it hurt?", "worried"],
  ["Will the machine hurt my eye?", "worried"],
  ["Is this going to sting, doctor?", "worried"],
  ["No pain, but the light bothers me.", "calm"],
  ["It doesn't hurt.", "calm"],
  ["I have not had any pain at all.", "calm"],
  ["It is not painful, it is just red.", "calm"],
  ["There was no pain, but now it is sore.", "pained"],
  ["My eye hurts when I blink.", "pained"],
  ["A sharp, burning feeling.", "pained"],
  ["I'm scared I will go blind.", "worried"],
  ["I'm quite nervous about this.", "worried"],
  ["I can't remember the name of the drops.", "unsure"],
  ["Not sure, maybe last week?", "unsure"],
  ["Okay, thank you.", "relieved"],
  ["Since Tuesday morning.", "calm"],
  ["I painted the kitchen last week.", "calm"],
  ["", "calm"],
]) assert.strictEqual(emotionOf(line), mood, `"${line}" should read as ${mood}`);
assert.strictEqual(emotionOf("Since Tuesday.", "worried"), "worried", "a plain line keeps the mood it was given");
// The no-pain pattern is global: a second call must not start where the last one stopped.
assert.deepStrictEqual([1, 2, 3].map(() => emotionOf("No pain.")), ["calm", "calm", "calm"]);

// ── The app's own notices, in brackets, are not the patient speaking.
assert.ok(isNotice("(I'm having trouble reaching the service right now.)"), "an app notice is not speech");
assert.ok(isNotice(" (nods) "), "nor is a stage direction");
assert.ok(!isNotice("It started (I think) on Tuesday."), "brackets inside a line are speech");
assert.ok(!isNotice("(Tuesday) I think (or Monday)"), "nor is a line that starts and ends with one");
assert.ok(!isNotice(""), "an empty line is not a notice");

// ── The same person as the portrait beside them, for all 26 faces.
const faces = readdirSync(path.join(FE, "public/patients")).filter((f) => f.endsWith(".webp"));
assert.strictEqual(faces.length, 26, "26 archetype faces");
for (const file of faces) {
  const id = file.replace(".webp", "");
  const look = lookOf(`/patients/${file}`, "Mdm Ong");
  if (id.startsWith("child_")) {
    assert.strictEqual(look.band, "child", id);
    assert.strictEqual(look.gender, id === "child_girl" ? "female" : "male", id);
    assert.strictEqual(look.style, id === "child_girl" ? "bob" : "kid", id);
    assert.ok(!look.moustache, `${id} has no moustache`);
    continue;
  }
  const [eth, gender, band] = id.split("_");
  assert.strictEqual(look.gender, gender, id);
  assert.strictEqual(look.band, band, id);
  assert.strictEqual(look.skin, { chinese: "light", malay: "tan", indian: "brown" }[eth], id);
  assert.strictEqual(look.hair, { young: "black", middle: "black", senior: "grey", elderly: "white" }[band], id);
  assert.strictEqual(look.style === "scarf", eth === "malay" && gender === "female", `${id}: scarf`);
  assert.ok(gender === "female" || (look.style === "crop"), `${id}: short hair on the men`);
  assert.strictEqual(look.moustache, eth === "indian" && gender === "male" && band !== "young", `${id}: moustache`);
}
const plain = lookOf(undefined, "Mdm Lim");
assert.deepStrictEqual([plain.band, plain.style, plain.skin], ["middle", "bob", "light"], "no face still draws somebody");
assert.deepStrictEqual(lookOf("", ""), { ...plain, top: 0 }, "no face and no name still draws somebody");
assert.strictEqual(lookOf(undefined, "Mdm Lim").top, plain.top, "the same name always wears the same top");
assert.strictEqual(new Set(["Mdm Ong", "Mr Tan", "Ms Farah", "Mr Lim", "Mdm Chua", "Ethan Goh"].map((n) => lookOf(undefined, n).top)).size > 1, true, "the tops vary");

// ── How long the mouth moves.
assert.strictEqual(sayMs(""), 0, "nothing said, nothing mouthed");
assert.strictEqual(sayMs("   \n "), 0, "whitespace is nothing");
assert.ok(sayMs("Yes.") >= 700 && sayMs("Yes.") <= 1200, "one word is a moment, not a speech");
assert.ok(sayMs("It started on Tuesday morning.") > sayMs("Yes."), "longer lines take longer");
assert.strictEqual(sayMs("word ".repeat(400)), 9000, "never longer than nine seconds");

// ── Every hands-on step, and what the room does for it.
const ROOM = {
  "Hand hygiene": "wash",
  "Wipe occluder": "tidy", "Disinfect equipment": "tidy", "Discard waste": "tidy", "Care & maintenance": "tidy",
  "Prepare eye drops": "drops", "Instill drops": "drops",
  "Pinhole test": "chart", "Test near VA": "chart", "Test distance VA": "chart", "Select occluder": "chart", "Test each eye": "chart",
  "Measure IOP": "machine", "Anterior segment": "machine", "Fundus exam": "machine", "Position patient": "machine",
  "Align & focus": "machine", "Operate joystick": "machine", "Capture image": "machine", "Take readings": "machine",
  "Validate reading": "machine", "Select settings": "machine", "Operate machine": "machine", "Analyse cells": "machine",
  // The PAM clips on to the slit lamp and shines its own chart into the eye: not the wall chart.
  "Read PAM chart": "machine",
  "Colour vision": "colour", "Amsler grid": "grid",
  "Print results": "record", "Document results": "record", "Check doctor's order": "record", "Check allergy": "record",
  "Give info sheet": "record", "Score fall risk": "record", "Select intervention": "record", "Identify patient": "record", "Enter patient data": "record",
  // Nothing moves, on purpose: what these handle differs by station, or it is talk, or looking.
  "Prepare equipment": null, "Remove glasses / CL": null, "Safety check": null, "Check correction worn": null,
  "Check lighting": null, "Avoid cueing": null, "Monitor patient": null, "Doctor to examine": null,
  "Demonstrate knowledge": null, "Check dilation": null,
};
const py = readFileSync(path.join(FE, "../tools/cases/examination_actions.py"), "utf8").replace(/\r/g, "");
const block = /^_MANUAL_LABELS = \{\n([\s\S]*?)^\}/m.exec(py);
assert.ok(block, "_MANUAL_LABELS is where this test expects it");
const labels = [...block[1].replace(/#.*$/gm, "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
assert.ok(labels.length >= 40, `read ${labels.length} labels from the Python source`);
assert.deepStrictEqual(labels.filter((l) => !(l in ROOM)), [], "a new hands-on step: decide what the room does for it, and write it here");
assert.deepStrictEqual(Object.keys(ROOM).filter((l) => !labels.includes(l)), [], "a step listed here no longer exists");
const wrong = labels.filter((l) => actOf(l) !== ROOM[l]).map((l) => `${l}: ${actOf(l)}, wanted ${ROOM[l]}`);
assert.deepStrictEqual(wrong, [], `the room answers the wrong step:\n  ${wrong.join("\n  ")}`);
for (const none of [null, undefined, "", "Ask about allergies in the family"]) assert.strictEqual(actOf(none), null, `${none} moves nothing`);

console.log(`PASS: clinic acting rules (${faces.length} faces, ${labels.length} steps)`);
