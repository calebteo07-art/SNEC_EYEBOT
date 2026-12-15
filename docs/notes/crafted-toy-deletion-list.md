# Crafted toy: what to delete as screens migrate

The Crafted toy foundation (`docs/design-locks.md`, 2026-12-14) landed beside the old
layers so no live screen changed. Each item below goes once its last consumer has migrated.
Tick it off in the commit that deletes it, and say which screen freed it.

Line counts as of 2026-12-14 (frontend/src).

## Delete now: no live consumer
- [ ] `Playfair_Display` in `app/layout.tsx` (6 font files; every consumer is a dead selector in `aurora.css`)
- [ ] `Bungee` in `app/layout.tsx` (0 consumers of `--font-arcade`)
- [ ] `components/ui/button.tsx` (67 lines, orphaned shadcn button; `craft/Button` replaces it)
- [ ] `index.css` `@theme inline` font aliases pointing at `--font-dm-sans`, `--font-jetbrains`,
      `--font-instrument` (none exist; the same trap shipped Times New Roman once)

## Token layers (go when the last legacy screen migrates)
- [ ] `aurora/tokens.css` (83 lines): `--ink`, `--paper`, `--surface-*`, `--radius*`, `--dur-*`, `--ease-*`
- [ ] `styles/index.css` `:root` + `@theme inline` colour/radius blocks (176 lines in the file)
- [ ] `styles/gemini-gradients.css` (372 lines, ~77% dead, 131 `!important`)
- [ ] `styles/fonts.css` (46 lines, relic of the PHOTOPIC type stack)
- [ ] Then drop the `--ct-` prefix from `styles/tokens.crafted.css` in one rename commit

## Fonts (go with the screens that use them)
- [ ] `Inter` (`--font-sans-src`): app-wide body until every screen migrates
- [ ] `JetBrains_Mono` (`--font-mono-src`): ~85 `var(--font-mono)` refs in aurora/console/eyebot CSS
- [ ] `Outfit` (`--font-outfit`): login only (Phase 7)
- [ ] `Bricolage_Grotesque` (`--font-bricolage-src`): League, Studio (Phases 6, 7). Home stopped using it in Phase 1.
- [ ] `Manrope` (`--font-manrope-src`): Studio (Phase 7). The Tutor stopped using it in Phase 2,
      but `aurora/studio.css` pins it for the Studio's body text, so it stays loaded until then.

## Screen stylesheets (each goes with its screen)
- [x] `aurora/home.css` (1,806 lines): Home, Phase 1 (2026-12-15). With it went
      `aurora/screens/Dashboard.tsx`, the 14 components in `aurora/components/home/` that only
      it rendered, `aurora/components/EyeconLogo.tsx`, the Home stage rules at the top of
      `aurora.css`, and the `.rw-*` reward-banner rules (the banner is `.gm-show` in
      `styles/game.css` now). `lumenBadges.ts` and `poolToggle.ts` stay: the new Home reads them.
- [x] The Tutor's layer, Phase 2 (2026-12-15). It had no stylesheet of its own: out went
      `aurora/screens/Tutor.tsx`, the six components only it rendered (`TutorLanding`,
      `ChatField`, `FollowupChip`, `Composer`, `ChatThread`, `MessageBubble` in
      `aurora/components/`), the Tutor's 300-odd lines in `aurora.css` (the `.aurora-chat` scope,
      the composer, the greeting landing, the immersive `/chat` shell) and its rules in
      `motion.css` (bubble pop, composer entrance, the three-dot bounce). The Tutor is
      `components/tutor/` and `styles/tutor.css` now. `tutorSessions.ts`, `tutorSessionEnd.ts`,
      `tutorGreeting.ts`, `tutorImages.ts` and `autogrow.ts` stay: the new Tutor or the OSCE
      station reads them.
- [x] The Forge check-in, Phase 5 (2026-12-15): `aurora/screens/CheckIn.tsx` and its 166 lines
      in `aurora.css` (the `.aurora-checkin*` rules, the fire palette, the `aurora-cf-*`
      keyframes and the co-brand placement). The check-in is `components/checkin/` and
      `styles/checkin.css` now. `CoBrand`, `ApiErrorNotice` and `fx/confetti` stay: Flashcards,
      the Cases, the Studio, the League and the reward banner still use them.
- [ ] `aurora/aurora.css` (about 3,500 lines after Phase 5): Flashcards, Cases, OSCE station, shell; split as each migrates
- [ ] `aurora/leaderboard.css` (2,268 lines): League, Phase 6
- [ ] `aurora/studio.css` (350), `aurora/eyecon.css` (14), `aurora/brand-mascot.css` (60): Studio, Phase 7
- [ ] `aurora/tour/tour.css` (51): onboarding, Phase 7
- [ ] `styles/eyebot.css` (1,304 lines, ~83% dead): login, Phase 7
- [ ] `aurora/console/console.css` (435): staff console, Phase 8
- [ ] `aurora/motion.css` (113), `fx/fx.css` (110): when the last Reveal/fx consumer is gone
- [ ] `aurora/breakpoints.css` (45, documentation only)

## Freed by Phase 1 (Home), not deleted yet
- [ ] `aurora/brand-mascot.css` `.eyecon-logo*` rules (its only consumer, `EyeconLogo.tsx`, is gone;
      `.brand-splash` in the same file is still the loading screen of every unmigrated route)
- [ ] `aurora/lib/hoverPause.ts` is down to one consumer (the flashcards fan); it goes in Phase 3
- [ ] `public/media/loops/greeting-crew.mp4` + `.jpg`: Home no longer plays the picnic loop
- [ ] `aurora/AppShell.tsx` Atlas Rail branch, `AtlasRail`, `BrandSplash`: when the last screen joins
      `components/game/screens.ts`

## Freed by Phase 2 (Tutor), not deleted yet
- [ ] `public/media/loops/tutor-mascot.mp4`: the old landing's mascot loop; nothing plays it now
- [ ] `tools/media/generate_tutor_mascot.py`, `tools/media/tutor_mascot.py`: the scripts that made it
- [ ] `aurora/AppShell.tsx` `immersive` branch is down to `/flashcards`; it goes in Phase 3

## Already replaced in Phase 0
- [x] `public/manifest.json`: "EyeQ" + gold `#8C6D3F` + forced portrait → EyeBot, paper canvas, PNG icons
- [x] `themeColor` `#EEF0F8` → `#fdfaf6` (`--ct-paper`)
- [x] SVG-only app icons → PNG 192/512, maskable 512 and apple-touch 180 (`frontend/scripts/render-brand-assets.mjs`)
