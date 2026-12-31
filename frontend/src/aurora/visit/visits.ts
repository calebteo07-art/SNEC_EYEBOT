/* The 3-minute visit for a guest at the open house: who the patients are, their five steps,
   and the rules. Pure, no React and no DOM.

   Nothing clinical is new here. Each visit is five steps of a real station, in that
   station's own order (`step` is the number on SNEC's checklist, `outOf` how many it has),
   said in plain words; what a patient says and what is measured come from their case file.
   visit_logic.mjs holds this file to both. */
import { isNotice } from "../clinic/acting.ts";

export type Tool = "record" | "talk" | "rub" | "plates" | "machine" | "drops";

/** What lies on the desk, left to right. `does` is the station's own name for the step, which
    is what moves the room (acting.ts); talking moves nothing but the patient. */
export const TOOLS: Record<Tool, { label: string; does: string | null }> = {
  record: { label: "Record", does: "Identify patient" },
  talk: { label: "Talk", does: null },
  rub: { label: "Hand rub", does: "Hand hygiene" },
  plates: { label: "Colour plates", does: "Colour vision" },
  machine: { label: "Puff machine", does: "Measure IOP" },
  drops: { label: "Eye drops", does: "Instill drops" },
};
export const DESK = Object.keys(TOOLS) as Tool[];

export interface Step {
  step: number;
  tool: Tool;
  cue: string;
  /** How the finished step reads on their file. */
  done: string;
  /** Their answer, used whenever the live patient can't give one. */
  says: string;
  /** Talking only: a line the guest can borrow, and what counts as having said it. */
  line?: string;
  hears?: RegExp;
  result?: string;
  /** Their glasses go on (true) or come off (false) here. */
  glasses?: boolean;
  /** They look up from this step on. */
  up?: boolean;
}

export interface Visit {
  caseId: string;
  /** What the guest reads, and the name in the case file, which is also who they are drawn as. */
  name: string;
  patient: string;
  age: number;
  face: string;
  test: string;
  why: string;
  opens: string;
  note: string;
  outOf: number;
  glasses?: boolean;
  steps: Step[];
}

const GLASSES = /glass|spec|contact|lens/i;

export const VISITS: Visit[] = [
  {
    caseId: "case_oa_012_ishihara_colour_vision",
    name: "Nigel", patient: "Master Nigel Lim Jun Wei", age: 16, face: "/patients/chinese_male_young.webp",
    test: "Colour vision test", why: "Needs it for his polytechnic course",
    opens: "Hi. I need this test for my polytechnic course.",
    note: "The doctor decides what his result means.",
    outOf: 13, glasses: false,
    steps: [
      { step: 1, tool: "rub", cue: "Clean your hands first.", done: "Cleaned your hands", says: "Is this the one with all the dots?" },
      { step: 1, tool: "record", cue: "Check his name and birthday.", done: "Checked who he is", says: "Nigel Lim. 18 April 2010." },
      { step: 2, tool: "talk", cue: "Ask if he wears glasses.", done: "Asked about his glasses", says: "Yes, they're in my bag. I'll put them on.",
        line: "Do you wear glasses?", hears: GLASSES, glasses: true },
      { step: 8, tool: "plates", cue: "Show him the colour plates.", done: "Showed him the plates", says: "Easy. Easy. This one, I'm not sure.", result: "He read 9 of the 10 plates." },
      { step: 12, tool: "record", cue: "Write it down: 9 of the 10 plates.", done: "Wrote down his result", says: "Thanks! So the doctor will tell me?" },
    ],
  },
  {
    caseId: "case_oa_034_nct_technique_basics",
    name: "Mdm Ong", patient: "Mdm Ong Siew Hong", age: 50, face: "/patients/chinese_female_middle.webp",
    test: "Eye pressure test", why: "Scared of the puff of air",
    opens: "I'm scared of the air puff. Will it be painful?",
    note: "The doctor checks her reading.",
    outOf: 24, glasses: true,
    steps: [
      { step: 3, tool: "record", cue: "Check her name and birthday.", done: "Checked who she is", says: "Ong Siew Hong. 22 April 1976." },
      { step: 4, tool: "talk", cue: "She's scared. Tell her about the puff of air.", done: "Told her about the puff of air", says: "Oh, just a puff of air? Okay.",
        line: "It's a quick puff of air. It won't hurt.", hears: /\b(air|puffs?|quick(ly)?|fast|pain\w*|hurts?|scared?|afraid|worr\w+|relax|nervous)\b/i },
      { step: 5, tool: "rub", cue: "Clean your hands.", done: "Cleaned your hands", says: "Okay, I'm ready." },
      { step: 7, tool: "talk", cue: "Ask her to take off her glasses.", done: "Asked her to take off her glasses", says: "Okay, they're off.",
        line: "Please take off your glasses for me.", hears: GLASSES, glasses: false },
      { step: 16, tool: "machine", cue: "Measure her eye pressure.", done: "Measured her eye pressure", says: "Oh! That was it? Thank you.", result: "Right 15, left\u00a016\u00a0mmHg." },
    ],
  },
  {
    caseId: "case_oa_025_eye_drop_instillation_postop_antibiotic",
    name: "Mdm Chua", patient: "Mdm Chua Mei Ling", age: 66, face: "/patients/chinese_female_senior.webp",
    test: "Eye drops", why: "Just had her cataract operation",
    opens: "I just had my cataract operation. I don't know how to put my drops.",
    note: "Her daughter will help with the drops at home.",
    outOf: 16,
    steps: [
      { step: 3, tool: "record", cue: "Check her name and birthday.", done: "Checked who she is", says: "Chua Mei Ling. 12 June 1960." },
      { step: 6, tool: "talk", cue: "Ask if she has any allergies.", done: "Asked about allergies", says: "No, no allergies.",
        line: "Are you allergic to any eye drops?", hears: /allerg/i },
      { step: 9, tool: "rub", cue: "Clean your hands.", done: "Cleaned your hands", says: "My daughter will help me at home." },
      { step: 11, tool: "talk", cue: "Ask her to look up and not blink.", done: "Asked her to look up", says: "Okay, I'm looking up.",
        line: "Look up for me, and try not to blink.", hears: /\blook(ing)?\b.*\b(up|upwards?|ceiling)\b|\bceiling\b|\bblink/i, up: true },
      { step: 12, tool: "drops", cue: "Pull her lower lid down. One drop, right eye.", done: "Put in one drop", says: "Oh, so quick. Thank you!" },
    ],
  },
];

/** For small talk, when the live patient can't answer it. */
export const MEANWHILE = "Okay. What do we do next?";

/** Did the guest say what this step asks for? Decided here, on the laptop, so a visit can't
    stall on the network, and a guest never waits to be told they were right. */
export function hears(step: Step, text: string): boolean {
  return !!step.hears && step.hears.test(text);
}

/** What to say when they pick up something else, or null when it was right. Talking is always
    allowed: a guest who just wants to chat with the patient is doing the best part of it. */
export function nudgeFor(visit: Visit, at: number, tool: Tool): string | null {
  if (tool === "talk" || visit.steps[at].tool === tool) return null;
  if (visit.steps.slice(at + 1).some((s) => s.tool === tool)) return "Not yet. That comes later.";
  if (visit.steps.slice(0, at).some((s) => s.tool === tool)) return "You've done that one.";
  return "That's for a different test.";
}

/* tools/api/routers/cases.py sends this line itself when it stops a message. */
const STOPPED = "Please keep the conversation focused on this clinical case.";

/** The live patient's line, or null when what came back isn't one: the app's own notices, the
    canned text of a laptop with no key, or an essay. The visit then uses the written answer. */
export function spoken(text: string): string | null {
  const t = text.trim().replace(/^"(.*)"$/s, "$1");
  if (!t || t.length > 260 || isNotice(t) || t.startsWith("[") || t === STOPPED || /^[A-Z]{4,}:/.test(t)) return null;
  return t;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Steps done right the first time, from the step number of every slip. */
export function stepsRight(slips: number[]): number {
  return 5 - new Set(slips).size;
}
