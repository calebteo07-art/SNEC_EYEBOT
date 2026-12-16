/* Words and dates for the staff room (docs/design-locks.md, "The staff room"). Pure, so
   tests/staffroom_logic.mjs runs it under Node's type stripping. Every date is read on the
   Singapore calendar, the product's own day boundary, whatever the browser's zone. */
const SG = "Asia/Singapore";
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG, hour: "2-digit", minute: "2-digit", hour12: false });
const longFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG, weekday: "long", day: "numeric", month: "long" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { timeZone: SG, day: "numeric", month: "short" });
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: SG, year: "numeric", month: "2-digit", day: "2-digit" });

function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "09:41", Singapore time. "" for a missing or unreadable time. */
export function sgTime(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? timeFmt.format(d) : "";
}

/** "Tuesday, 16 December" with the comma dropped: "Tuesday 16 December". */
export function sgLongDate(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? longFmt.format(d).replace(",", "") : "";
}

/** "16 Dec". */
export function sgShortDate(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? shortFmt.format(d) : "";
}

/** "2026-12-16": the Singapore calendar day, for grouping and comparing. */
export function sgDayKey(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? keyFmt.format(d) : "";
}

/** Whole Singapore calendar days between `v` and `now` (0 = today); null when `v` is unreadable. */
export function sgDaysAgo(v: string | number | Date | null | undefined, now: number | Date = Date.now()): number | null {
  const a = sgDayKey(v), b = sgDayKey(now);
  if (!a || !b) return null;
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** "Today", "Yesterday", "5 days ago"; "No activity yet" when there is no date at all. */
/** A stamp for "updated …" lines: "09:41" today, "yesterday 09:41", else "15 Dec 09:41". The
    query cache is kept for a day, so a bare time could hide that a figure is from yesterday. */
export function sgStamp(v: string | number | Date | null | undefined, now: number | Date = Date.now()): string {
  const t = sgTime(v);
  const ago = sgDaysAgo(v, now);
  if (ago === null || ago <= 0) return t;
  if (ago === 1) return `yesterday ${t}`;
  return `${sgShortDate(v)} ${t}`;
}

export function lastActiveLabel(v: string | null | undefined, now: number | Date = Date.now()): string {
  const n = sgDaysAgo(v, now);
  if (n === null) return "No activity yet";
  if (n <= 0) return "Today";
  if (n === 1) return "Yesterday";
  return `${n} days ago`;
}

/** "1 station", "4 stations". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "3 of 4". */
export function countOf(n: number, d: number): string {
  return `${n} of ${d}`;
}

/** A 0–100 figure as "62%", or "—" for a null (a gap, never a zero). */
export function pct100(v: number | null | undefined): string {
  return typeof v === "number" && Number.isFinite(v) ? `${Math.round(v)}%` : "—";
}

/** A 0–1 rate as "62%", or "—" for a null. Topic-group rates arrive 0–1; trend rates 0–100. */
export function pct01(v: number | null | undefined): string {
  return typeof v === "number" && Number.isFinite(v) ? `${Math.round(v * 100)}%` : "—";
}

/** How many of `n` a 0–1 rate stands for. Exact when the server computed rate = k / n. */
export function countFromRate01(rate: number | null | undefined, n: number): number | null {
  return typeof rate === "number" && Number.isFinite(rate) ? Math.round(rate * n) : null;
}
