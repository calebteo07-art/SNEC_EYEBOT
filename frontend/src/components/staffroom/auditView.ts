/* The Audit view-model, the logbook (docs/design-locks.md, "The staff room"). Pure: no React,
   no DOM, so tests/staffroom_audit_logic.mjs runs it under Node's type stripping.

   Every action name here is read from the code that writes audit_events
   (db.insert_audit_event): tools/api/routers/auth.py, admin.py, chat.py, cases.py, avatar.py
   and tools/gamification/league_rollover.py. What the columns hold:
     actor   the email on the auth routes (login_*, reset_*); the JWT sub, a student_id UUID,
             everywhere else; "system" for the league jobs.
     target  an email (approve, create_staff, promote, demote, unapprove, password_change), a
             student_id UUID (the two folder faults), the comma-joined new addresses
             (import_students), or "" (import_csv among others).
     detail  "role=OA" / "role=TRAINER" (approve, create_staff), "role=trainer" (promote,
             login_success), "imported=2 skipped=1 emails_failed=1" (import_csv),
             "imported=2 skipped=1" (import_students), a fixed reason on the failures, an
             exception text on the faults.
     feature "auth", "admin", "guardrail" (tutor), "guardrail_case" (patient chat),
             "guardrail_action" (a station's action note), "avatar", "gamification".
   import_students is the live app's (main's) name for a class import. Both apps write one
   audit_events table, so this logbook reads it as import_csv.
   A UUID becomes the person's name when the roster or staff list knows it; an address stays
   an address. */
import type { AuditEvent } from "@/hooks/useAdmin";
import { displayName } from "../../aurora/lib/displayName.ts";
import { plural, sgDayKey, sgDaysAgo, sgLongDate, sgTime } from "./format.ts";

const SG = "Asia/Singapore";

export const SIGN_IN_ACTIONS = [
  "login_success", "login_failed", "login_denied", "password_change",
  "reset_requested", "reset_completed", "reset_failed",
] as const;
/** Something refused or caught: the security signals. */
export const SECURITY_ACTIONS = ["login_failed", "login_denied", "reset_failed", "input_blocked", "output_flagged"] as const;
/** Who has an account, and with which role. */
export const ROLE_ACTIONS = [
  "approve_student", "create_staff", "import_csv", "import_students", "promote", "demote", "unapprove_student",
] as const;
/** The app failing at its own job; written to the same table, shown under Everything only. */
export const FAULT_ACTIONS = [
  "mastery_block_failed", "student_insight_failed", "avatar_read_error",
  "league_pool_max_exceeded", "league_rollover_error",
] as const;
export const KNOWN_ACTIONS: readonly string[] = [
  ...new Set<string>([...SIGN_IN_ACTIONS, ...SECURITY_ACTIONS, ...ROLE_ACTIONS, ...FAULT_ACTIONS]),
];

export type AuditFilter = "all" | "signins" | "security" | "roles";
export const FILTERS: { key: AuditFilter; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "signins", label: "Sign-ins" },
  { key: "security", label: "Security" },
  { key: "roles", label: "Roles" },
];
const FILTER_ACTIONS: Record<Exclude<AuditFilter, "all">, readonly string[]> = {
  signins: SIGN_IN_ACTIONS,
  security: SECURITY_ACTIONS,
  roles: ROLE_ACTIONS,
};

export function inFilter(e: AuditEvent, f: AuditFilter): boolean {
  return f === "all" || FILTER_ACTIONS[f].includes(e.action);
}

/** Red, with the alert icon: a refusal, a block or the app failing. An action this file
    doesn't know never borrows a severity. */
export function isFailure(action: string): boolean {
  return (SECURITY_ACTIONS as readonly string[]).includes(action) || (FAULT_ACTIONS as readonly string[]).includes(action);
}

// ── Names ───────────────────────────────────────────────────────────────────

/** student_id → the name to print. Built from the roster, the staff list and the signed-in
    person (the built-in admin is on neither list). Rows without an id are skipped. */
export type NameBook = Map<string, string>;
export function nameBook(rows: ({ student_id?: string | null; full_name?: string | null; email?: string | null } | null | undefined)[]): NameBook {
  const book: NameBook = new Map();
  for (const r of rows) {
    const id = (r?.student_id ?? "").trim();
    if (!id || book.has(id)) continue;
    book.set(id, displayName(r?.full_name || r?.email, r?.email || id));
  }
  return book;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who a stored actor or target is, in words. Never blank. */
export function personLabel(raw: string | null | undefined, names?: NameBook): string {
  const v = (raw ?? "").trim();
  if (!v) return "someone";
  if (v === "system") return "the app";
  if (v.includes("@")) return v;
  const known = names?.get(v);
  if (known) return known;
  // An id the lists no longer hold (a removed account): the short id, and the full one is
  // in the raw record a click away.
  return UUID.test(v) ? `account ${v.slice(0, 8)}` : v;
}

// ── Sentences ───────────────────────────────────────────────────────────────

/** A run of a sentence; `who` runs are people and print bold. */
export interface Seg { text: string; who?: boolean }

const ROLE_WORDS: Record<string, string> = {
  OA: "an OA student", OT: "an OT student", PSA: "a PSA student", STUDENT: "a student",
  TRAINER: "a trainer", ADMIN: "an admin",
};
/** "role=TRAINER" → "a trainer"; null for no role or one this file doesn't know. */
export function roleWords(detail: string | null | undefined): string | null {
  const m = /role=([a-z_]+)/i.exec(detail ?? "");
  return m ? ROLE_WORDS[m[1].toUpperCase()] ?? null : null;
}

/** The fixed reasons auth.py writes, in plain words; anything else is shown as written. */
const REASONS: Record<string, string> = {
  "wrong password": "wrong password",
  "not in approved list": "no account for this address",
  "no password set": "no password set yet",
  "incorrect or expired code": "wrong or expired code",
};
function reason(detail: string | null | undefined): Seg[] {
  const d = (detail ?? "").trim();
  return d ? [{ text: `: ${REASONS[d] ?? d}` }] : [];
}

/** ": 2 accounts added, 1 row skipped, 1 email didn’t send" from upload-csv's detail; a zero
    skip or a zero failure says nothing, and an unreadable detail adds nothing at all. */
function importCounts(detail: string | null | undefined): string[] {
  const n = (k: string) => {
    const m = new RegExp(`${k}=(\\d+)`).exec(detail ?? "");
    return m ? Number(m[1]) : null;
  };
  const added = n("imported"), skipped = n("skipped"), failed = n("emails_failed");
  if (added === null) return [];
  const parts = [added === 0 ? "no accounts added" : `${plural(added, "account")} added`];
  if (skipped) parts.push(`${plural(skipped, "row")} skipped`);
  if (failed) parts.push(`${plural(failed, "email")} didn’t send`);
  return [`: ${parts.join(", ")}`];
}

const BLOCKER: Record<string, string> = {
  guardrail: "The tutor",
  guardrail_case: "The patient chat",
  guardrail_action: "The station",
};

/** One plain sentence for one event. Total over KNOWN_ACTIONS; anything else gets a
    sentence that still names the actor, the action and the target. */
export function sentence(e: AuditEvent, names?: NameBook): Seg[] {
  const A: Seg = { text: personLabel(e.actor, names), who: true };
  const T: Seg = { text: personLabel(e.target, names), who: true };
  const hasT = (e.target ?? "").trim() !== "";
  const role = roleWords(e.detail);
  const s = (...parts: (Seg | string)[]): Seg[] => parts.map((p) => (typeof p === "string" ? { text: p } : p));
  switch (e.action) {
    case "login_success": {
      const staff = role === "a trainer" || role === "an admin";
      return s(A, staff ? ` signed in as ${role}` : " signed in");
    }
    case "login_failed": return [...s("Failed sign-in for ", A), ...reason(e.detail)];
    case "login_denied": return [...s("Sign-in refused for ", A), ...reason(e.detail)];
    // The actor is the account's id and the target its address: name the address.
    case "password_change": return s(hasT ? T : A, " changed their password");
    case "reset_requested": return s(A, " asked for a password reset code");
    case "reset_completed": return s(A, " reset their password with a code");
    case "reset_failed": return [...s("Password reset failed for ", A), ...reason(e.detail)];
    case "approve_student": return s(A, " added ", T, ` as ${role ?? "a student"}`);
    case "create_staff": return s(A, " added ", T, ` as ${role ?? "staff"}`);
    case "promote":
      return role === "a trainer" || role === "an admin" ? s(A, " made ", T, ` ${role}`) : s(A, " changed ", T, "’s role");
    case "demote": return s(A, " removed ", T, "’s staff access");
    case "unapprove_student": return s(A, " removed ", T, "’s account");
    case "import_csv":
    case "import_students": return s(A, " imported a class list", ...importCounts(e.detail));
    case "input_blocked": {
      const by = BLOCKER[e.feature];
      return by ? s(`${by} blocked a message from `, A) : s("A message from ", A, " was blocked");
    }
    case "output_flagged": return s("The tutor’s reply to ", A, " was flagged");
    case "mastery_block_failed": return s("Couldn’t work out ", T, "’s level when ", A, " opened their folder");
    case "student_insight_failed": return s("Couldn’t build ", T, "’s findings when ", A, " opened their folder");
    case "avatar_read_error": return s("Couldn’t read ", A, "’s avatar, so the default one showed");
    case "league_pool_max_exceeded": return [...s("A league division was over its size limit"), ...reason(e.detail)];
    case "league_rollover_error": return s("The weekly league reset failed");
    default: {
      const what = (e.action ?? "").trim() || "an unnamed action";
      return s(A, ` recorded “${what}”`, ...(hasT ? [" for ", T] : []));
    }
  }
}

/** The sentence as plain text, first letter capitalised (an address stays as typed). */
export function sentenceText(segs: Seg[]): string {
  return capitalise(segs).map((g) => g.text).join("");
}

/** Capitalise the sentence's first run unless it is an email address. */
export function capitalise(segs: Seg[]): Seg[] {
  const [first, ...rest] = segs;
  if (!first || first.text.includes("@")) return segs;
  return [{ ...first, text: first.text.charAt(0).toUpperCase() + first.text.slice(1) }, ...rest];
}

// ── Search ──────────────────────────────────────────────────────────────────

/** A person or an action: the sentence as printed, and every raw field behind it. */
export function matches(e: AuditEvent, query: string, names?: NameBook): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [sentenceText(sentence(e, names)), e.actor, e.target, e.action, e.detail, e.feature, e.ip ?? ""];
  return hay.some((h) => (h ?? "").toLowerCase().includes(q));
}

// ── Days and times ──────────────────────────────────────────────────────────

const ts = (e: AuditEvent): number => {
  const n = Date.parse(e.ts);
  return Number.isNaN(n) ? -Infinity : n;
};

export interface AuditDay { key: string; lead: string; date: string; events: AuditEvent[] }

/**
 * Newest first, grouped by the Singapore calendar day (the product's own day boundary): an
 * event at 23:30 UTC belongs to the next morning in Singapore. "Today" and "Yesterday" lead,
 * with the date beside them; older days lead with the date; a year shows only when it isn't
 * this year. An unreadable time goes last, under "Date unknown".
 */
export function groupByDay(events: AuditEvent[], now: number | Date = Date.now()): AuditDay[] {
  const sorted = events.map((e, i) => ({ e, i })).sort((a, b) => ts(b.e) - ts(a.e) || a.i - b.i).map((x) => x.e);
  const thisYear = sgDayKey(now).slice(0, 4);
  const days: AuditDay[] = [];
  for (const e of sorted) {
    const key = sgDayKey(e.ts);
    let day = days.find((d) => d.key === key);
    if (!day) {
      const ago = key ? sgDaysAgo(e.ts, now) : null;
      const long = key ? `${sgLongDate(e.ts)}${key.slice(0, 4) !== thisYear ? ` ${key.slice(0, 4)}` : ""}` : "";
      const lead = !key ? "Date unknown" : ago === 0 ? "Today" : ago === 1 ? "Yesterday" : long;
      day = { key, lead, date: ago === 0 || ago === 1 ? long : "", events: [] };
      days.push(day);
    }
    day.events.push(e);
  }
  return days;
}

/** The day header's small print: "Tuesday 16 December · 4 events", or "4 events". */
export function dayNote(d: AuditDay): string {
  const n = plural(d.events.length, "event");
  return d.date ? `${d.date} · ${n}` : n;
}

export const lineTime = (e: AuditEvent): string => sgTime(e.ts) || "--:--";

const stampFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: SG, day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});
/** "16 Dec 2026, 09:12:07 SGT" for the raw record; the stored value when it won't parse. */
export function sgStamp(v: string): string {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v || "—" : `${stampFmt.format(d)} SGT`;
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG, day: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG, month: "long" });

/**
 * The span the tally counts over, so it never reads as "this week" or "ever": "From 2 to 16
 * December", "From 28 November to 16 December", "On 16 December"; years only when the span
 * crosses one or isn't this year. "" when no event has a readable time.
 */
export function spanWords(events: AuditEvent[], now: number | Date = Date.now()): string {
  const times = events.map(ts).filter((n) => Number.isFinite(n));
  if (times.length === 0) return "";
  const first = new Date(Math.min(...times));
  const last = new Date(Math.max(...times));
  const [fk, lk] = [sgDayKey(first), sgDayKey(last)];
  const fy = fk.slice(0, 4), ly = lk.slice(0, 4);
  const showYear = fy !== ly || ly !== sgDayKey(now).slice(0, 4);
  const d = (x: Date) => dayFmt.format(x);
  const m = (x: Date) => monthFmt.format(x);
  if (fk === lk) return `On ${d(last)} ${m(last)}${showYear ? ` ${ly}` : ""}`;
  if (fy === ly && fk.slice(5, 7) === lk.slice(5, 7)) return `From ${d(first)} to ${d(last)} ${m(last)}${showYear ? ` ${ly}` : ""}`;
  if (fy === ly) return `From ${d(first)} ${m(first)} to ${d(last)} ${m(last)}${showYear ? ` ${ly}` : ""}`;
  return `From ${d(first)} ${m(first)} ${fy} to ${d(last)} ${m(last)} ${ly}`;
}

// ── The tally ───────────────────────────────────────────────────────────────

export interface Tally {
  total: number; signins: number; security: number; roles: number;
  failedSignIns: number; failedResets: number; blocked: number; appErrors: number;
}
export function tally(events: AuditEvent[]): Tally {
  const n = (pred: (a: string) => boolean) => events.filter((e) => pred(e.action)).length;
  return {
    total: events.length,
    signins: events.filter((e) => inFilter(e, "signins")).length,
    security: events.filter((e) => inFilter(e, "security")).length,
    roles: events.filter((e) => inFilter(e, "roles")).length,
    failedSignIns: n((a) => a === "login_failed" || a === "login_denied"),
    failedResets: n((a) => a === "reset_failed"),
    blocked: n((a) => a === "input_blocked" || a === "output_flagged"),
    appErrors: n((a) => (FAULT_ACTIONS as readonly string[]).includes(a)),
  };
}

// ── The raw record ──────────────────────────────────────────────────────────

/** Every stored field, as stored ("—" for an empty one), and the time in full. */
export function recordFields(e: AuditEvent): [string, string][] {
  const v = (x: string | null | undefined) => ((x ?? "").trim() ? String(x) : "—");
  return [
    ["Action", v(e.action)],
    ["Actor", v(e.actor)],
    ["Target", v(e.target)],
    ["Feature", v(e.feature)],
    ["Detail", v(e.detail)],
    ["IP address", v(e.ip)],
    ["Time", sgStamp(e.ts)],
    ["Record", v(e.audit_id)],
  ];
}

/** A stable key for a line: the row's id, which the table always sets. */
export function eventKey(e: AuditEvent, i: number): string {
  return e.audit_id || `${e.ts}|${e.action}|${e.actor}|${i}`;
}
