/* Pure unit test for a student's folder in the staff room (docs/design-locks.md, "The staff
   room"). No React, no DOM: node --experimental-strip-types frontend/tests/staffroom_folder_logic.mjs

   What these assertions defend:
     1. days active: Monday-start weeks on the Singapore calendar whatever the machine's zone,
        distinct days only, the current week "so far", nothing after today, and a stated gap
        when the 30-session read can't reach the window's start;
     2. the scale sentences: rounded before subtracting, peers counted by peers_n, a missing
        cohort said in words, a null value "No data yet" and never a 0;
     3. the findings: every rankFindings finding, in its order, word for word, a safety
        claim marked, and `insight: null` kept apart from "nothing to act on";
     4. the attempts: newest first in the table, denominators on every sub-score, only /100
        scores drawn (oldest first), a /40 attempt counted but never plotted;
     5. the mapping into the report builders keeps every meaningful null. */
import {
  PASS_MARK, SESSIONS_READ_CAP, MIN_REVIEWS_FOR_WEAK, toInsight, toAttempts, reportMeta, reportFileName,
  narrativeText, folderName, disciplineOfRole, bandFor, factsView, findingsView, scaleSentence, scaleViews,
  dateLabel, attemptsView, lastPoints, attemptsTitle, trajectoryWords, daysActiveView, topicsView, sessionsView,
} from "../src/components/staffroom/folderView.ts";
import { rankFindings } from "../src/aurora/lib/reportFindings.ts";

let failures = 0;
const check = (name, cond, detail = "") => {
  if (cond) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ""}`); failures++; }
};
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

/* 1. Days active. 16 Dec 2026 is a Wednesday; 10:00 in Singapore is 02:00 UTC. */
const NOW = Date.parse("2026-12-16T02:00:00Z");
check("the fixture's today is a Wednesday in Singapore", new Date(Date.parse("2026-12-16T00:00:00Z")).getUTCDay() === 3);
const ses = (ts, i = 0) => ({ session_id: `s${i}`, timestamp: ts, topic: "IOP", token_count: 0, model: "" });
const cas = (at, extra = {}) => ({ case_id: "CC-1", total_score: 0, passed: false, completed_at: at, ...extra });
const days = daysActiveView({
  sessions: [
    ses("2026-12-13T16:30:00Z", 1), // Mon 14 Dec 00:30 SGT, still Sun 13 Dec in UTC: this week
    ses("2026-12-14T03:00:00Z", 2), // Mon 14 Dec again: the same day counts once
    ses("2026-12-13T15:30:00Z", 3), // Sun 13 Dec 23:30 SGT: the week before
    ses("2026-12-17T03:00:00Z", 4), // tomorrow: never counted
    ses("None", 5),                 // what str(None) sends: no date, no day
    ses("2026-11-15T10:00:00Z", 6), // Sun 15 Nov: before the window
    ses("2026-11-16T00:00:00+08:00", 7), // Mon 16 Nov 00:00 SGT: the window's first day
  ],
  cases: [cas("2026-12-16T01:00:00Z"), cas("2026-12-08T04:00:00Z"), cas("2026-12-08T09:00:00Z")],
}, NOW);
eq("five Monday-start weeks, labelled by their Monday", days.weeks.map((w) => w.label), ["16 Nov", "23 Nov", "30 Nov", "7 Dec", "14 Dec"]);
eq("distinct Singapore days per week", days.weeks.map((w) => w.days), [1, 0, 0, 2, 2]);
eq("only the current week is partial", days.weeks.map((w) => !!w.partial), [false, false, false, false, true]);
check("the title reads the weeks, the last one so far", days.title === "Days active per week, last 5 weeks: 1, 0, 0, 2, then 2 so far this week", days.title);
check("no gap under the 30-session cap", days.gap === null);
const monday = daysActiveView({ sessions: [], cases: [cas("2026-12-13T16:30:00Z")] }, Date.parse("2026-12-13T17:00:00Z"));
check("01:00 Monday in Singapore is still Sunday in UTC, and the new week has begun",
  monday.weeks[4].label === "14 Dec" && monday.weeks[4].days === 1 && monday.weeks[3].label === "7 Dec", JSON.stringify(monday.weeks.slice(3)));
const sundayNight = daysActiveView({ sessions: [], cases: [cas("2026-12-20T15:00:00Z")] }, Date.parse("2026-12-20T15:30:00Z"));
check("Sunday 23:30 SGT is still the week that began on Monday 14 Dec", sundayNight.weeks[4].label === "14 Dec" && sundayNight.weeks[4].days === 1);
const capped = daysActiveView({
  sessions: Array.from({ length: SESSIONS_READ_CAP }, (_, i) => ses("2026-12-10T03:00:00Z", i)), cases: [],
}, NOW);
check("a full 30-session read that starts inside the window says what it can't see",
  capped.gap !== null && capped.gap.includes("10 Dec") && capped.gap.includes(String(SESSIONS_READ_CAP)), String(capped.gap));
const reaching = daysActiveView({
  sessions: [...Array.from({ length: SESSIONS_READ_CAP - 1 }, (_, i) => ses("2026-12-10T03:00:00Z", i)), ses("2026-11-01T03:00:00Z", 99)], cases: [],
}, NOW);
check("a full read that reaches back past the window has no gap", reaching.gap === null);

/* 2. The scale sentences and views. */
const sc = (value, cohort_avg, peers_n, delta = value != null && cohort_avg != null ? value - cohort_avg : null) =>
  ({ value, cohort_avg, delta, cohort_n: peers_n + (value == null ? 0 : 1), peers_n });
eq("below, with the cohort and its peers", scaleSentence(sc(54.4, 61.2, 22)), "7 below the cohort (61, from 22 peers)");
eq("above", scaleSentence(sc(74, 69, 31)), "5 above the cohort (69, from 31 peers)");
eq("rounded before subtracting (78.5 vs 61.4 is 79 vs 61)", scaleSentence(sc(78.5, 61.4, 22)), "18 above the cohort (61, from 22 peers)");
eq("level", scaleSentence(sc(60.2, 59.8, 4)), "Level with the cohort (60, from 4 peers)");
eq("one peer is singular", scaleSentence(sc(50, 40, 1)), "10 above the cohort (40, from 1 peer)");
eq("no cohort says so", scaleSentence(sc(64, null, 0)), "No cohort figure yet");
eq("an average with no peers is no cohort", scaleSentence(sc(64, 50, 0)), "No cohort figure yet");
eq("a null value is no data, never 0", scaleSentence(sc(null, 61, 22)), "No data yet (cohort 61, from 22 peers)");
eq("a null value and no cohort", scaleSentence(sc(null, null, 0)), "No data yet");
eq("null mastery draws no scales", scaleViews(null), []);
const views = scaleViews({ osce_mastery: sc(54.4, 61.2, 22), flashcard_mastery: sc(null, 69, 31), retention_mastery: sc(64, null, 0) });
eq("three scales in masteryRows' order, named for the trainer", views.map((v) => v.label), ["Stations", "Recall", "Retention"]);
check("a null scale shows a dash, never 0", views[1].value === null && views[1].valueLabel === "—");
check("the cohort tick is the rounded mean, or nothing", views[0].cohort === 61 && views[2].cohort === null);
check("the aria label carries both numbers", views[0].aria === "Stations: 54 out of 100; cohort average 61 from 22 peers", views[0].aria);

/* 3. The findings. */
const rawInsight = {
  topics: [
    { topic: "intraocular_pressure", flag: "knows_cant_do", flashcards: { value: 82, n: 34, band: "strong" }, station: { value: 47, n: 2, band: "weak" }, retention: { value: 0, n: 0, band: "absent" } },
    { topic: "pupil_dilation", flag: "rote", flashcards: { value: 40, n: 12, band: "weak" }, station: { value: 80, n: 3, band: "strong" }, retention: { value: 0, n: 0, band: "absent" } },
  ],
  contrasts: [{ topic: "visual_acuity", axis: "station", student: 40, cohort_mean: 70, peers: 9, label: "" },
              { topic: "tonometry", axis: "flashcards", student: 20, cohort_mean: null, peers: 1, label: "" }],
  mark_loss: { lost: { checklist: 21, consult: 9, judgement: 7 }, total_lost: 37, shares: { checklist: 56.8, consult: 24.3, judgement: 18.9 }, attempts: 4, excluded_legacy: 0 },
  offenders: [{ action: "Perform hand hygiene", missed: 3, critical: true, appeared: 4 }, { action: "Check the IOP reading", missed: 4, critical: false, appeared: 5 }],
  critical_offenders: [{ action: "Perform hand hygiene", missed: 3, critical: true, appeared: null }],
  osce_trajectory: { band: "declining", delta: -12, n: 6, needed: 4, first_mean: 60, second_mean: 48 },
  flashcard_trajectory: { band: "insufficient", delta: null, n: 1, needed: 4, first_mean: null, second_mean: null },
  consultations: [], excluded: { unmapped_case: 0, unscored: 0 },
};
const ranked = rankFindings(toInsight(rawInsight));
const found = findingsView(rawInsight);
check("every rankFindings finding is shown (none capped)", found.length === ranked.length && found.length >= 6, `${found.length}/${ranked.length}`);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
check("in rankFindings' order, word for word (a claim starts with a capital)", found.every((f, i) => f.claim === cap(ranked[i].claim) && f.evidence === ranked[i].evidence && f.next === ranked[i].action));
check("a claim that opens on a topic tag starts a sentence", found.some((f) => f.claim.startsWith("Intraocular pressure is known")));
check("numbered from 1", found.map((f) => f.n).join(",") === found.map((_, i) => i + 1).join(","));
check("a safety-critical claim comes first and is marked", found[0].safety && found[0].kind === "critical_safety" && found[0].claim.includes("Perform hand hygiene"));
check("only safety claims are marked", found.filter((f) => f.safety).length === 1);
check("the safety finding keeps the ledger's denominator", found[0].evidence.includes("3 of 4"), found[0].evidence);
check("no cohort baseline, no cohort claim", !found.some((f) => f.claim.toLowerCase().includes("tonometry")));
check("insight: null is no findings at all (null), not an empty list", findingsView(null) === null && findingsView(undefined) === null);
check("an insight with nothing in it is an empty list", Array.isArray(findingsView({})) && findingsView({}).length === 0);

/* 3b. The trajectory, the server's own. */
eq("declining in words, with the halves", trajectoryWords(rawInsight), "Going backwards over 6 attempts · first half 60, second 48");
eq("improving", trajectoryWords({ osce_trajectory: { band: "improving", delta: 7, n: 4, needed: 4, first_mean: 51, second_mean: 58 } }), "Improving over 4 attempts · first half 51, second 58");
eq("too few says how many are needed", trajectoryWords({ osce_trajectory: { band: "insufficient", delta: null, n: 2, needed: 4, first_mean: null, second_mean: null } }), "Not enough scored attempts for a trend yet (2 so far, 4 needed)");
check("no insight, no trajectory", trajectoryWords(null) === null);
check("an insight without a trajectory invents none", trajectoryWords({ topics: [] }) === null);
check("an unknown band invents none", trajectoryWords({ osce_trajectory: { band: "sideways", n: 5, needed: 4 } }) === null);

/* 4. The attempts. */
const cases = [
  { case_id: "CC-A", total_score: 24, passed: false, completed_at: "2026-07-01T03:00:00Z" }, // /40 era: no score_100
  { case_id: "CC-B", total_score: 30, passed: false, completed_at: "2026-11-18T03:00:00Z", score_100: 44, safe: false,
    consult_technique: 40, judgement_safety: 38, missed_critical: ["Perform hand hygiene"] },             // ×50 era, no stamp
  { case_id: "CC-B", total_score: 33, passed: true, completed_at: "2026-12-12T03:00:00Z", score_100: 63, safe: true,
    checklist_coverage: 32, consult_technique: 24, judgement_safety: 7, grade_scale: 2, missed_critical: [] },
  { case_id: "CC-C", case_title: "The Red Eye Emergency", patient_name: "Mdm Tan", total_score: 28, passed: false, completed_at: "2026-11-27T03:00:00Z", score_100: 58,
    checklist_coverage: 0, consult_technique: 30, judgement_safety: 28, grade_scale: 2 },
  { case_id: "CC-D", total_score: 0, passed: false, completed_at: "", score_100: 10, grade_scale: 2 },
];
const av = attemptsView(cases, NOW);
eq("the table is newest first, an undated attempt last", av.rows.map((r) => r.id), ["CC-B", "CC-C", "CC-B", "CC-A", "CC-D"]);
eq("a station is its title and patient; the id only when the library has no such case",
  [av.rows[1].station, av.rows[0].station], ["The Red Eye Emergency · Mdm Tan", "CC-B"]);
check("the chart names it by its title", av.points.some((p) => p.caseLabel === "The Red Eye Emergency"), JSON.stringify(av.points));
{
  const [named, bare] = toAttempts({ attempts: [{ case_id: "c1", case_title: "The Red Eye Emergency", patient_name: "Mdm Tan" }, { case_id: "c2" }] });
  eq("the downloads carry the same names", [named.station, bare.station, named.caseId], ["The Red Eye Emergency · Mdm Tan", "c2", "c1"]);
}
eq("scores keep their scale", av.rows.map((r) => r.score), ["63/100", "58/100", "44/100", "24/40", "10/100"]);
eq("sub-scores carry denominators per era", av.rows.slice(0, 3).map((r) => r.sub), ["32/40 · 24/30 · 7/30", "0/40 · 30/30 · 28/30", "40/50 · 38/50"]);
check("a sub-score 0 is a score, not a gap", av.rows[1].sub.startsWith("0/40"));
eq("safety in words, a gap when ungraded", av.rows.map((r) => r.safety), ["Safe", "—", "Unsafe", "—", "—"]);
eq("missed critical steps verbatim", av.rows[2].missed, ["Perform hand hygiene"]);
check("a date this year needs no year", av.rows[3].when === "1 Jul", av.rows[3].when);
check("an attempt with no date says so", av.rows[4].when === "—");
eq("the chart is /100 scores only, oldest first", av.points.map((p) => p.value), [10, 44, 58, 63]);
eq("filled means passed", av.points.map((p) => p.passed), [false, false, false, true]);
check("the station rides on each dot", av.points[3].caseLabel === "CC-B");
check("the /40 attempt is counted, never drawn", av.legacy === 1);
eq("the chart keeps the latest few, and says how many there were", lastPoints(av.points, 2), { shown: av.points.slice(-2), total: 4 });
check("the chart's title names the count, the span, the passes and the line",
  attemptsTitle(av.points.slice(1)) === `3 station scores from 18 Nov to 12 Dec; 1 passed; pass mark ${PASS_MARK}`, attemptsTitle(av.points.slice(1)));
check("the pass line is the server's 60", PASS_MARK === 60);
check("dates are Singapore days", dateLabel("2026-12-15T16:30:00Z", NOW) === "16 Dec" && dateLabel("2025-12-15T03:00:00Z", NOW) === "15 Dec 2025");

/* 5. The mapping into the report builders. */
const ins = toInsight(rawInsight);
check("a missing cohort mean stays null", ins.contrasts[1].cohortMean === null);
check("an offender with no denominator stays null", ins.criticalOffenders[0].appeared === null && ins.offenders[0].appeared === 4);
check("an unknown cell band is absent, not thin", toInsight({ topics: [{ topic: "x", flashcards: { band: "??" } }] }).topics[0].flashcards.band === "absent");
check("snake_case trajectory crosses", ins.osceTrajectory.firstMean === 60 && ins.osceTrajectory.secondMean === 48);
const ledger = toAttempts({ attempts: [
  { case_id: "A", score_100: null, safe: null, checklist_detail: null },
  { case_id: "B", score_100: 70, safe: false, checklist_detail: [], missed_critical: ["x"] },
] });
check("no ledger (null) and an empty ledger ([]) stay different", ledger[0].checklistDetail === null && Array.isArray(ledger[1].checklistDetail) && ledger[1].checklistDetail.length === 0);
check("a null score and safety stay null", ledger[0].score100 === null && ledger[0].safe === null && ledger[1].safe === false);
check("a failed or empty ledger body is no attempts", toAttempts(null).length === 0 && toAttempts({}).length === 0);
const meta = reportMeta({ student_id: "abcdef1234", full_name: "", email: "a@x", role: "OA" }, new Date("2026-12-16T02:00:00Z"));
check("a nameless report is headed by the id", meta.fullName === "abcdef1234");
check("the file name keeps the console's convention", reportFileName("OSCE-Dossier", "abcdef1234", new Date("2026-12-16T02:00:00Z")) === "EyeBot-OSCE-Dossier-abcdef12-2026-12-16.html");
check("an empty AI reply says so, never a blank", narrativeText({ narrative: "  " }).startsWith("No AI summary") && narrativeText({ narrative: " Text. " }) === "Text.");

/* 6. Who, the facts and the topics. */
check("a name never shows as an address", folderName({ full_name: "", email: "nurul.aisyah07@x.sg" }) === "Nurul Aisyah");
check("no name at all is said in words", folderName({ full_name: "", email: "" }) === "Unnamed student");
eq("a discipline with its name", disciplineOfRole("oa"), { code: "OA", name: "Ophthalmic Assistant" });
check("a blank role is nothing", disciplineOfRole("") === null);
eq("the band comes from the at-risk list", bandFor([{ student_id: "S1", band: "medium" }], "S1"), { band: "medium", word: "Watch" });
check("not on the list (or not loaded), no band", bandFor([{ student_id: "S2", band: "high" }], "S1") === null && bandFor(undefined, "S1") === null);
const facts = factsView({ last_active: "2026-12-15T03:00:00Z", session_count: 18, streak: 1, cases }, NOW);
eq("four facts from the payload", facts.map((f) => `${f.k}: ${f.v}${f.sub ? ` (${f.sub})` : ""}`),
  ["Last active: Yesterday", "Sessions: 18", "Check-in streak: 1 day", "Stations done: 4 (1 passed · 5 attempts)"]);
check("no stations, no made-up sub-line", factsView({ last_active: "", session_count: 0, streak: 0, cases: [] }, NOW)[3].sub === undefined);
const topics = topicsView({
  weak_topics: ["pupil_dilation"], missed_findings: ["RAPD"],
  flashcard_accuracy: { iop: { correct: 28, total: 34, pct: 82.4 }, va: { correct: 1, total: 3, pct: 33.3 }, lens: { correct: 3, total: 6, pct: 50 }, none: { correct: 0, total: 0, pct: 0 } },
  retention_scores: { pupil_dilation: 0.41, iop: 0.9 },
});
eq("flashcards lowest first, too few to judge last, empty topics dropped", topics.cards.map((c) => `${c.topic} ${c.pct} ${c.correct}/${c.total}${c.thin ? " thin" : ""}${c.weak ? " weak" : ""}`),
  ["lens 50 3/6 weak", "iop 82 28/34", "va 33 1/3 thin"]);
check(`weak needs ${MIN_REVIEWS_FOR_WEAK} answers`, MIN_REVIEWS_FOR_WEAK === 5);
eq("retention 0–1 reads as a percentage", topics.retention, [{ topic: "pupil dilation", pct: 41 }, { topic: "iop", pct: 90 }]);
eq("weak topics read as words", topics.weak, ["pupil dilation"]);
eq("sessions keep their order, with a Singapore date and time", sessionsView([ses("2026-12-15T03:05:00Z", 1)], NOW).map((s) => `${s.when} ${s.time} ${s.topic}`), ["15 Dec 11:05 IOP"]);

console.log(failures ? `\n${failures} FAILED` : "\nPASS: staffroom folder logic");
process.exit(failures ? 1 : 0);
