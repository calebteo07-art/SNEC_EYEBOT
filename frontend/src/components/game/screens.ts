import type { SceneName } from "./Scene.tsx";

/* Screens that have migrated to the game shell (docs/design-locks.md, "Full arcade" amendment
 * 2026-12-14): the scene they happen in, and the name their stylesheet keys on. A screen
 * joins this map in its own redesign phase. Until then it keeps the Atlas Rail, so no screen
 * that has not been redesigned is re-laid-out by accident. Kept out of AppShell so the shell
 * layout can pick the right loading screen before the shell chunk arrives. */
export const GAME_SCREENS: Record<string, { scene: SceneName; screen: string }> = {
  "/homepage": { scene: "lobby", screen: "home" },
  "/chat": { scene: "classroom", screen: "tutor" },
};
