/* Pure unit test for the staff room's Students cabinet (docs/design-locks.md, "The staff room").
   No React, no DOM: node --experimental-strip-types frontend/tests/staffroom_students_logic.mjs

   What these assertions defend:
     1. drawers group by role, case-insensitive and trimmed, and follow the discipline switch;
        a student with no discipline on file is still listed (under All);
     2. an account not signed in yet is an approved OA/OT/PSA row whose lower-cased email has
        no roster row; it sits at the end of its drawer and counts in no figure;
     3. staff are never students: a staff email or id on the roster or the approved list never
        lands in a student drawer or a count;
     4. the counts: per drawer, "need you", the cohort size, and that a failed at-risk or
        approved read is a gap (null), never a zero;
     5. the need filter, search (name or email, across drawers), and which drawers open;
     6. every sort key in both directions, gaps after figures, ties by name. */
import { cabinetView, defaultOpen, drawersWithRows, drawerOf, sortRows, nextSort, sortChoices, sortLabel, parseSort,
  sortValue, DEFAULT_SORT, FIRST_DIR, SORT_KEYS, weakLabel, streakLabel, countLabel, folderHref,
  scoreLabel, stationsLabel, answersLabel } from "../src/components/staffroom/studentsView.ts";

let failures = 0;
const check = (name, cond, detail = "") => {
  if (cond) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ""}`); failures++; }
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const NOW = Date.parse("2026-12-16T04:00:00Z"); // 12:00 in Singapore
const day = (n) => new Date(NOW - n * 86_400_000).toISOString();

const stu = (id, name, role, extra = {}) => ({
  student_id: id, full_name: name, email: `${id}@snec.test`, role,
  session_count: 3, streak: 1, last_active: day(1), learning_velocity: "stable", weak_topics: [], ...extra,
});
const roster = [
  stu("a1", "Aidan Foo", "OA", { streak: "21", session_count: "12", last_active: day(0), weak_topics: ["Tonometry"],
    station_score: 82.5, stations_scored: 4, recall: 91.2, recall_answers: 120 }),
  stu("a2", "Nurul Aisyah", " oa ", { streak: 0, session_count: 4, last_active: day(1), weak_topics: ["Visual acuity", "Pupils", "Tonometry"],
    station_score: 48, stations_scored: 2, recall: 55, recall_answers: 40 }),
  // Read fine, nothing yet: a gap with a count of 0.
  stu("a3", "Farah Iskandar", "Oa", { streak: 6, session_count: 9, last_active: day(5), weak_topics: ["Pupils"],
    station_score: null, stations_scored: 0, recall: null, recall_answers: 0 }),
  stu("p1", "Siti Rahmah", "PSA", { streak: 2, session_count: 1, last_active: day(3) }),
  stu("t1", "Dinesh Kumar", "ot", { streak: 4, session_count: 7, last_active: day(2), weak_topics: ["Lensometry", "OCT"],
    station_score: 70, stations_scored: 3, recall: 60, recall_answers: 10 }),
  stu("t2", "Hafiz Osman", "OT", { streak: null, session_count: "x", last_active: "", weak_topics: undefined }),
  stu("x1", "Rui Tan", "", { streak: 1 }),
  // A promoted student: a trainer now, but their roster row and approved row stay.
  stu("s1", "Coach Lim", "OA", { email: "Coach.Lim@SNEC.test" }),
];
const atRisk = [
  { student_id: "a2", band: "high", reasons: [], risk_score: 80, last_active: "", days_inactive: 1, weak_topics: [], weak_count: 0 },
  { student_id: "a3", band: "medium", reasons: [], risk_score: 50, last_active: "", days_inactive: 5, weak_topics: [], weak_count: 0 },
  { student_id: "t1", band: "medium", reasons: [], risk_score: 45, last_active: "", days_inactive: 2, weak_topics: [], weak_count: 0 },
  { student_id: "zz", band: "low", reasons: [], risk_score: 5, last_active: "", days_inactive: 0, weak_topics: [], weak_count: 0 },
];
const approved = [
  ...roster.filter((r) => r.student_id !== "s1").map((r) => ({ email: r.email.toUpperCase(), full_name: r.full_name, role: r.role, added_by: "", added_at: "", student_id: "" })),
  { email: " Mei.Ling@snec.test ", full_name: "Mei Ling Ong", role: "oa", added_by: "", added_at: "2026-12-12T02:00:00Z", student_id: "" },
  { email: "mei.ling@snec.test", full_name: "Mei Ling Ong", role: "OA", added_by: "", added_at: "2026-12-12T02:00:00Z", student_id: "" }, // repeated
  { email: "zoe@snec.test", full_name: "", role: "OT", added_by: "", added_at: "not a date", student_id: "" },
  { email: "coach.lim@snec.test", full_name: "Coach Lim", role: "OA", added_by: "", added_at: "", student_id: "" },
  { email: "newtrainer@snec.test", full_name: "New Trainer", role: "OA", added_by: "", added_at: "", student_id: "" },
  { email: "odd@snec.test", full_name: "Odd Role", role: "TRAINER", added_by: "", added_at: "", student_id: "" },
];
const staff = [
  { student_id: "s1", full_name: "Coach Lim", email: "coach.lim@snec.test", role: "trainer", status: "active", session_count: 2, streak: 0, last_active: day(0) },
  { student_id: "", full_name: "", email: "newtrainer@snec.test", role: "admin", status: "pending", session_count: 0, streak: 0, last_active: "" },
  { student_id: "s9", full_name: "Ada Admin", email: "ada@snec.test", role: "admin", status: "active", session_count: 5, streak: 3, last_active: day(2) },
];
const base = { roster, atRisk, approved, staff, discipline: "all", now: NOW };
const ids = (d) => d.rows.map((r) => r.id);
const drawer = (cab, key) => cab.drawers.find((d) => d.key === key);

/* 1. Grouping by role. */
check("drawerOf is case-insensitive and trimmed", drawerOf(" oa ") === "oa" && drawerOf("Psa") === "psa" && drawerOf("OT\n") === "ot");
check("drawerOf sends an unknown or empty role to Other", drawerOf("") === "other" && drawerOf(undefined) === "other" && drawerOf("trainer") === "other");
const all = cabinetView(base);
check("under All: OA, PSA, OT, then Other (someone has no discipline)", eq(all.drawers.map((d) => d.key), ["oa", "psa", "ot", "other"]));
check("OA holds the three OA students whatever their case", eq([...ids(drawer(all, "oa"))].sort(), ["a1", "a2", "a3"]));
check("PSA, OT and Other hold theirs", eq(ids(drawer(all, "psa")), ["p1"]) && eq([...ids(drawer(all, "ot"))].sort(), ["t1", "t2"]) && eq(ids(drawer(all, "other")), ["x1"]));
const oaPsa = cabinetView({ ...base, discipline: "oa_psa" });
check("OA & PSA shows exactly the OA and PSA drawers, no Staff", eq(oaPsa.drawers.map((d) => d.key), ["oa", "psa"]) && oaPsa.staff === null);
const ot = cabinetView({ ...base, discipline: "ot" });
check("OT shows exactly the OT drawer, no Staff", eq(ot.drawers.map((d) => d.key), ["ot"]) && ot.staff === null);
const noOther = cabinetView({ ...base, roster: roster.filter((r) => r.student_id !== "x1") });
check("the Other drawer is absent when nobody is in it", eq(noOther.drawers.map((d) => d.key), ["oa", "psa", "ot"]));
check("a row links to its folder, the id encoded", drawer(all, "oa").rows.every((r) => r.href === `/admin/students/${r.id}`) && folderHref("a/b c") === "/admin/students/a%2Fb%20c");

/* 2. Not signed in yet. */
const oaPend = drawer(all, "oa").pending;
check("an approved OA row with no roster row is pending in OA, once, by lower-cased email", eq(oaPend.map((p) => p.email), ["Mei.Ling@snec.test"]));
check("its added date reads as a short Singapore date", oaPend[0].added === "12 Dec" && oaPend[0].name === "Mei Ling Ong");
const otPend = drawer(all, "ot").pending;
check("an unreadable added date is blank, a missing name falls back to the address's name", eq(otPend, [{ email: "zoe@snec.test", name: "Zoe", added: "" }]));
check("an approved row matched to a roster row (any case) is not pending", all.drawers.every((d) => d.pending.every((p) => !/aidan|a1@/i.test(p.email))));
check("an approved row whose role is not OA, OT or PSA is never pending", all.drawers.every((d) => d.pending.every((p) => p.email !== "odd@snec.test")));
check("pending rows count in no drawer figure", drawer(all, "oa").count === 3 && drawer(all, "oa").notSignedIn === 1 && drawer(all, "ot").count === 2);
check("the cohort counts signed-in students only", all.students === 7 && all.notSignedIn === 2);

/* 3. Staff are never students. */
const everyone = all.drawers.flatMap((d) => [...d.rows.map((r) => r.email.toLowerCase()), ...d.pending.map((p) => p.email.toLowerCase())]);
check("a promoted student on the roster lands in no student drawer", !everyone.includes("coach.lim@snec.test"));
check("a staff email on the approved list is never a pending student", !everyone.includes("newtrainer@snec.test"));
check("the Staff drawer lists every staff account, signed-in first, by name", eq(all.staff.rows.map((s) => s.name), ["Ada Admin", "Coach Lim", "Newtrainer"]));
check("Staff counts its signed-in and its not-signed-in apart", all.staff.count === 2 && all.staff.notSignedIn === 1);
check("a staff account not signed in has no folder link and no figures", (() => { const p = all.staff.rows[2]; return p.href === null && !p.signedIn && p.sessions === null && p.lastActive === ""; })());
check("a signed-in staff account links to its folder", all.staff.rows[0].href === "/admin/students/s9" && all.staff.rows[0].role === "Admin");
const staffById = cabinetView({ ...base, staff: [{ ...staff[0], email: "" }] });
check("staff are also matched by id when the email differs", !staffById.drawers.flatMap(ids).includes("s1"));
const staffUnknown = cabinetView({ ...base, staff: null });
check("with no staff list the Staff drawer is null (the page says it failed)", staffUnknown.staff === null);

/* 4. Counts. */
check("need you per drawer: OA 2, PSA 0, OT 1", drawer(all, "oa").need === 2 && drawer(all, "psa").need === 0 && drawer(all, "ot").need === 1);
check("need you in the head: 3, a low band ignored", all.need === 3);
check("bands read from at-risk: high is Priority, medium is Watch", (() => { const r = drawer(all, "oa").rows; return r[0].bandWord === "Priority" && r[1].bandWord === "Watch" && r[2].bandWord === "" && r[2].band === null; })());
const noBands = cabinetView({ ...base, atRisk: null });
check("a failed at-risk read is a gap, never zero: need is null everywhere", noBands.need === null && noBands.drawers.every((d) => d.need === null));
check("…and no row carries a band, while every row still renders", noBands.drawers.every((d) => d.rows.every((r) => r.band === null && r.bandWord === "")) && noBands.students === 7);
const noApproved = cabinetView({ ...base, approved: null });
check("a failed approved read is a gap: notSignedIn null, no pending rows", noApproved.notSignedIn === null && noApproved.drawers.every((d) => d.pending.length === 0 && d.notSignedIn === 0));
check("the cohort follows the switch", oaPsa.students === 4 && ot.students === 2 && oaPsa.need === 2 && ot.need === 1);
const t2 = drawer(all, "ot").rows.find((r) => r.id === "t2");
check("unreadable sessions, streak, last active and weak topics are gaps", t2.sessions === null && t2.streak === null && t2.lastActiveAt === null && t2.weak === null && t2.lastActive === "No activity yet");
const a1 = drawer(all, "oa").rows.find((r) => r.id === "a1");
check("numeric strings are read as numbers", a1.streak === 21 && a1.sessions === 12 && a1.weak === 1 && a1.lastActive === "Today");
check("station score and recall come through with their counts", a1.station === 82.5 && a1.stations === 4 && a1.recall === 91.2 && a1.answers === 120);
const a3 = drawer(all, "oa").rows.find((r) => r.id === "a3");
check("nothing yet is a gap with a count of 0", a3.station === null && a3.stations === 0 && a3.recall === null && a3.answers === 0);
check("fields the payload lacks are gaps, counts included", t2.station === null && t2.stations === null && t2.recall === null && t2.answers === null);
check("the figure words", scoreLabel(82.5) === "83" && scoreLabel(48) === "48" && scoreLabel(0) === "0" && scoreLabel(null) === "—"
  && stationsLabel(4) === "over 4 stations" && stationsLabel(1) === "over 1 station" && stationsLabel(0) === "no stations yet" && stationsLabel(null) === ""
  && answersLabel(120) === "over 120 answers" && answersLabel(1) === "over 1 answer" && answersLabel(0) === "no answers yet" && answersLabel(null) === "");
check("figures read fine: neither column is marked unread", all.stationsUnread === false && all.recallUnread === false);
const unread = (over) => cabinetView({ ...base, roster: roster.map((r) => ({ ...r, ...over })) });
check("a failed cohort read (null counts) marks both columns unread", unread({ stations_scored: null, recall_answers: null, station_score: null, recall: null }).stationsUnread === true
  && unread({ stations_scored: null, recall_answers: null }).recallUnread === true);
check("an unreadable flashcard table marks recall only", unread({ recall_answers: null, recall: null }).recallUnread === true && unread({ recall_answers: null, recall: null }).stationsUnread === false);
check("the words: weak topics, streak, counts, gaps", weakLabel(3) === "3 weak topics" && weakLabel(1) === "1 weak topic" && weakLabel(0) === "0 weak topics"
  && weakLabel(null) === "—" && streakLabel(6) === "6 days" && streakLabel(1) === "1 day" && streakLabel(null) === "—" && countLabel(0) === "0" && countLabel(null) === "—");

/* 5. The need filter, search, and open drawers. */
const need = cabinetView({ ...base, needOnly: true });
check("the need filter keeps only flagged students", eq(need.drawers.flatMap(ids), ["a2", "a3", "t1"]));
check("the need filter drops pending rows and empties Staff", need.drawers.every((d) => d.pending.length === 0) && need.staff.rows.length === 0);
check("the need filter changes no count", need.students === all.students && drawer(need, "oa").count === 3 && drawer(need, "oa").notSignedIn === 1);
const byNameQ = cabinetView({ ...base, query: "  FARAH " });
check("search by name, trimmed and case-insensitive", eq(byNameQ.drawers.flatMap(ids), ["a3"]));
const byEmailQ = cabinetView({ ...base, query: "t1@SNEC" });
check("search by email", eq(byEmailQ.drawers.flatMap(ids), ["t1"]));
const acrossQ = cabinetView({ ...base, query: "in" }); // Mei Ling (pending, OA), Dinesh (OT), Ada Admin and Newtrainer (staff)
check("search runs across drawers, a pending match opens its drawer", eq(drawersWithRows(acrossQ), ["oa", "ot", "staff"]), drawersWithRows(acrossQ).join(","));
check("search finds a pending account too", eq(cabinetView({ ...base, query: "mei" }).drawers.flatMap((d) => d.pending.map((p) => p.name)), ["Mei Ling Ong"]));
check("search finds staff", eq(cabinetView({ ...base, query: "ada" }).staff.rows.map((s) => s.name), ["Ada Admin"]));
check("search with the need filter combines both", eq(cabinetView({ ...base, query: "dinesh", needOnly: true }).drawers.flatMap(ids), ["t1"]));
check("open by default: every drawer with someone who needs you", eq(defaultOpen(all), { oa: true, ot: true }));
check("open by default: otherwise the first", eq(defaultOpen(noBands), { oa: true }) && eq(defaultOpen(cabinetView({ ...base, atRisk: [] })), { oa: true }));
check("open by default under OT: OT", eq(defaultOpen(ot), { ot: true }));

/* 6. Sorting. */
const oa = (sort) => ids(drawer(cabinetView({ ...base, sort }), "oa"));
check("the default is need, descending", eq(DEFAULT_SORT, { key: "need", dir: "descending" }));
check("default order: Priority, Watch, the rest", eq(oa(DEFAULT_SORT), ["a2", "a3", "a1"]));
check("need ascending: the rest first", eq(oa({ key: "need", dir: "ascending" }), ["a1", "a3", "a2"]));
check("name A to Z and Z to A", eq(oa({ key: "name", dir: "ascending" }), ["a1", "a3", "a2"]) && eq(oa({ key: "name", dir: "descending" }), ["a2", "a3", "a1"]));
check("last active ascending: longest away first", eq(oa({ key: "last", dir: "ascending" }), ["a3", "a2", "a1"]));
check("last active descending: most recent first", eq(oa({ key: "last", dir: "descending" }), ["a1", "a2", "a3"]));
check("sessions both ways", eq(oa({ key: "sessions", dir: "ascending" }), ["a2", "a3", "a1"]) && eq(oa({ key: "sessions", dir: "descending" }), ["a1", "a3", "a2"]));
check("weak topics both ways", eq(oa({ key: "weak", dir: "descending" }), ["a2", "a1", "a3"]) && eq(oa({ key: "weak", dir: "ascending" }), ["a1", "a3", "a2"]));
check("streak both ways", eq(oa({ key: "streak", dir: "ascending" }), ["a2", "a3", "a1"]) && eq(oa({ key: "streak", dir: "descending" }), ["a1", "a3", "a2"]));
check("stations both ways, the gap last", eq(oa({ key: "station", dir: "ascending" }), ["a2", "a1", "a3"]) && eq(oa({ key: "station", dir: "descending" }), ["a1", "a2", "a3"]));
check("recall both ways, the gap last", eq(oa({ key: "recall", dir: "ascending" }), ["a2", "a1", "a3"]) && eq(oa({ key: "recall", dir: "descending" }), ["a1", "a2", "a3"]));
check("stations and recall start lowest first", FIRST_DIR.station === "ascending" && FIRST_DIR.recall === "ascending"
  && sortLabel({ key: "station", dir: "ascending" }) === "Lowest station score first" && sortLabel({ key: "recall", dir: "descending" }) === "Best recall first");
check("ties go by name in either direction", eq(oa({ key: "weak", dir: "descending" }).slice(1), ["a1", "a3"]) && eq(oa({ key: "weak", dir: "ascending" }).slice(0, 2), ["a1", "a3"]));
const otIds = (sort) => ids(drawer(cabinetView({ ...base, sort }), "ot"));
for (const key of ["last", "sessions", "weak", "streak", "station", "recall"]) {
  check(`a gap sorts after every figure on ${key}, both ways`, otIds({ key, dir: "ascending" }).at(-1) === "t2" && otIds({ key, dir: "descending" }).at(-1) === "t2");
}
const same = [
  { id: "b", name: "Lee", band: null, weak: 1, sessions: 1, streak: 1, lastActiveAt: 1, station: 1, recall: 1 },
  { id: "a", name: "lee", band: null, weak: 1, sessions: 1, streak: 1, lastActiveAt: 1, station: 1, recall: 1 },
  { id: "c", name: "Abe", band: null, weak: 1, sessions: 1, streak: 1, lastActiveAt: 1, station: 1, recall: 1 },
];
check("a full tie falls back to name, then id, so the order is stable", SORT_KEYS.filter((k) => k !== "name").every((key) =>
  eq(sortRows(same, { key, dir: "ascending" }).map((r) => r.id), ["c", "a", "b"]) && eq(sortRows(same, { key, dir: "descending" }).map((r) => r.id), ["c", "a", "b"])));
check("sortRows never mutates its input", eq(same.map((r) => r.id), ["b", "a", "c"]));
check("a new column starts at its first direction", eq(nextSort(DEFAULT_SORT, "last"), { key: "last", dir: "ascending" }) && eq(nextSort(DEFAULT_SORT, "weak"), { key: "weak", dir: "descending" }));
check("the same column flips", eq(nextSort(DEFAULT_SORT, "need"), { key: "need", dir: "ascending" }) && eq(nextSort({ key: "name", dir: "ascending" }, "name"), { key: "name", dir: "descending" }));
check("every key has a first direction and a label both ways", SORT_KEYS.every((k) => FIRST_DIR[k] && sortLabel({ key: k, dir: "ascending" }) && sortLabel({ key: k, dir: "descending" })));
check("the phone select offers each column once at its first direction", sortChoices(DEFAULT_SORT).length === SORT_KEYS.length && sortChoices(DEFAULT_SORT)[0].label === "Needs you first");
const flipped = sortChoices({ key: "name", dir: "descending" });
check("…and the current order when a header reversed it", flipped.length === SORT_KEYS.length + 1 && flipped.some((c) => c.value === "name:descending" && c.label === "Name, Z to A"));
check("sort values round-trip, junk is refused", eq(parseSort(sortValue({ key: "streak", dir: "descending" })), { key: "streak", dir: "descending" }) && parseSort("risk:up") === null && parseSort("") === null);

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1); }
console.log("\nAll students logic checks passed.");
