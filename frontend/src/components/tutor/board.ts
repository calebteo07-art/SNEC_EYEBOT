/* The Tutor's board, the parts that are pure (docs/design-locks.md, "Tutor (/chat), Iris's
 * classroom", locked 2026-12-15). No React and no DOM, so the logic harness drives it in Node
 * (frontend/tests/tutor_board_logic.mjs). */
import { parseReply } from "../../aurora/lib/parseReply.ts";

export type StarterGlyph = "slit" | "oct" | "gauge" | "disc" | "chart";
export interface Starter {
  glyph: StarterGlyph;
  /** A card is two lines, and the break is authored: a label the browser wraps fails the gate. */
  lines: [string, string];
}

/* The five starters the Tutor has always offered, word for word. */
export const STARTERS: Starter[] = [
  { glyph: "slit", lines: ["Explain slit-lamp", "technique"] },
  { glyph: "oct", lines: ["Describe normal", "OCT layers"] },
  { glyph: "gauge", lines: ["How do I", "measure IOP?"] },
  { glyph: "disc", lines: ["What is the", "cup-to-disc ratio?"] },
  { glyph: "chart", lines: ["Explain LogMAR", "visual acuity"] },
];

/** What pressing a card puts in the field. */
export function starterText(s: Starter): string {
  return s.lines.join(" ");
}

/** A reply that only asks back. While one is the newest message, it is the student's turn. */
export function isNudge(content: string): boolean {
  const { think, answer } = parseReply(content);
  return think !== null && think.length > 0 && answer === "";
}

interface BoardMessage { type: "ai" | "user"; content?: string; ending?: "cut" | "failed"; fresh?: boolean; imageCount?: number; images?: unknown[] }

/** The newest reply did not finish and the very same question can be sent again. A picture is
 *  never saved, so a reopened conversation cannot ask again about one. */
export function canAskAgain(messages: BoardMessage[]): boolean {
  const reply = messages[messages.length - 1];
  const question = messages[messages.length - 2];
  if (reply?.type !== "ai" || !reply.ending || question?.type !== "user") return false;
  return !question.imageCount || !!question.images?.length;
}

export const CUT_NOTE = "This reply was cut off.";

/** What a screen reader is told about the newest message: nothing while it is being written,
 *  then the whole of it once. A reopened conversation is not read out. */
export function spokenReply(last: BoardMessage | undefined, busy: boolean): string {
  if (busy || last?.type !== "ai" || !last.fresh) return "";
  const words = notePreview(last.content).trim();
  if (last.ending !== "cut") return words;
  return `${words}${/[.!?…]$/.test(words) ? "" : "."} ${CUT_NOTE}`;
}

export type IrisLine = "good" | "think" | "turn" | "more" | null;

/** What Iris's bubble says. `lastReply` is the newest message when it is a real reply from
 *  the tutor (not the student's, not empty, not the could-not-reach-the-service note). */
export function irisLine(s: { phase: "landing" | "chat"; cheering: boolean; busy: boolean; lastReply: string | null }): IrisLine {
  if (s.phase === "landing") return null;
  if (s.cheering) return "good";
  if (s.busy) return "think";
  if (s.lastReply === null) return null;
  return isNudge(s.lastReply) ? "turn" : "more";
}

export interface TallyGroup {
  strokes: number;
  /** Five: four strokes and a strike through them. */
  full: boolean;
}

/** The chalk tally: one stroke a question, bundled in fives. */
export function tallyGroups(count: number): TallyGroup[] {
  const groups: TallyGroup[] = [];
  for (let left = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0; left > 0; left -= 5) {
    groups.push(left >= 5 ? { strokes: 4, full: true } : { strokes: left, full: false });
  }
  return groups;
}

/** The tutor's last line as a saved note shows it: without the marker that opens a nudge. */
export function notePreview(preview: string | undefined): string {
  return (preview ?? "").replace(/^\s*💭\s*/, "");
}

/** How long ago a saved conversation was last touched, as a note says it. */
export function ago(ts: number, now: number): string {
  const d = now - ts;
  if (!Number.isFinite(d) || d < 0) return "";
  const m = Math.round(d / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}
