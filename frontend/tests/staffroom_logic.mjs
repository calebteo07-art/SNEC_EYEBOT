/* Pure unit test for the staff room's Today board and its words (docs/design-locks.md, "The
   staff room"). No React, no DOM: node --experimental-strip-types frontend/tests/staffroom_logic.mjs

   What these assertions defend:
     1. the next-step map is TOTAL over every factor tools/supervisor/risk_model.py can emit
        (read from the Python source, so a new factor there fails here), and an unknown factor
        falls back to a neutral step, never a blank;
     2. the board's N is the flagged list's length and K its `high` count; at most eight cards,
        in the risk model's order; the rest is "N more · K priority";
     3. a card's evidence is reasons[0].detail word for word and "Also" is the rest;
     4. the discipline switch moves the board by the roster's role, and a failed roster read
        shows everyone rather than an empty board;
     5. dates read on the Singapore calendar whatever the machine's zone. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RISK_FACTORS, FALLBACK_STEP, nextStep, boardView, disciplineOf, BOARD_MAX } from "../src/components/staffroom/board.ts";
import { lastActiveLabel, sgDayKey, sgDaysAgo, sgShortDate, pct01, pct100, countFromRate01 } from "../src/components/staffroom/format.ts";
import { fitAxis, runsOf } from "../src/components/staffroom/chartMath.ts";
import { sgStamp } from "../src/components/staffroom/format.ts";

let failures = 0;
const check = (name, cond, detail = "") => {
  if (cond) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ""}`); failures++; }
};

/* 1. The factor map is total over the Python model's factor names. */
const here = path.dirname(fileURLToPath(import.meta.url));
const py = readFileSync(path.join(here, "..", "..", "tools", "supervisor", "risk_model.py"), "utf8");
const weights = py.slice(py.indexOf('"weights": {'), py.indexOf("}", py.indexOf('"weights": {')));
const fromPy = new Set([
  ...[...weights.matchAll(/"([a-z_]+)":\s*[0-9.]+/g)].map((m) => m[1]),
  ...[...py.matchAll(/"factor":\s*"([a-z_]+)"/g)].map((m) => m[1]),
]);
check("the Python model names at least the six weighted factors and never_started", fromPy.size >= 7, [...fromPy].join(","));
const missing = [...fromPy].filter((f) => !RISK_FACTORS.includes(f));
check("RISK_FACTORS covers every factor the model emits", missing.length === 0, missing.join(","));
check("every RISK_FACTORS entry has its own step", RISK_FACTORS.every((f) => nextStep(f) && nextStep(f) !== FALLBACK_STEP));
check("an unknown factor gets the neutral step", nextStep("brand_new_signal") === FALLBACK_STEP);
check("a missing factor gets the neutral step, never a blank", nextStep(undefined) === FALLBACK_STEP && FALLBACK_STEP.length > 0);

/* 2–4. The board. */
const row = (id, band, score, reasons, name) => ({
  student_id: id, full_name: name, risk_score: score, band, reasons,
  last_active: "", days_inactive: null, weak_topics: [], weak_count: 0,
});
const r = (factor, weight, detail) => ({ factor, weight, detail });
const flagged = [
  row("S1", "medium", 50, [r("flashcard", 30, "Flashcard accuracy 41% over 88 answers")], "Ethan Chua"),
  row("S2", "high", 80, [
    r("osce_failure", 19.4, "Failed 9 of 12 graded OSCE attempts"),
    r("inactivity", 22.0, "No activity for 20 days"),
    r("safety", 14.2, "Safety fail on 9 of 12 gradable attempts"),
  ], "Nurul Aisyah"),
  ...Array.from({ length: 8 }, (_, i) => row(`S${10 + i}`, i < 3 ? "high" : "medium", 70 - i, [r("streak_broken", 5, "Check-in streak is broken")], `Student ${String.fromCharCode(65 + i)}`)),
  row("S99", "medium", 40, [r("mystery", 3, "Something new")], "Zed Unknown"),
];
const roster = [
  { student_id: "S1", full_name: "Ethan Chua", email: "e@x", role: "PSA" },
  { student_id: "S2", full_name: "Nurul Aisyah", email: "n@x", role: "OA" },
  ...Array.from({ length: 8 }, (_, i) => ({ student_id: `S${10 + i}`, full_name: `Student ${i}`, email: `${i}@x`, role: i % 2 ? "OT" : "oa" })),
];
const all = boardView(flagged, roster, "all");
check("N is the flagged list's length", all.total === flagged.length, String(all.total));
check("K is the high count", all.priority === flagged.filter((x) => x.band === "high").length, String(all.priority));
check(`at most ${BOARD_MAX} cards`, all.cards.length === BOARD_MAX);
check("the rest is counted, with its priority share", all.more === flagged.length - BOARD_MAX && all.morePriority === 0, `${all.more}/${all.morePriority}`);
check("high before medium, then score", all.cards[0].studentId === "S2" && all.cards.slice(0, 4).every((c) => c.band === "high"));
const s2 = all.cards[0];
check("evidence is reasons[0].detail of the heaviest reason, word for word", s2.evidence === "No activity for 20 days");
check("Also is the other reasons, heaviest first", s2.also.join("|") === "Failed 9 of 12 graded OSCE attempts|Safety fail on 9 of 12 gradable attempts");
check("Next follows the first reason's factor", s2.next === nextStep("inactivity"));
check("band words are severity, never deadlines", s2.bandWord === "Priority" && all.cards.find((c) => c.band === "medium").bandWord === "Watch");
check("the roster's role rides on the card", s2.role === "OA");
const tail = boardView(flagged, roster, "all", 50);
check("an unknown factor's card still ends in a step", tail.cards.find((c) => c.studentId === "S99").next === FALLBACK_STEP);

const ot = boardView(flagged, roster, "ot");
check("OT keeps only OT students", ot.cards.every((c) => c.role === "OT") && ot.total === 4, String(ot.total));
const oaPsa = boardView(flagged, roster, "oa_psa");
check("OA & PSA keeps OA and PSA (any case), drops unknown roles", oaPsa.total === 6 && oaPsa.cards.every((c) => c.role === "OA" || c.role === "PSA"), String(oaPsa.total));
check("a scoped board says it is scoped", ot.scoped === true);
const noRoster = boardView(flagged, null, "ot");
check("a failed roster read shows everyone, marked as unscoped", noRoster.total === flagged.length && noRoster.scoped === false);
check("All never needs the roster", boardView(flagged, null, "all").scoped === true);
check("an empty or broken payload is an empty board, not a throw", boardView(undefined, roster, "all").total === 0 && boardView([{}], roster, "all").total === 0);
check("disciplineOf maps the three roles", disciplineOf("OA") === "oa_psa" && disciplineOf("psa ") === "oa_psa" && disciplineOf("OT") === "ot" && disciplineOf("trainer") === null);

/* 5. Words and dates. 16:30Z on 15 Dec is 00:30 on 16 Dec in Singapore. */
check("dates key on the Singapore calendar", sgDayKey("2026-12-15T16:30:00Z") === "2026-12-16");
check("days ago counts Singapore days", sgDaysAgo("2026-12-15T15:59:00Z", Date.parse("2026-12-16T02:00:00Z")) === 1);
check("last active words", lastActiveLabel("2026-12-16T01:00:00Z", Date.parse("2026-12-16T05:00:00Z")) === "Today"
  && lastActiveLabel("2026-12-14T01:00:00Z", Date.parse("2026-12-16T05:00:00Z")) === "2 days ago"
  && lastActiveLabel("", Date.now()) === "No activity yet");
check("short dates", sgShortDate("2026-12-02T03:00:00Z") === "2 Dec");
check("a null rate is a dash, never 0%", pct01(null) === "—" && pct100(undefined) === "—" && pct01(0) === "0%" && pct100(61.6) === "62%");
check("a 0–1 rate times its n is the count", countFromRate01(0.6229508, 61) === 38 && countFromRate01(null, 9) === null);

/* 7. The "updated" stamp names the day once it isn't today (Singapore). */
{
  const now = Date.parse("2026-12-16T10:00:00+08:00");
  check("today is a bare time", sgStamp(Date.parse("2026-12-16T09:41:00+08:00"), now) === "09:41");
  check("yesterday says so", sgStamp(Date.parse("2026-12-15T16:20:00+08:00"), now) === "yesterday 16:20");
  check("older carries the date", sgStamp(Date.parse("2026-12-13T08:05:00+08:00"), now) === "13 Dec 08:05",
    sgStamp(Date.parse("2026-12-13T08:05:00+08:00"), now));
  check("the day turns at Singapore midnight, not UTC", sgStamp(Date.parse("2026-12-16T00:30:00+08:00"), now) === "00:30");
}

/* 6. The charts' arithmetic. A null bucket breaks the line; an isolated point is its own run. */
check("a null splits the line in two", JSON.stringify(runsOf([61, null, 74])) === "[[0],[2]]");
check("consecutive values are one run", JSON.stringify(runsOf([null, 50, 52, 55, null])) === "[[1,2,3]]");
check("all nulls draw nothing", runsOf([null, null]).length === 0);
const [lo, hi] = fitAxis([51, 58, 64]);
check("the axis fits the data in tens, inside 0–100", lo === 40 && hi === 70 && lo % 10 === 0, `${lo}-${hi}`);
check("the axis never leaves 0–100", fitAxis([2, 99])[0] === 0 && fitAxis([2, 99])[1] === 100);
check("a single value still gets a 20-point window", (() => { const [a, b] = fitAxis([62]); return b - a >= 20 && a <= 62 && b >= 62; })());

console.log(failures ? `\n${failures} failure(s)` : "\nall staffroom board checks pass");
process.exit(failures ? 1 : 0);
