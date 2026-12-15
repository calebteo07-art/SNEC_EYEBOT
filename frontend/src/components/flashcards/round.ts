/* One round of ten, as a reducer (docs/design-locks.md, Flashcards lock 2026-12-15).
 *
 * The things that must happen once are decided here and nowhere else: a card is scored by the
 * first lock and by no later press, the combo moves with that score, and a deck ends once.
 * Every action checks the phase it belongs to and returns the SAME state when it does not, so
 * a double press, a key repeat or a stale timer is a no-op by construction rather than by a
 * flag somebody has to remember to set. Dependency-free: the logic harness runs it in Node. */
import { type Flashcard, XP_ATTEMPT, cardBase, cardPoints, gradeSelection } from "./rules.ts";

/** ask: waiting for an answer. reason: scored, waiting for the typed reason and REVEAL.
 *  roll: the drum roll. verdict: the board has turned. done: the curtain call. */
export type Phase = "ask" | "reason" | "roll" | "verdict" | "done";

/** One row of the /api/flashcards/complete payload. */
export interface CardResult {
  card_id?: string;
  correct: boolean;
  repetitions?: number;
  easiness?: number;
  interval_days?: number;
  topic_tag: string;
  score: number;
}

export interface RoundState {
  cards: Flashcard[];
  idx: number;
  phase: Phase;
  /** The locked selection of the card in play. */
  picked: number[];
  /** The verdict on the card in play; null until it is scored. */
  correct: boolean | null;
  /** What the card in play paid. */
  paid: number;
  combo: number;
  best: number;
  /** Lumens this round has earned so far. */
  pot: number;
  /** One entry an answered card, in order: the board's bulbs. */
  marks: boolean[];
  results: CardResult[];
  missed: Flashcard[];
  byTopic: Record<string, { seen: number; missed: number }>;
}

export type RoundAction =
  | { type: "lock"; selected: number[] }
  | { type: "show" }
  | { type: "reveal" }
  | { type: "rolled" }
  | { type: "mark"; got: boolean }
  | { type: "next" };

/** A fresh round. Cards are renumbered from one, so a drill of the missed cards is a new
 *  round in every way: new pot, new combo, new bulbs. */
export function startRound(cards: Flashcard[]): RoundState {
  return {
    cards: cards.map((c, i) => ({ ...c, id: i + 1 })),
    idx: 0, phase: "ask", picked: [], correct: null, paid: 0,
    combo: 0, best: 0, pot: 0, marks: [], results: [], missed: [], byTopic: {},
  };
}

function score(s: RoundState, card: Flashcard, correct: boolean): RoundState {
  const combo = correct ? s.combo + 1 : 0;
  // A hand-off card is marked by me, so it pays its base and never multiplies.
  const paid = card.freeText
    ? (correct ? cardBase(card.difficulty) : XP_ATTEMPT)
    : cardPoints(card.difficulty, correct, combo);
  // The server files an attempt only when it carries a topic, and its own default is "general".
  const tag = card.tag || "general";
  const seen = s.byTopic[tag] ?? { seen: 0, missed: 0 };
  return {
    ...s,
    correct, paid, combo,
    best: Math.max(s.best, combo),
    pot: s.pot + paid,
    marks: [...s.marks, correct],
    results: [...s.results, {
      card_id: card.card_id, correct,
      repetitions: card.repetitions, easiness: card.easiness, interval_days: card.interval_days,
      topic_tag: tag, score: paid,
    }],
    missed: correct ? s.missed : [...s.missed, card],
    byTopic: { ...s.byTopic, [tag]: { seen: seen.seen + 1, missed: seen.missed + (correct ? 0 : 1) } },
  };
}

function advance(s: RoundState): RoundState {
  if (s.idx >= s.cards.length - 1) return { ...s, phase: "done" };
  return { ...s, idx: s.idx + 1, phase: "ask", picked: [], correct: null, paid: 0 };
}

export function roundReducer(s: RoundState, a: RoundAction): RoundState {
  const card = s.cards[s.idx];
  if (!card) return s;
  switch (a.type) {
    case "lock": {
      if (s.phase !== "ask" || card.freeText || a.selected.length === 0) return s;
      const scored = score(s, card, gradeSelection(card, a.selected));
      return { ...scored, picked: [...a.selected], phase: card.requiresExplanation ? "reason" : "roll" };
    }
    case "show":
      return s.phase === "ask" && card.freeText ? { ...s, phase: "roll" } : s;
    case "reveal":
      return s.phase === "reason" ? { ...s, phase: "roll" } : s;
    case "rolled":
      return s.phase === "roll" ? { ...s, phase: "verdict" } : s;
    case "mark":
      // Marking a hand-off card is its answer and its NEXT in one press.
      return s.phase === "verdict" && card.freeText && s.correct === null ? advance(score(s, card, a.got)) : s;
    case "next":
      return s.phase === "verdict" && s.correct !== null ? advance(s) : s;
    default:
      return s;
  }
}
