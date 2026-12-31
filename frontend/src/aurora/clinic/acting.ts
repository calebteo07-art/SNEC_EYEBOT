/* What the patient in the chair is doing, and what the room does with them.

   Pure rules, no React and no DOM. The drawn patient (Patient.tsx) is handed a pose, a
   feeling and whether the mouth is moving; the room (ClinicScene.tsx) is handed the one
   thing the student is doing with their hands. Nothing here makes a sound or a request. */

export type Emotion = "calm" | "worried" | "pained" | "unsure" | "relieved";
export type Pose = "idle" | "listening" | "thinking" | "speaking";
export interface AvatarState { pose: Pose; emotion: Emotion; mouth: "rest" | "talk"; nod: boolean }

const PAINED = /\b(pain|painful|hurts?|hurting|sore|sting|stings|stinging|burns?|burning|aches?|aching|throbbing|sharp|agony|ouch)\b/i;
const WILL_IT_HURT = /\b(will|would|does|is|going to|gonna)\b[^.!?]*\b(hurt|pain|painful|sting|burn)\b[^.!?]*\?/i;
const NO_PAIN = /\b(no|not|never|without|don'?t|doesn'?t|didn'?t|isn'?t)\b[^.,!?]{0,24}\b(pain|painful|hurt|hurts|sore|sting|stings|burn|ache)\b/gi;
const WORRIED = /\b(worried|worry|scared|afraid|anxious|nervous|frighten\w*|blind|serious|panic\w*|lose my (sight|vision)|going to be ok)/i;
const UNSURE = /\b(not sure|don'?t know|dunno|can'?t remember|cannot remember|maybe|i think so|what do you mean|pardon|sorry\?)/i;
const RELIEVED = /\b(thank you|thanks|okay|ok lah|alright|all right|no problem|that'?s good|better now|sure)\b/i;

/** The feeling a patient's line carries, from its own words. A short word list and not a
    model call: it runs on every line and must never cost a request. */
export function emotionOf(text: string, base: Emotion = "calm"): Emotion {
  // "Will it hurt?" is a worry, not a pain, and "no pain" is neither.
  if (WILL_IT_HURT.test(text)) return "worried";
  text = text.replace(NO_PAIN, " ");
  if (PAINED.test(text)) return "pained";
  if (WORRIED.test(text)) return "worried";
  if (UNSURE.test(text)) return "unsure";
  if (RELIEVED.test(text)) return "relieved";
  return base;
}

/** The app's own notices ("(I'm having trouble reaching the service right now.)") sit in the
    thread in brackets, as a stage direction would. Neither is the patient speaking. */
export function isNotice(text: string): boolean {
  return /^\s*\([^()]*\)\s*$/.test(text);
}

export interface Look {
  gender: "male" | "female";
  band: "child" | "young" | "middle" | "senior" | "elderly";
  skin: "light" | "tan" | "brown";
  hair: "black" | "grey" | "white";
  style: "crop" | "bob" | "long" | "bun" | "scarf" | "kid";
  moustache: boolean;
  /** Which of four tops they wear, steady for a given name. */
  top: 0 | 1 | 2 | 3;
}

/** Read from the archetype the server already assigned (it serves it as the face path), so
    the drawn patient and the portrait on the checklist card are the same person. */
export function lookOf(facePath: string | undefined, name: string): Look {
  const id = (facePath ?? "").split("/").pop()?.replace(/\.\w+$/, "") ?? "";
  const top = ([...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 4) as Look["top"];
  if (id.startsWith("child")) {
    const gender = id.endsWith("girl") ? "female" : "male";
    return { gender, band: "child", skin: "light", hair: "black", style: gender === "female" ? "bob" : "kid", moustache: false, top };
  }
  const [eth = "chinese", g = "female", b = "middle"] = id.split("_");
  const gender = g === "male" ? "male" : "female";
  const band: Look["band"] = b === "young" || b === "senior" || b === "elderly" ? b : "middle";
  const skin = eth === "indian" ? "brown" : eth === "malay" ? "tan" : "light";
  const hair = band === "elderly" ? "white" : band === "senior" ? "grey" : "black";
  let style: Look["style"] = "crop";
  if (gender === "female") {
    style = eth === "malay" ? "scarf" : band === "young" ? "long" : band === "middle" ? "bob" : "bun";
  }
  return { gender, band, skin, hair, style, moustache: gender === "male" && eth === "indian" && band !== "young", top };
}

/** How long the mouth moves for a line that is read, not heard: about a reader's pace, and
    never so long that a patient is still "talking" when the student has moved on. */
export function sayMs(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return words ? Math.min(9000, 700 + words * 210) : 0;
}

/* ── The room joins in. Each hands-on step the student performs moves one thing in the
   clinic, so a click in the EyeBot panel is seen to happen to somebody. ── */
export type Act = "wash" | "record" | "chart" | "machine" | "drops" | "colour" | "grid" | "tidy" | null;

/* The panel's own labels (_MANUAL_LABELS in tools/cases/examination_actions.py). A step that
   is not here moves nothing; clinic_acting_logic.mjs fails if one was forgotten. */
const STEPS: Record<Exclude<Act, null>, string[]> = {
  wash: ["Hand hygiene"],
  tidy: ["Wipe occluder", "Disinfect equipment", "Discard waste", "Care & maintenance"],
  drops: ["Prepare eye drops", "Instill drops"],
  chart: ["Pinhole test", "Test near VA", "Test distance VA", "Select occluder", "Test each eye"],
  machine: [
    "Measure IOP", "Anterior segment", "Fundus exam", "Position patient", "Align & focus",
    "Operate joystick", "Capture image", "Take readings", "Validate reading", "Select settings",
    "Operate machine", "Analyse cells", "Read PAM chart",
  ],
  colour: ["Colour vision"],
  grid: ["Amsler grid"],
  record: [
    "Print results", "Document results", "Check doctor's order", "Check allergy", "Give info sheet",
    "Score fall risk", "Select intervention", "Identify patient", "Enter patient data",
  ],
};
const ACTS = new Map(Object.entries(STEPS).flatMap(([act, labels]) => labels.map((l) => [l, act as Act])));

/** What the room does for a panel chip. */
export function actOf(label: string | null | undefined): Act {
  return ACTS.get(label ?? "") ?? null;
}
