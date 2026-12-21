/* The memory forecast's words (Flashcards lock, solo amendment 2026-12-21).
 *
 * GET /api/flashcards/forecast says how likely I am to recall the cards I have reviewed. This
 * file turns that into what the review-mix poster may say, and its one job is to say no more
 * than the numbers know. Under the default scheduler the slipping count is a floor (measured:
 * 24 forecast against 182 true), so it reads "at least"; a chance of recall is always "about";
 * a failed read, a payload without the numbers, or nothing reviewed yet is no forecast at all,
 * and the poster stays the plain one. It may say the slipped cards come first, because the
 * review mix serves them first: `review_order` on the server ranks with the same reading of a
 * card that the count is made from. No React here. */

/** The fields of the response this screen reads. */
export interface Forecast {
  reviewed: number;
  /** Of `reviewed`, the cards read from SM-2 columns instead of a stored memory. */
  estimated: number;
  /** False when the read stopped at its bound. */
  complete: boolean;
  recall_now: number | null;
  /** Cards at or under the scheduler's 90% target today. */
  slipping: number;
  days: { day: number; recall: number; slipping: number }[];
}

export interface ForecastView {
  /** The slipping count is a floor: say "at least". */
  floor: boolean;
  /** "86%" */
  recall: string;
  headline: string;
  /** How many cards have slipped, and that the round serves them first, as a sentence
   *  without its full stop. Null with none: a
   *  count of zero is no proof that nothing has (the server leaves out a card missed in the
   *  last day, and under an estimate zero is only a floor). */
  slipping: string | null;
  /** The same, short, for Tonight's deck. */
  short: string | null;
  /** The count itself, for the rule that picks tonight's deck. */
  slipped: number;
  /** What a week without reviews does, when it does anything. */
  weekLine: string | null;
  /** The count on the review mix: "14 slipped", "14+ slipped", or null with none. */
  tally: string | null;
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
/** No student holds this many cards; a number past it is a broken payload, not a count. */
const MOST = 99_999;
const count = (v: unknown) => (num(v) ? Math.min(MOST, Math.max(0, Math.floor(v))) : 0);
const cards = (n: number) => `${n.toLocaleString("en-SG")} reviewed ${n === 1 ? "card" : "cards"}`;

/** A count is a floor while most of what I have reviewed is read from SM-2 columns, or when
 *  the read stopped before the end. It is a floor too whenever the payload does not say:
 *  only `complete: true` beside a real `estimated` earns a bare number. */
export function isFloor(f: { reviewed?: unknown; estimated?: unknown; complete?: unknown }): boolean {
  return f.complete !== true || !num(f.estimated) || count(f.estimated) * 2 > count(f.reviewed);
}

/** What the stage may say about a forecast; null when there is nothing it can honestly say. */
export function forecastView(data: unknown): ForecastView | null {
  if (!data || typeof data !== "object") return null;
  const f = data as Partial<Forecast>;
  if (!num(f.reviewed) || !num(f.recall_now)) return null;
  const reviewed = count(f.reviewed);
  if (reviewed === 0) return null;

  const floor = isFloor(f);
  const now = pct(f.recall_now);
  const slipped = Math.min(count(f.slipping), reviewed);
  const n = `${floor ? "At least " : ""}${slipped} ${slipped === 1 ? "card has" : "cards have"} slipped`;
  const days = Array.isArray(f.days) ? f.days : [];
  const last = days.length > 1 ? days[days.length - 1] : null;
  const later = last && last.day === 7 && num(last.recall) ? pct(last.recall) : null;

  return {
    floor,
    recall: `${now}%`,
    headline: `You'd recall about ${now}% of ${f.complete === true ? "your" : "at least"} ${cards(reviewed)} today.`,
    slipping: slipped > 0 ? `${n} to 90% or under and ${slipped === 1 ? "comes" : "come"} first` : null,
    short: slipped > 0 ? n : null,
    slipped,
    weekLine: later !== null && later < now ? `Left alone, about ${later}% in a week.` : null,
    tally: slipped > 0 ? `${slipped}${floor ? "+" : ""} slipped` : null,
  };
}
