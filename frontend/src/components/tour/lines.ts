/* Every word of the first-login tour (docs/design-locks.md, "Bring it into focus"). A clinician
 * reads these before students do, so they live here and nowhere else.
 *
 * Stop 4 never names the method. When to reach for the pinhole is a marked point in both
 * patients, so Iris asks what the student can find out and stops there. */

/** One real card, word for word from the distance vision deck (tools/flashcards/static_cards.py). */
export const CARD = {
  stem: "Vision improves with the pinhole. What does this suggest?",
  options: [
    "A detachment of the sensory retina",
    "A disease of the optic nerve",
    "A refractive cause for the blur",
    "A dense cataract clouding the lens",
  ],
  right: 2, // never first: the first answer opens with the focus ring on it
  why: "If the pinhole improves vision, the cause is likely refractive — correctable with glasses.",
} as const;

/** The two questions for the tutor, and what Iris asks back. Fixed text, never an AI call. */
export const PICKS = [
  { ask: "Why does a tiny hole help?", back: "Which rays still get through?" },
  { ask: "When do I use it?", back: "How well can they see without it?" },
] as const;

export const LINES = {
  tour: "The tour",
  skip: "Skip",
  next: "Next",
  below: "Scroll down to see it",
  names: ["Patients", "Flashcards", "Tutor", "Your turn"],
  patients: {
    say: "Too blurry to read? Drop in the pinhole.",
    done: "There it is! In Patients, you ask and test.",
    key: "Drop in the pinhole",
    stamp: "Sharper!",
    ring: "Pinhole",
  },
  flashcards: {
    say: "It got sharper. So what’s behind the blur?",
    right: "Yes! Every card tells you why, right away.",
    wrong: "Not quite, and that’s fine. Every card tells you why.",
    stamp: "Correct!",
    stampWrong: "Not quite",
    yours: "Your answer: ",
    answer: "Answer: ",
  },
  tutor: {
    say: "Still wondering? Pick one and ask me.",
    done: "I ask back, so you work it out.",
    board: "Why does it work?",
    you: "You",
    iris: "Iris",
    drawing: "A chalk drawing: light from the chart meets a card with a tiny hole. One ray goes through, to the back of the eye.",
  },
  first: "First your look, then today’s question.",
  deck: "Play a deck first",
  deckReplay: "Play a deck",
  ticket: "Now serving ",
} as const;

export type TurnId = "fatimah" | "koh" | "staff";

/** Stop 4. `caseId` is the patient who waits; staff have none. */
export const TURNS: Record<TurnId, {
  say: string; key: string; name: string; about: string; wait: string;
  /** The patient's own case and full name, which also picks their drawn face and clothes. */
  caseId?: string; patient?: string;
  sign?: string;
}> = {
  fatimah: {
    say: "She’s not seeing well. What can you find out?",
    key: "Call her in",
    name: "Mdm Fatimah, 47, tailor",
    about: "Blurry left eye for a few months",
    wait: "She’ll wait.",
    caseId: "case_psa_007_snellen_va_pinhole",
    patient: "Mdm Fatimah binte Yusof",
  },
  koh: {
    say: "He’s not seeing well. What can you find out?",
    key: "Call him in",
    name: "Mr Koh, 64, retired",
    about: "Blurry right eye, back again",
    wait: "He’ll wait.",
    caseId: "case_ot_015_pinhole_test_interpretation",
    patient: "Mr Koh Teck Huat",
  },
  staff: {
    say: "Your students are through here. See who needs you.",
    key: "Open the staff room",
    name: "Today’s board",
    about: "Who needs you, and why",
    wait: "It’ll wait.",
    sign: "Staff room",
  },
};

/** How a screen reader hears a stop. */
export const stopWords = (n: number, say: string): string => `Stop ${n + 1} of ${LINES.names.length}, ${LINES.names[n]}. ${say}`;
export const stopCount = (n: number): string => `${n + 1} of ${LINES.names.length}`;
export const backTo = (n: number): string => `Back to ${LINES.names[n]}`;
