/* Pure unit test for Today's view-model (docs/design-locks.md, "The staff room").
   No React, no DOM: node --experimental-strip-types frontend/tests/staffroom_today_logic.mjs

   What these assertions defend:
     1. the plaque and the foot line count the board truly at both widths: the wide line
        counts what is past the eighth card, the phone line what is past the fourth, each
        with its own priority share;
     2. "Teach next" ranks only confident groups, three at most, in rankTopics order, quotes
        the most-missed step verbatim and carries the counts behind every rate (0–1 rates
        times their n; flashcard recall is the one 0–100 figure); thin groups sit unranked;
     3. the printout's figures carry their count and window, a zero denominator is "—" and
        words, never 0%, and the station figures are exactly topicTotals over the groups;
     4. the trend keeps a null bucket null (a gap), never 0, and its sentence comes from
        `window`, never the last point. */
import { boardView } from "../src/components/staffroom/board.ts";
import { topicTotals } from "../src/components/staffroom/topicsView.ts";
import {
  plaqueCount, footLine, footLines, emptyLine, priorityWords, whiteboard, pctOf,
  activeFigure, passFigure, safetyFigure, trendData, trendTitle, trendSentence, PHONE_CARDS,
} from "../src/components/staffroom/todayView.ts";

let failures = 0;
const check = (name, cond, detail = "") => {
  if (cond) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ""}`); failures++; }
};

/* 1. The board's plaque and foot line. */
const row = (id, band, score) => ({
  student_id: id, full_name: `Student ${id}`, risk_score: score, band,
  reasons: [{ factor: "inactivity", weight: 5, detail: "No activity for 9 days" }],
  last_active: "", days_inactive: null, weak_topics: [], weak_count: 0,
});
// 4 high, then 6 medium: ten flagged, the first four Priority.
const flagged = [
  ...Array.from({ length: 4 }, (_, i) => row(`H${i}`, "high", 90 - i)),
  ...Array.from({ length: 6 }, (_, i) => row(`M${i}`, "medium", 60 - i)),
];
const board = boardView(flagged, [], "all");
check("plaque reads N · K priority", plaqueCount(board) === "10 · 4 priority", plaqueCount(board));
const { wide, phone } = footLines(board);
check("wide foot counts past the eighth card", wide.more === 2 && wide.morePriority === 0 && wide.lead === "2 more to watch" && wide.tail === "none priority", JSON.stringify(wide));
check("phone foot counts past the fourth card", phone.more === 6 && phone.morePriority === 0 && phone.lead === "6 more to watch", JSON.stringify(phone));
check("phone shows four cards", PHONE_CARDS === 4);

// Priority past the fourth card on a phone: 6 high, 2 medium.
const mostlyHigh = boardView([
  ...Array.from({ length: 6 }, (_, i) => row(`H${i}`, "high", 90 - i)),
  ...Array.from({ length: 2 }, (_, i) => row(`M${i}`, "medium", 60 - i)),
], [], "all");
const p2 = footLine(mostlyHigh, PHONE_CARDS);
check("phone foot carries the priority share it hides", p2.more === 4 && p2.morePriority === 2 && p2.tail === "2 priority", JSON.stringify(p2));
const w2 = footLine(mostlyHigh, mostlyHigh.cards.length);
check("nobody left over says so, with no count", w2.more === 0 && w2.tail === null && w2.lead === "See them all in Students", JSON.stringify(w2));
const three = boardView(flagged.slice(0, 3), [], "all");
check("a short board has nothing more at either width", footLines(three).wide.more === 0 && footLines(three).phone.more === 0);
check("an empty board's plaque is honest", plaqueCount(boardView([], [], "all")) === "0 · none priority");
check("priority words", priorityWords(1) === "1 priority" && priorityWords(0) === "none priority");
check("the empty line names a chosen discipline", emptyLine("all") === "Nobody needs you right now" && emptyLine("ot") === "Nobody in OT needs you right now" && emptyLine("oa_psa") === "Nobody in OA & PSA needs you right now");

/* 2. The whiteboard. */
const group = (g, label, weakness, low, osce = {}, flashcard = null, pool = "CLINICAL") => ({
  topic_group: g, label, pool, weakness_score: weakness, low_confidence: low, signals_present: [],
  flashcard,
  osce: {
    attempts: 0, students: 0, avg_score: null, scored_n: 0, pass_rate: null, graded_n: 0,
    safety_fail_rate: null, safety_gradable_n: 0, missed_top: [], legacy_excluded: 0,
    by_difficulty: { beginner: 0, intermediate: 0, advanced: 0 }, ...osce,
  },
});
const topics = [
  group("iop", "Intraocular Pressure", 0.61, false,
    { attempts: 12, students: 9, graded_n: 12, pass_rate: 4 / 12, safety_gradable_n: 12, safety_fail_rate: 3 / 12,
      missed_top: [{ step: "Ask about angle closure", count: 3, students: 3 }, { step: "Disinfect the tonometer prism", count: 7, students: 6 }] },
    { accuracy: 61.4, n: 180, students: 20 }),
  group("dil", "Pupil Dilation", 0.55, false,
    { attempts: 11, students: 8, graded_n: 11, pass_rate: 5 / 11, missed_top: [{ step: "Ask about angle-closure signs", count: 5, students: 5 }] }),
  group("va", "Visual Acuity", 0.40, false, { attempts: 9, students: 7, graded_n: 9, pass_rate: 6 / 9 }),
  group("ref", "Refraction", 0.30, false, { attempts: 9, students: 7, graded_n: 9, pass_rate: 7 / 9 }),
  // Weaker than all of them but off four stations: never ranked.
  group("oct", "OCT Imaging", 0.95, true, { attempts: 4, students: 2, graded_n: 4, pass_rate: 0 }),
  group("vf", "Visual Fields", null, true, { attempts: 2, students: 1 }),
  group("kn", "Anatomy", 0.8, true, {}, { accuracy: 40, n: 6, students: 2 }),
  group("lv", "Low Vision", 0.5, false, { attempts: 10, students: 6, graded_n: 10, pass_rate: 0.5 }, null, "OT"),
];
const wb = whiteboard(topics);
check("three at most", wb.teach.length === 3);
check("confident groups only, weakest first", wb.teach.map((t) => t.group).join(",") === "iop,dil,lv", wb.teach.map((t) => t.group).join(","));
const iop = wb.teach[0];
check("the most-missed step is the one missed most, verbatim", iop.missed?.step === "Disinfect the tonometer prism" && iop.missed?.students === 6);
check("counts behind the rates (0–1 × n), recall on its own 0–100 scale",
  iop.facts.join(" · ") === "Missed by 6 students · passed 4 of 12 stations · safety fails 3 of 12 · recall 61% of 180 answers", iop.facts.join(" · "));
// Topics and the whiteboard quote one step: most students first (the number printed), then misses.
const split = whiteboard([group("x", "Split", 0.9, false, { attempts: 9, students: 6, missed_top: [
  { step: "Missed often by few", count: 9, students: 3 }, { step: "Missed by more students", count: 4, students: 5 }] })]);
check("the step quoted is the one most students missed (topMissed)", split.teach[0].missed?.step === "Missed by more students" && split.teach[0].facts[0] === "Missed by 5 students", JSON.stringify(split.teach[0]));
check("a group with no safety step prints no safety count", !wb.teach[1].facts.some((f) => f.includes("safety")), wb.teach[1].facts.join(" · "));
check("a group with no missed step starts with its pass count", wb.teach[2].facts[0] === "Passed 5 of 10 stations" && wb.teach[2].missed === null, wb.teach[2].facts.join(" · "));
check("the pool rides along for the All view", iop.pool === "OA & PSA" && wb.teach[2].pool === "OT");
check("thin groups unranked, by name, with what they rest on",
  wb.thin.map((t) => `${t.label} (${t.evidence})`).join(", ") === "Anatomy (6 answers), OCT Imaging (4 stations), Visual Fields (2 stations)",
  wb.thin.map((t) => `${t.label} (${t.evidence})`).join(", "));
check("no topics is an empty board, not a throw", whiteboard(undefined).teach.length === 0 && whiteboard([null, {}]).thin.length === 0);

/* 3. The printout. */
check("active this week, of the cohort, 7 days", JSON.stringify(activeFigure({ total: 46, active_this_week: 31 })) === JSON.stringify({ key: "active", label: "Active this week", value: "31", detail: "of 46 · last 7 days" }));
check("a real zero active is a count, not a gap", activeFigure({ total: 46, active_this_week: 0 }).value === "0");
check("no cohort is a dash", activeFigure({ total: 0, active_this_week: 0 }).value === "—" && activeFigure(undefined).value === "—");

const totals = topicTotals(topics);
const pass = passFigure(totals);
check("the pass figure is topicTotals, count and window", pass.value === pctOf(totals.passed, totals.graded) && pass.detail === `${totals.passed} of ${totals.graded} · last 30 days`, `${pass.value} ${pass.detail}`);
check("38 of 61 is 62%", passFigure({ passed: 38, graded: 61, safetyFails: 0, safetyGradable: 0 }).value === "62%");
const safety = safetyFigure({ passed: 0, graded: 0, safetyFails: 5, safetyGradable: 58 });
check("safety fails with their own denominator", safety.value === "9%" && safety.detail === "5 of 58 with a safety step · last 30 days", `${safety.value} ${safety.detail}`);
const none = { passed: 0, graded: 0, safetyFails: 0, safetyGradable: 0 };
check("a zero denominator is a dash and words, never 0%",
  passFigure(none).value === "—" && passFigure(none).detail === "no scored stations in 30 days"
  && safetyFigure(none).value === "—" && safetyFigure(none).detail === "no station with a safety step in 30 days");
check("a real count never rounds to a false 0% or 100%", pctOf(1, 400) === "<1%" && pctOf(399, 400) === ">99%" && pctOf(0, 5) === "0%" && pctOf(5, 5) === "100%" && pctOf(1, 0) === "—");

/* 4. The trend. */
const trend = {
  discipline: "all", period: "day", complete: true,
  points: [
    { date: "2026-12-14", n: 3, avg_score: 58.4, pass_rate: 66.7, safety_fail_rate: 0 },
    { date: "2026-12-15", n: 0, avg_score: null, pass_rate: null, safety_fail_rate: null },
    { date: "2026-12-16", n: 2, avg_score: 0, pass_rate: null, safety_fail_rate: null },
  ],
  window: {
    avg_score: 61, pass_rate: 62, attempts: 61, students: 19, scored_n: 61, graded_n: 61, legacy_excluded: 0,
    min_students: 3, min_attempts: 5, trajectory: { band: "improving", delta: 7, n: 61, needed: 4 },
  },
};
const avg = trendData(trend, "avg_score");
check("labels are Singapore short dates", avg.map((d) => d.label).join(",") === "14 Dec,15 Dec,16 Dec", avg.map((d) => d.label).join(","));
check("a null bucket stays null, a real 0 stays 0", avg[1].value === null && avg[2].value === 0 && avg[0].value === 58.4);
check("n rides along", avg.map((d) => d.n).join(",") === "3,0,2");
const pr = trendData(trend, "pass_rate");
check("pass rate keeps its own gaps (0–100, unscaled)", pr[0].value === 66.7 && pr[1].value === null && pr[2].value === null);
check("week buckets say so", trendData({ ...trend, period: "week" }, "avg_score")[0].label === "w/c 14 Dec");
check("titles", trendTitle("avg_score", "day") === "Average station score, per day" && trendTitle("pass_rate", "week") === "Station pass rate, per week");
check("a broken payload is an empty series", trendData(undefined, "avg_score").length === 0 && trendData({ points: [{}] }, "avg_score")[0].value === null);

check("the sentence is the window's trajectory", trendSentence(trend) === "Average score up 7 points, first half to second (61 scored attempts)", trendSentence(trend));
// The last point reads 0; the window says up 7. The sentence must follow the window.
check("never points[last]", !trendSentence(trend).includes("0 points") && trendSentence(trend).includes("up 7"));
check("steady", trendSentence({ ...trend, window: { ...trend.window, trajectory: { band: "steady", delta: 1.2, n: 40, needed: 4 } } }) === "Average score steady across the window (40 scored attempts)");
check("insufficient says how many it has and needs",
  trendSentence({ ...trend, window: { ...trend.window, trajectory: { band: "insufficient", delta: null, n: 3, needed: 4 } } }) === "Too few scored stations for a direction yet: 3 of the 4 needed");
check("none at all says so",
  trendSentence({ ...trend, window: { ...trend.window, trajectory: { band: "insufficient", delta: null, n: 0, needed: 4 } } }) === "No scored stations in the last 30 days, so no direction yet");
check("no window, no sentence", trendSentence(undefined) === null && trendSentence({ points: [] }) === null);

console.log(failures ? `\n${failures} failure(s)` : "\nall staffroom Today checks pass");
process.exit(failures ? 1 : 0);
