# Competition roadmap: lanes

The work left before the competition, cut into lanes that one person (with their own coding
agent) can take without stepping on anyone else. Rules for working here: `AGENTS.md`. Setup:
`CONTRIBUTING.md`. Everything ships to the `competition` branch through pull requests; `main`
stays the live app.

**To take a lane:** put your name in its Owner cell in a one-line pull request (or ask me to),
then branch from `competition`. One owner per lane. If you want only part of a lane, say which
part in that pull request so the rest stays open.

Written 2026-12-15 and brought up to date the same day, against `competition` at `d6f7aff`.
Phases 0 (foundation), 1 (Home) and 2 (Tutor) are done, and the first version of the voice
consult (lane V) has landed.

## The lanes at a glance

| Lane | What | Owner | Status | Depends on |
|---|---|---|---|---|
| V | Voice virtual patient | Caleb | **Landed**; the follow-ups are mine | none |
| F | Flashcards redesign (Phase 3) | Caleb | **Taken** | none |
| P | Patients redesign: OSCE station + Cases (Phase 4) | | Open | none (V has landed) |
| C | Daily check-in redesign (Phase 5) | | Open | none |
| L | The League redesign (Phase 6) | | Open | none |
| S | Studio, first-run onboarding, login (Phase 7) | | Open | none |
| A | Staff console redesign (Phase 8) | | Open | none (see note) |
| E | 404, error and empty states (Phase 9) | | Open | none |
| G | Grounded sources in the Tutor | | Open | none |
| T | Adaptive tutor: next activity, revision, readiness | | Open | F for flashcard hints only |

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

## How every screen lane runs (Phases 3 to 9)

The redesign brief is the same for each screen; only the screen changes.

1. **Lock first.** Read the foundation lock and the "Full arcade" amendment at the top of
   `docs/design-locks.md`, then the screen's current lock. Write the new lock (job of the
   screen, the one primary action, what is kept, what changes, acceptance criteria) and get
   my yes before code. Every student screen is its own place, not a reskin of Home: I turned
   down a Tutor mock for being too close to Home.
2. **Mock, then build.** Send me a mock or early screenshot. No new generated image without
   my approval of a listed batch (count, prompts, size); code-drawn art is the default.
   Iris stays exactly as `frontend/public/brand/iris.png`.
3. **Migrate into the shell.** Add the route to `GAME_SCREENS`, add a scene, keep backend
   contracts unchanged unless the lock says otherwise.
4. **Gate.** Add the route to the craft gate and the files to `CRAFT_SOURCES`. Phone
   (390x844, coarse pointer), phone sideways (also 740x360 and 667x375), tablet and laptop
   (1440x900). 24 fps at 4x CPU throttle with every loop running. Update or replace the
   screen's harnesses so they test the new screen.
5. **Delete what you freed** and tick it in the deletion list.

Done for a screen lane: the lock is merged, the screen runs in the game shell on all four
viewports, the craft gate and the screen's harnesses are green in CI on the pull request, and
the legacy files it freed are gone.

## Lane V: voice virtual patient (landed; the follow-ups are mine)

Owner: Caleb. The first version is on `competition`: the consult room at `/cases/<id>/talk`,
opened from the patient list with the Type/Talk switch. Its lock is "Patients, the voice
consult" in `docs/design-locks.md`. **Do not edit its files**; the follow-ups still change them.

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

## Lane F: Flashcards redesign, Phase 3 (taken)

Owner: Caleb. Open to a teammate only if I hand it over in writing.

- **Owns:** `frontend/src/aurora/screens/Flashcards.tsx`, `frontend/src/aurora/components/flashcards/`,
  `frontend/src/app/(shell)/flashcards/`, `frontend/src/hooks/useFlashcards.ts`,
  `frontend/src/aurora/lib/deckLadder.ts`, `forfeitGuard.ts`, `hoverPause.ts`,
  `frontend/public/media/flashcards/`, a new `frontend/src/components/flashcards/` and
  `frontend/src/styles/flashcards.css`, the `flashcards_*` and `hover*` harnesses.
- **Brief notes already decided:** a dark showpiece, "more addicting, like a game"; the
  combo counter is built here; the MCQ scoring and deck ladder rules stay.
- **Done:** the screen lane checklist above, plus the `immersive` branch removed from `AppShell.tsx`.

## Lane P: Patients redesign, Phase 4 (open)

- **Owns:** the typed station and the patient list: `frontend/src/aurora/screens/Cases.tsx`,
  `frontend/src/aurora/screens/CaseSession.tsx`, `frontend/src/app/(shell)/cases/` (except
  `[caseId]/talk/`, which is lane V's), `frontend/src/aurora/components/PatientChat.tsx`,
  `StationBriefing.tsx`, `StationChecklist.tsx`, `CaseCard.tsx`, `RotateGate.tsx`,
  `SkipStepButton.tsx`, the `station*`, `case*` and `streamMessages` libs in `frontend/src/aurora/lib/`,
  `tools/api/routers/cases.py`, `tools/cases/`, `tools/patients/`, `cases/`, and the
  `station_*`, `case*`, `osce_*` and `rotate_gate_*` harnesses plus `tests/cases/`, `tests/patients/`.
- **Exists today:** the student types to a Gemini-played patient built from 155 case files
  in `cases/`; the OSCE station grades 40/30/30 against checklist steps stored in Supabase;
  the debrief names a safety check and coaching points. The station runs keyless in tests.
- **Shared with the voice consult:** the libs above also drive lane V's consult, and both
  stations share one resume snapshot and one forfeit ledger per case, so a change to one of
  those libs changes both; the `voice_consult_*` harnesses must stay green. Read the voice
  consult's lock first: the consult room is already the Patients place in the game.
- **One rule to keep:** Talk mode opens the consult with a full page load, on purpose. The
  app refuses the microphone everywhere except the talk route, and a browser fixes that
  policy when the document loads (`docs/SECURITY.md`). A client-side link into the consult
  would leave the microphone silently closed.
- **Brief:** the OSCE station (a dark showpiece) and the Cases list, phone upright and
  sideways, the rotate notice and the tutorial overlay; the combo counter joins the station.

## Lane C: daily check-in, Phase 5

- **Owns:** `frontend/src/aurora/screens/CheckIn.tsx`, `frontend/src/app/(auth)/checkin/`,
  `frontend/src/screens/CheckInGuard.tsx`, a new `frontend/src/components/checkin/` and
  `frontend/src/styles/checkin.css`.
- **Brief:** a dark showpiece; keep the flame's spirit (its lock says it stays full size).
  Backend (`tools/api/routers/checkin.py`, `tools/checkin/`) is unchanged.
- **Watch:** check-in is shown once a day and has an order with first login (password,
  tour, Studio, check-in). Any change to when it shows needs a test for the repeat case.

## Lane L: the League, Phase 6

- **Owns:** `frontend/src/aurora/screens/Leaderboard.tsx`, `frontend/src/aurora/leaderboard/`,
  `frontend/src/aurora/leaderboard.css`, `frontend/src/aurora/components/leaderboard/`,
  `frontend/src/app/(shell)/leaderboard/`, `frontend/src/hooks/useLeaderboard.ts`, the
  `league_*` harnesses, a new `frontend/src/components/league/` and `styles/league.css`.
- **Brief:** the League's current lock is the fifth pass ("STRUCK"); read all five passes
  before writing the new one, because each records why the previous one failed. Weekly
  reset on Monday (Singapore time) and the tier ladder mechanics stay; backend unchanged.

## Lane S: Studio, first-run onboarding, login, Phase 7

Can be split into S1 (Studio) and S2 (onboarding + login) if two people want it.

- **Owns:** `frontend/src/aurora/screens/EyeconStudio.tsx`, `frontend/src/aurora/studio.css`,
  `frontend/src/aurora/eyecon.css`, `frontend/src/aurora/avatar/`, `frontend/src/app/(shell)/studio/`,
  `frontend/src/hooks/useAvatar.ts`, `frontend/src/aurora/tour/`, `frontend/src/screens/OnboardingScreen.tsx`,
  `onboarding.ts`, `EyeHero.tsx`, `ChangePasswordModal.tsx`, `frontend/src/app/(auth)/page.tsx`,
  the `eyecon_*`, `tour_*`, `onboarding_*` and `display_name_*` harnesses.
- **Brief:** the login eye photo stays. The Studio is a fixed preset library (about 103
  tiles, no regeneration). Studio still pins the old Manrope font: removing that is part of
  this lane. First-login order (password, tour, Studio, check-in) and show-once rules stay.

## Lane A: staff console, Phase 8

- **Owns:** `frontend/src/app/(console)/`, `frontend/src/aurora/console/`,
  `frontend/src/aurora/screens/Admin*.tsx`, `frontend/src/aurora/components/admin/`,
  `frontend/src/aurora/components/charts/`, `frontend/src/screens/AdminGuard.tsx`,
  `adminShared.tsx`, `frontend/src/hooks/useAdmin.ts`, `frontend/src/hooks/useProgress.ts`,
  `console_assert.mjs` and the console `*_logic.mjs` harnesses.
- **Brief:** same brand, calm: no game decoration or hype copy, data first, laptop first, a
  full layout redesign. It does not join the game shell. The original plan put it after
  the student screens; its files are separate, so it can start now, lock first.

## Lane E: 404, error and empty states, Phase 9

- **Owns:** `frontend/src/app/not-found.tsx`, `frontend/src/screens/ErrorBoundary.tsx`,
  `frontend/src/screens/OfflineBanner.tsx`, `frontend/src/aurora/components/ApiErrorNotice.tsx`,
  `frontend/src/aurora/lib/apiError.ts`.
- **Brief:** a signed-in student who hits a bad URL is redirected to Home today; give them a
  real not-found page. Error and empty states use the craft `EmptyState` and `ErrorState`.
  When a screen lane needs an empty or error state, it uses these; it does not edit them.
- **Watch:** an API error must say so and offer a reload, never fail silently (a past bug
  showed 0 XP with no message).

## Lane G: grounded sources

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

## Lane T: adaptive tutor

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

- Deploying `competition`: a second Render service and its settings.
- Any paid generation: images, video (the patient's expression video included), speech, or
  a live model run. List the batch in your pull request and I decide.
- Applying database migrations to the live database.
- Changes to `workflows/`, `main`, repository settings and secrets.
