/* The rules of a voice consult that need no browser (docs/design-locks.md, "Patients, the
 * voice consult", locked 2026-12-15). Pure: no React, no DOM, no speech API. The screen and
 * the engine ask these; frontend/tests/voice_consult_logic.mjs pins them.
 *
 * What lives here is everything a spoken turn adds to the typed station: how a streamed reply
 * becomes sentences a voice can say, what the grader's transcript keeps when the student cuts
 * in, how the patient's own voice is kept out of the student's mouth, who has the floor, and
 * which voice a patient gets. The station's own rules (the gate, the mask, dual steps, the
 * skip valve) are reused from aurora/lib untouched. */

/* ── The station's shapes and transcript markers. They lived in the typed station's
   ActionPalette and StationChecklist; the room is the only station now (type mode,
   locked 2026-12-15), so they live with its rules. ── */

/** A logged hands step: `${EXAM_PREFIX}${label} → ${how} · Result: ${reading}]`. */
export const EXAM_PREFIX = "[Examination performed: ";
/** Iris's grade of a technique. The JSON follows with no closing bracket (JSON may hold "]"). */
export const GRADE_PREFIX = "[[GRADE]]";

export interface ActionGrade {
  verdict: "strong" | "partial" | "developing" | string;
  covered: string[];
  missing: string[];
  model_answer: string;
  coaching: string;
}

export interface ExamAction {
  key: string;
  label: string;
  reveal_text: string;
  satisfies_steps: number[];
  mode: "do" | "say";
  prompt_text: string;
  phase: number;
  critical: boolean;
  step_number: number;
  kind: "manual" | "verbal";
  /** A hands step with no technique to assess: it ticks on one press. */
  quick?: boolean;
  /** Two-part steps: the key is only the record half, the patient owes the rest. */
  also_ask_steps?: number[];
  /** Which half the patient owes: "ask" | "identity" (aurora/lib/dualStep). */
  dual_kind?: string;
}

export interface StationStep { step_number: number; action: string; critical: boolean; category: string; notes: string | null }
export interface StationPhase { phase: number; name: string; steps: StationStep[] }

/* ── Talk or type: one room, two ways to take the history. ── */

export type Mode = "talk" | "type";

/** Where the waiting room remembers the last choice, and the room records a switch. */
export const MODE_KEY = "eyebot_consult_mode";

/** The address is the truth: `?mode=type` is a typed consult, anything else is talked. */
export function modeOf(search: string): Mode {
  return new URLSearchParams(search).get("mode") === "type" ? "type" : "talk";
}

/** Whose turn the consult is in. `yours` covers both an open and a muted microphone. */
export type Phase = "before" | "yours" | "thinking" | "speaking" | "handover" | "graded";

/** Who the student is addressing: the patient, or Iris when a technique is being described. */
export type Target = "patient" | "examiner";

/** Who has the floor, for the one status every state must show (acceptance criterion 1). */
export type Floor = "none" | "you" | "thinking" | "patient" | "hands" | "examiner";

export function floorOf(phase: Phase, target: Target, handsOnly: boolean): Floor {
  if (phase === "thinking") return "thinking";
  if (phase === "speaking") return "patient";
  if (phase !== "yours") return "none";
  if (target === "examiner") return "examiner";
  return handsOnly ? "hands" : "you";
}

/** The floor in words. `name` is the patient's; the line never names a clinical step. */
export function floorLine(floor: Floor, name: string, listening: boolean, mode: Mode = "talk"): string {
  const typed = mode === "type";
  switch (floor) {
    case "you": return typed ? `Your turn. Type to ${name}.` : listening ? "Your turn. Listening…" : "Your turn. The mic is off.";
    case "thinking": return `${name} is thinking…`;
    case "patient": return typed ? `${name} is answering…` : `${name} is speaking`;
    case "hands": return "Your hands. Do this step.";
    case "examiner": return typed ? "Type to Iris how you do it." : listening ? "Tell Iris how you do it. Listening…" : "Tell Iris how you do it.";
    default: return "";
  }
}

export type MicAction = "listen" | "mute" | "cut-in" | "none";

/** What the mic key says and does. One key, read from the state, never from a guess. */
export function micKey(o: {
  phase: Phase; canListen: boolean; micOn: boolean; listening: boolean; handsOnly: boolean; target: Target;
  /** The recogniser was refused or failed: the key now retries it. */
  fault?: boolean;
}): { label: string; action: MicAction; busy: boolean } {
  if (o.phase === "thinking") return { label: "Thinking", action: "none", busy: true };
  if (o.phase === "speaking") return { label: "Cut in", action: "cut-in", busy: false };
  if (o.phase !== "yours") return { label: "Talk", action: "none", busy: false };
  if (o.handsOnly && o.target === "patient") return { label: "Hands first", action: "none", busy: false };
  if (!o.canListen) return { label: "Type below", action: "none", busy: false };
  if (o.fault) return { label: "Try the mic", action: "listen", busy: false };
  if (o.micOn && o.listening) return { label: "Listening", action: "mute", busy: false };
  return { label: "Tap to talk", action: "listen", busy: false };
}

/* ── The caption plate: whose words are on it. ── */

export type PlateWho = "you" | "patient" | "iris" | "chart" | "notice";

/** The last thing that happened that was not the student talking: the patient's reply, a
    result, a word from Iris, or a notice from the app. */
export interface Card {
  who: Exclude<PlateWho, "you">;
  name: string;
  line: string;
  /** A second voice on the same card, shown above it: Iris's word on a technique, over its reading. */
  prev?: string;
  /** A prompt or a notice that no message carries. In type mode the transcript shows every
      message, so only these lines need a place of their own: the note above the field. */
  note?: boolean;
}

export interface Plate {
  who: PlateWho;
  name: string;
  line: string;
  /** The line is a prompt, not something anyone said. */
  quiet: boolean;
  /** The line before this one, kept in view so a reply is never lost the moment it ends. */
  prev: string;
  dots: boolean;
}

/** What the caption plate shows. Someone's words are on it in every state: the patient's as
    they are spoken, the student's as the browser hears them, and between the two the last
    thing said stays up. */
export function plateOf(o: {
  floor: Floor; name: string; spoken: string; interim: string; lastYou: string;
  card: Card | null; listening: boolean; typing: boolean;
}): Plate {
  const quote = o.card ? `${o.card.name}: ${o.card.line}` : "";
  if (o.floor === "patient") return { who: "patient", name: o.name, line: o.spoken, quiet: false, prev: "", dots: false };
  if (o.floor === "thinking") {
    return { who: "patient", name: o.name, line: "", quiet: false, prev: o.lastYou ? `You: ${o.lastYou}` : "", dots: true };
  }
  if (o.interim) return { who: "you", name: "You", line: o.interim, quiet: false, prev: quote, dots: false };
  // A result, a word from Iris or a notice is read at full size until the student speaks.
  if (o.card && o.card.who !== "patient") {
    return { who: o.card.who, name: o.card.name, line: o.card.line, quiet: false, prev: o.card.prev ?? "", dots: false };
  }
  if (o.floor === "hands") {
    return { who: "iris", name: "Iris", line: "This step is done with your hands, not your words.", quiet: false, prev: quote, dots: false };
  }
  const line = o.floor === "examiner"
    ? (o.listening ? "Say how you do it, step by step." : "Tap the mic, or type how you do it.")
    : o.listening ? `Say it out loud to ${o.name}.`
    : o.typing ? "Type what you would say, then send."
    : `Tap the mic and talk to ${o.name}.`;
  return { who: "you", name: "You", line, quiet: true, prev: quote, dots: false };
}

/* ── The transcript, as the clipboard's second page and type mode's script show it. ── */

/** Iris's grade of a technique, whole: the verdict, what was covered and missed, her model answer. */
export interface Grade { verdict: string; covered: string[]; missing: string[]; model: string; coaching: string }

export interface SaidRow { id: string; who: PlateWho; name: string; text: string; grade?: Grade }

type Msg = { role: "user" | "assistant"; content: string; channel: "patient" | "eyebot"; id?: string };
type Marks = { exam: string; grade: string };
const MARKS: Marks = { exam: EXAM_PREFIX, grade: GRADE_PREFIX };

const GRADE_WORDS: Record<string, string> = {
  strong: "Strong technique.", partial: "Partly there.", developing: "Keep working on this one.",
};

/** What Iris says of a graded technique: the verdict in words, then her one line of coaching. */
export function gradeLine(verdict: string, coaching = ""): string {
  return [GRADE_WORDS[verdict] ?? "Noted.", coaching.trim()].filter(Boolean).join(" ");
}

/** The verdict alone, as the grade card's heading. */
export function verdictWords(verdict: string): string {
  return (GRADE_WORDS[verdict] ?? "Noted.").replace(/[.]$/, "");
}

const strings = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.trim()) : [];

/** A grade message's JSON, or null when it does not parse. */
function gradeOf(json: string): Grade | null {
  try {
    const g = JSON.parse(json) as Partial<ActionGrade> | null;
    if (!g || typeof g !== "object") return null;
    return {
      verdict: typeof g.verdict === "string" ? g.verdict : "",
      covered: strings(g.covered),
      missing: strings(g.missing),
      model: typeof g.model_answer === "string" ? g.model_answer.trim() : "",
      coaching: typeof g.coaching === "string" ? g.coaching.trim() : "",
    };
  } catch {
    return null;
  }
}

/** A logged hands step, taken apart: which step, how the student said they did it, the reading. */
function examOf(content: string, prefix: string): { label: string; how: string; result: string } {
  const inner = content.slice(prefix.length, -1);
  const [label, body = ""] = inner.split(" → ");
  const [how, result = ""] = body.split(" · Result: ");
  return { label, how, result };
}
const toldIris = (how: string) => !!how && how !== "performed" && how !== "record checked";

function rowOf(m: Msg, i: number, name: string, marks: Marks): SaidRow {
  const id = m.id ?? `m${i}`;
  if (m.channel === "patient") {
    if (m.role === "user") return { id, who: "you", name: "You", text: m.content };
    if (isServiceNotice(m.content)) return { id, who: "notice", name: "EyeBot", text: m.content.trim().slice(1, -1) };
    return { id, who: "patient", name, text: m.content };
  }
  if (m.role === "user" && m.content.startsWith(marks.exam)) {
    const { label, how, result } = examOf(m.content, marks.exam);
    const said = toldIris(how) ? `: ${how}` : "";
    return { id, who: "chart", name: "You did", text: `${label}${said}${result ? `. Result: ${result}` : ""}` };
  }
  if (m.role === "assistant" && m.content.startsWith(marks.grade)) {
    const g = gradeOf(m.content.slice(marks.grade.length));
    return g
      ? { id, who: "iris", name: "Iris", text: gradeLine(g.verdict, g.coaching), grade: g }
      : { id, who: "iris", name: "Iris", text: "Noted." };
  }
  return { id, who: m.role === "user" ? "chart" : "iris", name: m.role === "user" ? "You did" : "Iris", text: m.content };
}

/** Every message as one readable row, for the clipboard's "Said so far". A graded technique
    carries Iris's whole grade, so the clipboard can show what was covered and missed too. */
export function saidRows(messages: readonly Msg[], name: string, marks: Marks = MARKS): SaidRow[] {
  return messages.map((m, i) => rowOf(m, i, name, marks));
}

/** Type mode's script: the same messages, each line named as the room says it. A technique
    is "You, to Iris" and its reading is its own line, so the script reads in the order things
    happened. */
export function scriptRows(messages: readonly Msg[], name: string): SaidRow[] {
  const rows: SaidRow[] = [];
  messages.forEach((m, i) => {
    if (!(m.channel === "eyebot" && m.role === "user" && m.content.startsWith(EXAM_PREFIX))) {
      rows.push(rowOf(m, i, name, MARKS));
      return;
    }
    const id = m.id ?? `m${i}`;
    const { label, how, result } = examOf(m.content, EXAM_PREFIX);
    const told = toldIris(how);
    if (told) rows.push({ id: `${id}-to`, who: "you", name: "You, to Iris", text: how });
    if (result) rows.push({ id: `${id}-reading`, who: "chart", name: "Reading", text: `${label}: ${result}` });
    else if (!told) rows.push({ id, who: "chart", name: "You did", text: how === "record checked" ? `${label}: record checked` : label });
  });
  return rows;
}

/** A row as the downloadable report writes it: a grade keeps every part (the typed
    station's report did, and the room's must not drop them). */
export function exportText(row: SaidRow): string {
  const g = row.grade;
  if (!g) return row.text;
  const parts = [`Grade: ${verdictWords(g.verdict)}`];
  if (g.covered.length) parts.push(`Covered: ${g.covered.join("; ")}`);
  if (g.missing.length) parts.push(`Still to include: ${g.missing.join("; ")}`);
  if (g.model) parts.push(`Model answer: ${g.model}`);
  if (g.coaching) parts.push(`Tip: ${g.coaching}`);
  return parts.join(" · ");
}

/* ── A streamed reply becomes sentences. ──
   Each sentence is its own utterance: Chrome's network voices stop after about fourteen
   seconds of one utterance, and a sentence is also the unit a cut-in keeps or drops. */

/* A sentence ends at its stop only when a space or the end follows, so "6.5" stays whole. */
const BREAK = /[.!?…]+["'”’)\]]*(?:\s+|$)/g;

/** Split what has arrived into finished sentences and the unfinished rest. `flush` is the
    end of the stream, when the rest is a sentence whether or not it has its full stop. */
export function takeSentences(buffer: string, flush: boolean): { ready: string[]; rest: string } {
  const ready: string[] = [];
  let used = 0;
  for (const m of buffer.matchAll(BREAK)) {
    const end = (m.index ?? 0) + m[0].length;
    // A stop at the very end of what has arrived may still grow ("3." then "5 mm").
    if (!flush && end === buffer.length && !/\s$/.test(m[0])) break;
    const s = buffer.slice(used, end).trim();
    if (s) ready.push(s);
    used = end;
  }
  let rest = buffer.slice(used);
  if (flush && rest.trim()) { ready.push(rest.trim()); rest = ""; }
  return { ready, rest };
}

/** What a voice should say of a line: no stage directions, no markdown, no emoji. Empty
    when nothing sayable is left, so the caller shows the caption and moves on. */
export function speakable(text: string): string {
  return text
    .replace(/\*\*|__/g, "") // bold keeps its word; a single star is a stage direction
    .replace(/\([^)]*\)|\[[^\]]*\]|\*[^*]*\*/g, " ")
    .replace(/[*_#`~>]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .replace(/ ([,.!?;:])/g, "$1") // what was cut out must not leave a stop standing alone
    .trim();
}

/** The server's own "could not answer" lines arrive in the reply stream wrapped in
    brackets. They are a notice from the app, and must never be said in the patient's voice
    or read to the examiner as something the patient said aloud. */
export function isServiceNotice(text: string): boolean {
  const t = text.trim();
  return t.startsWith("(") && t.endsWith(")");
}

/** What the transcript keeps of a reply the student cut into: the sentences the patient
    had started, and a mark that the rest was never said. The grader reads what was said. */
export function heardSoFar(sentences: readonly string[], started: number): string {
  const said = sentences.slice(0, Math.max(0, started)).join(" ").trim();
  if (!said) return "(interrupted before answering)";
  return started < sentences.length ? `${said} (interrupted)` : said;
}

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);

/** Is this "heard" line really the patient's own voice coming back through the mic?
    Half-duplex is the main guard (the recogniser is off while the voice is on); this is the
    second one, for the tail of a sentence still in the air when the mic reopens. A short
    honest answer ("yes", "okay") is never treated as an echo. */
export function isEcho(heard: string, spoken: string): boolean {
  const h = words(heard);
  const s = new Set(words(spoken));
  if (h.length < 3 || s.size === 0) return false;
  const hits = h.filter((w) => s.has(w)).length;
  return hits / h.length >= 0.8;
}

/** An echo can only be the tail of the patient's own sentence, so it is looked for only this
    long after they stop. Later than that, the same words are the student saying them back to
    check them, which is good history-taking and has to be heard. */
export const ECHO_WINDOW_MS = 2500;

/** Recognition locales, most wanted first. The browser may refuse a tag; the speech layer
    then moves down this list. Whether en-SG hears Singaporean speech better is unverified. */
export const LISTEN_LANGS = ["en-SG", "en-GB", "en-US"] as const;

/** A technique said to Iris must be at least this long, the typed station's own floor. */
export const MIN_TECHNIQUE = 12;

/** Silent listening windows in a row before the mic pauses itself, so a consult left alone
    does not listen for ever. */
export const MAX_SILENT_WINDOWS = 3;

/* ── The patient's voice. ── */

export interface VoiceInfo { name: string; lang: string; local?: boolean }
export interface VoiceChoice { name: string | null; lang: string; rate: number; pitch: number }
export type Gender = "male" | "female";
export type Band = "child" | "young" | "middle" | "senior" | "elderly";

const FEMALE = /female|woman|luna|zira|susan|hazel|libby|sonia|samantha|karen|moira|tessa|serena|aria|jenny|catherine|heather|maisie|natasha|fiona|kate/i;
const MALE = /\bmale|\bman\b|wayne|david|mark|george|ryan|daniel|thomas|\bguy\b|james|richard|alex|fred|oliver|aaron|gordon|william|arthur/i;

function voiceGender(name: string): Gender | null {
  if (FEMALE.test(name)) return "female";
  if (MALE.test(name)) return "male";
  return null;
}

function langRank(lang: string): number {
  const l = lang.replace("_", "-").toLowerCase();
  if (l === "en-sg") return 3;
  if (l === "en-gb") return 2;
  return l.startsWith("en") ? 1 : 0;
}

/** Pick a voice for a patient from what the device offers: Singapore English first, then
    British, then any English; the patient's gender where the voice's name says it. A voice of
    the other gender is still used (better than silence) with its pitch moved toward the
    patient's. No English voice at all returns `name: null`: the device's default speaks. */
export function pickVoice(voices: readonly VoiceInfo[], gender: Gender, band: Band): VoiceChoice {
  let best: VoiceInfo | null = null;
  let bestScore = 0;
  let bestGender: Gender | null = null;
  for (const v of voices) {
    const rank = langRank(v.lang);
    if (rank === 0) continue;
    const g = voiceGender(v.name);
    const score = rank * 10 + (g === gender ? 2 : g === null ? 1 : 0);
    if (score > bestScore) { best = v; bestScore = score; bestGender = g; }
  }
  const rate = band === "elderly" ? 0.9 : band === "senior" ? 0.95 : band === "child" ? 1.05 : 1;
  let pitch = band === "child" ? 1.35 : 1;
  if (best && bestGender && bestGender !== gender && band !== "child") pitch = gender === "male" ? 0.75 : 1.25;
  return { name: best?.name ?? null, lang: best?.lang ?? "en-SG", rate, pitch };
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** How long a sentence may hold the floor before the watchdog takes it back. Browsers can
    lose an utterance's `end` (after a cancel on Safari, on Chrome's long-text fault), and a
    patient who never stops "speaking" would lock the student out of their own consult. */
export function watchdogMs(text: string, rate = 1): number {
  return Math.min(20000, Math.round(2500 + (wordCount(text) * 600) / Math.max(0.5, rate)));
}

/** How long the mouth moves for a line on a device with no voice at all. */
export function silentSpeechMs(text: string): number {
  return Math.min(12000, 500 + wordCount(text) * 330);
}

/* ── The avatar's state. A renderer (drawn in code today, a prerendered clip tomorrow) is
   handed exactly this and nothing else. ── */

export type Emotion = "calm" | "worried" | "pained" | "unsure" | "relieved";
export type Pose = "idle" | "listening" | "thinking" | "speaking";
export interface AvatarState { pose: Pose; emotion: Emotion; mouth: "rest" | "talk"; nod: boolean }

const PAINED = /\b(pain|painful|hurts?|hurting|sore|sting|stings|stinging|burns?|burning|aches?|aching|throbbing|sharp|agony|ouch)\b/i;
const WORRIED = /\b(worried|worry|scared|afraid|anxious|nervous|frighten\w*|blind|serious|panic\w*|lose my (sight|vision)|going to be ok)/i;
const UNSURE = /\b(not sure|don'?t know|dunno|can'?t remember|cannot remember|maybe|i think so|what do you mean|pardon|sorry\?)/i;
const RELIEVED = /\b(thank you|thanks|okay|ok lah|alright|all right|no problem|that'?s good|better now|sure)\b/i;

/** The feeling a patient line carries, from its own words. Deliberately a short word list
    and not a model call: it runs on every line and must never cost a request. */
export function emotionOf(text: string, base: Emotion = "calm"): Emotion {
  if (PAINED.test(text)) return "pained";
  if (WORRIED.test(text)) return "worried";
  if (UNSURE.test(text)) return "unsure";
  if (RELIEVED.test(text)) return "relieved";
  return base;
}

export function avatarOf(floor: Floor, emotion: Emotion, hearing: boolean): AvatarState {
  if (floor === "patient") return { pose: "speaking", emotion, mouth: "talk", nod: false };
  if (floor === "thinking") return { pose: "thinking", emotion, mouth: "rest", nod: false };
  if (floor === "you") return { pose: "listening", emotion, mouth: "rest", nod: hearing };
  return { pose: "idle", emotion, mouth: "rest", nod: false };
}

/* ── What the patient looks like. Read from the archetype the server already assigned
   (tools/patients/archetypes.py serves it as the face path), so the drawn patient and the
   portrait on the typed station are the same person. ── */

export interface Look {
  gender: Gender;
  band: Band;
  skin: "light" | "tan" | "brown";
  hair: "black" | "grey" | "white";
  style: "crop" | "bob" | "long" | "bun" | "scarf" | "kid";
  moustache: boolean;
  /** Which of four tops they wear, steady for a given name. */
  top: 0 | 1 | 2 | 3;
}

export function lookOf(facePath: string | undefined, name: string): Look {
  const id = (facePath ?? "").split("/").pop()?.replace(/\.\w+$/, "") ?? "";
  const top = ([...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 4) as Look["top"];
  if (id.startsWith("child")) {
    const gender: Gender = id.endsWith("girl") ? "female" : "male";
    return { gender, band: "child", skin: "light", hair: "black", style: gender === "female" ? "bob" : "kid", moustache: false, top };
  }
  const [eth = "chinese", g = "female", b = "middle"] = id.split("_");
  const gender: Gender = g === "male" ? "male" : "female";
  const band: Band = b === "young" || b === "senior" || b === "elderly" ? b : "middle";
  const skin = eth === "indian" ? "brown" : eth === "malay" ? "tan" : "light";
  const hair = band === "elderly" ? "white" : band === "senior" ? "grey" : "black";
  let style: Look["style"] = "crop";
  if (gender === "female") {
    style = eth === "malay" ? "scarf" : band === "young" ? "long" : band === "middle" ? "bob" : "bun";
  }
  return { gender, band, skin, hair, style, moustache: gender === "male" && eth === "indian" && band !== "young", top };
}

/* ── Copy that belongs beside the rule it explains. ── */

export type ListenFault = "denied" | "unsupported" | "error";

/** Why the consult is typed, and how to get the microphone back. Plain words. */
export function faultLine(fault: ListenFault): string {
  if (fault === "denied") {
    return "The microphone is blocked, so type to the patient instead. To talk, allow the microphone for this site in your browser's address bar, then press the mic.";
  }
  if (fault === "unsupported") {
    return "This browser cannot turn speech into text, so type to the patient. They still answer out loud. Chrome, Edge and Safari can listen.";
  }
  return "Your browser's speech service did not answer, so type this turn. Press the mic to try talking again.";
}

/** The half of a two-part step that is still owed, named by channel and never by content
    (the station's anti-spoiler rule). The typed station's line says "EyeBot"; here the
    panel half is a key beside Iris. */
export function dualLine(half: "none" | "record" | "asked", kind: "ask" | "identity"): string {
  if (half === "record") {
    return kind === "identity" ? "Done here. Now confirm the patient's identity out loud." : "Record checked. Now ask the patient.";
  }
  if (half === "asked") {
    return kind === "identity" ? "Identity confirmed. Now press the step's key." : "Patient asked. Now press the step's key to check the record.";
  }
  return "";
}

/** Where the audio goes, said before the microphone is ever opened. */
export const AUDIO_LINES = [
  "Your browser turns your voice into text. Most browsers send the audio to the company that makes them to do that.",
  "EyeBot never receives or stores your audio: it gets only the words, the same as if you typed them.",
  "The patient's voice is made by your browser too.",
] as const;
