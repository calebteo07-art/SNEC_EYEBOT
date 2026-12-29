/* Weekly-league client math — dependency-free (no imports) so it unit-tests under Node's
   type stripping and stays pure. The board renders what this module decides; nothing here
   touches the DOM, the clock singleton, or the network.

   Mirrors the server rules in tools/gamification/league.py. Where the two must agree — the
   week boundary and the promotion count — the server is authoritative and this module only
   presents; `promoteCount` arrives on the payload rather than being recomputed here, so the
   line a student sees is the line they are actually judged against. */

export interface Arrow {
  glyph: string;
  dir: "up" | "down" | "flat" | "none";
  label: string;
}

/** Mirrors DIVISIONS in tools/gamification/league.py. The board reads `division_name` off
 *  the payload for the CURRENT division; this list exists so the promotion line can name the
 *  one above it ("advance to Volt") without a second round-trip.
 *
 *  ⚠ A LADDER OF LIGHT — each name IS its colour, and the order is the ladder. Every tint on
 *  the board indexes off the same position, so this list and TIER in ./parts.tsx are two views
 *  of one thing and move together. The colours themselves live only in league.css (the
 *  `[data-tier]` hues, built from the --ct- tokens): a prose list of colours in a file that
 *  holds none rots silently, because nothing renders it. */
export const DIVISION_NAMES = ["Ember", "Volt", "Solar", "Nova", "Prism"] as const;
export const TOP_DIVISION = DIVISION_NAMES.length;

/** The division a promotion moves you into, or null at the summit. Clamps rather than
 *  throwing — a null or out-of-range column must never break the board. */
export function nextDivisionName(division: number | null | undefined): string | null {
  const d = Math.max(1, Math.min(TOP_DIVISION, Math.trunc(Number(division) || 1)));
  return d >= TOP_DIVISION ? null : DIVISION_NAMES[d];
}

/** What the NEXT division PAYS — the name and its formatted multiplier — or null when there
 *  is nothing above you to name.
 *
 *  The band states this beside the promotion mechanic, because "finish top three" and "Gold
 *  pays ×1.25" are one fact split across two screens otherwise: the reason to climb is the
 *  rate, and until 2026-08-04 the rate was only readable inside the (?) sheet.
 *
 *  ⚠ `multipliers` is the SERVER's ladder, straight off the leaderboard payload. It is not
 *  defaulted and not mirrored here on purpose: `division_multiplier` and
 *  `division_multipliers` ship in the same response from the same list in
 *  tools/gamification/league.py, so they cannot disagree with each other or with what a
 *  student is actually paid. A hard-coded copy would drift the first time the economy is
 *  retuned — silently, because a wrong multiplier still renders. An older server sending no
 *  ladder gets no claim rather than an invented one.
 *
 *  Clamps exactly as nextDivisionName does: two helpers answering "what is above me" must
 *  not disagree about a null column. */
export function nextRungPayoff(
  division: number | null | undefined, multipliers: number[],
): { name: string; mult: string } | null {
  const d = Math.max(1, Math.min(TOP_DIVISION, Math.trunc(Number(division) || 1)));
  const name = nextDivisionName(d);
  const m = multipliers?.[d];   // d is 1-based, so index d IS the rung above
  if (!name || typeof m !== "number" || !Number.isFinite(m)) return null;
  // 1.5, never 1.50 — trailing zeros make a game number look like a currency.
  return { name, mult: `×${m.toFixed(2).replace(/\.?0+$/, "")}` };
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const SGT_OFFSET = 8 * HOUR; // Asia/Singapore is UTC+8 year-round — no DST to model.

/** Milliseconds from `now` until the league week closes: Monday 00:00 SGT.
 *
 *  The server closes the week on the SGT boundary (tools/shared/clock.py), so a
 *  viewer-local countdown would be wrong for anyone outside UTC+8 — up to 15 hours out,
 *  which on a Sunday evening is the difference between "still time" and "already over".
 *  We shift the instant into SGT and do plain UTC date math on it, which keeps the whole
 *  function pure and testable without a timezone database. */
export function msToWeekClose(now: Date): number {
  const sgt = now.getTime() + SGT_OFFSET;
  const d = new Date(sgt);
  // Midnight of the current SGT day, expressed on the same shifted timeline.
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  // Days to the next Monday. Landing on Monday means the week just opened, so the close
  // is a full week out — never "0h left" on the morning a new race begins.
  const days = ((1 - d.getUTCDay() + 7) % 7) || 7;
  return midnight + days * DAY - sgt;
}

/** "1d 12h" · "1h 30m" · "12m". Clamped at zero: a countdown must never read negative
 *  in the seconds between the boundary passing and the next poll. */
export function countdownLabel(ms: number): string {
  const t = Math.max(0, ms);
  if (t >= DAY) return `${Math.floor(t / DAY)}d ${Math.floor((t % DAY) / HOUR)}h`;
  if (t >= HOUR) return `${Math.floor(t / HOUR)}h ${Math.floor((t % HOUR) / 60_000)}m`;
  return `${Math.floor(t / 60_000)}m`;
}

/** Every entry sitting in `division`, mapped to its rank WITHIN that division (1-based).
 *
 *  The board lists the whole cohort (2026-08-08) but promotion is still decided inside a
 *  division, so the head has to recover the viewer's own race from a mixed list.
 *
 *  A filter and a counter, deliberately NOT a sort. The cohort is ranked by `(-xp, name)` —
 *  the same key the division ranking used — so the filtered order already IS the division
 *  order. Re-sorting here would introduce a second implementation of the ladder's ordering
 *  and invite the two to drift the first time either is retuned.
 *
 *  Keyed by the ENTRY OBJECT. Not by name: two students can share a display name, and this
 *  is the map that decides who gets the promotion gold, so collapsing them would paint the
 *  wrong row. Not by id either — the payload strips `student_id` before it leaves the
 *  server. Callers must therefore pass the same array instances they render.
 *
 *  ⚠ Only meaningful on an UNFILTERED board. A `?role=` view carries one role's members, so
 *  this would number a lens rather than a race; the screen withholds everything built on it
 *  in that case. */
export function leagueRanks<T extends { division: number }>(
  entries: T[], division: number,
): Map<T, number> {
  const ranks = new Map<T, number>();
  let n = 0;
  for (const e of entries) if (e.division === division) ranks.set(e, ++n);
  return ranks;
}

/* ⚠ `promotionLineIndex` WAS DELETED on 2026-08-08 with the cut it positioned. It answered
   "how many rows down does the gold region end", which only has an answer when the promoted
   set is a contiguous run from the top — true of a division board, false of a cohort one,
   where your league's promoting members are scattered among four other leagues'. Its careful
   null cases (the summit promotes nobody; a line past the last row would claim everyone
   promotes) are not lost: the summit still sends promote_count 0, and the promotion state is
   now a per-row flag derived from `leagueRanks` above, which cannot point at a wrong row
   because it is keyed by the row itself. Do not restore it without restoring a contiguous
   promoted set to draw. */

/** How a row moved since the last daily snapshot.
 *
 *  "No snapshot" and "no change" are deliberately different glyphs. A student who joined
 *  yesterday has not *held* their rank, and showing them a flat dash would be a small lie
 *  the board tells on their first day. */
export function arrowFor(delta: number | null | undefined): Arrow {
  if (delta === null || delta === undefined) return { glyph: "·", dir: "none", label: "New this week" };
  const n = Math.trunc(delta);
  if (n === 0) return { glyph: "—", dir: "flat", label: "Held rank" };
  if (n > 0) return { glyph: `▲${n}`, dir: "up", label: `Up ${n} place${n === 1 ? "" : "s"}` };
  return { glyph: `▼${-n}`, dir: "down", label: `Down ${-n} place${n === -1 ? "" : "s"}` };
}


/* ═══ Starlane Duel (docs/design-locks.md, "The League (`/leaderboard`), "Starlane Duel"
   Phase 6") ═══
   Everything the screen decides, kept pure so tests/league_logic.mjs can pin it. The reference
   behaviour is the approved mock, .tmp/league/mock/duel.html (placer, toPass, chase, rowsOf,
   foldItems, overtakes and the call), corrected wherever the lock says otherwise.

   CONTRACT: the signatures and the rules in these comments are fixed, and tests/league_logic.mjs
   pins every one of them. The screen imports only what is exported here. */

/** The minimum a ship needs. LeaderboardEntry fits, and so does a last-week field row once it
 *  is mapped ({ name, xp: xp_final, is_you }). */
export interface Racer { name: string; xp: number; is_you: boolean }
/** A racer in my league with its lane: its 1-based place in my league, in the server's order. */
export type Ship<T extends Racer = Racer> = T & { lane: number };

/** "6th", "21st", "112th". */
export function ord(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const d = n % 10;
  return `${n}${teen ? "th" : d === 1 ? "st" : d === 2 ? "nd" : d === 3 ? "rd" : "th"}`;
}
// One formatter, built once: toLocaleString builds a new one per call, and a 45-ship board with
// its cohort and labels formats a few hundred numbers on every render.
const LUMENS = new Intl.NumberFormat("en-SG");
/** 3150 → "3,150" (en-SG). */
export function fmtLumens(n: number): string { return LUMENS.format(n); }
/** 1.25 → "×1.25", 2 → "×2", 1.1 → "×1.1" (trailing zeros dropped, as nextRungPayoff does). */
export function multLabel(m: number): string { return `×${m.toFixed(2).replace(/\.?0+$/, "")}`; }

/** My league's ships, in the server's order. The payload is sorted cohort-wide by
 *  (-Lumens, name), so filtering by division keeps the league's own order and lane n is its nth
 *  member. Only ever from the UNFILTERED read: a role view would number a lens, not a race. */
export function shipsOf<T extends Racer & { division: number }>(entries: T[], division: number): Ship<T>[] {
  return entries.filter((e) => e.division === division).map((e, i) => ({ ...e, lane: i + 1 }));
}

/** One good 10-card round of Cards in a league, in that league's Lumens: 150 before the bonus,
 *  times the multiplier, rounded half-up as tools/gamification/league.py::apply_division_bonus
 *  rounds (`floor(x + 0.5)`). Ember 150, Volt 165, Solar 188, Nova 225, Prism 300. The week's
 *  Lumens already include the bonus (update_profile applies it before weekly_tally). */
export function leagueRound(multiplier: number): number {
  // A payload without its multiplier reads as ×1: a NaN round would turn every position on the
  // starlane and every rounds line into NaN, which is a broken board, not an honest one.
  const m = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  return Math.floor(150 * m + 0.5);
}
/** The threat fires when the zone is full and my cushion over the first ship out is one good
 *  round or less. */
export const LEAGUE_THREAT_GAP: (multiplier: number) => number = (m) => leagueRound(m);

/** Lumens for `a` to rank ahead of `b`: b.xp − a.xp, plus 1 unless a's name sorts first.
 *  "Sorts first" is the server's tie-break, `name.lower()` in code-point order
 *  (tools/gamification/leaderboard.py::rank_entries), so `a.name.toLowerCase() <
 *  b.name.toLowerCase()`. Never localeCompare: it follows the browser's locale and files "Élise"
 *  before "Eve", where the board puts her after, and the number would be one Lumen short. */
export function toPass(a: Racer, b: Racer): number {
  return b.xp - a.xp + (a.name.toLowerCase() < b.name.toLowerCase() ? 0 : 1);
}

/** How many lanes are past the warp line: min(promote_count, students above 0). Only a scorer
 *  is ever past it, so an all-zero Monday has none. */
export function zoneOf(ships: Racer[], promote: number): number {
  return Math.min(Math.max(0, promote || 0), ships.filter((s) => s.xp > 0).length);
}

export interface LaneScale<T extends Racer = Racer> {
  /** Where the warp line sits on the run, 0..1, or null when there is none (the top league, or
   *  a pool of 1, where promote is 0). */
  line: number | null;
  /** Where a ship's nose sits, 0 (the grid) to 1 (the end of the run). */
  at: (s: Ship<T>) => number;
}
/** The mock's placer(). One scale in Lumens, S = max(cut, 10 × round), where the cut is the
 *  last ship past the line (ships[zone − 1].xp when zone ≥ promote, else 0, so while the zone
 *  has an open slot the line sits at the grid). line = cut / S × 0.8.
 *  - A ship on 0 is at 0.
 *  - A ship past the line (lane ≤ zone): min(xp / S × 0.8 + 0.02, 1).
 *  - Any other ship: max(min(xp / S × 0.8, line − 0.01), 0), so nobody else reaches the line.
 *  - No line (top, or promote 0): S = max(leader's xp, 10 × round), at = min(xp / S, 1) × 0.96.
 *  So a gap under one round is never drawn longer than a ship, and no lane is ahead of the lane
 *  above it. */
export function lanePosition<T extends Racer>(
  ships: Ship<T>[], o: { zone: number; promote: number; round: number; top: boolean },
): LaneScale<T> {
  // The floor of ten rounds is what stops 25 Lumens on a Monday morning reading as the whole race.
  const floor = 10 * o.round;
  if (o.top || o.promote <= 0) {
    const S = Math.max(ships[0]?.xp ?? 0, floor, 1);
    return { line: null, at: (s) => (s.xp <= 0 ? 0 : Math.min(s.xp / S, 1) * 0.96) };
  }
  const cut = o.zone >= o.promote ? ships[o.zone - 1].xp : 0;
  const S = Math.max(cut, floor, 1);
  const line = (cut / S) * 0.8;
  return {
    line,
    at: (s) => {
      if (s.xp <= 0) return 0;
      const x = (s.xp / S) * 0.8;
      return s.lane <= o.zone ? Math.min(x + 0.02, 1) : Math.max(Math.min(x, line - 0.01), 0);
    },
  };
}

export type LaneItem<T extends Racer = Racer> =
  | { kind: "lane"; ship: Ship<T> }
  /** `count` ships hidden here. `grid`: every hidden ship is on 0 ("3 more on the grid").
   *  `tail`: the fold closes the list ("2 more in Volt, all in the cohort"). */
  | { kind: "fold"; count: number; grid: boolean; tail: boolean };
/** The mock's rowsOf() + foldItems(). With ships.length ≤ max, every lane. Otherwise keep lanes
 *  1–3, mine and my rival's ALWAYS; then, when I am on 0 and someone has scored, only the
 *  lowest scorer (my target) and stop; else ±1, ±2 around mine, then lanes from the top
 *  (4, 5, …) until `max` lanes. Each gap between kept lanes becomes one fold item. A hidden
 *  viewer (me null) gets lanes 1–3 and then from the top. */
export function laneWindow<T extends Racer>(
  ships: Ship<T>[], o: { me: Ship<T> | null; rival: Ship<T> | null; max: number },
): LaneItem<T>[] {
  if (ships.length <= o.max) return ships.map((ship) => ({ kind: "lane", ship }));
  // I keep positions, not lane numbers, so a replay field with a gap in rank_final (a student
  // hidden since) still folds by what is actually on the list.
  const at = (s: Ship<T> | null) => (s ? ships.findIndex((x) => x.lane === s.lane) : -1);
  const mine = at(o.me), foe = at(o.rival);
  const keep = new Set([0, 1, 2]);
  if (mine >= 0) keep.add(mine);
  if (foe >= 0) keep.add(foe);
  if (mine >= 0 && ships[mine].xp <= 0) {
    // On 0 my neighbours are only the alphabet: the window is the top, my target and me.
    let low = -1;
    ships.forEach((s, i) => { if (s.xp > 0) low = i; });
    if (low >= 0) return foldLanes(ships, keep.add(low));
  }
  if (mine >= 0) {
    for (const d of [-1, 1, -2, 2]) {
      const i = mine + d;
      if (i >= 0 && i < ships.length && keep.size < o.max) keep.add(i);
    }
  }
  for (let i = 3; keep.size < o.max && i < ships.length; i++) keep.add(i);
  return foldLanes(ships, keep);
}

/** The kept positions as lanes, and each run of hidden ships between them as one fold. */
function foldLanes<T extends Racer>(ships: Ship<T>[], keep: Set<number>): LaneItem<T>[] {
  const items: LaneItem<T>[] = [];
  const fold = (from: number, to: number, tail: boolean): LaneItem<T> => ({
    kind: "fold", count: to - from, grid: ships.slice(from, to).every((s) => s.xp <= 0), tail,
  });
  let next = 0;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i > next) items.push(fold(next, i, false));
    items.push({ kind: "lane", ship: ships[i] });
    next = i + 1;
  }
  if (next < ships.length) items.push(fold(next, ships.length, true));
  return items;
}

export type ChipKind = "to pass" | "to lead" | "to warp" | "clear";
export interface Chase<T extends Racer = Racer> {
  /** start: Monday 00:00, nobody has scored. pass: I am chasing. hold: I am defending (past the
   *  line, or leading the top league). solo: a pool of 1, so there is no duel. */
  kind: "start" | "pass" | "hold" | "solo";
  /** The chip's number (Lumens to pass, or my cushion). null: nothing honest to show. */
  n: number | null;
  chip: ChipKind;
  /** Red: past the line with the zone full, against the first ship out, cushion ≤ one round.
   *  Never between ships past the line, never at the top league's lead, never while the zone has
   *  an open slot (nobody can push me out until it fills). */
  threat: boolean;
  rival: Ship<T> | null;
  /** The league card's second line. */
  sub: string;
  /** Iris's line when there is no overtake to call. */
  iris: string;
}
export interface ChaseContext {
  promote: number;            // the payload's promote_count
  top: boolean;               // nextDivisionName(division) === null
  round: number;              // leagueRound(division_multiplier)
  league: string;             // "Volt"
  next: string | null;        // "Solar", null at the top
  nextMult: string | null;    // "×1.25", null at the top
}
/** The mock's chase(), plus `solo`. In order:
 *  1. solo (ships.length === 1): rival null, n null, chip "clear", sub "Nobody moves up from a
 *     league of one.", iris "You're the only ship in <league> this week, so nobody moves up."
 *  2. start (nobody has scored): n 1, chip "to lead", rival null, sub "Your first Lumen puts you
 *     in front.", iris "A fresh week, a clean grid! The first Lumen leads."
 *  3. top league, me in lane 1: hold, rival lane 2, n = my cushion (null with nobody behind),
 *     chip "clear", threat false, sub "You lead <league>, the top league.", iris "You lead the
 *     top league! Keep your engines hot."
 *  4. not top, me on 0, zone < promote: pass, n 1, chip "to warp", rival = the lowest scorer,
 *     sub "Your first Lumen puts you in the top <P>.", iris "Start your engines! Your first
 *     Lumen puts you past the warp line."
 *  5. top league, or my lane > zone: pass. The rival is the ship just ahead (on 0, the lowest
 *     scorer); n = toPass(me, rival); chip "to lead" when the rival is lane 1, else "to pass".
 *     sub, in order: at the top, "Pass them and you lead <league>." when the rival is lane 1,
 *     else "<g> to take the lead in <league>." when g = toPass(me, lane 1) ≤ 3 rounds, else the
 *     "After" line; zone < promote → "Your first Lumen puts you in the top <P>."; the rival is
 *     lane P → "Pass them and you're over the warp line."; g = toPass(me, lane P) ≤ 3 rounds →
 *     "<g> to the warp line. <next> pays <nextMult>."; else "After <rival>: <the ship ahead of
 *     the rival>, <toPass(me, it)> to pass." (empty string when there is none). iris: "You're
 *     closing in!" (within 3 rounds; further back "You're in the chase!", on 0 "Start your
 *     engines!") + " " + roundsLine(n, round).
 *  6. otherwise (past the line): hold, rival = lane zone + 1 (ships[zone], the first ship not
 *     past the line; lane promote + 1 once the zone is full), n = my xp − theirs, threat = zone ≥
 *     promote and n ≤ round, sub "<rival> is the first ship behind the warp line.", iris threat ?
 *     "Hold your line! <rival> is <n> behind you." : "You're past the warp line! Stay ahead of
 *     <rival>."
 *  Names go through nameIn(). Numbers go through fmtLumens(). null when me is null. */
export function chase<T extends Racer>(ships: Ship<T>[], me: Ship<T> | null, ctx: ChaseContext): Chase<T> | null {
  if (!me) return null;
  const { league, round } = ctx;
  const P = ctx.promote;
  const name = (s: Ship<T>) => nameIn(s, ships);
  if (ships.length === 1) {
    return { kind: "solo", n: null, chip: "clear", threat: false, rival: null, sub: "Nobody moves up from a league of one.",
      iris: `You're the only ship in ${league} this week, so nobody moves up.` };
  }
  const scorers = ships.filter((s) => s.xp > 0);
  if (!scorers.length) {
    return { kind: "start", n: 1, chip: "to lead", threat: false, rival: null, sub: "Your first Lumen puts you in front.",
      iris: "A fresh week, a clean grid! The first Lumen leads." };
  }
  if (ctx.top && me.lane === 1) {
    const b = ships[1] ?? null;
    return { kind: "hold", n: b ? me.xp - b.xp : null, chip: "clear", threat: false, rival: b,
      sub: `You lead ${league}, the top league.`, iris: "You lead the top league! Keep your engines hot." };
  }
  const zone = zoneOf(ships, P);
  // On 0, a tie with the ship above is only the alphabet: the one I pass on the way is the lowest scorer.
  const lowest = scorers[scorers.length - 1];
  if (!ctx.top && me.xp <= 0 && zone < P) {
    return { kind: "pass", n: 1, chip: "to warp", threat: false, rival: lowest, sub: `Your first Lumen puts you in the top ${P}.`,
      iris: "Start your engines! Your first Lumen puts you past the warp line." };
  }
  if (ctx.top || me.lane > zone) {
    const ahead = me.xp > 0 ? ships[me.lane - 2] : lowest;
    const n = toPass(me, ahead);
    const near = (g: number) => g <= 3 * round;
    const thenUp = () => {
      const a2 = ships[ahead.lane - 2];
      return a2 ? `After ${name(ahead)}: ${name(a2)}, ${fmtLumens(toPass(me, a2))} to pass.` : "";
    };
    let sub: string;
    if (ctx.top) {
      const g = toPass(me, ships[0]);
      sub = ahead.lane === 1 ? `Pass them and you lead ${league}.` : near(g) ? `${fmtLumens(g)} to take the lead in ${league}.` : thenUp();
    } else if (zone < P) sub = `Your first Lumen puts you in the top ${P}.`;
    else if (ahead.lane === P) sub = "Pass them and you're over the warp line.";
    else {
      const g = toPass(me, ships[P - 1]);
      // An older server without the multiplier ladder gets no pay claim rather than "pays null".
      const pays = ctx.next && ctx.nextMult ? ` ${ctx.next} pays ${ctx.nextMult}.` : "";
      sub = near(g) ? `${fmtLumens(g)} to the warp line.${pays}` : thenUp();
    }
    return { kind: "pass", n, chip: ahead.lane === 1 ? "to lead" : "to pass", threat: false, rival: ahead, sub,
      iris: `${me.xp <= 0 ? "Start your engines!" : near(n) ? "You're closing in!" : "You're in the chase!"} ${roundsLine(n, round)}` };
  }
  // Past the line nothing is at stake between the top P, so I defend against the first ship out.
  // While the zone has an open slot, one ship scoring cannot push me out, so nothing turns red:
  // at 9 am on 40 Lumens, an alarm about a student still on 0 would be a false one.
  const out = ships[zone];
  const n = me.xp - out.xp;
  const threat = zone >= P && n <= round;
  return { kind: "hold", n, chip: "clear", threat, rival: out, sub: `${name(out)} is the first ship behind the warp line.`,
    iris: threat ? `Hold your line! ${name(out)} is ${fmtLumens(n)} behind you.` : `You're past the warp line! Stay ahead of ${name(out)}.` };
}

/** The chip's visible text: { num: "61", word: "to pass" }, { num: "+40", word: "clear" },
 *  { num: "1", word: "to warp" }. A hold at a cushion of 0 is { num: null, word: "Level" }.
 *  null when there is no chip (solo, or a top-league leader alone). */
export function chipLabel(ch: Chase): { num: string | null; word: string } | null {
  if (ch.kind === "solo" || ch.n === null) return null;
  if (ch.kind === "hold") return ch.n === 0 ? { num: null, word: "Level" } : { num: `+${fmtLumens(ch.n)}`, word: "clear" };
  return { num: fmtLumens(ch.n), word: ch.chip };
}

/** A ship's name as Iris and the card say it: "the student in 5th" when the name is "Student"
 *  or appears more than once in my league, so a call never points at the wrong person. */
export function nameIn(s: Ship, ships: Ship[]): string {
  const twin = ships.filter((x) => x.name === s.name).length > 1;
  return s.name === "Student" || twin ? `the student in ${ord(s.lane)}` : s.name;
}

/** ceil(n / round) rounds: ≤ 1 "One good round of Cards could do it."; ≤ 10 "About k good
 *  rounds of Cards could do it."; more "Every round of Cards closes the gap." */
export function roundsLine(n: number, round: number): string {
  const k = Math.ceil(n / round);
  return k <= 1 ? "One good round of Cards could do it." : k <= 10 ? `About ${k} good rounds of Cards could do it.` : "Every round of Cards closes the gap.";
}
/** The same, for a loss: "One good round of Cards takes it back." / "About k good rounds of
 *  Cards take it back." / "Every round of Cards closes the gap." */
export function takeBackLine(n: number, round: number): string {
  const k = Math.ceil(n / round);
  return k <= 1 ? "One good round of Cards takes it back." : k <= 10 ? `About ${k} good rounds of Cards take it back.` : "Every round of Cards closes the gap.";
}

export interface Overtake { dir: "up" | "down"; name: string }
/** The mock's overtakes(): the swaps since my last visit that involve me, over my league's lane
 *  order (names). up = I passed them; down = they passed me. Silent ([]) with no last order, no
 *  `mine`, my name duplicated, or my name missing from `last`; a duplicated name or one not in
 *  `last` is skipped. Sorted: ups first, then by distance from my lane now. */
export function overtakes(last: string[] | null, now: string[], mine: string | undefined): Overtake[] {
  if (!last || !mine) return [];
  // A name seen twice in either order cannot be told apart, so it never claims a pass.
  const twice = (list: string[]) => list.filter((n, i) => list.indexOf(n) !== i);
  const dup = new Set([...twice(last), ...twice(now)]);
  const was = last.indexOf(mine), is = now.indexOf(mine);
  if (dup.has(mine) || was < 0 || is < 0) return [];
  const out: Overtake[] = [];
  now.forEach((n, i) => {
    const j = last.indexOf(n);
    if (n === mine || dup.has(n) || j < 0) return;
    if (j < was && i > is) out.push({ dir: "up", name: n });
    if (j > was && i < is) out.push({ dir: "down", name: n });
  });
  const away = (o: Overtake) => Math.abs(now.indexOf(o.name) - is);
  return out.sort((a, b) => (a.dir === b.dir ? away(a) - away(b) : a.dir === "up" ? -1 : 1));
}

/** One run of Iris's line. `strong` is bold; `tone` colours it (up green, down red). */
export interface IrisSegment { text: string; strong?: boolean; tone?: "up" | "down" }
/** One call chip. `text` is everything it says, as the screen shows it. */
export interface CallChip { dir: "up" | "down" | "swap" | "more"; text: string }
export interface Call { line: IrisSegment[]; chips: CallChip[] }
/** The mock's call. Good news first: at most two "You passed …" (one when there is also a
 *  loss), one loss, then "+N more passed". Iris speaks the lead call; the rest are chips.
 *  - A loss while I am past the line (my lane ≤ zone): [strong "<X> passed you,"] " but you're
 *    still past the warp line."; its chip form is swap "<X> passed you · still past the line".
 *  - A gain and a loss: [strong up "You passed <A>,"] " " [strong down "and <B> passed you!"]
 *    " " takeBackLine(toPass(me, B)).
 *  - A loss alone: [strong down "<B> just passed you!"] " " takeBackLine(…). When `since` is a
 *    weekday (the snapshot is 24 hours old or more), "Since <day>, <B> passed you!" instead.
 *  - A gain alone, while chasing: [strong up "You passed <A>!"] " Next up: <rival>, <n> <chip>."
 *  - Otherwise the chase's iris line, one plain segment.
 *  Chips: up "You passed <X>"; down "<X> passed you · <toPass(me, X)> back"; more "+N more
 *  passed". The lead call (and the gain named beside a loss) is never repeated as a chip.
 *  A start or solo chase never calls anything. */
export function commsCall<T extends Racer>(o: {
  chase: Chase<T>; calls: Overtake[]; ships: Ship<T>[]; me: Ship<T>; zone: number; round: number; since: string | null;
}): Call {
  const { chase: ch, ships, me, round } = o;
  const line: IrisSegment[] = [{ text: ch.iris }];
  if (ch.kind === "start" || ch.kind === "solo") return { line, chips: [] };
  const name = (s: Ship<T>) => nameIn(s, ships);
  const past = me.lane <= o.zone;
  const known = o.calls.flatMap((c) => {
    const s = ships.find((x) => x.name === c.name);
    return s ? [{ dir: c.dir, s }] : [];
  });
  const ups = known.filter((c) => c.dir === "up"), downs = known.filter((c) => c.dir === "down");
  const shown = [...ups.slice(0, downs.length ? 1 : 2), ...downs.slice(0, 1)];
  const more = ups.length - shown.filter((c) => c.dir === "up").length;
  const spoken = new Set<(typeof known)[number]>();
  let said = line;
  if (downs.length) {
    const b = downs[0];
    spoken.add(b);
    const back = ` ${takeBackLine(toPass(me, b.s), round)}`;
    if (past) said = [{ text: `${name(b.s)} passed you,`, strong: true }, { text: " but you're still past the warp line." }];
    else if (ups.length) {
      const a = ups[0];
      spoken.add(a);
      said = [{ text: `You passed ${name(a.s)},`, strong: true, tone: "up" }, { text: " " },
        { text: `and ${name(b.s)} passed you!`, strong: true, tone: "down" }, { text: back }];
    } else {
      const lead = o.since ? `Since ${o.since}, ${name(b.s)} passed you!` : `${name(b.s)} just passed you!`;
      said = [{ text: lead, strong: true, tone: "down" }, { text: back }];
    }
  } else if (ups.length && ch.kind === "pass" && ch.rival && ch.n !== null) {
    const a = ups[0];
    spoken.add(a);
    said = [{ text: `You passed ${name(a.s)}!`, strong: true, tone: "up" },
      { text: ` Next up: ${name(ch.rival)}, ${fmtLumens(ch.n)} ${ch.chip}.` }];
  }
  const chips = shown.filter((c) => !spoken.has(c)).map((c): CallChip => (
    c.dir === "up" ? { dir: "up", text: `You passed ${name(c.s)}` }
      : past ? { dir: "swap", text: `${name(c.s)} passed you · still past the line` }
      : { dir: "down", text: `${name(c.s)} passed you · ${fmtLumens(toPass(me, c.s))} back` }));
  if (more > 0) chips.push({ dir: "more", text: `+${more} more passed` });
  return { line: said, chips };
}

/** The device's memory of my league's lane order, for the overtake call (localStorage). */
export const SEEN_KEY = "eyebot_league_seen";
export interface Seen { week: string; division: number; order: string[]; at: number }
/** The SGT calendar day of `now`, "YYYY-MM-DD". */
export function sgtDay(now: Date): string { return new Date(now.getTime() + SGT_OFFSET).toISOString().slice(0, 10); }
/** The league week `now` is in: the SGT Monday that starts it, "YYYY-MM-DD". */
export function weekKey(now: Date): string {
  const d = new Date(now.getTime() + SGT_OFFSET);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - sinceMonday)).toISOString().slice(0, 10);
}
/** The saved order, or null when it is unreadable, from another week or another division. */
export function readSeen(raw: string | null, week: string, division: number): Seen | null {
  if (!raw) return null;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== "object") return null;
  const s = v as Partial<Seen>;
  if (s.week !== week || s.division !== division) return null;
  if (!Array.isArray(s.order) || !s.order.every((n) => typeof n === "string")) return null;
  if (typeof s.at !== "number" || !Number.isFinite(s.at)) return null;
  return { week, division, order: s.order, at: s.at };
}
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** null when the snapshot is under 24 hours old (Iris may say "just"); otherwise the SGT
 *  weekday it was taken on, "Tuesday". */
export function sinceLabel(at: number, now: number): string | null {
  return now - at < DAY ? null : WEEKDAYS[new Date(at + SGT_OFFSET).getUTCDay()];
}

/** The full opening plays once per SGT day; this key holds the sgtDay() it last played. */
export const OPENING_KEY = "eyebot_league_opening";

/** The duel's one screen-reader line (the lock's table):
 *  pass  "You, 3,150 Lumens, against Marcus Tay, 3,210: 61 to pass."
 *  warp  "You, 0 Lumens, against Daniel Ong, 25: 1 to warp."
 *  hold  "You, 3,980 Lumens, ahead of Mei Xin Chua, 3,940: 40 clear."
 *  level "You, 3,980 Lumens, level with Mei Xin Chua."
 *  start "You, 0 Lumens. Nobody has scored yet: 1 to lead."
 *  top lead or solo, alone "You, 4,000 Lumens, leading <league>." (`league` is the optional
 *  fourth argument; without it the line says "leading your league.")
 *  Names through nameIn(). */
export function duelLabel<T extends Racer>(me: Ship<T>, ch: Chase<T>, ships: Ship<T>[], league?: string): string {
  const you = `You, ${fmtLumens(me.xp)} Lumens`;
  if (ch.kind === "start") return `${you}. Nobody has scored yet: 1 to lead.`;
  const r = ch.rival;
  if (!r || ch.n === null) return `${you}, leading ${league ?? "your league"}.`;
  const them = nameIn(r, ships);
  if (ch.kind === "hold") {
    return ch.n === 0 ? `${you}, level with ${them}.` : `${you}, ahead of ${them}, ${fmtLumens(r.xp)}: ${fmtLumens(ch.n)} clear.`;
  }
  return `${you}, against ${them}, ${fmtLumens(r.xp)}: ${fmtLumens(ch.n)} ${ch.chip}.`;
}
/** One lane's screen-reader line (the lock's table), with no trailing full stop:
 *  ahead of me     "5th, Marcus Tay, 3,210 Lumens, 61 to pass"
 *  past the line   "1st, Aisha Rahman, 4,820 Lumens, past the warp line, 1,671 to pass"
 *  me              "6th, Siti Hajar (you), 3,150 Lumens"
 *  behind me       "7th, Jun Hao Lim, 2,110 Lumens, 1,040 behind you"
 *  on 0            "Rachel Koh, on the grid" (me: "Siti Hajar (you), on the grid")
 *  replay          "3rd, Mei Xin Chua, 3,640 Lumens last week, past the warp line" (no relation)
 *  Raw names here: the lane says who it is. */
export function laneLabel<T extends Racer>(o: { ship: Ship<T>; me: Ship<T> | null; zone: number; replay: boolean }): string {
  const { ship: s, me, replay } = o;
  const mine = me !== null && s.lane === me.lane;
  const who = `${s.name}${mine ? " (you)" : ""}`;
  if (s.xp <= 0) return `${who}, on the grid`;
  const past = s.lane <= o.zone ? ", past the warp line" : "";
  const rel = replay || !me || mine ? ""
    : s.lane < me.lane ? `, ${fmtLumens(toPass(me, s))} to pass` : `, ${fmtLumens(me.xp - s.xp)} behind you`;
  return `${ord(s.lane)}, ${who}, ${fmtLumens(s.xp)} Lumens${replay ? " last week" : ""}${past}${rel}`;
}

export interface CohortRow<T extends Racer = Racer> {
  entry: T;
  /** "#8", or "–" for a student on 0 (who has no place yet). */
  rank: string;
  /** 1–3 only on an unfiltered list of 3 or more, and only above 0. */
  medal: 1 | 2 | 3 | null;
}
/** The whole cohort, in the order given (the server's). Ranks are positions (#1, #2, …), so a
 *  filtered list renumbers; a filtered list has no medals. */
export function cohortRows<T extends Racer>(entries: T[], o: { filtered: boolean }): CohortRow<T>[] {
  const medals = !o.filtered && entries.length >= 3;
  return entries.map((entry, i) => ({
    entry,
    rank: entry.xp > 0 ? `#${i + 1}` : "–",
    medal: medals && entry.xp > 0 && i < 3 ? ((i + 1) as 1 | 2 | 3) : null,
  }));
}
export type CohortItem<T extends Racer = Racer> = { kind: "row"; row: CohortRow<T> } | { kind: "fold"; count: number };
/** The phone's short list: the top 3, then my row and two either side, with a fold for each
 *  gap and none at the end ("Show all N" closes it instead). Every row when there are ≤ 8, or
 *  when I am not in the list, the top 8. */
export function cohortWindow<T extends Racer>(rows: CohortRow<T>[]): CohortItem<T>[] {
  const mine = rows.findIndex((r) => r.entry.is_you);
  if (rows.length <= 8 || mine < 0) return rows.slice(0, 8).map((row) => ({ kind: "row", row }));
  const items: CohortItem<T>[] = [];
  let next = 0;
  rows.forEach((row, i) => {
    if (i >= 3 && Math.abs(i - mine) > 2) return;
    if (i > next) items.push({ kind: "fold", count: i - next });
    items.push({ kind: "row", row });
    next = i + 1;
  });
  return items;
}

/** A row of last week's field, as GET /api/league/result sends it (`field`). */
export interface FieldRow {
  name: string; rank_final: number; xp_final: number;
  outcome: "promoted" | "held" | "placed"; is_you: boolean; avatar_config: unknown;
}
/** Last week's field as ships, sorted by rank_final: xp = xp_final, lane = its position on the
 *  list (1, 2, 3…). A student who hid since the close leaves a hole in rank_final, and the zone,
 *  the scale and the window all count positions, so the lane must be one too; rank_final stays
 *  on the row for what the replay says (the place tab, the lane's line, Iris's finish). */
export function fieldShips(field: FieldRow[]): Ship<FieldRow & Racer>[] {
  return [...field].sort((a, b) => a.rank_final - b.rank_final).map((r, i) => ({ ...r, xp: r.xp_final, lane: i + 1 }));
}
/** The result card's stamp: "Promoted", "Placed" (top 3 of the top league), else my finish,
 *  ord(rank_final) ("6th"). Never "held". */
export function resultStamp(outcome: FieldRow["outcome"], rankFinal: number | null): string {
  if (outcome === "promoted") return "Promoted";
  if (outcome === "placed") return "Placed";
  // An older result row with no rank still gets a finish, never "held".
  return rankFinal && rankFinal > 0 ? ord(rankFinal) : "Finished";
}
/** Iris's final call over the replay: [strong "<me> finishes <ord> in <league>!"] then, when
 *  there is a next league and someone went up, " <A>, <B> and <C> warp up to <next>." (me
 *  named "You" never; promoted students by name, joined "A, B and C"). */
export function finishCall(field: FieldRow[], league: string, next: string | null): IrisSegment[] {
  const ships = fieldShips(field);
  const me = ships.find((s) => s.is_you);
  const line: IrisSegment[] = me ? [{ text: `${me.name} finishes ${ord(me.rank_final)} in ${league}!`, strong: true }] : [];
  const up = next ? ships.filter((s) => s.outcome === "promoted").map((s) => s.name) : [];
  if (up.length) {
    const names = up.length === 1 ? up[0] : `${up.slice(0, -1).join(", ")} and ${up[up.length - 1]}`;
    line.push({ text: `${line.length ? " " : ""}${names} ${up.length === 1 ? "warps" : "warp"} up to ${next}.` });
  }
  return line;
}
