/* The first-login tour's rules (docs/design-locks.md, "Bring it into focus"). Pure: no React, no
 * DOM, no storage. The provider and the screen ask these; frontend/tests/tour_logic.mjs pins them. */
import { onboardingStage } from "../../screens/onboarding.ts";
import { consultUrl, type ConsultMode } from "../waiting/queue.ts";
import { TURNS, type TurnId } from "./lines.ts";

/* ── When it starts ── */

/** Marked the moment the tour starts, so a reload never repeats it. */
export const TOUR_KEY = "eyebot_tour_seen";

export function tourDue(i: {
  signedIn: boolean; mustChangePassword: boolean; customized: boolean | undefined; seen: boolean; pathname: string;
}): boolean {
  return i.signedIn && i.pathname === "/homepage" && onboardingStage({
    mustChangePassword: i.mustChangePassword, customized: i.customized, tourSeen: i.seen, isCheckInDone: false,
  }) === "tour";
}

/* ── The four stops ── */

export const STOPS = ["patients", "flashcards", "tutor", "turn"] as const;

export interface At {
  stop: number;
  /** What was done here: null before, else which answer or question was picked (0 for the pinhole). */
  did: number | null;
  /** How many stops are done. Their lenses carry a tick. */
  done: number;
}

export const FIRST: At = { stop: 0, did: null, done: 0 };

/** The student did this stop's one thing. */
export const act = (at: At, did: number): At => ({ ...at, did, done: Math.max(at.done, at.stop + 1) });

export const forward = (at: At): At => ({ ...at, stop: Math.min(at.stop + 1, STOPS.length - 1), did: null });

/** Whether a lens leads anywhere: a stop already done, or the one they had got to. */
export const canGo = (at: At, stop: number): boolean => stop !== at.stop && stop >= 0 && stop <= Math.min(at.done, STOPS.length - 1);

/** To another stop, to do it again. */
export const goTo = (at: At, stop: number): At => (canGo(at, stop) ? { ...at, stop, did: null } : at);

/* ── Stop 4: something real to start ── */

export function turnFor(role: string | undefined, studentRole: string | null | undefined): TurnId {
  if (role === "trainer" || role === "admin") return "staff";
  return studentRole === "OT" ? "koh" : "fatimah";
}

export type Go = "patient" | "deck" | "staff";
export interface Door { href: string; load: boolean }
type Listed = { case_id: string; locked?: boolean };

const DECKS: Door = { href: "/flashcards", load: false };

/** The consult loads as its own page: the microphone is allowed only to a page that did. */
const briefing = (caseId: string, mode: ConsultMode): Door => ({ href: consultUrl(caseId, mode), load: true });

/** Where a kept pick leads: "drop" when that door is not theirs, "wait" when nobody could say. */
export function openPick(go: Go, turn: TurnId, cases: readonly Listed[] | null, mode: ConsultMode): Door | "drop" | "wait" {
  if (go === "deck") return DECKS;
  if (go === "staff") return turn === "staff" ? { href: "/admin", load: false } : "drop";
  const { caseId } = TURNS[turn];
  if (!caseId) return "drop";
  if (!cases) return "wait";
  const c = cases.find((x) => x.case_id === caseId);
  return !c || c.locked ? "drop" : briefing(caseId, mode);
}

/** The same key on a replay, where a press has to lead somewhere. */
export function closePick(go: Go, turn: TurnId, cases: readonly Listed[] | null, mode: ConsultMode): Door {
  const door = openPick(go, turn, cases, mode);
  if (typeof door === "object") return door;
  const { caseId } = TURNS[turn];
  return door === "wait" && caseId ? briefing(caseId, mode) : { href: "/cases", load: false };
}

/* ── The pick that waits for the Studio and the check-in ── */

export const PICK_KEY = "eyebot_tour_pick";

export const keepPick = (studentId: string, go: Go): string => JSON.stringify({ for: studentId, go });

/** The pick, if it is this student's and one of ours. */
export function readPick(raw: string | null, studentId: string | undefined): Go | null {
  if (!raw || !studentId) return null;
  try {
    const kept = JSON.parse(raw) as { for?: unknown; go?: unknown } | null;
    if (kept?.for !== studentId) return null;
    return kept.go === "patient" || kept.go === "deck" || kept.go === "staff" ? kept.go : null;
  } catch {
    return null;
  }
}
