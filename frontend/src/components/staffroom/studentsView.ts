/* The Students cabinet's view-model (docs/design-locks.md, "The staff room"). Pure: no React,
   no DOM, so tests/staffroom_students_logic.mjs runs it under Node's type stripping.

   A folder row shows exactly what /api/admin/students carries: the band (from the at-risk
   list), last active, the station score and recall with their counts (the same two figures
   the folder's "Their level" shows), sessions, the weak-topic count and the streak. A null
   count means that figure couldn't be read, and the page says so; a 0 means nothing yet.

   Three population rules carry the page:
   - Staff are never students. The roster is NOT staff-free (a promoted student keeps their
     approved row, and the built-in admin's address is often on it too: db.py,
     get_active_student_profiles), so anyone on the staff list is taken out of every student
     drawer and every count, by email or id.
   - An account not signed in yet (an approved OA/OT/PSA row whose email has no roster row)
     sits at the end of its drawer and counts in no figure, the drawer's own count included.
   - A null is a gap, never a zero: an unreadable count shows "—" and sorts after the rest. */
import type { AtRiskRow, Discipline, RosterRow, StaffRow } from "@/hooks/useAdmin";
import type { ApprovedStudent } from "@/screens/adminShared";
import { displayName } from "../../aurora/lib/displayName.ts";
import { bandWord } from "./board.ts";
import { lastActiveLabel, plural, sgShortDate } from "./format.ts";

export type DrawerKey = "oa" | "psa" | "ot" | "other";
export type Band = "high" | "medium";

export const DRAWERS: Record<DrawerKey, { code: string; name: string }> = {
  oa: { code: "OA", name: "Ophthalmic Assistants" },
  psa: { code: "PSA", name: "Patient Service Associates" },
  ot: { code: "OT", name: "Ophthalmic Technicians" },
  // A signed-in student whose profile has no OA/OT/PSA role. Shown under All only, and only
  // when someone is in it: hiding them would lose a real student from every list.
  other: { code: "Other", name: "No discipline on file" },
};

/** The drawers each switch position opens, in cabinet order. OA and PSA share a pool. */
const SCOPE: Record<Discipline, DrawerKey[]> = {
  all: ["oa", "psa", "ot", "other"],
  oa_psa: ["oa", "psa"],
  ot: ["ot"],
};

/** Roster or approved role → its drawer, case-insensitive and trimmed. */
export function drawerOf(role: string | null | undefined): DrawerKey {
  const r = String(role ?? "").trim().toUpperCase();
  return r === "OA" ? "oa" : r === "PSA" ? "psa" : r === "OT" ? "ot" : "other";
}

const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function timeOf(v: unknown): number | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

export function folderHref(studentId: string): string {
  return `/admin/students/${encodeURIComponent(studentId)}`;
}

/* ── Rows ─────────────────────────────────────────────────────────────────── */

export interface StudentRow {
  id: string;
  href: string;
  name: string;
  email: string;
  /** null: not flagged, or the bands could not be read (the page says which). */
  band: Band | null;
  bandWord: string;
  lastActive: string;
  lastActiveAt: number | null;
  /** Mean best station score, 0-100; null when there is none or it couldn't be read. */
  station: number | null;
  /** Stations behind it: 0 for none yet, null when the figure couldn't be read. */
  stations: number | null;
  /** Flashcard accuracy, 0-100; null when there is none or it couldn't be read. */
  recall: number | null;
  /** Answers behind it: 0 for none yet, null when the figure couldn't be read. */
  answers: number | null;
  sessions: number | null;
  /** How many weak topics the profile lists; null when the payload carries none. */
  weak: number | null;
  streak: number | null;
}

export interface PendingRow {
  email: string;
  name: string;
  /** "12 Dec", or "" when the approved row has no readable date. */
  added: string;
}

export interface StaffPerson {
  key: string;
  /** The folder link; null for an account not signed in yet (it has no profile to open). */
  href: string | null;
  name: string;
  email: string;
  role: "Trainer" | "Admin";
  signedIn: boolean;
  lastActive: string;
  sessions: number | null;
  streak: number | null;
}

export interface Drawer {
  key: DrawerKey;
  code: string;
  name: string;
  /** Signed-in students in the drawer, before search or filter. Staff and pending excluded. */
  count: number;
  /** Of those, how many are Priority or Watch; null when the bands could not be read. */
  need: number | null;
  /** Accounts not signed in yet; 0 when the approved list could not be read. */
  notSignedIn: number;
  /** After search, the need filter and the sort. */
  rows: StudentRow[];
  /** After search and the need filter; always by name, always after the rows. */
  pending: PendingRow[];
}

export interface StaffDrawer {
  count: number;
  notSignedIn: number;
  rows: StaffPerson[];
}

/* ── Sorting ──────────────────────────────────────────────────────────────── */

export type SortKey = "need" | "name" | "last" | "station" | "recall" | "sessions" | "weak" | "streak";
export type SortDir = "ascending" | "descending";
export interface Sort { key: SortKey; dir: SortDir }

export const SORT_KEYS: SortKey[] = ["need", "name", "last", "station", "recall", "sessions", "weak", "streak"];
/** Who needs you first (Priority, then Watch, then the rest), then by name. */
export const DEFAULT_SORT: Sort = { key: "need", dir: "descending" };

/** A column's first click puts the people who need you on top: the longest away, the lowest
    station score and recall, the fewest sessions, the most weak topics, the shortest streak.
    A second click reverses it. */
export const FIRST_DIR: Record<SortKey, SortDir> = {
  need: "descending",
  name: "ascending",
  last: "ascending",
  station: "ascending",
  recall: "ascending",
  sessions: "ascending",
  weak: "descending",
  streak: "ascending",
};

const SORT_LABEL: Record<SortKey, Record<SortDir, string>> = {
  need: { descending: "Needs you first", ascending: "Needs you last" },
  name: { ascending: "Name, A to Z", descending: "Name, Z to A" },
  last: { ascending: "Longest away first", descending: "Most recently active first" },
  station: { ascending: "Lowest station score first", descending: "Best station score first" },
  recall: { ascending: "Lowest recall first", descending: "Best recall first" },
  sessions: { ascending: "Fewest sessions first", descending: "Most sessions first" },
  weak: { descending: "Most weak topics first", ascending: "Fewest weak topics first" },
  streak: { ascending: "Shortest streak first", descending: "Longest streak first" },
};

export function sortLabel(s: Sort): string {
  return SORT_LABEL[s.key][s.dir];
}

/** A header click: the same column flips, another column starts at its first direction. */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "ascending" ? "descending" : "ascending" };
  return { key, dir: FIRST_DIR[key] };
}

export function sortValue(s: Sort): string {
  return `${s.key}:${s.dir}`;
}

export function parseSort(v: string): Sort | null {
  const [key, dir] = v.split(":");
  if (!SORT_KEYS.includes(key as SortKey) || (dir !== "ascending" && dir !== "descending")) return null;
  return { key: key as SortKey, dir };
}

/** The phone's sort select: every column at its first direction, plus the current order
    when a header click reversed it, so the select always shows what the list is doing. */
export function sortChoices(current: Sort): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  for (const key of SORT_KEYS) {
    const first: Sort = { key, dir: FIRST_DIR[key] };
    out.push({ value: sortValue(first), label: sortLabel(first) });
    if (current.key === key && current.dir !== first.dir) out.push({ value: sortValue(current), label: sortLabel(current) });
  }
  return out;
}

const BAND_RANK: Record<Band, number> = { high: 2, medium: 1 };

function byName(a: { name: string; id?: string; key?: string }, b: { name: string; id?: string; key?: string }): number {
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" })
    || String(a.id ?? a.key ?? "").localeCompare(String(b.id ?? b.key ?? ""));
}

function valueOf(r: StudentRow, key: Exclude<SortKey, "name">): number | null {
  switch (key) {
    case "need": return r.band ? BAND_RANK[r.band] : 0;
    case "last": return r.lastActiveAt;
    case "station": return r.station;
    case "recall": return r.recall;
    case "sessions": return r.sessions;
    case "weak": return r.weak;
    case "streak": return r.streak;
  }
}

/** Sorted copy. A gap (null) sorts after every figure whichever way the column runs; ties go
    by name, A to Z, then id, so the order never shuffles between the 30 s refetches. */
export function sortRows(rows: StudentRow[], sort: Sort): StudentRow[] {
  const sign = sort.dir === "ascending" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === "name") return sign * byName(a, b);
    const va = valueOf(a, sort.key), vb = valueOf(b, sort.key);
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1;
      return byName(a, b);
    }
    return sign * (va - vb) || byName(a, b);
  });
}

/* ── Words ────────────────────────────────────────────────────────────────── */

export function weakLabel(n: number | null): string {
  return n === null ? "—" : plural(n, "weak topic");
}

export function streakLabel(n: number | null): string {
  return n === null ? "—" : plural(n, "day");
}

export function countLabel(n: number | null): string {
  return n === null ? "—" : String(n);
}

/** A 0-100 figure as a whole number, as the folder shows it; "—" when there is none. */
export function scoreLabel(v: number | null): string {
  return v === null ? "—" : String(Math.round(v));
}

/** The count under a station score. "" when it couldn't be read: the page says so once. */
export function stationsLabel(n: number | null): string {
  return n === null ? "" : n === 0 ? "no stations yet" : `over ${plural(n, "station")}`;
}

/** The count under a recall figure, the same way. */
export function answersLabel(n: number | null): string {
  return n === null ? "" : n === 0 ? "no answers yet" : `over ${plural(n, "answer")}`;
}

/* ── The cabinet ──────────────────────────────────────────────────────────── */

export interface CabinetInput {
  roster: RosterRow[];
  /** null: the at-risk read failed, so no band is known (never "nobody needs you"). */
  atRisk: AtRiskRow[] | null;
  /** null: the approved list could not be read, so no not-signed-in row can be drawn. */
  approved: ApprovedStudent[] | null;
  /** null: the staff list could not be read, so staff cannot be taken out. */
  staff: StaffRow[] | null;
  discipline: Discipline;
  query?: string;
  needOnly?: boolean;
  sort?: Sort;
  now?: number | Date;
}

export interface Cabinet {
  /** The student drawers the switch shows, in cabinet order. */
  drawers: Drawer[];
  /** The Staff drawer: under All, when the staff list was read; otherwise null. */
  staff: StaffDrawer | null;
  /** The cohort size in scope: signed-in students only, staff and pending excluded. */
  students: number;
  need: number | null;
  notSignedIn: number | null;
  /** The roster's station or recall figures couldn't be read (a count came back null). */
  stationsUnread: boolean;
  recallUnread: boolean;
}

function matcher(query: string | undefined) {
  const q = lower(query);
  return (...fields: string[]) => !q || fields.some((f) => lower(f).includes(q));
}

export function cabinetView(input: CabinetInput): Cabinet {
  const { roster, atRisk, approved, staff, discipline, needOnly = false, sort = DEFAULT_SORT, now = Date.now() } = input;
  const match = matcher(input.query);

  const staffEmails = new Set((staff ?? []).map((s) => lower(s.email)).filter(Boolean));
  const staffIds = new Set((staff ?? []).map((s) => String(s.student_id ?? "").trim()).filter(Boolean));
  const isStaff = (email: unknown, id?: unknown) =>
    staffEmails.has(lower(email)) || (id !== undefined && staffIds.has(String(id ?? "").trim()));

  const bandById = new Map<string, Band>();
  for (const r of atRisk ?? []) {
    if (r.band === "high" || r.band === "medium") bandById.set(String(r.student_id), r.band);
  }

  const students: Record<DrawerKey, StudentRow[]> = { oa: [], psa: [], ot: [], other: [] };
  const rosterEmails = new Set<string>();
  for (const r of roster) {
    const email = lower(r.email);
    if (email) rosterEmails.add(email);
    if (isStaff(email, r.student_id)) continue;
    const id = String(r.student_id);
    const band = atRisk ? bandById.get(id) ?? null : null;
    const weakRaw = (r as RosterRow & { weak_topics?: unknown }).weak_topics;
    students[drawerOf(r.role)].push({
      id,
      href: folderHref(id),
      name: displayName(r.full_name || r.email, "No name on file"),
      email: String(r.email ?? ""),
      band,
      bandWord: band ? bandWord(band) : "",
      lastActive: lastActiveLabel(r.last_active, now),
      lastActiveAt: timeOf(r.last_active),
      station: num(r.station_score),
      stations: num(r.stations_scored),
      recall: num(r.recall),
      answers: num(r.recall_answers),
      sessions: num(r.session_count),
      weak: Array.isArray(weakRaw) ? weakRaw.filter((t) => typeof t === "string" && t.trim()).length : null,
      streak: num(r.streak),
    });
  }

  const pending: Record<DrawerKey, PendingRow[]> = { oa: [], psa: [], ot: [], other: [] };
  const seen = new Set<string>();
  for (const a of approved ?? []) {
    const email = lower(a.email);
    const key = drawerOf(a.role);
    if (!email || key === "other" || seen.has(email) || rosterEmails.has(email) || isStaff(email)) continue;
    seen.add(email);
    pending[key].push({ email: String(a.email).trim(), name: displayName(a.full_name || a.email, "No name on file"), added: sgShortDate(a.added_at) });
  }

  const drawers: Drawer[] = SCOPE[discipline]
    .filter((key) => key !== "other" || students.other.length > 0)
    .map((key) => {
      const all = students[key];
      const rows = all.filter((s) => (!needOnly || s.band !== null) && match(s.name, s.email));
      const waiting = needOnly ? [] : pending[key].filter((p) => match(p.name, p.email));
      return {
        key,
        ...DRAWERS[key],
        count: all.length,
        need: atRisk ? all.filter((s) => s.band !== null).length : null,
        notSignedIn: pending[key].length,
        rows: sortRows(rows, sort),
        pending: [...waiting].sort((a, b) => byName({ name: a.name, key: a.email }, { name: b.name, key: b.email })),
      };
    });

  let staffDrawer: StaffDrawer | null = null;
  if (discipline === "all" && staff) {
    const people: StaffPerson[] = staff.map((s) => {
      const signedIn = s.status === "active" && !!s.student_id;
      return {
        key: lower(s.email) || String(s.student_id),
        href: signedIn ? folderHref(String(s.student_id)) : null,
        name: displayName(s.full_name || s.email, "No name on file"),
        email: String(s.email ?? ""),
        role: s.role === "admin" ? "Admin" : "Trainer",
        signedIn,
        lastActive: signedIn ? lastActiveLabel(s.last_active, now) : "",
        sessions: signedIn ? num(s.session_count) : null,
        streak: signedIn ? num(s.streak) : null,
      };
    });
    staffDrawer = {
      count: people.filter((p) => p.signedIn).length,
      notSignedIn: people.filter((p) => !p.signedIn).length,
      // Staff never need you, so the need filter empties this drawer rather than hiding it.
      rows: needOnly ? [] : people
        .filter((p) => match(p.name, p.email))
        .sort((a, b) => Number(b.signedIn) - Number(a.signedIn) || byName(a, b)),
    };
  }

  return {
    drawers,
    staff: staffDrawer,
    students: drawers.reduce((n, d) => n + d.count, 0),
    need: atRisk ? drawers.reduce((n, d) => n + (d.need ?? 0), 0) : null,
    notSignedIn: approved ? drawers.reduce((n, d) => n + d.notSignedIn, 0) : null,
    // Only an explicit null: a payload without the fields (an older cache) is no failure.
    stationsUnread: roster.some((r) => r.stations_scored === null),
    recallUnread: roster.some((r) => r.recall_answers === null),
  };
}

/** The drawers open before anyone touches one: every drawer with someone who needs you,
    otherwise the first. */
export function defaultOpen(cab: Cabinet): Record<string, boolean> {
  const open: Record<string, boolean> = {};
  for (const d of cab.drawers) if ((d.need ?? 0) > 0) open[d.key] = true;
  if (Object.keys(open).length === 0 && cab.drawers[0]) open[cab.drawers[0].key] = true;
  return open;
}

/** The drawers holding at least one visible row, the staff drawer as "staff": a search or
    the need filter opens these. */
export function drawersWithRows(cab: Cabinet): string[] {
  const keys = cab.drawers.filter((d) => d.rows.length + d.pending.length > 0).map((d) => d.key as string);
  if (cab.staff && cab.staff.rows.length > 0) keys.push("staff");
  return keys;
}
