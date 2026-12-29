# Competition roadmap: lanes

The work left before the competition, cut into lanes that one person (with their own coding
agent) can take without stepping on anyone else. Rules for working here: `AGENTS.md`. Setup:
`CONTRIBUTING.md`. Everything ships to the `competition` branch through pull requests; `main`
stays the live app.

## The world map

`competition` is a complete revamp, not a reskin: every screen is being rebuilt as its own
place in Iris's world, and none of them should look like the screen it replaces on `main`.
On 2026-12-15 I settled the map below: one place per screen, built in three waves, and no
code for a screen until I have approved its mock. Rewritten that day against `competition`
at `86b8686`, when Home, the Tutor and the first version of the voice consult were built.

**Who can take what, today:**

- **Built screens** (Home, the Tutor, the voice consult) are locked: refine within their
  lock and name the criterion you change.
- **Wave 1 (Flashcards, Patients, Check-in) is mine right now.** Do not code those screens or
  edit their files, even for a small fix: tell me in an issue or in your pull request.
- **Waves 2 and 3** are planned by me. If you want one, propose a mock first in a pull
  request (step 1 of "How every screen lane runs"). No product code until I say yes to the
  mock.
- **Lanes G and T are open.** To take one, put your name in its Owner cell in a one-line pull
  request (or ask me to), then branch from `competition`. One owner per lane. If you want only
  part of a lane, say which part in that pull request so the rest stays open.

## The lanes at a glance

| Lane | Screen | Old screen on `main` | New place on `competition` | Wave | Owner | Status |
|---|---|---|---|---|---|---|
| | Home | Dashboard | Iris's room: the lobby with the quest board | | Caleb | **Built** (locked, Phase 1) |
| | Tutor | Chat page | Iris's classroom: the chalkboard is the conversation | | Caleb | **Built** (locked, Phase 2) |
| V | Voice consult: consult, handover, score | The typed station | The consult room: talk, or type | | Caleb | **Built** as a first draft; the follow-ups are mine |
| F | Flashcards | Light arcade with a coverflow deck picker | Game-show stage: curtains, spotlight, combo | 1 | Caleb | **Wave 1, in design with me** (mock ready) |
| P | Patient list, and retiring the typed station | Eye diagram and timeline list; three-panel typed station | Clinic waiting room: patients wait with queue numbers and you call one in. The typed station retires: typing becomes a mode inside the consult room | 1 | Caleb | **Wave 1, in design with me** |
| C | Daily check-in | Dark "Forge" flame | MRT gate: answer to tap through; the streak is stations on a train line | 1 | Caleb | **Wave 1, in design with me** |
| L | The League | Podium and rows | Starlane Duel: you against the student just ahead, every ship in its lane, the warp line is promotion | 2 | Caleb | **Built** (locked, Phase 6) |
| S1 | Eyecon Studio | Tile grid | Iris's wardrobe: a mirror and hanging outfits | 2 | | Planned: propose a mock first |
| S2 | Sign-in and first-run tour | Iris photo and a form | The tour is a phoropter: Iris drops in a lens and each mode comes into focus | 2 | Caleb | **Tour and password card built** (locked, 2026-12-29); sign-in stays as it is |
| A | Staff console | Basic admin | Staff room: calm, data first, in the craft system | 3 | | Planned: propose a mock first |
| E | 404, error and empty states | Plain pages | Iris lost in the corridors, "After hours": a dark clinic corridor where the door tells the truth | 3 | Caleb | **Built** (2026-12-28, look still open to my changes) |
| | Cleanup | | Delete the legacy code the lanes freed on `competition`; a full harness sweep | 3 | Caleb | Planned (mine) |
| G | Grounded sources in the Tutor | | Inside Iris's classroom, within the Tutor lock | | | **Open** |
| T | Adaptive tutor: next activity, revision, readiness | | Home's quest board, within the Home lock | | | **Open** (flashcard hints wait for F) |

## Files nobody owns: the shared registries

These files are touched by many lanes. Nobody owns them. Change only the one line or entry
your lane needs, never reformat or reorder, and **rebase onto `competition` right before your
pull request** so two lanes' entries merge cleanly.

| File | What a lane adds |
|---|---|
| `frontend/src/components/game/screens.ts` | its route in `GAME_SCREENS` (scene + screen name) |
| `frontend/src/components/game/Scene.tsx` | its scene name in `SceneName` (the art rule goes in the lane's own stylesheet or `game.css` below) |
| `frontend/src/styles/index.css` | one `@import` for the screen's stylesheet |
| `frontend/tests/craft_gate_assert.mjs` | its route in `CRAFT_ROUTES`, and `CRAFT_STATES` entries for states not in the DOM at load |
| `frontend/tests/_craft_sources.mjs` | its folders and stylesheet in `CRAFT_SOURCES` |
| `docs/design-locks.md` | its own section only (the new lock replaces the screen's old one) |
| `docs/notes/crafted-toy-deletion-list.md` | ticks for the legacy files the lane freed or deleted |
| `frontend/src/aurora/AppShell.tsx` | only to remove the lane's own legacy branch (Flashcards removes the `immersive` one) |
| `frontend/src/aurora/aurora.css`, `frontend/src/aurora/motion.css` | only deleting the lane's own legacy rules once nothing uses them |
| `frontend/src/styles/game.css` | the shell's material; add a scene art rule, change nothing else without asking me |
| `tools/api/server.py` | one line to register a new router |
| `tools/db/migrations/` | a new numbered file; never edit an existing one, never apply it |
| Cross-route harnesses (`aurora_assert`, `mobile_audit`, `mobile_nav_assert`, `fixed_overlay_assert`, `font_fallback_assert` and the other `.mjs` files no lane lists) | only the expectations for your own route |

The game shell (`frontend/src/components/game/`), the craft components
(`frontend/src/components/craft/`), the tokens (`frontend/src/styles/tokens.crafted.css`) and
the shared mocks (`frontend/tests/_mocks.mjs`, `_viewports.mjs`, `_layout.mjs`), the effects
in `frontend/src/fx/` and the reward banner (`frontend/src/aurora/rewards/`) are the
foundation: use them, and if one needs a change, propose it in its own small pull request
first so every lane gets it at once.

## How every screen lane runs

The redesign brief is the same for each screen; only the screen changes.

1. **Mock and lock first, no product code.** Read the foundation lock and the "Full arcade"
   amendment at the top of `docs/design-locks.md`, then the screen's current lock. Make a
   static HTML/CSS mock (do not commit it) and screenshot it at 1440x900 (laptop) and 390x844
   (phone). Write the new lock in `docs/design-locks.md`, marked PROPOSED: the job of the
   screen, the one primary action, what is kept, what changes, acceptance criteria. Open a
   pull request with only that lock section and the screenshots in its description, and wait
   for my yes. If I turn the mock down, revise the mock, not code.
2. **The distinctness rule.** The new screen must differ from its old version on `main` AND
   from every other new screen on `competition` (built and planned, in the table above) in
   place, layout and dominant colour. The mock shows both: the old screen beside the new one,
   and one line saying why it is not like Home, the Tutor or any other new screen. To see the
   old screen, run its harness on a checkout of `main`; the README's screenshots are also of
   `main`. I have already turned down a Tutor mock for being too close to Home, and a Home mock
   as "too boring".
3. **Art.** No new generated image without my approval of a listed batch (count, prompts,
   size); code-drawn art is the default. Iris stays exactly as
   `frontend/public/brand/iris.png`.
4. **Migrate into the shell.** Add the route to `GAME_SCREENS`, add a scene, keep backend
   contracts unchanged unless the lock says otherwise.
5. **Gate.** Add the route to the craft gate and the files to `CRAFT_SOURCES`. Phone
   (390x844, coarse pointer), phone sideways (also 740x360 and 667x375), tablet and laptop
   (1440x900). 24 fps at 4x CPU throttle with every loop running. Update or replace the
   screen's harnesses so they test the new screen.
6. **Delete what you freed** and tick it in the deletion list.

Done for a screen lane: the lock is merged, the screen runs in the game shell on all four
viewports, the craft gate and the screen's harnesses are green in CI on the pull request, and
the legacy files it freed are gone.

## Home and the Tutor (built)

Home is Iris's room (its lock: "Game lobby", Phase 1) and the Tutor is Iris's classroom (its
lock: "Iris's classroom", Phase 2), both in `docs/design-locks.md`. New features on them go
through lane T (Home's quest board) and lane G (the Tutor), within those locks.

## Lane V: voice virtual patient (built; the follow-ups are mine)

Owner: Caleb. The first version is on `competition`: the consult room at `/cases/<id>/talk`,
opened from the patient list with the Type/Talk switch. Its lock is "Patients, the voice
consult" in `docs/design-locks.md`. **Do not edit its files**; the follow-ups still change
them, and wave 1 moves typing into this room when the typed station retires.

- **Owns:** `frontend/src/components/patients/`, `frontend/src/lib/speech.ts`,
  `frontend/src/styles/patients.css`, `frontend/src/app/(shell)/cases/[caseId]/talk/` and the
  `voice_consult_*` harnesses.
- **What it does:** the student takes the history out loud from a patient drawn in code, who
  answers in a voice; the student can cut in; END leads to the same handover form and the
  same 40/30/30 debrief as the typed station. Speech is the browser's own recognition and
  synthesis behind `speech.ts`, so it costs nothing to run and a cloud voice can replace
  either half later. No backend file changed: the consult posts to the typed station's
  routes and shares its libs in `frontend/src/aurora/lib/`.
- **Still to do (mine):** a trial on a real microphone and a real phone, because so far it has
  only run against a scripted speech layer and mocked replies; and the pre-rendered
  expression clips for the patient (one reel per patient, scrubbed to the state it needs),
  which wait on a generation batch I have not approved yet.

## Lane F: Flashcards, the game-show stage (built)

Owner: Caleb. Landed on `competition` on 2026-12-16; its lock is "Flashcards, the game-show
stage" in `docs/design-locks.md`, with an as-built section. New work on this screen goes
through that lock.

- **Files:** `frontend/src/components/flashcards/` (the round reducer `round.ts`, the scoring
  `rules.ts`, `taunts.ts`, the deck pick, the round and the curtain call),
  `frontend/src/styles/flashcards.css`, `frontend/src/app/(shell)/flashcards/`,
  `frontend/src/hooks/useFlashcards.ts`, `frontend/src/aurora/lib/deckLadder.ts`,
  `forfeitGuard.ts`, `frontend/public/media/flashcards/`, and the `flashcards_*` harnesses
  with `_flash_fixtures.mjs` and `_flash_shot.mjs`.
- **The place:** Iris's game-show stage: curtains shut for the deck pick, START pulls them,
  a cream board in a gold frame, four blue answer keys, the combo sign and its pot, an
  audience that hops and ducks, and a curtain call. The MCQ scoring, the deck ladder, the
  forfeit and the save payload are unchanged.
- **Done:** the screen lane checklist above; the old screen, the coverflow, `hoverPause.ts`
  and the `immersive` branch of `AppShell.tsx` are gone.

## Lane P: Patients, the clinic waiting room (wave 1, mine)

Owner: Caleb. **Do not edit these files.**

- **Files:** the typed station and the patient list: `frontend/src/aurora/screens/Cases.tsx`,
  `frontend/src/aurora/screens/CaseSession.tsx`, `frontend/src/app/(shell)/cases/` (except
  `[caseId]/talk/`, which is lane V's), `frontend/src/aurora/components/PatientChat.tsx`,
  `StationBriefing.tsx`, `StationChecklist.tsx`, `CaseCard.tsx`, `RotateGate.tsx`,
  `SkipStepButton.tsx`, the `station*`, `case*` and `streamMessages` libs in `frontend/src/aurora/lib/`,
  `tools/api/routers/cases.py`, `tools/cases/`, `tools/patients/`, `cases/`, and the
  `station_*`, `case*`, `osce_*` and `rotate_gate_*` harnesses plus `tests/cases/`, `tests/patients/`.
- **The place:** the patient list becomes a clinic waiting room where patients wait with
  queue numbers and the student calls one in. The typed OSCE station retires on
  `competition`: typing becomes a mode inside the consult room (lane V).
- **Exists today:** the student types to a Gemini-played patient built from 155 case files
  in `cases/`; the OSCE station grades 40/30/30 against checklist steps stored in Supabase;
  the debrief names a safety check and coaching points. The station runs keyless in tests.
- **Shared with the voice consult:** the libs above also drive lane V's consult, and both
  stations share one resume snapshot and one forfeit ledger per case, so a change to one of
  those libs changes both; the `voice_consult_*` harnesses must stay green.
- **One rule to keep:** Talk mode opens the consult with a full page load, on purpose. The
  app refuses the microphone everywhere except the talk route, and a browser fixes that
  policy when the document loads (`docs/SECURITY.md`). A client-side link into the consult
  would leave the microphone silently closed.

## Lane C: daily check-in, the MRT gate (wave 1, mine)

Owner: Caleb. **Do not edit these files.**

- **Files:** `frontend/src/aurora/screens/CheckIn.tsx`, `frontend/src/app/(auth)/checkin/`,
  `frontend/src/screens/CheckInGuard.tsx`, a new `frontend/src/components/checkin/` and
  `frontend/src/styles/checkin.css`.
- **The place:** an MRT gate: the student answers to tap through, and the streak is stations
  on a train line.
- **Watch:** check-in is shown once a day and has an order with first login (password,
  tour, Studio, check-in). Any change to when it shows needs a test for the repeat case.

## Lane L: the League, the sports-day track (wave 2, planned)

- **Owns:** `frontend/src/aurora/screens/Leaderboard.tsx`, `frontend/src/aurora/leaderboard/`,
  `frontend/src/aurora/leaderboard.css`, `frontend/src/aurora/components/leaderboard/`,
  `frontend/src/app/(shell)/leaderboard/`, `frontend/src/hooks/useLeaderboard.ts`, the
  `league_*` harnesses, a new `frontend/src/components/league/` and `styles/league.css`.
- **The place:** a sports-day track: runners in lanes, and the finish line is the promotion
  zone.
- **Brief:** the League's current lock is the fifth pass ("STRUCK"); read all five passes
  before writing the new one, because each records why the previous one failed. Weekly
  reset on Monday (Singapore time) and the tier ladder mechanics stay; backend unchanged.

## Lane S: the Studio and the front door (wave 2, planned)

Two places, so two lanes: S1 (Studio) and S2 (sign-in and the first-run tour).

- **Owns:** `frontend/src/aurora/screens/EyeconStudio.tsx`, `frontend/src/aurora/studio.css`,
  `frontend/src/aurora/eyecon.css`, `frontend/src/aurora/avatar/`, `frontend/src/app/(shell)/studio/`,
  `frontend/src/hooks/useAvatar.ts` (S1); `frontend/src/components/tour/`, `frontend/src/styles/tour.css`,
  `password.css`, `frontend/src/screens/OnboardingScreen.tsx`, `onboarding.ts`, `EyeHero.tsx`, `ChangePasswordModal.tsx`, `frontend/src/app/(auth)/page.tsx`
  (S2); the `eyecon_*` harnesses (S1) and the `tour_*`, `onboarding_*` and `display_name_*`
  harnesses (S2).
- **The places:** S1, Iris's wardrobe, with a mirror and hanging outfits. S2, Iris's front
  door: the student knocks and Iris peeks through the peephole.
- **Brief:** the Studio is a fixed preset library (about 103 tiles, no regeneration). Studio
  still pins the old Manrope font: removing that is part of S1. First-login order (password,
  tour, Studio, check-in) and show-once rules stay. **Built, 2026-12-29:** the first-login tour
  ("Bring it into focus") and the password card. Sign-in itself keeps its look.

## Lane A: staff console, the staff room (wave 3, planned)

- **Owns:** `frontend/src/app/(console)/`, `frontend/src/aurora/console/`,
  `frontend/src/aurora/screens/Admin*.tsx`, `frontend/src/aurora/components/admin/`,
  `frontend/src/aurora/components/charts/`, `frontend/src/screens/AdminGuard.tsx`,
  `adminShared.tsx`, `frontend/src/hooks/useAdmin.ts`, `frontend/src/hooks/useProgress.ts`,
  `console_assert.mjs` and the console `*_logic.mjs` harnesses.
- **The place:** a staff room: same brand, calm, no game decoration or hype copy, data first,
  laptop first, a full layout redesign in the craft system. It does not join the game shell.

## Lane E: 404, error and empty states, Iris lost in the corridors (wave 3, built)

- **Owns:** `frontend/src/components/lost/`, `frontend/src/styles/lost.css`,
  `frontend/src/app/not-found.tsx`, `global-error.tsx`, the `error.tsx` of each route group,
  `frontend/src/app/(lost)/`, `frontend/src/screens/ErrorBoundary.tsx`,
  `frontend/src/aurora/components/ApiErrorNotice.tsx`, `frontend/src/aurora/lib/apiError.ts`,
  `lost_logic.mjs`, `lost_assert.mjs`.
- **The place:** the clinic after closing: one dark corridor, one lamp, a door for every place.
- **Brief:** when a screen lane needs a failed or empty state, it adds a note to `NOTES` in
  `lostModel.ts` and shows it in a `DoorCard` (the screen's main read, with Iris) or a `DoorSlip`
  (one part of a screen she already stands in); it does not draw its own.
- **Watch:** an API error must say so and offer a reload, never fail silently (a past bug
  showed 0 XP with no message).

## Lane G: grounded sources (open)

The plan: every Tutor answer names the SNEC document, section and page it came from, and
highlights the passage.

- **Owns:** `tools/api/routers/chat.py`, the Tutor prompt (`_TUTOR_BASE` and `tutor_system`
  in `tools/api/shared.py`; nobody else edits those two), a new `tools/kb_sources/` module,
  `frontend/src/components/tutor/`, `frontend/src/styles/tutor.css`,
  `frontend/src/aurora/lib/parseReply.ts`, `tutorSessions.ts`, the
  `tutor_*` harnesses, `tests/test_tutor_scaffolding.py` and new tests for this lane.
- **Exists today:**
  - The Tutor does not search anything at question time (`chat.py` says so: retrieval was
    removed for speed). It sends one curated Markdown knowledge base,
    `workflows/ophthalmology_kb.md` (about 23 KB, 58 headings), inside every prompt, and the
    prompt tells the model to stay grounded in it and never invent clinical facts. That is
    an instruction, not a guarantee: nothing checks an answer against the text.
  - The file names one source at its top (the OA/OT programme's Module 1) and has section
    headings but **no page numbers**.
  - An offline ingestion pipeline (`tools/kb/`: PDF and Word extraction, chunking,
    embedding into Supabase pgvector) stores chunks with a document title and an
    approximate page, and `tools/kb/search.py` has a `format_context` that groups chunks by
    title for citation. Nothing calls it at question time.
  - Replies stream as plain text; the frontend has no notion of a source.
- **New:**
  1. Section-level citations from the file the Tutor already uses: give each heading a
     stable id at load time (derived from the heading, so the file itself is not edited),
     have the Tutor mark which sections an answer used, and turn those marks into source
     chips that open the section with the passage highlighted.
  2. A check that every mark names a real section, and a test that a reply with no mark
     still renders.
  3. Page numbers come later: they need a section-to-page map from the source documents,
     which are not in this public repo. I will supply the map; build so it slots in.
- **Constraints:** `workflows/` is mine: do not edit the knowledge base file. The persona
  and knowledge base form a cached prompt prefix (`chat.py`); changing it changes the cache,
  so keep the citation rule in the static part. Any live Gemini run to tune the citation
  format is my call and my key: build it against `MOCK_MODE` and the mocked `/api/chat`.
  The Tutor screen is locked (Phase 2, "Iris's classroom"): add the chips within that lock
  and name the criterion you touch.
- **Done:** a mocked reply with section marks shows chips that open the right highlighted
  passage on phone and laptop; unknown marks are dropped, not shown; pytest covers parsing
  and the prompt rule; Tutor harnesses and the craft gate stay green.

## Lane T: adaptive tutor (open)

The plan: find each learner's weak topics, pick their next flashcards or cases, space out
revision, give hints before answers and show an exam-readiness score.

- **Owns:** a new `tools/adaptive/` module and `tools/api/routers/adaptive.py` (registered
  in `server.py` with one line), `tools/flashcards/sm2.py`, `tools/profile/`,
  `tools/gamification/quests.py`, `tools/api/routers/home.py`, the flashcard-serving and
  study-suggestion endpoints in `tools/api/routers/student.py` (the whole file is this
  lane's; no screen lane changes backend contracts), `frontend/src/components/home/`,
  `frontend/src/styles/home-lobby.css`, `frontend/src/hooks/useHome.ts`, the `home_*`
  harnesses, `tests/flashcards/`, `tests/profile/`, `tests/gamification/`.
- **Exists today:**
  - Spaced repetition: SM-2 (`tools/flashcards/sm2.py`) schedules each answered card;
    `/api/flashcards/generate` serves due cards first in mixed and review modes.
  - Weak topics: each answer updates a per-topic retention score; topics under 0.65 become
    `weak_topics` (`tools/profile/update_profile.py`). They hold two kinds of topic name,
    flashcard topics and raw case topics, and are filtered by role before use.
  - Home's daily quests are built from `weak_topics` (`tools/gamification/quests.py`).
  - `/api/study-suggestion` asks Gemini for a one-line study tip from the weak topics.
    No screen calls it.
  - Hints before answers already exist in the Tutor: it opens with a "think first" nudge,
    never in the same message as the answer, at most two nudges (one for a beginner, by
    session count). Flashcards show an explanation after the answer, no hint before it.
  - Staff analytics (`tools/supervisor/`: mastery, risk model, topic crosswalk) already
    score topics and students for trainers.
- **New:**
  1. One deterministic "next best activity" picker across flashcards and cases from weak
     topics, due cards and case history, with tests. Today nothing recommends a case.
  2. Surfacing it where students act: the Home quest board (Phase 1 lock applies).
  3. An exam-readiness score: none exists. The AI trainer brief is deliberately barred from
     giving any readiness figure (`tools/supervisor/insight_context.py`), so this must be a
     plain, explainable formula, not model output. Write the formula and what it is built
     from into the pull request for me to agree before it shows on any screen.
  4. Hints before answers in Flashcards: the hint content and data go here; the card UI
     waits for lane F (Flashcards redesign) to land, then goes in with its owner.
- **Watch:** retention scores are fractions (0 to 1) everywhere; weak topics must be
  role-scoped before use; the points multiplier is applied once in `update_profile`. Home
  has a known idle cost (about 30 main-thread frames in 1.5 s with nothing moving, from
  looping CSS animations); whoever holds this lane owns that fix too.
- **Done:** the picker and readiness formula are pure, tested functions; the endpoint is
  rate-limited and keyed on the JWT; Home shows the next activity on all four viewports with
  the Home harnesses and craft gate green.

## Not lanes (mine only)

- The wave 1 screens (Flashcards, Patients, Check-in) and the wave 3 cleanup.
- Deploying `competition`: a second Render service and its settings.
- Any paid generation: images, video (the patient's expression video included), speech, or
  a live model run. List the batch in your pull request and I decide.
- Applying database migrations to the live database.
- Changes to `workflows/`, `main`, repository settings and secrets.
