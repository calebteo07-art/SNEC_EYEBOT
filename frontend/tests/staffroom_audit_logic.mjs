/* Pure unit test for the staff room's Audit view-model, the logbook (docs/design-locks.md,
   "The staff room"). No React, no DOM: node --experimental-strip-types frontend/tests/staffroom_audit_logic.mjs

   What these assertions defend:
     1. every action the backend writes (read from the Python source, so a new one there fails
        here) has its own plain sentence, and an unknown action still names actor, action and
        target, never a blank;
     2. a stored id becomes a name only through the roster/staff lists; an address stays an
        address; an unknown id prints its short form, never "undefined";
     3. days are Singapore days: an event just after 16:00 UTC opens the next morning's page;
     4. the filter mapping (Everything · Sign-ins · Security · Roles) and the failures;
     5. search reads the sentence as printed and every raw field;
     6. the tally's scope says which days it counts. */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  KNOWN_ACTIONS, SIGN_IN_ACTIONS, SECURITY_ACTIONS, ROLE_ACTIONS, FAULT_ACTIONS, FILTERS,
  inFilter, isFailure, nameBook, personLabel, sentence, sentenceText, capitalise, roleWords,
  matches, groupByDay, dayNote, spanWords, tally, recordFields, sgStamp, lineTime, eventKey,
} from "../src/components/staffroom/auditView.ts";

let failures = 0;
function test(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`  FAIL ${name}\n       ${e.message}`); }
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ADMIN = "11111111-2222-4333-8444-555555555555";
const STUDENT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const GONE = "6393d988-0b6f-4a1e-9c2d-123456789abc";
const names = nameBook([
  { student_id: ADMIN, full_name: "Admin One", email: "admin.one@example.edu.sg" },
  { student_id: STUDENT, full_name: "Ryan Teo", email: "ryan.teo@example.edu.sg" },
  { student_id: "", full_name: "Pending Trainer", email: "p@example.edu.sg" },
  null,
]);

let n = 0;
const ev = (action, o = {}) => ({
  audit_id: `id-${++n}`, ts: "2026-12-16T01:12:07.123+00:00", actor: "x@example.edu.sg", action,
  target: "", feature: "auth", detail: "", ip: "10.0.4.33", ...o,
});
const line = (e) => sentenceText(sentence(e, names));

console.log("staffroom audit logic");

test("KNOWN_ACTIONS is exactly what the backend writes to audit_events", () => {
  const found = new Set();
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) { if (f !== "__pycache__") walk(p); continue; }
      if (!f.endsWith(".py")) continue;
      const src = readFileSync(p, "utf8");
      for (const m of src.matchAll(/insert_audit_event\(/g)) {
        const call = src.slice(m.index, m.index + 320);
        const a = /action\s*=\s*"(\w+)"(?:\s+if\s+[\w.]+\s+else\s+"(\w+)")?/.exec(call);
        if (a) { found.add(a[1]); if (a[2]) found.add(a[2]); }
      }
    }
  };
  walk(path.join(ROOT, "tools"));
  assert.ok(found.size >= 15, `expected the audit writers, found ${found.size}`);
  // Written by the live app (main's admin.py upload-csv) into the same Supabase table, so this
  // tree's scan can't see it; drop it here only once main no longer writes it.
  found.add("import_students");
  assert.deepEqual([...found].sort(), [...KNOWN_ACTIONS].sort());
});

test("every known action has its own plain sentence, never a blank or a raw name", () => {
  for (const a of KNOWN_ACTIONS) {
    const e = ev(a, { actor: ADMIN, target: "bella.sim@example.edu.sg", detail: "role=TRAINER", feature: "guardrail" });
    const t = line(e);
    assert.ok(t.length > 8, `${a}: "${t}"`);
    assert.ok(!/undefined|null|NaN/.test(t), `${a}: "${t}"`);
    // The fallback prints the raw action name, so a known action must not.
    assert.ok(!t.includes(a), `${a} falls to the fallback: "${t}"`);
  }
});

test("the sentences read as a colleague would say them", () => {
  assert.equal(line(ev("promote", { actor: ADMIN, target: "bella.sim@example.edu.sg", detail: "role=trainer" })),
    "Admin One made bella.sim@example.edu.sg a trainer");
  assert.equal(line(ev("promote", { actor: ADMIN, target: "b@x.sg", detail: "role=admin" })), "Admin One made b@x.sg an admin");
  assert.equal(line(ev("promote", { actor: ADMIN, target: "b@x.sg", detail: "" })), "Admin One changed b@x.sg’s role");
  assert.equal(line(ev("login_failed", { actor: "x@example.edu.sg", detail: "wrong password" })),
    "Failed sign-in for x@example.edu.sg: wrong password");
  assert.equal(line(ev("login_denied", { detail: "not in approved list" })), "Sign-in refused for x@example.edu.sg: no account for this address");
  assert.equal(line(ev("login_denied", { detail: "no password set" })), "Sign-in refused for x@example.edu.sg: no password set yet");
  assert.equal(line(ev("login_success", { detail: "role=student" })), "x@example.edu.sg signed in");
  assert.equal(line(ev("login_success", { detail: "role=admin" })), "x@example.edu.sg signed in as an admin");
  assert.equal(line(ev("password_change", { actor: STUDENT, target: "ryan.teo@example.edu.sg" })), "ryan.teo@example.edu.sg changed their password");
  assert.equal(line(ev("reset_failed", { detail: "incorrect or expired code" })), "Password reset failed for x@example.edu.sg: wrong or expired code");
  assert.equal(line(ev("approve_student", { actor: ADMIN, target: "g@x.sg", detail: "role=OA" })), "Admin One added g@x.sg as an OA student");
  assert.equal(line(ev("approve_student", { actor: ADMIN, target: "g@x.sg", detail: "role=PSA" })), "Admin One added g@x.sg as a PSA student");
  assert.equal(line(ev("create_staff", { actor: ADMIN, target: "c@x.sg", detail: "role=TRAINER" })), "Admin One added c@x.sg as a trainer");
  assert.equal(line(ev("demote", { actor: ADMIN, target: "c@x.sg" })), "Admin One removed c@x.sg’s staff access");
  assert.equal(line(ev("unapprove_student", { actor: ADMIN, target: "old@x.sg" })), "Admin One removed old@x.sg’s account");
  // One event per class import, counts only (admin.py upload-csv).
  assert.equal(line(ev("import_csv", { actor: ADMIN, detail: "imported=2 skipped=1 emails_failed=1" })),
    "Admin One imported a class list: 2 accounts added, 1 row skipped, 1 email didn’t send");
  assert.equal(line(ev("import_csv", { actor: ADMIN, detail: "imported=12 skipped=0 emails_failed=0" })),
    "Admin One imported a class list: 12 accounts added");
  assert.equal(line(ev("import_csv", { actor: ADMIN, detail: "imported=0 skipped=3 emails_failed=0" })),
    "Admin One imported a class list: no accounts added, 3 rows skipped");
  assert.equal(line(ev("import_csv", { actor: ADMIN, detail: "" })), "Admin One imported a class list");
  // The live app (main) writes the same table under its own name, with the created emails in
  // the target and no emails_failed count. Same sentence; the address list stays in the record.
  assert.equal(line(ev("import_students", { actor: ADMIN, target: "a@x.sg,b@x.sg", detail: "imported=2 skipped=1" })),
    "Admin One imported a class list: 2 accounts added, 1 row skipped");
  assert.equal(line(ev("input_blocked", { actor: STUDENT, feature: "guardrail", detail: "reason=injection" })), "The tutor blocked a message from Ryan Teo");
  assert.equal(line(ev("input_blocked", { actor: STUDENT, feature: "guardrail_case" })), "The patient chat blocked a message from Ryan Teo");
  assert.equal(line(ev("input_blocked", { actor: STUDENT, feature: "guardrail_action" })), "The station blocked a message from Ryan Teo");
  assert.equal(line(ev("input_blocked", { actor: STUDENT, feature: "new_place" })), "A message from Ryan Teo was blocked");
  assert.equal(line(ev("output_flagged", { actor: STUDENT, feature: "guardrail" })), "The tutor’s reply to Ryan Teo was flagged");
  assert.equal(line(ev("mastery_block_failed", { actor: ADMIN, target: STUDENT })), "Couldn’t work out Ryan Teo’s level when Admin One opened their folder");
  assert.equal(line(ev("league_rollover_error", { actor: "system" })), "The weekly league reset failed");
});

test("an unknown action still shows actor, action and target", () => {
  assert.equal(line(ev("export_csv", { actor: ADMIN, target: "g@x.sg" })), "Admin One recorded “export_csv” for g@x.sg");
  assert.equal(line(ev("export_csv", { actor: ADMIN })), "Admin One recorded “export_csv”");
  assert.equal(line(ev("", { actor: "" })), "Someone recorded “an unnamed action”");
  assert.equal(isFailure("export_csv_failed"), false, "an unknown action borrows no severity");
});

test("names: an id becomes a name via the lists only; an address stays an address", () => {
  assert.equal(personLabel(ADMIN, names), "Admin One");
  assert.equal(personLabel("bella@x.sg", names), "bella@x.sg");
  assert.equal(personLabel(GONE, names), "account 6393d988");
  assert.equal(personLabel("system", names), "the app");
  assert.equal(personLabel("", names), "someone");
  assert.equal(personLabel(undefined), "someone");
  assert.equal(personLabel(ADMIN), "account 11111111", "no lists, no name");
  // A row with no name gets a name-shaped label from its address, never the address itself.
  assert.equal(nameBook([{ student_id: GONE, full_name: "", email: "mei.ling@x.sg" }]).get(GONE), "Mei Ling");
  assert.equal(names.size, 2, "rows without an id are skipped");
  // Capitalised at the start, unless the sentence starts with an address.
  assert.equal(line(ev("reset_requested", { actor: GONE })), "Account 6393d988 asked for a password reset code");
  assert.equal(sentenceText(capitalise([{ text: "x@y.sg" }, { text: " signed in" }])), "x@y.sg signed in");
});

test("roles parse from the detail whatever its case", () => {
  assert.equal(roleWords("role=OT"), "an OT student");
  assert.equal(roleWords("role=trainer"), "a trainer");
  assert.equal(roleWords("role=ADMIN"), "an admin");
  assert.equal(roleWords("role=wizard"), null);
  assert.equal(roleWords(""), null);
  assert.equal(roleWords(undefined), null);
});

test("filters: Sign-ins, Security and Roles map exactly; Everything is everything", () => {
  assert.deepEqual(FILTERS.map((f) => f.label), ["Everything", "Sign-ins", "Security", "Roles"]);
  assert.deepEqual([...SIGN_IN_ACTIONS].sort(), ["login_denied", "login_failed", "login_success", "password_change", "reset_completed", "reset_failed", "reset_requested"]);
  assert.deepEqual([...SECURITY_ACTIONS].sort(), ["input_blocked", "login_denied", "login_failed", "output_flagged", "reset_failed"]);
  assert.deepEqual([...ROLE_ACTIONS].sort(), ["approve_student", "create_staff", "demote", "import_csv", "import_students", "promote", "unapprove_student"]);
  for (const a of KNOWN_ACTIONS) assert.ok(inFilter(ev(a), "all"));
  assert.ok(inFilter(ev("login_failed"), "signins") && inFilter(ev("login_failed"), "security"), "a failed sign-in is both");
  assert.ok(!inFilter(ev("login_success"), "security"));
  assert.ok(!inFilter(ev("promote"), "signins") && inFilter(ev("promote"), "roles"));
  assert.ok(!inFilter(ev("league_rollover_error"), "security"), "app faults are Everything only");
  assert.ok(!inFilter(ev("mystery"), "roles") && inFilter(ev("mystery"), "all"));
});

test("failures are the refusals, the blocks and the app's own faults", () => {
  for (const a of SECURITY_ACTIONS) assert.ok(isFailure(a), a);
  for (const a of FAULT_ACTIONS) assert.ok(isFailure(a), a);
  for (const a of ["login_success", "promote", "demote", "reset_completed", "password_change", "approve_student"]) assert.ok(!isFailure(a), a);
});

test("search reads the printed sentence and every raw field, case-insensitively", () => {
  const e = ev("promote", { actor: ADMIN, target: "bella.sim@example.edu.sg", detail: "role=trainer", ip: "10.0.4.10" });
  assert.ok(matches(e, "admin one", names), "the resolved name");
  assert.ok(matches(e, ADMIN.slice(0, 8), names), "the raw actor id");
  assert.ok(matches(e, "BELLA", names), "the target");
  assert.ok(matches(e, "promote", names), "the raw action");
  assert.ok(matches(e, "a trainer", names), "the sentence");
  assert.ok(matches(e, "10.0.4", names), "the ip");
  assert.ok(matches(e, "   ", names), "blank matches all");
  assert.ok(!matches(e, "grace", names));
  assert.ok(!matches(e, "admin one"), "without the lists the name isn't there to find");
});

test("days are Singapore days, across midnight UTC", () => {
  const now = Date.parse("2026-12-16T04:00:00Z");   // 12:00 SGT, Wednesday 16 December
  const evs = [
    ev("login_success", { ts: "2026-12-15T15:59:00Z" }),  // 23:59 SGT on the 15th
    ev("login_success", { ts: "2026-12-15T16:00:00Z" }),  // 00:00 SGT on the 16th
    ev("login_success", { ts: "2026-12-15T23:30:00Z" }),  // 07:30 SGT on the 16th
    ev("login_success", { ts: "2026-12-12T02:00:00Z" }),  // Saturday 12 December
    ev("login_success", { ts: "2025-12-31T17:00:00Z" }),  // 01:00 SGT, 1 January 2026
    ev("login_success", { ts: "not a time" }),
  ];
  const days = groupByDay(evs, now);
  assert.deepEqual(days.map((d) => d.lead), ["Today", "Yesterday", "Saturday 12 December", "Thursday 1 January", "Date unknown"]);
  assert.deepEqual(days.map((d) => d.events.length), [2, 1, 1, 1, 1]);
  assert.deepEqual(days[0].events.map(lineTime), ["07:30", "00:00"], "newest first within the day");
  assert.equal(dayNote(days[0]), "Wednesday 16 December · 2 events");
  assert.equal(dayNote(days[1]), "Tuesday 15 December · 1 event");
  assert.equal(dayNote(days[2]), "1 event");
  assert.equal(lineTime(days[4].events[0]), "--:--");
  // A different year names its year.
  const later = groupByDay([ev("x", { ts: "2025-12-20T02:00:00Z" })], now);
  assert.equal(later[0].lead, "Saturday 20 December 2025");
});

test("the tally's scope names its real first and last Singapore days", () => {
  const now = Date.parse("2026-12-16T04:00:00Z");
  const at = (t) => ev("x", { ts: t });
  assert.equal(spanWords([at("2026-12-16T01:00:00Z"), at("2026-12-01T16:30:00Z")], now), "From 2 to 16 December");
  assert.equal(spanWords([at("2026-12-16T01:00:00Z"), at("2026-11-28T01:00:00Z")], now), "From 28 November to 16 December");
  assert.equal(spanWords([at("2026-12-16T01:00:00Z")], now), "On 16 December");
  assert.equal(spanWords([at("2026-01-03T01:00:00Z"), at("2025-12-28T01:00:00Z")], now), "From 28 December 2025 to 3 January 2026");
  assert.equal(spanWords([at("2025-12-03T01:00:00Z"), at("2025-12-01T01:00:00Z")], now), "From 1 to 3 December 2025");
  assert.equal(spanWords([at("garbage")], now), "");
  assert.equal(spanWords([], now), "");
});

test("the tally counts per filter and per kind of failure", () => {
  const evs = [
    ev("login_success"), ev("login_failed"), ev("login_denied"), ev("reset_failed"), ev("reset_completed"),
    ev("input_blocked"), ev("output_flagged"), ev("promote"), ev("approve_student"), ev("avatar_read_error"), ev("mystery"),
  ];
  assert.deepEqual(tally(evs), {
    total: 11, signins: 5, security: 5, roles: 2,
    failedSignIns: 2, failedResets: 1, blocked: 2, appErrors: 1,
  });
  assert.deepEqual(tally([]), { total: 0, signins: 0, security: 0, roles: 0, failedSignIns: 0, failedResets: 0, blocked: 0, appErrors: 0 });
});

test("the raw record shows every stored field and the time in full, SGT", () => {
  const e = ev("login_failed", { actor: "grace.tan@example.edu.sg", detail: "wrong password", ts: "2026-12-16T01:12:07Z", ip: null });
  const f = Object.fromEntries(recordFields(e));
  assert.equal(f.Action, "login_failed");
  assert.equal(f.Actor, "grace.tan@example.edu.sg");
  assert.equal(f.Target, "—");
  assert.equal(f["IP address"], "—");
  assert.equal(f.Time, "16 Dec 2026, 09:12:07 SGT");
  assert.equal(f.Record, e.audit_id);
  assert.equal(sgStamp("nonsense"), "nonsense");
  assert.equal(eventKey(e, 3), e.audit_id);
  assert.ok(eventKey({ ...e, audit_id: undefined }, 3).endsWith("|3"));
});

if (failures) { console.error(`\n${failures} failing`); process.exit(1); }
console.log("PASS: staffroom audit logic");
