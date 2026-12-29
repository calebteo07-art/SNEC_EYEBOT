/* The words and the rules of "After hours" (docs/design-locks.md, "404, error and empty
 * states"). Pure: no React, no DOM; tests/lost_logic.mjs holds it to the lock.
 *
 * The one rule is that the door tells the truth. No room: the link is wrong. A dark door: it
 * did not load. A lit door with a sign on it: it loaded, and there is nothing in it yet. Every
 * light out: the screen itself crashed. */
import { apiErrorMessage } from "../../aurora/lib/apiError.ts";

export type Room = "home" | "cards" | "patients" | "tutor" | "league";
export type Place = Room | "quests" | "checkin" | "consult" | "streak";

/** A door: the sign over it, the art in its window (always art the app already has), and, for
 *  the five rooms, where it goes. */
export const PLACES: Record<Room, { label: string; art: string; href: string }>
  & Record<Exclude<Place, Room>, { label: string; art: string }> = {
  home: { label: "Home", art: "/brand/iris.png", href: "/homepage" },
  cards: { label: "Cards", art: "/brand/home/icon-deck.webp", href: "/flashcards" },
  patients: { label: "Patients", art: "/brand/home/icon-scope.webp", href: "/cases" },
  tutor: { label: "Tutor", art: "/brand/home/icon-tutor.webp", href: "/chat" },
  league: { label: "League", art: "/brand/tiers/crown.webp", href: "/leaderboard" },
  quests: { label: "Quests", art: "/brand/home/chest-closed.webp" },
  checkin: { label: "Check-in", art: "/brand/home/lumen-coin.webp" },
  consult: { label: "Consult", art: "/brand/home/icon-scope.webp" },
  streak: { label: "Streak", art: "/brand/home/streak-flame.webp" },
};

/** The five doors of the corridor, in the order their keys stand. */
export const ROOMS: Room[] = ["home", "cards", "patients", "tutor", "league"];

// ── The 404 ──

export interface LostWords {
  line: string;
  /** The one gold key. */
  key: { label: string; href: string };
  /** The rooms whose doors are lit. */
  lit: Room[];
  /** The doors that get a key of their own under the gold one. */
  doors: Room[];
}

const GONE = "This page doesn’t exist, or the link is old.";

/** `signedIn` is null until the browser knows: the server draws the page first, and "/" is the
 *  way in for both, so that key is right whoever presses it. */
export function lostWords(signedIn: boolean | null): LostWords {
  if (signedIn) {
    return {
      line: `${GONE} Pick a lit door.`,
      key: { label: "Continue home", href: PLACES.home.href },
      lit: ROOMS,
      doors: ROOMS.filter((r) => r !== "home"),
    };
  }
  return signedIn === null
    ? { line: GONE, key: { label: "Continue home", href: "/" }, lit: ["home"], doors: [] }
    : { line: `${GONE} Sign in to get back to your rooms.`, key: { label: "Sign in", href: "/" }, lit: ["home"], doors: [] };
}

// ── The door cards ──

export interface Note {
  place: Place;
  /** failed: the door is dark. empty: the door is lit, with a sign on it. */
  kind: "failed" | "empty";
  ribbon: string;
  title: string;
  line: string;
  /** The sign hung on a lit door. */
  tag?: string;
}

/** The cause says what is safe as well as what did not load: that is a student's first worry. */
const failed = (place: Place, ribbon: string, cause: string): Note =>
  ({ place, kind: "failed", ribbon, title: "Lights out!", line: apiErrorMessage(cause) });
const empty = (place: Place, ribbon: string, tag: string, title: string, line: string): Note =>
  ({ place, kind: "empty", ribbon, tag, title, line });

export const NOTES = {
  casesFailed: failed("patients", "Waiting room", "Couldn’t load your patients. Your passes are safe."),
  leagueFailed: failed("league", "The League", "Couldn’t load the board. Your Lumens are safe."),
  // It fails before the consult starts, so nothing can have been forfeited.
  consultFailed: failed("consult", "Consult room", "Couldn’t open the consult room. No Lumens lost."),
  questsFailed: failed("quests", "Today’s quests", "Couldn’t load today’s quests. Nothing is lost."),
  streakFailed: failed("streak", "Your streak", "Couldn’t load your streak. Nothing is lost."),
  checkinFailed: failed("checkin", "Tap in for today", "Couldn’t load today’s question. Nothing is lost."),
  decksFailed: failed("cards", "All decks", "Couldn’t load your decks. Nothing is lost, and the review mix still plays."),
  casesEmpty: empty("patients", "Waiting room", "Back soon", "No patients yet",
    "Nobody is in the waiting room right now. Warm up with some cards."),
  leagueEmpty: empty("league", "The League", "Open", "First one in!",
    "Nobody is on the board yet. The first Lumen anyone earns this week starts the race. It could be yours."),
  consultMissing: empty("consult", "Consult room", "Vacant", "Nobody in here",
    "This patient isn’t in your set, or the link is wrong. Your other patients are still waiting."),
  // A link to a patient the tiers have not opened yet: a reload would never change it.
  consultLocked: empty("consult", "Consult room", "Locked", "Not yet!",
    "This patient isn’t unlocked yet. Their ticket in the waiting room says what to pass first."),
} satisfies Record<string, Note>;

// ── The crash, and the staff room's plain versions ──

export const CRASH = {
  ribbon: "Error",
  title: "Power cut!",
  line: "Something broke on this screen. Anything already saved is safe. Reload to switch the lights back on.",
  /** Its way out is SKIP TODAY, so it names what is skipped and what that can cost. */
  checkin: "Something broke in today’s check-in. Anything already saved is safe. Reload first: skipping can cost your streak.",
};
export const STAFF_404 = {
  title: "This page isn’t in the staff room",
  line: "The link may be old, or typed slightly wrong.",
};
export const STAFF_CRASH = {
  title: "This page stopped working",
  line: "Nothing you saved is lost. Reload it, or carry on from another tab.",
};

/** Six characters a student can read out. The screen shows this and never the error's own
 *  words; the console logs the two together. FNV-1a over what tells one fault from another,
 *  with Next's digest standing in for a server error's stripped message. */
export function errorCode(error: unknown): string {
  const e = (typeof error === "object" && error !== null ? error : { message: String(error) }) as
    { name?: unknown; message?: unknown; digest?: unknown };
  let h = 0x811c9dc5;
  for (const ch of `${e.name}|${e.message}|${e.digest}`) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return ((h >>> 24) ^ (h & 0xffffff)).toString(16).toUpperCase().padStart(6, "0");
}

/** Who has a staff room to be told about. Everyone else gets the corridor. */
export const isStaffRole = (role: string | undefined): boolean => role === "admin" || role === "trainer";
