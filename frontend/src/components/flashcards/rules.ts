/* The flashcards rules: what a card is, what it pays and when a pick is right. Moved from the
   old screen (aurora/components/flashcards/types.ts) with every number untouched; the stage
   reads them and decides nothing. Dependency-free, so the logic harness runs it in Node. */
export type Difficulty = "easy" | "medium" | "hard";
export type QType = "single" | "multi";

/** Hard cap on a typed reasoning answer — keeps it concise and bounds grader tokens. */
export const MAX_REASON_CHARS = 300;

/** Per-card base points, scaled by difficulty — harder cards are worth more (the deck's
 *  tier is chosen at setup; a mixed deck scores each card by its own difficulty). Tuned so
 *  a perfect deck lands BELOW a same-tier OSCE station's reward: OSCE (a long, graded
 *  clinical encounter) stays the premium earner. Blank/free-text falls back to the medium base. */
export const CARD_BASE: Record<Difficulty, number> = { easy: 4, medium: 6, hard: 8 };
export function cardBase(difficulty: Difficulty | ""): number {
  return CARD_BASE[difficulty as Difficulty] ?? CARD_BASE.medium;
}

/** Consolation for an honest miss — small and encouraging; a wrong answer NEVER deducts. */
export const XP_ATTEMPT = 2;

/** Consecutive-correct streak → points multiplier. The multiplier applies to the
 *  card that ACHIEVES the streak (your 2nd-in-a-row correct earns ×2 on itself).
 *  Tiers: ×1 (0–1), ×2 (2–4), ×3 (5+, capped) — one source for the orchestrator's
 *  award and the card's points display so they never disagree. */
export function comboMultiplier(combo: number): number {
  if (combo >= 5) return 3;
  if (combo >= 2) return 2;
  return 1;
}

/** Points a graded card is worth: base (by difficulty) × combo when correct, a flat
 *  consolation on a miss. THE one source of truth for both the awarded XP (orchestrator)
 *  and the card's HUD/Payoff display, so the number shown always equals the number banked. */
export function cardPoints(difficulty: Difficulty | "", correct: boolean, combo: number): number {
  return correct ? cardBase(difficulty) * comboMultiplier(combo) : XP_ATTEMPT;
}

/** Deck-completion bonus, scaled by accuracy (0..1). A strong finish is rewarded; a poor
 *  one earns little — finishing a deck is no longer a flat, unconditional payout. */
export const SESSION_BONUS_MAX = 40;
export function sessionBonus(accuracy: number): number {
  return Math.round(SESSION_BONUS_MAX * Math.max(0, Math.min(1, accuracy)));
}

/** Game-phrased combo callout for the loud gamification popup (ricoe B3). Returns
 *  null below the first multiplier tier (combo < 2); escalates with the streak and
 *  the top phrase repeats past the ×3 cap. Kept in one place so the burst word and the
 *  multiplier can never disagree with comboMultiplier. */
export function comboCallout(combo: number): { word: string; sub: string } | null {
  if (combo >= 10) return { word: "GODLIKE", sub: `${combo} in a row` };
  if (combo >= 6) return { word: "UNSTOPPABLE", sub: `${combo} in a row` };
  if (combo >= 4) return { word: "ON FIRE", sub: `${combo} in a row` };
  if (combo >= 2) return { word: "DOUBLE UP", sub: `${combo} in a row` };
  return null;
}

/** One-line topic blurbs for the pre-deck intro card (ricoe B5). Keyed by topic_key
 *  (the selectable set key); an unknown key falls back to a generic line. Kept concise
 *  and clinically accurate — this is the last thing a learner reads before Q1. */
export const TOPIC_BLURBS: Record<string, string> = {
  // Foundations — shared knowledge, every role
  anatomy_physiology: "How the eye is built and how each part earns its keep — cornea to cortex.",
  microbiology_infection: "The bugs that threaten the eye, and the sterile technique that keeps them out.",
  pharmacology: "Ocular drugs — what they do, how they're given, and what to warn patients about.",
  ocular_emergencies: "The can't-miss, sight-threatening presentations and how fast they move.",
  professional_ethics: "Consent, confidentiality, chaperoning and scope — practising safely and well.",
  disorders_eyelid_lacrimal_orbit: "Lids, tear drainage and the orbit — from styes to the watery eye.",
  disorders_cornea_conjunctiva: "The ocular surface — red eyes, dry eyes, ulcers and the clear front window.",
  disorders_lens_cataract: "The lens and its clouding — cataract types, symptoms and the road to surgery.",
  disorders_uvea_retina: "Inside the eye — uveitis, retinal disease and the threats to central vision.",
  glaucoma: "The pressure-and-nerve disease that steals sight silently — detection and monitoring.",
  neuro_strabismus: "When eyes and nerves misfire — squints, double vision and telling pupil signs.",
  systemic_disease: "How diabetes, hypertension and thyroid disease show up first in the eye.",
  // Clinical — OA / PSA procedures
  red_eye: "Sorting the harmless red eye from the sight-threatening one.",
  triage: "Deciding who is seen now, soon or routinely — safe prioritising.",
  history_taking: "Asking the right questions to frame every clinical picture.",
  distance_va: "Measuring distance vision accurately, the SNEC way.",
  near_vision: "Testing reading vision and near tasks reliably.",
  pinhole: "The quick test that separates refractive blur from real pathology.",
  iop_nct: "Measuring eye pressure with non-contact tonometry.",
  eye_drops: "Instilling drops safely, cleanly and in the right order.",
  pupil_dilation: "Dilating safely — the drugs, the checks and the cautions.",
  colour_vision: "Screening colour vision with the Ishihara plates.",
  amsler_macula: "Checking the macula for distortion with the Amsler grid.",
  fall_risk: "Spotting and managing patients at risk of a fall.",
  perioperative: "Preparing patients before surgery and caring for them after.",
  abbreviations: "The shorthand of the eye clinic, decoded.",
  // OT — ophthalmic investigations / imaging
  oct_macula: "Cross-sectioning the macula to reveal fluid, layers and disease.",
  oct_rnfl: "Measuring the nerve-fibre layer to track glaucoma.",
  hvf: "Automated visual fields — mapping where sight is lost.",
  gvf: "Manual kinetic perimetry across the whole field of vision.",
  ascan_biometry: "Ultrasound axial length for choosing the right lens implant.",
  optical_biometry: "Optical measurement of the eye for cataract-surgery planning.",
  endothelial: "Counting the cornea's pump cells before surgery.",
  asoct: "Imaging the front of the eye — angles, cornea and more.",
  flare: "Quantifying inflammation in the anterior chamber.",
  corneal_topography: "Mapping the cornea's curvature and shape.",
  pam: "Estimating the vision a cataract patient could regain.",
  hrt: "Laser-scanning the optic nerve head in glaucoma.",
  orthoptics: "Assessing eye alignment, movement and binocular vision.",
  dayward_theatre: "The flow of day surgery — from ward to theatre and back.",
  auto_refraction: "Automated refraction and keratometry as a starting point.",
  aberrometry: "Measuring the higher-order optical errors of the eye.",
  lens_meter: "Reading a spectacle prescription off the lens (focimetry).",
  retinal_imaging: "Photographing the retina to document and screen.",
  dr_grading: "Grading diabetic retinopathy by the SORC scheme.",
};

/** topic_key → its one-line intro blurb, with graceful fallbacks for Mixed and any
 *  unmapped key so the intro card always has something to say. */
export function topicBlurb(topicKey: string): string {
  if (!topicKey || topicKey === "__mixed")
    return "A mixed deck spanning every topic you study — a broad warm-up.";
  return TOPIC_BLURBS[topicKey] ?? "A focused 10-card deck to sharpen this topic.";
}

export interface Flashcard {
  id: number;
  stem: string;
  options: string[];
  correct: number[];
  qtype: QType;
  kind: "theory" | "practical" | "situational";
  explanation: string;
  requiresExplanation: boolean;
  tag: string;
  difficulty: Difficulty | "";
  /** Present only for free-text tutor-seeded cards (no options) → flip-to-reveal path. */
  freeText?: boolean;
  card_id?: string;
}

/** A card is only renderable if the study UI can present it without crashing:
 *  free-text cards flip to a reveal (no options needed); every MCQ card MUST carry
 *  an `options` array (McqCard does `options.map(...)`). Guards malformed or
 *  stale-shaped data — e.g. a pre-MCQ {front,back} card rehydrated from the offline
 *  cache — from reaching McqCard and white-screening the page. */
export function isRenderableCard(c: Flashcard): boolean {
  return c.freeText === true || Array.isArray(c.options);
}

/** Deterministic, instant MCQ grading. All-or-nothing for multi-select. */
export function gradeSelection(card: Flashcard, selected: number[]): boolean {
  const a = [...selected].sort((x, y) => x - y);
  const b = [...card.correct].sort((x, y) => x - y);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Cards handed in from a Tutor session via sessionStorage → free-text reveal cards. */
export function loadSessionCards(): Flashcard[] {
  try {
    const s = JSON.parse(sessionStorage.getItem("eyebot_session") || "{}");
    if (Array.isArray(s.cards) && s.cards.length > 0) {
      return s.cards.map((c: { front: string; back: string; topic_tag: string }, i: number) => ({
        id: i + 1, stem: c.front, options: [], correct: [], qtype: "single" as QType,
        kind: "theory" as const, explanation: c.back, requiresExplanation: false,
        tag: c.topic_tag, difficulty: "" as const, freeText: true,
      }));
    }
  } catch { /* fall through */ }
  return [];
}

/** Per cent right that clears a deck: 6 of its 10. Mirrors DECK_PASS_MARK in
 *  tools/flashcards/card_levels.py; the server decides what is cleared, this only words it. */
const DECK_PASS_MARK = 60;
export function roundPassed(right: number, total: number): boolean {
  return total > 0 && right * 100 >= DECK_PASS_MARK * total;
}

/** Score tiers drive the coach copy. */
export type ScoreTier = "high" | "good" | "fair" | "low";

export function scoreTier(score: number): ScoreTier {
  const s = Math.max(0, Math.min(100, score));
  if (s >= 85) return "high";
  if (s >= 60) return "good";
  if (s >= 40) return "fair";
  return "low";
}

/* ── The game-show stage (docs/design-locks.md, Flashcards lock 2026-12-15). Everything above
      is the old screen's economy, moved here untouched. What follows only reads it. ── */

/** The sign's heat: one a multiplier that exists (cold, gold, blazing). */
export type Heat = 0 | 1 | 2;
export function heatFor(combo: number): Heat {
  return (comboMultiplier(combo) - 1) as Heat;
}

/** What a right answer to this card pays now, combo included: the number on the board
 *  before I answer. A tutor hand-off card is marked by me, so it never multiplies. */
export function stakeFor(card: Flashcard, combo: number): number {
  return card.freeText ? cardBase(card.difficulty) : cardPoints(card.difficulty, true, combo + 1);
}

/** What flies to the HUD at the curtain call. The server decides what a deck pays (it adds
 *  the streak bonus and my division's boost, and pays nothing for a cleared topic), and its
 *  reply carries only my new balance, so the payout is the difference from the balance I had.
 *  Without two balances that can be compared it is what the round sent. */
export function lumensPaid(o: { sent: number; before: number | null; after: number | null; practice: boolean }): number {
  if (o.practice) return 0;
  const { sent, before, after } = o;
  if (before === null || after === null || !Number.isFinite(before) || !Number.isFinite(after) || after <= 0) return sent;
  if (after === before) return 0;
  const paid = after - before;
  // A balance that fell, or jumped by more than any boost allows, was read before something
  // else moved it: it proves nothing about this round.
  return paid < 0 || paid > sent * 4 + 50 ? sent : paid;
}

export interface DeckSet { topic_key: string; label: string; decks_completed: number; deck_count: number }

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");

/** My weak spots that are decks I can play. `weak_topics` is not scoped to my role and
 *  arrives as keys or as labels; a name that matches neither is left alone, never guessed. */
export function weakKeys(sets: DeckSet[], weak: string[]): Set<string> {
  const out = new Set<string>();
  for (const w of weak) {
    const hit = sets.find((s) => s.topic_key === norm(w) || norm(s.label) === norm(w));
    if (hit) out.add(hit.topic_key);
  }
  return out;
}

export type TonightWhy = "asked" | "due" | "weak" | "started" | "fresh" | "review" | "picked";

/** The deck START plays before I choose one: the deck named in the address, the review deck
 *  (key null) as soon as a card is due, my first weak spot that is not cleared, the first deck
 *  I have started, the first I have not, then the review deck again. */
export function tonightsDeck(sets: DeckSet[], weak: string[], asked: string | null, due = 0): { key: string | null; why: TonightWhy } {
  if (asked && sets.some((s) => s.topic_key === asked)) return { key: asked, why: "asked" };
  if (due > 0) return { key: null, why: "due" };
  const open = sets.filter((s) => s.decks_completed < s.deck_count);
  const weakSet = weakKeys(open, weak);
  for (const key of weakSet) return { key, why: "weak" };
  const started = open.find((s) => s.decks_completed > 0);
  if (started) return { key: started.topic_key, why: "started" };
  if (open[0]) return { key: open[0].topic_key, why: "fresh" };
  return { key: null, why: "review" };
}

export const TONIGHT_WHY: Record<TonightWhy, string> = {
  asked: "By request",
  due: "Due today",
  weak: "Weak spot",
  started: "Keep going",
  fresh: "New to you",
  review: "Keep it warm",
  picked: "Your pick",
};

/** What the review round holds today. Undefined: the count has not been read, so say nothing
 *  about it. */
export function reviewLine(due: number | undefined): string {
  if (due === undefined) return "Cards due for review come first";
  if (due === 0) return "Nothing due today: a mix of cards you have not answered yet";
  return `${due} ${due === 1 ? "card" : "cards"} due, weakest first`;
}

/** Iris's one live line: what just happened, in words. The burst words are the old screen's,
 *  at the same counts. */
export function hostLine(s: { phase: string; correct: boolean | null; combo: number; idx: number; total: number }): string {
  if (s.phase === "ask") {
    if (s.idx === 0) return "First question. Take your time.";
    if (s.idx === s.total - 1) return "Last one. Finish strong!";
    return s.combo >= 2 ? `${s.combo} in a row. Keep it going!` : "Next one. You have this.";
  }
  if (s.phase === "reason") return "Tell me why, then turn the board.";
  if (s.phase === "roll") return "Drum roll…";
  if (s.correct === null) return "Did you have it? Be honest.";
  if (!s.correct) return "Not that one. Read the why, then go again.";
  const burst = comboCallout(s.combo);
  if (burst) return `${burst.word}! ${burst.sub}.`;
  return "Right! One in a row.";
}

/** The coach's line at the curtain call. */
export const COACH: Record<ScoreTier, string> = {
  high: "What a round. You really know this.",
  good: "Strong round. A little drilling and it is yours.",
  fair: "Getting there. Go again on the ones that slipped.",
  low: "Every round counts. Drill these while they are fresh.",
};

/** topic_key → its photo. The review deck has one of its own. */
export function topicArt(topicKey: string | null): string {
  return `/media/flashcards/topics/${topicKey || "mixed"}.png`;
}
