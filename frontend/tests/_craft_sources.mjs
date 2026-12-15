/* The files that have migrated to the Crafted toy system (docs/design-locks.md, 2026-12-14).
 * One list, read by craft_source_lint.mjs and by the Impeccable source scan in CI
 * (`node tests/_impeccable.mjs detect`). A screen's files join it the day it migrates;
 * its route joins CRAFT_ROUTES in craft_gate_assert.mjs. Paths are relative to frontend/. */
export const CRAFT_SOURCES = [
  "src/components/craft",
  "src/app/craft",
  "src/styles/craft.css",
  "src/components/game",
  "src/components/home",
  "src/styles/game.css",
  "src/styles/home-lobby.css",
  "src/components/tutor",
  "src/styles/tutor.css",
  "src/components/patients",
  "src/styles/patients.css",
  "src/components/checkin",
  "src/styles/checkin.css",
  "src/components/flashcards",
  "src/styles/flashcards.css",
  "src/components/waiting",
  "src/styles/waiting.css",
  "src/lib/speech.ts",
  "src/aurora/rewards/RewardBanner.tsx",
  "src/lib/sound.ts",
  "src/lib/haptics.ts",
  "src/lib/feedback.ts",
];
