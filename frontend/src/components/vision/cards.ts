/* From a missed condition to its deck (docs/design-locks.md, "Through their eyes", phase 5).
 *
 * Every sentence this screen shows about a condition is quoted from a card, and the ledger
 * says which deck (a flashcards topic) that card is in. After a round, the decks of the
 * conditions missed are doors to the flashcards stage: a link, which makes the deck
 * tonight's there and starts nothing. Nothing is written to anyone's schedule.
 *
 * A door is a deck of the student's own. Another role's deck is no door: the miss is then
 * named as one without. Every rule is held by tests/vision_cards_logic.mjs. */
import type { LedgerCondition } from "./plan.ts";

/** A deck as the flashcards topics give it: its key and its name. */
export interface Deck { topic_key: string; label: string }
/** A door: a deck of mine, and the names of the conditions missed that it holds cards on. */
export interface Door { key: string; label: string; names: string[] }

/** The decks a condition's cited cards are in, once each, first cited first. */
export function decksOf(c: LedgerCondition): string[] {
  const decks = c.effects.flatMap((e) => e.sources).map((s) => s.deck).filter((d): d is string => typeof d === "string");
  return decks.filter((d, i) => decks.indexOf(d) === i);
}

const known = (missed: readonly string[], conditions: LedgerCondition[]) =>
  missed.filter((id, i) => missed.indexOf(id) === i).map((id) => conditions.find((c) => c.id === id)).filter((c): c is LedgerCondition => c !== undefined);

/** The doors for a round's misses: one a deck, in the order missed, among `mine` only. */
export function doors(missed: readonly string[], conditions: LedgerCondition[], mine: readonly Deck[]): Door[] {
  const out: Door[] = [];
  for (const c of known(missed, conditions)) {
    for (const key of decksOf(c)) {
      const deck = mine.find((d) => d.topic_key === key);
      if (!deck) continue;
      const door = out.find((d) => d.key === key);
      if (door) door.names.push(c.name);
      else out.push({ key, label: deck.label, names: [c.name] });
    }
  }
  return out;
}

/** The names of the conditions missed that no door is for. */
export function without(missed: readonly string[], conditions: LedgerCondition[], mine: readonly Deck[]): string[] {
  return known(missed, conditions).filter((c) => !decksOf(c).some((key) => mine.some((d) => d.topic_key === key))).map((c) => c.name);
}

/** The door's address: the flashcards stage reads `topic` and makes that deck tonight's. */
export function hrefOf(key: string): string {
  return `/flashcards?topic=${encodeURIComponent(key)}`;
}
