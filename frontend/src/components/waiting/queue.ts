/* The waiting room's rules (docs/design-locks.md, "Patients, the waiting room"), kept apart
 * from React so tests/waiting_room_logic.mjs can hold them: queue numbers, the rows of seats,
 * who is picked, the tallies on the board, the counts on the signs and the chart, and where
 * CALL IN goes. Relative `.ts` imports only, so Node runs it with its types stripped.
 *
 * The lens and the search are caseFilter's, unchanged: what the hall shows is always
 * searchCases(filterCases(cases, lens), query), grouped by journeySections. */
import {
  filterCases, journeySections, REGIONS, searchCases, topicChips,
  type ApiTopic, type Lens, type RegionId,
} from "../../aurora/lib/caseFilter.ts";
import { TIERS } from "../../aurora/lib/tiers.ts";

/** One patient as GET /api/cases serves it (tools/api/routers/cases.py, CaseInfo). */
export interface WaitingCase {
  case_id: string;
  title: string;
  difficulty: string;
  topic: string;
  estimated_minutes: number;
  /** The server's tier gate (tools/cases/tier_gate.py); its words are in unlock_hint. */
  locked?: boolean;
  unlock_hint?: string;
  /** Passed before: replayable, pays no Lumens. */
  completed?: boolean;
  set_key?: string;
  set_label?: string;
  patient: { name: string; age: number; presenting_complaint: string; face?: string };
}

export type SeatState = "open" | "locked" | "seen";

/** A locked case is never "seen", the same rule journeySections keeps. */
export function seatState(c: { locked?: boolean; completed?: boolean }): SeatState {
  if (c.locked) return "locked";
  return c.completed ? "seen" : "open";
}

/* ── Queue numbers ── */

const DIGIT: Record<string, number> = { beginner: 1, intermediate: 2, advanced: 3 };

/** The tier's digit: Foundational 1, Developing 2, Advanced 3, a tier the client does not know 4. */
export function tierDigit(difficulty: string | null | undefined): number {
  return DIGIT[(difficulty ?? "").toLowerCase()] ?? 4;
}

/** Every patient's number: the tier's digit, then their place in that tier over the WHOLE
    list in the server's order. Pass the unfiltered list: a number is a label that never moves
    when a sign is lit or a word typed (the case id stays the key). Seen patients keep theirs. */
export function queueNumbers(cases: readonly { case_id: string; difficulty: string }[]): Map<string, number> {
  const placed = [0, 0, 0, 0, 0];
  const out = new Map<string, number>();
  for (const c of cases) {
    if (out.has(c.case_id)) continue;
    const d = tierDigit(c.difficulty);
    placed[d] += 1;
    out.set(c.case_id, d * 1000 + placed[d]);
  }
  return out;
}

/* ── The hall: one row of seats per tier, then the seen ── */

export type RowKind = "found" | "dev" | "adv" | "more" | "seen";

export interface HallRow<T> {
  kind: RowKind;
  /** "1000s", "2000s", "3000s", "4000s", or "✓" for the seen. */
  series: string;
  label: string;
  hint: string;
  /** "3 waiting" or "2 seen". */
  count: string;
  items: T[];
}

const ROW: Record<string, { kind: RowKind; digit: number }> = {
  beginner: { kind: "found", digit: 1 },
  intermediate: { kind: "dev", digit: 2 },
  advanced: { kind: "adv", digit: 3 },
  more: { kind: "more", digit: 4 },
};
export const SEEN_HINT = "Replay any for practice · no Lumens";

export function hallRows<T extends { difficulty: string; completed?: boolean; locked?: boolean }>(cases: T[]): HallRow<T>[] {
  return journeySections(cases, TIERS).map((s) => {
    if (s.done) {
      return { kind: "seen", series: "✓", label: "Seen", hint: SEEN_HINT, count: `${s.items.length} seen`, items: s.items };
    }
    const { kind, digit } = ROW[s.key] ?? ROW.more;
    return { kind, series: `${digit}000s`, label: s.label, hint: s.hint, count: `${s.items.length} waiting`, items: s.items };
  });
}

/** What the hall shows for a lens and a search, in seat order. */
export function visibleRows<T extends WaitingCase>(cases: T[], lens: Lens, query: string): HallRow<T>[] {
  return hallRows(searchCases(filterCases(cases, lens), query));
}

/** The first patient who can be called, in seat order: the open tiers first, the seen last
    (rows already end with the seen). Never a locked patient. */
export function firstCallable<T extends { locked?: boolean }>(rows: readonly HallRow<T>[]): T | undefined {
  for (const r of rows) for (const c of r.items) if (!c.locked) return c;
  return undefined;
}

/* ── Who is picked ── */

/** On arrival: the patient called last (sessionStorage, back from a consult) while they are
    still open, else the first callable in the whole clinic. */
export function arrivalPick(cases: readonly WaitingCase[], remembered: string | null): string | null {
  const back = remembered ? cases.find((c) => c.case_id === remembered) : undefined;
  if (back && seatState(back) === "open") return back.case_id;
  return firstCallable(hallRows([...cases]))?.case_id ?? null;
}

/** After the lens or the search changes: the pick stays while it is on show; when it is
    hidden, the first callable on show is picked instead; with nobody callable on show, the
    pick stays as it was (CALL IN still calls them; the counter still shows who). */
export function repick<T extends WaitingCase>(picked: string | null, rows: readonly HallRow<T>[]): string | null {
  if (picked && rows.some((r) => r.items.some((c) => c.case_id === picked))) return picked;
  return firstCallable(rows)?.case_id ?? picked;
}

/** Whether a case may be picked or called at all. */
export function callable(c: { locked?: boolean } | undefined): boolean {
  return !!c && !c.locked;
}

/* ── The board, the signs and the chart ── */

/** The board's tallies: waiting counts every patient not yet seen (locked included). */
export function tally(cases: readonly { completed?: boolean; locked?: boolean }[]): { waiting: number; seen: number } {
  const seen = cases.filter((c) => seatState(c) === "seen").length;
  return { waiting: cases.length - seen, seen };
}

export interface Sign { key: string; label: string; count: number; done: boolean }

/** The clinic signs on the rod: the topic sets (canonical order from /api/cases/topics, or
    from the cases themselves when that read fails), each with the number of patients it
    shows. A set with nobody in it is not hung; a set whose patients are all seen is ticked. */
export function clinicSigns(topics: ApiTopic[] | null | undefined, cases: readonly WaitingCase[]): Sign[] {
  return topicChips(topics, [...cases])
    .map((t) => {
      const inSet = filterCases([...cases], { region: "all", topic: t.key });
      const done = t.done ?? inSet.every((c) => seatState(c) === "seen");
      return { key: t.key, label: t.label, count: inSet.length, done: inSet.length > 0 && done };
    })
    .filter((s) => s.count > 0);
}

/** How many patients each part of the eye shows when pressed. */
export function regionCounts(cases: readonly WaitingCase[]): Record<RegionId, number> {
  const out = {} as Record<RegionId, number>;
  for (const r of REGIONS) out[r.id] = filterCases([...cases], { region: r.id, topic: null }).length;
  return out;
}

/** The lens's name on the board. */
export function lensName(lens: Lens, signs: readonly Sign[]): string {
  if (lens.topic) return signs.find((s) => s.key === lens.topic)?.label ?? lens.topic;
  if (lens.region !== "all") return REGIONS.find((r) => r.id === lens.region)?.label ?? lens.region;
  return "Whole clinic";
}

/* ── The counter ── */

export type ConsultMode = "type" | "talk";
export const MODE_KEY = "eyebot_consult_mode";
export const CALLED_KEY = "eyebot_wr_called";

export const MODE_LINE: Record<ConsultMode, string> = {
  type: "You type. The patient writes back.",
  talk: "You talk. The patient answers out loud.",
};

/** Where CALL IN goes. Both are the consult room, by a full page load: a page's microphone
    permission is fixed when it loads (next.config.ts), and type mode is the same room. */
export function consultUrl(caseId: string, mode: ConsultMode): string {
  const room = `/cases/${encodeURIComponent(caseId)}/talk`;
  return mode === "type" ? `${room}?mode=type` : room;
}

/** What Iris calls out. */
export function callLine(num: number | undefined, name: string): string {
  return `${num ?? ""}, ${name}, please!`.replace(/^, /, "");
}

/** The words a screen reader hears for a seat; the drawn ticket says the same. */
export function seatLabel(c: WaitingCase, num: number | undefined, procedure: string): string {
  const who = `${num ?? ""} ${c.patient.name}, ${c.patient.age}`.trim();
  const state = seatState(c);
  if (state === "locked") return `${who}. Not yet: ${c.unlock_hint || "Clear an earlier patient to unlock."}`;
  if (state === "seen") return `${who}. Seen: “${c.patient.presenting_complaint}”. Replay for practice, no Lumens.`;
  return `${who}. “${c.patient.presenting_complaint}”. ${procedure}, about ${c.estimated_minutes} minutes.`;
}
