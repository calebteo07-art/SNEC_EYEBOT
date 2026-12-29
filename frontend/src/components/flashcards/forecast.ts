/* The memory forecast's words (Flashcards lock, solo amendments 2026-12-21 and 2026-12-30).
 *
 * GET /api/flashcards/forecast says how likely I am to recall the cards I have reviewed. This
 * file turns that into what the review-mix poster may say, and its one job is to say no more
 * than the numbers know: a chance of recall is always "about"; a failed read, a payload without
 * the numbers, or nothing reviewed yet is no forecast at all, and the poster stays the plain
 * one. It says how many cards the recall is of, and never how many to review: that is the
 * server's count by date (`useReviewDue`), which also picks tonight's deck. The forecast's own
 * count of slipped cards is a floor under the default scheduler (measured: 24 forecast against
 * 182 true), and two counts of what to review would be read against each other. No React here. */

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
  /** "86%" */
  recall: string;
  headline: string;
  /** What a week without reviews does, when it does anything. */
  weekLine: string | null;
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);
/** No student holds this many cards; a number past it is a broken payload, not a count. */
const MOST = 99_999;
const count = (v: unknown) => (num(v) ? Math.min(MOST, Math.max(0, Math.floor(v))) : 0);
const cards = (n: number) => `${n.toLocaleString("en-SG")} reviewed ${n === 1 ? "card" : "cards"}`;

/** What the stage may say about a forecast; null when there is nothing it can honestly say. */
export function forecastView(data: unknown): ForecastView | null {
  if (!data || typeof data !== "object") return null;
  const f = data as Partial<Forecast>;
  if (!num(f.reviewed) || !num(f.recall_now)) return null;
  const reviewed = count(f.reviewed);
  if (reviewed === 0) return null;

  const now = pct(f.recall_now);
  const days = Array.isArray(f.days) ? f.days : [];
  const last = days.length > 1 ? days[days.length - 1] : null;
  const later = last && last.day === 7 && num(last.recall) ? pct(last.recall) : null;

  return {
    recall: `${now}%`,
    headline: `You'd recall about ${now}% of ${f.complete === true ? "your" : "at least"} ${cards(reviewed)} today.`,
    weekLine: later !== null && later < now ? `Left alone, about ${later}% in a week.` : null,
  };
}
