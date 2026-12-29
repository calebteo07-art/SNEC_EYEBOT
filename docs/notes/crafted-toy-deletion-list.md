# Crafted toy: what to delete as screens migrate

The Crafted toy foundation (`docs/design-locks.md`, 2026-12-14) landed beside the old
layers so no live screen changed. Each item below goes once its last consumer has migrated.
Tick it off in the commit that deletes it, and say which screen freed it.

Line counts as of 2026-12-14 (frontend/src).

## Delete now: no live consumer
- [x] `Playfair_Display` in `app/layout.tsx` (6 font files; every consumer is a dead selector in `aurora.css`).
      Gone 2026-12-22 on `solo`, when the faces became files in `src/fonts`: its dead selectors went on the same day.
- [x] `Bungee` in `app/layout.tsx` (0 consumers of `--font-arcade`). Gone 2026-12-22 on `solo`, same commit.
- [ ] `components/ui/button.tsx` (67 lines, orphaned shadcn button; `craft/Button` replaces it)
- [ ] `index.css` `@theme inline` font aliases pointing at `--font-dm-sans`, `--font-jetbrains`,
      `--font-instrument` (none exist; the same trap shipped Times New Roman once)

## Token layers (go when the last legacy screen migrates)
- [ ] `aurora/tokens.css` (76 lines; Phase 3 took the four `--flash-*` surfaces): `--ink`, `--paper`, `--surface-*`, `--radius*`, `--dur-*`, `--ease-*`
- [ ] `styles/index.css` `:root` + `@theme inline` colour/radius blocks (176 lines in the file)
- [ ] `styles/gemini-gradients.css` (372 lines, ~77% dead, 131 `!important`)
- [ ] `styles/fonts.css` (46 lines, relic of the PHOTOPIC type stack)
- [ ] Then drop the `--ct-` prefix from `styles/tokens.crafted.css` in one rename commit

## Fonts (go with the screens that use them)
- [ ] `Inter` (`--font-sans-src`): app-wide body until every screen migrates
- [ ] JetBrains Mono (`--font-mono-src`): 53 `var(--font-mono)` refs in aurora/eyebot CSS (the console's went in Phase 8)
- [ ] `Outfit` (`--font-outfit`): login only (Phase 7)
- [x] `Bricolage_Grotesque` (`--font-bricolage-src`): went with the Studio (Phase 7,
      2026-12-17), its last user. Home stopped using it in Phase 1 and the League in Phase 6.
- [x] `Manrope` (`--font-manrope-src`): went with `aurora/studio.css` when the Studio moved to
      Player Select (2026-12-17). The Tutor had stopped using it in Phase 2.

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
      `styles/checkin.css` now. `ApiErrorNotice` and `fx/confetti` stay: the Studio, the League
      and the reward banner still use them.
- [x] Flashcards' layer, Phase 3 (2026-12-16): out went `aurora/screens/Flashcards.tsx`
      (421 lines), the 17 files in `aurora/components/flashcards/` (the coverflow, the topic
      intro, the study stage, the payoff, the results and their hooks), `aurora/lib/hoverPause.ts`
      with its two harnesses (`hover_pause_assert.mjs`, `hoverPause_logic.mjs`) and the harness
      runner's `hover` mode, `components/ui/liquid-loader.tsx` (its only user was the old deck
      loader, its colours were the old screen's), about 1,000 lines of `aurora.css` (every
      `.fan-*`, `.flash-*`, `.liq*` rule, their keyframes and `@property` registrations), the
      four `--flash-*` tokens and `AppShell`'s `immersive` branch. The scoring rules and the
      taunts moved untouched to `components/flashcards/rules.ts` and `taunts.ts`. Flashcards is
      `components/flashcards/` and `styles/flashcards.css` now.
- [x] The patient list and the typed OSCE station, Patients (2026-12-15). Out went
      `aurora/screens/Cases.tsx`, `CaseCard` and `AtlasMap` (its plate image stays: the waiting
      room's eye chart is that plate); the typed
      station (`aurora/screens/CaseSession.tsx`, `PatientChat`, `StationBriefing`,
      `StationChecklist`, `EyeBotPanel`, `ActionPalette`, `SkipStepButton`, `RotateGate`,
      `HelpButton`, `lib/stationHelp.ts` and its test, `app/(shell)/cases/[caseId]/page.tsx` and
      its layout, its plate photo); about 1,150 lines of the list's and the station's rules in
      `aurora.css`; the four station harnesses; and the old Type/Talk switch in `patients.css`.
      The list is `components/waiting/` and `styles/waiting.css`; typing is a mode of the
      consult room; `/cases/<id>` redirects there. `stationGate`, `streamMessages`,
      `stationTurn`, `dualStep`, `stationTimer`, `submitError`, `sessionExport`, `scoreBuckets`,
      `stationResume`, `forfeitGuard`, `leaveGuard` and `caseFilter` stay: the room reads them.
- [ ] `aurora/aurora.css` (1,354 lines after Phases 3 and 5 and Patients): the shell; split as each migrates
- [x] `aurora/leaderboard.css` (2,268 lines): the League, Phase 6 (2026-12-17). With it went
      `aurora/screens/Leaderboard.tsx`, the eight components in `aurora/components/leaderboard/`
      (the podium, the rows, the tier band, the tier road, the you-bar, the row and rules sheets,
      the Monday result card), `aurora/leaderboard/league.ts` and the `_league_shot.mjs` shot
      script. The rules it kept moved to `components/league/league.ts`. The League is
      `components/league/` and `styles/league.css` now. `hooks/useLeaderboard.ts`,
      `aurora/lib/tiers.ts` and the `brand/tiers/` art stay: the nav, Home and the waiting room read them.
- [x] `aurora/studio.css` (350): the Studio, Phase 7 (2026-12-17, Player Select; `styles/studio.css`
      now). With it went `aurora/screens/EyeconStudio.tsx` and the `(shell)/studio` route: the
      Studio lives in `(auth)/studio`, outside the shell, like the check-in.
- [ ] `aurora/eyecon.css` (14): NOT the Studio's. It lays out `<Eyecon>`'s composite, which the
      Studio still draws for a pre-preset look; it goes when the composite does.
- [x] `aurora/brand-mascot.css` (60): NOT the Studio's. `BrandSplash` uses it; it goes with that.
      Gone 2026-12-29 on `solo`, with `BrandSplash` and the old shell.
- [x] `aurora/tour/tour.css` (51): the first-login tour (2026-12-29, "Bring it into focus";
      `components/tour/` and `styles/tour.css` now). The whole `aurora/tour/` folder went with it.
- [ ] `styles/eyebot.css` (1,304 lines, ~83% dead): login, Phase 7
- [x] `aurora/console/console.css` (435): staff console, Phase 8. Gone with the staff room.
- [ ] `aurora/motion.css` (113), `fx/fx.css` (110): when the last Reveal/fx consumer is gone.
      `motion.css` and `fx/Reveal.tsx` went 2026-12-29 on `solo`: the old shell's page-enter was
      their last user. `fx/fx.css` stays: the focus ring, the sign-in's stage and the global reduced-motion rule.
- [ ] `aurora/breakpoints.css` (45, documentation only)

## Freed by Phase 1 (Home), not deleted yet
- [x] `aurora/brand-mascot.css` `.eyecon-logo*` rules (its only consumer, `EyeconLogo.tsx`, is gone;
      `.brand-splash` in the same file is still the loading screen of every unmigrated route)
- [x] `aurora/lib/hoverPause.ts` is down to one consumer (the flashcards fan); it goes in Phase 3. Gone in Phase 3.
- [ ] `public/media/loops/greeting-crew.mp4` + `.jpg`: Home no longer plays the picnic loop
- [x] `aurora/AppShell.tsx` Atlas Rail branch, `AtlasRail`, `BrandSplash`: when the last screen joins
      `components/game/screens.ts`. **Now unreachable** (2026-12-17): the Studio was the rail's
      last route and left the shell for `(auth)/studio`, so every `(shell)` route is a game
      screen and none renders the rail or the light splash. `aurora_assert.mjs` no longer drives
      them. They go in one sweep with `aurora/brand-mascot.css` and the rail rules in `aurora.css`.
      Gone 2026-12-29 on `solo`, with `aurora/rail.css` (where the rail's rules had moved),
      `Wordmark` in `Logo.tsx` and the palette's `crafted` switch. `tests/route_styles_logic.mjs`
      part 5 fails if any of it comes back.

## Freed by Phase 2 (Tutor), not deleted yet
- [ ] `public/media/loops/tutor-mascot.mp4`: the old landing's mascot loop; nothing plays it now
- [ ] `tools/media/generate_tutor_mascot.py`, `tools/media/tutor_mascot.py`: the scripts that made it
- [x] `aurora/AppShell.tsx` `immersive` branch is down to `/flashcards`; it goes in Phase 3. Gone in Phase 3.

## Freed by Phases 3 and 5 (Flashcards, the check-in), not deleted yet
- [ ] `aurora/components/CoBrand.tsx` and the `.aurora-cobrand*` rules in `aurora.css`: the
      rail-less lockup. Flashcards and the check-in were its last two screens; both are in the
      game shell now, whose lockup is in the profile sheet.

## Freed by Patients, not deleted yet
- [ ] `aurora/media.ts` `PLATE.flashScene` (`flashcards-scene.png`) has no consumer; it was an
      orphan before Patients, so it goes with the Flashcards lane's own sweep

## Freed by Phase 8 (the staff room), not deleted yet
- [x] `aurora/console/*` (shell, panels, tables, Overview, TopicDetail, discipline context) and
      `aurora/screens/Admin{Roster,StudentDetail,Provisioning,Audit}.tsx`,
      `aurora/components/admin/DivergingBar.tsx`: gone with the staff room.
- [x] `aurora/components/charts/{TrendChart,BarSeries}.tsx` and their `.aurora-bar*`,
      `.aurora-unavail` and `.aurora-trend` rules: gone. `BarRow` and `Series` moved into
      `cohortAnalyticsView` and `performanceTrendView`; `chartGeometry.ts` stays (`charts_logic.mjs`).
- [ ] `aurora.css`'s `.console-dark` scope: no element carries the class since the old console
      went, so every rule in it is dead.
- [ ] `masteryView.ts` `deltaPct`: it sized DivergingBar; the folder states the delta in words.

## Already replaced in Phase 0
- [x] `public/manifest.json`: "EyeQ" + gold `#8C6D3F` + forced portrait → EyeBot, paper canvas, PNG icons
- [x] `themeColor` `#EEF0F8` → `#fdfaf6` (`--ct-paper`)
- [x] SVG-only app icons → PNG 192/512, maskable 512 and apple-touch 180 (`frontend/scripts/render-brand-assets.mjs`)
