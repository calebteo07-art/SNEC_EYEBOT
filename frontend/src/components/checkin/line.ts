/* The Iris Line: the streak drawn as a train line (docs/design-locks.md, "Tap in at the Iris
 * Line", 2026-12-15). Every day is a station; its form follows the streak engine's own rules
 * (tools/gamification/streak.py), read back from the `streak_detail` that /api/progress
 * already sends. Nothing here guesses: a day with no data gets no station, and a number the
 * server has not confirmed yet is null, never a zero.
 *
 * Pure: no React, no DOM, no clock. The caller passes today's date (Singapore's, from
 * sgtToday), so tests/checkin_line_logic.mjs can pin it. */

export type DayState = "done" | "today" | "missed" | "upcoming" | "rest" | "rest-done";
export interface DayCell { day: string; date: string; state: DayState }

/** The fields of /api/progress `streak_detail` the line reads. */
export interface LineDetail {
  current: number;
  best: number;
  freezes: number;
  done_today: boolean;
  week: DayCell[];
  month?: DayCell[];
}

/** The engine's tier ladder, verbatim (the logic test reads streak.py to hold them equal). */
export const TIERS: ReadonlyArray<readonly [number, string]> = [
  [3, "First Light"],
  [5, "Clear View"],
  [10, "20/20 Vision"],
  [20, "Eagle Eye"],
  [30, "Hawkeye"],
  [50, "Visionary"],
];
const FREEZE_EVERY = 5; // the engine banks a bus each time the streak reaches a multiple of 5
const FREEZE_CAP = 1; // and holds one at most

export type StopKind =
  | "start" // "Earlier: IR 1 to n", the stops before the window
  | "done" // a stop on today's line
  | "rest" // a weekend with no tap-in
  | "bridged" // a missed weekday a bus carried over
  | "wait" // a missed weekday the bus is waiting to carry over today
  | "gone" // a stop on a line that broke
  | "missed" // missed weekdays that broke the line, folded into one stop
  | "today"
  | "lit" // today, tapped in
  | "next"
  | "rest-next"
  | "gap"; // "… n stops" before a tier further than the window

export interface Stop {
  key: string;
  kind: StopKind;
  day: string | null; // "TUE 15"
  code: number | null; // IR n; null when the stop has none or it is not confirmed yet
  label?: string; // the stub's and the gap's words
  note?: string; // a folded missed run: "Missed", "3 missed"
  tier?: string; // this stop is an interchange
  earn?: true; // the engine banks a bus here
  train?: true;
  end?: true; // a buffer ends the old line after this stop
  fresh?: true; // a line starts here
  old?: true; // part of a line that broke
  flag?: "Today" | "New line";
}

export interface Line {
  stops: Stop[];
  todayCode: number | null;
  bank: boolean; // a bus in hand: "1 bridging bus ready"
  waiting: boolean; // a bus waits at a closed stop for today's tap-in
  next: { name: string; stops: number } | null;
  reached: string | null; // the tier today's tap-in reached
}

const DAY_MS = 86_400_000;
const SGT_OFFSET_MS = 8 * 60 * 60_000; // Asia/Singapore is UTC+8 all year
const DAY_NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const PAST = 6; // stations drawn before today
const AHEAD = 6; // days drawn after today

function toMs(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => toIso(toMs(iso) + n * DAY_MS);

/** Today in Singapore as YYYY-MM-DD: the day the server's streak engine counts in. */
export function sgtToday(nowMs: number): string {
  return toIso(nowMs + SGT_OFFSET_MS);
}

export function isWeekend(iso: string): boolean {
  const w = new Date(toMs(iso)).getUTCDay();
  return w === 0 || w === 6;
}

/** A station plate's day: "TUE 15". */
export function dayLabel(iso: string): string {
  const d = new Date(toMs(iso));
  return `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()}`;
}

const tierAt = (code: number) => TIERS.find(([n]) => n === code)?.[1];
const isDone = (c: DayCell) => c.state === "done" || c.state === "rest-done";

/** The week and month cells as one list, oldest first, one per date. */
function cellsOf(detail: LineDetail): DayCell[] {
  const byDate = new Map<string, DayCell>();
  for (const c of [...(detail.month ?? []), ...detail.week]) byDate.set(c.date, c);
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Weekdays missed since the last tap-in before today, or null when the data runs out first. */
function missedSinceLastTapIn(today: string, cells: DayCell[]): number | null {
  let missed = 0;
  for (const c of cells.filter((x) => x.date < today).reverse()) {
    if (isDone(c)) return missed;
    if (c.state === "missed") missed++;
  }
  return null;
}

type Walked = Stop & { run?: "missed" | "rest" };

export function buildLine({ today, detail, tapped, fallbackStreak = null }: {
  today: string;
  detail: LineDetail | null;
  tapped: boolean; // answered on this screen
  fallbackStreak?: number | null; // the status endpoint's streak, if progress is unreadable
}): Line {
  const day = dayLabel(today);
  if (!detail) {
    const code = !tapped && fallbackStreak != null ? fallbackStreak + 1 : null;
    return {
      stops: [{ key: today, kind: tapped ? "lit" : "today", day, code, ...(tapped ? { train: true as const } : { flag: "Today" as const }) }],
      todayCode: code, bank: false, waiting: false, next: null, reached: null,
    };
  }

  const cells = cellsOf(detail);
  const counted = tapped || detail.done_today; // today is a stop on the line
  const prior = Math.max(0, detail.done_today ? detail.current - 1 : detail.current); // stops before today
  const expected = prior + 1; // the engine's rule: today's tap-in adds one stop
  const todayCode = tapped && !detail.done_today ? null : detail.done_today ? detail.current : expected;

  // Walk back from yesterday. Stops left on today's line are numbered down to IR 1; whatever
  // lies before that is a line that broke. Nothing older than the first tap-in we can see.
  const past = cells.filter((c) => c.date < today).reverse();
  const firstTapIn = cells.find((c) => c.date < today && isDone(c))?.date ?? null;
  let remaining = prior;
  let seenStop = false;
  let bridgeToday = false;
  const walked: Walked[] = [];
  for (const c of past) {
    if (firstTapIn === null || c.date < firstTapIn) break;
    const base = { key: c.date, day: dayLabel(c.date), code: null };
    if (remaining > 0) {
      if (isDone(c)) {
        const code = remaining--;
        const tier = tierAt(code);
        walked.push({ ...base, kind: "done", code, ...(tier ? { tier } : {}), ...(code === 1 ? { fresh: true as const } : {}) });
        seenStop = true;
      } else if (c.state === "missed") {
        const carriesToday = !seenStop;
        if (carriesToday) bridgeToday = true;
        walked.push({ ...base, kind: carriesToday && !counted ? "wait" : "bridged" });
      } else {
        walked.push({ ...base, kind: "rest" });
      }
    } else if (isDone(c)) {
      walked.push({ ...base, kind: "gone", old: true });
    } else {
      walked.push({ ...base, kind: "missed", run: c.state === "missed" ? "missed" : "rest" });
    }
  }
  walked.reverse();

  // Fold every run of missed weekdays (and the weekends inside it) into one stop; a run of
  // weekends alone, inside the old line, stays as rest stops.
  const folded: Stop[] = [];
  for (let i = 0; i < walked.length; ) {
    if (!walked[i].run) { folded.push(walked[i]); i++; continue; }
    let j = i;
    while (j < walked.length && walked[j].run) j++;
    const run = walked.slice(i, j);
    const misses = run.filter((s) => s.run === "missed");
    if (misses.length === 0) {
      for (const s of run) folded.push({ key: s.key, kind: "rest", day: s.day, code: null, old: true });
    } else {
      folded.push({ key: misses[0].key, kind: "missed", day: misses[0].day, code: null,
        note: misses.length === 1 ? "Missed" : `${misses.length} missed` });
    }
    i = j;
  }
  const lastGone = folded.findLastIndex((s) => s.kind === "gone");
  if (lastGone >= 0) folded[lastGone] = { ...folded[lastGone], end: true };

  // Six stations back; the rest of today's line folds into one "Earlier" stub.
  let shown = folded.slice(-PAST);
  const lowest = Math.min(...shown.filter((s) => s.kind === "done").map((s) => s.code as number), expected);
  const runsBack = shown.length > 0 ? !shown[0].old && shown[0].kind !== "missed" : prior > 0;
  const earlier = runsBack && !shown.some((s) => s.fresh) ? lowest - 1 : 0;
  if (earlier < 1) while (shown[0]?.kind === "rest") shown = shown.slice(1);
  const stops: Stop[] = earlier >= 1
    ? [{ key: "earlier", kind: "start", day: null, code: null, label: earlier === 1 ? "IR 1" : `IR 1 to ${earlier}` }, ...shown]
    : shown;

  if (!counted) {
    const train = stops.findLastIndex((s) => s.kind === "done");
    if (train >= 0) stops[train] = { ...stops[train], train: true };
  }

  // Buses: a waiting bus is spent by today's tap-in; a 5th stop banks one if none is held.
  let buses = detail.freezes;
  let todayEarns = false;
  if (!detail.done_today) {
    if (bridgeToday) buses = Math.max(0, buses - 1);
    if (expected % FREEZE_EVERY === 0) { todayEarns = buses < FREEZE_CAP; buses = Math.min(FREEZE_CAP, buses + 1); }
  }
  const inHand = buses; // held once today is counted, before anything further up the line
  const todayTier = tierAt(expected);
  const fresh = prior === 0;
  const hadLine = detail.best > 0 || lastGone >= 0;
  stops.push({
    key: today, kind: counted ? "lit" : "today", day, code: todayCode,
    ...(todayTier ? { tier: todayTier } : {}),
    ...(todayEarns && !counted ? { earn: true as const } : {}),
    ...(counted ? { train: true as const } : { flag: fresh && hadLine ? "New line" as const : "Today" as const }),
    ...(fresh ? { fresh: true as const } : {}),
  });

  // Ahead: six days, weekends as rest stops; then the next tier, if it lies further.
  let code = expected;
  let date = today;
  const ride = () => {
    code++;
    const tier = tierAt(code);
    let earn = false;
    if (code % FREEZE_EVERY === 0) { earn = buses < FREEZE_CAP; buses = Math.min(FREEZE_CAP, buses + 1); }
    return { ...(tier ? { tier } : {}), ...(earn ? { earn: true as const } : {}) };
  };
  for (let i = 1; i <= AHEAD; i++) {
    date = addDays(today, i);
    if (isWeekend(date)) stops.push({ key: date, kind: "rest-next", day: dayLabel(date), code: null });
    else stops.push({ key: date, kind: "next", day: dayLabel(date), ...ride(), code });
  }
  const after = counted ? expected : prior;
  const nextTier = TIERS.find(([n]) => n > after);
  if (nextTier && nextTier[0] > code) {
    const gap = nextTier[0] - code - 1;
    const nextWeekday = () => { do date = addDays(date, 1); while (isWeekend(date)); };
    while (code < nextTier[0] - 1) { ride(); nextWeekday(); }
    nextWeekday();
    if (gap > 0) stops.push({ key: "gap", kind: "gap", day: null, code: null, label: gap === 1 ? "1 stop" : `${gap} stops` });
    stops.push({ key: date, kind: "next", day: dayLabel(date), ...ride(), code });
  }

  return {
    stops,
    todayCode,
    bank: counted ? inHand >= 1 : detail.freezes >= 1 && !bridgeToday,
    waiting: !counted && bridgeToday,
    next: nextTier ? { name: nextTier[1], stops: nextTier[0] - after } : null,
    reached: counted && todayTier ? todayTier : null,
  };
}

/** What skipping today costs, in the student's words; null when there is nothing to say. */
export function skipCost(today: string, detail: LineDetail | null): string | null {
  if (!detail) return null;
  if (isWeekend(today)) return "Weekend: skipping is free";
  if (detail.current <= 0) return null; // no line to lose yet
  const missed = missedSinceLastTapIn(today, cellsOf(detail));
  if (missed === null) return null; // the last tap-in is further back than the data
  if (detail.freezes >= 1) {
    return missed === 0
      ? "Your bridging bus covers today"
      : "Your bus is covering the day you missed: skipping restarts your line";
  }
  return "No bridging bus left: skipping restarts your line";
}
