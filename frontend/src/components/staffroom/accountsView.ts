/* Accounts' view-model (docs/design-locks.md, "The staff room", Accounts). Pure: no React, no
   DOM, so tests/staffroom_accounts_logic.mjs runs it under Node's type stripping.

   Three rules carry it.
   1. The register is one row per address, and a staff record wins. A student made a trainer
      keeps their approved_students row, but signs in as staff (auth.py settles the role from
      `supervisors`), so the register shows them as staff and offers only staff moves.
   2. The moves are exactly the old console's, now per row: a student can be made a trainer or
      an admin, or removed; a trainer made an admin; an admin made a trainer. Nothing removes
      staff access. Your own row and the built-in admin get no moves, and when the page can't
      tell which row is yours, no row gets any.
   3. The CSV preview reads the file the way upload-csv does (csv.DictReader over utf-8-sig,
      the same checks in the same order, the same row numbers), so it predicts the import. It
      is advice: the server's own dedupe is the rule. */
import type { StaffRow } from "@/hooks/useAdmin";
import type { ApprovedStudent } from "@/screens/adminShared";
import { displayName } from "../../aurora/lib/displayName.ts";

export type Kind = "student" | "staff";
export type Move = "make_trainer" | "make_admin" | "remove";
export type Filter = "all" | "students" | "staff" | "waiting";

/** A staff row as /api/admin/staff sends it; `builtin` marks the SUPER_ADMIN_EMAIL row
    (db.get_staff_roster), which offers no moves. Only an admin's rows carry it. */
export type StaffIn = StaffRow;

export interface RegisterRow {
  /** Trimmed and lower-cased: the key, and what every write sends. */
  email: string;
  name: string;
  kind: Kind;
  /** "OA" | "OT" | "PSA" as stored for a student; "trainer" | "admin" for staff. */
  role: string;
  roleLabel: string;
  signedIn: boolean;
  you: boolean;
  builtin: boolean;
  moves: Move[];
}

export const MOVE_LABEL: Record<Move, string> = {
  make_trainer: "Make trainer",
  make_admin: "Make admin",
  remove: "Remove account…",
};

export const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "students", label: "Students" },
  { key: "staff", label: "Staff" },
  { key: "waiting", label: "Not signed in" },
];

export const PAGE_SIZE = 10;

const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

/** The moves a row offers, in menu order. */
export function movesFor(kind: Kind, role: string, you: boolean, builtin: boolean, meKnown: boolean): Move[] {
  if (!meKnown || you || builtin) return [];
  if (kind === "student") return ["make_trainer", "make_admin", "remove"];
  return role === "admin" ? ["make_trainer"] : ["make_admin"];
}

/** "OT student", "Trainer", "Admin": what the menu says the person is now. */
export function currentRoleWords(row: Pick<RegisterRow, "kind" | "roleLabel">): string {
  return row.kind === "student" ? `${row.roleLabel} student` : row.roleLabel;
}

function studentRoleLabel(role: string): string {
  const r = role.trim().toUpperCase();
  return r || "Student";
}

/** Students and staff as one register. `me` is the signed-in admin's email. */
export function registerRows(
  approved: readonly ApprovedStudent[],
  staff: readonly StaffIn[],
  me: string | null | undefined,
): RegisterRow[] {
  const meKey = norm(me);
  const meKnown = meKey !== "";
  const approvedName = new Map<string, string>();
  for (const a of approved) {
    const e = norm(a.email);
    if (e && (a.full_name ?? "").trim()) approvedName.set(e, a.full_name.trim());
  }
  const nameOf = (full: string | null | undefined, email: string) =>
    displayName((full ?? "").trim() || approvedName.get(email) || email, email);

  const rows = new Map<string, RegisterRow>();
  for (const s of staff) {
    const email = norm(s.email);
    if (!email) continue;
    // auth._normalise_staff_role: "admin" stays admin, anything else signs in as a trainer.
    const role = norm(s.role) === "admin" ? "admin" : "trainer";
    const you = meKnown && email === meKey;
    const builtin = s.builtin === true;
    rows.set(email, {
      email, name: nameOf(s.full_name, email), kind: "staff", role,
      roleLabel: role === "admin" ? "Admin" : "Trainer",
      signedIn: s.status === "active", you, builtin,
      moves: movesFor("staff", role, you, builtin, meKnown),
    });
  }
  for (const a of approved) {
    const email = norm(a.email);
    if (!email || rows.has(email)) continue;
    const role = (a.role ?? "").trim().toUpperCase();
    const you = meKnown && email === meKey;
    rows.set(email, {
      email, name: nameOf(a.full_name, email), kind: "student", role,
      roleLabel: studentRoleLabel(role),
      // approved_students.student_id is linked on first sign-in (auth.py), never before.
      signedIn: String(a.student_id ?? "").trim() !== "",
      you, builtin: false,
      moves: movesFor("student", role, you, false, meKnown),
    });
  }
  return [...rows.values()].sort((a, b) =>
    Number(b.you) - Number(a.you)
    || a.name.localeCompare(b.name, "en", { sensitivity: "base" })
    || a.email.localeCompare(b.email));
}

export function inFilter(row: RegisterRow, f: Filter): boolean {
  if (f === "students") return row.kind === "student";
  if (f === "staff") return row.kind === "staff";
  if (f === "waiting") return !row.signedIn;
  return true;
}

export function matchesSearch(row: RegisterRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || row.name.toLowerCase().includes(s) || row.email.includes(s);
}

/** Each filter's count over the rows the search leaves, so a chip says what clicking it shows. */
export function filterCounts(rows: readonly RegisterRow[], q: string): Record<Filter, number> {
  const hit = rows.filter((r) => matchesSearch(r, q));
  return {
    all: hit.length,
    students: hit.filter((r) => inFilter(r, "students")).length,
    staff: hit.filter((r) => inFilter(r, "staff")).length,
    waiting: hit.filter((r) => inFilter(r, "waiting")).length,
  };
}

export function visibleRows(rows: readonly RegisterRow[], f: Filter, q: string): RegisterRow[] {
  return rows.filter((r) => inFilter(r, f) && matchesSearch(r, q));
}

/** One page, with the page number clamped into range (a removal can empty the last page). */
export function pageSlice<T>(rows: readonly T[], page: number, size = PAGE_SIZE): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { rows: rows.slice((p - 1) * size, p * size), page: p, pages };
}

/* ── One person ──────────────────────────────────────────────────────────── */

export const ADD_ROLES = [
  { value: "OA", label: "OA" },
  { value: "OT", label: "OT" },
  { value: "PSA", label: "PSA" },
  { value: "trainer", label: "Trainer" },
  { value: "admin", label: "Admin" },
] as const;
export type AddRole = (typeof ADD_ROLES)[number]["value"];

/** admin.py's _EMAIL_RE, so the page and the CSV import agree on what an address is. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type OneCheck =
  | { ok: true; email: string; name: string; role: AddRole }
  | { ok: false; field: "name" | "email" | "role"; message: string }
  | { ok: false; field: "email"; existing: RegisterRow; message: string };

/** The form's advice before any write. An address with an account is never sent: the server
    refuses it too (409), and an existing account must never be reset. */
export function checkOne(
  input: { name: string; email: string; role: string },
  byEmail: ReadonlyMap<string, RegisterRow> | null,
): OneCheck {
  const name = input.name.trim();
  const email = norm(input.email);
  if (!name) return { ok: false, field: "name", message: "Add their full name." };
  if (!email) return { ok: false, field: "email", message: "Add their email address." };
  if (!EMAIL_RE.test(email)) return { ok: false, field: "email", message: "That email address doesn't look right." };
  const role = ADD_ROLES.find((r) => r.value === input.role)?.value;
  if (!role) return { ok: false, field: "role", message: "Pick a role." };
  const existing = byEmail?.get(email);
  if (existing) {
    return {
      ok: false, field: "email", existing,
      message: `${email} already has an account (${currentRoleWords(existing)}), so nothing was added. It stays as it is.`,
    };
  }
  return { ok: true, email, name, role };
}

/** The server's own words for a failed write, or ours when it sent none. */
export function serverWords(status: number, body: unknown, fallback: string): string {
  if (status === 429) return "That's too many changes in one minute. Wait a minute, then try again.";
  if (status === 401) return "You've been signed out. Sign in again, then try again.";
  const d = body && typeof body === "object" ? (body as { detail?: unknown }).detail : undefined;
  return typeof d === "string" && d.trim() ? d.trim() : fallback;
}

/* ── A class CSV ─────────────────────────────────────────────────────────── */

export const CSV_COLUMNS = ["full_name", "email", "role"] as const;
const CSV_ROLES = new Set(["OA", "OT", "PSA"]);
export const PREVIEW_ROWS = 5;

const START_RECORD = 0, START_FIELD = 1, IN_FIELD = 2, IN_QUOTED = 3, QUOTE_IN_QUOTED = 4, EAT_CRNL = 5;

/**
 * Python's csv.reader, excel dialect, non-strict, over a text it splits into lines the way
 * io.StringIO does (on "\n" only). A blank line is an empty record (DictReader skips it);
 * a quoted field may span lines; a quote after a closing quote is kept, as Python keeps it.
 * A leading byte-order mark is dropped, as decode("utf-8-sig") drops it.
 */
export function csvRecords(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const out: string[][] = [];
  let fields: string[] = [];
  let field = "";
  let state = START_RECORD;
  const save = () => { fields.push(field); field = ""; };
  const emit = () => { out.push(fields); fields = []; state = START_RECORD; };

  const char = (c: string) => {
    const nl = c === "\n" || c === "\r";
    if (state === EAT_CRNL) {
      if (nl) return;
      // Python raises here ("new-line character seen in unquoted field"): a bare \r inside a
      // line. Read on as a new record rather than refuse the whole file.
      emit();
    }
    if (state === START_RECORD) {
      if (nl) { state = EAT_CRNL; return; }
      state = START_FIELD;
    }
    if (state === START_FIELD) {
      if (nl) { save(); state = EAT_CRNL; }
      else if (c === '"') state = IN_QUOTED;
      else if (c === ",") save();
      else { field += c; state = IN_FIELD; }
    } else if (state === IN_FIELD) {
      if (nl) { save(); state = EAT_CRNL; }
      else if (c === ",") { save(); state = START_FIELD; }
      else field += c;
    } else if (state === IN_QUOTED) {
      if (c === '"') state = QUOTE_IN_QUOTED;
      else field += c;
    } else if (state === QUOTE_IN_QUOTED) {
      if (c === '"') { field += c; state = IN_QUOTED; }
      else if (c === ",") { save(); state = START_FIELD; }
      else if (nl) { save(); state = EAT_CRNL; }
      else { field += c; state = IN_FIELD; }
    }
  };
  // The end of each line (Python's EOL): a record ends unless a quoted field is still open.
  const eol = () => {
    if (state === IN_QUOTED) return;
    if (state === START_FIELD || state === IN_FIELD || state === QUOTE_IN_QUOTED) save();
    emit();
  };

  let i = 0;
  while (i < src.length) {
    const j = src.indexOf("\n", i);
    const end = j === -1 ? src.length : j + 1;
    for (let k = i; k < end; k++) char(src[k]);
    eol();
    i = end;
  }
  if (state === IN_QUOTED) { save(); out.push(fields); }
  return out;
}

export interface CsvRow { row: number; values: Record<string, string | undefined> }

/** csv.DictReader over those records: the first record names the columns exactly as written
    (no trimming, case kept), blank records are skipped, and a row is numbered the way
    upload-csv numbers it (enumerate(reader, start=2)), so the preview and the import report
    name the same rows. */
export function csvDictRows(records: readonly string[][]): { header: string[]; rows: CsvRow[] } {
  if (records.length === 0) return { header: [], rows: [] };
  const header = records[0];
  const rows: CsvRow[] = [];
  let n = 2;
  for (const rec of records.slice(1)) {
    if (rec.length === 0) continue;
    const values: Record<string, string | undefined> = {};
    const zipped = Math.min(header.length, rec.length);
    for (let k = 0; k < zipped; k++) values[header[k]] = rec[k];
    for (let k = rec.length; k < header.length; k++) values[header[k]] = undefined;
    rows.push({ row: n++, values });
  }
  return { header, rows };
}

export interface CsvAdd { row: number; name: string; email: string; role: string }
export interface CsvExisting { row: number; email: string; fileRole: string; accountRole: string; roleDiffers: boolean }
export interface CsvRepeat { email: string; rows: number[]; outcome: "added" | "existing" }
export interface CsvUnreadable { row: number; reason: string }
export interface CsvPreview {
  /** Data rows read (blank lines aside): add + existing + repeat rows + unreadable. */
  rowsRead: number;
  header: string[];
  missingColumns: string[];
  /** False when the register had not loaded, so existing accounts could not be checked. */
  checkedExisting: boolean;
  add: CsvAdd[];
  existing: CsvExisting[];
  repeats: CsvRepeat[];
  repeatRows: number;
  unreadable: CsvUnreadable[];
}

const q = (s: string) => `“${s}”`;

/** Why upload-csv would skip a row, in words, checked in the server's order; null if readable. */
function unreadableReason(name: string, emailRaw: string, email: string, roleRaw: string, role: string): string | null {
  if (!name && !emailRaw && !roleRaw) return "an empty row";
  if (!name) return "no name";
  if (!email) return "no email address";
  if (!EMAIL_RE.test(email)) return `${q(emailRaw)} isn't an email address`;
  if (!role) return "no role";
  if (!CSV_ROLES.has(role)) return `the role ${q(roleRaw)} isn't OA, OT or PSA`;
  return null;
}

/** What upload-csv would do with this file, given the accounts that exist now. */
export function previewCsv(text: string, byEmail: ReadonlyMap<string, RegisterRow> | null): CsvPreview {
  const { header, rows } = csvDictRows(csvRecords(text));
  const out: CsvPreview = {
    rowsRead: rows.length, header,
    missingColumns: CSV_COLUMNS.filter((c) => !header.includes(c)),
    checkedExisting: byEmail !== null,
    add: [], existing: [], repeats: [], repeatRows: 0, unreadable: [],
  };
  const first = new Map<string, { row: number; outcome: "added" | "existing" }>();
  const repeats = new Map<string, CsvRepeat>();
  for (const { row, values } of rows) {
    const name = (values.full_name ?? "").trim();
    const emailRaw = (values.email ?? "").trim();
    const email = emailRaw.toLowerCase();
    const roleRaw = (values.role ?? "").trim();
    const role = roleRaw.toUpperCase();
    const reason = unreadableReason(name, emailRaw, email, roleRaw, role);
    if (reason) { out.unreadable.push({ row, reason }); continue; }
    const seen = first.get(email);
    if (seen) {
      // The server skips it too: the first row either made the account or found one.
      const rep = repeats.get(email) ?? { email, rows: [seen.row], outcome: seen.outcome };
      rep.rows.push(row);
      repeats.set(email, rep);
      out.repeatRows++;
      continue;
    }
    const account = byEmail?.get(email);
    if (account) {
      const accountRole = account.roleLabel;
      out.existing.push({
        row, email, fileRole: role, accountRole,
        roleDiffers: account.kind === "staff" || account.role.toUpperCase() !== role,
      });
      first.set(email, { row, outcome: "existing" });
    } else {
      out.add.push({ row, name, email, role });
      first.set(email, { row, outcome: "added" });
    }
  }
  out.repeats = [...repeats.values()];
  return out;
}

/** "Row 8", "Rows 8 and 19", "Rows 3, 8 and 19". */
export function rowList(nums: readonly number[]): string {
  if (nums.length === 1) return `Row ${nums[0]}`;
  return `Rows ${nums.slice(0, -1).join(", ")} and ${nums[nums.length - 1]}`;
}

/** "the file says PSA, the account stays OA", or "" when they agree. */
export function roleClash(e: CsvExisting): string {
  return e.roleDiffers ? `the file says ${e.fileRole}, the account stays ${e.accountRole}` : "";
}

export function repeatLine(r: CsvRepeat): string {
  return `${rowList(r.rows)}: ${r.email}, ${r.outcome === "added" ? "added once" : "already has an account"}`;
}
