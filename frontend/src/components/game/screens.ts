import type { SceneName } from "./Scene.tsx";

/* Screens that have migrated to the game shell (docs/design-locks.md, "Full arcade" amendment
 * 2026-12-14): the scene they happen in, and the name their stylesheet keys on. A screen
 * joins this map in its own redesign phase. Until then it keeps the Atlas Rail, so no screen
 * that has not been redesigned is re-laid-out by accident. Kept out of AppShell so the shell
 * layout can pick the right loading screen before the shell chunk arrives. */
export interface GameScreen { scene: SceneName; screen: string }

export const GAME_SCREENS: Record<string, GameScreen> = {
  "/homepage": { scene: "lobby", screen: "home" },
  "/chat": { scene: "classroom", screen: "tutor" },
  "/flashcards": { scene: "theatre", screen: "flashcards" },
  "/cases": { scene: "waiting", screen: "cases" },
  "/leaderboard": { scene: "night", screen: "league" },
};

/* The consult room is the screen with a case in its address, so it is matched by shape. The
 * typed station has retired into it: typing is the consult room's type mode
 * (/cases/<id>/talk?mode=type), and the waiting room calls every patient in there. */
const TALK = /^\/cases\/[^/]+\/talk$/;
const CONSULT: GameScreen = { scene: "consult", screen: "talk" };

/** The game screen a path belongs to, if it has migrated. */
export function gameScreen(pathname: string): GameScreen | undefined {
  return GAME_SCREENS[pathname] ?? (TALK.test(pathname) ? CONSULT : undefined);
}
