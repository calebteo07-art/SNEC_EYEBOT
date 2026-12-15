/* The check-in's streak line and skip cost, the parts that are pure (docs/design-locks.md,
   "Tap in at the Iris Line", acceptance criterion 4).
   Run: node --experimental-strip-types frontend/tests/checkin_line_logic.mjs

   Every case starts from a check-in HISTORY and the date, not from a hand-written payload:
   a small port of tools/gamification/streak.py turns the history into the exact
   `streak_detail` /api/progress would send (current, freezes, the week and month cells).
   So each assertion is about the engine's rules, with the clock pinned. */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";

const { buildLine, skipCost, sgtToday, dayLabel, isWeekend, TIERS } = await import(
  "../src/components/checkin/line.ts"
);

// ── A port of the engine, enough to build streak_detail from a history ────────────────────
const DAY_MS = 86_400_000;
const ms = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const add = (d, n) => iso(ms(d) + n * DAY_MS);
const wd = (d) => new Date(ms(d)).getUTCDay(); // 0 Sun .. 6 Sat
const weekday = (d) => wd(d) >= 1 && wd(d) <= 5;
const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function missedWeekdays(last, today) {
  let n = 0;
  for (let d = add(last, 1); d < today; d = add(d, 1)) if (weekday(d)) n++;
  return n;
}
function replay(history) {
  let streak = 0, freezes = 0, best = 0, last = null;
  for (const d of [...new Set(history)].sort()) {
    if (last === null) streak = 1;
    else {
      const missed = missedWeekdays(last, d);
      if (missed === 0) streak += 1;
      else if (missed === 1 && freezes > 0) { streak += 1; freezes -= 1; }
      else streak = 1;
    }
    if (streak % 5 === 0) freezes = Math.min(1, freezes + 1);
    best = Math.max(best, streak);
    last = d;
  }
  return { streak, freezes, best, last };
}
function cell(d, today, done) {
  const state = !weekday(d) ? (done.has(d) ? "rest-done" : "rest")
    : done.has(d) ? "done" : d === today ? "today" : d < today ? "missed" : "upcoming";
  return { day: NAMES[wd(d)], date: d, state };
}
/** streak_detail exactly as tools/progress/get_progress.py::_streak_detail builds it. */
function detailFor(today, history, { month = true } = {}) {
  const done = new Set(history);
  const r = replay(history);
  const doneToday = done.has(today);
  let current = r.streak;
  const tolerance = r.freezes > 0 ? 1 : 0;
  if (current > 0 && r.last !== null && today > r.last && missedWeekdays(r.last, today) > tolerance) current = 0;
  const monday = add(today, -((wd(today) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => cell(add(monday, i), today, done));
  const first = today.slice(0, 8) + "01";
  const days = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).getUTCDate();
  const monthCells = Array.from({ length: days }, (_, i) => cell(add(first, i), today, done));
  const next = TIERS.find(([n]) => n > current);
  return {
    current, best: Math.max(r.best, current), freezes: r.freezes, done_today: doneToday,
    week, ...(month ? { month: monthCells } : {}),
    tier: "", next_tier: next ? next[1] : null, to_next: next ? next[0] - current : 0,
  };
}
const kinds = (line) => line.stops.map((s) => s.kind + (s.code != null ? `:${s.code}` : ""));
const stop = (line, date) => line.stops.find((s) => s.key === date);

// ── 0. The tier table is the engine's, read from the engine itself ───────────────────────
const py = readFileSync(path.resolve(import.meta.dirname, "../../tools/gamification/streak.py"), "utf8");
const pyTiers = [...py.matchAll(/\((\d+),\s*"([^"]+)"\)/g)].map((m) => [Number(m[1]), m[2]]);
assert.deepStrictEqual(TIERS.map(([n, name]) => [n, name]), pyTiers, "TIERS mirrors streak.py");

// ── 1. Dates are Singapore's, and labels read like station plates ─────────────────────────
assert.strictEqual(sgtToday(Date.parse("2026-12-14T16:00:00Z")), "2026-12-15", "SGT midnight is the new day");
assert.strictEqual(sgtToday(Date.parse("2026-12-14T15:59:59Z")), "2026-12-14");
assert.strictEqual(dayLabel("2026-12-15"), "TUE 15");
assert.strictEqual(isWeekend("2026-12-19"), true);
assert.strictEqual(isWeekend("2026-12-18"), false);

// ── 2. The approved mock: streak 11, a bus bridged Fri 11, today Tue 15 ───────────────────
const T = "2026-12-15";
const H1 = ["2026-11-27", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
  "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-14"];
const d1 = detailFor(T, H1);
assert.strictEqual(d1.current, 11, "fixture: the engine says 11 before today");
assert.strictEqual(d1.freezes, 0, "fixture: the bus was spent bridging Fri 11");
const l1 = buildLine({ today: T, detail: d1, tapped: false });
assert.deepStrictEqual(kinds(l1), [
  "start", "done:9", "done:10", "bridged", "rest", "rest", "done:11", "today:12",
  "next:13", "next:14", "next:15", "rest-next", "rest-next", "next:16", "gap", "next:20",
], "six days back, today, six ahead, then the next tier");
assert.strictEqual(l1.stops[0].label, "IR 1 to 8", "the stops before the window fold into one stub");
assert.strictEqual(stop(l1, "2026-12-10").tier, "20/20 Vision", "a passed tier is an interchange");
assert.strictEqual(stop(l1, "2026-12-14").train, true, "the train waits one stop back");
assert.strictEqual(l1.stops.filter((s) => s.train).length, 1, "one train");
assert.strictEqual(stop(l1, T).flag, "Today");
assert.strictEqual(stop(l1, "2026-12-18").earn, true, "the 15th stop banks a bus");
assert.strictEqual(l1.stops.filter((s) => s.earn).length, 1, "only every 5th stop earns");
assert.strictEqual(l1.stops.at(-2).label, "3 stops");
assert.strictEqual(l1.stops.at(-1).day, "FRI 25", "the far tier is dated by weekdays");
assert.strictEqual(l1.stops.at(-1).tier, "Eagle Eye");
assert.deepStrictEqual(l1.next, { name: "Eagle Eye", stops: 9 }, "today's stop is one of the nine");
assert.strictEqual(l1.todayCode, 12, "before the tap: the streak plus one");
assert.strictEqual(l1.bank, false);
assert.strictEqual(l1.waiting, false);
assert.strictEqual(skipCost(T, d1), "No bridging bus left: skipping restarts your line");

// In flight: tapped, the progress refetch not back yet. Today lights, its number is hidden.
const l1f = buildLine({ today: T, detail: d1, tapped: true });
assert.strictEqual(stop(l1f, T).kind, "lit");
assert.strictEqual(stop(l1f, T).code, null, "never guess the server's count");
assert.strictEqual(l1f.todayCode, null);
assert.strictEqual(stop(l1f, T).train, true, "the train has rolled into today");
assert.strictEqual(stop(l1f, "2026-12-14").train, undefined);
assert.deepStrictEqual(l1f.next, { name: "Eagle Eye", stops: 8 });
assert.strictEqual(l1f.bank, false, "a bus banked further up the line is not in hand today");

// Refetched: the server counted today.
const d1a = detailFor(T, [...H1, T]);
const l1a = buildLine({ today: T, detail: d1a, tapped: true });
assert.strictEqual(stop(l1a, T).code, 12, "the stamp's code is the server's count");
assert.strictEqual(l1a.todayCode, 12);
assert.strictEqual(l1a.bank, false, "no bus in hand after tapping in");
assert.deepStrictEqual(kinds(l1a).slice(0, 8), kinds(l1).slice(0, 7).concat("lit:12"), "the past is unchanged");

// ── 3. A bus waiting: yesterday missed, a bus in hand ─────────────────────────────────────
const T2 = "2026-12-16";
const H2 = [...H1.slice(0, -1), "2026-12-11", "2026-12-14"];
const d2 = detailFor(T2, H2);
assert.deepStrictEqual([d2.current, d2.freezes], [12, 1], "fixture: 12, one bus");
const l2 = buildLine({ today: T2, detail: d2, tapped: false });
assert.strictEqual(stop(l2, "2026-12-15").kind, "wait", "the bus waits at the closed stop");
assert.strictEqual(stop(l2, "2026-12-14").train, true);
assert.strictEqual(l2.waiting, true);
assert.strictEqual(l2.bank, false, "a waiting bus is not also a bus in hand");
assert.strictEqual(l2.todayCode, 13);
assert.strictEqual(stop(l2, "2026-12-18").earn, true, "the bus is spent today, so 15 earns one");
assert.strictEqual(skipCost(T2, d2), "Your bus is covering the day you missed: skipping restarts your line");
const l2f = buildLine({ today: T2, detail: d2, tapped: true });
assert.strictEqual(stop(l2f, "2026-12-15").kind, "bridged", "tapping in carries the line over");
const l2a = buildLine({ today: T2, detail: detailFor(T2, [...H2, T2]), tapped: true });
assert.strictEqual(stop(l2a, "2026-12-15").kind, "bridged");
assert.strictEqual(stop(l2a, T2).code, 13);

// A bus in hand and nothing missed: the chip shows, skipping today is covered.
const T3 = "2026-12-14";
const H3 = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
const d3 = detailFor(T3, H3);
assert.deepStrictEqual([d3.current, d3.freezes], [5, 1], "fixture: Sat 12 counted and banked a bus");
const l3 = buildLine({ today: T3, detail: d3, tapped: false });
assert.strictEqual(l3.bank, true, "1 bridging bus ready");
assert.strictEqual(skipCost(T3, d3), "Your bridging bus covers today");
// Rest done: a weekend check-in is a full stop with its own number.
assert.strictEqual(stop(l3, "2026-12-12").kind, "done");
assert.strictEqual(stop(l3, "2026-12-12").code, 5);
assert.strictEqual(stop(l3, "2026-12-12").tier, "Clear View");
assert.strictEqual(stop(l3, "2026-12-13").kind, "rest");
assert.strictEqual(stop(l3, "2026-12-10").tier, "First Light");
assert.strictEqual(stop(l3, "2026-12-08").code, 1);
assert.strictEqual(stop(l3, "2026-12-08").fresh, true, "IR 1 starts the line");
assert.strictEqual(l3.stops[0].kind, "done", "no stub when IR 1 is on screen");
assert.strictEqual(stop(l3, "2026-12-12").train, true, "the train waits at the weekend stop");
// A bus already held: the next 5th stop banks nothing (one at most).
assert.strictEqual(stop(l3, "2026-12-18").code, 10);
assert.strictEqual(stop(l3, "2026-12-18").tier, "20/20 Vision");
assert.strictEqual(stop(l3, "2026-12-18").earn, undefined, "the engine holds one bus at most");
// Six days back means six: a seventh day folds into the stub.
const l3b = buildLine({ today: T3, detail: detailFor(T3, ["2026-12-07", ...H3]), tapped: false });
assert.strictEqual(l3b.stops[0].kind, "start");
assert.strictEqual(l3b.stops[0].label, "IR 1");
assert.strictEqual(l3b.stops.filter((s) => s.key < T3 && s.kind !== "start").length, 6);
assert.strictEqual(l3.stops.filter((s) => s.kind === "gap").length, 0, "the next tier is in the window");

// ── 4. The line broke: no bus, two weekdays missed ────────────────────────────────────────
const H4 = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];
const d4 = detailFor(T, H4);
assert.strictEqual(d4.current, 0, "fixture: a lapsed streak reads as 0");
const l4 = buildLine({ today: T, detail: d4, tapped: false });
assert.deepStrictEqual(kinds(l4).slice(0, 6), ["gone", "gone", "gone", "gone", "missed", "today:1"]);
assert.strictEqual(l4.stops[3].end, true, "a buffer ends the old line");
assert.strictEqual(l4.stops[4].note, "2 missed", "the missed run folds into one stop");
assert.strictEqual(l4.stops[4].day, "FRI 11");
assert.strictEqual(stop(l4, T).fresh, true);
assert.strictEqual(stop(l4, T).flag, "New line");
assert.strictEqual(l4.stops.some((s) => s.kind === "gone" && s.code != null), false, "an old line's codes are unknown, so none is drawn");
assert.deepStrictEqual(l4.next, { name: "First Light", stops: 3 });
assert.strictEqual(skipCost(T, d4), null, "nothing to lose: no cost line");

// ── 5. A first ever check-in ──────────────────────────────────────────────────────────────
const d5 = detailFor(T, []);
const l5 = buildLine({ today: T, detail: d5, tapped: false });
assert.strictEqual(l5.stops[0].key, T, "no stop drawn before the first check-in, missed or not");
assert.strictEqual(stop(l5, T).code, 1);
assert.strictEqual(stop(l5, T).flag, "Today", "a first line is not a NEW line");
assert.strictEqual(stop(l5, "2026-12-17").tier, "First Light");
assert.strictEqual(stop(l5, "2026-12-21").code, 5);
assert.strictEqual(stop(l5, "2026-12-21").earn, true);
assert.deepStrictEqual(l5.next, { name: "First Light", stops: 3 });

// ── 6. A tier reached today ───────────────────────────────────────────────────────────────
const H6 = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08",
  "2026-12-09", "2026-12-10", "2026-12-11"];
const d6 = detailFor(T3, H6);
assert.strictEqual(d6.current, 9);
const l6 = buildLine({ today: T3, detail: d6, tapped: false });
assert.strictEqual(stop(l6, T3).tier, "20/20 Vision", "today is the interchange");
assert.strictEqual(l6.reached, null, "not reached until tapped");
assert.deepStrictEqual(l6.next, { name: "20/20 Vision", stops: 1 });
const l6a = buildLine({ today: T3, detail: detailFor(T3, [...H6, T3]), tapped: true });
assert.strictEqual(l6a.reached, "20/20 Vision");
assert.deepStrictEqual(l6a.next, { name: "Eagle Eye", stops: 10 });

// ── 7. A weekend today ────────────────────────────────────────────────────────────────────
const T7 = "2026-12-19";
const d7 = detailFor(T7, ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
assert.strictEqual(skipCost(T7, d7), "Weekend: skipping is free");
const l7 = buildLine({ today: T7, detail: d7, tapped: false });
assert.strictEqual(l7.todayCode, 6, "a weekend tap-in still adds a stop");
assert.strictEqual(stop(l7, "2026-12-20").kind, "rest-next");

// ── 8. No stop for a day with no data ─────────────────────────────────────────────────────
const d8 = detailFor(T2, H2, { month: false }); // an old payload: the week only
const l8 = buildLine({ today: T2, detail: d8, tapped: false });
assert.strictEqual(l8.stops[0].kind, "start", "the line runs back past the data: a stub");
assert.strictEqual(l8.stops[0].label, "IR 1 to 11");
assert.deepStrictEqual(kinds(l8).slice(1, 4), ["done:12", "wait", "today:13"]);
// The first of the month is a Monday and nothing earlier is known: say nothing about skip.
const T9 = "2027-02-01";
const d9 = detailFor(T9, ["2027-01-28", "2027-01-29"]);
assert.strictEqual(d9.current, 2);
assert.strictEqual(skipCost(T9, d9), null, "unknown is not a cost");
const l9 = buildLine({ today: T9, detail: d9, tapped: false });
assert.deepStrictEqual(kinds(l9).slice(0, 2), ["start", "today:3"]);

// Progress unreadable: today alone, from the status streak, no tier chip.
const l10 = buildLine({ today: T, detail: null, tapped: false, fallbackStreak: 4 });
assert.deepStrictEqual(kinds(l10), ["today:5"]);
assert.strictEqual(l10.next, null, "never '0 stops'");
assert.strictEqual(skipCost(T, null), null);
const l10t = buildLine({ today: T, detail: null, tapped: true, fallbackStreak: 4 });
assert.deepStrictEqual(kinds(l10t), ["lit"], "after the tap with no progress, the number stays hidden");
assert.deepStrictEqual(kinds(buildLine({ today: T, detail: null, tapped: false })), ["today"]);

console.log("checkin_line_logic: all assertions passed");
