/* Pure unit test for the staff room's Accounts view-model (docs/design-locks.md, "The staff
   room", Accounts). No React, no DOM:
     node --experimental-strip-types frontend/tests/staffroom_accounts_logic.mjs

   What these assertions defend:
     1. the register joins students and staff one row per address, a staff record wins (a
        promoted student signs in as staff), and staff never count as students;
     2. the filters and their counts, the search, and pages that clamp;
     3. the menu offers EXACTLY the old console's moves per role, none on your own row or the
        built-in admin, none at all when the page can't tell which row is yours, and no move
        ever removes staff access;
     4. one person: a role must be picked, and an address with an account is never sent;
     5. the CSV preview reads a file the way upload-csv does (Python's csv.DictReader, the same
        checks in the same order, the same row numbers) and sorts every row into exactly one
        of: will be added, already has an account (naming a role clash), repeats an address in
        the file, can't be read. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  registerRows, movesFor, currentRoleWords, filterCounts, visibleRows, pageSlice, PAGE_SIZE,
  checkOne, serverWords, csvRecords, csvDictRows, previewCsv, rowList, roleClash, repeatLine,
  MOVE_LABEL, EMAIL_RE, CSV_COLUMNS, PREVIEW_ROWS,
} from "../src/components/staffroom/accountsView.ts";

let failures = 0;
const check = (name, cond, detail = "") => {
  if (cond) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ` (${detail})` : ""}`); failures++; }
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ── 1. The register join ───────────────────────────────────────────────── */
const approved = [
  { email: "Bella.Sim@example.edu.sg", full_name: "Bella Sim", role: "OT", added_by: "a", added_at: "2026-12-01", student_id: "s-bella" },
  { email: "grace.tan@example.edu.sg", full_name: "Grace Tan", role: "OT", added_by: "a", added_at: "2026-12-03", student_id: "" },
  { email: "aidan.foo@example.edu.sg", full_name: "Aidan Foo", role: "oa", added_by: "a", added_at: "2026-11-01", student_id: "s-aidan" },
  // A student made a trainer: still in approved_students, but signs in as staff.
  { email: "coach.lim@example.edu.sg", full_name: "Lim Wei", role: "OA", added_by: "a", added_at: "2026-10-01", student_id: "s-lim" },
];
const staff = [
  { student_id: "s-me", full_name: "Admin One", email: "admin.one@example.edu.sg", role: "admin", status: "active", session_count: 0, streak: 0, last_active: "" },
  { student_id: "s-lim", full_name: "", email: "Coach.Lim@example.edu.sg", role: "trainer", status: "active", session_count: 0, streak: 0, last_active: "" },
  { student_id: "", full_name: "", email: "new.admin@example.edu.sg", role: "admin", status: "pending", session_count: 0, streak: 0, last_active: "" },
  { student_id: "s-b", full_name: "Built In", email: "boss@example.edu.sg", role: "admin", status: "active", session_count: 0, streak: 0, last_active: "", builtin: true },
];
const ME = " ADMIN.ONE@example.edu.sg ";
const rows = registerRows(approved, staff, ME);
const by = new Map(rows.map((r) => [r.email, r]));

check("one row per address: 4 students + 4 staff, the promoted student counted once", rows.length === 7, String(rows.length));
check("every key is trimmed and lower-cased", rows.every((r) => r.email === r.email.trim().toLowerCase()));
const lim = by.get("coach.lim@example.edu.sg");
check("a staff record wins over an approved row (they sign in as staff)", lim?.kind === "staff" && lim.roleLabel === "Trainer");
check("a staff row with no name takes the approved row's name", lim?.name === "Lim Wei", lim?.name);
check("a nameless staff row never shows a raw address as its name", !by.get("new.admin@example.edu.sg").name.includes("@"), by.get("new.admin@example.edu.sg").name);
check("your own row is found case- and space-blind, and sorts first", rows[0].email === "admin.one@example.edu.sg" && rows[0].you);
check("the rest sort by name", eq(rows.slice(1).map((r) => r.name), [...rows.slice(1).map((r) => r.name)].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))));
check("a student's role is shown upper-case as stored", by.get("aidan.foo@example.edu.sg").roleLabel === "OA");
check("signed in = approved row linked to an identity", by.get("bella.sim@example.edu.sg").signedIn && !by.get("grace.tan@example.edu.sg").signedIn);
check("a pending staff account reads as not signed in", by.get("new.admin@example.edu.sg").signedIn === false);
check("staff never count as students", rows.filter((r) => r.kind === "student").length === 3);

/* ── 2. Filters, search, pages ──────────────────────────────────────────── */
const counts = filterCounts(rows, "");
check("All · Students · Staff · Not signed in counts", eq(counts, { all: 7, students: 3, staff: 4, waiting: 2 }), JSON.stringify(counts));
check("Not signed in spans students and staff", eq(visibleRows(rows, "waiting", "").map((r) => r.email).sort(), ["grace.tan@example.edu.sg", "new.admin@example.edu.sg"]));
check("search matches a name, case-blind", eq(visibleRows(rows, "all", "  bella ").map((r) => r.email), ["bella.sim@example.edu.sg"]));
check("search matches an email", eq(visibleRows(rows, "all", "COACH.LIM").map((r) => r.email), ["coach.lim@example.edu.sg"]));
check("counts follow the search", eq(filterCounts(rows, "tan"), { all: 1, students: 1, staff: 0, waiting: 1 }));
const many = Array.from({ length: 51 }, (_, i) => i);
check("51 rows make 6 pages of ten", pageSlice(many, 1).pages === 6 && PAGE_SIZE === 10 && pageSlice(many, 1).rows.length === 10);
check("the last page holds the remainder", eq(pageSlice(many, 6).rows, [50]));
check("a page past the end clamps to the last", pageSlice(many, 9).page === 6);
check("an empty list is page 1 of 1", eq(pageSlice([], 3), { rows: [], page: 1, pages: 1 }));

/* ── 3. The moves, exactly ──────────────────────────────────────────────── */
check("a student: Make trainer, Make admin, Remove account…", eq(by.get("bella.sim@example.edu.sg").moves, ["make_trainer", "make_admin", "remove"]));
check("a not-signed-in student has the same moves", eq(by.get("grace.tan@example.edu.sg").moves, ["make_trainer", "make_admin", "remove"]));
check("a trainer: Make admin only", eq(lim.moves, ["make_admin"]));
check("an admin: Make trainer only", eq(by.get("new.admin@example.edu.sg").moves, ["make_trainer"]));
check("your own row: no moves", eq(rows[0].moves, []));
check("the built-in admin: no moves", eq(by.get("boss@example.edu.sg").moves, []));
check("no staff row is ever offered Remove (staff access is never removed here)", rows.filter((r) => r.kind === "staff").every((r) => !r.moves.includes("remove")));
const blind = registerRows(approved, staff, "");
check("when the page can't tell which row is yours, no row offers a move", blind.every((r) => r.moves.length === 0));
check("movesFor is total over the five cases", eq(
  [movesFor("student", "OA", false, false, true), movesFor("staff", "trainer", false, false, true), movesFor("staff", "admin", false, false, true),
   movesFor("staff", "admin", true, false, true), movesFor("student", "OT", false, true, true)],
  [["make_trainer", "make_admin", "remove"], ["make_admin"], ["make_trainer"], [], []]));
check("the menu names the current role", currentRoleWords(by.get("bella.sim@example.edu.sg")) === "OT student" && currentRoleWords(lim) === "Trainer");
check("the remove move reads as opening a confirm", MOVE_LABEL.remove === "Remove account…");
// The page never calls the endpoint that removes staff access.
const here = path.dirname(fileURLToPath(import.meta.url));
const room = path.join(here, "..", "src", "components", "staffroom");
const src = ["Accounts.tsx", "accountsView.ts", ...readdirSync(path.join(room, "accounts")).map((f) => path.join("accounts", f))]
  .map((f) => readFileSync(path.join(room, f), "utf8")).join("\n");
check("the scan reads the page, the view-model and every helper", src.includes("export function Accounts") && src.includes("/api/admin/approved"));
check("no code path calls DELETE /api/admin/promote", !/\/api\/admin\/promote\//.test(src) && !/method:\s*["']DELETE["'][^\n]*promote/.test(src));

/* ── 4. One person ──────────────────────────────────────────────────────── */
check("a role must be picked", checkOne({ name: "Ann Lee", email: "ann@x.sg", role: "" }, by).field === "role");
check("a name is required", checkOne({ name: "  ", email: "ann@x.sg", role: "OA" }, by).field === "name");
check("an email is required", checkOne({ name: "Ann", email: " ", role: "OA" }, by).field === "email");
check("a malformed email is caught", checkOne({ name: "Ann", email: "ann@", role: "OA" }, by).field === "email");
const dupe = checkOne({ name: "Bella", email: " BELLA.SIM@example.edu.sg ", role: "PSA" }, by);
check("an address with a student account is never sent", dupe.ok === false && dupe.existing?.email === "bella.sim@example.edu.sg" && /OT student/.test(dupe.message));
const dupeStaff = checkOne({ name: "Lim", email: "coach.lim@example.edu.sg", role: "admin" }, by);
check("an address with a staff account is never sent", dupeStaff.ok === false && dupeStaff.existing?.kind === "staff");
const fine = checkOne({ name: " Ann Lee ", email: " Ann@X.sg ", role: "admin" }, by);
check("a good entry is trimmed, lower-cased, and keeps the server's role values", fine.ok && fine.email === "ann@x.sg" && fine.name === "Ann Lee" && fine.role === "admin");
check("with no register loaded, the client check still validates the form", checkOne({ name: "A", email: "a@b.co", role: "OT" }, null).ok === true);
check("the server's 409 detail is shown word for word", serverWords(409, { detail: "You can't change your own role." }, "x") === "You can't change your own role.");
check("a validation array is not shown raw", serverWords(422, { detail: [{ loc: [] }] }, "Fallback.") === "Fallback.");
check("a rate limit gets words, not slowapi's", /too many/.test(serverWords(429, { error: "Rate limit exceeded: 20 per 1 minute" }, "x")));

/* ── 5. The CSV preview ─────────────────────────────────────────────────── */
// Python's csv module, excel dialect: quotes, doubled quotes, embedded newlines and commas,
// CRLF, and a blank line skipped by DictReader.
check("csv: quoted comma, doubled quote, CRLF", eq(csvRecords('a,"b,c","say ""hi"""\r\nd,e,f\r\n'), [["a", "b,c", 'say "hi"'], ["d", "e", "f"]]));
check("csv: a quoted field spans lines", eq(csvRecords('a,"line1\nline2",c\n'), [["a", "line1\nline2", "c"]]));
check("csv: a blank line is an empty record; a last line without a newline still counts", eq(csvRecords("a,b\n\nc,d"), [["a", "b"], [], ["c", "d"]]));
check("csv: a trailing comma makes an empty last field", eq(csvRecords("a,\n"), [["a", ""]]));
check("csv: text after a closing quote is kept (non-strict)", eq(csvRecords('"ab"cd,e\n'), [["abcd", "e"]]));
check("csv: an unterminated quote runs to the end of the file", eq(csvRecords('a,"bc\nd'), [["a", "bc\nd"]]));
check("csv: a quote inside an unquoted field is literal", eq(csvRecords('ab"c,d\n'), [['ab"c', "d"]]));
check("csv: the byte-order mark Excel writes is dropped", eq(csvRecords("﻿full_name,email,role\n")[0], ["full_name", "email", "role"]));
check("csv: a whitespace-only line is a row, not a blank", eq(csvRecords("  \n"), [["  "]]));
const dict = csvDictRows(csvRecords("full_name,email,role\nA,a@x.sg,OA\n\nB,b@x.sg\nC,c@x.sg,OT,extra\n"));
check("DictReader numbering: header is row 1, blank lines don't count", eq(dict.rows.map((r) => r.row), [2, 3, 4]));
check("DictReader: a short row reads its missing columns as absent", dict.rows[1].values.role === undefined);
check("DictReader: extra fields are ignored", dict.rows[2].values.role === "OT" && Object.keys(dict.rows[2].values).length === 3);
check("the email rule is the server's _EMAIL_RE", (() => {
  const py = readFileSync(path.join(here, "..", "..", "tools", "api", "routers", "admin.py"), "utf8");
  const m = py.match(/_EMAIL_RE = re\.compile\(r"([^"]+)"\)/);
  return m && m[1] === EMAIL_RE.source;
})());
check("the column names are the server's", (() => {
  const py = readFileSync(path.join(here, "..", "..", "tools", "api", "routers", "admin.py"), "utf8");
  return CSV_COLUMNS.every((c) => py.includes(`row.get("${c}")`));
})());

const file = [
  "full_name,email,role",
  "Alicia Ng,alicia.ng@example.edu.sg,OA",        // 2 add
  "Bryan Lee,BRYAN.LEE@example.edu.sg,ot",        // 3 add (case-blind email and role)
  "Bella Sim,bella.sim@example.edu.sg,PSA",       // 4 existing student, file says PSA, account OT
  "Aidan Foo,aidan.foo@example.edu.sg,OA",        // 5 existing student, same role
  "Clara Yeo,clara.yeo@example.edu.sg,PSA",       // 6 add
  "Lim,coach.lim@example.edu.sg,OA",              // 7 existing staff: always a clash
  "Hafiz Ong,hafiz.ong@example.edu.sg,OA",        // 8 add
  ",nobody@example.edu.sg,OA",                    // 9 no name
  "No Mail,,OA",                                  // 10 no email
  "Bad Mail,bad@mail,OA",                         // 11 not an email
  "No Role,norole@example.edu.sg,",               // 12 no role
  "Wrong Role,wrong@example.edu.sg,Trainer",      // 13 a staff role in a class list
  "",                                             // (blank: skipped, not numbered)
  ",,",                                           // 14 an empty row
  "Hafiz Again,Hafiz.Ong@example.edu.sg,OT",      // 15 repeats row 8
  "Bella Again,bella.sim@example.edu.sg,OT",      // 16 repeats an existing address
  "Daniel Koh,daniel.koh@example.edu.sg,OA",      // 17 add
  "Elena Tay,elena.tay@example.edu.sg,OT",        // 18 add
  "Farid Ali,farid.ali@example.edu.sg,PSA",       // 19 add
  "Hafiz Thrice,hafiz.ong@example.edu.sg,OA",     // 20 repeats row 8 again
].join("\r\n") + "\r\n";
const pv = previewCsv(file, by);
check("rows read excludes the header and the blank line", pv.rowsRead === 19, String(pv.rowsRead));
check("every row lands in exactly one bucket", pv.add.length + pv.existing.length + pv.repeatRows + pv.unreadable.length === pv.rowsRead);
check("will be added, in file order", eq(pv.add.map((a) => a.row), [2, 3, 6, 8, 17, 18, 19]));
check("an added row is lower-cased and its role upper-cased, as the server stores it", pv.add[1].email === "bryan.lee@example.edu.sg" && pv.add[1].role === "OT");
check("the first five parsed rows, the rest as a count", PREVIEW_ROWS === 5 && pv.add.slice(0, PREVIEW_ROWS).length === 5 && pv.add.length - PREVIEW_ROWS === 2);
check("existing accounts in full", eq(pv.existing.map((e) => e.email), ["bella.sim@example.edu.sg", "aidan.foo@example.edu.sg", "coach.lim@example.edu.sg"]));
check("a differing role is named", roleClash(pv.existing[0]) === "the file says PSA, the account stays OT");
check("a matching role is not", roleClash(pv.existing[1]) === "");
check("a staff account always clashes with a class list's role", roleClash(pv.existing[2]) === "the file says OA, the account stays Trainer");
check("repeats: grouped by address, every row named", eq(pv.repeats.map((r) => [r.email, r.rows, r.outcome]),
  [["hafiz.ong@example.edu.sg", [8, 15, 20], "added"], ["bella.sim@example.edu.sg", [4, 16], "existing"]]));
check("repeats count the skipped rows, not the addresses", pv.repeatRows === 3);
check("a repeat line reads as the mock", repeatLine(pv.repeats[0]) === "Rows 8, 15 and 20: hafiz.ong@example.edu.sg, added once");
check("unreadable rows by number, in the server's check order", eq(pv.unreadable.map((u) => u.row), [9, 10, 11, 12, 13, 14]));
check("unreadable reasons in words", eq(pv.unreadable.map((u) => u.reason), [
  "no name", "no email address", "“bad@mail” isn't an email address", "no role", "the role “Trainer” isn't OA, OT or PSA", "an empty row",
]));
check("rowList words", rowList([14]) === "Row 14" && rowList([8, 19]) === "Rows 8 and 19");
check("all three columns present: nothing missing", eq(pv.missingColumns, []));

const wrongHead = previewCsv("Name,Email,Role\nAnn,ann@x.sg,OA\n", by);
check("a header that isn't spelt exactly is reported, and every row is unreadable (as on the server)",
  eq(wrongHead.missingColumns, ["full_name", "email", "role"]) && wrongHead.unreadable.length === 1 && wrongHead.add.length === 0);
const spaced = previewCsv("full_name, email, role\nAnn,ann@x.sg,OA\n", by);
check("a space after a comma in the header is a different column name, as in DictReader", eq(spaced.missingColumns, ["email", "role"]));
const noRegister = previewCsv("full_name,email,role\nBella,bella.sim@example.edu.sg,OT\n", null);
check("without the register, existing can't be checked and says so", noRegister.checkedExisting === false && noRegister.add.length === 1);
check("an empty file reads no rows", previewCsv("", by).rowsRead === 0);

console.log(failures ? `\n${failures} FAILED` : "\nPASS: staffroom accounts logic");
process.exit(failures ? 1 : 0);
