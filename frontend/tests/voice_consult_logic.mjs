/* The voice consult's pure rules (docs/design-locks.md, "Patients, the voice consult").
     node --experimental-strip-types frontend/tests/voice_consult_logic.mjs

   Everything a spoken turn adds to the typed station that needs no browser: how a streamed
   reply becomes sentences a voice can say, what the grader's transcript keeps when the
   student cuts in, how the patient's own voice is kept out of the student's mouth, who has
   the floor and what the one mic key says, which voice a patient gets, and what the caption
   plate shows. The browser half (one reply per utterance, graded once, leaving) is
   voice_consult_assert.mjs. */
import assert from "node:assert";
import {
  AUDIO_LINES, LISTEN_LANGS, MAX_SILENT_WINDOWS, MIN_TECHNIQUE,
  avatarOf, dualLine, emotionOf, exportText, faultLine, floorLine, floorOf, gradeLine, heardSoFar,
  isEcho, isServiceNotice, lookOf, micKey, modeOf, pickVoice, plateOf, saidRows, scriptRows,
  silentSpeechMs, speakable, takeSentences, verdictWords, watchdogMs,
} from "../src/components/patients/consult.ts";
import { gameScreen } from "../src/components/game/screens.ts";

// ── 1. A streamed reply becomes sentences. ──
{
  // Finished sentences leave; the unfinished tail waits for more of the stream.
  assert.deepStrictEqual(takeSentences("Good morning. My eye is so", false), { ready: ["Good morning."], rest: "My eye is so" });
  // A decimal is not the end of a sentence: "6.5" must reach the voice whole.
  assert.deepStrictEqual(takeSentences("The pressure was 6.5 last time. ", false).ready, ["The pressure was 6.5 last time."]);
  // A stop at the very end of what has arrived may still grow ("3." then "5 mm"), so it waits…
  assert.deepStrictEqual(takeSentences("It was 3.", false), { ready: [], rest: "It was 3." });
  // …and the end of the stream settles it, with or without a full stop.
  assert.deepStrictEqual(takeSentences("It was 3.", true), { ready: ["It was 3."], rest: "" });
  assert.deepStrictEqual(takeSentences("Since this morning", true), { ready: ["Since this morning"], rest: "" });
  // Questions, exclamations and a closing quote all end a sentence.
  assert.deepStrictEqual(takeSentences('Is it serious? Aiyo! He said "rest." Then', false).ready,
    ["Is it serious?", "Aiyo!", 'He said "rest."']);
  // Chunks that split a sentence anywhere give the same sentences as the whole reply.
  const whole = "Since this morning, doctor. My right eye is very painful. I see rings around lights.";
  for (let cut = 1; cut < whole.length; cut++) {
    const out = [];
    let buf = "";
    for (const chunk of [whole.slice(0, cut), whole.slice(cut)]) {
      buf += chunk;
      const t = takeSentences(buf, false);
      out.push(...t.ready);
      buf = t.rest;
    }
    out.push(...takeSentences(buf, true).ready);
    assert.strictEqual(out.join(" "), whole, `split at ${cut}`);
    assert.strictEqual(out.length, 3, `split at ${cut} gives three sentences`);
  }
  assert.deepStrictEqual(takeSentences("", true), { ready: [], rest: "" });
}

// ── 2. What a voice says of a line. ──
{
  assert.strictEqual(speakable("(winces) It hurts when I look at the light."), "It hurts when I look at the light.");
  assert.strictEqual(speakable("*sighs* **Okay**, doctor 🙂"), "Okay, doctor");
  assert.strictEqual(speakable("(nods)"), "", "a stage direction alone is never voiced");
  // The server's own failure line arrives in the reply stream: a notice, never the patient's voice.
  assert.ok(isServiceNotice("(I'm having trouble reaching the service right now.)"));
  assert.ok(!isServiceNotice("It hurts (a lot)."));
  assert.strictEqual(speakable("(I'm having trouble reaching the service right now.)"), "");
}

// ── 3. Cutting in: the transcript keeps what was started, and says the rest was not said. ──
{
  const s = ["Since this morning.", "It is very painful.", "I also feel sick."];
  assert.strictEqual(heardSoFar(s, 0), "(interrupted before answering)");
  assert.strictEqual(heardSoFar(s, 1), "Since this morning. (interrupted)");
  assert.strictEqual(heardSoFar(s, 2), "Since this morning. It is very painful. (interrupted)");
  assert.strictEqual(heardSoFar(s, 3), "Since this morning. It is very painful. I also feel sick.", "a finished reply carries no mark");
  assert.strictEqual(heardSoFar(s, -1), "(interrupted before answering)");
}

// ── 4. The patient is never transcribed as the student. ──
{
  const said = "Since this morning, doctor. My right eye is very painful.";
  assert.ok(isEcho("my right eye is very painful", said), "the tail of the patient's own sentence is an echo");
  assert.ok(isEcho("Since this morning doctor", said));
  assert.ok(!isEcho("yes", said), "a short honest answer is never an echo");
  assert.ok(!isEcho("is it painful", said), "under three words is never judged");
  assert.ok(!isEcho("Do you wear contact lenses or glasses", said), "a new question is not an echo");
  assert.ok(!isEcho("my right eye is very painful", ""), "nothing was said, so nothing can echo");
}

// ── 5. Who has the floor, in every state, and the one mic key. ──
{
  assert.strictEqual(floorOf("before", "patient", false), "none");
  assert.strictEqual(floorOf("yours", "patient", false), "you");
  assert.strictEqual(floorOf("yours", "patient", true), "hands");
  assert.strictEqual(floorOf("yours", "examiner", true), "examiner", "a technique being described outranks the hands lock");
  assert.strictEqual(floorOf("thinking", "patient", false), "thinking");
  assert.strictEqual(floorOf("speaking", "patient", false), "patient");
  assert.strictEqual(floorOf("handover", "patient", false), "none");
  // Every floor a consult can be on is named in words.
  for (const f of ["you", "thinking", "patient", "hands", "examiner"]) {
    assert.ok(floorLine(f, "Mdm Tan", true).length > 0, `${f} has words`);
  }
  assert.match(floorLine("patient", "Mdm Tan", false), /Mdm Tan is speaking/);
  assert.match(floorLine("you", "Mdm Tan", false), /mic is off/);

  const k = (o) => micKey({ phase: "yours", canListen: true, micOn: true, listening: true, handsOnly: false, target: "patient", ...o });
  assert.deepStrictEqual(k({}), { label: "Listening", action: "mute", busy: false });
  assert.deepStrictEqual(k({ micOn: false, listening: false }), { label: "Tap to talk", action: "listen", busy: false });
  assert.deepStrictEqual(k({ phase: "thinking" }), { label: "Thinking", action: "none", busy: true });
  assert.deepStrictEqual(k({ phase: "speaking" }), { label: "Cut in", action: "cut-in", busy: false });
  assert.strictEqual(k({ handsOnly: true }).action, "none", "a hands-only step is not talked past");
  assert.strictEqual(k({ handsOnly: true, target: "examiner" }).action, "mute", "but its technique is said to Iris");
  assert.deepStrictEqual(k({ canListen: false }), { label: "Type below", action: "none", busy: false });
  assert.deepStrictEqual(k({ fault: true, listening: false }), { label: "Try the mic", action: "listen", busy: false });
  assert.strictEqual(k({ phase: "handover" }).action, "none");
}

// ── 6. The patient's voice: Singapore first, the patient's gender where the name says it. ──
{
  const voices = [
    { name: "Microsoft Zira - English (United States)", lang: "en-US" },
    { name: "Google UK English Male", lang: "en-GB" },
    { name: "Microsoft Luna Online (Natural) - English (Singapore)", lang: "en-SG" },
    { name: "Microsoft Wayne Online (Natural) - English (Singapore)", lang: "en-SG" },
    { name: "Google 普通话", lang: "zh-CN" },
  ];
  assert.match(pickVoice(voices, "female", "middle").name, /Luna/);
  assert.match(pickVoice(voices, "male", "middle").name, /Wayne/);
  // No Singapore voice: British before American, and the wrong gender is used with its pitch moved.
  const noSg = voices.filter((v) => v.lang !== "en-SG");
  const f = pickVoice(noSg, "female", "middle");
  assert.match(f.name, /UK English Male/);
  assert.ok(f.pitch > 1, "a male voice for a woman is pitched up");
  assert.ok(pickVoice([voices[0]], "male", "senior").pitch < 1, "a female voice for a man is pitched down");
  // No English voice at all: the device's default speaks, asked for in en-SG.
  assert.deepStrictEqual(pickVoice([voices[4]], "female", "young"), { name: null, lang: "en-SG", rate: 1, pitch: 1 });
  assert.ok(pickVoice(voices, "male", "elderly").rate < pickVoice(voices, "male", "senior").rate, "an elderly patient speaks a little slower");
  assert.ok(pickVoice(voices, "male", "senior").rate < 1);
  assert.deepStrictEqual([...LISTEN_LANGS], ["en-SG", "en-GB", "en-US"]);
}

// ── 7. Timing that depends on no event a browser may not send. ──
{
  assert.ok(watchdogMs("Yes.") >= 2500, "even one word gets time to be said");
  assert.ok(watchdogMs("word ".repeat(200)) <= 20000, "and no sentence holds the floor for ever");
  assert.ok(watchdogMs("one two three four", 0.9) > watchdogMs("one two three four", 1), "a slower voice gets longer");
  assert.ok(silentSpeechMs("Yes.") >= 500 && silentSpeechMs("word ".repeat(200)) <= 12000);
  assert.strictEqual(MIN_TECHNIQUE, 12, "the typed station's own floor for a described technique");
  assert.ok(MAX_SILENT_WINDOWS >= 2);
}

// ── 8. The avatar's state: what a renderer is handed. ──
{
  assert.strictEqual(emotionOf("It is very painful, doctor."), "pained");
  assert.strictEqual(emotionOf("Am I going blind? I'm scared."), "worried");
  assert.strictEqual(emotionOf("I'm not sure, maybe last week."), "unsure");
  assert.strictEqual(emotionOf("Okay, thank you."), "relieved");
  assert.strictEqual(emotionOf("I am sixty four."), "calm");
  assert.strictEqual(emotionOf("I am sixty four.", "worried"), "worried", "a plain line keeps the feeling it was given");
  assert.deepStrictEqual(avatarOf("patient", "pained", true), { pose: "speaking", emotion: "pained", mouth: "talk", nod: false });
  assert.deepStrictEqual(avatarOf("thinking", "calm", false), { pose: "thinking", emotion: "calm", mouth: "rest", nod: false });
  assert.deepStrictEqual(avatarOf("you", "calm", true), { pose: "listening", emotion: "calm", mouth: "rest", nod: true });
  assert.strictEqual(avatarOf("you", "calm", false).nod, false, "the patient nods only while they hear you");
  for (const f of ["none", "hands", "examiner"]) assert.strictEqual(avatarOf(f, "calm", true).pose, "idle");
  // The mouth moves only while the patient has the floor.
  for (const f of ["none", "you", "thinking", "hands", "examiner"]) assert.strictEqual(avatarOf(f, "calm", false).mouth, "rest");
}

// ── 9. The drawn patient is the same person as the portrait on the typed station. ──
{
  assert.deepStrictEqual(
    (({ gender, band, skin, hair, style, moustache }) => ({ gender, band, skin, hair, style, moustache }))(lookOf("/patients/chinese_female_senior.webp", "Mdm Tan")),
    { gender: "female", band: "senior", skin: "light", hair: "grey", style: "bun", moustache: false });
  assert.strictEqual(lookOf("/patients/malay_female_middle.webp", "Mdm Siti").style, "scarf");
  const kumar = lookOf("/patients/indian_male_elderly.webp", "Mr Kumar");
  assert.deepStrictEqual([kumar.gender, kumar.skin, kumar.hair, kumar.moustache], ["male", "brown", "white", true]);
  assert.strictEqual(lookOf("/patients/child_girl.webp", "Mei").band, "child");
  assert.strictEqual(lookOf(undefined, "Someone").gender, "female", "no portrait still draws a patient");
  assert.strictEqual(lookOf("/patients/chinese_male_young.webp", "Mr Lim").top, lookOf("/patients/chinese_male_young.webp", "Mr Lim").top, "the same name wears the same top");
}

// ── 10. The caption plate always has someone's words on it. ──
{
  const base = { name: "Mdm Tan", spoken: "", interim: "", lastYou: "", card: null, listening: true, typing: false };
  const reply = { who: "patient", name: "Mdm Tan", line: "Since this morning." };
  // The patient speaking: their words, as they are said.
  assert.deepStrictEqual(plateOf({ ...base, floor: "patient", spoken: "Since this" }),
    { who: "patient", name: "Mdm Tan", line: "Since this", quiet: false, prev: "", dots: false });
  // Thinking: dots under their name, with what the student just said kept in view.
  const thinking = plateOf({ ...base, floor: "thinking", lastYou: "When did it start?" });
  assert.deepStrictEqual([thinking.who, thinking.dots, thinking.prev], ["patient", true, "You: When did it start?"]);
  // Your turn, nothing said yet: a prompt, and the patient's last reply still readable.
  const waiting = plateOf({ ...base, floor: "you", card: reply });
  assert.deepStrictEqual([waiting.who, waiting.quiet, waiting.prev], ["you", true, "Mdm Tan: Since this morning."]);
  // Your words as the browser hears them.
  const talking = plateOf({ ...base, floor: "you", interim: "do you wear", card: reply });
  assert.deepStrictEqual([talking.who, talking.line, talking.quiet, talking.prev], ["you", "do you wear", false, "Mdm Tan: Since this morning."]);
  // A result, a word from Iris or a notice is read at full size until the student speaks.
  const result = plateOf({ ...base, floor: "you", card: { who: "chart", name: "Result", line: "IOP: R 18, L 19" } });
  assert.deepStrictEqual([result.who, result.name, result.line, result.quiet], ["chart", "Result", "IOP: R 18, L 19", false]);
  // A reading keeps the plate when Iris has a word on the technique: her word sits above it.
  const graded = plateOf({ ...base, floor: "you", card: { who: "chart", name: "Result", line: "IOP: R 18, L 19", prev: "Iris: Partly there." } });
  assert.deepStrictEqual([graded.line, graded.prev], ["IOP: R 18, L 19", "Iris: Partly there."]);
  assert.strictEqual(plateOf({ ...base, floor: "hands" }).who, "iris");
  assert.match(plateOf({ ...base, floor: "examiner" }).line, /step by step/);
  assert.match(plateOf({ ...base, floor: "you", listening: false, typing: true }).line, /Type/);
  assert.match(plateOf({ ...base, floor: "you", listening: false }).line, /Tap the mic/);
  // No state leaves the plate empty except the patient's first word still to come.
  for (const floor of ["you", "hands", "examiner"]) assert.ok(plateOf({ ...base, floor }).line.length > 0, floor);
}

// ── 11. The transcript, as the clipboard shows it. ──
{
  const marks = { exam: "[Examination performed: ", grade: "[[GRADE]]" };
  const rows = saidRows([
    { role: "user", content: "Good morning, may I have your name?", channel: "patient" },
    { role: "assistant", content: "Tan Mei Ling.", channel: "patient", id: "p1" },
    { role: "user", content: "[Examination performed: Hand hygiene → performed]", channel: "eyebot" },
    { role: "user", content: "[Examination performed: Measure IOP → I align the patient and take three readings · Result: R 18, L 19]", channel: "eyebot" },
    { role: "assistant", content: `[[GRADE]]${JSON.stringify({ verdict: "partial", coaching: "Say how you clean the chin rest.", covered: [], missing: [], model_answer: "" })}`, channel: "eyebot" },
    { role: "assistant", content: "(I'm having trouble reaching the service right now.)", channel: "patient", id: "p2" },
    { role: "assistant", content: "[[GRADE]]{not json", channel: "eyebot" },
  ], "Mdm Tan", marks);
  assert.deepStrictEqual(rows.map((r) => r.who), ["you", "patient", "chart", "chart", "iris", "notice", "iris"]);
  assert.strictEqual(rows[1].id, "p1");
  assert.strictEqual(rows[2].text, "Hand hygiene");
  assert.strictEqual(rows[3].text, "Measure IOP: I align the patient and take three readings. Result: R 18, L 19");
  assert.strictEqual(rows[4].text, "Partly there. Say how you clean the chin rest.");
  assert.strictEqual(rows[5].text, "I'm having trouble reaching the service right now.", "a notice is the app's, never the patient's");
  assert.strictEqual(rows[5].name, "EyeBot");
  assert.strictEqual(rows[6].text, "Noted.", "a grade that cannot be read is still a row, not a crash");
  assert.strictEqual(new Set(rows.map((r) => r.id)).size, rows.length, "every row has its own key");
  assert.strictEqual(gradeLine("strong"), "Strong technique.");
  assert.strictEqual(gradeLine("something new", "Well done."), "Noted. Well done.");
}

// ── 11b. Type mode: the address says the mode, and the script reads in order. ──
// (docs/design-locks.md, the type-mode amendment, 2026-12-15.)
{
  assert.strictEqual(modeOf("?mode=type"), "type");
  assert.strictEqual(modeOf("?mode=talk"), "talk");
  assert.strictEqual(modeOf(""), "talk", "no mode in the address is a talked consult");
  assert.strictEqual(modeOf("?mode=TYPE"), "talk", "only the one spelling the room writes");
  assert.strictEqual(modeOf("?x=1&mode=type"), "type");

  // The floor in a typed consult never mentions a mic or listening.
  for (const f of ["you", "thinking", "patient", "hands", "examiner"]) {
    const line = floorLine(f, "Mdm Tan", false, "type");
    assert.ok(line.length > 0, `${f} has words when typed`);
    assert.doesNotMatch(line, /mic|listen|speaking|out loud/i, `${f}: nothing spoken in a typed consult`);
  }
  assert.strictEqual(floorLine("you", "Mdm Tan", false, "type"), "Your turn. Type to Mdm Tan.");
  assert.strictEqual(floorLine("examiner", "Mdm Tan", true, "type"), "Type to Iris how you do it.");
  assert.strictEqual(floorLine("you", "Mdm Tan", true), "Your turn. Listening…", "talk stays the default");

  const grade = { verdict: "partial", coaching: "Say how you clean the chin rest.", covered: ["Aligns the patient", " "], missing: ["Cleans the chin rest"], model_answer: "Clean, align, three readings." };
  const msgs = [
    { role: "user", content: "Good morning, may I have your name?", channel: "patient" },
    { role: "assistant", content: "Tan Mei Ling.", channel: "patient", id: "p1" },
    { role: "user", content: "[Examination performed: Hand hygiene → performed]", channel: "eyebot", id: "e1" },
    { role: "user", content: "[Examination performed: Measure IOP → I align the patient and take three readings · Result: R 18, L 19]", channel: "eyebot", id: "e2" },
    { role: "assistant", content: `[[GRADE]]${JSON.stringify(grade)}`, channel: "eyebot", id: "g1" },
    { role: "user", content: "[Examination performed: Check the referral → record checked]", channel: "eyebot", id: "e3" },
    { role: "user", content: "[Examination performed: Explain the drops → I tell her to wait five minutes between drops]", channel: "eyebot", id: "e4" },
  ];
  const script = scriptRows(msgs, "Mdm Tan");
  assert.deepStrictEqual(script.map((r) => [r.who, r.name]), [
    ["you", "You"], ["patient", "Mdm Tan"],
    ["chart", "You did"],
    ["you", "You, to Iris"], ["chart", "Reading"],
    ["iris", "Iris"],
    ["chart", "You did"],
    ["you", "You, to Iris"],
  ], "a technique is the student's own line, and its reading is the next");
  assert.strictEqual(script[2].text, "Hand hygiene");
  assert.strictEqual(script[3].text, "I align the patient and take three readings");
  assert.strictEqual(script[4].text, "Measure IOP: R 18, L 19");
  assert.strictEqual(script[6].text, "Check the referral: record checked");
  assert.strictEqual(script[7].text, "I tell her to wait five minutes between drops", "a technique with no reading is still the student's line");
  assert.strictEqual(new Set(script.map((r) => r.id)).size, script.length, "every script line has its own key");

  // Iris's grade travels whole, to the script's card and the clipboard alike.
  const g = script[5].grade;
  assert.ok(g, "the grade row carries the grade");
  assert.deepStrictEqual(g, { verdict: "partial", covered: ["Aligns the patient"], missing: ["Cleans the chin rest"], model: "Clean, align, three readings.", coaching: "Say how you clean the chin rest." }, "blank items are dropped");
  assert.deepStrictEqual(saidRows(msgs, "Mdm Tan")[4].grade, g, "the clipboard's row carries the same grade");
  assert.strictEqual(saidRows(msgs, "Mdm Tan")[4].text, "Partly there. Say how you clean the chin rest.", "its text is unchanged");
  assert.strictEqual(scriptRows([{ role: "assistant", content: "[[GRADE]]{nope", channel: "eyebot" }], "Mdm Tan")[0].grade, undefined, "an unreadable grade has no card");
  assert.strictEqual(verdictWords("strong"), "Strong technique");
  assert.strictEqual(verdictWords("whatever"), "Noted");

  // The report keeps every part of a grade, as the typed station's did.
  assert.strictEqual(exportText(script[5]),
    "Grade: Partly there · Covered: Aligns the patient · Still to include: Cleans the chin rest · Model answer: Clean, align, three readings. · Tip: Say how you clean the chin rest.");
  assert.strictEqual(exportText(script[0]), "Good morning, may I have your name?", "any other line is its text");
}

// ── 12. Copy that has to be true. ──
{
  const audio = AUDIO_LINES.join(" ");
  assert.match(audio, /browser/i, "says the browser does the listening");
  assert.match(audio, /never receives or stores your audio/i, "says EyeBot does not get the audio");
  for (const f of ["denied", "unsupported", "error"]) assert.match(faultLine(f), /type/i, `${f}: there is always a way to answer`);
  assert.match(faultLine("denied"), /allow the microphone/i, "and how to get the microphone back");
  // The half of a two-part step still owed is named by channel, never by content.
  assert.strictEqual(dualLine("none", "ask"), "");
  for (const half of ["record", "asked"]) for (const kind of ["ask", "identity"]) {
    const line = dualLine(half, kind);
    assert.ok(line.length > 0);
    assert.doesNotMatch(line, /allerg|contact lens|NRIC|date of birth|medication/i, "no step content in the hint");
  }
}

// ── 13. The route belongs to the game shell, and only that route. ──
{
  assert.deepStrictEqual(gameScreen("/cases/C001/talk"), { scene: "consult", screen: "talk" });
  assert.strictEqual(gameScreen("/cases/C001"), undefined, "the typed station's address is a redirect now, never a screen");
  assert.deepStrictEqual(gameScreen("/cases"), { scene: "waiting", screen: "cases" });
  assert.strictEqual(gameScreen("/cases/C001/talk/more"), undefined);
  assert.strictEqual(gameScreen("/cases//talk"), undefined);
  assert.deepStrictEqual(gameScreen("/homepage"), { scene: "lobby", screen: "home" });
  assert.deepStrictEqual(gameScreen("/chat"), { scene: "classroom", screen: "tutor" });
}

console.log("voice_consult_logic: all assertions passed");
