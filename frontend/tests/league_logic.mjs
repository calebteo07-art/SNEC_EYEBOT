/* Pure unit test for the League's client math, components/league/league.ts. The module is
   dependency-free so it runs under Node's type stripping:
     node --experimental-strip-types frontend/tests/league_logic.mjs

   Two halves.
   - The carried-over helpers, pinned by the things that bit me in review: the SGT week close (a
     viewer-local countdown drifts by up to 15 h), the league slice (the board lists the whole
     cohort, so the race is recovered from a mixed list), and "no snapshot" vs "no change".
   - Starlane Duel (docs/design-locks.md, "Starlane Duel" Phase 6): every pure decision the screen
     makes, built from the lock's acceptance criteria 2–8 and 21 and from the approved mock's states
     (.tmp/league/mock/duel.html over .tmp/league/mock/data.js, whose boards are ported below). The
     golden numbers were measured off that mock; where the lock and the mock disagree, the lock wins.

   Each case runs on its own, so one broken rule reports as one failure, not a dead file. */
import nodeAssert from "node:assert";
import {
  msToWeekClose, countdownLabel, arrowFor, leagueRanks, nextDivisionName, nextRungPayoff,
  DIVISION_NAMES,
  ord, fmtLumens, multLabel, shipsOf, leagueRound, LEAGUE_THREAT_GAP, toPass, zoneOf,
  lanePosition, laneWindow, chase, chipLabel, nameIn, roundsLine, takeBackLine, overtakes,
  commsCall, SEEN_KEY, sgtDay, weekKey, readSeen, sinceLabel, OPENING_KEY, duelLabel, laneLabel,
  cohortRows, cohortWindow, fieldShips, resultStamp, finishCall,
} from "../src/components/league/league.ts";

// Every assertion is counted, so the summary says how much was actually checked.
let checks = 0;
const assert = Object.fromEntries(
  ["strictEqual", "deepStrictEqual", "notStrictEqual", "ok", "match", "doesNotMatch"].map((k) => [
    k, (...a) => { checks++; return nodeAssert[k](...a); },
  ]),
);
const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/* ═══ Fixtures: the mock's boards (data.js), trimmed to what the logic reads ═══ */
const MULTS = [1, 1.1, 1.25, 1.5, 2];
// [name, role, division, xp]
const COHORT = [
  ["Arjun Pillai", "OT", 3, 6120], ["Kavya Menon", "OA", 3, 5400], ["Aisha Rahman", "OA", 2, 4820],
  ["Daniel Ong", "OT", 2, 4310], ["Priya Nair", "PSA", 2, 3980], ["Mei Xin Chua", "OA", 2, 3640],
  ["Marcus Tay", "OT", 2, 3210], ["Siti Hajar", "OA", 2, 3150], ["Bryan Lee", "PSA", 3, 2900],
  ["Farid Abdullah", "OT", 1, 2760], ["Jun Hao Lim", "OT", 2, 2110], ["Hui Min Goh", "OA", 1, 1880],
  ["Student", "", 2, 1420], ["Rachel Koh", "OA", 2, 980], ["Nadia Yusof", "PSA", 1, 640],
  ["Wei Ling Tan", "OA", 1, 0],
];
const EMBER = ["Ong Shu Ting", "Muhammad Irfan", "Clara Wee", "Lim Wei Jie", "Divya Krishnan", "Ethan Goh",
  "Nurul Huda", "Tan Jia Hui", "Rahul Menon", "Chloe Ang", "Haziq Rahman", "Lee Xin Yi", "Sarah Fernandez",
  "Ng Jun Wei", "Aqilah Salleh", "Joshua Tan", "Kavitha Raj", "Teo Hui Wen", "Amir Hamzah", "Nur Aisyah Binte Rahim",
  "Gabriel Lim", "Shalini Devi", "Koh Zhi Hao", "Farah Nadhirah", "Ryan Chua", "Yap Pei Shan", "Arif Iskandar",
  "Megan Sim", "Siva Kumar", "Low Kai Xuan", "Hannah Yeo", "Zul Hakim", "Natalie Chan", "Pooja Nair",
  "Chen Yu Xuan", "Ilyas Ahmad", "Grace Toh", "Vikram Singh", "Jasmine Lau", "Danish Aziz", "Elaine Foo"];
const emberRows = (xpAt) => EMBER.map((n, i) => [n, ["OA", "OT", "PSA"][i % 3], 1, xpAt(i)]);
// What the device saw on the last visit (Volt's lane order then).
const LAST_SEEN_RACE = ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua", "Jun Hao Lim", "Siti Hajar",
  "Marcus Tay", "Student", "Rachel Koh"];
// Last week's final Volt, as GET /api/league/result sends `field`.
const LAST_WEEK = [["Aisha Rahman", 5210], ["Daniel Ong", 4630], ["Mei Xin Chua", 3980], ["Priya Nair", 3720],
  ["Marcus Tay", 3105], ["Siti Hajar", 2840], ["Jun Hao Lim", 2260], ["Student", 1500], ["Rachel Koh", 760]];
const lastWeek = (me, promote = 3) => LAST_WEEK.map(([name, xp], i) => ({
  name, rank_final: i + 1, xp_final: xp, outcome: i < promote ? "promoted" : "held", is_you: name === me,
  avatar_config: null,
}));

// The server's order: (-Lumens, name.lower()) in code-point order (tools/gamification/leaderboard.py
// rank_entries). data.js sorted with localeCompare; for its plain names the order is the same.
// Its promote_count, as tools/gamification/league.py rules it.
const serverName = (a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; };
function entriesOf(rows, you) {
  rows.sort((a, b) => b[3] - a[3] || serverName(a[0], b[0]));
  return rows.map(([name, role, division, xp], i) => ({ rank: i + 1, name, role, division, xp, is_you: name === you }));
}
function payload(entries, division) {
  const pool = entries.filter((e) => e.division === division).length;
  return { entries, division, promote_count: division >= 5 || pool <= 1 ? 0 : Math.min(pool - 1, 3) };
}
function board(view) {
  let rows = COHORT.map((r) => [...r]);
  let you = "Siti Hajar", division = 2;
  if (view === "hold") {
    you = "Priya Nair";
    rows = rows.map((r) => (r[0] === "Mei Xin Chua" ? [r[0], r[1], r[2], 3940] : r));
  }
  if (view === "safe") you = "Daniel Ong";
  if (view === "slip") you = "Jun Hao Lim";
  if (view === "small") {
    rows = rows.map((r) => (r[2] === 3 ? [r[0], r[1], 4, r[0] === "Bryan Lee" ? 5150 : r[3]] : r));
    you = "Bryan Lee"; division = 4;
  }
  if (view === "prism") { rows = rows.map((r) => (r[2] === 2 || r[2] === 3 ? [r[0], r[1], 5, r[3]] : r)); division = 5; }
  if (view === "early") {
    const early = { "Aisha Rahman": 40, "Daniel Ong": 25, "Arjun Pillai": 30 };
    rows = rows.map((r) => [r[0], r[1], r[2], early[r[0]] ?? 0]);
  }
  if (view === "summit") { rows = rows.map((r) => (r[2] === 3 ? [r[0], r[1], 5, r[3]] : r)); you = "Kavya Menon"; division = 5; }
  if (view === "monday") rows = rows.map((r) => [r[0], r[1], r[2], 0]);
  if (view.startsWith("ember")) {
    const early = view === "ember-early";
    rows = rows.concat(emberRows((i) => (early ? [80, 60, 45, 30, 20, 10][i] ?? 0 : i < 32 ? 3300 - i * 100 - (i % 3) * 17 : 0)));
    if (early) rows = rows.map((r) => (EMBER.includes(r[0]) ? r : [r[0], r[1], r[2], 0]));
    you = view === "ember-hold" ? EMBER[2] : EMBER[19];
    division = 1;
  }
  if (view === "solar" || view === "solar-hold") {
    const up = ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua", "Marcus Tay"];
    rows = rows.map((r) => (up.includes(r[0]) ? [r[0], r[1], 3, view === "solar-hold" && r[0] === "Daniel Ong" ? 4700 : r[3]] : r));
    you = view === "solar" ? "Marcus Tay" : "Aisha Rahman";
    division = 3;
  }
  return payload(entriesOf(rows, you), division);
}
// A made-up league: [name, xp] rows, all in one division.
const custom = (division, rows, you) => payload(entriesOf(rows.map(([n, xp]) => [n, "OA", division, xp]), you), division);

// Everything the screen derives from one read, the way the screen will derive it.
function duel(b, { hidden = false } = {}) {
  const ships = shipsOf(b.entries, b.division);
  const me = hidden ? null : ships.find((s) => s.is_you) ?? null;
  const next = nextDivisionName(b.division);
  const ctx = {
    promote: b.promote_count, top: next === null, round: leagueRound(MULTS[b.division - 1]),
    league: DIVISION_NAMES[b.division - 1], next, nextMult: nextRungPayoff(b.division, MULTS)?.mult ?? null,
  };
  const zone = zoneOf(ships, ctx.promote);
  const ch = chase(ships, me, ctx);
  const scale = lanePosition(ships, { zone, promote: ctx.promote, round: ctx.round, top: ctx.top });
  return { b, ships, me, ctx, zone, ch, scale, round: ctx.round };
}
const VIEWS = ["race", "hold", "safe", "slip", "small", "prism", "summit", "early", "monday", "ember",
  "ember-hold", "ember-early", "solar", "solar-hold"];
const at = (d, name) => d.ships.find((s) => s.name === name);
const text = (segs) => segs.map((s) => s.text).join("");
// A lane window as a line: lane numbers, and folds as [count, g = all on the grid, t = the tail].
const shape = (items) => items.map((it) => (it.kind === "lane" ? String(it.ship.lane)
  : `[${it.count}${it.grid ? "g" : ""}${it.tail ? "t" : ""}]`)).join(" ");

/* ═══ Carried over ═══ */

test("nextRungPayoff reads the server's own ladder", () => {
  // A hard-coded copy of the economy drifts the first time it is retuned — silently, because
  // a wrong multiplier still renders. These all read `multipliers` from the payload.
  assert.deepStrictEqual(nextRungPayoff(2, [1, 1.1, 1.25, 1.5, 2]), { name: "Solar", mult: "×1.25" });
  assert.deepStrictEqual(nextRungPayoff(1, [1, 1.1, 1.25, 1.5, 2]), { name: "Volt", mult: "×1.1" });
  assert.deepStrictEqual(nextRungPayoff(3, [1, 1.1, 1.25, 1.5, 2]), { name: "Nova", mult: "×1.5" });
  // Trailing zeros make a game number look like a currency: ×2, never ×2.00.
  assert.deepStrictEqual(nextRungPayoff(4, [1, 1.1, 1.25, 1.5, 2]), { name: "Prism", mult: "×2" });
  assert.strictEqual(nextRungPayoff(5, [1, 1.1, 1.25, 1.5, 2]), null);  // the summit pays into nothing
  assert.strictEqual(nextRungPayoff(2, []), null);          // older server: no road, so no claim
  assert.strictEqual(nextRungPayoff(2, [1, 1.1]), null);    // never read past the end of the ladder
  // Bad data CLAMPS rather than throwing, and it clamps the same way nextDivisionName does —
  // two helpers that answer "what is above me" must not disagree about a null column.
  assert.deepStrictEqual(nextRungPayoff(null, [1, 1.1, 1.25, 1.5, 2]), { name: "Volt", mult: "×1.1" });
  assert.deepStrictEqual(nextRungPayoff(0, [1, 1.1, 1.25, 1.5, 2]), { name: "Volt", mult: "×1.1" });
  assert.strictEqual(nextRungPayoff(99, [1, 1.1, 1.25, 1.5, 2]), null);
});

test("divisions mirror tools/gamification/league.py", () => {
  assert.deepStrictEqual([...DIVISION_NAMES], ["Ember", "Volt", "Solar", "Nova", "Prism"]);
  assert.strictEqual(nextDivisionName(1), "Volt");
  assert.strictEqual(nextDivisionName(4), "Prism");
  assert.strictEqual(nextDivisionName(5), null);       // the summit promotes into nothing
  // A null / bogus column clamps instead of throwing — the board must survive bad data.
  assert.strictEqual(nextDivisionName(null), "Volt");
  assert.strictEqual(nextDivisionName(0), "Volt");
  assert.strictEqual(nextDivisionName(99), null);
});

const H = 3600_000, D = 24 * H;
test("the week closes Monday 00:00 SGT (Sunday 16:00 UTC), never viewer-local", () => {
  // Sat 2026-08-01 12:00 SGT === Sat 04:00 UTC. Close is Mon 00:00 SGT → 36h out.
  assert.strictEqual(msToWeekClose(new Date("2026-08-01T04:00:00Z")), 36 * H);
  // Sun 23:00 SGT === Sun 15:00 UTC → 1h out.
  assert.strictEqual(msToWeekClose(new Date("2026-08-02T15:00:00Z")), 1 * H);
  // Mon 00:30 SGT — the week just OPENED, so the next close is a full week minus 30 min.
  assert.strictEqual(msToWeekClose(new Date("2026-08-02T16:30:00Z")), 7 * D - 30 * 60_000);
  // Exactly on the boundary: Mon 00:00 SGT closes the NEXT Monday, never "0h left".
  assert.strictEqual(msToWeekClose(new Date("2026-08-02T16:00:00Z")), 7 * D);
  // A viewer in UTC-11 (the worst case) still gets the SGT answer: the instant is the input.
  assert.strictEqual(msToWeekClose(new Date("2026-08-01T04:00:00Z")), 36 * H);

  assert.strictEqual(countdownLabel(36 * H), "1d 12h");
  assert.strictEqual(countdownLabel(7 * D), "7d 0h");
  assert.strictEqual(countdownLabel(90 * 60_000), "1h 30m");
  assert.strictEqual(countdownLabel(12 * 60_000), "12m");
  assert.strictEqual(countdownLabel(0), "0m");
  assert.strictEqual(countdownLabel(-5), "0m");   // never renders a negative
});

test("the league slice: the race, recovered from a cohort-ranked list", () => {
  /* The board lists the WHOLE cohort (2026-08-08) but promotion is still decided inside a
     division. This is a filter and a counter, never a re-sort: the cohort is ranked by the same
     (-xp, name) key the division ranking used, so the filtered order already IS the division order. */
  const cohort = [
    { rank: 1, division: 2, xp: 900, name: "Bob", is_you: false },
    { rank: 2, division: 1, xp: 520, name: "Nia", is_you: false },
    { rank: 3, division: 1, xp: 474, name: "Rae", is_you: true },
    { rank: 4, division: 2, xp: 300, name: "Ann", is_you: false },
    { rank: 5, division: 1, xp: 50, name: "Wan", is_you: false },
  ];
  const ember = leagueRanks(cohort, 1);
  assert.strictEqual(ember.size, 3);
  assert.strictEqual(ember.get(cohort[1]), 1);         // Nia: #2 overall, #1 in Ember
  assert.strictEqual(ember.get(cohort[2]), 2);         // Rae: #3 overall, #2 in Ember
  assert.strictEqual(ember.get(cohort[4]), 3);         // Wan: #5 overall, #3 in Ember
  assert.strictEqual(ember.get(cohort[0]), undefined); // Volt is not in this race
  assert.strictEqual(leagueRanks(cohort, 2).get(cohort[3]), 2);
  assert.strictEqual(leagueRanks(cohort, 5).size, 0);  // nobody at the summit yet
  // Keyed by the ENTRY OBJECT: two students can share a display name, and student_id is
  // deliberately stripped from the payload, so neither is available as a key.
  const twins = [
    { rank: 1, division: 1, xp: 90, name: "Sam Tan", is_you: false },
    { rank: 2, division: 1, xp: 80, name: "Sam Tan", is_you: true },
  ];
  const byName = leagueRanks(twins, 1);
  assert.strictEqual(byName.get(twins[0]), 1);
  assert.strictEqual(byName.get(twins[1]), 2);         // NOT collapsed onto one another
  // It must not mutate or reorder its input — the board re-derives on every read.
  assert.deepStrictEqual(cohort.map((e) => e.rank), [1, 2, 3, 4, 5]);
  // The renumbered slice is the league rank. Fed cohort ranks, Rae (#3 overall, #2 in Ember)
  // would read as outside a top-3 zone she is inside.
  const slice = cohort.filter((e) => ember.has(e)).map((e) => ({ ...e, rank: ember.get(e) }));
  assert.deepStrictEqual(slice.map((e) => e.rank), [1, 2, 3]);
  // shipsOf numbers the same race the same way: lane n IS league rank n.
  assert.deepStrictEqual(shipsOf(cohort, 1).map((s) => s.lane), [...ember.values()]);
});

test("arrows: no snapshot is NOT no change", () => {
  assert.strictEqual(arrowFor(null).dir, "none");
  assert.strictEqual(arrowFor(undefined).dir, "none");
  assert.strictEqual(arrowFor(null).glyph, "·");
  assert.strictEqual(arrowFor(0).dir, "flat");
  assert.strictEqual(arrowFor(0).glyph, "—");
  assert.strictEqual(arrowFor(3).dir, "up");
  assert.strictEqual(arrowFor(3).glyph, "▲3");
  assert.strictEqual(arrowFor(-2).dir, "down");
  assert.strictEqual(arrowFor(-2).glyph, "▼2");
  assert.notStrictEqual(arrowFor(null).label, arrowFor(0).label);
});

/* ═══ Starlane Duel: formatting ═══ */

test("ord", () => {
  for (const [n, s] of [[1, "1st"], [2, "2nd"], [3, "3rd"], [4, "4th"], [6, "6th"], [11, "11th"], [12, "12th"],
    [13, "13th"], [21, "21st"], [22, "22nd"], [23, "23rd"], [101, "101st"], [111, "111th"], [112, "112th"]]) {
    assert.strictEqual(ord(n), s);
  }
});

test("fmtLumens and multLabel", () => {
  assert.strictEqual(fmtLumens(3150), "3,150");
  assert.strictEqual(fmtLumens(61), "61");
  assert.strictEqual(fmtLumens(0), "0");
  assert.strictEqual(fmtLumens(1234567), "1,234,567");
  assert.strictEqual(multLabel(1.25), "×1.25");
  assert.strictEqual(multLabel(2), "×2");
  assert.strictEqual(multLabel(1.1), "×1.1");
  assert.strictEqual(multLabel(1), "×1");
  assert.strictEqual(multLabel(1.5), "×1.5");
  // The road's labels and nextRungPayoff's must never disagree about the same rung.
  for (let d = 1; d < 5; d++) assert.strictEqual(multLabel(MULTS[d]), nextRungPayoff(d, MULTS).mult);
});

/* ═══ The race: ships, rounds, the zone ═══ */

test("shipsOf: my league only, in the server's order, lane n is the nth", () => {
  const b = board("race");
  const ships = shipsOf(b.entries, 2);
  assert.deepStrictEqual(ships.map((s) => s.name), ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua",
    "Marcus Tay", "Siti Hajar", "Jun Hao Lim", "Student", "Rachel Koh"]);
  assert.deepStrictEqual(ships.map((s) => s.lane), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(ships.every((s) => s.division === 2));
  assert.strictEqual(ships[5].rank, 8);                 // the entry's own fields ride along
  assert.ok(b.entries.every((e) => !("lane" in e)));    // pure: the payload is untouched
  assert.strictEqual(shipsOf(b.entries, 5).length, 0);
  // A tie keeps the server's name order: it is a filter, never a re-sort.
  const tie = custom(1, [["Bo Tan", 500], ["Amy Wong", 500]], "Bo Tan");
  assert.deepStrictEqual(shipsOf(tie.entries, 1).map((s) => s.name), ["Amy Wong", "Bo Tan"]);
});

test("leagueRound: one good round in each league's own Lumens", () => {
  assert.deepStrictEqual(MULTS.map(leagueRound), [150, 165, 188, 225, 300]);
  assert.deepStrictEqual(MULTS.map(LEAGUE_THREAT_GAP), [150, 165, 188, 225, 300]);
  // A missing multiplier must not turn every gap and position into NaN: it reads as ×1.
  assert.strictEqual(leagueRound(undefined), 150);
  assert.strictEqual(leagueRound(Number.NaN), 150);
  assert.strictEqual(leagueRound(0), 150);
});

test("toPass: the gap, plus one unless my name wins the tie", () => {
  const r = duel(board("race"));
  assert.strictEqual(toPass(at(r, "Siti Hajar"), at(r, "Marcus Tay")), 61);    // 60, and "M" sorts first
  assert.strictEqual(toPass(at(r, "Jun Hao Lim"), at(r, "Siti Hajar")), 1040); // "J" sorts first: no +1
  assert.strictEqual(toPass({ name: "Amy", xp: 100 }, { name: "Bob", xp: 100 }), 0);
  assert.strictEqual(toPass({ name: "Bob", xp: 100 }, { name: "Amy", xp: 100 }), 1);
  assert.strictEqual(toPass({ name: "Sam", xp: 100 }, { name: "Sam", xp: 100 }), 1);
  // The server breaks the tie on name.lower() in code-point order, not on the browser's locale.
  // localeCompare files "Élise" beside "Eve" and before it; code points put "é" after every
  // plain letter, so on the board Eve ranks first and Élise needs one more Lumen.
  nodeAssert.ok("Élise Tan".localeCompare("Eve Lim") < 0, "the pair must be one localeCompare gets wrong");
  assert.strictEqual(toPass({ name: "Élise Tan", xp: 100 }, { name: "Eve Lim", xp: 100 }), 1);
  assert.strictEqual(toPass({ name: "Eve Lim", xp: 100 }, { name: "Élise Tan", xp: 100 }), 0);
  // ...and case never decides it: raw code points would put "Bryan" before "aisha".
  assert.strictEqual(toPass({ name: "aisha binte Ali", xp: 100 }, { name: "Bryan Lee", xp: 100 }), 0);
  assert.strictEqual(toPass({ name: "Bryan Lee", xp: 100 }, { name: "aisha binte Ali", xp: 100 }), 1);
});

test("an accented tie follows the server's order into the duel", () => {
  const d = duel(custom(2, [["Ada Ong", 900], ["Ben Tan", 800], ["Cy Ng", 700], ["Élise Tan", 500], ["Eve Lim", 500]], "Élise Tan"));
  assert.deepStrictEqual(d.ships.slice(3).map((s) => s.name), ["Eve Lim", "Élise Tan"]);
  assert.strictEqual(d.ch.rival.name, "Eve Lim");
  assert.strictEqual(d.ch.n, 1);
  assert.strictEqual(duelLabel(d.me, d.ch, d.ships), "You, 500 Lumens, against Eve Lim, 500: 1 to pass.");
});

test("zoneOf: only a scorer is past the warp line", () => {
  assert.strictEqual(duel(board("race")).zone, 3);
  assert.strictEqual(duel(board("monday")).zone, 0);         // an all-zero Monday has none
  assert.strictEqual(duel(board("early")).zone, 2);          // two scorers, three slots
  assert.strictEqual(duel(board("ember-early")).zone, 3);
  assert.strictEqual(duel(board("small")).zone, 2);          // a pool of 3 sends 2 up
  assert.strictEqual(duel(board("prism")).zone, 0);          // the top league has no line
  assert.strictEqual(zoneOf([{ name: "A", xp: 10, is_you: true }], 0), 0);
});

/* ═══ The lane scale (AC3) ═══ */

// AC3's invariants, on any board.
function checkScale(d, label) {
  const { ships, zone, round, scale } = d;
  const { line } = scale;
  const p = ships.map((s) => scale.at(s));
  p.forEach((x, i) => {
    nodeAssert.ok(Number.isFinite(x) && x >= 0 && x <= 1, `${label}: lane ${i + 1} at ${x}`);
    const s = ships[i];
    if (s.xp <= 0) nodeAssert.strictEqual(x, 0, `${label}: lane ${i + 1} is on 0, so it waits on the grid`);
    if (line !== null && s.xp > 0) {
      if (s.lane <= zone) nodeAssert.ok(x > line, `${label}: lane ${i + 1} is past the line`);
      else nodeAssert.ok(x < line, `${label}: lane ${i + 1} reaches the line from outside the zone`);
    }
    if (i > 0) {
      nodeAssert.ok(x <= p[i - 1], `${label}: lane ${i + 1} is ahead of the lane above it`);
      if (ships[i - 1].xp - s.xp < round) {
        nodeAssert.ok(p[i - 1] - x <= 0.1 + 1e-12, `${label}: a gap under one round drawn as ${p[i - 1] - x}`);
      }
    }
  });
  checks++;
}

test("lanePosition: AC3 holds in every mock state", () => {
  for (const v of VIEWS) checkScale(duel(board(v)), v);
});

test("lanePosition: the warp line moves with the cut", () => {
  // While the zone has an open slot, any first Lumen gets in: the line sits at the grid.
  const early = duel(board("early"));
  assert.strictEqual(early.scale.line, 0);
  // ...and 25 Lumens can no longer look like the whole race (the floor is ten rounds).
  assert.ok(early.scale.at(at(early, "Daniel Ong")) <= 0.1);
  assert.strictEqual(early.scale.at(at(early, "Siti Hajar")), 0);
  // An all-zero Monday: the line at the grid, every ship on it.
  const monday = duel(board("monday"));
  assert.strictEqual(monday.scale.line, 0);
  assert.ok(monday.ships.every((s) => monday.scale.at(s) === 0));
  // A full zone on a low cut: the line sits at cut / (10 rounds) of the 80%.
  const low = duel(custom(2, [["Ada Ong", 900], ["Ben Tan", 600], ["Cy Ng", 400], ["Dee Goh", 390], ["Zed Lim", 0]], "Dee Goh"));
  assert.ok(Math.abs(low.scale.line - (400 / 1650) * 0.8) < 1e-12);
  checkScale(low, "low cut");
  // Early Monday with a full zone (the 45-ship Ember at 9 am): the cut is 45 Lumens.
  const ee = duel(board("ember-early"));
  assert.ok(Math.abs(ee.scale.line - (45 / 1500) * 0.8) < 1e-12);
  // Once the cut passes ten rounds the line reaches 80% of the run.
  assert.strictEqual(duel(board("race")).scale.line, 0.8);
  assert.strictEqual(duel(board("ember")).scale.line, 0.8);
});

test("lanePosition: past the line, to scale and never off the run", () => {
  const race = duel(board("race"));
  // Aisha: 4820 on a scale of 3980 (the cut), plus the step past the line.
  assert.ok(Math.abs(race.scale.at(at(race, "Aisha Rahman")) - ((4820 / 3980) * 0.8 + 0.02)) < 1e-12);
  assert.ok(Math.abs(race.scale.at(at(race, "Priya Nair")) - 0.82) < 1e-12);
  // A runaway leader is clamped to the end of the run.
  const runaway = duel(custom(2, [["Ada Ong", 10000], ["Ben Tan", 2500], ["Cy Ng", 2000], ["Dee Goh", 100]], "Dee Goh"));
  assert.strictEqual(runaway.scale.at(at(runaway, "Ada Ong")), 1);
  checkScale(runaway, "runaway");
  // Marcus, outside the zone, is to scale and below the line.
  assert.ok(Math.abs(race.scale.at(at(race, "Marcus Tay")) - (3210 / 3980) * 0.8) < 1e-12);
  // The first ship out, a Lumen behind the cut, stops just short of the line.
  const close = duel(custom(2, [["Ada Ong", 3000], ["Ben Tan", 2500], ["Cy Ng", 2000], ["Dee Goh", 1999]], "Dee Goh"));
  assert.ok(Math.abs(close.scale.at(at(close, "Dee Goh")) - (close.scale.line - 0.01)) < 1e-12);
  checkScale(close, "a Lumen behind the cut");
});

test("lanePosition: no line in the top league or a pool of 1", () => {
  const prism = duel(board("prism"));
  assert.strictEqual(prism.scale.line, null);
  assert.strictEqual(prism.scale.at(at(prism, "Arjun Pillai")), 0.96);   // the leader sets the scale
  assert.ok(Math.abs(prism.scale.at(at(prism, "Siti Hajar")) - (3150 / 6120) * 0.96) < 1e-12);
  // The same floored scale: a 100-Lumen leader is not drawn as the whole race.
  const quiet = duel(custom(5, [["Ada Ong", 100], ["Ben Tan", 40], ["Cy Ng", 0]], "Cy Ng"));
  assert.ok(Math.abs(quiet.scale.at(at(quiet, "Ada Ong")) - (100 / 3000) * 0.96) < 1e-12);
  checkScale(quiet, "quiet prism");
  const solo = duel(custom(4, [["Kavya Menon", 4000]], "Kavya Menon"));
  assert.strictEqual(solo.ctx.promote, 0);
  assert.strictEqual(solo.scale.line, null);
  assert.strictEqual(solo.scale.at(solo.ships[0]), 0.96);
});

test("lanePosition: a 45-ship Ember works", () => {
  const e = duel(board("ember"));
  assert.strictEqual(e.ships.length, 45);
  assert.strictEqual(e.zone, 3);
  checkScale(e, "ember");
  assert.strictEqual(e.ships.filter((s) => e.scale.at(s) === 0).length, 10);  // the ten on 0 wait on the grid
});

test("lanePosition: gaps of just under a round, either side of the line", () => {
  // Every neighbour 164 apart (one Volt round is 165), so the zone edge is crossed by a near-round gap.
  const rows = Array.from({ length: 12 }, (_, i) => [`Racer ${String.fromCharCode(65 + i)}`, 2400 - i * 164]);
  for (const you of ["Racer A", "Racer C", "Racer D", "Racer L"]) checkScale(duel(custom(2, rows, you)), `near-round gaps, ${you}`);
  // The same on a cut far below ten rounds, where the line sits low.
  const low = Array.from({ length: 8 }, (_, i) => [`Racer ${String.fromCharCode(65 + i)}`, Math.max(0, 1000 - i * 149)]);
  checkScale(duel(custom(1, low, "Racer E")), "near-round gaps, low cut");
});

/* ═══ The lane window (AC2) ═══ */

function checkWindow(ships, o, label) {
  const items = laneWindow(ships, o);
  const lanes = items.filter((it) => it.kind === "lane").map((it) => it.ship.lane);
  const hidden = items.filter((it) => it.kind === "fold").reduce((n, it) => n + it.count, 0);
  nodeAssert.strictEqual(lanes.length + hidden, ships.length, `${label}: every ship is a lane or in a fold`);
  nodeAssert.ok(lanes.every((l, i) => i === 0 || l > lanes[i - 1]), `${label}: lanes in order`);
  nodeAssert.ok(lanes.length <= Math.max(o.max, 5), `${label}: ${lanes.length} lanes over ${o.max}`);
  if (o.me) nodeAssert.ok(lanes.includes(o.me.lane), `${label}: my lane is kept`);
  if (o.rival) nodeAssert.ok(lanes.includes(o.rival.lane), `${label}: my rival's lane is kept`);
  items.forEach((it, i) => {
    if (it.kind !== "fold") return;
    nodeAssert.ok(it.count > 0, `${label}: an empty fold`);
    nodeAssert.ok(items[i - 1]?.kind !== "fold", `${label}: two folds in a row`);
    nodeAssert.strictEqual(it.tail, i === items.length - 1, `${label}: only the closing fold is the tail`);
  });
  checks++;
  return items;
}

test("laneWindow: every lane when they fit", () => {
  const r = duel(board("race"));
  assert.strictEqual(shape(checkWindow(r.ships, { me: r.me, rival: r.ch.rival, max: 9 }, "race 9")), "1 2 3 4 5 6 7 8 9");
  const s = duel(board("small"));
  assert.strictEqual(shape(laneWindow(s.ships, { me: s.me, rival: s.ch.rival, max: 5 })), "1 2 3");
});

test("laneWindow: the top 3, mine and my rival's, then neighbours, then from the top", () => {
  const r = duel(board("race"));
  const w = (max) => shape(checkWindow(r.ships, { me: r.me, rival: r.ch.rival, max }, `race ${max}`));
  assert.strictEqual(w(7), "1 2 3 4 5 6 7 [2t]");
  assert.strictEqual(w(5), "1 2 3 [1] 5 6 [3t]");
  const e = duel(board("ember"));
  const ew = (max) => shape(checkWindow(e.ships, { me: e.me, rival: e.ch.rival, max }, `ember ${max}`));
  assert.strictEqual(e.me.lane, 22);
  assert.strictEqual(ew(9), "1 2 3 4 [15] 20 21 22 23 24 [21t]");
  assert.strictEqual(ew(7), "1 2 3 [16] 20 21 22 23 [22t]");
  assert.strictEqual(ew(5), "1 2 3 [17] 21 22 [23t]");
  // Defending: my rival is the first ship out, one lane down.
  const h = duel(board("ember-hold"));
  assert.strictEqual(shape(checkWindow(h.ships, { me: h.me, rival: h.ch.rival, max: 5 }, "ember-hold 5")), "1 2 3 4 5 [40t]");
});

test("laneWindow: my rival's lane always shows, whatever the window", () => {
  const e = duel(board("ember"));
  const far = e.ships[9];   // lane 10, nowhere near my neighbourhood
  assert.strictEqual(shape(checkWindow(e.ships, { me: e.me, rival: far, max: 5 }, "far rival")), "1 2 3 [6] 10 [11] 22 [23t]");
});

test("laneWindow: on 0, lanes 1 to 3, my target and me, and nothing else", () => {
  // The 45-ship Ember at 9 am: six have scored and I am on the grid, deep in the alphabet.
  const ee = duel(board("ember-early"));
  const L = ee.me.lane;
  assert.strictEqual(ee.ch.rival.lane, 6);   // the lowest scorer
  for (const max of [9, 7, 5]) {
    assert.strictEqual(shape(checkWindow(ee.ships, { me: ee.me, rival: ee.ch.rival, max }, `ember-early ${max}`)),
      `1 2 3 [2] 6 [${L - 7}g] ${L} [${45 - L}gt]`);
  }
  // Volt early: the folds hide only ships on 0, so they say "on the grid".
  const early = duel(board("early"));
  assert.strictEqual(shape(checkWindow(early.ships, { me: early.me, rival: early.ch.rival, max: 7 }, "early 7")), "1 2 3 [4g] 8 [1gt]");
});

test("laneWindow: Monday 00:00 runs the same window over the alphabet", () => {
  const m = duel(board("monday"));
  assert.strictEqual(m.me.lane, 8);
  assert.strictEqual(shape(checkWindow(m.ships, { me: m.me, rival: null, max: 5 }, "monday 5")), "1 2 3 [3g] 7 8 [1gt]");
});

test("laneWindow: a hidden viewer gets lanes from the top", () => {
  const r = duel(board("race"), { hidden: true });
  assert.strictEqual(r.me, null);
  assert.strictEqual(shape(checkWindow(r.ships, { me: null, rival: null, max: 7 }, "hidden 7")), "1 2 3 4 5 6 7 [2t]");
  assert.strictEqual(shape(checkWindow(r.ships, { me: null, rival: null, max: 5 }, "hidden 5")), "1 2 3 4 5 [4t]");
});

test("laneWindow: every mock state at 9, 7 and 5", () => {
  for (const v of VIEWS) {
    const d = duel(board(v));
    for (const max of [9, 7, 5]) checkWindow(d.ships, { me: d.me, rival: d.ch?.rival ?? null, max }, `${v} ${max}`);
  }
});

/* ═══ The duel (AC5, AC6) ═══ */

function golden(view, want) {
  const d = duel(board(view));
  const { ch } = d;
  if ("kind" in want) assert.strictEqual(ch.kind, want.kind, `${view}: kind`);
  if ("n" in want) assert.strictEqual(ch.n, want.n, `${view}: n`);
  if ("chip" in want) assert.strictEqual(ch.chip, want.chip, `${view}: chip`);
  if ("rival" in want) assert.strictEqual(ch.rival?.name ?? null, want.rival, `${view}: rival`);
  if ("threat" in want) assert.strictEqual(ch.threat, want.threat, `${view}: threat`);
  if ("sub" in want) assert.strictEqual(ch.sub, want.sub, `${view}: sub`);
  if ("iris" in want) assert.strictEqual(ch.iris, want.iris, `${view}: iris`);
  if ("irisHas" in want) assert.ok(ch.iris.includes(want.irisHas), `${view}: iris "${ch.iris}"`);
  if ("label" in want) assert.deepStrictEqual(chipLabel(ch), want.label, `${view}: chipLabel`);
  return d;
}

test("chase golden: race", () => {
  golden("race", { kind: "pass", n: 61, chip: "to pass", rival: "Marcus Tay", threat: false,
    label: { num: "61", word: "to pass" },
    sub: "After Marcus Tay: Mei Xin Chua, 491 to pass.",
    iris: "You're closing in! One good round of Cards could do it." });
});

test("chase golden: hold and safe (the first ship out)", () => {
  golden("hold", { kind: "hold", n: 40, chip: "clear", rival: "Mei Xin Chua", threat: true,
    label: { num: "+40", word: "clear" },
    sub: "Mei Xin Chua is the first ship behind the warp line.",
    iris: "Hold your line! Mei Xin Chua is 40 behind you." });
  // Daniel is 2nd: the rival is still lane 4, the first ship OUT, not Priya in lane 3.
  golden("safe", { kind: "hold", n: 670, chip: "clear", rival: "Mei Xin Chua", threat: false,
    label: { num: "+670", word: "clear" },
    iris: "You're past the warp line! Stay ahead of Mei Xin Chua." });
});

test("chase golden: slip", () => {
  golden("slip", { kind: "pass", n: 1040, chip: "to pass", rival: "Siti Hajar",
    label: { num: "1,040", word: "to pass" },
    irisHas: "About 7 good rounds",
    sub: "After Siti Hajar: Marcus Tay, 1,100 to pass." });
});

test("chase golden: early (an open slot) and monday (a clean grid)", () => {
  const e = golden("early", { kind: "pass", n: 1, chip: "to warp", rival: "Daniel Ong",
    label: { num: "1", word: "to warp" },
    sub: "Your first Lumen puts you in the top 3.",
    iris: "Start your engines! Your first Lumen puts you past the warp line." });
  assert.strictEqual(e.scale.line, 0);
  golden("monday", { kind: "start", n: 1, chip: "to lead", rival: null, threat: false,
    label: { num: "1", word: "to lead" },
    sub: "Your first Lumen puts you in front.",
    iris: "A fresh week, a clean grid! The first Lumen leads." });
});

test("chase golden: small Nova, prism and summit", () => {
  golden("small", { kind: "pass", n: 250, chip: "to pass", rival: "Kavya Menon",
    irisHas: "About 2 good rounds", sub: "Pass them and you're over the warp line." });
  const p = golden("prism", { kind: "pass", n: 61, chip: "to pass", rival: "Marcus Tay", threat: false,
    sub: "After Marcus Tay: Mei Xin Chua, 491 to pass." });
  assert.strictEqual(p.scale.line, null);
  golden("summit", { kind: "pass", n: 721, chip: "to lead", rival: "Arjun Pillai",
    label: { num: "721", word: "to lead" },
    irisHas: "About 3 good rounds", sub: "Pass them and you lead Prism." });
});

test("chase golden: the 45-ship Ember", () => {
  golden("ember", { kind: "pass", n: 118, chip: "to pass", rival: "Amir Hamzah",
    irisHas: "One good round", sub: "After Amir Hamzah: Teo Hui Wen, 183 to pass." });
  golden("ember-hold", { kind: "hold", n: 66, rival: "Lim Wei Jie", threat: true, label: { num: "+66", word: "clear" } });
  // A full early zone: the chip is what passing the lowest scorer takes.
  golden("ember-early", { kind: "pass", n: 11, chip: "to pass", rival: "Ethan Goh",
    iris: "Start your engines! One good round of Cards could do it.",
    sub: "46 to the warp line. Volt pays ×1.1." });
});

test("chase golden: Solar", () => {
  golden("solar", { kind: "pass", n: 430, chip: "to pass", rival: "Mei Xin Chua",
    irisHas: "About 3 good rounds", sub: "After Mei Xin Chua: Priya Nair, 770 to pass." });
  golden("solar-hold", { kind: "hold", n: 120, rival: "Daniel Ong", threat: true, label: { num: "+120", word: "clear" } });
});

test("the threat at round − 1, round and round + 1, in Ember and in Prism", () => {
  for (const [cushion, threat] of [[149, true], [150, true], [151, false]]) {
    const d = duel(custom(1, [["Ada Ong", 900], ["Ben Tan", 800], ["Me Lim", 700], ["Out Koh", 700 - cushion], ["Zul Ali", 10]], "Me Lim"));
    assert.strictEqual(d.ch.kind, "hold");
    assert.strictEqual(d.ch.rival.name, "Out Koh");
    assert.strictEqual(d.ch.n, cushion);
    assert.strictEqual(d.ch.threat, threat, `Ember cushion ${cushion}`);
    assert.strictEqual(d.ch.iris.startsWith("Hold your line!"), threat);
  }
  // Prism has no line: leading it is never a threat, however close 2nd is.
  for (const cushion of [299, 300, 301]) {
    const d = duel(custom(5, [["Me Lim", 2000], ["Two Tan", 2000 - cushion], ["Zul Ali", 10]], "Me Lim"));
    assert.strictEqual(d.ch.kind, "hold");
    assert.strictEqual(d.ch.rival.name, "Two Tan");
    assert.strictEqual(d.ch.n, cushion);
    assert.strictEqual(d.ch.threat, false, `Prism lead by ${cushion}`);
    assert.deepStrictEqual(chipLabel(d.ch), { num: `+${cushion}`, word: "clear" });
  }
});

test("the threat never fires between ships past the line", () => {
  // Bo is 10 behind me but also past the line: nothing is at stake between us.
  const d = duel(custom(2, [["Amy Tan", 1000], ["Bo Lim", 990], ["Cy Ng", 980], ["Di Ong", 500], ["Ed Koh", 0]], "Amy Tan"));
  assert.strictEqual(d.ch.kind, "hold");
  assert.strictEqual(d.ch.rival.name, "Di Ong");
  assert.strictEqual(d.ch.n, 500);
  assert.strictEqual(d.ch.threat, false);
});

test("no threat while the zone has an open slot", () => {
  // Volt at 9 am: Aisha leads on 40 with 2 of 3 slots filled. Nobody can push her out until the
  // zone is full, so her rival is the first ship not past the line and nothing turns red.
  const b = board("early");
  b.entries.forEach((e) => { e.is_you = e.name === "Aisha Rahman"; });
  const d = duel(b);
  assert.strictEqual(d.zone, 2);
  assert.strictEqual(d.ctx.promote, 3);
  assert.strictEqual(d.ch.kind, "hold");
  assert.strictEqual(d.ch.rival.name, "Jun Hao Lim");   // lane 3, ships[zone]
  assert.strictEqual(d.ch.rival.lane, d.zone + 1);
  assert.strictEqual(d.ch.n, 40);
  assert.strictEqual(d.ch.threat, false);
  assert.strictEqual(d.ch.iris, "You're past the warp line! Stay ahead of Jun Hao Lim.");
  assert.strictEqual(d.ch.sub, "Jun Hao Lim is the first ship behind the warp line.");
  assert.deepStrictEqual(chipLabel(d.ch), { num: "+40", word: "clear" });
  // Daniel, 2nd on 25, defends against the same ship, also without a threat.
  b.entries.forEach((e) => { e.is_you = e.name === "Daniel Ong"; });
  const dn = duel(b);
  assert.strictEqual(dn.ch.rival.name, "Jun Hao Lim");
  assert.strictEqual(dn.ch.n, 25);
  assert.strictEqual(dn.ch.threat, false);
  // Fill the third slot and the same 40-Lumen cushion is a threat again.
  const full = duel(custom(2, [["Aisha Rahman", 40], ["Daniel Ong", 25], ["Jun Hao Lim", 5], ["Marcus Tay", 0], ["Siti Hajar", 0]], "Aisha Rahman"));
  assert.strictEqual(full.zone, 3);
  assert.strictEqual(full.ch.rival.name, "Marcus Tay");
  assert.strictEqual(full.ch.threat, true);
  assert.strictEqual(full.ch.iris, "Hold your line! Marcus Tay is 40 behind you.");
});

test("a cushion of 0 reads LEVEL, with the threat on", () => {
  const d = duel(custom(2, [["Aisha Rahman", 4820], ["Ivan Goh", 4310], ["Daniel Ong", 3980], ["Mei Xin Chua", 3980], ["Rachel Koh", 980]], "Daniel Ong"));
  assert.strictEqual(d.ch.kind, "hold");
  assert.strictEqual(d.ch.n, 0);
  assert.strictEqual(d.ch.threat, true);
  assert.deepStrictEqual(chipLabel(d.ch), { num: null, word: "Level" });
  assert.strictEqual(duelLabel(d.me, d.ch, d.ships), "You, 3,980 Lumens, level with Mei Xin Chua.");
});

test("leading the top league: hold against 2nd, never red", () => {
  const d = duel(custom(5, [["Arjun Pillai", 6120], ["Kavya Menon", 5400], ["Bryan Lee", 2900]], "Arjun Pillai"));
  assert.strictEqual(d.ch.kind, "hold");
  assert.strictEqual(d.ch.rival.name, "Kavya Menon");
  assert.strictEqual(d.ch.n, 720);
  assert.strictEqual(d.ch.chip, "clear");
  assert.strictEqual(d.ch.threat, false);
  assert.strictEqual(d.ch.sub, "You lead Prism, the top league.");
  assert.strictEqual(d.ch.iris, "You lead the top league! Keep your engines hot.");
  assert.strictEqual(duelLabel(d.me, d.ch, d.ships), "You, 6,120 Lumens, ahead of Kavya Menon, 5,400: 720 clear.");
});

test("the top league: the lead within three rounds, and on 0", () => {
  const near = duel(custom(5, [["Ada Ong", 2000], ["Ben Tan", 1800], ["Cara Lim", 1500], ["Dan Koh", 100]], "Cara Lim"));
  assert.strictEqual(near.ch.rival.name, "Ben Tan");
  assert.strictEqual(near.ch.n, 301);
  assert.strictEqual(near.ch.sub, "501 to take the lead in Prism.");
  assert.strictEqual(near.ch.iris, "You're closing in! About 2 good rounds of Cards could do it.");
  // Four rounds back is not closing in, and Iris does not say it is.
  const far = duel(custom(5, [["Ada Ong", 4000], ["Ben Tan", 2540], ["Cara Lim", 1500], ["Dan Koh", 100]], "Cara Lim"));
  assert.strictEqual(far.ch.n, 1041);
  assert.ok(far.ch.iris.startsWith("You're in the chase! "), far.ch.iris);
  // On 0 in Prism the rival is the lowest scorer; here that is the leader.
  const zero = duel(custom(5, [["Ada Ong", 50], ["Ben Tan", 0], ["Cy Ng", 0]], "Cy Ng"));
  assert.strictEqual(zero.ch.kind, "pass");
  assert.strictEqual(zero.ch.rival.name, "Ada Ong");
  assert.strictEqual(zero.ch.n, 51);
  assert.strictEqual(zero.ch.chip, "to lead");
  assert.strictEqual(zero.ch.sub, "Pass them and you lead Prism.");
  assert.strictEqual(zero.ch.iris, "Start your engines! One good round of Cards could do it.");
});

test("the card's second line: the three-round rule, ties included", () => {
  // Three Volt rounds is 495. Exactly 495 to the warp line still names it.
  const rows = (x) => [["Ada Ong", 2000], ["Ben Tan", 1900], ["Cy Ng", 1800], ["Dee Goh", 1500], ["Zed Lim", x], ["Wan Ali", 100]];
  const at495 = duel(custom(2, rows(1306), "Zed Lim"));
  assert.strictEqual(at495.ch.rival.name, "Dee Goh");
  assert.strictEqual(at495.ch.sub, "495 to the warp line. Solar pays ×1.25.");
  const at496 = duel(custom(2, rows(1305), "Zed Lim"));
  assert.strictEqual(at496.ch.sub, "After Dee Goh: Cy Ng, 496 to pass.");
  // Level on Lumens with the ship ahead: one Lumen passes it, because its name won the tie.
  const tie = duel(custom(2, [["Ada Ong", 900], ["Ben Tan", 800], ["Cy Ng", 700], ["Amy Wong", 500], ["Bo Tan", 500]], "Bo Tan"));
  assert.strictEqual(tie.ch.rival.name, "Amy Wong");
  assert.strictEqual(tie.ch.n, 1);
});

test("a pool of 1: no duel", () => {
  const d = duel(custom(4, [["Kavya Menon", 4000]], "Kavya Menon"));
  assert.deepStrictEqual(d.ch, {
    kind: "solo", n: null, chip: "clear", threat: false, rival: null,
    sub: "Nobody moves up from a league of one.",
    iris: "You're the only ship in Nova this week, so nobody moves up.",
  });
  assert.strictEqual(chipLabel(d.ch), null);
  assert.strictEqual(duelLabel(d.me, d.ch, d.ships, "Nova"), "You, 4,000 Lumens, leading Nova.");
  assert.strictEqual(duelLabel(d.me, d.ch, d.ships), "You, 4,000 Lumens, leading your league.");
  assert.strictEqual(shape(laneWindow(d.ships, { me: d.me, rival: null, max: 5 })), "1");
});

test("a hidden viewer: no duel, no invented position", () => {
  const d = duel(board("race"), { hidden: true });
  assert.strictEqual(d.ch, null);
  checkScale(d, "hidden");   // the lanes still draw
});

test("chipLabel: nothing to show for a lone top-league leader", () => {
  const alone = { kind: "hold", n: null, chip: "clear", threat: false, rival: null,
    sub: "You lead Prism, the top league.", iris: "You lead the top league! Keep your engines hot." };
  assert.strictEqual(chipLabel(alone), null);
  const ada = { name: "Ada Ong", xp: 4000, is_you: true, lane: 1 };
  assert.strictEqual(duelLabel(ada, alone, [], "Prism"), "You, 4,000 Lumens, leading Prism.");
  // The league comes from the argument, never read back off the chase's words.
  assert.strictEqual(duelLabel(ada, alone, []), "You, 4,000 Lumens, leading your league.");
  // The fourth argument changes nothing on any other line.
  const race = duel(board("race"));
  assert.strictEqual(duelLabel(race.me, race.ch, race.ships, "Volt"), duelLabel(race.me, race.ch, race.ships));
});

test("nameIn: never point at the wrong person", () => {
  const r = duel(board("race"));
  assert.strictEqual(nameIn(at(r, "Student"), r.ships), "the student in 8th");
  assert.strictEqual(nameIn(at(r, "Marcus Tay"), r.ships), "Marcus Tay");
  const twins = [{ name: "Sam Tan", xp: 9, is_you: false, lane: 1 }, { name: "Sam Tan", xp: 8, is_you: false, lane: 2 },
    { name: "Ada Ong", xp: 7, is_you: true, lane: 3 }];
  assert.strictEqual(nameIn(twins[0], twins), "the student in 1st");
  assert.strictEqual(nameIn(twins[1], twins), "the student in 2nd");
  assert.strictEqual(nameIn(twins[2], twins), "Ada Ong");
  // ...and the chase says it that way too.
  const b = board("race");
  b.entries.forEach((e) => { e.is_you = e.name === "Rachel Koh"; });
  const rk = duel(b);
  assert.strictEqual(rk.ch.n, 440);
  assert.strictEqual(rk.ch.sub, "After the student in 8th: Jun Hao Lim, 1,131 to pass.");
  assert.strictEqual(duelLabel(rk.me, rk.ch, rk.ships), "You, 980 Lumens, against the student in 8th, 1,420: 440 to pass.");
});

test("roundsLine and takeBackLine", () => {
  assert.strictEqual(roundsLine(61, 165), "One good round of Cards could do it.");
  assert.strictEqual(roundsLine(165, 165), "One good round of Cards could do it.");
  assert.strictEqual(roundsLine(166, 165), "About 2 good rounds of Cards could do it.");
  assert.strictEqual(roundsLine(1650, 165), "About 10 good rounds of Cards could do it.");
  assert.strictEqual(roundsLine(1651, 165), "Every round of Cards closes the gap.");
  assert.strictEqual(takeBackLine(61, 165), "One good round of Cards takes it back.");
  assert.strictEqual(takeBackLine(1040, 165), "About 7 good rounds of Cards take it back.");
  assert.strictEqual(takeBackLine(3000, 150), "Every round of Cards closes the gap.");
});

/* ═══ Overtakes and the call (AC7) ═══ */

const nowOf = (view) => duel(board(view)).ships.map((s) => s.name);

test("overtakes: the swaps that involve me", () => {
  assert.deepStrictEqual(overtakes(LAST_SEEN_RACE, nowOf("race"), "Siti Hajar"),
    [{ dir: "up", name: "Jun Hao Lim" }, { dir: "down", name: "Marcus Tay" }]);
  // Passed twice: both reported, nearest first.
  assert.deepStrictEqual(overtakes(LAST_SEEN_RACE, nowOf("slip"), "Jun Hao Lim"),
    [{ dir: "down", name: "Siti Hajar" }, { dir: "down", name: "Marcus Tay" }]);
  // A swap that does not involve me is not mine to hear about.
  assert.deepStrictEqual(overtakes(["A", "B", "Me", "C"], ["B", "A", "Me", "C"], "Me"), []);
  assert.deepStrictEqual(overtakes(["A", "B", "Me"], ["A", "B", "Me"], "Me"), []);
  // Ups first, then by distance from my lane now.
  assert.deepStrictEqual(overtakes(["X", "A", "B", "C", "Me", "Y"], ["Y", "Me", "X", "A", "B", "C"], "Me"), [
    { dir: "up", name: "X" }, { dir: "up", name: "A" }, { dir: "up", name: "B" }, { dir: "up", name: "C" },
    { dir: "down", name: "Y" }]);
  assert.deepStrictEqual(overtakes(["A", "B", "Me", "C", "D"], ["C", "Me", "A", "D", "B"], "Me"), [
    { dir: "up", name: "A" }, { dir: "up", name: "B" }, { dir: "down", name: "C" }]);
});

test("overtakes: silent on a first visit, an unknown me, or a duplicated name", () => {
  assert.deepStrictEqual(overtakes(null, nowOf("race"), "Siti Hajar"), []);              // a first visit
  assert.deepStrictEqual(overtakes(LAST_SEEN_RACE, nowOf("race"), undefined), []);       // no me
  assert.deepStrictEqual(overtakes(LAST_SEEN_RACE, nowOf("race"), "Nobody Here"), []);   // not in the order
  assert.deepStrictEqual(overtakes(["A", "B"], ["Me", "A", "B"], "Me"), []);             // missing from last
  assert.deepStrictEqual(overtakes(["A", "Me", "B"], ["A", "B"], "Me"), []);             // missing from now
  assert.deepStrictEqual(overtakes(["A", "Me", "B", "Me"], ["Me", "A", "B", "Me"], "Me"), []); // me, twice
  // A duplicated name (two "Student"s) is skipped; the rest still call.
  assert.deepStrictEqual(overtakes(["A", "Student", "Me", "Student"], ["Me", "Student", "A", "Student"], "Me"),
    [{ dir: "up", name: "A" }]);
  // ...in either order: a name seen twice last time cannot be told apart either.
  assert.deepStrictEqual(overtakes(["Sam", "A", "Me", "Sam"], ["Me", "A", "Sam"], "Me"), [{ dir: "up", name: "A" }]);
  // A name not in the last order (new to the league) is skipped.
  assert.deepStrictEqual(overtakes(["A", "Me"], ["New", "Me", "A"], "Me"), [{ dir: "up", name: "A" }]);
});

const callOf = (view, last, since = null) => {
  const d = duel(board(view));
  const calls = overtakes(last, d.ships.map((s) => s.name), d.me.name);
  return { d, call: commsCall({ chase: d.ch, calls, ships: d.ships, me: d.me, zone: d.zone, round: d.round, since }) };
};

test("commsCall golden: a gain and a loss, the gain first", () => {
  const { call } = callOf("race", LAST_SEEN_RACE);
  assert.strictEqual(text(call.line), "You passed Jun Hao Lim, and Marcus Tay passed you! One good round of Cards takes it back.");
  assert.deepStrictEqual(call.line, [
    { text: "You passed Jun Hao Lim,", strong: true, tone: "up" },
    { text: " " },
    { text: "and Marcus Tay passed you!", strong: true, tone: "down" },
    { text: " One good round of Cards takes it back." },
  ]);
  assert.deepStrictEqual(call.chips, []);   // both are spoken, so neither repeats as a chip
});

test("commsCall: a lone loss always has its way back, and 'just' only under 24 hours", () => {
  const fresh = callOf("slip", LAST_SEEN_RACE, null).call;
  assert.deepStrictEqual(fresh.line, [
    { text: "Siti Hajar just passed you!", strong: true, tone: "down" },
    { text: " About 7 good rounds of Cards take it back." },
  ]);
  assert.deepStrictEqual(fresh.chips, []);   // one loss at most: Marcus's is not repeated
  const tue = Date.parse("2026-08-04T10:00:00+08:00");
  const since = sinceLabel(tue, tue + 30 * H);
  assert.strictEqual(since, "Tuesday");
  const stale = callOf("slip", LAST_SEEN_RACE, since).call;
  assert.strictEqual(text(stale.line), "Since Tuesday, Siti Hajar passed you! About 7 good rounds of Cards take it back.");
  assert.strictEqual(stale.line[0].tone, "down");
  assert.doesNotMatch(text(stale.line), /just/);
});

test("commsCall: good news first, at most two gains, then +N more", () => {
  // Siti came from last: she passed Jun Hao, the Student and Rachel since her last visit.
  const last = ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua", "Marcus Tay", "Jun Hao Lim", "Student", "Rachel Koh", "Siti Hajar"];
  const { call } = callOf("race", last);
  assert.deepStrictEqual(call.line, [
    { text: "You passed Jun Hao Lim!", strong: true, tone: "up" },
    { text: " Next up: Marcus Tay, 61 to pass." },
  ]);
  assert.deepStrictEqual(call.chips, [{ dir: "up", text: "You passed the student in 8th" }, { dir: "more", text: "+1 more passed" }]);
  // Two gains and a loss: Iris names one gain beside the loss; the other is "+1 more".
  const mixed = ["Aisha Rahman", "Daniel Ong", "Priya Nair", "Mei Xin Chua", "Jun Hao Lim", "Student", "Siti Hajar", "Marcus Tay", "Rachel Koh"];
  const m = callOf("race", mixed).call;
  assert.strictEqual(text(m.line), "You passed Jun Hao Lim, and Marcus Tay passed you! One good round of Cards takes it back.");
  assert.deepStrictEqual(m.chips, [{ dir: "more", text: "+1 more passed" }]);
});

test("commsCall: a swap past the line is neutral", () => {
  // Priya holds 3rd. Daniel passed her, she passed Mei Xin: still past the line either way.
  const last = ["Mei Xin Chua", "Aisha Rahman", "Priya Nair", "Daniel Ong", "Marcus Tay", "Siti Hajar", "Jun Hao Lim", "Student", "Rachel Koh"];
  const { call } = callOf("hold", last);
  assert.deepStrictEqual(call.line, [
    { text: "Daniel Ong passed you,", strong: true },
    { text: " but you're still past the warp line." },
  ]);
  assert.deepStrictEqual(call.chips, [{ dir: "up", text: "You passed Mei Xin Chua" }]);
  assert.ok(call.chips.every((c) => c.dir !== "down"));
});

test("commsCall: a gain while defending stays a chip; no call is the chase's own line", () => {
  const { call } = callOf("safe", ["Aisha Rahman", "Priya Nair", "Daniel Ong", "Mei Xin Chua", "Marcus Tay", "Siti Hajar", "Jun Hao Lim", "Student", "Rachel Koh"]);
  assert.deepStrictEqual(call.line, [{ text: "You're past the warp line! Stay ahead of Mei Xin Chua." }]);
  assert.deepStrictEqual(call.chips, [{ dir: "up", text: "You passed Priya Nair" }]);
  const quiet = callOf("race", null).call;
  assert.deepStrictEqual(quiet, { line: [{ text: "You're closing in! One good round of Cards could do it." }], chips: [] });
  const hold = callOf("hold", null).call;
  assert.deepStrictEqual(hold.line, [{ text: "Hold your line! Mei Xin Chua is 40 behind you." }]);
});

test("commsCall: a start or solo chase never calls anything", () => {
  const m = duel(board("monday"));
  const calls = [{ dir: "down", name: "Aisha Rahman" }, { dir: "up", name: "Daniel Ong" }];
  assert.deepStrictEqual(commsCall({ chase: m.ch, calls, ships: m.ships, me: m.me, zone: m.zone, round: m.round, since: null }),
    { line: [{ text: "A fresh week, a clean grid! The first Lumen leads." }], chips: [] });
  const s = duel(custom(4, [["Kavya Menon", 4000]], "Kavya Menon"));
  assert.deepStrictEqual(commsCall({ chase: s.ch, calls: [{ dir: "up", name: "Kavya Menon" }], ships: s.ships, me: s.me, zone: s.zone, round: s.round, since: null }),
    { line: [{ text: "You're the only ship in Nova this week, so nobody moves up." }], chips: [] });
});

/* ═══ The device's memory ═══ */

test("storage keys", () => {
  assert.strictEqual(SEEN_KEY, "eyebot_league_seen");
  assert.strictEqual(OPENING_KEY, "eyebot_league_opening");
});

test("sgtDay and weekKey across the Monday 00:00 SGT boundary", () => {
  const sun2359 = new Date("2026-08-02T15:59:00Z");   // Sunday 23:59 SGT
  const mon0000 = new Date("2026-08-02T16:00:00Z");   // Monday 00:00 SGT
  const mon0759 = new Date("2026-08-02T23:59:00Z");   // Monday 07:59 SGT, still Sunday in UTC
  assert.strictEqual(sgtDay(sun2359), "2026-08-02");
  assert.strictEqual(weekKey(sun2359), "2026-07-27");
  assert.strictEqual(sgtDay(mon0000), "2026-08-03");
  assert.strictEqual(weekKey(mon0000), "2026-08-03");
  assert.strictEqual(sgtDay(mon0759), "2026-08-03");
  assert.strictEqual(weekKey(mon0759), "2026-08-03");
  assert.strictEqual(weekKey(new Date("2026-08-01T04:00:00Z")), "2026-07-27");     // a Saturday
  assert.strictEqual(weekKey(new Date("2027-01-01T02:00:00Z")), "2026-12-28");     // across the new year
  assert.strictEqual(sgtDay(new Date("2026-12-31T16:30:00Z")), "2027-01-01");
  // The week a key names is the week msToWeekClose closes: its Monday plus seven days.
  for (const iso of ["2026-08-01T04:00:00Z", "2026-08-02T15:59:00Z", "2026-08-02T16:00:00Z", "2026-12-31T20:00:00Z"]) {
    const now = new Date(iso);
    assert.strictEqual(Date.parse(`${weekKey(now)}T00:00:00+08:00`) + 7 * D, now.getTime() + msToWeekClose(now), iso);
  }
});

test("readSeen: only this week's order, in this division", () => {
  const good = { week: "2026-08-03", division: 2, order: ["Aisha Rahman", "Siti Hajar"], at: 1754236800000 };
  assert.deepStrictEqual(readSeen(JSON.stringify(good), "2026-08-03", 2), good);
  assert.strictEqual(readSeen(JSON.stringify(good), "2026-08-10", 2), null);     // a new week
  assert.strictEqual(readSeen(JSON.stringify(good), "2026-08-03", 3), null);     // a new division
  assert.strictEqual(readSeen("{not json", "2026-08-03", 2), null);
  assert.strictEqual(readSeen(null, "2026-08-03", 2), null);
  assert.strictEqual(readSeen("", "2026-08-03", 2), null);
  assert.strictEqual(readSeen("null", "2026-08-03", 2), null);
  assert.strictEqual(readSeen("[]", "2026-08-03", 2), null);
  const bad = (patch) => readSeen(JSON.stringify({ ...good, ...patch }), "2026-08-03", 2);
  assert.strictEqual(bad({ division: "2" }), null);
  assert.strictEqual(bad({ order: "Siti Hajar" }), null);
  assert.strictEqual(bad({ order: ["Siti Hajar", 7] }), null);
  assert.strictEqual(bad({ at: "yesterday" }), null);
  assert.strictEqual(bad({ at: undefined }), null);
});

test("sinceLabel: null under 24 hours, else the SGT weekday", () => {
  const tue = Date.parse("2026-08-04T10:00:00+08:00");
  assert.strictEqual(sinceLabel(tue, tue + 23 * H + 59 * 60_000), null);
  assert.strictEqual(sinceLabel(tue, tue + 24 * H), "Tuesday");
  assert.strictEqual(sinceLabel(tue, tue + 3 * D), "Tuesday");
  assert.strictEqual(sinceLabel(tue, tue - H), null);      // a clock that runs behind says "just"
  // Wednesday 01:00 in Singapore is still Tuesday in UTC: the day is Singapore's.
  const wed = Date.parse("2026-08-05T01:00:00+08:00");
  assert.strictEqual(sinceLabel(wed, wed + 2 * D), "Wednesday");
});

/* ═══ The screen-reader strings (AC21, the lock's table) ═══ */

test("duelLabel: every row of the lock's table", () => {
  const race = duel(board("race"));
  assert.strictEqual(duelLabel(race.me, race.ch, race.ships), "You, 3,150 Lumens, against Marcus Tay, 3,210: 61 to pass.");
  const hold = duel(board("hold"));
  assert.strictEqual(duelLabel(hold.me, hold.ch, hold.ships), "You, 3,980 Lumens, ahead of Mei Xin Chua, 3,940: 40 clear.");
  const early = duel(board("early"));
  assert.strictEqual(duelLabel(early.me, early.ch, early.ships), "You, 0 Lumens, against Daniel Ong, 25: 1 to warp.");
  const monday = duel(board("monday"));
  assert.strictEqual(duelLabel(monday.me, monday.ch, monday.ships), "You, 0 Lumens. Nobody has scored yet: 1 to lead.");
  const summit = duel(board("summit"));
  assert.strictEqual(duelLabel(summit.me, summit.ch, summit.ships), "You, 5,400 Lumens, against Arjun Pillai, 6,120: 721 to lead.");
});

test("laneLabel: every row of the lock's table", () => {
  const r = duel(board("race"));
  const lane = (name, o = {}) => laneLabel({ ship: at(r, name), me: r.me, zone: r.zone, replay: false, ...o });
  assert.strictEqual(lane("Marcus Tay"), "5th, Marcus Tay, 3,210 Lumens, 61 to pass");
  assert.strictEqual(lane("Aisha Rahman"), "1st, Aisha Rahman, 4,820 Lumens, past the warp line, 1,671 to pass");
  assert.strictEqual(lane("Siti Hajar"), "6th, Siti Hajar (you), 3,150 Lumens");
  assert.strictEqual(lane("Jun Hao Lim"), "7th, Jun Hao Lim, 2,110 Lumens, 1,040 behind you");
  // Raw names in the lanes: the lane itself says who it is.
  assert.strictEqual(lane("Student"), "8th, Student, 1,420 Lumens, 1,730 behind you");
  // A hidden viewer: no relation to anyone.
  assert.strictEqual(lane("Marcus Tay", { me: null }), "5th, Marcus Tay, 3,210 Lumens");
  const e = duel(board("early"));
  assert.strictEqual(laneLabel({ ship: at(e, "Rachel Koh"), me: e.me, zone: e.zone, replay: false }), "Rachel Koh, on the grid");
  assert.strictEqual(laneLabel({ ship: at(e, "Siti Hajar"), me: e.me, zone: e.zone, replay: false }), "Siti Hajar (you), on the grid");
  assert.strictEqual(laneLabel({ ship: at(e, "Daniel Ong"), me: e.me, zone: e.zone, replay: false }),
    "2nd, Daniel Ong, 25 Lumens, past the warp line, 26 to pass");
});

test("laneLabel: the replay says last week, with no relation", () => {
  const field = fieldShips([
    { name: "Aisha Rahman", rank_final: 1, xp_final: 5210, outcome: "promoted", is_you: false, avatar_config: null },
    { name: "Daniel Ong", rank_final: 2, xp_final: 4630, outcome: "promoted", is_you: false, avatar_config: null },
    { name: "Mei Xin Chua", rank_final: 3, xp_final: 3640, outcome: "promoted", is_you: false, avatar_config: null },
    { name: "Siti Hajar", rank_final: 4, xp_final: 2840, outcome: "held", is_you: true, avatar_config: null },
  ]);
  const me = field[3];
  assert.strictEqual(laneLabel({ ship: field[2], me, zone: 3, replay: true }), "3rd, Mei Xin Chua, 3,640 Lumens last week, past the warp line");
  assert.strictEqual(laneLabel({ ship: me, me, zone: 3, replay: true }), "4th, Siti Hajar (you), 2,840 Lumens last week");
});

/* ═══ The cohort (AC8) ═══ */

test("cohortRows: # ranks, medals for the top three above 0, '–' on 0", () => {
  const b = board("race");
  const rows = cohortRows(b.entries, { filtered: false });
  assert.strictEqual(rows.length, b.entries.length);
  assert.strictEqual(rows[0].entry, b.entries[0]);
  assert.deepStrictEqual(rows.map((r) => r.rank), [...Array.from({ length: 15 }, (_, i) => `#${i + 1}`), "–"]);
  assert.deepStrictEqual(rows.map((r) => r.medal), [1, 2, 3, ...Array(13).fill(null)]);
  // Medals only above 0.
  const thin = cohortRows([{ name: "A", xp: 10, is_you: false }, { name: "B", xp: 0, is_you: true }, { name: "C", xp: 0, is_you: false }], { filtered: false });
  assert.deepStrictEqual(thin.map((r) => [r.rank, r.medal]), [["#1", 1], ["–", null], ["–", null]]);
  // Only on a list of three or more.
  assert.deepStrictEqual(cohortRows([{ name: "A", xp: 10, is_you: true }, { name: "B", xp: 5, is_you: false }], { filtered: false })
    .map((r) => [r.rank, r.medal]), [["#1", null], ["#2", null]]);
  // An all-zero Monday claims no rank and no medal.
  const monday = cohortRows(board("monday").entries, { filtered: false });
  assert.ok(monday.every((r) => r.rank === "–" && r.medal === null));
});

test("cohortRows: a filtered list renumbers and has no medals", () => {
  const oa = board("race").entries.filter((e) => e.role === "OA");
  assert.strictEqual(oa.length, 7);
  const rows = cohortRows(oa, { filtered: true });
  assert.deepStrictEqual(rows.map((r) => r.rank), ["#1", "#2", "#3", "#4", "#5", "#6", "–"]);
  assert.ok(rows.every((r) => r.medal === null));
  assert.deepStrictEqual(rows.map((r) => r.entry.name), ["Kavya Menon", "Aisha Rahman", "Mei Xin Chua", "Siti Hajar",
    "Hui Min Goh", "Rachel Koh", "Wei Ling Tan"]);
});

test("cohortWindow: the top 3, my row and two either side", () => {
  const listOf = (n, mine) => cohortRows(Array.from({ length: n }, (_, i) => ({ name: `S${i + 1}`, xp: 1000 - i, is_you: i === mine })), { filtered: false });
  const win = (rows) => cohortWindow(rows).map((it) => (it.kind === "row" ? it.row.rank : `[${it.count}]`)).join(" ");
  assert.strictEqual(win(cohortRows(board("race").entries, { filtered: false })), "#1 #2 #3 [2] #6 #7 #8 #9 #10");
  assert.strictEqual(win(listOf(16, 15)), "#1 #2 #3 [10] #14 #15 #16");
  assert.strictEqual(win(listOf(16, 6)), "#1 #2 #3 [1] #5 #6 #7 #8 #9");
  assert.strictEqual(win(listOf(16, 5)), "#1 #2 #3 #4 #5 #6 #7 #8");
  assert.strictEqual(win(listOf(16, 0)), "#1 #2 #3");
  assert.strictEqual(win(listOf(16, -1)), "#1 #2 #3 #4 #5 #6 #7 #8");   // I am not in the list
  assert.strictEqual(win(listOf(8, 7)), "#1 #2 #3 #4 #5 #6 #7 #8");     // eight or fewer: every row
  assert.strictEqual(win(listOf(0, -1)), "");
  // No fold at the end: "Show all N" closes the list.
  assert.notStrictEqual(cohortWindow(listOf(30, 10)).at(-1).kind, "fold");
});

/* ═══ Last week: the replay and the result ═══ */

test("fieldShips: last week's field as ships, by final rank", () => {
  const field = lastWeek("Mei Xin Chua");
  const ships = fieldShips([...field].reverse());
  assert.deepStrictEqual(ships.map((s) => s.lane), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepStrictEqual(ships.map((s) => s.xp), LAST_WEEK.map(([, xp]) => xp));
  assert.strictEqual(ships[2].name, "Mei Xin Chua");
  assert.strictEqual(ships[2].is_you, true);
  assert.strictEqual(ships[2].outcome, "promoted");
  assert.strictEqual(ships[2].xp_final, 3980);
  // The replay draws on the same scale as this week.
  const scale = lanePosition(ships, { zone: 3, promote: 3, round: 165, top: false });
  checkScale({ ships, zone: 3, round: 165, scale }, "replay");
});

test("fieldShips: a hole in rank_final (a student hid since the close) keeps lanes as positions", () => {
  // Volt closed with Aisha 1, Daniel 2, Mei Xin 3 promoted; Daniel and Priya (4th) have hidden since.
  const field = lastWeek("Mei Xin Chua").filter((r) => r.name !== "Daniel Ong" && r.name !== "Priya Nair");
  const ships = fieldShips([...field].reverse());
  assert.deepStrictEqual(ships.map((s) => s.lane), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepStrictEqual(ships.map((s) => s.rank_final), [1, 3, 5, 6, 7, 8, 9]);
  // Two visible promotions, so the zone is the top two positions, and both are drawn past the line.
  const promote = ships.filter((s) => s.outcome === "promoted").length;
  const zone = zoneOf(ships, promote);
  assert.strictEqual(zone, 2);
  const scale = lanePosition(ships, { zone, promote, round: 165, top: false });
  assert.ok(scale.at(ships[1]) > scale.line, "Mei Xin, 3rd at the close and promoted, crosses the line");
  assert.ok(scale.at(ships[2]) < scale.line, "Marcus, 5th, stays short of it");
  checkScale({ ships, zone, round: 165, scale }, "replay with a hole");
  assert.match(laneLabel({ ship: ships[1], me: ships[1], zone, replay: true }), /past the warp line/);
  // Iris names the finish as the league closed, not the position on the list.
  assert.strictEqual(text(finishCall(field, "Volt", "Solar")),
    "Mei Xin Chua finishes 3rd in Volt! Aisha Rahman and Mei Xin Chua warp up to Solar.");
});

test("resultStamp: the finish, never 'held'", () => {
  assert.strictEqual(resultStamp("promoted", 3), "Promoted");
  assert.strictEqual(resultStamp("placed", 2), "Placed");
  assert.strictEqual(resultStamp("held", 6), "6th");
  assert.strictEqual(resultStamp("held", 21), "21st");
  assert.strictEqual(resultStamp("held", 112), "112th");
  assert.strictEqual(resultStamp("held", null), "Finished");
  for (const r of [1, 4, 9, null]) assert.doesNotMatch(resultStamp("held", r), /held/i);
});

test("finishCall: my finish, then who warps up", () => {
  assert.deepStrictEqual(finishCall(lastWeek("Mei Xin Chua"), "Volt", "Solar"), [
    { text: "Mei Xin Chua finishes 3rd in Volt!", strong: true },
    { text: " Aisha Rahman, Daniel Ong and Mei Xin Chua warp up to Solar." },
  ]);
  assert.strictEqual(text(finishCall(lastWeek("Siti Hajar"), "Volt", "Solar")),
    "Siti Hajar finishes 6th in Volt! Aisha Rahman, Daniel Ong and Mei Xin Chua warp up to Solar.");
  assert.strictEqual(text(finishCall(lastWeek("Daniel Ong", 2), "Volt", "Solar")),
    "Daniel Ong finishes 2nd in Volt! Aisha Rahman and Daniel Ong warp up to Solar.");
  assert.strictEqual(text(finishCall(lastWeek("Daniel Ong", 1), "Volt", "Solar")),
    "Daniel Ong finishes 2nd in Volt! Aisha Rahman warps up to Solar.");
  // The top league: nobody warps anywhere.
  const prism = lastWeek("Daniel Ong").map((r) => ({ ...r, outcome: r.rank_final <= 3 ? "placed" : "held" }));
  assert.deepStrictEqual(finishCall(prism, "Prism", null), [{ text: "Daniel Ong finishes 2nd in Prism!", strong: true }]);
  // Nobody went up: only the finish.
  assert.deepStrictEqual(finishCall(lastWeek("Siti Hajar", 0), "Volt", "Solar"), [{ text: "Siti Hajar finishes 6th in Volt!", strong: true }]);
  assert.doesNotMatch(text(finishCall(lastWeek("Siti Hajar"), "Volt", "Solar")), /\bYou\b/);
});

/* ═══ Property sweep: random leagues never break the rules ═══ */

test("random leagues: the scale, the window and the chase hold their invariants", () => {
  let a = 20261216;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let k = 0; k < 400; k++) {
    const division = 1 + Math.floor(rnd() * 5);
    const n = 1 + Math.floor(rnd() * 45);
    const zeros = rnd() < 0.3 ? Math.floor(rnd() * (n + 1)) : 0;
    const top = 50 + Math.floor(rnd() * 8000);
    const rows = Array.from({ length: n }, (_, i) => [`R${String(i).padStart(2, "0")}${rnd() < 0.1 ? "" : String.fromCharCode(97 + (i % 26))}`,
      i < n - zeros ? Math.floor(rnd() * top) + 1 : 0]);
    const youAt = Math.floor(rnd() * (n + 1));   // n: a hidden viewer
    const b = custom(division, rows, youAt < n ? rows[youAt][0] : "nobody");
    const d = duel(b);
    const label = `random #${k} (${DIVISION_NAMES[division - 1]}, ${n})`;
    checkScale(d, label);
    for (const max of [9, 7, 5]) checkWindow(d.ships, { me: d.me, rival: d.ch?.rival ?? null, max }, `${label} max ${max}`);
    const { ch, me } = d;
    if (!me) { nodeAssert.strictEqual(ch, null, label); continue; }
    nodeAssert.notStrictEqual(ch.rival, me, `${label}: my own rival`);
    if (ch.threat) nodeAssert.ok(ch.kind === "hold" && !d.ctx.top, `${label}: a threat outside a defence`);
    if (ch.threat) nodeAssert.ok(d.zone >= d.ctx.promote, `${label}: a threat with an open slot`);
    if (ch.kind === "pass") nodeAssert.ok(ch.rival && ch.rival.lane < me.lane && ch.n >= 1, `${label}: a rival behind me`);
    if (ch.kind === "hold" && !d.ctx.top) nodeAssert.strictEqual(ch.rival.lane, d.zone + 1, `${label}: not the first ship out`);
    if (ch.n !== null) nodeAssert.ok(ch.n >= 0, `${label}: a negative gap`);
    if (ch.kind !== "solo") nodeAssert.ok(duelLabel(me, ch, d.ships).startsWith("You, "), label);
    commsCall({ chase: ch, calls: overtakes(d.ships.map((s) => s.name).reverse(), d.ships.map((s) => s.name), me.name),
      ships: d.ships, me, zone: d.zone, round: d.round, since: null });
    checks++;
  }
});

/* ═══ Run ═══ */
let failed = 0;
for (const [name, fn] of cases) {
  try { fn(); } catch (e) { failed++; console.error(`FAIL  ${name}\n      ${String(e.message).split("\n")[0]}`); }
}
console.log(`league_logic: ${cases.length - failed}/${cases.length} cases passed, ${checks} assertions`);
if (failed) process.exit(1);
console.log("PASS: league helpers + Starlane Duel (scale, window, duel, threat, calls, memory, sr strings, cohort, result)");
