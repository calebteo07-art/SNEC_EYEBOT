# Journal

Newest first. One entry per run: date, item, commits, result, numbers, what's next.

## 2026-12-30: competition merged, and one review round kept of two (sixtieth cloud run)

- **Orient:** CI green at `ae67ad1` (run 52374945623). No note from Caleb. `competition`
  was 63 commits ahead, so the sync was the whole run (playbook step 3). Its tip `f3dc092`
  was green on its own CI (run 52575951791); the commit before it was red. I pushed an "in
  hand" line first (`fb507a9`). Nobody else pushed to `solo` during the run.
- **Shipped:** `cd5711d`, the merge. 247 files change on `solo`: the "After hours" screens
  (404, crash, failed and empty states), the first-login tour, the password card, and a
  long run of fixes to the API. 32 files conflicted. No dependency added.
- **Decided: the flashcards review round is `competition`'s.** Both branches had rebuilt
  it. Its round (`review.py`, due by date, missed first, then most overdue), its count
  (`GET /api/flashcards/due`) and its rules for completion (each card planned from its own
  stored row, a right answer moves a card only when it was due, a failed read is a 503)
  replace my `_review_cards` and my forecast-ordered round. I did not fuse the two orders.
  What stays of mine: the forecast endpoint, the term tool, and FSRS under its flag, which
  now plans through the same one read and the same due gate, with a Singapore due date.
- **Decided: one count on the poster.** Mine showed "at least 14 cards have slipped"; his
  shows "12 due". Two counts of what to review would be read against each other, and mine
  is a floor under the default scheduler. The due count is on the poster and picks
  tonight's deck; the forecast bill keeps "about 86%", its sentence and "Left alone, about
  71% in a week." The ten-slipped rule and the "Slipping" tag are withdrawn (lock
  amendment, 2026-12-30). I looked at it at 390x844 and 1440x900.
- **Decided: one checklist reader.** `get_checklist_by_name` raises on a failed read on
  `competition` now, which is what my `read_checklist_by_name` was for. Mine is gone; the
  clinic day calls his.
- **What his new screens needed under per-route stylesheets** (he writes for one global
  file): the tour draws the consult room's patient over any route, so its chunk imports
  `tour.css` and `patients.css` itself (tour.css is off every other visit, 30 kB); the
  staff room's 404 route imports the room's seven files; four rules in `lost.css` that
  named the check-in are in `checkin.css`. `route_styles_logic.mjs` found each by name.
- **Fixed on the way:**
  - *The sign-in's "Signal lost" strip asked for Fredoka after the network had gone* and
    was drawn in the system's face. It takes the face that screen has loaded
    (`.lc-signal-top--signin`). **For Caleb:** `competition` has this; it is three lines
    in `SignalLost.tsx` and `eyebot.css`.
  - *The clinic day read a failed progress read as "nothing unlocked"* and served a day
    of beginner patients (the reviewer's finding; the fix `competition` made for the case
    list). It answers 503 now. My older test held the opposite ("leaves the gate shut"):
    it is replaced, and that is a decision reversed, not a test weakened.
- **For Caleb, measured earlier:** the review mix is tonight's deck from one due card.
  With one due, the round is one review and nine new cards, and phase 8 of the memory
  epic measured that putting reviews before new decks costs 14 to 50 points known over
  the whole bank. It is your rule and I left it; the numbers are in the 2026-12-21 entries.
- **Tests of mine that changed, and why none is a weakened gate:**
  - `test_flashcards_review_mix.py`, 17 tests to 5: the code they held is gone. Kept or
    added: a served card carries its own schedule, the caller is the token, a new card is
    never one already in the round or already held. His `test_flashcards_review.py` holds
    the order. New `test_flashcard_store_due.py` holds the read's filter (the reviewer
    found nothing did), the row planned past the cap among it.
  - `test_flashcards_complete_fsrs.py`: rewritten to the merged contract. A failed state
    read is a 503 (it was a 200 with nothing planned); the two tests of id spelling went
    with the normalising they held; one is new (a right answer to a card not yet due
    plans nothing under FSRS).
  - "Deck completion is the one scheduling path" is now two paths: a check-in miss files a
    card for tomorrow (`queue_missed_card`). The test names both and fails on a third.
  - `clinic_day_logic.mjs`: 70 cases named a checklist, 65 do. He took the name off five
    whose stations now mark safety steps instead.
  - `outside_faces_assert.mjs`: rewritten for the signal and the new tour (64 checks).
    `route_styles_logic.mjs`: a file that writes no class needs no stylesheet (the tour
    borrows the waiting room's bare SVG bell), and the tour's chunk is held like the
    ceremony's. `vision_assert.mjs`: its student is checked in on the page's shifted day.
- **Seen red:** the faces harness on the build before the sign-in fix (2 checks, the
  two it is for); the clinic day's new test before its fix; `route_styles_logic` on the
  tour, the staff 404 and the check-in rules before each was placed; `vision_assert`
  timing out at "a day on" before its fix (his mocks seed the real day, mine shifted the
  page's clock). `craft_source_lint` caught my first place for the sign-in rule.
- **Review:** an independent reviewer read the resolution against nine invariants and
  found no blocker: nothing of `competition`'s lost, nothing of mine broken. One must-fix
  (the clinic day, above), two missing tests (added), stale comments (fixed), and the rest
  is in the backlog.
- **My mistakes:** I ran pytest beside the browser run (nothing flaked, and the lesson
  says never). And I started the 25-minute run before the last three fixes, so the two
  harnesses they touched ran twice.
- **Numbers:** pytest 3,947 passed (3,942 before the review's fixes). Typecheck clean,
  logic harnesses 75 of 75, slop detector clean (44 sources), build clean. Browser
  harnesses 30 of 30: `craft_gate_assert` 2,063 passes, `vision_assert` 778,
  `lost_assert` 710, `voice_consult_assert` 325, `studio_assert` 307, `league_assert`
  269, `clinic_day_assert` 254, `tour_assert` 108, `outside_faces_assert` 64,
  `route_styles_assert` 44. Not one build: 27 ran on the build before the last three
  fixes (the sign-in rule's move, comments, one harness), and `outside_faces`, `lost`,
  `route_styles` and `auth` again on the final build. Every route's CSS is about 43 kB
  raw heavier than yesterday, all of it `lost.css` and `password.css`: `/homepage` 110.7
  to 154.0 (31.1 gzip), `/vision` 99.4 to 142.4, the sign-in 90.3 to 133.3.
- **CI:** run 52606159634 on `cd5711d` is green, watched to its end: pytest, the audit,
  typecheck, the logic harnesses, the slop detector, the build and every browser harness.
- Next: `competition` moved 28 commits further while this merge was in hand (its tip was
  red, then running, when I looked), so the next run is a sync again: read its CI first
  and merge its last green commit. After that: `lost.css` off the routes that never draw
  the corridor (backlog item 2), and the term tool's order (item 1).

## 2026-12-29: the old shell is gone (fifty-ninth cloud run)

- **Orient:** CI green at `99ea3c9` (run 52164955097). No note from Caleb. A Tuesday;
  `competition` six commits ahead, all fixes to the API and its tests (a profile, a league
  week or an Eyecon that could not be read; a station that marked safety down), none of
  them the sweep, and under the twenty that make a sync. Nobody else pushed during the
  run (fetched before the build and before the push).
- **Item:** backlog item 2, "the old shell has no screen left". Its check:
  `route_styles_logic.mjs` red on the tree with the shell and green without it, then
  typecheck, `dead_styles_logic.mjs`, the build, every harness, then CI.
- **Shipped:** `d1f9d67`. No dependency, no request added, nothing new on screen.
  - *What went:* `aurora/rail.css` (510 lines, on no route), `AtlasRail.tsx` (190), the
    branch of `AppShell.tsx` past the game screens with its pin state and its edge handle,
    `BrandSplash.tsx` with `brand-mascot.css` (the light loading screen of a route with
    no game screen), `fx/Reveal.tsx` with `aurora/motion.css` (the page-enter only the old
    shell drew, and a reveal-on-scroll nothing imported), `Wordmark` in `Logo.tsx`, and
    the palette's `crafted` switch with the two font declarations it overrode.
  - *What holds it:* part 2 of `route_styles_logic.mjs` fails on a route under
    `app/(shell)` that `screens.ts` gives no game screen (it used to ask such a route to
    import `rail.css`). Part 5 holds that the six files are not back, that `AppShell`
    draws the game shell once, and that no source string writes a class only the old
    shell wrote, by fifteen stems; `dead_styles_logic.mjs` then fails on any rule for one.
- **Decided:**
  - *A path with no game screen is drawn bare,* inside the palette and the ceremony's
    gate, not left blank. No route can reach that line today and the test fails on one
    that could; a bare page is a fault a student can still use.
  - *`BrandSplash` and `Reveal` went too,* though the backlog named only the rail. Both
    were reachable only through the branch I cut, and leaving them would have left their
    rules on every route with nothing to match.
  - *The check that no `.aurora-rail` rule is in any document stays* in
    `route_styles_assert.mjs` (the backlog said delete its row). It costs nothing and it
    is the browser's own word for what part 5 reads from the source.
  - *No independent review.* Nothing here is new behaviour: every line cut was
    unreachable, and 28 browser harnesses drive every route. I read the whole diff before the push instead.
- **Two harness edits, and why they are not a weakened gate:** `logo_mark_assert.mjs`
  lost its two checks of `BrandSplash` (the file is gone; its checks of `GameSplash`, the
  loading screen every route has, stay). `dead_styles_logic.mjs` proved it can read
  classes by asking for `aurora-rail`; it asks for `aurora-palette` now.
- **Seen red:** the rewritten test on the old tree ("aurora/rail.css is back"). Then four
  planted faults on the new tree, each failing by name: `rail.css` back; a route
  `(shell)/zz` with no game screen; `aurora-rail-foot` written by the palette; the game
  shell not drawn.
- **My mistake:** I undid the fourth fault with `git checkout src/aurora/AppShell.tsx`,
  which put back the file as committed, old shell and all: my rewrite was not staged.
  The test went red on the next line and said so; I made the edit again. A lesson is in
  the playbook.
- **Numbers:** 898 lines of source deleted, 29 added. Every route's CSS is 1.2 kB raw
  lighter (`/homepage` 111.9 to 110.7, `/vision` 100.6 to 99.4, the sign-in 91.5 to
  90.3; gzip 0.2 to 0.3 less). The build's JavaScript is 9.5 kB raw smaller in all
  (1,686,866 bytes to 1,677,138), and a shell route names 0.7 kB less at first load
  (810.3 to 809.6). Both builds measured on this box, old tree first. Typecheck clean,
  logic harnesses 70 of 70, slop detector clean (38 sources), build clean. Browser
  harnesses 28 of 28 on one build, no check failed: `craft_gate_assert` 1,413 passes,
  `outside_faces_assert` 70, `route_styles_assert` 44, `aurora_assert` 35,
  `mobile_signout_assert` 34. Pytest not run here: no Python file changed; CI runs it.
- **CI:** run 52367121403 on `d1f9d67` is green, watched to its end: pytest, the audit,
  typecheck, the logic harnesses, the slop detector, the build and every browser harness.
- Next: the clinic epic's open ends, first a link from a miss in the day's summary to its
  deck. Of what this sweep left (backlog item 2): the harness lines that still seed or
  wait for the old shell, and the palette's white plate over the arcade, which needs
  concepts and a lock.

## 2026-12-28: Iris's two lines fit on CI, and the check that widens her letters now widens them (fifty-eighth cloud run)

- **Orient:** CI red at `3e3a670` (runs 51999387685 and 52003775144), on the two lines the
  last entry named. No note from Caleb. A Monday; `competition` one commit ahead, and that
  commit is the fix: `62243ba`, green on its own CI (run 52104163104). Fixing the red run is
  the item. Nobody else pushed during the run (fetched before each build, the full harness
  run and the push).
- **Item:** the red run. Its check: `studio_assert.mjs` red on the build before the fix,
  green on the build after it, then every gate, then CI.
- **Shipped:** `d231184`, the merge of `62243ba` (two files, no conflict), and `9117760`,
  a fix of mine to the harness. No dependency, no request added.
  - *The fix that came in:* on a narrow phone the bubble's type is already at its 12 px
    floor, so the bubble gives its words more of its width (padding 8.5cqi a side under
    193 px) and stands taller (77 px to 83 px). At 320 px the bubble is 171 px wide, at
    344 px 175 (167 before at both).
  - *What I found measuring it:* the merged harness tries Iris's lines a second time with
    the letters 2% wider, on any system but Linux, so the fault shows before CI. It set
    `letter-spacing` and measured in the same `evaluate`. Under reduced motion every
    property carries a transition of 0.01 ms (`fx.css`), and a transition that has begun
    reads its start value until the next frame. So the wider letters were never drawn: I
    set 0.3em and all 89 lines still "fitted", on the old build too. The second width
    measured the first again. `competition` has the same check; I do not write there.
    **For Caleb:** on `competition`, `studio_assert.mjs` needs
    `line.style.transition = "none"` before its loop, or the 0.02em pass on Windows
    measures nothing.
  - *My fix:* the line's transition is off while it is measured, and a width that the
    browser does not apply fails the check by name. Linux now tries its own letters and 1%
    wider, so a fit with nothing to spare fails here before a wider box finds it.
- **Decided:** 1% on Linux, not 2%. This box sets type one or two pixels narrower than CI
  on a 124 px row (about 1.5%), and the fit at 320 px ends at 5%: 1% asked on CI is about
  2.5% here, where every line holds to 4%. 2% asked would leave half a percent.
- **Seen red:** with transitions off, the build before the fix fails at 344x882 and 320x640
  from 1% wider, with "Master of the kitchen. And the clinic." and "Abracadabra! Something
  wonderful." among its three lines: the sizes and lines CI named. The new harness on that
  build: 305 passed, 2 failed, those two. On the merged build: 307 of 307, three runs.
  One planted fault (the transition left on): 22 checks fail, each saying the width was
  not applied.
- **Numbers:** how much wider the letters can be before a line breaks its two rows or the
  burst, before and after: 320 px 0% to 4%; 344 px 0% to 5%; 360x800 2% to at least 8%;
  360x640 and 390x844 6% to 6%; 390x664 and 430 px at least 8% both. Typecheck clean,
  logic harnesses 70 of 70, slop detector clean (38 sources), build clean. Browser
  harnesses 28 of 28 on one build: `studio_assert` 307, `clinic_day_assert` 254 (the
  timeout of the last run did not come back), `league_assert` 269, `vision_assert` 778.
  Pytest not run here: no Python file changed; CI runs it.
- **CI:** run 52159723052 on `9117760` is green, watched to its end: pytest, the audit,
  typecheck, the build and every browser harness, the seven after `studio_assert` that
  the red runs never reached among them.
- Next: the old shell has no screen left (`rail.css`, `AtlasRail.tsx`, AppShell's old
  branch; backlog item 2, against `competition`'s deletion list first). Then the clinic
  epic's open ends: a link from a miss in the summary to its deck.

## 2026-12-27: competition merged, and the studio held like every other screen (fifty-seventh cloud run)

- **Orient:** CI green at `4db6279` (run 51798690349). No note from Caleb. A Sunday, and
  `competition` eighteen commits ahead: the sync is the whole run. Nobody else pushed
  during it (fetched before each build and before the push).
- **Item:** playbook step 3, `git merge origin/competition`. Its check: every gate green
  on the merged tree, then CI.
- **Shipped:** `3712ece`, a merge commit (parents `4db6279` and `5ca317a`). No dependency.
- **What came in:** the Eyecon Studio rebuilt as Player Select, outside the old shell
  (`components/studio`, `styles/studio.css`, `(auth)/studio`); access that ends when a
  student or a role is removed (`require_ai_access`); per-account caps on the leaderboard
  routes; a class import that keeps its result; the check-in line with stations as wide
  as their words; 256 px slot tiles.
- **Nine conflicts, and what I decided:**
  - *Fonts.* `competition` dropped Bricolage and Manrope with the old studio and still
    fetched Playfair and Bungee from Google; I had cut those two and made every face a
    local file. Nothing reads any of the four now, so all four are out: six faces, seven
    files. I deleted the two font files and their licences.
  - *The studio's styles.* `competition` imports `studio.css` from `index.css`. Here a
    screen's stylesheet loads with its route, so the studio's layout imports it and
    `index.css` does not. `aurora/studio.css` is deleted, as `competition` deleted it.
  - *The check-in line.* Both sides had fixed the same overlap. `competition`'s fix is in
    the layout (a station is a grid cell as wide as its words) and its harness reads
    every label on all seven days. I took its stylesheet and harness whole, dropped my
    `.ci-st--named`, and added my streak of two to its loop: 84 lines a width, not 56.
  - *The leaderboard's degraded read.* My test fails each of the three reads in turn;
    `competition`'s fails one. Mine stays.
  - *The craft gate* audits both sides' routes: `/vision`, `/cases/day` and `/studio`.
  - `eyecon_assert.mjs` is `competition`'s (the old studio's selectors are gone), and a
    comment in `student.py` is mine.
- **What the merge broke without a conflict, each found by a gate:**
  - `route_styles_logic.mjs` and `fonts_local_logic.mjs` described the old studio. The
    first now maps `components/studio` to `studio.css` like any screen, and where it
    said "rail.css loads on /studio alone" it says "no route draws the old shell and
    none imports rail.css". I planted two faults (the import cut; `rail.css` imported
    again) and each failed by name.
  - `dead_styles_logic.mjs` went red on `.aurora-press`: the old studio's buttons were
    its last users. The rule is deleted.
  - `mobile_nav_assert.mjs` (rewritten on `competition` for the game shell's tab bar)
    expected five tabs. This branch has Vision: six, and seven for staff. The staff
    rail on a phone on its side has tabs exactly 44 px high, with none to spare.
  - `outside_faces_assert.mjs` and `route_styles_assert.mjs` drove the old studio. The
    new one is in the redesign's faces, so `craftedFace("/studio")` is true now (the
    logic test red first, then green) and the studio joins the screens whose offline
    banner must be in Atkinson and never ask for Inter. The steps that cannot be drawn
    any more are gone: the palette in the old faces, the press-down ties, the old
    shell's focus ring. The JetBrains pattern lost the screen that proved it can match,
    so the sign-in loads `--font-mono` by hand and the file's name is read.
- **My mistake, caught by pytest:** I first resolved six files with
  `git checkout --ours` and `--theirs`, which take the whole file and not the conflicted
  hunks. That threw away `competition`'s rate limits and access checks in `student.py`,
  and four of its tests failed. I brought the markers back (`git checkout -m`), resolved
  the hunks, and diffed each file against the side I had meant to take.
- **A timeout I could not repeat:** in the first full run `clinic_day_assert` waited 30 s
  for the "forget" key on a device that throws on a read, and the run stopped there.
  Alone it passed twice (254 checks each). The merge touches nothing it draws. If CI
  shows it again it is the next run's first item.
- **Not seen red:** the browser checks for the studio's banner were written with the
  fix in place. The logic test for `craftedFace` was red first; the browser check was
  not run against a build without the fix.
- **Numbers:** pytest 3,369 passed (3,168 before the merge). Logic harnesses 70 of 70
  (68 before). Browser harnesses 28 of 28 on one build: `outside_faces_assert` 70 checks,
  `route_styles_assert` 44, `mobile_nav_assert` 13, `clinic_day_assert` 254. Typecheck,
  slop detector (38 sources) and build clean. `/studio` loads 147.7 kB of CSS raw
  (30.2 gzip) and 760.2 kB of JS; `/homepage` 111.9 kB of CSS. The League's opening at
  4x slowdown: 56.1 fps on a phone, 57.6 on a laptop.
- **CI:** run 51999387685 on `3712ece` is **red**, watched to its end. Pytest, the audit,
  typecheck, the logic harnesses, the slop detector and the build passed, and so did the
  first twenty browser harnesses, the four I rewrote among them. `studio_assert.mjs`
  failed two checks: at 344x882 and 320x640 two of Iris's 89 lines take three rows in her
  bubble ("Master of the kitchen. And the clinic." and "Abracadabra! Something
  wonderful."). Both pass on this box. The seven harnesses after it did not run on CI
  (they are green here).
- **The red came in with the merge, and I did not look first.** `competition`'s own CI
  has failed on these two checks, with these two lines, on its last two commits
  (`c3ea864`, run 51897630365, and `5ca317a`, run 51909845475); its last green commit is
  `5f7aa67`. I read `solo`'s CI before merging and not `competition`'s. The harness and
  the studio are as `competition` has them: nothing of mine is in the failing path. I
  left the fix for the next run rather than start a second item two hours in, and
  because the same fix may land on `competition` first.
- Next, first: the red run. Look at `competition` (a fix there is one merge away). If
  there is none, make the two lines fit at 320 and 344 with room to spare (CI sets type
  a pixel or two wider than this box: measure how many pixels each second row has left
  here, and leave a line and a half), in `styles/studio.css` or `studioLines.ts`, never
  in the harness. Then see the seven harnesses after it run on CI.
- Then: the old shell has no screen left (`rail.css`, `AtlasRail.tsx`, AppShell's old
  branch): the backlog has it under item 2, to be checked against `competition`'s own
  deletion list first. Then the clinic epic's open ends, as the last entry left them: a
  link from a miss in the summary to its deck.

## 2026-12-25: a checklist that could not be read is not a checklist the database lacks (fifty-sixth cloud run)

- **Orient:** CI green at `18b19eb` (run 51782170032). No note from Caleb. A Friday,
  `competition` ten commits ahead: no sync. The item was small, so I pushed no "in hand"
  line; I fetched before the push and nobody else had pushed.
- **Item:** backlog item 6, the line the last two runs left as next: `_day_checklist`'s
  docstring said a failed read raises, and the lookup under it caught the error and
  answered None. Its check was a test in `tests/cases/test_clinic_day_pool.py`, red
  first, where the client throws, the pool answers 503 and nothing is held as missing.
- **Shipped:** `91de0aa`. No dependency, nothing on screen, no request added.
  - *What was wrong:* with the database away, the day's pool answered 200 with every
    patient gone (or some, if the fault was brief), held each procedure as missing for
    ten minutes on that worker, and the screen told the student they had nothing
    unlocked. The older tests could not see it: they stub the lookup, and the fault was
    in the lookup.
  - *The fix:* `tools/kb/search.py` has two functions now. `read_checklist_by_name`
    raises on a failed read, and the day calls it. `get_checklist_by_name` wraps it, logs
    and answers None, so the stations and the checklist route (which fall back to the
    case's rubric and log that) are as they were.
- **Decided:** split the lookup and leave the day's partial-match guard in place. An
  exact-only read for the day would save one query per missing name every ten minutes
  and would be a second copy of the cache rule: not worth it.
- **Test first:** five tests go through the real lookup to a stand-in for the database's
  client. Three ran red on the old code (200 where 503 was owed), then green. The other
  two hold what did not change (the pool through the lookup, the stations' None) and
  were seen failing only under planted faults. Planted faults: 4, of which 3 caught, each
  by the test named for it, and the one that must survive (a comment) did.
- **One old thing changed, and why:** the four stubs in that file patched
  `get_checklist_by_name` in the router. The day no longer calls it, so they patch
  `read_checklist_by_name`. No assertion in them changed.
- **No review by a subagent:** 25 lines of code moved, no rule new to a student. The
  mutations and the full suite were the check.
- **Numbers:** pytest 3,168 passed (3,163 before). No frontend file changed, so the
  frontend gates are CI's.
- **CI:** run 51793585742 on `91de0aa` is green, every browser harness with it, watched to
  its end.
- Next: the epic's open ends by worth. A link from a miss in the summary to its deck is
  the one a student would feel; then the small holds the phase 3 review left (step
  numbers 1..n in `tests/cases/test_clinic_asks.py`, one card spelled out by hand).

## 2026-12-25: each miss in its place in the checklist, and no case quoted (fifty-fifth cloud run)

- **Orient:** CI green at `9b6dceb` (run 51758636066). No note from Caleb. A Friday,
  `competition` ten commits ahead: no sync. I pushed an "in hand" line first (`8a43374`,
  its run 51771448501 green) and fetched before every build and the push: nobody else
  pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 3, written as "a debrief that
  explains every miss from the case's own notes". Its check was the words test red first
  and `clinic_day_assert` reading the summary.
- **Decided before any code: the debrief quotes no case.** I read what a case's notes are
  before building on them. `management`, `diagnosis`, `rubric` and the marking keys under
  `investigations` are the graded station's answer key: `tools/cases/patient_view.py`
  exists to keep them from a student, and the day pool's docstring says "no history, no
  findings, no rubric". The patient's side is what a student earns by asking in the
  station. The checklists carry no notes (388 steps, none), and the knowledge base and the
  cards are in the database, not the repo. So nothing in reach says why a step matters,
  and what the case says would spoil a graded station. My backlog line was a guess.
- **Shipped:** `957dd79`. No dependency, no request, nothing kept.
  - *The rule*, `stretch` in `words.ts`: every row of the checklist from the first step
    the question showed to the last. The question's steps are marked ("Named as done",
    "Done", "Still to do, first of the three", "Not yet due", "Your answer", "Critical
    step"); the rows between are whole and untagged; a run of more than three folds
    behind its numbers.
  - *The screen*: a miss's card is the procedure, what I chose, the heading "Steps 4 to 17
    of the checklist, in its order", a note on what the marks are and that the question
    said nothing of the other rows, and the list. The lock's "Built (phase 3)" has it.
- **Measured first:** over 2,000 guessed days the rows from the step asked to the step
  chosen are 8 at the median (31% are five or fewer, the 90th centile 21), and from the
  first step shown to the last 13, about 180 words: most of a checklist. Hence the folds.
- **Concepts and the critic** (three mocks injected on the built summary, a fresh
  subagent): the whole checklist behind a disclosure; a rail of step numbers with a
  sentence of distance; the stretch between. It took the stretch, with long runs folded.
  It showed the rail's sentence counted two ways ("13 steps back" was a difference,
  "2 steps before" a count between), and that "Still to do, first" under unmarked rows
  reads as the banned "first still to do": the tag says "of the three" in full.
- **The review** (a fresh subagent: the diff and eight claims as claims). What I had not
  seen:
  - **The long tag ran out of its card at 320 px**, and my overflow check could not see it
    (it read the rows between, and the page's own width, which a scrolling box never
    moves). I wrote the check first and watched it fail on the build I had called done.
  - **The step the question named was no longer told apart** from an option that was
    done: half the cards with one had two "Done" rows. It is "Named as done" now, and the
    note says which marks are the three options.
  - The fold's dashed border was 1.3 to 1 on white (it is the options' ink now), it had no
    hover, and plain rows sat 2 px left of marked ones.
  - Checks that could not fail, cut or replaced; and what text alone cannot hold, now
    read from the page: a cross and never a tick by "Your answer", no tag on a row
    between, the heading levels.
  - Left, in the lock's "Known and left" and the backlog: a card is three quarters of its
    checklist, so a kept miss asked again has its whole question inside the earlier card
    about 74 times in 100 (the reviewer's number, 400 days, not in a test); up to fourteen
    folds stand before "Another day" for a keyboard; nothing holds step numbers to 1..n.
- **Found by the harness:** with `<details>` for the fold, Chromium fetched the italic
  face when the summary was left. The check "nothing sent" named the file. I bisected it in
  the page (no fetch with the folds hidden) and made the fold a button.
- **Two old checks changed, and why:** "one Tab from the summary's sentence is Another
  day" is now "Tab walks the folded runs, each once, then Another day, and nothing else",
  and the night-day's walk tabs past its folds. The folds are keys in the page's order
  before the key: the behaviour changed on purpose. The reviewer read both edits as fair.
  I also gave one old check a detail string.
- **Test first:** the words test ran red (no `stretch`), then green; red again for
  "Named as done" and the note, then green. The browser checks ran against the build
  before the screen (red at the first read) and the review's checks against the build
  before its fixes (four failed by name, the 320 px one among them). Planted faults: 17
  in `stretch` and its words, 16 caught and the one that must survive (a comment) did,
  run again after the last edit. In the screen, one build with two: a tick by "Your
  answer" and the tag's wrap taken out, each caught by its own check.
- **Numbers:** pytest 3,163 passed. Logic harnesses 68 of 68. `clinic_day_assert` 254
  checks (243 before), three runs running on the final source. Craft gate 1,359 lines
  passing. Typecheck, slop detector (36 sources) and build clean. Route styles and the
  other browser harnesses are CI's.
- **CI:** run 51777557442 on `957dd79` is green, every browser harness with it, watched to
  its end.
- **In passing:** I read `_day_checklist` as the last entry asked. The note is right:
  `get_checklist_by_name` catches a failed read and returns None, the day then holds the
  procedure as missing for ten minutes and serves the pool without it, and no 503 is
  raised for that case. The backlog line now says verified; it is not fixed.
- Next: fix that read (a failed read is not "has none": a test first, in
  `tests/cases/test_clinic_day_pool.py`). Then the epic's open ends by worth: a link from
  a miss to its deck, phase 1c.

## 2026-12-25: nothing kept leaves no mark, and a drop I took out (fifty-fourth cloud run)

- **Orient:** CI green at `301dfa9` (run 51735707936). No note from Caleb. A Friday,
  `competition` ten commits ahead: no sync. I pushed an "in hand" line first (`6179441`)
  and fetched before every build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2g, the two things the last review
  left first: drop a kept step the checklist is no longer asked, and write an empty
  record as `forget` does. Its check was the logic test red first and `clinic_day_assert`
  on the device's bytes.
- **Shipped:** `2295ce5`. Half of what I set out to build, and the half I cut is the
  finding. No dependency, no request, no new word, nothing new on screen.
  - *Shipped:* `put` with nothing kept is `forget`. When the last owed step is let go the
    student's record and mark leave the device, the next record is at the head, and the
    entry is removed where nobody else has a miss. The screen removes on null and still
    says "no longer kept" only after reading the device back.
  - *Built and taken out:* `still`, which dropped a kept step at the student's next answer
    where the checklist in hand was no longer asked it, and a sheet that hid "to be asked
    again another day" where nothing held could be asked. Both were green: logic test,
    253 browser checks, 12 planted faults.
- **The review** (a fresh subagent: the diff and eight claims as claims) broke both.
  - **The drop deleted misses that were owed.** My docstring said an edited sentence
    "could never be asked again". The ledger's own test says it drops out "until it is
    read again". And a question needs fair neighbours: the reviewer added a full stop to
    one sentence at a time and 35 kept steps on other, unedited sentences went (354
    edits, 9 of 19 checklists). I ran the probe myself and got the same 35. A stale page
    or a ledger one deploy behind would have cost a student their record at one press.
    I had copied the rule from my own backlog line and never asked whether the step
    could come back.
  - **Hiding the sentence moved the keys.** Without it the question's two keys came up 28
    px lower than the resting key (47 px at 320 wide), and a double tap on "Keep them"
    opened the clinic. Phase 2f's guarantee was measured with the sentence there.
  - It could not break `put` as `forget` (a 5,000-case fuzz of its own), the read-back,
    or the other sentences. It judged my change to one old check fair: "a device that
    takes no write" stubbed only `setItem`, and the last step let go is now a removal.
  - From its list I took: a check for a device that writes and will not remove, a test
    that holds the decision (an edited step waits and is asked again; one edit un-asks
    others), and the lock's two stale lines. Left, in the backlog: a hollow record from
    before today is never tidied; the sentence is untrue of a procedure that never
    returns; `_day_checklist`'s docstring and the read under it disagree; `keepThem` does
    not restart the guard.
- **Decided:** a kept step is never dropped for being unaskable today. It waits, as a
  step whose procedure is out of today's pool does. The backlog says not to pick it again.
- **Test first:** the logic test ran red twice (no `still`, then `put`'s old shape), then
  green. The new browser checks ran against the old build: the two "last owed step" checks
  failed there on the bytes (`{"who":…,"missed":[]}`). The check that an edited step is
  kept holds behaviour that did not change; it failed on the build with the drop in it.
  The check for a device that will not remove was never seen failing. Planted faults on
  the final source: 7 in `put` and `asksBack`, 6 caught, and the one that must survive (a
  comment) did. On the way one survivor (a dead step on the second procedure read) got a
  test, which went out with the rule.
- **Numbers:** pytest 3,163 passed. Logic harnesses 68 of 68. `clinic_day_assert` 243
  checks (233 before), three runs running on the final build. Craft gate 1,360 lines
  passing. Typecheck, slop detector (36 sources) and build clean. Route styles and the
  other browser harnesses are CI's.
- **CI:** run 51753276132 on `2295ce5` is green, every browser harness with it, watched to
  its end. The run on my "in hand" push was cancelled by this one, which covers both.
- Next: phase 3, the end-of-day debrief that explains every miss from the case's own
  notes (concepts and a critic first). Before it, ten minutes on `_day_checklist`: read
  whether a failed read is cached as "missing".

## 2026-12-25: a key that forgets what is kept (fifty-third cloud run)

- **Orient:** CI green at `d2e7d9c` (run 51717106667). No note from Caleb. A Friday,
  `competition` ten commits ahead: no sync. I pushed an "in hand" line first (`a93722d`)
  and fetched before every build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2f: a key on the sheet that forgets
  the missed steps the device keeps (what phase 2e's review left first). Its check was a
  logic test red first for `forget`, and `clinic_day_assert` holding the device to the
  byte after the press.
- **Shipped:** `618ee90`. No dependency, no request.
  - *The rule*, `forget` in `components/clinic/kept.ts`: the student's record goes, the
    mark with it; every other record is as it was read, the first of them at the head;
    where nobody else has one the entry itself is removed.
  - *The screen*: a section under the sheet's last row, drawn where the device holds a
    step for the student. "Kept on this device", one plain key, the question asked once
    more in place, and "Forgotten" only once the device, read back, holds no step of
    theirs. The sheet is planned again from that read; "Today was planned again without
    them." is said only where the day had asked a kept step. A device that takes no
    change is told so, as an alert, with the key there to try again.
  - *The words* are in `words.ts`, ten of them, each spelled out in the words test.
- **Concepts and the critic** (three mocks on the built sheet, a fresh subagent). A quiet
  key under the header's sentence; a link at the sentence's end that forgets at one press,
  with Undo; a section under the patients. The critic took the third with the first's
  question: it costs the fold nothing where the header is longest, a scrolling thumb does
  not cross it, and "Forgotten" over a copy held for Undo is false (on a shared phone the
  next student could press it). From its list I took: "Keep them" first, the day's change
  said in the question and after, two different labels, focus to the result. I dropped
  its "Nothing else is kept." (the timer choice is) and "on earlier days" (a miss of
  today is kept too).
- **The review** (a fresh subagent: the diff and nine claims as claims). What I had not
  seen:
  - **A slow double click forgot.** My guard was the quarter second a new view gets. A
    double click 300 ms apart passed it, and "Forget them" came up under the right two
    fifths of the resting key. My check had pressed twice inside the guard and probed
    one point. Now "Keep them" is as wide as the resting key (its label, unseen, sets the
    width), and "Forget them" never counts the second click of one gesture. I wrote the
    check first and watched it fail on the build I had called done: thirteen by five
    points of the resting key, and a second click where the first was.
  - What came of a forgetting was not keyed to the student: it is now, by the mark.
  - The failure sentence was the question's own node given a new role; alerts are read
    on arrival, so each sentence has its own key. The keys had no focus ring of their own.
  - Tests it showed could not fail, each now a check: the question gone when the sheet
    comes back after a day; a device that throws on a read, throws on a change, or will
    not remove its entry; the keys' group and its name; focus after "Keep them" by
    keyboard.
  - Left, in the backlog: the sentence "to be asked again another day" over a step whose
    procedure has left the pool; an empty record's mark with no key to remove it; keys
    24 px tall on a laptop; another tab between the two reads.
- **Test first:** the logic test ran red (no `forget`), then green. The browser checks ran
  against the build before the screen (red at the section's first read; "with nothing
  kept there is no key" passes there and cannot fail on it). Planted faults: 11 in the
  rule and the words, all caught, and the one that must survive (a comment) did, run
  again after the last edit. In the screen, one build with two: `put` with nothing kept
  in place of `forget` (three checks failed by name, on the bytes), and "Forgotten" said
  without the read back (caught by the wait for the failure sentence, which is a timeout
  and not a named check).
- **Numbers:** pytest 3,163 passed. Logic harnesses 68 of 68. `clinic_day_assert` 233
  checks (198 before), three runs running on the final source. Craft gate 1,359, route
  styles 52 and the waiting room 148 pass on the final build; the other browser harnesses
  are CI's. Typecheck, slop detector and build clean. At 320x568 with the question up the
  keys end 6 px above the foot's key at the page's end; the page does not scroll sideways
  at 320, 390 or 1440.
- **CI:** run 51730921348 on `618ee90` is green, every browser harness with it, watched to
  its end. The run on my "in hand" push (51725513596) was green too.
- Next: drop a kept step the ledger no longer asks, and write an empty record as
  `forget` does (both make the section's sentence true). Then phase 3, the debrief.

## 2026-12-25: a step missed is asked again another day (fifty-second cloud run)

- **Orient:** CI green at `2776557` (run 51696849646); the run on the last journal commit
  was still going when I began, and my "in hand" push (`0d8e23c`) cancelled it. No note from
  Caleb. A Friday, `competition` ten commits ahead: no sync. I fetched before every build
  and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2e: keep which steps were missed on
  the device and bring them back (criterion 11 allowed it). Its check was a new logic test
  red first, and `clinic_day_assert` holding the device's record to the byte.
- **Shipped:** `9ad83ee`. No dependency, no stylesheet rule, no request.
  - *The store*, `components/clinic/kept.ts`: for a step answered wrong or "Not sure", the
    procedure, the step's number and the day in Singapore. A record a student under a mark
    made from the id, eight students a device, as the vision drill does. No count, no score.
  - *The engine*: `planDay(..., back)` asks an owed step of the patient on its procedure
    and spends the step's roll all the same, so every other patient is asked what the seed
    alone would ask. `pickPatients(..., first)` books an owed procedure the seed would have
    left out, and then draws the day's order again. With nothing owed both are the seed's
    own (the reviewer compared 20,000 seeds with the code before).
  - *The screen*: the device is read once a day planned and again at every press; the
    write is the press's. The sheet says a missed step is kept, before anything is written,
    and that today has questions from an earlier day, never which. The verdict of such a
    question says when it was missed and what becomes of it. The summary says the misses
    are kept, where the device holds every one.
- **Measured before deciding.**
  - I had written that a student who remembers which sentence was the answer is right on
    every question asked again, and asserted 100%. The test said 143 of 245. Most such
    questions show a second sentence that was once an answer they missed, and only the
    order tells them apart. The claim is now what was measured: a little over half.
  - The place of a patient brought in: left where the cut put them it is always the last
    (400 of 400 days). Drawn again: 39 49 46 56 39 57 50 64, chi-square 10.8 on 7.
- **The review** (a fresh subagent: the diff, nine claims as claims, its own probes and 27
  mutants). What I had not seen:
  - **A miss was dated by the day the sheet was planned.** A sheet left open overnight,
    or a day played across midnight, wrote yesterday's date; "Another day" a minute later
    asked it back as "from yesterday", and a right answer let it go. The day is now the
    press's. The harness moves the page's clock a day on and reads the device.
  - **A day could be nothing but repeats.** With no bound a student who says "Not sure"
    every time met the same eight steps every day: 8 of 132 in sixty days. Half a day at
    most is asked again now (`mostBack`): that student meets 107 steps, and what is owed
    past four waits, oldest first. This is the change I would most have regretted not making.
  - **"It will not be brought back" could be said with the step still on the device**
    (another tab re-dating it; a device that cannot be read). The sentence now follows a
    read-back of what the device holds, and says "it is no longer kept": the day can still
    draw the step by chance.
  - Words: "Asked again from 3 days ago. It will be asked again another day." read as a
    second penalty under the cost and said "asked again" twice: now "You missed this step
    3 days ago. It stays kept, to be asked again another day." The summary's "and asked
    again" promised what an edited sentence or a full device would break: "to be asked".
    The sheet said "No score is kept." and nothing of the misses until after the first
    write: it says so first now. Four comments and the lock's numbers (one run's, quoted
    as constants) reworded.
  - Left, in the backlog: no key forgets what is kept; an empty record's head; a second tab
    and a signed-out screen are untested.
- **Test first:** the logic test ran red (no module), then green. Planted faults after the
  last test edit: 39 in the store, the engine and the words, 38 caught, and the one that
  must survive (a comment) did. Two survivors on the way each got a test (a mark twice in
  one record; a record past the ninth). In the screen, one build with two faults: the plan's
  day used at the press, and "kept" said without the read-back. Four checks failed, each by
  name. My first harness run had one red check that was the test's own (the order of two
  writes).
- **Numbers:** pytest 3,163 passed. Logic harnesses 68 of 68 (one new, 7 s).
  `clinic_day_assert` 198 checks (147 before), three runs running. Craft gate, route
  styles and the waiting room pass on the final build; the other browser harnesses are
  CI's. Typecheck, slop detector and build clean. Asked again over sixty days: a student
  who remembers nothing is right 37.7% of 236; one who remembers every missed answer 53.7%
  of 229, a second such sentence on screen in 80%.
- **CI:** run 51711280356 on `9ad83ee` is green, every browser harness with it, watched to
  its end. The run on my "in hand" push (51704597633) was green too.
- Next: a key that forgets what is kept, on the sheet (concepts and a critic first). Then
  phase 3, the debrief, or a link from a miss to its deck.

## 2026-12-24: the clinic day has a screen (fifty-first cloud run)

- **Orient:** CI green at `0a1b756` (run 51659649127). No note from Caleb. A Thursday,
  `competition` ten commits ahead: no sync. I pushed an "in hand" line first (`c4f958b`) and
  fetched before every build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2d: the screen. Its check was
  `clinic_day_assert` holding criteria 2 to 6, 8 and 11 against a pinned seed, and the
  craft gate passing.
- **Shipped:** `9e58330`, `ee074d7`, `2776557`: `/cases/day`, usable from the waiting room.
  No dependency.
  - *The pool*, `GET /api/cases/day`: the cases a student may open that name a checklist
    the database has, with that checklist's steps, the patient's name and age and the
    minutes. Nothing the case routes would refuse (the role pool and the tier gate), each
    checklist read once in a thread under a timeout, a name the database lacks not asked
    for again for ten minutes, and a read that fails is a 503 and never an empty pool.
  - *The words*, `components/clinic/words.ts`: every sentence about a question, an answer
    or the day, as functions of the engine's values.
  - *The screen*, `DayScreen.tsx` and `day.css`: the sheet, a question under the strip,
    its verdict, the summary. One read when it opens and no request after; the device
    keeps the timer choice and nothing else.
  - *The door*: a white plate on the waiting room's wall.
  - `/cases/day` had been caught by the old station's redirect (`/cases/:caseId`); the
    rule now leaves it out. The patients' stylesheet moved from the `/cases` layout to
    the two routes that draw it, so the day does not load it.
- **Measured before deciding:**
  - A new OA student has 7 procedures unlocked that name a checklist, a new OT student 4;
    with everything unlocked 9 and 11. I kept the tier gate (the checklist route refuses a
    locked case) and book as many patients as there are procedures, eight at most.
  - I printed all 39 questions that name no step. 26 are not the checklist's first, and
    for them "Partway through the checklist." claimed steps done that the ledger would not
    (a wipe that may come before the patient is called). It is "Earlier steps may be done."
  - "Right: first of these three.", the lock's heading, is false for the 43% of questions
    that show a done option. The reason is now written by the form, three ways.
- **Concepts and the critic** (a fresh subagent, the mocks made on the built screen and
  the live waiting room). Flow: the verdict's key straight to the next patient, over the
  sheet coming back (the same gold key in the same place twice running). Door: the plate,
  over a sign on the rod (reads as a filter) and a key beside the search. And fifteen
  defects, of which I fixed: green "Done" beside "Your answer", "Critical step missed."
  naming no step, the number keys' hints read as the order, "Nothing here is scored" over
  "2 of 8 right", 30 min against "15 min over", tags with no mark, the hairline bar, the
  streak pill over a practice day (the HUD is off on a phone here), the strip cut at 320.
- **The review** (a fresh subagent: the diff, seven claims as claims, its own run of all
  1,287 settings by four answers: no false sentence). Then what I had not seen:
  - **A double tap skipped a view.** Each view's gold key sits where the last one's did:
    "Close the clinic" then "Another day" wiped the summary unread. A pointer's press now
    counts once a view has been up 250 ms; the harness double-taps both.
  - A failed checklist read looked like an empty pool, and told the student they had
    nothing unlocked. Now a 503 and the error screen.
  - The sheet left open on a phone and the window widened: options on screen that did
    nothing. A screen reader was given the question without the step done. "10 seconds
    left" stayed up at two seconds. "First still to do" was one word from the banned
    "first to do" (now "Still to do, first"). Four comments of mine claimed too much.
  - **Two of my checks could not fail.** "The strip is 56px or less" measured a box with
    `max-height: 56px`. Measured by its content instead, it failed at once: with "Back to
    the patient" on the key the strip's words were cut at 390 px. Fixed.
  - Left, in the backlog: the tier gate written a third time, `critical` in the payload,
    tests for the rate limit and PSA.
- **Test first:** the pool's pytest ran red first (500: "day" read as a case id). The
  words I wrote before their test, the wrong order again, so: 22 planted faults in the
  words and the endpoint after the last test edit, 21 caught; the one alive is no fault
  (a token with no role reads as OA with or without my `or "OA"`). My first thread check
  compared with the main thread and passed a blocking call; it compares with the event
  loop's thread now. In the screen, four faults over two builds: a step from before the
  one asked printed, a score written to the device, hidden time counted (each failed its
  own check by name), and the double-tap guard off (the harness stops at the tap).
- **Numbers:** pytest 3,163 passed (13 new). Logic harnesses 67 of 67 (one new: 1,600
  questions of 200 days, each answered eight ways). `clinic_day_assert` 147 checks, three
  runs running, 77 s. Craft gate 1,359 checks. Every other browser harness passed on the
  build before the review's fixes; after them I re-ran the four the fixes touch (clinic
  day, craft gate, route styles, waiting room). Typecheck and build clean. At 390x844,
  236 of 240 questions need no scroll (the lock asks nine in ten); at 390x700 the least
  of the options in view is 262 px (it asks 250: 12 px to spare, and CI draws wider).
- **CI, three pushes.** `9e58330` was red (run 51694071550): a new question was drawn
  for one frame without its time bar, and CI's harness read that frame. Fixed in the
  screen, not the harness (`ee074d7`: the bar is full until the clock's first reading).
  That was red too (51695661508), on the margin I had called thin: 244 px of options at
  390x700 where this box drew 262 and the lock asks 250. CI's text ran one line longer.
  `2776557` gives a short phone real room (the heading a size down, the note after the step
  named run on from its sentence): 283 px here. Run 51696849646 on it is green, every
  browser harness with it, watched to its end.
- Next: play it. Then phase 3, the debrief, or keeping the steps missed on the device.

## 2026-12-24: the ceilings played, and a score that is not kept (fiftieth cloud run)

- **Orient:** CI green at `b48e9bd` (run 51636197451, which covers `546cfcd`). No note from
  Caleb. A Thursday, `competition` ten commits ahead: no sync. I pushed an "in hand" line
  first (`643ab51`) and fetched before the build and the push.
- **Item:** backlog item 6, a day in the clinic, phase 2c-v: the two ceilings. Its check
  was each of two students under 55% by day 30.
- **Measured first** (a scratch copy of the engine with switches, 100 students over 32
  days, scored on days 28 to 32; "apart" keeps the how-often memory by whether a step is
  named, "pair" remembers the answer beside each step named, "fitted" has a word list from
  the other twenty checklists and has never played; chance 33%):
  - As it stands: "apart" 73% (95% no step named, 64% one named), "pair" 81%, "fitted"
    74% (88%, 68%). The review's numbers of the last run, made again.
  - The openers never asked, so that every question names a step: "apart" 63%, "pair"
    82%, "fitted" 69%. And the pooled "often" goes from 46% to 63%: its 46% had been the
    two forms spoiling each other's memory.
  - Any step with two "not yet" steps asked with no step named half the time: 70%, 66%,
    76%. A quarter of the time: 69%, 71%, 75%. Every time: 81%, 63%, 78%.
  - Both (no openers, half with no step named): 68%, 74%, 71%.
- **Decided: stop closing these by the draw, and do not keep the score.** Nothing came
  near 55%, and the backlog's own stop (two more phases, then practice with no score) would
  have spent another run to arrive here. A right answer in this game cannot tell a student
  who knows the order from one who remembers the key or how visits tend to go. That
  matters only if the number is kept, sent or compared. So it is not: the lock has a
  criterion 11, and the screen is next.
- **Shipped:** `8336b63`. No dependency, no screen, the engine's code untouched (its header
  only).
  - *The harness* plays the three students in section 2c and holds each on both sides,
    and counts the four ways a question comes out (no step named and the answer the first
    of the three, 30%; a step named and the answer the first 26%, the middle 25%, the
    last 19%). One literal is spelled out for the fitted list ("identity" early,
    "disinfect" late); my first guess at it, "greet", is in no other checklist twice, and
    the assertion said so.
  - *The lock*: criterion 11 (no score outlives the day; nothing sent, shown to staff,
    paid in Lumens or compared; the steps missed may be kept, never a count), criterion 10
    and "Out of scope" brought in line, "Known and left" rewritten to the numbers held.
- **The review** (a fresh subagent: the diff, six claims as claims, its own probe over the
  real engine). The students are sound (memory written after scoring, the fit never sees
  its own checklist, every figure made again to the decimal) and the decision is "the
  right, conservative one". Then what I had not seen, all of it in my prose:
  - **My explanation covered 55% of questions.** I had written "the answer is the middle
    of the three, or the first where no step is named". True of those forms and silent on
    two more. And on the middle form the three students are at 53% to 65%: the form I
    cited as the giveaway is the hardest to game. Now all four are stated and counted.
  - **"Apart" knows nothing of order.** I had lumped it with "fitted" as "what the game
    teaches". Where no step is named it goes by the answers and the "not yet" steps being
    two sets (but for one sentence the two eye-drop checklists share, which my "never"
    had missed). Reworded everywhere to what a hit cannot tell apart.
  - **"146 facts learnt by rote" was the wrong count and too kind.** "Pair" holds 214
    keys; at day 30 the key had been met in 78% of questions, and it is right 96% there
    and 29% where not. It is an answer key filling up, and I say that now.
  - **A list of steps I had no source for.** The lock said how an appointment goes
    "(identity, hands, explain, position, measure, record, clean)". Explaining comes
    before hand hygiene in 12 of 16 checklists, and recording and cleaning sit mid-visit
    on average. Cut.
  - **Criterion 11 as first written** could not be tested (an exit by "every way" in an
    open list), asked the fitted list to be beaten while calling it legitimate, named a
    strip that does not say "Practice day", and banned keeping a student's own misses.
    Rewritten: no score, misses may be kept, a kept score needs the lock amended.
  - "Wash hands" is in no checklist: the sentence is "Perform hand hygiene." (17 times).
    Three places quoted it, all older than this run; corrected. With sentences shared
    word for word left out of the fit, "fitted" is 69% (its measure; one clause says so).
  - Its judgement: ship after those fixes. All made.
- **Test first:** the new assertions hold measured numbers, so they could not be seen red
  on the old code. Ten planted faults after the last test edit instead, all
  caught. Six by the new assertions (the memory not kept apart, 46%; the fitted list read
  the wrong way, 20%, or fitted on all 21, 79%; the pair remembered or looked up without
  its step, 33%; the "done" options counted as "not yet"). Four in the engine (no step
  named where no stand fits, the two weights flattened, the openers not asked) by older
  checks that stop the run before the new ones are reached, so what the new bounds would
  say of an engine change is known only from the scratch engine above.
- **Numbers:** pytest 3,150 passed. Logic harnesses 66 of 66. Typecheck, slop detector (34
  sources) and build clean. The harness prints what it did, and: "apart" 72.3% (no step
  named 94.9%, one named 62.7%), "pair" 80.8%, "fitted" 73.9% (87.7%, 68.0%). It takes
  about 50 s on this box (35 s in the last entry).
- **CI:** the run on `8336b63` was a few minutes in when I pushed this entry, which
  cancels it: the run on this entry's commit covers both. I watched that one to its
  result before ending the run; it is the next run's first read all the same, and a red
  one is that run's item.
- Next: item 6 phase 2d, the screen: mock the flow and the door, a critic, then the page.

## 2026-12-24: the ledger carried through, a weighted draw, and two ceilings it did not move (forty-ninth cloud run)

- **Orient:** CI green at `015da66`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I pushed an "in hand" line first (`748ca45`) and fetched before
  each build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2c-iv: a score that means eye care.
- **Measured first, before any design** (a scratch copy of the engine with switches, 300
  students over 60 days; "often" is the student who knows no eye care and remembers how
  often each sentence was the answer, scored on days 28 to 32; chance 33%):
  - As it stood: "often" 55%, a blind word list 66% where no step is named.
  - Wrong options only from steps that are asked: 55%. The stand drawn and not the
    nearest: 55%. Only the nearest "not yet" steps: 60%. Openers never asked: 67%.
  - Weights fitted until every step is a wrong option twice as often as an answer: no
    better, and the fit showed why. 79 of 132 steps could not be balanced by any draw: the
    ledger's lists were short, and many steps asked stood beside nothing.
  - So the lever was the ledger. Its own readings carried through (a before b and b
    before c: a before c) gave 271 more pairs, and with all of them and no other change
    "often" was 46%.
- **Shipped:** `546cfcd`. No dependency, no screen, nothing a student can reach.
  - *The ledger.* I printed every implied pair with both sentences and read them: 156
    are in, 54 are left out and named with the reason in `APART` (the same wipe "before"
    and "after"; a step that comes again for the second eye or with every drop; what may
    be done before the patient is called; "switch on" beside "switch off"; two steps that
    open with the same hand hygiene). A step filed as infection control or patient
    education is still never `done`. `test_a_reading_is_carried_through` holds the ledger
    closed from now on: a new reading must list what it implies or say why not.
  - *The draw.* `settings()` lists every way a question can be set, with its chance, and
    the plan draws one. Every stand that fits can be named (the nearest alone was,
    so 145 of the 276 "done" steps listed were ever shown). A step counts one over the
    number of questions it can stand beside, an eighth of that if it is never asked, and a
    "not yet" step half for each place down the list, three times at most. A dozen
    settings of those numbers came out within a point or two; I took powers of two.
- **The review** (a fresh subagent: the diff, the 177 pairs I had then, six claims as
  claims; its own students on its own seeds, 300 by 100 days; 28 mutants). The engine does
  what its comments say (it worked the rule out again: 1,761 settings, no difference), and
  my numbers held within a point. Then what I had not seen:
  - **Two contradictions in my own reading.** I had left "wipe the occluder" out as later
    than the identity (it may be wiped before the patient is called) and kept "choose the
    occluder" as later than the identity and the wipe as later than the choosing. And I
    had put the tonometer's alignment as `done` at the record, where the same per-eye
    reason had kept three other pairs out. Both fixed; a test holds each by number.
  - Ten arguable pairs (the closing of the eye after each drop, the right eye printed
    before the left is captured, a lens set from the records, "switch on" beside "switch
    off", a patient who speaks before the identifiers are checked). I took all but one
    out: 177 became 156. The one kept: "test the right eye" as `done` at "stop the test".
  - **My 45% is not the ceiling.** Whether a step is named is on screen. The same student
    keeping the memory apart for the two kinds of question: 70% by day 30, 91% where no
    step is named (74% and 93% before: three points). A word list fitted to the other twenty
    checklists: 93% where no step is named, 77% overall, and my halving made it a little
    better where a step is named (67% to 70%). By category, learned: 61% (57%).
  - Ten of its mutants survived. Three were the plan and `settings()` weighing apart: now
    they share one function. Three more are caught by the rule worked out again in the
    harness for every question. Two are in the backlog (the step asked leaning early by
    `roll ** 1.08`, a seed cut to 16 bits).
  - Five comments of mine were stale or false (38 shared sentences is 41; "one in eleven,
    44%" is one in ten, 38%; "by category 48%"; "all the ledger asks" is the 146 with a
    fair question; "memory over many days is not played here"). All corrected.
  - Its judgement: right to ship with the contradictions out and the framing corrected.
- **Decided:** it ships, said as what it is. The engine's header, the harness and the lock
  now give both ceilings beside the 46%. The screen waits for phase 2c-v, and I wrote a
  stop into the backlog: if two more phases do not close the form's tell, the screen ships
  as practice with no score kept.
- **Test first:** the pytest ran red on the old ledger at an assertion, all 21 checklists.
  The engine I wrote before its tests, which is the wrong order: so the new harness was
  run on the old engine (red at "the ways it can be set") and then 25 planted faults after
  the last test edit: 23 caught by an assertion, one alive (the step asked leaning early, in
  the backlog), and the control (a product written the other way) survived.
- **Numbers:** pytest 3,150 passed. Logic harnesses 66 of 66. Typecheck, slop detector (34
  sources) and build clean. The harness prints: met 33.2%, was 33.5%, number 33.8%, length
  39.7%; a sentence met earlier in 10.3% of questions, memory right 37.7% there; by day
  30 "often" 45.9% (54.9%), "ever" 37.0% (40.2%); the blind word list where no step is
  named 43.4% (65.6%); 13% of wrong options are steps never asked (21%). 712 wrong
  options can be met (490), in 1,700-odd settings; the rarest once in 175 askings. 152
  stands (127). The harness takes 35 s (16 s).
- **CI:** run 51635981790 on `546cfcd` was still going when I wrote this, and this entry's
  push cancels it: the run on this commit covers both. Its result is the next run's first
  read, and a red one is that run's item.
- Next: item 6 phase 2c-v, the two ceilings. Then phase 2d, the screen.

## 2026-12-24: one question a patient, and what a review found past it (forty-eighth cloud run)

- **Orient:** CI green at `f7a52a3`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I pushed an "in hand" line first (`c796f1f`) and fetched before
  each build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2c-iii: the order is the tell.
- **Measured first, before any design** (a scratch copy of the engine with switches, 4,000
  days, a student who learns on the even days which kind of option is right and is scored
  on the odd ones; a patient's later questions, chance 33%):
  - As locked (four in order, numbers and tags): 68%, and 96% on the fourth.
  - Tags and no numbers: 61%. Only the first of the three and the step chosen: 58%. Only
    whether the choice was right: 56%.
  - Questions out of checklist order: 71% with numbers, 54% with the lesser verdict. (And
    "Done: step 12" followed by a question about step 3 reads false for one patient.)
  - Two questions a patient and eight patients: 50% and 48%.
  - Two questions that share no step: chance by construction, but Cornea Topography and
    I-Care have no such pair, six more checklists have three or fewer (the auto
    kerato-refractometry: one), and 25 of the 146 questions would never be asked.
  - One question a patient, eight patients: 34%. Every question stays, no draw rule is
    needed, and the verdict keeps its numbers and tags.
- **Decided: one question a patient.** No wording of the verdict closes the tell and the
  structural fix that keeps two questions costs a third of the checklists their variety.
  What it costs is under the review's judgement below, and I took it knowingly.
- **Shipped:** `c5eaa4f`. No dependency, no screen, nothing a student can reach.
  - `PATIENTS` is 8; a visit has one decision worth the patient's minutes, its step drawn
    evenly from what the ledger asks. `DECISIONS` and `drawn`'s fresh-first rule are gone.
  - `pickPatients` draws the procedure and then a case. By case, dilation was in 96 days of
    100 and aberrometry in 16; now each of the 19 procedures with a case is in 41% to 43%.
    The visual field (three fair questions) is booked again: 70 cases.
  - The lock is amended to the new day. No mock: no view is new. The one thing that is
    (the verdict's key going straight to the next patient) is marked unmocked for 2d.
- **The review** (a fresh subagent, the diff and five claims as claims, its own seeds, 26
  mutants, up to 160,000 questions a strategy). In-day memory is at chance (33.4% to
  34.5%, worst place 35.7%); the pick is even (41.3% to 42.8%, 0 differing days over
  2,000 shuffled pools); below `planDay` only comments changed. Then what I had not seen:
  - **The pick and the plan shared a stream.** The roll that chose the day's first patient
    chose that patient's step: chi-square 748 on 113 against an even draw (NCT step 21 at
    0.46 of its share). My evenness test planned one patient alone and could not see it.
    Fixed: `planDay` draws from `seed ^ PLAN`, held by four cases on a four-step toy (one
    stream: the case and the step agree on 240 seeds of 240; apart, 60).
  - **My header overclaimed.** "No step a verdict has printed is on screen again" is false:
    38 sentences are on more than one checklist, 9% of questions show one met earlier that
    day, and memory is right 42% to 46% there. Reworded in the engine, the test and the
    lock, and the test holds both the share and the score on both sides.
  - **Memory over days is the next tell, and part of it is gaming.** By day 30 a student who
    remembers verdict numbers is right 97% (that is the checklist learned by rote: 132
    questions). One who remembers only which sentences tend to be answers: 56% (62% in the
    end), because 21% of wrong options are steps the ledger never asks and the answer is
    the earliest of the three 57% of the time.
  - **Half the questions need no eye care.** With no step named (31%) the answer is the
    opener and a word list written blind is right 76% there; learned on other checklists,
    61% overall. General sense, not a leak, but a high score does not yet mean eye care.
  - A screen that showed a step's category would hand over 48%. Now said at `Facing`.
  - Three of its mutants survived (one step's answer always first; a case drawn by the
    roll cubed; a procedure opening the day more often). Each is now caught: the answer's
    position by step, evenness among a procedure's cases, a tighter bound on who opens.
  - A test that could not fail (the first patient's score is a third by construction) is
    out; "42%" by length was 40%; "one question in six" over 100 words is one in ten.
  - Its judgement: the right repair for the in-day leak, at a price. Practice halves
    (eight decisions), nobody walks a patient through a procedure, the clock is harsher (a
    guesser ends 74 minutes over a 111-minute day), and one press at a critical step marks
    a patient. All four are in the backlog with the screen.
- **Decided after the review:** it ships, with the stream fixed and the claims cut to what
  holds. Phase 2c-iv (a score that means eye care) goes before the screen: the tells left
  are the ledger's, and a screen would only make them playable.
- **Test first:** the new harness on the old engine is red at "one question a patient"
  (with the constant's own line taken out, so it is not the import that fails). Then 21
  planted faults after the last test edit: 20 caught by an assertion, and the control
  (the product written the other way) survived. Two survived on the way: the rest of the
  pool taken in id order (my test collected all three patients, not the third), and one
  stream (my chi-square over 4,000 days read 166 against a bound of 173: I replaced it).
- **Numbers:** pytest 3,128 passed. Logic harnesses 66 of 66. Typecheck, slop detector (34
  sources) and build clean. The harness prints: met 33.3%, was 34.0%, number 34.2%, length
  40.7%; a sentence met earlier in 9.2% of questions, memory right 42.4% there. 490 wrong
  options offered, 146 questions met (132 on real days). The logic test takes 16 s (3.9 s
  before): 10,000 real days, and `pickPatients` reads 70 checklists each time.
- **CI:** `c5eaa4f` green on the first attempt (run 51603248605): pytest, typecheck and build
  with every browser harness, supply-chain audit. It took about 50 minutes, where the last
  three took 36 to 39. I held this entry until it finished.
- Next: item 6 phase 2c-iv, a score that means eye care. Then phase 2d, the screen.

## 2026-12-24: fresh wrong options first, and the tell that is the order (forty-seventh cloud run)

- **Orient:** CI green at `4108cb9`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I pushed an "in hand" line first (`20ff2fe`) and fetched before
  each build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2c-ii: a draw under which "seen
  before" says nothing about "right". I took it before the screen because the lock's
  verdict prints step numbers.
- **Shipped:** `358f12b`. No dependency, no screen, nothing a student can reach.
  `drawn` in `day.ts`: each kind of wrong option is drawn as before, and of what is drawn
  the steps this patient has not been shown (as an option or as the step named done) come
  first. The answer is hidden from nothing. A patient's first question is the old one.
- **What I tried on the way, with the numbers** (2,000 days, 24,000 later questions).
  - *No option shown twice to a patient.* Impossible: I counted every set of four
    questions on every checklist, and on 19 of 20 not one set has twelve different steps
    to show (Aberrometry: 3 sets of 35).
  - *Wrong options as familiar as the answer* (shown beside a shown answer, fresh beside a
    fresh one): 27% and 42%, and three options all shown went from 26% to 43%.
  - *Weights by how many wrong options are shown*, and every fair form of question instead
    of the one the engine takes: a dozen settings, all within a point or two of the plain
    rule. I kept the rule with no numbers in it.
  - *Fresh first* (what shipped): a shown option right 31.8%, a fresh one 35.1% (24.4% and
    47.1% before); the best choice by "shown" alone 35.6% (46.1%). The forty-sixth run had
    tried this first, judged it only by "three options all shown", and passed it over.
- **The review** (a fresh subagent, given the diff and the claims as claims, 5,000 days on
  its own seeds, 24 mutants of its own). The rule holds (0 violations in 102,175 option
  groups rebuilt from the ledger), the first question is unchanged in all 20,000, and
  nothing else in a plan moved. Then what I had not measured:
  - **My balance was a cancellation.** Shown minus fresh is -18 points on a patient's
    second question, -8.5 on the third, +18 on the fourth; by checklist from -50 to +27.
    A student knows which question it is: by "shown" and place, 40.1% (46.3% before).
  - **The larger tell is the order, and I did not move it.** Every "done" is before
    `after`, the answer before every "not yet", and questions come in checklist order.
    "The lowest remembered number past the last answer" is right 61% of later questions
    (53% before) and 97% of fourth ones (92%). "Pick what was 'not yet' before" 50% (41%).
    A table learned from numbers and roles 65% (69%): the ceiling is where it was.
  - The commonest pair of wrong options for a question: 43% of the time (38%). Two
    options never offered (I had found them; its reason for one was better than mine).
  - Tests that could not fail (`best >= 1/3`, two counts), and one mutant alive: a roll
    more a question, since no plan was written out.
- **Decided: it ships, said as what it is.** At every kind of student the review played,
  the best simple strategy is level or lower than before: by "shown" 46 to 36 (40 with the
  place), by roles 57 to 52, by numbers 63 to 61, learned 69 to 65. The costs are the
  repeated pairs and two options. What I had written was false, so the harness's heading
  and the engine's comment now say "partial"; the harness holds the tilt by place under
  42% so a change that worsens it is seen, and one plan is written out. The lock's verdict
  (numbers and tags) is open again, and phase 2c-iii comes before the screen: the screen as
  locked would hand a student 61%.
- **Test first:** the new tests ran red on the old engine at an assertion (step 6 beside a
  question that had two fresh steps). Then 13 planted faults after the last test edit, 13
  caught by an assertion, and the control (the same order by a stable sort) survived.
- **Numbers:** pytest 3,128 passed. Logic harnesses 66 of 66. Typecheck, slop detector (34
  sources) and build clean. The logic test takes 3.9 s (1.0 s before: 2,000 days). No
  browser harness ran: no route imports the engine.
- **CI:** `358f12b` green on the first attempt (run 51570609860): pytest, typecheck and build
  with every browser harness, supply-chain audit. My push cancelled the run on `20ff2fe`
  (the backlog line), and this run covers both. I held this entry until it finished.
- Next: item 6 phase 2c-iii, the order as a tell: concepts for the verdict and for how a
  patient's questions are chosen, a critic, and the lock amended. Then phase 2d, the screen.

## 2026-12-24: an allowance by the words, "not sure" apart, and a rule I took out (forty-sixth cloud run)

- **Orient:** CI green at `ca172db`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I pushed an "in hand" line first (`fba61c0`) and fetched before
  the build and the push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2c: what the engine owed the lock.
- **Shipped:** `a2744e3`. No dependency, no screen, nothing a student can reach.
  - `Decision.allowance` and `allowanceFor(words)`: 10 s and 0.4 s a word over the three
    options and the step named, in fives, 30 to 120, in whole-number arithmetic.
    `planDay(patients, seed, timed)` replaces the flat `ALLOWANCE`; `Day.timed`.
  - "Not sure" costs the clock what a wrong answer costs and is never in `missedCritical`.
    `Summary` has `wrong`, `unsure`, `slow` and `lost` (seconds by cause, adding up to
    `over`); `PatientResult.unsure`.
- **Built and taken out: options a patient has not been shown** (the lock's criterion 7).
  - What I built: a step the patient is asked later is kept out of the options, and steps
    not yet shown are drawn first. I tried "unseen first" alone before it: three options
    all shown stayed at 27%, because the pools are small and fresh steps spent early leave
    none later. Keeping the answers unseen took it from 26.1% to 8.1%, and questions that
    ask a step already shown from 45% to 13.5% (1,000 days, 12,000 later questions).
  - A third rule, a farther stand where the nearest proves nothing unseen, never fired in
    249,000 questions. I cut it before the review.
  - **The review** (a fresh subagent, given the diff and the invariants, 2,000 days, about
    40 mutants of its own) verified my numbers and found what I had not measured: the one
    option a patient had not seen was the right answer 92% of the time (58% before). A
    student who knows nothing and picks what is new scored 67% on later questions (46%
    before); by the numbers alone 39% (51% before); by both 73% (64% before). I had
    closed a leak that needs a memory for numbers and opened one that needs nothing.
    It also found 26 ledger options never offered any more, and the commonest pair of wrong
    options shown 54% of the time (38% before).
  - **Decided:** out. The plain draw is back, byte for byte the old plan apart from the
    allowance (the review compared 16,000 decisions: 0 differ). Criterion 7 is withdrawn in
    the lock with these numbers, and the backlog has phase 2c-ii: a draw under which an
    option's being seen says nothing about its being right. The plain draw is tilted too
    (58% against a chance of 33%), so that item is real work and not a tidy-up.
  - Why not keep it as the lesser harm: remembering that step 9 came before step 11 from a
    verdict a minute ago is the thing the game teaches. Picking the unfamiliar sentence
    is not.
- **What else the review found, and what I did.** Nothing false in the allowance (0
  mismatches in 32,000 questions, four counted by hand) or in "not sure" (22,786 fuzzed
  answers). Mutants of the parts I kept that survived, each now with a test: a tab or a
  line break as a word break, a blank sentence counted as one word, an untimed day taking
  any seconds, and a word count capped at the real data's most (no real question passes
  166 words, 80 s: the way to 120 s went through no plan). Left, in the backlog: a blank
  step can still be offered (from phase 1b).
- **Test first:** I drafted the engine, stashed it and ran the new tests on the old one:
  red, but at the import, which proves little. So the proof is the mutations, in the tree
  with the original written back: 25 planted faults, 24 caught by an assertion, the control
  (the clamp's two ends in the other order) survived as it should. One survived on the way
  (stray spaces counted as words: my test sat four words from a boundary) and one of my
  new tests claimed a 45 s it could not reach; both now sit on the boundary word.
- **Numbers:** pytest 3,128 passed (nothing under `tests/` moved). Logic harnesses 66 of
  66. Typecheck, slop detector (34 sources) and build clean. The logic test takes 1.0 s.
  Allowances over 32,000 real questions: 30 s 28.7%, 35 s 24.8%, 40 s 19.8%, 45 to 80 s
  26.7%; words 13 to 166, median 62. No browser harness ran: no route imports the engine.
- **CI:** `a2744e3` green on the first attempt (run 51550554129): pytest, typecheck and build
  with every browser harness, supply-chain audit. My push cancelled the run on `fba61c0`
  (the backlog line), and this run covers both. I held this entry until it finished.
- Next: item 6 phase 2d, the screen, to the lock (its first build goes to a critic); or
  phase 2c-ii first if the screen's verdict keeps the step numbers.

## 2026-12-24: the clinic day's lock, "The day sheet" (forty-fifth cloud run)

- **Orient:** CI green at `bad49c5`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I pushed an "in hand" line first (`d8ab44d`) and fetched before
  the lock's push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2b: concepts and a lock.
- **Shipped:** `158852e`, the lock in `docs/design-locks.md` and the backlog. No code, no
  screen, nothing a student can reach. No test was written first: nothing that runs changed.
- **The concepts** (`.tmp/clinic-concepts/mock.html`, on sixty real days from the engine,
  in the token file's colours and the three faces): A, the patient in the chair with a
  clipboard; B, the appointment sheet with the question on a rail under the done step; C, a
  dark LED queue board with a countdown ring. Four states each at 390x844 and 1440x900.
- **Measured before the critic.**
  - Words on screen a question (the done step and three options), 16,000 questions: median
    62, 90th percentile 131, most 166. At 200 words a minute 17.4% cannot be read in the
    engine's flat 30 s; at 150, 28.6%.
  - The fold at 390x844, 960 questions each: A 28% need a scroll, B 54%, C 17%. At 390x700:
    87%, 99%, 63%. A verdict drawn under the question: every one, in every concept.
- **The critic** (a fresh subagent, given the files, the mocks and the numbers, told to
  print real questions and read the words over each; it read 52). None of the three fit to
  lock. What it found, and what I did with each:
  - My heading, "Still to do: which of these comes first?", is false for the 45% of
    questions with a "done" option: read plainly it picks the done step. **Taken:** two
    headings by form, both in the lock.
  - No "Done" line reads as "nothing has been done" (step 7 asked with six behind it).
    **Taken:** a state line always. Its "Partway through the checklist." is false at a
    checklist's first step, so I added "Nothing is done yet." for that case.
  - "First to do" on the right answer teaches a false neighbour. **Taken:** "first of these
    three", and "other steps may lie between" in the question and the verdict.
  - The flat 30 s. **Taken:** its rule, 10 s and 0.4 s a word in steps of 5 s, between 30
    and 120. A bar and no numbers; "10 seconds left" said once; a "No timer" choice. I did
    not tie "No timer" to reduced motion as it proposed: that setting is about movement.
  - "Not sure" costs exactly a wrong answer, so a guess beats it. **Decided:** it costs the
    time and is never a critical step missed. The engine says otherwise today.
  - "Not safe" beside a patient's name is a clinical-sounding claim the checklists do not
    make. **Taken:** "critical step missed".
  - 26% of a patient's later questions show three options already shown and numbered in
    that patient's earlier verdicts. **Taken** as a criterion; the engine owes it.
  - Its ranking: B, then C, then A. Take B's rows and rail, C's board as words, A's ticket
    line; drop the drawn patient, the dark ground, the ring, the sheet above a question.
- **The merge, mocked and measured after the review** (concept D in the same file, 480
  questions a size): the strip is 38 px; at 390x844 8% of questions need a scroll (38 of
  480), at 390x700 41%, with 279 px of options in view at worst; NEXT is on screen for every
  verdict at 390x844, 390x700 and 320x568; no sideways overflow. The critic did not see D.
- **Decided, and why.**
  - *The route is `/cases/day`* and the door a secondary key in the waiting room: six tabs
    are the most a 320 px phone holds at 44 px, and the day's patients are that room's.
  - *The verdict cites step numbers, not quotes.* The list under it has every sentence
    whole; "Step 9 comes before step 11." is one line where two quotes were ten.
  - *The engine's three debts are a phase of their own (2c)*, before the screen: each wants
    a failing test, mutations and a reader, and this run was the lock.
- **Numbers:** no gate ran: the change is two Markdown files, and `/verify` names nothing
  for that. Mock screenshots: 42 of mine. The fold loops loaded 20,160 pages.
- **CI:** `158852e` green on the first attempt (run 51532440068): pytest, typecheck and build
  with every browser harness, supply-chain audit. My push cancelled the run on `d8ab44d`
  (the backlog line), and this run covers both. I held this entry until it finished.
- Next: item 6 phase 2c: the allowance for each decision, "Not sure" apart from a wrong
  answer, and options a patient has not been shown, each test first.

## 2026-12-24: a question names one step as done (forty-fourth cloud run)

- **Orient:** CI green at `a2aedf6`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I pushed an "in hand" line to the backlog first (`166a251`) and
  fetched before the build and before each push: nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 2. I took its first constraint alone
  and called it phase 2a: the engine says where the student is. The concepts wait for it,
  because every mock would have been drawn on questions that were not fair.
- **Shipped:** `d44aa29`. No dependency, no screen, nothing a student can reach.
  - `Decision.after`: one step the ledger lists as done at the step asked, or null.
  - A "done" option stands only beside an `after` that the ledger reads as coming after
    the option: `after`'s own entry lists it as done, or its entry lists `after` as not
    yet, by what is left of those lists on the checklist in hand. I call the pair a stand.
  - The forms: one "not yet" and one "done" where there is a stand (the nearest to the
    step asked); else two "not yet", with the last of the step's "done" named; else two
    "done" of the nearest stand that proves two. A step with none of these is not asked.
  - `candidates` now says what the ledger still reads of a step, stands included, and
    `askable` says whether that makes a fair question. `Facing.done` is gone; `Facing` and
    `Miss` carry `after`. A step the ledger lists twice counts once.
- **Decided, and why.**
  - *Why a "done" option needs proof.* A student who knows D must come before N cannot
    tell whether D has been done. If it has not, D is the answer; if it has, N is. Saying
    "everything before is done" does not help: it is true in both cases.
  - *Why one step and not the list.* Every step before the one asked would give the
    option away and print rows the ledger never shows. One step the student must reason
    from is a question; a list to match against is reading.
  - *Why the proof is the ledger's and not the checklist's order.* Order inside a
    checklist is often free. Only a pair somebody read is a pair I can hold a student to.
  - *`after` is from the step's own "done" list*, so it is a step already read as fit to
    stand beside the step asked. A wider rule (any step read as before it) found more
    stands and would have named Amsler 8 beside 11, which the ledger says never meet.
  - *Four questions and two patients are the price.* Amsler 11, Cornea Topography 7,
    I-Care 12 and Humphrey 13 have no fair form, and the visual field falls to three
    questions: its two cases are not booked. The last run brought it in; this one takes it
    out again. An unprovable "done" was a question with two right answers, and one more
    reading in the ledger brings each back. I did not make that reading in passing.
- **The review** (a fresh subagent, given the diff and the invariants, told to print every
  question and read it; 4,000 seeds a checklist, 34,000 fuzzed ledgers, about 40 mutants).
  No must-fix. It found no "done" option that could be undone given `after`, no `after`
  among the options, no near twin, and no "which comes first" with two answers. It did find:
  - My comment worded the question "you have done this, what comes next", and that is
    often untrue. I had drawn the stand at random for variety: 29% of "done" questions
    named a step that was not the last one done, 3.5 steps from the answer. The fall-risk
    score after "history of falls", with four assessments unmade. **Fixed** in two parts:
    the stand is the nearest that fits, and the header says what a screen may claim ("this
    is done; of these, which is still to do and comes first") and what it may not. The
    fall-risk case stays, its only stand, so the wording is the lock's first decision.
  - Comments that said more than the code: "(a last step)" for any step with nothing read
    as after it, "the last step behind" for the last of its "done", and the removal of
    `Facing.done` described as a guard when a screen can still read `patient.steps`.
    **Fixed**, each to what is true.
  - Three mutants of its own that passed: a miss naming the checklist's first step, a
    two-"done" question naming the last "done" and not its stand, the last "done" taken by
    number. And `facing().after` checked on real data only where it was null. **Fixed:**
    each has a test, and every question of sixty random days checks the step named.
  - A ledger list naming a step twice gave an option twice. **Fixed** in the engine; the
    pytest already forbids it in the real ledger.
  - Kept, in the backlog: six sentences that read oddly as "done", and what got worse.
- **Test first:** I rewrote the test's first two sections, worked the stands out again in
  it from the file, and watched it fail on the old engine at the first checklist. Then the
  engine. Mutations in the tree with the originals written back: 34 planted faults, 33
  caught, the control (the two ends of a reading tried in the other order) survived as it
  should. Two survived on the way and each got a test: a "done" option not drawn, and a
  step with nothing after it taking a stand that proves one.
- **Numbers:** pytest 3,128 passed (no change: nothing under `tests/` moved). Logic
  harnesses 66 of 66. Typecheck, slop detector (34 sources) and build clean. The logic test
  takes 1.3 s. Of the 150 ledger questions: 43 can be two-sided, 78 two "not yet", 25 two
  "done", 4 not asked; 127 stands. Over 1,000 picked days (16,000 questions): 28% two-sided,
  53% two "not yet", 19% two "done"; 71% name a step, on average 2.95 steps before the one
  asked. 68 of 70 cases can be booked. No browser harness ran: no route imports the engine.
- **CI:** `d44aa29` green on the first attempt (run 51513248706): pytest, typecheck and build
  with every browser harness, supply-chain audit. My push cancelled the run on `166a251`
  (the backlog line), and this run covers both. I held this entry until it finished.
- Next: item 6 phase 2b: concepts on real questions with `after` shown, a critic, the lock.
  The lock's first decision is the question's wording.

## 2026-12-24: the clinic day asks only from a ledger read by hand (forty-third cloud run)

- **Orient:** CI green at `01393b8`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I fetched after picking, before the builds and before the push:
  nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 1b: the ledger of what may be asked.
- **Shipped:** `8339169`. No dependency, no screen, nothing a student can reach.
  - `frontend/src/components/clinic/asks.json`: for each of the 21 checklists, the steps
    that may be a question, the steps that may stand beside each as "not yet" or "done",
    the sentence of every step named, and a note of what is left out and why. I printed
    all 388 steps and read them. 150 questions, 713 options, 185 steps named.
  - `day.ts` asks only from it. `candidates` and `askable` take the procedure's name; a
    named step stands only where the checklist in hand has that number, says the ledger's
    words there (capitals and spacing aside) and says them once, and a step beside a
    question only on the side of it where the ledger read it. A question left with fewer
    than two beside it is not asked. The category rule, `phase` and the phase file are gone.
  - `tests/cases/test_clinic_asks.py` (68 tests) holds every quote to the snapshot, the
    order, the floors, and by number what the review took out.
- **Decided, and why.**
  - *Explicit lists, not a better rule.* The last review showed that a rule over categories
    cannot read a sentence. Every pair is written down, so every pair can be read.
  - *The words are in the ledger, not a hash of them.* 47.7 kB, 9.6 kB gzipped, in the
    clinic route's own chunk when there is one. A reader of the ledger sees what the
    student would, and a diff shows a changed reading.
  - *A changed sentence drops out in the engine, not only in the test.* The pytest holds
    the snapshot; the live checklists are the database's, which I never touch. So the
    engine compares the words itself.
  - *Phases went.* With the pairs written by hand the engine needs no phase, which is also
    how the Humphrey visual field (no procedure phase) can be asked. I deleted
    `_clinic_phases.json` and `test_clinic_day_phases.py`: they held a file nothing reads now.
  - *Two critical, two others.* Critical-first asked the lens meter the same four steps
    every time and never a measuring step of tonometry. Now the lens meter's one other step
    is always asked with three of its four critical ones, and tonometry asks 12, 15 or 16
    on more than a third of days.
  - *Rows of a list that are whole sentences may stand beside a step and are never asked*
    (the interview's questions, the fall-risk score sheet). They have no place among
    themselves, and against "identify the patient" or "record the summary" they plainly do.
  - *Not done:* the pick by procedure, separate seed streams, the cost of a miss on a long
    case. In the backlog under phase 1b. The ledger and its review were the phase.
- **The review** (a fresh subagent, given the files and the invariants, told to print every
  question and read it). I took out everything it called must-remove and most of what it
  called arguable:
  - Tonometry's "take around three readings" (17) beside "press the measurement switch"
    (16): the same act, and step 20 says it again with a condition. 17 is never shown now.
  - Six critical questions that turned on one word: a wipe "before the start" with the
    same wipe "after the procedure" beside it. No twin stands beside its twin.
  - "Record the readings" as not yet due while the second eye is tested, and a test of
    "each eye" as done while one eye may be to come.
  - Interview questions and score-sheet rows as questions; two Humphrey headings; a
    standard ("ensure the sharpest image"); hand hygiene with a second half that holds
    during the drop; "comfortable after" beside a step the operator does alone.
  - Preparation (wiping, drawing up drops) with "identify the patient" as done: a machine
    may be wiped before the patient is called.
  - 39 places where my `about` was false ("introducing is never done"), stale notes in
    `left`, "393 steps" for 388, "critical first" for an order that decides nothing.
  - Six engine mutants and ten ledger mutants of its own that passed my tests. The six are
    caught now. The ten are content: the pytest's docstring says it holds floors and not
    fairness, and the entries the review took out are pinned by number.
  - Kept, and listed in the backlog as arguable: "remove glasses if worn", a row of two
    checks, a step that names its choices, a manner of listening.
  - Its sharpest point is not fixed and cannot be here: a "done" option is fair only if the
    screen says where the student is. That is phase 2's first constraint, in the backlog.
- **Test first:** the pytest failed on the missing ledger, then caught one of my own
  entries ("remove glasses", filed as patient education, offered as done). The logic test
  failed on the old engine at its import. I wrote the engine before its test, against the
  playbook, and ran the test on the old engine afterwards to see it fail. Mutations, in a
  scratch copy so the reviewer's files stayed still: 90 planted faults, 87 caught, three
  controls survived as they should (a memo never filled, two fills whose order decides
  nothing, a reordered `words`). Four survived the first run and each got a test.
- **Numbers:** pytest 3,128 passed (was 3,062: 68 new, 2 gone with the phase file). Logic
  harnesses 66 of 66. Typecheck, slop detector (34 sources) and build clean. The logic
  test took 7.6 s until sentences were normalised once each, and 1.2 s after. A probe page
  showed the production build takes `import ... with { type: "json" }`; it was deleted
  before the real build. No browser harness ran: no route imports the engine.
- **CI:** `8339169` green on the first attempt (run 51497069411): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 6 phase 2: concepts for the screen, a lock, then the screen. Its first
  question is how the screen says where the student is without printing `facing().done`.

## 2026-12-24: the clinic day's engine, and a question rule that is not fair yet (forty-second cloud run)

- **Orient:** CI green at `af505af`. No note from Caleb. A Thursday, `competition` ten
  commits ahead: no sync. I fetched after picking, before each build and before the push:
  nobody else pushed during the run.
- **Item:** backlog item 6, a day in the clinic, phase 1: the engine in plain TypeScript.
- **Shipped:** `85d88df`. No dependency, no screen, nothing a student can reach.
  - `frontend/src/components/clinic/day.ts`: `pickPatients`, `planDay`, `open`, `facing`,
    `answer`, `clock`, `waiting`, `summary`. A patient is a case with the checklist it
    names and the server's phases. Four questions a patient, three options each, a clinic
    clock in seconds.
  - `frontend/tests/clinic_day_logic.mjs`, against the 21 snapshot checklists and the 70
    cases that name one. `frontend/tests/_clinic_phases.json` gives it the phases, and
    `tests/cases/test_clinic_day_phases.py` holds that file equal to `assign_phases`, so
    the split is never written a second time in TypeScript.
- **Decided, and why.**
  - *The question is "what comes next?", and the wrong options are from another phase.*
    Every word is a step of the same checklist, so nothing is made up. Inside a phase the
    order is often free (Ishihara 2 to 5), so a step of the same phase is never offered.
  - *A perfect day ends on time.* A question's share is the case's `estimated_minutes`
    over its questions. A wrong answer costs the share again, a slow one (past 30 real
    seconds, or never with no allowance) too. The patients behind wait exactly what was
    lost. Nobody is cut off at closing: a student sees every patient, and the lateness is
    the consequence.
  - *The order of the queue is the booking's.* Choosing who is called first needs an
    urgency for each case, and only five cases state one. I did not read urgency out of
    free text. It is phase 1c, with a ledger of quotes.
  - *Scoring is plain.* Right of asked, and a critical step missed marks the patient not
    safe. The station grades steps performed, not their order, so the header says this is
    the game's rule borrowed from the station's, not the station's.
  - *The engine shipped though its question rule is not good enough.* See the review. The
    clock, the queue and the summary are right and tested; the rule that picks content is
    a floor. The module's header says in capitals that no screen is built on it before a
    ledger read by hand, and the backlog puts that ledger (phase 1b) before the screen.
- **The review** (a fresh subagent, given the files and the invariants, not my view). It
  printed every candidate of every step and read them. What it found, all now in the
  backlog under phase 1b:
  - Rows that are pieces of a list ("Patient Name", "Before touching a patient") are asked
    in 95% of Biometry patients and 99% of Cirrus OCT patients, being critical.
  - The Humphrey visual field has no step filed as the procedure, so its "phase 1" ran to
    the cleaning after the test and every question had the same two wrong options.
    **Fixed:** a checklist without all three phases is not asked (68 of the 70 cases left).
  - Seating steps offered as "not yet" against preparation that could rightly follow; a
    "done" step that comes again in the asked phase (Lens Meter 3 and 4 beside 8, on every
    Lens Meter patient); conditional and "Demonstrates knowledge" rows; a sentence in two
    checklists that says "distance vision readings" where it cannot mean it.
  - Thirteen mutants of its own survived my test. **Fixed:** all thirteen are caught now
    (a critical step missed by a wrong choice, `over` with the clock already past the
    day's end, a miss on the third patient, an allowance other than 30, zero seconds, the
    error's type, steps numbered out of order, the draw of the wrong options, FNV to the bit).
  - False claims in my comments ("the station's two rules", "fair by the checklist's own
    shape", "holds every rule"). **Fixed.** Minutes that are not a positive whole number and
    a patient booked twice are refused.
  - Not fixed, in the backlog: critical first makes small fixed sets; Dilation is in 72%
    of days; one seed feeds both the pick and the plan.
- **Test first:** the test failed on the missing module, then on my own wrong guess that
  the first four cases were 15 minutes each. The Humphrey rule was written into the engine
  and the old test failed on it before I changed the test. Mutations: 68 planted faults,
  68 caught, the control (a comparison that differs only for equal ids) survived, every
  mutant imported. After the review's test edits I ran all of them again.
- **Numbers:** pytest 3,062 passed (was 3,060). Logic harnesses 66 of 66 (was 65).
  Typecheck, source lint, slop detector and build clean. The logic test took 37 s when
  first green and 2.2 s after the engine stopped normalising every step's words for every
  question. `pickPatients` over 70 cases 1.9 ms, `planDay` of four 0.4 ms here. All 372
  steps of the 20 checklists that are asked pass the phase rule: that it refuses nothing
  is the measure of how little it knows. No browser harness ran: no route imports the file.
- **CI:** `85d88df` green on the first attempt (run 51480466862): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 6 phase 1b, the ledger of what may be asked. The screen waits for it.

## 2026-12-23: the board and Home's strip read consent once (forty-first cloud run)

- **Orient:** the fortieth run had pushed `78ae6c0` ten minutes before I began and was
  watching its CI; it finished green, and its journal (`9b6db86`) landed within a
  minute of my push. No note from Caleb. A Wednesday, `competition` ten commits ahead: no sync.
  Fetched again after picking, after committing and before pushing: nobody else was on
  item 5. I held the push until its CI had finished, so as not to cancel it.
- **Item:** backlog item 5, one consent read on `/api/leaderboard`.
- **Shipped:** `56f8db1`. No dependency, no frontend.
  - `student.py` and `home.py`: each route reads `student_consent` once and hands the rows
    to `get_active_leaderboard_profiles(consent=)`, the parameter the Monday result
    already uses. Two lines each.
- **Decided, and why.**
  - *Home too.* The item named the board. Home's league strip had the same two lines and
    is opened more often, so the same change and the same test went there.
  - *The staff feed waits.* `admin_activity` has the same double read. It is staff-only
    and wants a count test of its own: it leads what the item left in the backlog.
  - *Two older tests changed, and how.* Consent is read first now. The two tests of a
    board that is down stubbed only the read that failed, so under the new order each
    would have reached for the real client and failed the suite's guard. Each now stubs
    consent and takes every read in turn as the one that is down (three cases on the
    board, two on Home), with the assertions they had. Both pass on the old code as well.
  - *No review by a subagent.* Four lines of code, a parameter that already had its own
    test, and mutations below. I read the old and new order of reads against each other.
- **Test first:** both count tests failed on the untouched routes with "consent scanned
  2x". Then seven mutations on the fix, files written back after each: a second read on
  each route, nothing handed in on each route, names taken from a second read on each
  route: six caught. The control (a copy of the rows handed in) survived, and every mutant
  imported.
- **Numbers:** table reads a request on `/api/leaderboard` and on Home's strip: 4 (were 5;
  consent 1, was 2). pytest 3,060 passed (was 3,055), twice. No frontend gate ran here:
  no file under `frontend/` is in the change.
- **CI:** my own run on `56f8db1` (51459440187) was cancelled by the fortieth run's journal
  push. The run on `9b6db86` (51459456323), which holds my commit and that journal, was
  green on the first attempt: pytest, typecheck and build with every browser harness,
  supply-chain audit. I held this entry until it finished.
- Next: item 6, a day in the clinic, phase 1 (the simulation engine in plain TypeScript).

## 2026-12-23: a second try's line is one line on a phone (fortieth cloud run)

- **Orient:** CI green at `54730fe`. No note from Caleb. A Wednesday, `competition` ten
  commits ahead: no sync.
- **What went wrong first.** I picked item 4 phase 9 and fetched after picking, at 20:35.
  The thirty-ninth run pushed the same phase (`a338888`) at 20:39. I did not fetch again
  before my builds, and built all of it: the rule in `queue`, the screen, the harness, a
  review, a planted fault. I found out at 21:34, when I fetched for the sizes. By the
  playbook I dropped my design whole and took what phase 9's own review had left open.
  About an hour of the run was the duplicate.
- **Item:** three of phase 9's leftovers, each of which my dropped work had an answer for.
- **Shipped:** `78ae6c0`. No dependency.
  - `VisionScreen.tsx`: the second try's line is "Missed earlier this round." (then "This
    is another view." where it is). Two comments that said a private window keeps nothing
    now say what `set` can tell and what it cannot.
  - `vision_assert.mjs`: every second try in section 7 is held to one line at 390 px, 5 px
    or more narrower than its row.
  - The lock's phase 9 section has the change under "The sentence", with its measure.
- **No concepts:** one sentence is shorter. I looked at it at 390x844 and 320x568.
- **Decided, and why.**
  - *The shorter line.* The run before mine wrote that the longer line was two lines "as
    the old one was". I measured the longer one on a served build: two lines at 390 with
    the other view said, the lower edge of "Not sure" 17 px under the fold with one row of
    three-line names. Phase 3c gave the hint the count's line so that the fifth answer
    would keep its own. "Missed earlier this round. This is another view." is one line
    there, 51 px narrower than its row. It loses "You" and "this one"; under "Second try 1
    of 2" neither is missed.
  - *Not fused.* Nothing of my `queue`, my row's words ("Another day") or my harness
    scenarios went in. Theirs are on the branch and green; mine were a second design.
  - *The private window stays a limit.* I corrected the comments. Whether a page can tell
    such a window is not looked into, and the backlog says so.
- **Seen failing.** A build of their screen with the old line and one planted fault (the
  wait decided again at every answer, `ok || d.waits`): the harness failed at the three
  second tries' lines, at two fits (`lines: 2`), at the blocked device's line, and then at
  their step "the device holds again while the second try is answered", which the
  thirty-ninth run had not seen fail. It is caught by a wait that cannot end: the screen
  throws when the second try is answered.
- **My own check was wrong once.** The fit first read the room to the row's right edge.
  The short form sits beside the count, flush right, so it read 0 and failed in one run of
  two (the round is the clock's: the first run drew no one-view condition among its
  misses). It reads the text's width against the row's now.
- **From my dropped review** (a fresh subagent on my design; 25,959 states against the old
  `queue`, 750 rounds through a model of the screen's `answer`): no fault in the rule. What
  carries over is in the backlog: the private window, the round across midnight, and that
  no harness step plays a round with the session ended.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,055 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  65 of 65. Source lint and the slop detector clean. The vision harness 778 of 778 (was
  775), three runs of three with the corrected measure. The craft gate and the
  route-styles harness passed. `/vision`'s first load is 810.1 kB of script raw (254.6
  gzipped) and 102.7 kB of styles (21.1): unchanged to the decimal.
- **CI:** `78ae6c0` green on the first attempt (run 51452735945): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 5, one consent read on `/api/leaderboard`, unless the run that began at 21:34
  has shipped it; then item 6, the clinic day's engine.

## 2026-12-23: a second try says which miss, and the last miss alone waits (thirty-ninth cloud run)

- **Orient:** CI green at `2ab5d65`; the docs push after it (`54730fe`) was running when I
  began and finished green. No note from Caleb. A Wednesday, `competition` ten commits
  ahead: no sync. Fetched again after picking, before the review, before the last harness
  runs and before pushing: nobody else was on it.
- **Item:** backlog item 4, phase 9: a second try says which miss it means, and a lone
  miss of the tenth patient waits for the next day.
- **Shipped:** `a338888`. No dependency.
  - `drill.ts`: `queue` takes `waits`. With it, the last patient missed and no other is
    not asked again. One line.
  - `VisionScreen.tsx`: an answer writes to the device first, and the round is made from
    whether the tenth answer's write was read back. The second try's line is "You missed
    this one earlier in this round." A miss with no second try reads "Second try: Waits
    for the next day you practise" in the score.
  - The lock has a "Built (phase 9)" section; two of phase 3c's lines point to it.
- **No concepts:** one sentence changes and one row gains a value. I looked at both at
  390x844 and measured them at 320x568 and 1440x900: the longer line is two lines on both
  phones, as the old one was, so nothing under it moves.
- **Decided, and why.**
  - *Only where the miss is kept.* The backlog said "now that something is kept". Where
    the write fails or is not read back, no next day would ask the miss, so there it
    comes back at once as it always did. The round decides from the tenth answer's own
    write, once.
  - *Only the last, and only alone.* That is the one case with no question between a miss
    and its second try. The ninth missed alone has one patient between and stays.
  - *The row's words.* I wrote "The next day you practise", the kept line's own words. The
    reviewer read it as an instruction, or as a second try that had happened: "Waits for
    the next day you practise".
  - *The drill rests here.* Nine phases in, what is left of it is small or needs concepts.
    The next run takes item 5.
- **Independent review** (a fresh subagent, given the diff and ten invariants, not my
  conclusions; it compared the old `queue` with the new 50,032 times: 462 differ, every
  one the kept last miss alone; 69,304 answers through the screen's own rule with the
  write holding always, never and at random, nothing already asked ever changing; 3,200
  next-day rounds, all asking the miss early; six scenarios on the served build; 11 mutants
  of its own). No fault in the code. Fixed:
  - **Three of its mutants passed my test.** The tenth's second try dropped when two or
    more others were missed; "the last answered" in place of "the last patient"; `waits`
    changing a second try before ten are answered. Section 10 had only the cases the rule
    names. It now plays random answers (three miss rates, with and without an owed miss,
    second tries answered) and holds kept and not kept to the same round at every length
    but for the one patient: 37,083 comparisons. All three are caught.
  - **"Never follows its own answer"** in the lock's heading and rule 12 was false where
    nothing is kept. Both say where.
  - **"Signed out"** is not a state the screen can be opened in. The lock says a session
    that ended mid-round.
  - The harness had only a device that throws. It has one that takes the write and holds
    nothing, and that holds again while the second try is answered; the row's fit is read
    at 320 px too.
  Left, in the backlog: the rest, with the reviewer's three limits (a record cleared after
  the tenth answer, a private window, a round across midnight).
- **Test first:** the logic test failed on "the last patient missed alone, and kept, is
  not asked again" with the modules untouched. The harness failed on the old build at five
  checks (three second tries' lines, the blocked device's line, the key under the verdict)
  and then at a wait that could not end. 12 mutations of the rule on a scratch copy, run
  again in full after the review's fixes: 12 caught, the control survived. One fault
  planted in a build of its own (the round waits whether or not the write held): the
  harness caught it at "there is a patient more". Not seen failing: the step where storage
  holds again for the second try.
- **A timing check failed once.** The first run on the new build took 424, 424 and 619 ms
  to repaint the distortion at 4x CPU slowdown (bound 500), with nothing else running;
  five later runs took 15 to 139 ms. No pixel code is in the change. It is in the backlog.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,055 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  65 of 65. Source lint and the slop detector clean. The vision harness 775 of 775 (was
  751), four runs of four after the review's fixes. The craft gate and the route-styles
  harness passed. `/vision`'s first load is 810.1 kB of script raw (254.6 gzipped) and
  102.7 kB of styles (21.1): unchanged to the decimal.
- **CI:** `a338888` green on the first attempt (run 51433078837): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 5, one consent read on `/api/leaderboard`.

## 2026-12-23: a record a student, not one a device (thirty-eighth cloud run)

- **Orient:** the run before mine had pushed `cbbf1ad` nineteen minutes earlier and was
  still watching its CI; it finished green and its journal (`cb5abaf`) landed while I
  built. No note from Caleb. A Wednesday, `competition` ten commits ahead: no sync. Fetched
  again after picking, during the review and before pushing: nobody else was on phase 8.
- **Item:** backlog item 4, phase 8: one record a student, not one a device.
- **Shipped:** `2ab5d65`. No dependency.
  - `kept.ts`: `put` writes the device's record: mine as it was, and under `others` each
    other student's mark and misses as read, the one who answered last first. `readKept`
    reads the first record with my mark, wherever it is. `STUDENTS` is 8.
  - `VisionScreen.tsx`: an answer writes with `put`. Two lines of code and a comment.
  - The lock has a "Built (phase 8)" section; one of phase 4's lines points to it.
- **No concepts:** nothing new is drawn and no sentence changes.
- **Decided, and why.**
  - *One key, with `others` beside the old record,* not a map and not a key a student.
    With one student the bytes are the ones phases 4 and 7 wrote, and an old record needs
    no migration: it is read as it was and moves beside the next student's at their answer.
  - *Eight students' misses, least lately answered goes first.* A phone passed round is a
    handful of students; a shared tablet must not grow a record for everyone who tried one
    round. The number is mine and unmeasured, and the lock says so.
  - *Nothing kept takes no place,* beside the record or as its own.
  - *What is carried is what can be read:* a mark of the shape `whoOf` makes, and misses of
    the conditions asked. And no more than nine records are read.
  - *No expiry yet.* The reviewer's best idea (drop another student's record whose newest
    miss is older than some days) needs a number I have no ground for. It leads what the
    phase left in the backlog.
- **Independent review** (a fresh subagent, given the diff and eight invariants, not my
  conclusions; it compared the old `readKept` with the new 1,600,000 times: 18,305 differ,
  every one a record with `others` holding my mark, none without; 200,000 one-student
  writes, no byte differing from the old; 300,011 ids, no mark outside the pattern; a model
  of 14 students over 180,000 answers; 19 mutants of its own). Three must-fixes, all fixed:
  - **A student with nothing kept pushed another out.** Eight students each with a miss,
    a ninth gets their first patient right: the first student's miss was gone. In its model
    6,983 of 180,000 answers pushed someone out with fewer than eight holding misses. An
    empty record now takes no place of the eight.
  - **Two sentences in the lock and the comment were false because of it** ("takes no
    place", "past eight"), and no test held either. Rule 11 has the case now.
  - **"Each in the backlog"** with the backlog not in the change: the same must-fix as the
    run before mine, whose lesson landed after I had written the sentence. It is in the commit.
  Should-fixes, fixed: reading was quadratic in a record planted by hand (100,000 marks:
  30 s at every answer), now nine records are read and no more; "never changes them"
  overstated the carry; five limits the lock had not listed; an upper-case mark, a record
  inside a record and which seven survive a hand-filled device were untested. In the
  harness the second student now signs in a day after my miss, so reading my record as
  hers would show in her round, and the first student is back two days on: "2 days ago" is
  read from the screen for the first time.
  Left, in the backlog: the rest.
- **Test first:** I exported a `put` that wrote the old record first, so the logic test
  failed on its case and not at import: "the first student's are still on the device" read
  nothing. The harness failed on the old build at five of its six new checks (the sixth, a
  second student's round is nobody else's, is true of the old build too). Then 25 mutations
  of `kept.ts` on a scratch copy, run again in full after the review's fixes: 22 caught, the
  control survived. Two survivors are the same program: the last record with my mark (marks
  are already one each when read), and room for nine beside an empty record (nine are never
  read). The empty-handed ninth was not seen failing before its fix; its mutant is caught.
- **Looked at:** nothing. No pixel and no word differs.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,055 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  65 of 65. Source lint and the slop detector clean. The vision harness 751 of 751 (was
  745), once before the review and four runs of four after its fixes. The craft gate and
  the route-styles harness passed. `/vision`'s first load is 810.1 kB of script raw (254.6
  gzipped) and 102.7 kB of styles (21.1): all unchanged to the decimal. The largest record
  a device can hold is about 7 kB.
- **CI:** `2ab5d65` green on the first attempt (run 51400437070): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 9, a second try says which miss it means, and a lone tenth miss waits
  for the next day.

## 2026-12-23: a kept miss comes back on another view (thirty-seventh cloud run)

- **Orient:** CI green at `2d65ab9`; the docs push after it (`a732c35`) was still running
  when I began. No note from Caleb. A Wednesday, `competition` ten commits ahead: no sync.
  Fetched again after picking, before the review, after it and before pushing: nobody was
  on it.
- **Item:** backlog item 4, phase 7: a kept miss comes back as a second try does.
- **Shipped:** `cbbf1ad`. No dependency.
  - `kept.ts`: a miss is kept with the view its first asking was on and the condition
    answered ("Not sure" keeps no answer). `readKept` reads each only where it is one;
    `owed` gives the misses, not their ids.
  - `drill.ts`: `round` and `queue` take the misses. An owed one opens on another view
    than the one kept, where the condition changes more than one, with the condition it
    was mistaken for among the four.
  - `VisionScreen.tsx`: the round's state holds the misses. No word and no rule of the
    screen changes.
  - The lock has a "Built (phase 7)" section; one of phase 4's lines points to it.
- **No concepts:** nothing new is drawn and no sentence changes.
- **Decided, and why.**
  - *The second try's rule, a day later.* Another view asks whether I know the condition
    or the picture I last saw it in; the answer once given beside it makes me tell the two
    apart. It was already the rule inside a round.
  - *An old record is asked as it was, and not rewritten.* A record with an id and a day
    gives the very round it gave before: one of seed 7's is spelled out from the old file.
  - *What cannot be used is as none,* and the miss is still asked: a view the condition
    leaves clear, an answer alike to it (it could never have been an option) or never asked.
  - *One view and one answer are kept,* the last first asking's. Every view missed on would
    make the third day better and the record a list; it is in the backlog.
  - *The cue is written down, with its number.* The answer once given is always among the
    four, in silence. The reviewer measured it and the lock says it; I did not blunt it in
    this phase, because offering it only sometimes also loses some of the telling apart.
- **Independent review** (a fresh subagent, given the diff and ten invariants, not my
  conclusions; it compared `round` and `queue` with the old file 52,091 times with nothing
  kept beside the ids, none differing; 10,011 kept misses over 4,000 seeds, none on the
  view missed; 8,052 kept answers, all among the options; 3,000 junk records, none thrown,
  none unfair; 21 mutants of its own, 20 caught). Three must-fixes, all fixed:
  - **The lock said its limits were in the backlog** and the backlog was not in the change.
    It is now, in the same commit.
  - **The harness's heading said the other tab's record is asked from.** It never is: it is
    today's. The heading names the full disk's alone.
  - **"A view the condition leaves clear is as no view" was tested on presbyopia,** which
    has one view, so anything passes. Short sight with the label is the case that can
    fail, over 400 seeds, on both its views.
  Should-fixes, fixed: a `null` among the misses threw where it used to open nothing; the
  second try from records is now held to another view and to an unchanged round; one round
  with an id owed is a literal from the old file; two stale comments; the lock's "may" says
  where it is "always" (short sight) and the cue's sentence carries the numbers.
  Left, in the backlog: the rest.
- **The cue, measured** (the reviewer's 6,000 rounds, one miss kept): among the first four
  patients, one that lists the answer once given as a wrong option is the kept miss 53.2%
  of the time; with the id alone 27.6%; by place alone 25%.
- **Test first:** the logic test failed on its first new case ("each with the view it was
  missed on") with the modules untouched. The harness failed on the old build with the new
  modules: eight checks, then a wait that could not end. Then 23 mutations of `round`,
  `keep`, `readKept` and `owed`, on a scratch copy: 21 caught, both controls survived. One
  survivor on the first run was no missing test: `o !== c` beside `!alike(c, o)`, and a
  condition is alike to itself. I cut the clause.
- **Looked at:** nothing. No pixel and no word differs; the harness reads the view and the
  four names from the screen.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,055 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  65 of 65. Source lint and the slop detector clean. The vision harness 745 of 745 (was
  741), four runs of four, the round being the clock's. The craft gate and the
  route-styles harness passed. `/vision`'s first load is 810.1 kB of script raw (254.6
  gzipped) and 102.7 kB of styles (21.1): all unchanged.
- **CI:** `cbbf1ad` green on the first attempt (run 51379330455): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 8, one record a student and not one a device.

## 2026-12-23: a kept miss is asked early, not first (thirty-sixth cloud run)

- **Orient:** CI green at `d266208`; the docs push after it (`9642b6f`) was still running
  and finished green. No note from Caleb. A Wednesday, `competition` ten commits ahead: no
  sync. Fetched again after picking, before each build and before pushing: nobody was on it.
- **Item:** backlog item 4, phase 6: place is a cue.
- **Shipped:** `2d65ab9`. No dependency.
  - `drill.ts`: `round` mixes the misses owed with three patients never missed (`MIXED`)
    at the start of the round, each owed miss in a place the seed gives. The others keep
    the seed's order around them. With nothing owed no place is drawn.
  - `VisionScreen.tsx`: the score says "to ask early"; a miss let go "no longer comes early
    in your round".
  - The lock has a "Built (phase 6)" section; three of phase 4's lines point to it.
- **No concepts:** nothing new is drawn. Two sentences change a word each.
- **Decided, and why.**
  - *Three others, whatever the number kept.* One kept is among the first four, two among
    the first five: the backlog's "four or five". A wider opening blunts the cue more and
    puts a kept miss where a round left half way never asks it.
  - *The oldest is not first.* Every round asks all ten, so the order owed only ever chose
    a place, and a fixed order among the kept is a cue of its own.
  - *The others keep the seed's order,* so one rule says what a round is: take the kept
    out and it is the seed's round.
  - *"Comes early",* for the sentence that said "opens": the score's word, said again.
  - *Blunted, and said so.* The reviewer caught my comment and the lock's heading saying
    place says nothing. It says less: one in four where it would be one in ten.
- **Independent review** (a fresh subagent, given the diff and eight invariants, not my
  conclusions; it compared the new `round` and `queue` with the old file's over 12,000
  seeds with nothing owed, checked 120,000 rounds with one to ten owed, and measured the
  places: one owed 2,991, 3,000, 3,023 and 2,986 of 12,000 in the four places; two owed in
  all 20 pairs, the older first 50.3% of the time, the first two patients 9.9%). No
  must-fix. Three should-fixes, all fixed:
  - **"Says nothing of whether it was missed"** in `drill.ts`, the lock's heading and two
    test comments, against the lock's own known limit. Now "says less".
  - **"More than three would put a kept miss past the middle"** is true of one or two
    kept; with three it can already be the sixth patient. The lock says so.
  - **The bound for many owed could fail only at six:** my loop ran 6, 7, 8 and 10, and
    the cap makes the last three vacuous. It runs 3 to 10 now, and the reviewer's mutant
    (3 to 5 owed placed anywhere) is caught.
  Left, in the backlog: the rest.
- **Test first:** I exported `MIXED` alone first, so the logic test failed on its cases
  and not at import: "one miss owed takes each of the first four places" read 400, 0, 0, 0.
  Then 13 mutations of `round`, run again in full after the review's fixes: 11 caught, both
  controls survived. Two would have passed without a literal I added on the way: seed 7's
  round with nothing owed, taken from the old file (a place drawn with nothing owed changes
  only the questions' views and options, and the old test compared the new code with
  itself). The harness's section 8 no longer presses "the first patient": it finds each
  kept patient in the round. Against the old build, with the new module, it failed at its
  first check of the round and then on a wait that could not end.
- **Looked at:** 390x844 only: the let-go verdict and the score
  (`.tmp/solo-shots/2026-12-23f/`). Both sentences take two lines; the key and the answer's
  row are above the tab bar.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,055 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  65 of 65. Source lint and the slop detector clean. The vision harness 741 of 741 (was
  737), four runs of four and a fifth from a scratch copy that took the pictures, the round
  being the clock's. The craft gate and the route-styles
  harness passed. `/vision`'s first load is 810.1 kB of script raw (254.6 gzipped) and
  102.7 kB of styles (21.1): all unchanged.
- **CI:** `2d65ab9` green on the first attempt (run 51344781575): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 7, a kept miss comes back as a second try does: on another view,
  beside what it was mistaken for.

## 2026-12-23: a missed condition leads to its deck (thirty-fifth cloud run)

- **Orient:** CI green at `146c780`. No note from Caleb. A Wednesday, `competition` five
  commits ahead: no sync. Fetched again after picking, before each build and before
  pushing: nobody was on it.
- **Item:** backlog item 4, phase 5: a missed condition reaches the cards.
- **Shipped:** `d266208`. No dependency.
  - `sources.json`: each source quoted from the card bank carries `deck`, the flashcards
    topic the card is in. `tests/content/test_vision_sources.py` holds each to the one topic
    whose card holds the quote and names the condition; a knowledge-base line has none.
  - `cards.ts` (new): `decksOf`, `doors`, `without`, `hrefOf`. A door is a deck of mine;
    one a deck, in the order missed.
  - `VisionScreen.tsx` and `vision.css`: under the score's misses, "Your notes on these are
    from", each deck a link with the misses it is for, one line on what the link does, and
    one sentence for the misses with no deck of mine.
  - The lock has a "Built (phase 5)" section.
- **Concepts.** Three, mocked on the served score at 390x844, 320x568 and 1440x900
  (`.tmp/vision-concepts/door/`, on the box that made them): a fourth line on each miss;
  one shelf under the misses; a link in the plate's caption at the verdict. A fresh
  reviewer ranked the shelf first (a deck once, so a mixed-up pair is seen to share one;
  room to say what the link does), the line on each miss second (a deck repeated, and "its
  cards" is a promise), the caption last (below the fold, and it asks me to leave at
  patient 8 of 10).
- **Decided, and why.**
  - *The door is a link the stage already reads.* `/flashcards?topic=` was there: the deck
    becomes tonight's, "By request". Nothing new on the stage, nothing written anywhere.
  - *No number of cards.* The backlog's own example said "3 cards on glaucoma". A topic is a
    ladder and Start plays one rung, so the cited card may not be dealt. The words say so.
  - *A deck that is not mine is no door, and is said.* Advanced glaucoma's sentence is from
    a technician's deck. Silence would look like a miss with no notes.
  - *A failed read says nothing.* The door is an extra; an error under a score is noise.
  - *The order missed,* against the reviewer's "most misses first": it is the order of the
    list above it.
  - *"Your notes on these are from",* against the reviewer's "Where these sentences come
    from": the score shows no sentence, and the plate's heading is "Your notes say".
- **Independent review** (a second fresh subagent, given the diff and ten invariants, not
  my conclusions; it swapped every cited deck for every other topic, 1,320 times, all
  refused; held the decks' read until after the score at four sizes, nothing moved; double
  tapped "See my score" at seven sizes, nothing under the tap). No must-fix. Fixed:
  - **"X and Y are quoted from a deck that is not among yours" was untrue** when the two
    were from two decks, and my harness asserted exactly that. Now "The sentences on X and
    Y are not from any deck of yours.", true of one or several.
  - **"its next ten cards"** named a number the lock says is never promised. Now "the cards
    it deals".
  - Harness: the listener for writes is on before the screen opens; Tab from the key comes
    to the link and the ring is read; a deck's name is an odd one the server gives.
  Left, in the backlog: the rest.
- **Test first:** the pytest failed first (31 of 44, every card's citation and the new
  rule). The logic test failed first at import, so its cases were not seen failing one by
  one: 14 mutations of `cards.ts`, 12 caught on the first run and the control survived. The
  survivor (`without` asking for every deck where it means any) was a missing case, added,
  and all 14 run again. The harness section failed first on the old build (seven checks,
  then a wait that could not end).
- **A planted build, and a check that proved nothing.** Two faults in one build: the link's
  ring off, and the deck's label cut. The ring was caught. The label was not: the harness
  asked `cards.ts` what to expect, and it reads the source I had planted the fault in, so
  both sides were wrong together. A literal check is there now. I did not build the fault
  a second time to see it fail. And "no deck beside a question or a verdict" cannot fail as
  the screen is built: the shelf is inside the score's branch.
- **Looked at:** 390x844, 320x568 and 1440x900: three misses over two decks, a miss with no
  deck of mine, the link focused, the stage after the link
  (`.tmp/solo-shots/2026-12-23e/`), before the review's two sentences changed.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,055 passed (was 3,053). Typecheck clean. Logic harnesses 65 of 65
  (was 64). Source lint and the slop detector clean. The vision harness 737 of 737 (was
  709), the craft gate and the route-styles harness passed. `/vision`'s first load is
  810.1 kB of script raw (254.6 gzipped, unchanged) and 102.7 kB of styles (21.1; was
  102.0). Eight decks hold the eleven conditions' cited cards; an assistant has seven of
  them, a technician five.
- **CI:** `d266208` green on the first attempt (run 51320949811): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 6, place is a cue: mix the kept misses among the opening few.

## 2026-12-23: the drill remembers a miss overnight (thirty-fourth cloud run)

- **Orient:** CI green at `4ba5f43`; the docs push after it (`99de806`) was still running
  and finished green. No note from Caleb. A Wednesday, `competition` five commits
  ahead: no sync. Fetched again after picking, before each build and before pushing:
  nobody was on it.
- **Item:** backlog item 4, phase 4: the drill remembers.
- **Shipped:** `4a207f3`. No dependency.
  - `kept.ts` (new): what the device keeps. `readKept`, `owed`, `keep`, `since`, `dayOf`,
    `whoOf`. A first asking missed is an id and a Singapore day; from another day on it is
    owed; a first asking got right on another day lets it go.
  - `drill.ts`: `round` and `queue` take the conditions that open the round. With none,
    the round is the round it was (the reviewer compared 150 seeds with the old file).
  - `VisionScreen.tsx`: a round begins from what the device holds; each answer is added to
    a fresh read of the device; a sentence under "Right." when a miss is let go, and one
    under the score for what is kept.
  - The lock has a "Built (phase 4)" section; three of phase 3's lines point to it.
- **Concepts.** Three, mocked on the served screen at 390 by 844
  (`.tmp/vision-concepts/kept/`, on the box that made them): the hint says "You missed
  this one yesterday." while it asks; nothing while it asks, a sentence with the verdict
  and a line on each miss of the score; the door says "Test me: 2 from yesterday" and the
  count "From yesterday 1 of 2". A fresh reviewer ranked the silent one first: with one or
  two kept, saying so picks the answer out of the four names, and the right answer that
  lets a miss go has to be one I can trust. Taken from the losers: one sentence on the
  score, and the words "Kept on this device".
- **Decided, and why.**
  - *A miss is owed from another day, not from the next round.* The second try is the
    same day's practice; the night between is this one's. A right answer on the day of
    the miss settles nothing, for the same reason.
  - *Kept until got right, with no expiry.* A miss does not stop being one after a week,
    and the record holds ten ids at most.
  - *"Yesterday" and "3 days ago", against the reviewer's "an earlier day".* The record has
    the day of the last miss, so the exact word is true, and it is the plainer one. A day
    the clock says has not come is "before".
  - *One record a device, under a mark, kept through sign-out.* The session is a browser
    session, so clearing on sign-out would forget most nights. The cost is in the lock: on
    a shared phone the next student's first answer erases the last student's record.
  - *The mark is a short hash of the student's id.* It keeps the id out of the device's
    storage after sign-out. It is not a secret, and the lock says so.
  - *The day is Singapore's,* as the League's is, whatever the device's zone.
  - *The kept misses are first, in a known place.* That is a cue to a student who read the
    count yesterday. In the lock and the backlog.
- **Independent review** (a second fresh subagent, given the diff and ten invariants, not my
  conclusions; it drove the served build, fuzzed `keep` against a model of its own over six
  days, and compared the new `round` with the old file's). No must-fix. Two should-fixes,
  both reproduced on the build and both fixed:
  - **The write was the whole record from the round's start, made again on "Next
    patient".** Two tabs wrote over each other: a miss told in one was erased by the other
    moving on. Each answer is now added to what the device holds at that moment, in the
    press's own handler, once a question.
  - **"It no longer opens your round." was shown when the write had failed** (a full disk
    that can still be read): the miss was still on the device. The sentence is now shown
    only when the write was read back, as the score's is.
  Taken from the notes: phase 3's three lines that said "nothing is kept" point to phase
  4; the shared-phone loss and the weak mark are known limits in words. Left, in the
  backlog: the rest.
- **Test first:** the logic test failed first at import, so its cases were not seen failing
  one by one: 23 mutations of `kept.ts` and `drill.ts` against a scratch copy, 21 caught on
  the first run, both controls survived. The two survivors were thin tests (a second try
  missed again could have re-ordered the record; "2026-02-30" passed as a day): one
  assertion each, and both are caught now. I did not run all 23 again after those two
  edits, only the two and a control. The harness section failed first on the old build (no
  record on the device). Its checks for the review's two fixes passed on their first run,
  so I planted both faults in one build (the write un-gated; "Next patient" writing the
  round's record over the device): six named checks failed, 22 of 28.
- **Looked at:** 390x844, 320x568 and 1440x900: asking a kept miss, the let-go verdict, the
  score with nine kept (`.tmp/solo-shots/2026-12-23d/`), before the review's fixes; they
  changed no pixel of those states.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,053 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  64 of 64; the drill's holds 400 openings over 400 seeds. Source lint and the slop detector
  clean. The vision harness 709 of 709 (was 682), the craft gate and the route-styles
  harness passed. `/vision`'s first load is 810.1 kB of script raw (254.6 gzipped,
  unchanged: the screen's own chunk comes after it and is 37.4 kB raw) and 102.0 kB of
  styles (21.1; was 101.9).
- **CI:** `4a207f3` green on the first attempt (run 51297234904): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 5, a missed condition reaches the cards: a door from the score to the
  cards its sentences were cut from. It starts with concepts.

## 2026-12-23: the centre is where the eye looks (thirty-third cloud run)

- **Orient:** CI green at `2a3d322`; the docs push after it (`4c0d050`) was still running
  and finished green. No note from Caleb. A Wednesday, `competition` five commits ahead:
  no sync. Fetched again after picking, before each build and before pushing: nobody was
  on it.
- **Item:** backlog item 4, phase 3d: the centre of a loss follows what the view is of.
- **Shipped:** `4ba5f43`. No dependency.
  - `scene.ts`: `gazeOf(view)`, the point the view's eye is on: the middle of the board's
    number (480, 255) by day and at night, the middle of "1 drop" (480, 374) on the label.
  - `effects.ts`: `still` and `render` take that point (the frame's middle when none is
    given, byte for byte as before). The tunnel, the centre's loss and the distortion are
    the same shapes moved there whole. The loss table is as long as the furthest corner
    is away. "Lost first", the curtain, the floaters and the flashes do not follow it.
  - `VisionScreen.tsx`: one line, the point handed to `still`.
  - The lock has a "Built (phase 3d)" section, and the two known limits it closes say so.
- **Concepts.** Three, as nine pictures each from the served corridor's own bytes
  (`.tmp/vision-concepts/gaze/`, on the box that made them): the frame's middle (as
  built); the number and the label's middle line; the number and the dose line. A fresh
  reviewer ranked the middle line first (it takes what the patient is reading and sits
  evenly on the label), the dose line second (the patch slides off the label's foot, the
  tunnel cuts "EYE DROPS" to a ghost, and no source picks that line), the frame last
  ("teaches that central loss spares what you look at, dishonest by accident").
- **Decided, and why.**
  - *The distortion follows the point too.* Its sentence says "in the centre", the same
    centre; the fourth part's known limit is closed with the third's.
  - *Glaucoma's "lost first" stays on the frame.* The lock holds it to all four edges
    alike, and moving it 65 px up would lose the floor before the ceiling for no sentence.
  - *No size or strength changed.* The reviewer said the number gone whole asserts a
    strength no source gives. It is the old patch, moved: the lock's standing line says
    every size is an illustration. What it now reads as is in the backlog.
  - *Nothing on screen says the patch moves with the eye.* No ledger sentence says it. In
    the lock as a known limit and in the backlog, with where to look for one.
- **Independent review** (a second fresh subagent, given the diff and ten invariants, not
  my conclusions; it ran 532 old-against-new comparisons at seven sizes, every kind, all
  identical with no point given, and read the served pictures against the source's
  arithmetic, byte for byte). One must-fix, fixed: **nothing held `gazeOf` to the ink.**
  The harness compared its own copy of the two points with the picture; the function could
  have moved 30 px and passed. The harness now imports `gazeOf`, within 2 px of the ink's
  box. Taken from the should-fixes: the label's point was 2.5 px high (372, now 374; the
  board's 254, now 255); the lock said the tunnel keeps all three lines (it takes 0.4% of
  the longest); a check that passed with the tunnel anywhere is gone. Left, in the
  backlog: the rest.
- **Test first:** the logic test failed first at import, then, with `gazeOf` alone
  written, at "tunnel: looking elsewhere is another picture". Its other cases were not
  seen failing one by one: 19 mutations of `effects.ts` and `scene.ts` against a scratch
  copy, 19 caught, both controls survived, run again on the final tree.
- **The harness's new checks, and two that proved nothing.** A build with the eye on the
  frame's middle (the old picture) was caught by four checks and passed two I had written
  for it: "the number is under the loss" counted pixels still red, and a pixel a tenth
  left is not red. So the old check that said "most of the number is under the loss" had
  been true while the number could be read. The new measure is the share each ink pixel
  has moved to the grey; the same planted build is then caught by seven named checks. A
  third check of mine expected the tunnel to leave the dose line whole to the pixel (it
  takes 0.4%), and a fourth compared the point with the ink's centre of mass, which for
  "1 drop" is 4 px right of the words' middle: both were my expectation, not the picture,
  and both are written to the picture now. A 4 px drift planted in `gazeOf` fails both
  binding checks.
- **Looked at:** 390x844 and 1440x900, dry AMD on the board and the label, the tunnel on
  the label, wet AMD on the board (`.tmp/solo-shots/2026-12-23c/`), before the review's
  2 px; and the reviewer's own sheets at both sizes.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,053 passed (unchanged: no Python and no ledger change). Typecheck
  clean. Logic harnesses 64 of 64. Source lint and the slop detector clean. The vision
  harness 682 of 682, the craft gate and the route-styles harness passed. `/vision`'s
  first load is 810.1 kB of script raw (254.6 gzipped, unchanged to the decimal).
  Measured on the picture: dry AMD takes 100.0% of the board's number (90.6% before) and
  94%, 100% and 84% of the label's three lines (98%, 96% and 49% before); the tunnel takes
  none of the number and 0.4% of the dose line (8.0% before). `still` at full size is as
  fast as it was (the reviewer's medians, old and new: 21.6 and 20.9 ms).
- **CI:** `4ba5f43` green on the first attempt (run 51276946484): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 4, the drill remembers: a condition missed today is asked first
  tomorrow, kept on the device. It starts with concepts.

## 2026-12-23: "Not sure" and the second try in the drill (thirty-second cloud run)

- **Orient:** CI green at `26c4108`; the docs push after it (`2c577ba`) was still running
  and finished green. No note from Caleb. A Wednesday, `competition` five commits ahead: no
  sync. Fetched again after picking, before each build and before pushing: nobody was on it.
- **Item:** backlog item 4, phase 3c: "not sure", and a miss that comes back in the round.
- **Shipped:** `2a3d322`. No dependency.
  - `drill.ts`: `NOT_SURE`; `queue`, the round as it stands after some answers (the ten,
    then each miss of the ten once more, in the order missed, on another view where the
    condition changes more than one, beside the condition it was mistaken for); a `tally`
    whose score is the first asking's and whose misses keep how the second try went.
  - `VisionScreen.tsx`: "Not sure" under the four names; "Here is the answer."; "Second try
    1 of 3" with "You missed this one before. This is another view."; "7 of 10 right. 1 not
    sure." and a third line on each miss. The hint is on the count's line.
  - The lock has a "Built (phase 3c)" section; it names the four lines of phase 3 it amends.
- **Concepts.** Three on the real screen, by rewriting the live page's panel in a browser
  (`.tmp/vision-concepts/notsure-A`, `B`, `C`, on the box that made them): a fifth dashed
  row under the names; a link on the hint's line; a key beside the count. A fresh reviewer
  ranked the row first (an answer belongs with the answers, last in order, nearest the
  thumb), the link second (reads as help, a small target before the names), the key last
  (it sits where "Next patient" is drawn next). From that review: the return said in a
  sentence beside the question; second tries counted apart, so "of 10" never grows; "Here
  is the answer."; after all ten, oldest miss first; the first wrong name kept among the
  second try's options; "1 not sure" in the score.
- **Decided, and why.**
  - *After the ten, not a few patients later.* The longest gap a round can give, a count
    that stays honest, and a rule a test can hold. The cost is the tenth patient missed
    alone, which comes back at once: in the lock and the backlog.
  - *Announcing a second try narrows the answer, and that is meant.* Bringing back what I
    was told, on a view I have not seen, is the practice.
  - *The hint lost four words and its own line* ("Try all three views.", beside the count).
    The reviewer said not to cut the hint; the fifth row was under the box's fade in six
    questions of ten until I took that line. The words "Not sure" now have 16 px to spare
    at 390 by 844 in the worst first asking. The count and the hint also come before the
    names in the page's order now, which closes phase 3's "the count is read last".
  - *"You missed this one before."* The second reviewer read "this patient" as a missed
    appointment.
  - *A second try missed is not asked a third time*: a round ends, at twenty at most.
- **Independent review** (a second fresh subagent, given the diff, the lock and twelve
  invariants, not my conclusions; it drove the served build and fuzzed 6,000 seeds, 30,374
  second tries, nothing). Fixed, all found on the build:
  - **A second tap on an answer skipped the verdict** at 320x568 (every name), 390x664 and
    667x375: I had made each stage start the box from its top, which put "Next patient"
    under the finger. The key takes no press in the half second after an answer.
  - "See my score" tapped twice started a new round ("Another round" is drawn under it).
  - A switch turned off on the answer's own picture survived leaving and the score after a
    right answer or "Not sure" (older code, and "Not sure" was a new way in).
  - Three lock sentences said more than the build does (44 px is the touch sizes'; the
    count is in view at 320; the second try's own line is the phones').
  - A check I had lost: nothing ended a round at the tenth patient with no miss. There is
    an all-right round now.
  Left, in the backlog: the rest.
- **Test first:** the logic test failed first at import, so its cases were not seen
  failing one by one: 22 mutations of `queue`, `optionsFor` and `tally` against a scratch
  copy, 21 caught, both controls survived, run again on the final tree. The one survivor
  seeds a second try's dice from the round's seed alone: no rule depends on it (two second
  tries would roll alike), so I left it and say so. The harness's new checks passed on
  their first run, so I planted nine faults in the screen over five builds: the verdict
  after "Not sure", no half second for a switch, no "not sure" in the score, every second
  try "Right", no "another view", a count that grows, "Another round" unguarded, and the
  two places a switch is put back. Seven were caught by a named check and two by a wait
  that never came true (the growing count, and "Next patient" unguarded). **My first
  planted build did not build** (a fault cut a variable's only use) and its harness run
  proved nothing; and one fault's crash hid two after it, which got a build of their own.
- **Existing checks changed, each because the design did:** the options are read without
  "Not sure"; the hint's words; a 600 ms wait before the switch pressed after the first
  answer, and 550 ms before every press of the key that moves on (both take no press in
  that half second); the key after the tenth patient says "Next patient" when a second try
  waits (the all-right round holds "See my score"); the score's string and each miss's
  line; ten first-option presses became ten "not sure", twenty questions.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900: asking, told after "Not sure", a
  second try, the score (`.tmp/solo-shots/2026-12-23c/`), before the review's fixes; they
  changed no pixel of a still state.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,053 passed (unchanged: no Python). Typecheck clean. Logic harnesses
  64 of 64; the drill's holds 1,200 second tries over 400 seeds. Source lint and the slop
  detector clean. The vision harness 674 checks (was 580), twice whole after the last
  edit; the craft gate and the route-styles harness passed. `/vision`'s first load is
  810.1 kB of script raw (254.6 gzipped, unchanged to the decimal) and 101.9 kB of styles
  (21.1; was 101.7 and 21.0). At 390x844 the box needs 274 to 278 px of its 274 on a first
  asking, and "Not sure" ends 4 to 48 px above the fold.
- **CI:** `2a3d322` green on the first attempt (run 51259606706): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 3d, a loss centred on what the view is of.
## 2026-12-23: the contrast after a wrong answer in the drill (thirty-first cloud run)

- **Orient:** CI green at `e7631a9`. No note from Caleb. A Wednesday, `competition` five
  commits ahead: no sync. Fetched again after picking, before each build and before
  pushing: nobody was on it.
- **Item:** backlog item 4, phase 3b: a wrong answer shows the contrast.
- **Shipped:** `26c4108`. No dependency.
  - `drill.ts`: `here`, what a condition draws in a view as a sentence of its own (the
    line with the name and the place taken off).
  - `VisionScreen.tsx`: after a wrong answer "The answer" and "Your answer" are a radio
    group, "Picture shown". Each row has its name, what it draws in this view, and "In the
    picture now" or "Show this picture". A press or an arrow shows that condition's own
    picture in the same view; the line, the switches and the marked sentences follow it,
    and the other condition's sentences are under them, by name and unmarked. The switches
    are back after every answer.
  - The lock has a "Built (phase 3b)" section; it names the three lines of phase 3 it amends.
- **Concepts.** Three on the real screen, made by rewriting the live page's panel in a
  browser and drawing my answer's picture into the canvas (`.tmp/vision-concepts/contrast-A`,
  `B`, `C`, on the box that made them): the two rows as the switch; a separate key "See …
  here" with both plates always shown; two cards, each with its sentence and its own key. A
  fresh reviewer ranked the rows first (the picture changes under a thumb that has not
  moved), the key second (a third thing apart from the names, and nothing said which plate
  was on screen), the cards last (my answer under the fold, no switches). From that review:
  both conditions' sentences on the plate, the showing one first; what each draws in this
  view on its row (the cards' idea); "In the picture now" in words, and the shown row told
  by a ring and a fill, never by gold; the state on the label's line, so a row is 80 px;
  "Next patient" before the rows in the keyboard's order; the healthy eye is neither row's.
- **Decided, and why.**
  - *The row says the whole condition in this view*, not what the switches under it have
    left: the line is the one that follows the switches. Two things following the switches
    would say the same words twice.
  - *The other condition's sentences carry no mark.* A mark is a switch, and the switches
    on screen are the picture's.
  - *No caption by the views.* The reviewer asked for one, since a scrolled box names the
    picture only in the plate's headings. The row with the views has no room at 390 px
    without taking the fold. In the backlog, to be measured.
  - *On the smallest phone a row leaves out what it draws.* The box there is 98 px and a
    row must fit it whole to be pressed: with the sentence it was 124 px, and the fold
    check failed. Without it, 80.
  - *Half a second in which a row takes no press.* The second reviewer double-tapped a
    lower option and landed on "Your answer", which showed my own picture first. A timer is
    a blunt tool; moving the rows would have moved "Next patient" off the fold.
- **Independent review** (a second fresh subagent, given the diff, the lock and twelve
  invariants, not my conclusions; it drove the served build with seeds it pinned). Two
  must-fixes, both fixed: leaving from the score opened the explore screen on my wrong
  answer; and the double tap above. Taken from the should-fixes: a switch I turned off on
  my answer was still off on the condition asked after leaving; a row pressed in the same
  task as "Next patient" put the old picture under the new question (the row's press is
  dropped now); the lock said both rows were above the fold, and they are not at every
  size; a check that could not fail is gone; the fold walk has a right answer again; Home
  and End work on the rows. It found nothing against the name staying hidden, the gold, a
  right answer, the moving picture (it flipped retinal detachment by hand: 18 to 30 paints
  shown, none hidden) or the layout at five sizes. Left, in the backlog: the rest.
- **Test first:** the logic test failed first at import, so its cases were not seen
  failing one by one: eight mutations of `here` against a scratch copy, seven caught, the
  control survived. The harness's new section ran first against the old build and stopped
  at its first read. Then eleven faults planted in the screen, five builds: gold on the
  shown row, the other's sentences marked, the row's words from a fixed view, a row
  claiming the picture under the healthy eye, the wrong condition's sentences under, no
  half second, the shown row resetting its switches, the healthy eye kept, a press after
  the round moved on, and the two ways of leaving. All eleven caught, nine by a named
  check and two by a wait that never came true.
- **The harness had two faults of its own**, both of one kind: it pressed a switch the
  view on screen does not draw, which waits for ever. Each showed only for some rounds
  (the round is the clock's), one as a crash under a planted fault and one as a red run
  in three. Both now pick a view the condition changes. After the last edit to those
  lines I planted three faults again in one build: the first was caught and its crash hid
  the two leaving checks, which were last seen failing one edit earlier. Four whole runs
  after the fix, 580 of 580 each.
- **One existing check changed:** "there is nothing left to answer with" held that the
  switches were hidden after an answer. They are back by design, so it holds that they
  are the answer's. The keyboard check at the third patient is the same assertion, moved
  into the walk that goes on to the rows.
- **Looked at:** 390x844, 320x568, 390x664, 667x375 and 1440x900, the answer's picture
  and mine, the box at its top and its end (`.tmp/solo-shots/2026-12-23b/`), before the
  review's fixes; they changed no pixel of a still state.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,053 passed (unchanged: no Python and no ledger change). Typecheck
  clean. Logic harnesses 64 of 64; the drill's holds 233 contrasts (every pair that can
  share a question, in every view the answer changes, says two different things). Source
  lint and the slop detector clean. The vision harness 580 checks (was 520), the craft gate
  and the route-styles harness passed. `/vision`'s first load is 810.1 kB of script raw
  (254.6 gzipped, unchanged to the decimal) and 101.7 kB of styles (21.0; was 100.6 and
  20.9). A row is 80 px with a one-line name; at 320x568 it fits the 98 px box.
- **CI:** `26c4108` green on the first attempt (run 51240117257): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 3c, "not sure" and a miss that comes back in the round. It starts
  with concepts.
## 2026-12-23: the recognition drill on the vision screen (thirtieth cloud run)

- **Orient:** CI green at `6fc53f2` (the docs push after it was still running, and
  finished green). No note from Caleb. A Wednesday, `competition` two commits ahead: no
  sync. Fetched again after picking, before each build and before pushing: nobody was on it.
- **Item:** backlog item 4, phase 3: the recognition drill.
- **Shipped:** `d9f1a00`. No dependency.
  - `drill.ts`: what a picture looks like apart from its name (the operations drawn, the
    three blurs as one), `alike` (some view draws both the same), `kin` (trouble in a part
    of the picture, or over the whole of it), a seeded `round` of ten, `said` (the line
    with the name taken off) and `tally`.
  - `VisionScreen.tsx`: a door beside the healthy eye, "Test me". Inside: "Patient 3 of
    10", "Which of these does the picture show?", four names. An answer shows "Right." or
    "Not this one.", the answer in gold, my own answer dashed, then the line and the plate.
    The round ends on "8 of 10 right." and each miss as "It was" and "You said".
  - The lock has a "Built (phase 3)" section; the route's description no longer says
    "cataract or presbyopia".
- **Concepts.** Three on the real screen, made by rewriting the live page's panel in a
  browser (`.tmp/vision-concepts/drill-A`, `B`, `C`, on the box that made them): a mode
  switch with a list; a door with a two-by-two grid; choose, then confirm with a gold key.
  A fresh reviewer ranked the door first (all four options above the fold at 390 px), the
  switch second, the confirm step last (twenty presses, and gold on an action). From that
  review I took: "The answer" and "Your answer" in words, the count in words, gold on the
  answer and a cream key, the next key where no scroll is needed, a line that says to try
  all three views, the accessible name without the condition, and wrong options drawn
  from the answer's near neighbours.
- **Decided, and why.**
  - *Alike is the pictures', not the ledger's.* The lock named two pairs. The rule that
    gives them is "some view draws both the same bytes", and it also gives short sight
    with angle closure. The test holds it against rendered pictures, 165 pairs.
  - *Angle closure is out altogether*, as an answer and as an option: the lock keeps it
    from a picture alone, and offering it beside a cataract invites a guess from words
    the picture does not show.
  - *Ten, not fewer.* The reviewer thought four conditions were built; eleven are.
  - *Glaucoma stays in.* Its near-healthy picture is the lesson; watching it is in the
    backlog.
  - *The reviewer's larger asks are the next phase*: the contrast on a wrong answer (my
    answer's sentence and picture), "not sure", misses coming back. Phase 3b in the backlog.
  - *The question changed twice.* "What does this patient have?" cannot be answered "After
    dilating drops"; the second reviewer saw it on screen.
- **Independent review** (a second fresh subagent, given the diff, the lock and ten
  invariants, not my conclusions). It ran 30,003 seeds against the round's rules and a
  whole-document scan for the name while asking: nothing. Three must-fixes, all fixed:
  after an answer Tab went past "Next patient" (the key was before the verdict in the
  page's order; it is after it now and drawn above); an answer given under the healthy eye
  was told over the healthy corridor; at the score the healthy eye could bring the last
  patient's picture back with no name (it is held on now). Taken from the should-fixes:
  the question and the score's wording; a double press tested as two presses before the
  screen draws again (a double click's second press landed after the re-render and proved
  nothing); the name scan reads every text node, spoken attribute and the title; `alike`
  is checked against rendered bytes where the test had repeated its body; two claims in
  the lock made exact. Left, in the backlog: the count is read last by a screen reader.
- **Test first:** `vision_drill_logic.mjs` failed first at import, so its cases were not
  seen failing one by one and the mutations carry them: 28 against a scratch copy (blur
  kinds apart, alike by every view, a clear view counted, angle closure asked, three
  choices, an alike option, the answer twice, a fixed or a clear opening view, no kin, one
  kin, kin for everyone or turned round, the answer first, the seed ignored, no shuffle,
  the given order, the name left in the words, a miss counted right or forgetting what was
  chosen, any answer taken, and more), 26 caught, none unmatched, two controls survived.
  Run again after the last test edit. The harness's section passed on its first whole run,
  so I planted six faults in the screen, a build each: the name in the accessible name, a
  gold key, the healthy eye kept across an answer, the healthy eye live at the score, a
  second answer taken, no focus moved. Five were caught. **The gold key survived**: the
  check read ink and borders, and a key's face is a gradient. It reads fills and shadows
  now, and the fault planted again is caught.
- **One existing check changed:** the keyboard walk expected Tab from the healthy eye to
  reach the first switch. The door is between them now, so the walk checks the door and
  then the switch: one check more, none fewer.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900, asking, told and the score
  (`.tmp/solo-shots/2026-12-23a/`), after the review's fixes.
- **Not run here:** the other browser harnesses, apart from the craft gate and the
  route-styles harness. The change is the vision screen's own files; CI runs them all.
- **Counts:** pytest 3,053 passed (unchanged: no Python and no ledger change). Typecheck
  clean. Logic harnesses 64 of 64 (was 63). Source lint clean. The vision harness 520
  checks (was 320), the craft gate and the route-styles harness passed. `/vision`'s
  first load is 810.1 kB of script raw (254.6 gzipped) and 100.6 kB of styles (20.9). At 390x844 the four options and the question fit the box with no scroll
  (274 of 274 px); at 320x568 the box is 98 px.
- **CI:** `d9f1a00` green on the first attempt (run 51218086571): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it
  finished. The box restarted while I waited; nothing was lost.
- Next: item 4 phase 3b, the contrast on a wrong answer. It starts with concepts.
## 2026-12-22: retinal detachment, the first picture that moves (twenty-ninth cloud run)

- **Orient:** CI green at `ad73327`. No note from Caleb. A Tuesday, `competition` two
  commits ahead: no sync. Fetched again before the harness run and before pushing: nobody
  was on it.
- **Item:** backlog item 4, phase 2b, the last of it: retinal detachment's curtain,
  floaters and flashes. All eleven conditions of the ledger are offered now.
- **Shipped:** `160486e`, then `6fc53f2` (CI was red on the first). No dependency. No
  stylesheet touched.
  - `effects.ts` makes a picture in two halves: `still` (everything that does not move,
    once per choice) and `move` (one moment drawn over it). `render` is both; with no time
    given it is one still moment. What moves is scaled by how much of a pixel a loss has left.
  - `curtain`: the lost field's grey, coming across from the left. `floaters`: thirteen
    soft specks that dim and sway. `flashes`: a soft white light at the right edge or the
    foot for under a third of a second, four in ten seconds.
  - `VisionScreen.tsx` loops only while floaters or flashes are drawn, on one clock. With
    reduced motion (the system's or the app's switch) there is no loop and the plate says
    "Reduced motion is on: the flashes and the floaters are shown still."
  - The ledger cites the stems that give the shower, the light and the side; `unseen` is
    "painless" and "progressing". The lock has a "Built (phase 2b, fifth part)" section.
- **Concepts.** Six rows of the three views on the real corridor
  (`.tmp/vision-concepts/rd-1` to `6`, on the box that made them): the curtain from above,
  from the side, as a dark shadow, as an arch; a shower of specks or five larger ones; a
  glow or an arc for the flash. A fresh reviewer, not told which was built, ranked the side
  first and the one I had built (from above) second: its edge fell on the ceiling's line
  and read as a grey ceiling. Also from that review: flashes half the size and only where
  the curtain is not, lighter floaters, a line on the plate for the still picture, and
  "needing urgent referral" out of `unseen` (it is what to do, not what is seen).
- **Decided, and why.**
  - *The side is the card's.* The plate's sentence explains a card whose stem says "loss of
    side vision and a 'curtain' coming across". Another stem says "coming down". I took the
    card on the plate. Left, and how far, are mine.
  - *The curtain is still.* "Progressing" gives no speed, so it is said as not in the
    picture, beside "painless". The fourth part ruled a word about time makes no line of
    its own; beside another word the line reads, and the lock says so.
  - *What moves is drawn last, scaled by what the loss left.* Drawing it before the loss
    made the curtain's grey flicker with every flash, and cost a loss per frame.
  - *No flash at the top.* My first schedule had one on the white ceiling; the harness
    counted three flashes where four were due. Light on white cannot be seen.
  - *The still moment has a flash in it*, so the switch shows under reduced motion, and
    the plate says the picture is still.
- **Independent review** (a second fresh subagent, given the diff, the lock, the pictures
  and ten invariants, not my conclusions). No must-fix. It compared the old and new
  `render` over 1,124 combinations of the old kinds (byte for byte the same) and the
  flash schedule at very large and negative times (shortest wait 1.8 s, longest flash
  283 ms). Taken from its should-fixes: "no loop" is now proved by counting real paints,
  not by the screen's own flag, with an upper bound against two loops; the still note is
  shown only when something that moves is drawn; a harness check that could not fail for
  floaters says what it does prove; a comment about eyes is now about the drawing; a
  check that a switch pressed seven times a second brings no extra flash; each of the
  three is its own part of the label and night pictures. Left, in the backlog: a
  flashes-only loop repaints identical frames; the label's curtain is hard to see.
- **Test first:** the pytest failed first on the curtain's plate. `vision_logic.mjs`
  failed at import, so its new cases were not seen failing one by one and the mutations
  carry them: 45 against a scratch copy (the curtain's side, edge, grey and reach; a
  floater that adds light, tints, has an edge, ignores the loss, stands still, darts or
  leaves; a flash that is long, tinted, whole-picture, hard-edged, under the curtain, in
  the middle, to a beat, twice in a second or never ending; a frame that keeps the last
  one or writes to the kept half; the default time; the order; the label; the offer; two
  bad ledgers), 43 caught, none unmatched, two controls survived. The harness's new checks
  passed on their first run and were not seen failing, apart from the flash count, which
  caught the ceiling flash; the paint counter read 58 a second on the moving picture, so
  its zeros mean something.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900, all three views, still
  (`.tmp/solo-shots/2026-12-22f/`), before the review's fixes; they changed no pixel.
- **Not run here:** the other 24 browser harnesses. The change is the vision screen's own
  files; CI runs them all.
- **Red, then fixed.** CI failed `160486e` on two of my new checks, 317 of 319: they held
  the phone context's still picture to one kept from the laptop context, byte for byte,
  which was true on this box and not on CI's. The moving section now takes its own still
  picture, in its own page. Running it again here caught a real fault the first run had
  missed: a press repaints at the time of the press, the next frame's time is when the
  frame began, so the picture stepped back a few milliseconds and a rising flash flickered
  (one flash counted twice, 40 ms apart). The clock now never runs back. Two runs after
  the fix, 320 of 320 each.
- **Counts:** pytest 3,053 passed (three more citations, one more test). Typecheck clean.
  Logic harnesses 63 of 63 (384 plans, was 336; fourteen effects). Source scan clean (34
  sources). The vision harness 320 checks (was 265), the craft gate passed. The curtain
  changes 28.8% of the board's pixels, the floaters 1.9%, a flash at its brightest 2.8%.
  At 4x CPU slowdown the moving picture is painted 58 times a second (the lock asks 24).
- **CI:** `160486e` red (run 51194007372: pytest and the audit green, the vision harness
  317 of 319, every other harness passed). `6fc53f2` green on the first attempt (run 51201650023): pytest,
  typecheck and build with every browser harness, supply-chain audit. I held this entry
  until it finished.
- Next: item 4 phase 3, the recognition drill ("name what this patient sees"). It starts
  with concepts and its own lock section.
## 2026-12-22: wet AMD's distortion on the vision screen (twenty-eighth cloud run)

- **Orient:** CI green at `985f50f`. No note from Caleb. A Tuesday, `competition` two
  commits ahead: no sync. Fetched again after picking, before the full harness run and
  before pushing: nobody was on it.
- **Item:** backlog item 4, phase 2b, fourth part: wet AMD, and the one new kind it needs.
- **Shipped:** `ced4f04`. No dependency. `VisionScreen.tsx` and every stylesheet untouched.
  - `distortion` in `effects.ts`: each pixel in the middle of the picture is taken from a
    little to one side, by a wave running down the picture and the same wave running
    across it, mixed from the four pixels it lands between. The swing falls smoothly to
    nothing at the rim. Drawn in every view, after the lamps' light and before any loss.
  - The ledger cites wet AMD's own half of the card dry AMD's plate is cut from, then the
    two sentences that say "wavy in the centre" and "central distortion". The "fresh
    scotoma" card and the alias only it needed are gone.
  - `OFFERED` is ten. The lock has a "Built (phase 2b, fourth part)" section.
- **Concepts.** Four pictures on the real corridor in all three views
  (`.tmp/vision-concepts/warp-A` to `D`, on the box that made them): an even wave in the
  middle, one bulge, a finer and stronger ripple, a wider and slower wave. A fresh
  reviewer ranked them under other names, not knowing which was built: the wave, the wide
  wave, the bulge, the ripple, with the last two rejected outright (magnifying is not
  wavy; unreadable text is a loss). They also said the wave was too strong: it tore a "t"
  on the drop label and bent the "1" of "1 drop" towards a 7. I cut the swing by a third
  and lengthened the wave by a fifth, and looked again: every word reads.
- **Decided, and why.**
  - *The shape is the notes'.* "Wavy" and "in the centre" are cited; the reach, the swing
    and the wavelength are mine, and the plate's standing line says so.
  - *The plate is the card's other half*, "wet AMD tends to cause sudden distortion.", so
    the two AMDs are the two halves of one sentence, each beside its own picture.
  - *"Sudden" is not listed as unseen.* I built it listed, with dry AMD's "progresses
    slowly" beside it, and the reviewer called "Not in the picture: sudden." broken copy.
    It is. Words about time stay on the plate in their sentence, as "gradual" and "early"
    already do, and the question of how to say an onset is in the backlog.
  - *After the lamps, before a loss.* My choice; no offered condition has both yet.
- **Independent review** (a second fresh subagent, given the diff, the lock, the pictures
  and eight invariants, not my conclusions). Three must-fixes: the lock and one test
  message still gave the first strength's measure; "Not in the picture: sudden."; and the
  no-side check, which with the gentler wave allowed a pixel of slack against a swing of
  1.4 pixels and could barely fail. It now turns a rough picture upside down and compares
  the two results byte for byte (a side picked: 216 of 255 apart). Taken from the
  should-fixes: two assertions that could not fail and one that dry AMD's loss would have
  passed are gone; "as the eye is given it" and "the onset is what tells the two apart"
  were more than a source says; "strongest at the middle" was false at the very middle;
  the screenshots are retaken with the words in view. It read each cited card whole and
  found the quotes exact and the halves of the sentence independent.
- **Test first:** the pytest failed first on wet AMD's plate (the whole card was cited),
  and `vision_logic.mjs` on `DRAWN_IN.distortion`. Its pixel cases passed on their first
  run, so the mutations carry them: 23 against a scratch copy (reach, a scramble, too
  faint, one bend, a hard rim, each direction alone, a side picked, greyed, brighter,
  drawn as dry AMD's loss, reading its own writes, the nearest pixel, each order, a view
  dropped, "sudden" in the label, the offer and its order, two bad ledgers), 21 caught,
  none unmatched, two controls survived. After the wave was made gentler the hard rim
  survived; a check at full size that nothing moves in the last twentieth before the rim
  catches it. Run again after every test edit. The harness's new checks passed on their
  first run and were not seen failing.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900, all three views
  (`.tmp/solo-shots/2026-12-22e/`), after the review's fixes.
- **Counts:** pytest 3,049 passed (one more citation). Typecheck clean. Logic harnesses 63
  of 63 (336 plans, was 324; eleven effects). Browser harnesses 26 of 26 on the cloud box
  in one run after the fixes; the vision harness 265 checks (was 254), the craft gate
  passed. Wet AMD changes 2.2% of the board's pixels (dry AMD 16.9%), and no pixel further
  than 0.36 of the way to a corner; the furthest a pixel moves is 5.5 of 960. At 4x CPU
  slowdown the distortion repaints in 18 to 44 ms and a view's first blur in 412 ms.
- **CI:** `ced4f04` green on the first attempt (run 51172197556): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 2b, the last of it: retinal detachment's flashes, floaters and
  curtain. They move, so it starts with concepts, the reduced-motion rule and the lock's
  "flashes at most three a second".
## 2026-12-22: the field losses on the vision screen, as a soft grey (twenty-seventh cloud run)

- **Orient:** CI green at `85a5c3b`. No note from Caleb. A Tuesday, `competition` two
  commits ahead: no sync. Fetched again after picking, before the full harness run and
  before pushing: nobody was on it.
- **Item:** backlog item 4, phase 2b, third part: glaucoma, advanced glaucoma, retinitis
  pigmentosa and dry AMD.
- **Shipped:** `df9d8d3`. No dependency. `VisionScreen.tsx` and every stylesheet untouched.
  - `fieldLoss` in `effects.ts`: the lost part gives way to one even grey, as light as the
    picture is on the whole, through a smooth edge. Three kinds: `sideLoss` (the picture's
    edge, following the frame), `tunnel` (a round middle left), `centreLoss` (the middle
    gone). Drawn in every view and last.
  - The ledger's one `sideLoss` is split: glaucoma keeps it, advanced glaucoma and
    retinitis pigmentosa have `tunnel`. The pytest's words for the two no longer overlap.
  - `OFFERED` is nine. The lock has a "Built (phase 2b, third part)" section.
- **Concepts.** Four fills for a lost field, on the real corridor in all three views
  (`.tmp/vision-concepts/field-A.png` to `D`, on the box that made them): a grey as light
  as the picture, one fixed mid grey, black, the picture's average colour. The reviewer
  ranked them A, B, C, D without knowing which was built; so had I. The card bank calls a
  scotoma "a blind/greyed-out spot"; a fixed grey is a pale fog at night; black says more
  than any sentence; the average colour reads as haze.
- **Decided, and why.**
  - *Three kinds, not one with strengths.* A stage is its own sentence's (the lock), and a
    kind is held to its words by the pytest. A strength would have been a number of mine.
  - *"Lost first" follows the frame.* My first build measured a circle, which on a wide
    picture loses the sides and nothing above or below: a side nobody named. The reviewer
    saw it.
  - *Glaucoma's label keeps "first"*, where "gradual" and "early" are dropped: it is the
    stage, and the picture is drawn as that stage.
  - *"It often goes unnoticed" is unseen*, though the brief says the near-healthy picture
    is that lesson. The picture still shows grey edges. The reviewer called it a tension
    and a dangling "it"; I kept it, and it is in the backlog.
  - *The loss is centred on the picture's middle*, the plainest place. It is not where the
    view is looking: dry AMD's patch sits below the board. Backlog.
- **Independent review** (a fresh subagent, given the diff, the lock, the pictures and
  eight invariants, not my conclusions). One must-fix: dry AMD's plate showed the whole
  card sentence, which ends "wet AMD tends to cause sudden distortion", beside a picture
  with no distortion. The ledger now cites the clause before the semicolon, and both tests
  hold it. Taken from the should-fixes: the frame-shaped edge; four comments that said
  more about eyes than any source (now about the drawing); an assertion that the tunnel
  has lost at least what "lost first" has, which made retinitis pigmentosa a stage of
  glaucoma (gone); "drawn last" tested for all three kinds and against the other order;
  the night's grey held above black as well as below the day's; `Math.hypot` replaced.
  Left, in the lock and the backlog: the arcuate scotoma the bank's field cards give
  glaucoma; the words on three plates that are neither a mark nor unseen.
- **Test first:** `vision_logic.mjs` and the pytest were extended before any code and
  failed (the logic test on `DRAWN_IN.sideLoss`, the pytest on four cases). The logic
  test's later cases were not seen failing one by one, so the mutations carry them: 32
  against a scratch copy (a hard edge, black, a lighter grey, each kind's size and
  direction, off centre, an oval, a circle for the edge, blue kept, each order, each view
  list, each label, the offer and its order, four bad ledgers, the checker loosened both
  ways), 30 caught, none unmatched, two controls survived. Run again after the review's
  edits. The harness's new checks passed on their first run and were not seen failing,
  apart from two I had to change when the edge took the frame's shape.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900, seven states
  (`.tmp/solo-shots/2026-12-22d/`), before and after the review's fixes.
- **Cost:** a craft-gate run thrown away. I started it beside the review, again, and the
  fixes needed a rebuild. The lesson now names every browser gate.
- **Counts:** pytest 3,048 passed (one more). Typecheck clean. Logic harnesses 63 of 63
  (324 plans, was 264; ten effects). Source scan clean (34 sources). Browser harnesses 26
  of 26 on the cloud box in one run; the vision harness 254 checks (was 225), the craft
  gate passed. Glaucoma changes 39.6% of the board's pixels at all (under 20% by more
  than a little), the tunnel 94.5%, dry AMD 16.9%. The grey is 190 by day and 25 on the
  dimmed night. At 4x CPU slowdown a view's first blur took 315 ms, a field loss 51 to
  94 ms, a switch 73 to 104 ms.
- **CI:** `df9d8d3` green on the first attempt (run 51147891283): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 2b, what is left: wet AMD's distortion, then retinal detachment's
  three that move (the screen's first loop and its reduced-motion rule).
## 2026-12-22: short sight on the vision screen, and the pinhole no picture shows (twenty-sixth cloud run)

- **Orient:** CI green at `a2774fe`. No note from Caleb. A Tuesday, `competition` two
  commits ahead: no sync. Fetched again before the full harness run and before pushing:
  nobody was on it.
- **Item:** backlog item 4, phase 2b, second part: short sight, and the one new kind it
  needs, distance blur.
- **Shipped:** `aaba78a`. No dependency.
  - `distanceBlur` in `plan.ts` and `effects.ts`: drawn at the board and at night, never on
    the label. It is the even blur, byte for byte: the sources give no blur a measure.
  - `OFFERED` is five, short sight after presbyopia (the card bank contrasts the two).
  - The ledger cites the "Uncorrected myopia" sentence first, to its full stop, and lists
    its pinhole as `unseen`. The lock has a "Built (phase 2b, second part)" section.
- **Decided, and why.**
  - *The label is "Blurs distance vision"*, a verb's words where the others are a noun's.
    Both sentences say it that way and none says "distance blur"; a label is cut from the
    sentence, so the rule wins over the grammar. "Distance vision" alone under a tick would
    have read as distance vision being on.
  - *The whole far picture is blurred alike*, the near bench with the board. No source
    says blur grows with distance, and a graded blur would be a measure I do not have.
  - *The night is a far view.* It is the same corridor; the brief names the board and the
    label only, and the lock now says so.
  - *The label view says "clear. Your notes name no effect here."* That is about the notes.
    No source says a short-sighted eye sees near things well, and the screen does not.
- **Independent review** (a fresh subagent, given the diff and nine invariants, not my
  conclusions). One must-fix, and it was mine from an hour before: I had lengthened the
  quote to its full stop, which brought in "so the pinhole produces a marked improvement",
  and listed nothing as unseen. A blurred board beside "a marked improvement" misleads. The
  words are the condition's `unseen` now. Taken from the should-fixes: three assertions
  that could not fail on their own are gone; the night picture is held to angle closure's
  night with its haloes off, byte for byte (it was only "not the healthy picture"); two
  test messages said short sight "leaves the label clear", more than the sources do; two
  comments rewrapped. Recorded as a known limit in the lock and the backlog: "uncorrected"
  is on the plate alone.
- **Test first:** `vision_logic.mjs` was extended before the code and failed on the missing
  `DRAWN_IN.distanceBlur`; its later cases were not seen failing one by one, so the
  mutations carry them: 14 (drawn on the label, not drawn at night, not offered, at the end
  of the list, the label cut to two words, out of the order, drawing the healthy picture,
  no renderer, fading colour too, the quote cut short, the other card cited first, the
  pinhole not listed, the unseen line dropped), 13 caught, none unmatched, the control
  survived. All were run again after the review's edits, against a scratch copy, so no
  source file was rewritten. The harness's new checks were not run against the old build:
  it has no short-sight radio, so the first click would have timed out.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900, all three views
  (`.tmp/solo-shots/2026-12-22c/`), before the review's fix; the fix adds one line to the
  plate, which the harness's fold and label checks walked at every size.
- **Cost:** one full browser run thrown away. I started it beside the review, and the
  must-fix needed a rebuild. `pip install` into the system Python failed on this box, so
  pytest ran from a venv (Python 3.13 here; CI runs 3.12). Both are lessons now.
- **Counts:** pytest 3,047 passed (unchanged: the ledger's tests are per citation and the
  citations are the same two). Typecheck clean. Logic harnesses 63 of 63 (264 plans, was
  252; seven effects). Source scan clean (34 sources). Browser harnesses 26 of 26 on the
  cloud box in one run; the vision harness 225 checks (was 212), the craft gate passed. No
  stylesheet changed. At 4x CPU slowdown a view's first blur took 395 ms and a switch 80 to
  106 ms.
- **CI:** `aaba78a` green on the first attempt (run 51121517161): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 2b, the field losses: `sideLoss` for glaucoma, advanced glaucoma and
  retinitis pigmentosa, `centreLoss` for dry AMD. They are new on screen (a shape with a
  soft edge), so read the lock's "a stage is drawn only as its own sentence gives it" first.
## 2026-12-22: two more conditions on the vision screen, and what no picture shows (twenty-fifth cloud run)

- **Orient:** CI green at `5718b03` (the journal push after it was still running and went
  green). No note from Caleb. A Tuesday, `competition` not far ahead: no sync. Fetched
  again after picking, before each build, before the full harness run and before pushing:
  nobody was on it.
- **Item:** backlog item 4, phase 2b, first part: the two conditions that need no new
  renderer, after dilating drops and acute angle closure. With it, the long-name wrap the
  backlog asked for before 2b, and the decision about photosensitivity.
- **Shipped:** `51c7ef4`. No dependency.
  - `OFFERED` is four. Both new conditions were drawable from the ledger as it stood; the
    logic test now fails if `OFFERED` is not exactly the ledger's drawable conditions.
  - `unseen` in the ledger: words a condition's cited sentences name that no picture shows.
    `plan.ts` gives the plate one line for them, "Not in the picture: painful red eye and
    nausea."; the pytest holds each to one of the condition's own sentences, whole words,
    and refuses a word for an effect; a condition whose unseen words are in no sentence
    the plate shows is not offered.
  - The lock has a "Built (phase 2b, first part)" section.
- **Decided, and why.**
  - *Photosensitivity has no picture.* It is how light feels. The knowledge base's line was
    cited for glare and the test's words for glare accepted "photosensitivity"; I took the
    citation out and tightened the test. The drops' glare stands on the card that says
    "glare", and "photosensitivity and photophobia" are said as not in the picture.
  - *Angle closure's pain and nausea* are the lock's rule ("the words carry them"). The
    plate already quoted the stem; a student skimming the marks would still learn "haloes
    and blur". The line under the sentences says what the picture left out.
  - *Haloes stay night-only* for angle closure too. The lock's open question about day
    haloes is still open; the switch says "not drawn here" by day.
  - *The switches' group* is "Effects: " and the name. "What after dilating drops does" was
    not English. I changed the harness's check from a pattern to the exact string.
- **What the harness found.** I made the cut-label check also measure each label against
  its own button and each row against the box, to hold the new long names. It failed on my
  first build at 740x360 and 667x375, and one of the failures was phase 2's: the cataract's
  "Poor night vision not drawn here" ran 11px out of the column on a phone on its side. I
  probed the geometry before fixing (the lesson held): the switch now wraps those words
  under the label.
- **Independent review** (a fresh subagent, given the diff and seven invariants, not my
  conclusions). It read the three citations against the files and found no clinical or
  logic fault. One must-fix: the lock was not amended (I wrote it while it read; it also
  asked that the "nowrap labels" floor be named as refined, which it now is). Taken from
  its should-fixes: the knowledge-base quote runs to its end, "(lasts 4–6 hours)", so the
  plate says the drops' effect passes; `Plan.unseen` was read only by tests and is gone; a
  type guard replaced a cast; two comments said more than the code; the harness checks
  that "not drawn here" stays inside its button. Left, in the backlog: `unseenIn` in
  TypeScript matches inside a word (only the pytest refuses "pain" for "painful");
  "photosensitivity and photophobia" are two words for one thing.
- **Test first:** `vision_logic.mjs` was extended before `plan.ts` and failed on the missing
  export, so its cases were not seen failing one by one; the pytest's new cases were written
  before the ledger changed and first ran after it (the install was still going). The
  mutations carry both: 26, of which 24 are caught (a condition dropped from the offer, a
  label allowed as unseen, the ledger's casing shown, the line left empty or reworded or
  cut to one, unseen in the picture's line, the glare citation put back, the halo phrases
  reordered, each of the checker's four rules removed, eight bad ledgers) and two controls
  survive. All 26 were run again after the review's edits. The harness's label check failed
  on a real build twice; its row check I ran against the old rules written back into the
  page, and it failed at 667x375 and nowhere else. The 200% zoom name check has not been
  seen failing: under the old rules the row grew instead of cutting the name.
- **Looked at:** 390x844, 320x568, 667x375 and 1440x900, both new conditions
  (`.tmp/solo-shots/2026-12-22b/`).
- **Counts:** pytest 3,047 passed (two more: three new, one citation fewer). Typecheck
  clean. Logic harnesses 63 of 63 (252 plans, was 204). Browser harnesses 26 of 26 on the
  cloud box in one run; the vision harness 212 checks (was 189), the craft gate passed.
  `/vision` loads 98.4 kB of CSS raw (20.5 gzipped, was 98.2); JS 810.0 kB raw, unchanged.
  At 4x CPU slowdown a view's first blur took 394 ms and a switch 98 to 161 ms.
- **CI:** `51c7ef4` green on the first attempt (run 51094337393): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 2b, second part: distance blur for short sight (a new kind, the board
  and the night blurred and the label clear), then the field losses.
## 2026-12-22: the corridor through a patient's eyes, for cataract and presbyopia (twenty-fourth cloud run)

- **Orient:** CI green at `2488bc6`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking, before each build and before pushing:
  nobody was on it.
- **Item:** backlog item 4, "see what patients see", phase 2: the screen at `/vision` with
  cataract and presbyopia, built from the lock and the ledger of phase 1.
- **Shipped:** `5718b03`. No dependency.
  - `components/vision/plan.ts`: what is drawn and said for a condition, a view and the
    switches. A label is cut out of the condition's own sentence ("Blur", "Glare", "Haloes",
    "Faded colours", "Poor night vision", "Poor near vision"); the line is a fixed frame
    round those words. A condition with an effect that has no renderer or no words is not
    offered, so nothing is half drawn.
  - `effects.ts`: each effect as arithmetic on the picture's bytes, tested without a
    browser. `scene.ts`: the corridor, drawn in code in the token colours, always 960 by 640.
  - `VisionScreen.tsx` and `styles/vision.css`: the picture, three views, a healthy-eye
    toggle, the line, a switch per effect, the plate, the conditions.
  - The lock has a "Built" section with every decision below.
- **Decided, and why.**
  - *The tab bar:* Vision is a sixth tab. The tab bar is the only way round a phone, and a
    door on Home or in the waiting room would have re-laid a locked screen. I changed
    `home_mobile_assert`'s count from five to six: the same check, as strict, on a new
    number. Its art is spectacles drawn in code, where the other five are rendered objects:
    rendered art needs a generator and a key. That one is Caleb's to replace.
  - *Canvas, not CSS filters:* the lock asks for it, and bytes can be compared. "Clear" is
    the healthy picture byte for byte because both are the same bytes.
  - *Glare by day:* the sentence shown for it ("…faded colours, glare and haloes") gives it
    no time of day; the one that says "night-time glare" is not used for the label. Glare
    needs a lamp in view, so the label view has none.
  - *Strengths:* all illustrations, said once on the plate. No slider.
- **Four faults my own checks or eyes found before the review.**
  - Every lamp was blue. The build's minifier writes `#ffffff` as `#fff` and my parser read
    three digits as a small number. Seen in the first screenshot; the harness now reads a
    lamp pixel and the LED red.
  - Small phones and phones on their side overflowed (the line under the fold at 360x640
    and 320x568, the page scrolling at 844x390). The harness's fold loop failed 8 of 151 on
    the first build. The views are one word each now and the picture shrinks on a short screen.
  - A repaint took 422 to 462 ms at 4x CPU slowdown. The blur is kept per view now: a
    view's first blurred picture takes 346 to 372 ms, a switch after it 77 to 156 ms.
  - Staff have seven tabs with Vision, and on a 360px-high phone on its side Admin was cut
    off at the foot of the rail (377px of tabs). Seven are 44px each there now. The check
    failed on the build before the fix (740x360 and 667x375).
- **Independent review** (a fresh subagent, given the diff and ten invariants, not my
  conclusions). Five must-fixes and thirteen should-fixes. Taken:
  - The plate disclaimed only strength; the ring, the veil and "darker" are invented looks
    too. It now reads "How each effect looks here, and how strong, is an illustration: your
    notes name it and do not describe it."
  - "Clear: nothing presbyopia does shows on…" was bad English and a claim about the
    disease. A clear view now says "Presbyopia. The corridor at night: clear. Your notes
    name no effect here." Every line has the one frame: whose eye, where, what.
  - "Gradual blur" labelled a still picture with a word about time: the label is "Blur".
  - The fade at the box's foot was read only when the condition changed; it is read after
    every choice. A focused control scrolls clear of it (`scroll-padding`).
  - The plate marked "faded colours" in one sentence and not the other: every effect's
    words are marked wherever a shown sentence carries them.
  - The corridor was painted on a cleared canvas, and 2,178 seam pixels let the page
    through (the harness counted them on the old build). One opaque coat first.
  - Poor night vision ran each channel through the curve, which made colours more
    saturated: it scales all three alike now, and a test holds the hue.
  - "Not in this view" became "not drawn here" (about the picture, and short enough for
    320px); view radios are named by their place ("The drop label, up close"); the chosen
    radio's dot is filled by its border, which forced colours keep; fonts that are slow no
    longer leave the canvas blank; five comments that said more than the code.
  - Its test notes: the lines are pinned word for word, the blur is compared with a plain
    box blur at ten sizes, lamps outside the picture are tested, the harness waits for the
    exact picture, console errors are read in every context, the first blur is timed.
  - Left, in the backlog: a browser that randomises canvas readback, 568x320 on its side,
    haloes by day, long condition names, and the rest of its list.
- **Test first:** `vision_logic.mjs` was written before `plan.ts` and `effects.ts` and failed
  on the missing modules; its cases were not seen failing one by one, so the mutations carry
  it: 31 ways of breaking the two modules (an effect drawn in a view it has no place in,
  the healthy eye ignored, a switch ignored, the line naming everything, a label not from
  its sentence, a half-drawable condition offered, the two clear lines swapped, a tinted
  light, a hard-edged glare, a halo as a disc, the caller's order, the input written to, a
  hue shift at night, among others): 31 caught, none unmatched, the control (glare at 140
  for 150) survived. The first pass had two survivors (the view's words, a tinted light)
  and both have tests now. It also caught a real bug in my faster blur: a clamped array
  rounds, and I had added a half before storing.
  `vision_assert.mjs` failed on real builds three times, as above. Two of its checks have
  never been seen failing (a label cut to an ellipsis, the fade going stale): the old build
  passed both at every size I run.
- **Looked at:** 390x844, 320x568, 844x390 and 1440x900 (`.tmp/solo-shots/2026-12-22/`), all
  three views, both conditions.
- **Counts:** pytest 3,045 passed. Typecheck clean. Logic harnesses 63 of 63 (one new).
  Source scan clean (34 sources). Browser harnesses 26 of 26 on the cloud box in one run
  (one new, 189 checks); the craft gate passes `/vision` at all four sizes. `/vision` loads
  98.2 kB of CSS raw (20.5 gzipped), the lightest game screen; JS as every route, 810.0 kB raw.
- **CI:** `5718b03` green on the first attempt (run 51071169248): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 2b, the other nine conditions. Start with the two that need no new
  renderer (after dilating drops, acute angle closure), then the field losses.
## 2026-12-22: the vision simulators get a source ledger and a lock (twenty-third cloud run)

- **Orient:** CI green at `19e1d3f`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking, before the gates and before pushing:
  nobody was on it.
- **Item:** backlog item 4, the next epic, "see what patients see", phase 1: each condition
  with its source passage, concepts and a lock. No picture is built yet.
- **Shipped:** `4eddafd`.
  - `frontend/src/components/vision/sources.json`, the ledger: eleven conditions (cataract,
    glaucoma, advanced glaucoma, dry AMD, wet AMD, retinal detachment, after dilating
    drops, acute angle closure, short sight, presbyopia, retinitis pigmentosa), thirteen
    kinds of effect, 24 citations, each a sentence from the card bank or the knowledge base.
    Nothing imports it yet.
  - `tests/content/test_vision_sources.py` holds it: a quote must be in a card's stem or
    explanation or one knowledge-base line; that passage must name the condition, and for a
    card only the stem, the explanation or a correct option counts (three of four options
    are wrong on purpose); and the quote must carry a word for the effect it is cited for.
  - The lock, "Through their eyes" (`/vision`), in `docs/design-locks.md`.
- **Where the sources are.** The knowledge-base file says little about what a patient sees
  (two usable lines: the Amsler grid and the dilation warning). The card bank says a lot:
  2,250 cards, and I read every stem and explanation that carries a symptom word.
- **Concepts.** Three static mocks on one code-drawn corridor, shot at 390x844 and 1440x900
  (`.tmp/solo-shots/2026-12-22/`): A, one scene with a switch per effect; B, a wipe between
  the healthy eye and the condition; C, the condition across three jobs (read the queue
  board, read the drop label, walk the corridor at night).
- **Independent review** (a fresh subagent, given the charter, the foundation lock, the
  ledger and the screenshots, not my ranking). It ranked A, then C, then B, and asked for
  A's frame with C's three jobs as views of one full-size scene. B goes: a wipe only works
  for an effect over the whole field, it cuts a field defect in half, and the line reads as
  a hemianopia. Its faults with my pictures are the lock's rules now: I had drawn glaucoma
  as a grey fog beside a sentence that says the loss "often goes unnoticed"; I had fused dry
  and wet AMD, which the sentence contrasts; the curtain's side and edge, the patch's size
  and every strength were invented; C gave each of a detachment's symptoms to a different
  job, which teaches something false; a crop that cuts a word looks like field loss; chip
  state was colour only and compare was hold-only.
- **It sent six citations back, and I changed the ledger for each.** `dim` is `nightLoss`
  now, drawn in the night view only (the sources say "poor night vision", not a dark
  scene). Cataract's faded colours cite the explanation first, the stem second. AMD is two
  conditions, and the two fragments about the Amsler grid are gone. Glaucoma keeps only
  "lost first"; the tunnel is advanced glaucoma's. Hemianopia is out (the source never says
  which half) and so is optic neuritis (its sentence is about optic-nerve disease in
  general, and the loss is in one eye). I also tightened the words: "central" alone and
  "peripheral" alone no longer license a field loss.
- **Test first:** the test was written before the ledger and failed on the missing file
  (2 failed; the parametrised cases cannot exist without a ledger, so they were not seen
  failing one by one). The mutations carry it: 14 ways of breaking the ledger (a word
  changed in a quote, a wrong option cited, a cataract sentence cited for glaucoma, for a
  curtain, an empty source list, an unknown kind, a file outside the sources, a repeated
  id, a kind nothing cites, a two-word quote, a one-letter alias, a condition with no
  effect, a dilation sentence under angle closure, an extra key) and 5 ways of breaking the
  checker (options made quotable, wrong options allowed to name the condition, the quote
  check made always true, the word check made always true, a loosened word): 19 caught,
  no pattern missed, the control (the list reversed) survived. The first pass had one
  survivor, the word check removed, because nothing tested the rule except a ledger that
  obeyed it; it has its own test now.
- **Counts:** pytest 3,045 passed (34 new). Typecheck clean. Logic harnesses 62 of 62. No
  component or stylesheet changed, so no browser harness ran here; CI built the tree.
- **CI:** `4eddafd` green on the first attempt (run 51037980755): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4 phase 2, the screen with the first two conditions. Cataract and presbyopia
  between them use all three views and five kinds of effect.
## 2026-12-22: the banner, the tour and the palette take the face of the screen they are over (twenty-second cloud run)

- **Orient:** CI green at `ee2a45b`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking, before each full harness run and before
  pushing: nobody was on it.
- **Item:** the first remainder of backlog item 3, the top open one. The offline banner,
  the first-run tour and the command palette are drawn outside every screen's root, so they
  inherited the body's font, Inter, which no redesigned screen loads.
- **Shipped:** `82402a0`. The banner and the palette ask the route (`craftedFace` in
  `components/game/screens.ts`) and write `.ct-face` (three lines in `craft.css`); the
  tour's card names the Atkinson face in `tour.css`, because every stop is on a redesigned
  screen. On the sign-in and the studio nothing changes. No dependency.
- **Measured**, in Chromium, by which font file each glyph came from (CDP's platform
  fonts) and which files the page asked for:

  | | before | after |
  |---|---|---|
  | banner, offline on Home, the check-in, the staff room | system font (Inter asked for, 48.3 kB, cannot arrive) | Atkinson, already loaded; nothing asked |
  | the tour's first card on Home | Inter, 48.3 kB fetched | Atkinson; nothing more fetched |
  | the palette on Home | Inter and JetBrains Mono, 79.6 kB fetched | Atkinson and Atkinson Mono, 17.8 kB fetched |
  | banner on the sign-in and the studio, the studio's palette | Inter, JetBrains Mono | the same |

  The palette's hints are the first mono glyphs on Home, so it still fetches one file.
- **My first build was wrong, and my own harness said so.** I began with one CSS rule,
  `body:has(.gm, .ci, .sr)`. The tour check still saw Inter asked for: every tour element
  computed to Atkinson when I looked, so I recorded the instant of the request, and the
  first card was on screen before the game shell's root had mounted. I gave the tour its
  own face and kept the rule for the other two.
- **Independent review** (a fresh subagent, given the diff and six invariants, not my
  conclusions) then found the same fault in what I had kept: every root arrives by dynamic
  import, so an app opened while already offline draws the banner before any root, in
  Inter, and my harness only went offline after waiting for the root. That is the banner's
  main case. So the `:has` rule is gone and the face is chosen from the route, right from
  the first frame. It also found three comments that said more than the code (the
  change-password card opens over any screen, not only its own; a redesigned screen has
  not always loaded the mono face; "the first card is drawn before the shell" is "can
  be"), all rewritten, and holes in both tests, closed: the tour rule's pattern accepted a
  rule behind a root, bare family names and the `font` shorthand were not read, the
  overlay's own file was not read, the Atkinson pattern had no proof it can match, and the
  studio's banner was not looked at. Left open, in the backlog: a session that ends
  mid-tour leaves the card up over the sign-in (an older fault, `TourProvider` never
  clears its steps); the harness reads only the tour's first card; the password card and
  the error screen are still in Inter over a redesigned screen.
- **Test first:** `outside_faces_assert.mjs`, watched failing on the old build before any
  fix: 27 of 42 checks red, and the 15 green were the preconditions and the old screens.
  In its final form the old build fails 38 of 62 and the new build passes 63 of 63 (the old
  build stops one check short in the tour). It now opens each redesigned screen with the
  browser saying "offline" from the first script and records the frame the banner is added
  in: the root was not there yet on all three, and the banner already computed to the
  screen's family. `tour_engine_test.mjs` has three new checks (the route helper, every
  stop on a redesigned screen, the tour's stylesheet and files name no other face). They
  were added with the fix, so I broke the fix 13 ways afterwards (the card's face dropped,
  set to the old one, put behind a root; a bare `Inter`, a mono stack, the shorthand, an
  old variable; an inline family in the overlay; a stop on the studio; the helper saying
  yes to everything, forgetting the check-in, forgetting staff sub-pages, taking any
  `/admin` prefix): 13 caught, no pattern missed, the control survived. The browser
  harness's own mutants were the two builds it was run against that were wrong: the old
  one, and my first.
- **Looked at:** old against new at 390x844 and 1440x900 for the tour's first and third
  cards, the palette and the banner. Line breaks in the tour card move by a word; nothing
  is clipped. What I saw and did not touch: on a phone the banner lies over the HUD and is
  hard to read. It is from before the redesign and needs a design of its own (backlog).
- **Counts:** typecheck clean. Logic harnesses 62 of 62. Source scan clean. Browser
  harnesses 25 of 25 on the cloud box in one run (one new). Pytest not run here: no Python
  changed; CI ran it.
- **CI:** `82402a0` green on the first attempt (run 51020848503): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 4, the vision simulators, phase 1 (each condition with its source passage,
  concepts and a lock). The font remainders left in item 3 are small and can wait.
## 2026-12-22: every typeface is a file in the repo, and none is preloaded (twenty-first cloud run)

- **Orient:** CI was red on `a71ca13`, the last journal commit: the production build failed
  on `next/font/google` (8 errors, every one a font fetch), the third time in two days. The
  playbook makes a red run the item, and backlog item 3 is its cure, so this run is item 3.
  No note from Caleb. `competition` is two commits ahead, so no sync. Fetched again after
  picking, before the full harness run and before pushing: nobody was on it.
- **Shipped:** `de0a817`. `app/layout.tsx` took seven families from `next/font/google`.
  Five are now `next/font/local` faces on the same CSS variables (Inter, JetBrains Mono,
  Outfit, Bricolage Grotesque, Manrope), from the latin files Google served: I copied them
  out of the old build, and the new build gives them the same content hashes. Each weight
  is declared on its own as Google declared it. The other two, Playfair Display and
  Bungee, had no reader (`--font-flourish` and `--font-arcade` appear nowhere), and
  Caleb's deletion list already said to delete them; they are ticked there. No
  dependency. The five OFL texts are from the fonts' own folders in Google's fonts
  repository.
- **The check the item asked for, made able to fail.** With the network to Google cut
  (`HTTPS_PROXY` at a dead port) and `.next` deleted, the old tree's build exits 1 and the
  new tree's exits 0. My first try at this passed the old tree: a warm `.next` holds the
  fetched fonts. That is a lesson now.
- **Measured: what each route preloads and fetches.** A scratch recording in Chromium of
  13 addresses at 390x844 and 1440x900: the preload links, every `.woff2` response, and
  for every element with text the font file its glyphs came from (CDP's platform fonts).

  | | before | after |
  |---|---|---|
  | preloaded on every route | 8 files, 268.8 kB | none |
  | Home, the tutor, a consult, the staff room, not-found: fonts fetched | 332.5 kB | 63.7 kB |
  | check-in, the craft page | 350.3 kB | 81.5 kB |
  | the waiting room, the League | 387.9 kB | 119.1 kB |
  | flashcards | 350.3 to 387.9 kB | 81.5 to 119.1 kB |
  | the sign-in | 268.8 kB | 80.5 kB |
  | the studio (phone / desktop with the palette open) | 268.8 kB | 145.8 / 177.2 kB |

  A game screen at rest draws no glyph in any of the five old faces, before or after: it
  was paying 268.8 kB for nothing. The repo grows by 177.2 kB of font files.
- **Does it look the same?** Once a face has loaded, yes. Every element's glyph runs (which
  file, how many glyphs) are the same on every address whose text is fixed; the tutor's
  greeting and the flashcards marquee differ, and they differ old against old as well. The
  boxes were noisy (old against old, 22 of 26 recordings differ, on animated elements), so
  for the three screens that draw the old faces (sign-in, studio, the password card) I
  compared index by index: the new build differs from the old only at the elements where
  the old differs from itself.
- **What does change, said plainly.** (1) The sign-in's first visit on a device shows the
  fallback and then swaps; Inter and Outfit used to be preloaded. (2) Google served seven
  subsets of Inter under `unicode-range`; I kept latin only, as the redesign's three faces
  do. No character in `src/` needs another subset (scanned against the old build's
  ranges), but a name or a server message with ā, ł or ễ on the studio's rail or in the
  sign-in's error text now falls to the next font. (3) `next/font/local` measures the
  fallback's metrics from the file, and they differ from Google's table by under a point
  (Inter's size-adjust 107.12% to 107.89%); that shows only before the swap. (4) The
  families are named `sans`, `mono`, `display`, `homeDisplay` and `manrope` now; nothing
  reads the old names. All four are in the backlog with what would undo each.
- **Test first:** `fonts_local_logic.mjs`, watched failing on the old tree ("layout.tsx
  imports next/font/google"). It then found something I had not looked for: the Tailwind
  theme in `styles/index.css` reads three font variables nothing defines, the same trap
  that once put 83% of a phone's text in Times. Nothing is drawn wrong by it today (body
  sets its own face, no component uses the utilities), fixing it changes what `code` and
  `kbd` inherit, and so the test names the three as known and fails when they are gone.
  It is in the backlog. 27 mutations (the Google import back, in backticks, in a script;
  a face preloaded, with the old line left in a trailing comment; a missing file, a file
  outside the folder, junk in the folder, an undeclared file; a variable off `<html>`,
  renamed, shared by two faces, read by nothing; a stylesheet reading an undefined one;
  Outfit as one range, a weight dropped; a licence missing, swapped, not the OFL; and so
  on): 27 caught, no pattern missed, the control survived. One was caught for the wrong
  reason (my rename left junk in the folder), so I deleted an Atkinson licence by hand and
  watched the right assertion fire.
- **Independent review** (a fresh subagent, given the diff and six invariants, not my
  conclusions). It found my main comment false: I had written that only the sign-in, the
  password card and the studio draw the old faces. The offline banner, the tour and the
  command palette are in the body font on game routes, so they draw Inter too, and the
  banner shows exactly when Inter cannot be fetched. I had only recorded screens at rest.
  The comment and the test's header now say so, and moving the three to the Atkinson face
  is the first remainder in the backlog. It also caught `verify.md` saying "every failure
  is real" (CI still installs packages from the network), fixed, and seven holes in the
  test, closed: licences matched by first word (either Atkinson licence could go), weights
  unchecked, a trailing `//` comment hiding `preload: true`, a loose `<html>` pattern, an
  unquoted `@import url(https…)`, a backtick import, and `scripts/` unscanned. On weight
  resolution, the licences and readers of the two deleted faces it found nothing. Left
  open, in the backlog: `font_fallback_assert.mjs` visits neither screen that draws the old
  faces.
- **Counts:** pytest 3,011 passed. Typecheck clean. Logic harnesses 62 of 62 (one new).
  Source scan clean. Browser harnesses 24 of 24 on the cloud box in one run (comments and
  the new test changed after that build; CI built the pushed tree).
- **CI:** `de0a817` green on the first attempt (run 50998821784): pytest, typecheck and build
  with every browser harness, supply-chain audit. The build fetched nothing. I held this
  entry until it finished.
- Next: the first remainder of item 3 (the offline banner, the tour and the palette onto
  the Atkinson face), or item 4, the vision simulators, the next epic.
## 2026-12-22: the old shell's rules load on the studio alone (twentieth cloud run)

- **Orient:** CI green at `b7616d3`; the run on `d711922` (the journal) was still going when
  I started and nothing was red. No note from Caleb. `competition` is two commits ahead, so
  no sync. Fetched again after picking, before the full harness run and before pushing:
  nobody was on it.
- **Item:** backlog item 2's next remainder, the top open item: `/admin` (205.1 kB) and
  `/cases` (211.1 kB) were still over 200 kB of CSS, and `aurora/studio.css` loaded on
  every route.
- **Shipped:** `e77b2ee`. The backlog named the studio's own stylesheet. Reading who draws
  what found twice as much: the studio is the one screen `AppShell` still stands in the old
  shell (the Atlas Rail, the mesh, the edge handle, the phone's bottom bar and its account
  sheet), because every other route under `(shell)` has a game screen and returns before
  the rail. So 107 rules and five `@keyframes` came out of `aurora.css` into a new
  `aurora/rail.css`, rule for rule and in order, and the studio's layout imports that file
  and `aurora/studio.css`. `index.css` imports neither. No dependency.
- **Measured**, `solo_baseline.mjs --no-fps`, first-load CSS in kB raw (gzipped), old build
  against new:

  | route | before | after |
  |---|---|---|
  | `/` (sign-in), not-found | 139.4 (25.4) | 116.9 (20.9) |
  | `/homepage` | 159.7 (29.7) | 137.3 (25.2) |
  | `/checkin` | 174.1 (32.1) | 151.6 (27.6) |
  | `/chat` | 180.6 (33.8) | 158.1 (29.3) |
  | `/flashcards` | 191.0 (34.7) | 168.5 (30.2) |
  | `/leaderboard` | 192.3 (35.1) | 169.8 (30.6) |
  | `/admin` and its four parts | 205.1 (36.8) | 182.6 (32.3) |
  | `/cases` | 211.1 (39.2) | 188.7 (34.7) |
  | `/studio` | 139.4 (25.4) | 138.2 (26.2) |

  Every route but the studio is 22.5 kB raw (4.5 gzipped) lighter, and the item's check is
  met: every route is under 200 kB raw. The studio is 1.2 kB raw lighter and 0.8 kB gzipped
  heavier (two files compress apart). JS did not move. Since the seventeenth run began,
  `/cases` has gone from 598.8 kB to 188.7.
- **Moving a file moves it in the cascade, and that changed two things I had to put back.**
  The two files sat in the middle of the global stylesheet and now load after all of it. A
  rule of theirs that used to lose a tie to a later global rule of the same weight now wins.
  My first recording of every element's computed style, old build against new, caught one:
  the command palette's focus ring on the studio changed colour, because
  `:where(.aurora-shell) :focus-visible` had always lost its outline to `fx.css`'s ring. I
  then listed every equal-weight pair that can land on one element (a script over the
  moved rules and everything that used to follow them) and found the second, which the
  recording could not see because I had switched transitions off to steady it: a card
  carries `.lib-card` and `.aurora-press`, and the press-down primitive's transition and
  pressed scale had always won over the studio's own springs. Both are written back to
  the old outcome: the dead outline is deleted from the shell's focus rule, and the
  primitive's two results are restated last in `studio.css`. Whether the springs should
  win instead is a design question, and it is in the backlog.
- **Does the studio look the same?** 46 recordings a build (the studio at rest, rail pinned,
  account sheet, palette, palette with keyboard focus, a card held down, a selected card
  held down, Surprise me and Save held down, keyboard focus in the rail, the same with full
  motion, and nine other addresses, each at 390x844 and 1440x900): every element's box and
  whole computed style with `::before` and `::after`, transitions left on. Old against old,
  for the noise floor: 34 of 46 identical (the HUD's ticker counts down, and the tutor draws
  a random greeting). New against old, recorded side by side: 44 of 46, all 28 studio states
  identical, and the two that differ are the tutor's greeting. None of the 51 moved classes
  is on any element of the 18 recordings of other screens.
- **Test first:** `route_styles_logic.mjs` was extended before the cut and watched failing
  ("index.css imports studio.css: every route would load it"). It now holds: the studio's
  route imports both files in order and no other route does; `index.css` reaches neither,
  however deep its imports; the rail is drawn only in `AppShell`, past the game branch, and
  only `(shell)/layout.tsx` mounts `AppShell`; every selector in the two files requires a
  class only the rail or the studio writes; and no rule every route loads can match only
  them. 26 mutations (either file back in `index.css` or behind a nested import, an import
  dropped or out of order, Home loading the rail's file, a rail rule back in `aurora.css`,
  in a media query, in `index.css` itself, a shared class's rule in `rail.css`, a negated
  one, a game component writing a rail class or drawing the rail, `gameScreen` answering
  nothing, a new route in the old shell, and so on): 26 caught, no pattern missed, the
  control survived.
- **The moment:** `route_styles_assert.mjs` now goes from Home to the studio through the
  profile menu inside one page: Home has no rule for the rail or the studio, and both
  files' rules are loaded when their roots are first drawn. It holds the two ties too: the
  three pressed controls' transition, a card's and Surprise me's pressed scale, and the
  focus ring. Against the old build 9 checks fail, the nine that should (the rules are on
  every route). Against a build I made without the two fixes, 6 fail, the six about the
  ties. Against the new build, all pass.
- **Independent review** (a fresh subagent, given the diff and five invariants, not my
  conclusions). On the move it found nothing: the rules of the three files are the old two
  files' rules with only the edits named above; no moved class, keyframe or custom property
  is used off the studio; and its own tie search found the same two pairs and no third. On
  the test it found seven holes, and I closed six: a rule written in `index.css` itself, a
  nested `@import`, `gameScreen`'s body not pinned, a `[segment]` key in the screen map,
  another layout mounting `AppShell`, and a class inside `:not()` counting as carried. Still
  open, and written into the test's own comment: a class written on a line with no quote
  mark is not seen (the dead-styles test reads lines the same way). It also caught three
  comments of mine that said more than the code does, fixed, and noted that a stylesheet
  stays in the document after a client navigation away, so "on /studio alone" is per
  document load. That is harmless here because every selector needs a rail or studio class.
- **Two things that cost time.** A server I had started on a port kept serving the first
  build after I copied the second over its folder and started another, which died on the
  taken port without a word; I compared a stale build for a few minutes before checking
  the stylesheet names. And 46 recordings in one JSON string passed Node's string limit
  after eight minutes of recording: one file per recording now.
- **Counts:** typecheck clean. Logic harnesses 61 of 61. Source scan clean. Browser
  harnesses 24 of 24 on the cloud box in one run (three comments changed after that build;
  CI built the pushed tree). Pytest not run here: no Python changed; CI ran it.
- **CI:** `e77b2ee` green on the second attempt (run 50983785830): pytest, typecheck and build
  with every browser harness, supply-chain audit. The first attempt's build failed on
  `next/font/google` alone (24 errors, every one a font fetch), which the playbook gives one
  re-run, and which item 3 exists to end. I held this entry until it finished.
- Next: item 3, self-hosting the fonts. Or what is left of item 2: the helpers in
  `aurora.css` that no route seems to import any more.
## 2026-12-22: the rules nothing can match are gone from every route (nineteenth cloud run)

- **Orient:** CI green at `3e34807`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking, before each harness run and before
  pushing: nobody was on it.
- **Item:** backlog item 2's last remainder, the top open item: the stylesheets from before
  the redesign, which every route still loaded.
- **Shipped:** `b7616d3`. Seven shared stylesheets lost every rule whose selector names a
  class no component writes: the old dashboard, chat, flashcards, dark console, mascot logo
  and screen wipe. 761 rules of 1,039 and 35 `@keyframes` of 51. No kept rule changed, no
  dependency, nothing on screen changed. The item named `aurora.css` and `eyebot.css`; the
  same reading found five more shared files with dead rules (`gemini-gradients.css`,
  `motion.css`, `brand-mascot.css`, `fx.css`, `studio.css`) and none at all in the
  redesign's own 20 files, so I cut those five too. Half of item 7 went with it (the
  `.console-dark` rules).
- **Measured**, source bytes, the seven files: 185.1 kB to 65.7 (`aurora.css` 80.2 to 33.4,
  `eyebot.css` 60.9 to 11.2, `gemini-gradients.css` 15.5 to 4.2). And
  `solo_baseline.mjs --no-fps`, first-load CSS in kB raw (gzipped), old build against new:

  | route | before | after |
  |---|---|---|
  | `/` (sign-in), `/studio`, not-found | 225.2 (40.0) | 139.4 (25.4) |
  | `/homepage` | 245.6 (44.3) | 159.7 (29.7) |
  | `/checkin` | 259.9 (46.7) | 174.1 (32.1) |
  | `/chat` | 266.4 (48.4) | 180.6 (33.8) |
  | `/flashcards` | 276.8 (49.3) | 191.0 (34.7) |
  | `/leaderboard` | 278.1 (49.7) | 192.3 (35.1) |
  | `/admin` and its four parts | 290.9 (51.4) | 205.1 (36.8) |
  | `/cases` | 296.9 (53.8) | 211.1 (39.2) |

  Every route is 85.8 kB raw (14.6 gzipped) lighter. JS did not move.
- **The item's check is not fully met.** It asked for every route under 200 kB raw. The
  staff room is at 205.1 and the waiting room at 211.1. What keeps them there is their own
  screens' files, which have no dead rule, on top of 139.4 kB that every route shares. The
  next cut is in the backlog.
- **How I decided a rule was dead.** An element can carry a class only if the source writes
  it. No markup comes from the server and nothing sets `innerHTML`. So a class is live if
  its name is a whole word in a `.ts` or `.tsx` file outside comments, or starts with a
  prefix the source builds names from. A rule is dead if its selector names a class that is
  not live. That errs towards keeping. Seven plain words passed by coincidence (`app`,
  `sidebar`, `main`, `content`, `msg`, `stat-card`, `card`); I read every use and none is a
  class, so their rules went too. A one-off script did the cut with postcss, which is
  already in `node_modules`; nothing was added.
- **Test first:** `dead_styles_logic.mjs`, written before the cut and watched failing on the
  old files ("aurora.css styles 154 class(es) no element can carry"). It holds every
  stylesheet under `src/`, not only the old ones. It then caught two things my script had
  missed: `shimmer` and `bar-grow`, keyframes whose last user was itself a rule I had just
  cut. 13 mutations (a dead class back, inside a media query, as a descendant, in a selector
  list, behind `:not()`, in a redesign file, a rule for `.card`, an unused keyframes block,
  a component that stops writing a class, a plain word that becomes a class, and so on): 13
  caught, no pattern missed, the control survived. My first mutation run reported three
  survivors; they were quoting errors in my script and it now counts a script error as a
  failure.
- **Does every screen look the same?** I recorded 23 addresses and states (sign-in, its
  typed and forgot steps, check-in, Home, Home with the command palette and with the
  change-password card, the tutor, flashcards, the waiting room, a consult, the League, the
  studio, the staff room's seven views, the craft page, not-found) at 390x844 and
  1440x900: for every element, its box and its whole computed style, with `::before` and
  `::after`. The old build twice, for the noise floor: 45 of 46 recordings identical, one
  staff audit page shifted a row. The new build against the old: 46 of 46 identical. I also
  asked every recorded page for each of the 422 cut classes: none was on any element.
- **Two things that nearly fooled me.** The first old-against-old comparison differed on
  every element of every page. The cause was mine: Chromium lists custom properties in a
  different order from one process to the next, and I hashed them in the order given.
  Sorted, the noise went. And one screen did differ in a first new-against-old run: the
  flashcards marquee's headline, on desktop. Six more recordings of the new build gave the
  old layout three times and the other three times: the marquee picks its line itself, as
  the seventeenth run found.
- **A harness held a class no component writes, and I broke it.** The first full harness
  run went red on its first harness: `aurora_assert.mjs` builds an element with
  `aurora-gemini-accent` and holds it to a gradient, an animation and a reduced-motion
  freeze. I had cut it. I restored the rule and its keyframes (I do not edit a harness to
  get a pass), and the new test names it as the one held class, checking that the harness
  still holds it and that the source still does not write it. Whether to use the accent or
  delete it with its checks is in the backlog. That run cost 25 minutes; a grep of
  `tests/` for the cut names would have cost a second, and is now a lesson.
- **Independent review** (a fresh subagent, given the diff and five invariants, not my
  conclusions). On the cut it found nothing: of the removed selectors, all but the seven
  plain words and two comment-only names appear nowhere in `src` or `public`; it listed
  every dynamic class the source builds and none can produce a removed name; every kept
  rule is identical and in the same order; no removed keyframes block is named anywhere.
  On the test it found holes, and I closed what I could: words are now read only from
  between a line's first and last quote mark (a planted `.header`, `.topbar` and
  `.skeleton` now fail; they passed before), and `--name-${…}` is no longer a class
  prefix. Still open, and written into the test's own comment: a word in any string counts
  (`.title` and `.grade-card` pass), a prefix an id uses covers classes too (`pt-`, `p-`),
  each class is checked alone and never the combination, and `[class*=…]` is not read. The
  test is a floor. It also named stale comments, fixed, and about 60 custom properties
  nothing reads now, which are in the backlog.
- **Counts:** pytest 3,011 passed. Typecheck clean. Logic harnesses 61 of 61 (one new).
  Source scan clean. Browser harnesses 24 of 24 on the cloud box, in two halves: the
  container restarted during the fifteenth, so I served the same build again and ran the
  last ten one by one.
- **CI:** `b7616d3` green on the first attempt (run 50965462473): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 3, self-hosting the fonts. Or the 11 kB that keeps two routes over 200,
  starting with the studio's own stylesheet, which every route loads.
## 2026-12-22: the Monday ceremony loads only when there is a result (eighteenth cloud run)

- **Orient:** CI green at `9a76d9e`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again before the full harness run and before pushing: nobody
  was on it.
- **Item:** backlog item 2's first remainder, the top open item: Home loaded the League's
  54 kB stylesheet on every visit, for a ceremony that plays once a week.
- **Shipped:** `78fcf26`. The shell mounts a small gate (`components/game/CeremonyGate.tsx`)
  that asks the server for last week's result, as before. The ceremony itself
  (`components/league/Ceremony.tsx`) is now a chunk the gate fetches with `import()` only
  when a result comes back, and that chunk imports `league.css`, so the two arrive
  together. Home's layout no longer imports it. Nothing on screen changed, no dependency.
- **Measured**, `solo_baseline.mjs --no-fps`, kB raw (gzipped), old build against new:

  | route | before | after |
  |---|---|---|
  | `/homepage` CSS | 298.5 (54.0) | 245.6 (44.3) |
  | every other route's CSS | unchanged | unchanged |
  | JS the HTML names, every route | 809.7 (254.2) | 809.7 (254.2) |

  The item's check asked for `/homepage` under 250: 245.6. The ceremony's script is a
  25.8 kB chunk of its own now, but the JS number did not move, so I do not claim a JS
  saving: the baseline counts only the scripts a route's HTML names. With a result waiting
  on the mocks, the card was up 0.5 s after the navigation started, on this box, with no
  throttling.
- **Decided: a chunk that cannot be fetched draws nothing and seals nothing.** On a train
  with no signal the `import()` fails. The gate swallows that: Home stands, the result is
  not marked seen, and the server offers it again on the next visit. `React.lazy` would have
  thrown the failure into the page's error screen, so the gate holds the component in state
  instead.
- **Decided: the ceremony may import a stylesheet, and nothing else may.** Yesterday's rule
  was "only a route's layout or page imports a screen's stylesheet", because a component's
  import lands after first paint. For a chunk fetched on demand that is the point, and
  `import()` waits for the stylesheet. The test now names this one exception and holds the
  ceremony to exactly the League's file.
- **Test first:** `route_styles_logic.mjs` was changed before the code and watched failing
  ("CeremonyGate.tsx holds the ceremony's gate"). It then failed at collection, so its other
  new lines were not seen failing one by one; ten mutations carry that (the stylesheet back
  on Home's layout, the ceremony imported statically by the shell or the gate, a second
  importer, the gate pulling a League component, the ceremony without its stylesheet or
  with a second one, and so on): ten caught, no pattern missed, the control survived.
- **The moment:** `route_styles_assert.mjs` holds the result back until Home is seen with no
  League rule in the document, lets it go, and checks the rules for `.du-cer` were loaded
  the instant the dialog was added, and that the dialog is open and laid out. A second
  scenario refuses every fetch after Home has loaded: no dialog, no page error, no seal.
  Run against the old build first: three checks failed, the three that should.
- **One check that could not fail, cut.** I first wrote "Home fetches the ceremony" as a
  count of refused requests. It passed on the old build, where there was no chunk to fetch:
  the router's prefetches fetch scripts and stylesheets too. I could not make it tell the
  two builds apart cheaply, so it is gone; "not drawn" beside "drawn when not refused" is
  the evidence.
- **No independent review this run.** The change is 30 lines of code and its claim (the
  stylesheet is there when the dialog is drawn) is measured in the browser. I looked at the
  ceremony over Home at 390x844 and 1440x900: styled, as before.
- **Counts:** typecheck clean. Logic harnesses 60 of 60. Source scan clean, 32 craft
  sources. Browser harnesses 24 of 24 on the cloud box (the League's 269 checks, the craft
  gate's 1,060). Pytest not run here: no Python changed; CI ran it.
- **CI:** `78fcf26` green on the first attempt (run 50943371246): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: the other remainder of item 2, the 100 kB of pre-redesign rules (`aurora.css`,
  `eyebot.css`) every route still loads. Or item 3, self-hosting the fonts.
## 2026-12-21: each screen's stylesheet loads with its own route (seventeenth cloud run)

- **Orient:** CI green at `c09c0ff`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking, before the full harness run and before
  pushing: nobody was on it.
- **Item:** backlog item 2, the top open item.
- **Shipped:** `d3e158b`. `styles/index.css` no longer imports a screen's file. Each one is
  imported by a route file of the route that draws it: check-in, Home, the tutor,
  flashcards, the League and the staff room (all seven files) by their layouts, the
  patients' file by the `/cases` layout (the waiting room and the consult room both draw
  it), and the waiting room's by its page, because that layout also wraps the consult room.
  Home also imports the League's, because the Monday ceremony plays over the lobby. No rule
  changed, nothing on screen changed, no dependency.
- **Measured: first-load CSS per route**, `solo_baseline.mjs --no-fps`, kB raw (gzipped).
  JS did not move.

  | route | before | after |
  |---|---|---|
  | `/` (sign-in), `/studio`, not-found | 598.8 (100.3) | 225.2 (40.0) |
  | `/checkin` | 598.8 (100.3) | 259.9 (46.7) |
  | `/chat` | 598.8 (100.3) | 266.4 (48.4) |
  | `/flashcards` | 598.8 (100.3) | 276.8 (49.3) |
  | `/leaderboard` | 598.8 (100.3) | 278.1 (49.7) |
  | `/admin` and its four parts | 598.8 (100.3) | 290.9 (51.4) |
  | `/cases` | 598.8 (100.3) | 296.9 (53.8) |
  | `/homepage` | 598.8 (100.3) | 298.5 (54.0) |

  The item's check asked for `/checkin` and `/homepage` under 300: 259.9 and 298.5. Home
  clears it by 1.5 kB, and 54 of its kB are the League's, loaded for a ceremony that plays
  once a week. That is the next cut (backlog). The League's file is one chunk shared by
  both routes, not two copies.
- **Does every screen look the same?** Before touching anything I served the old build and
  recorded 18 addresses at 390x844 and 1440x900: a screenshot, and for every element its
  box and 23 computed properties. Twice, for the noise floor: only the HUD's streak
  countdown moved. After the change, the same 36 recordings differ from the old ones in the
  countdown, and in the flashcards marquee's line, which the same build draws either way
  (six loads: three of each; the line is random and my pin did not hold it). Nothing else.
- **Test first:** `route_styles_logic.mjs` follows every route's imports (static and
  dynamic, type imports left out) and holds the route to exactly the stylesheets its
  screens, its scene's backdrop and the ceremony need: one too few is an unstyled screen,
  one too many is the weight coming back. Watched failing twice, on its own lines: first on
  `index.css` still importing, then, with the imports gone, on `/checkin` drawing a screen
  nothing styled. Then 18 mutations (a sheet back in `index.css`, a layout without its
  sheet, a sheet too many, Home without the League's, the waiting room's on the consult
  room, a component importing its own sheet, the order swapped, the ceremony's gate gone, a
  route moved to another scene, and so on): 18 caught, no pattern missed, the control
  survived.
- **The moment, which source cannot show.** `route_styles_assert.mjs` (a browser harness,
  so CI runs it): a MutationObserver installed before the app records, the instant a
  screen's root is added, whether a rule for it was already loaded. Nine hard loads and a
  walk along the tab bar inside one page. It also holds that no other screen's rules are in
  the document. I built a wrong variant on purpose (the tutor without its sheet, flashcards
  with the gate's as well): three checks failed, the three that should.
- **Independent review** (a fresh subagent, given the diff and five invariants, not my
  conclusions). It found no rule lost and no cascade tie, and it found my tests soft in six
  places, all fixed before the commit: the walk's last step re-read a value recorded on
  load and could not fail; the League step could not fail because Home had already loaded
  its sheet (the walk now starts at the tutor and every step first proves the sheet is
  absent); three scene backdrops live in screen stylesheets and my table had two; the
  not-found file was not an entry; the ceremony's gate was read but not checked; and two
  sentences in my comments were false (the files used to load before `index.css`'s own
  rules, not after; the consult scene does have art).
- **Counts:** pytest 3,011 passed. Typecheck clean. Logic harnesses 60 of 60 (one new).
  Source scan clean, 32 craft sources. Browser harnesses 24 of 24 on the cloud box (one
  new), the craft gate among them.
- **CI:** `d3e158b` green on the first attempt (run 50923849063): pytest, typecheck and build
  with every browser harness (the new one included), supply-chain audit. I held this entry
  until it finished.
- Next: the two cuts this leaves (backlog item 2's remainder): the ceremony's stylesheet on
  Home, and the 100 kB of pre-redesign rules (`aurora.css`, `eyebot.css`) that every game
  screen still loads. Or item 3, self-hosting the fonts, which is next in rank.
## 2026-12-21: a typed answer never schedules a card (sixteenth cloud run)

- **Orient:** CI green at `10325a6`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking, before the fix and before pushing:
  nobody was on it.
- **Item:** backlog item 13, as the last entry said. Items 2 to 12 rank above it and are
  still open; I took the one whose decision phase 4 had already made, and it is small.
- **Shipped:** `3ec8c38`. `/api/flashcards/check` grades and does nothing else. Gone: the
  SM-2 write behind `card_id`, the four request fields that fed it (`card_id`,
  `repetitions`, `easiness`, `interval_days`), and `tools/workers/tasks/sm2_review.py`,
  the Celery task that made the same write and had no caller. The response is unchanged.
  No migration, no flag, no dependency, nothing on screen.
- **What it closes.** The screen never sent an id, so no student lost a schedule. But the
  write went by `card_id` alone with numbers from the request: any signed-in student could
  re-plan any card they could name, ten times a minute. Deck completion's SM-2 path still
  trusts its request the same way; that is item 12, unchanged.
- **Decided: old fields are ignored, not refused.** A cached client that still sends
  `card_id` gets its grade. Refusing it would break a typed answer for no gain.
- **Decided: the two old tests are replaced, not kept.** `test_flashcard_sm2_persist.py`
  pinned that the write happens in the request and under the cap. Both pinned the
  behaviour this item removes, so they went with it; five tests in
  `tests/api/test_flashcard_check_never_schedules.py` pin its absence, and
  `test_sm2_course.py` now counts one `course_review` writer where it listed three.
- **Decided: the Celery app stays, empty.** Removing the worker, its compose service and
  the requirement changes the image and three docs. That is its own item (13's remainder).
- **Test first:** five of the six new or changed tests were watched failing, each on its
  own line of the run; the sixth ("a typed answer is graded") passed before and after, as
  it should. Then seven mutations (the write back in the route, back behind a guard, the
  FSRS write from the route, `card_id` back on the request, a schedule write in another
  module, the task file back, the Celery include back): seven caught, every mutant
  imported, no pattern missed, the control survived.
- **Counts:** pytest 3,011 passed, exit 0 (3,008 before: two removed, five new). Python
  only, so no frontend gate ran here; CI ran them all.
- **CI:** `3ec8c38` green on the first attempt (run 50894095715): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- **One wrong sentence, caught before the commit.** My first comment in the route said
  completion "reads and writes the caller's rows". Under SM-2 it does not (item 12). I had
  read that code ten minutes earlier and still wrote it. The lesson is in the playbook.
- Next: item 2, the 581 kB stylesheet on every screen. It is the top open item, it is
  measurable with `solo_baseline.mjs`, and it has waited behind the memory engine all day.
## 2026-12-21: the memory engine, phase 8: holding the new deck back (fifteenth cloud run)

- **Orient:** CI green at `694a4a9`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking and before pushing: nobody was on it.
- **Item:** backlog item 1, phase 8.
- **Shipped:** `af51440`. `term.simulate` takes `hold_over`: the day's new deck stays in
  the box while more than that many cards still wait after the day's reviews, and it is
  the next deck dealt. `held_round` gives a held day's deck time to more reviews. A term
  now carries `bank`, `decks_dealt`, `held_days` and `known_of_bank`, where a card never
  met counts as not known. `--rounds 1,2,3 --hold 0,20,40` prints the table. A measuring
  tool only: nothing the app serves changed, no migration, no flag, no dependency. With no
  line the term is the one it was (the pinned terms did not move).
- **Decided: the line is read after the day's reviews.** That is what a deck pick would
  see once the student has played their rounds. Read on the morning, a line of N is this
  rule at N less a day's rounds.
- **Decided: a row for the shorter day.** A held student plays no new deck, so answers
  fewer cards. "A round instead" plays one more review round on a held day, so each rule
  is shown at a like amount of work, and the `answers` column says how much.
- **Test first:** 30 tests in `tests/flashcards/test_term.py`. The first was watched
  failing on its own (`simulate` had no `hold_over`); the rest failed for the same missing
  names, so they were not seen failing one by one. One of my own tests was wrong (a budget
  of ten answered the whole pile) and I fixed the test, not the code. Afterwards 26
  mutations (the line off by one, read on the morning, a held deck lost, the bank counting
  repeats, the report on the uncapped step, and so on): 26 caught, no pattern missed, the
  control survived.
- **Measured: the default scheduler, a new deck held while more than N wait.** 180 days,
  seeds 1 to 12, weakest first, truth "model" (frozen in brackets for the share of the
  bank).

  | rounds a day, the new deck | met | held days | answers | known, cards met | known, whole bank |
  |---|---|---|---|---|---|
  | 1, a deck every day (the app) | 1,299 | 0 | 3,089 | 72.5% | 72.5% (74.0%) |
  | 1, held over 0 | 302 | 150 | 2,030 | 95.8% | 22.3% (24.4%) |
  | 1, held over 20 | 312 | 149 | 2,102 | 95.8% | 23.0% (25.8%) |
  | 1, held over 20, a round instead | 534 | 127 | 3,590 | 95.8% | 39.4% (42.9%) |
  | 1, held over 40, a round instead | 546 | 125 | 3,590 | 95.7% | 40.2% (43.8%) |
  | 2, a deck every day | 1,299 | 0 | 4,841 | 84.6% | 84.6% (88.3%) |
  | 2, held over 0 | 577 | 122 | 3,945 | 96.0% | 42.6% (46.4%) |
  | 2, held over 20, a round instead | 794 | 101 | 5,342 | 95.9% | 58.6% (63.7%) |
  | 2, held over 40, a round instead | 802 | 100 | 5,342 | 95.8% | 59.2% (64.2%) |
  | 3, a deck every day | 1,299 | 0 | 6,522 | 92.1% | 92.1% (95.3%) |
  | 3, held over 0 | 848 | 95 | 5,750 | 95.9% | 62.5% (67.7%) |
  | 3, held over 20, a round instead | 1,047 | 75 | 7,021 | 95.9% | 77.3% (83.6%) |
  | 3, held over 40, a round instead | 1,058 | 74 | 7,022 | 95.9% | 78.1% (84.1%) |

  Higher lines, seeds 1 to 6, "a round instead", share of the whole bank: at one round a
  day 40.7% over 100, 45.9% over 300, 53.9% over 600 (a deck every day: 72.3%); at two,
  60.3%, 65.3%, 74.7% (84.5%); at three, 79.3%, 84.1%, 92.2% (91.9%). Frozen runs the same
  way and ends 96.2% against 95.1% at three rounds over 600.
- **What it says. One: holding the deck keeps what is met and gives up the rest.** Every
  held row knows about 96% of the cards it met, and met a quarter to four fifths of the
  bank. Over the whole bank a deck every day wins at every line from 0 to 300 and every
  rate, by 14 to 50 points. The higher the line, the nearer the held student comes to the
  app's, and only the highest line at the highest rate passes it (0.3 points under the
  model, 1.1 frozen, on 500 more answers).
- **Two: "known over cards met" would have said the opposite.** 95.8% against 72.5% at one
  round a day. That is the number every earlier table from this tool printed, and it is why
  the backlog asked for the share of the bank.
- **Decided: the deck pick does not say "review first".** No screen, no concepts, no lock.
  The app's nudge stays as phase 3b made it: ten or more slipped cards make the review mix
  tonight's deck, and the new deck is still there to be played.
- **What the table cannot show, and it matters here.** A card met once and never asked
  again is worth whatever FSRS's curve leaves of it, and that curve has a long tail: the
  app's student at one round a day "knows" 72.5% with 1,271 cards waiting. If real
  forgetting of a card seen once is steeper than the curve, a deck every day is worth less
  than this says. The parameters are the published defaults, fitted to nobody here. The
  term is 180 days with a bank that takes 130 to deal; a longer course would give a held
  student time to finish. And a held student may simply stop opening the app, which no
  row has.
- **Decided: no independent review this run.** A measuring tool, 26 mutations, the pinned
  terms unmoved. The playbook asks for a review of anything big.
- **Counts:** pytest 3,008 passed, exit 0 (2,978 before, 30 new). Python only, so no
  frontend gate ran here; CI ran them all.
- **CI:** `af51440` green on the first attempt (run 50873075041): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: item 13, the typed-answer endpoint's dead scheduling write (decided in phase 4:
  remove it). The memory engine rests there until there is review history to fit.
## 2026-12-21: the memory engine, phase 7: ten cards a round (fourteenth cloud run)

- **Orient:** CI green at `7340de3`. No note from Caleb. `competition` is two commits
  ahead, so no sync. Fetched again after picking and before pushing: nobody was on it.
- **Item:** backlog item 1, phase 7.
- **Shipped:** `80c17cf`. `term.simulate` takes `budget`, the most reviews answered in a
  day, and `order`. The day's reviews are the head of `term.waiting`, which is the app's
  own `forecast.review_order` put to the simulated rows (each now carries `card_id`,
  `last_reviewed` and `next_due`, as a `flashcards` row does). `--rounds 1,2,3` prints the
  default scheduler at that many review rounds of ten a day. With no budget the term is
  the one it was, to the review: the pinned terms did not move. A measuring tool only:
  nothing the app serves changed, no migration, no flag, no dependency.
- **Decided: three orders, and the set never differs.** Weakest first (the app), oldest due
  date, and strongest first, which I added because a pile is where "ask the weak ones
  first" is most often doubted. All three serve exactly the cards `review_order` returns,
  so the order is the only way they differ.
- **Test first:** 25 tests in `tests/flashcards/test_term.py`. They failed at collection
  on the missing names, so no single test was seen failing on its own. To make up for it,
  23 mutations afterwards. The first pass let three live (a round of nine, the report run
  on uncapped SM-2, `next_due` a day late) and one pattern did not match; I added the
  tests (a round is pinned to the endpoint's own default of ten) and re-ran all: 22
  caught, the control survived.
- **Measured: the default scheduler at so many review rounds a day.** 180 days, seeds 1 to
  12, a new ladder deck every day for 130 days on top of the reviews.

  | rounds a day, order | reviews | known at the end | most waiting | left waiting |
  |---|---|---|---|---|
  | model: 1 weakest | 1,790 | 72.5% | 1,288 | 1,271 |
  | model: 1 oldest | 1,790 | 71.5% | 1,238 | 1,211 |
  | model: 1 strongest | 1,790 | 62.4% | 1,112 | 994 |
  | model: 2 weakest | 3,542 | 84.6% | 1,246 | 1,154 |
  | model: 2 oldest | 3,542 | 84.0% | 1,053 | 1,008 |
  | model: 2 strongest | 3,542 | 73.3% | 893 | 676 |
  | model: 3 weakest | 5,223 | 92.1% | 1,111 | 847 |
  | model: 3 oldest | 5,227 | 90.9% | 813 | 708 |
  | model: 3 strongest | 5,224 | 83.3% | 664 | 376 |
  | model: 5 weakest | 7,663 | 96.1% | 401 | 0 |
  | model: 5 oldest | 7,777 | 96.2% | 293 | 0 |
  | model: 5 strongest | 7,767 | 95.7% | 230 | 0 |
  | model: every due card | 7,950 | 95.8% | 72 | 0 |
  | frozen: 1 weakest / oldest / strongest | 1,790 | 74.0% / 72.3% / 63.3% | 1,287 | 1,271 |
  | frozen: 2 weakest / oldest / strongest | 3,542 | 88.3% / 86.0% / 75.3% | 1,239 | 1,135 |
  | frozen: 3 weakest / oldest / strongest | 5,220 | 95.3% / 93.6% / 86.0% | 1,072 | 745 |
  | frozen: 5 weakest / oldest / strongest | 7,286 | 97.4% / 97.5% / 97.3% | 254 | 0 |
  | frozen: every due card | 7,401 | 97.3% | 68 | 0 |

  (The frozen rows give most and left for weakest first.)
- **What it says. One: a deck a day outruns three review rounds a day.** Keeping up takes
  about 44 reviews a day. At one round a day nearly the whole bank is waiting by the end
  and 72.5% is known; at three, 92.1%; only at five does the pile clear. Every earlier
  number from this tool, mine included, assumed a student who answers up to 72 cards on
  one day. The app deals a new ladder deck whatever is waiting.
- **Two: the app's order holds up.** Under both truths weakest first leaves the most known
  while the student is behind: 0.6 to 1.2 points over oldest under the model, 1.7 to 2.3
  frozen. Strongest first is 9 to 13 points worse and, as a test now pins, never reaches a
  card it once passed over. At five rounds the three are within 0.5. Against that, weakest
  first leaves the longest pile and more cards under 90% on the mean day (536 against 368
  at two rounds): it spends its reviews on cards that slip again soonest. I keep the order.
- **What the table cannot show.** The new deck is played in full on top of the budget, and
  a review round short of ten is not topped up with new cards as the app's is. Under
  "model" SM-2 is still marked against FSRS's own curve. "Known" is the mean over cards
  met, so a card never answered again counts at whatever is left of it.
- **Measured: the cap and the read rule landing on day 150** (phase 6's open question).
  Scratch script over `simulate`: every due card answered under uncapped SM-2 until day
  150, then the cap, the read rule and k rounds a day. Seeds 1 to 6, 30 days after.

  | rounds a day after | waiting on day 150 | waiting on day 179 | known at the end |
  |---|---|---|---|
  | model: 1 | 196 | 675 | 92.5% |
  | model: 2 | 196 | 463 | 93.8% |
  | model: 3 | 196 | 234 | 95.2% |
  | model: 5 | 196 | 34 | 95.9% |
  | model: every due card | 196 | 32 | 95.9% |
  | frozen: 1 / 2 / 3 / 5 | 189 | 621 / 377 / 130 / 30 | 94.8% / 96.1% / 97.2% / 97.4% |

  At five rounds the pile fits in a day's rounds after 9 to 12 days (8 to 9 frozen). At
  three or fewer it never does in the 30 days: the pile grows, because the student was
  already answering more than 30 a day before the switch. Weakest and oldest end within
  0.4 points here. So the read rule's full gain needs a student who already reviews about
  five rounds a day; one who plays a round a day was behind before it landed.
- **Decided: no independent review this run.** A measuring tool, 23 mutations, and the
  pinned terms unmoved. The playbook asks for a review of anything big.
- **Counts:** pytest 2,978 passed, exit 0 (2,953 before, 25 new). Python only, so no
  frontend gate ran here; CI ran them all.
- **CI:** `80c17cf` green on the first attempt (run 50851049274): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: phase 8, pacing. Measure a rule that holds the day's new deck back while more than
  so many cards wait, before deciding whether the app should say "review first".
## 2026-12-21: the memory engine, phase 6: what was planned before the cap comes back (thirteenth cloud run)

- **Orient:** CI was green at `29833df` and still running on `059cf45`, a docs-only commit
  (it finished green before I pushed). No note from Caleb. `competition` is one commit
  ahead, so no sync. Fetched again after picking and before building: nobody was on it.
- **Item:** backlog item 1, phase 6.
- **Shipped:** `8d02c2d`. `fsrs.memory_of` reads an SM-2 row's interval no longer than
  `COURSE_INTERVAL_CAP`, as `sm2.course_review` would have written it. A row sent out 147
  days and reviewed 61 days ago is counted as slipped by the forecast and served by the
  review mix, though its date says 86 days from now. One `min`. Nothing is written, no row
  is moved, no migration, no flag, no dependency, nothing new on screen.
- **Decided: the rule lives in the one reading of a row, not beside it.** The backlog asked
  for a rule in the review mix and the same rule in the forecast. Both already read a row
  through `memory_of`, and so does the FSRS scheduler. A rule in the forecast alone would
  have made the forecast and the scheduler disagree about a card, which is the thing that
  function exists to prevent. So under `FLASHCARD_SCHEDULER=fsrs` (off, and blocked) such a
  row is now reviewed from stability 60 where it was 147. Its planned interval is held to
  60 either way.
- **Decided: a stored FSRS state is never held.** It is a fitted memory, not a plan:
  stability 400 beside a 60-day interval still reads 400, and the card is due by date
  without being called slipped. Only the estimate made from SM-2's columns is capped.
- **What "at the cap" means, exactly.** The card counts as slipped 60 full days after
  `last_reviewed`. A row the cap wrote is due by date on the sixtieth calendar day, so an
  old row can come back up to a day later than a new one.
- **Test first:** 13 tests in `tests/flashcards/test_forecast.py`,
  `tests/api/test_flashcards_review_mix.py` and `tests/api/test_flashcards_forecast.py`.
  Nine failed on the old reading (the four that pin what must not change passed, as they
  should), then all passed. Afterwards six mutations (no cap, max for min, 59, 61, the
  interval capped before the stored state is checked, the stored stability held too): six
  caught, and the control that must survive did.
- **Measured: a student who gets the cap mid-term, now with the read rule.** Scratch copy of
  the term tool's loop with two switches, where "due" is the shipped reading
  (`memory_of`). 180 days, seeds 1 to 12, every due card answered the day it is due:

  | switch on day 90 | reviews | known at the end | rows still planned past 60 days |
  |---|---|---|---|
  | model: no cap | 7,492 | 94.4% | 975 |
  | model: cap only | 7,779 | 95.4% | 126 |
  | model: cap and read rule | 7,950 | 95.8% | 0 |
  | model: cap from day 0 | 7,950 | 95.8% | 0 |
  | frozen: cap only | 7,249 | 96.9% | 127 |
  | frozen: cap and read rule | 7,401 | 97.3% | 0 |
  | frozen: cap from day 0 | 7,401 | 97.3% | 0 |

  At day 90 the rule recovers all of what the cap alone left: the same reviews and the same
  recall as a student capped from the first day. No card ends the term unseen for more
  than 60 days (126 did).
- **Measured: the same switch on day 150, and what it costs.** The cap alone does nothing
  that late (7,492 reviews, 94.4%, as with no cap). With the read rule: 7,946 reviews and
  95.9% under the model, 7,395 and 97.4% frozen. But 196 cards are due on the day it lands
  (190 frozen), where the busiest day was 72 and no day from there on would have had more than 39. The simulated
  student answers all of them that day. The app serves ten a round, weakest first, and the
  poster says "at least" past 300. So for a student late in a term the real gain arrives
  more slowly than this number says, and the poster's count jumps on the day this deploys.
  I cannot say how slowly: the term tool has no round size. That is phase 7.
- **The term report did not move** (it never reads an SM-2 row's memory to plan): 7,492 and
  7,950 reviews, 94.4% and 95.8%, as in phase 5.
- **Decided: no independent review this run.** One `min`, watched failing first, six
  mutations. The playbook asks for a review of anything big.
- **Counts:** pytest 2,953 passed, exit 0 (2,940 before, 13 new). Python only, so no
  frontend gate ran here; CI ran them all.
- **CI:** `8d02c2d` green on the first attempt (run 50813827237): pytest, typecheck and build
  with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: phase 7, a round size in the term tool, to measure how a late backlog drains at
  ten cards a round. Then item 13's dead write.
## 2026-12-21: the memory engine, phase 5: the default scheduler under the course cap (twelfth cloud run)

- **Orient:** CI was red at `88a0351`, a docs-only commit: the frontend build failed on
  "next/font/google queries have exactly one entry", the known flake, with pytest and the
  audit green. I re-ran it once, as the playbook says; my code push then cancelled the
  re-run, and the run on `29833df` covers both commits. No note from Caleb.
- **Item:** backlog item 1, phase 5. Fetched again before building: nobody was on it.
- **Shipped:** `29833df`. `sm2.course_review` is SM-2 with the planned interval held to
  `COURSE_INTERVAL_CAP` (60 days), the cap FSRS already plans under. Only the interval is
  held: easiness and repetitions move as SM-2 moves them. A row planned further out before
  this comes back to 60 at its next right answer. No migration, no flag, no dependency,
  nothing on screen.
- **Every writer, not only the one the backlog named.** Three places write an SM-2 row:
  deck completion, the typed-answer check (reachable by a request that sends a `card_id`,
  though the app sends none) and the worker task (no caller). All three plan through
  `course_review`, and a test reads `tools/` for any caller of the uncapped function, so a
  fourth writer cannot arrive uncapped. Item 13 still removes the two dead ones.
- **Test first:** `tests/flashcards/test_sm2_course.py`, one test in
  `test_flashcards_complete.py` and one in `test_flashcard_sm2_persist.py`: 45 failed on
  the missing function, then passed. Afterwards I broke the fix on purpose: 13 mutations
  (no cap, max for min, 59, 61, easiness held too, repetitions held too, the input capped
  in place of the plan, each of the three writers uncapped, the due date taken from the
  uncapped plan, the term tool's step and its names), 13 caught, and the control that
  must survive did. Two of my first patterns were wrong (one did not match, one left a
  mutant that could not parse and so was caught for nothing); both fixed and all re-run.
- **The term tool now measures the app's own step.** `sm2_capped_step` calls
  `course_review` and its row is named the default; the uncapped row stays, named "no cap
  (as it was)", as the one to measure against. Its numbers did not move by a review
  (180 days, twelve seeds): 7,492 reviews and 94.4% known with no cap, 7,950 and 95.8%
  capped under the model's truth; 6,938 and 96.0% against 7,401 and 97.3% frozen.
- **Measured, new: a student who gets the cap mid-term.** The cap changes what is planned
  from now on, not what was planned already. Uncapped until day 90, capped after:

  | | reviews | known at the end |
  |---|---|---|
  | model: no cap | 7,492 | 94.4% |
  | model: cap from day 90 | 7,779 | 95.4% |
  | model: cap from day 0 | 7,950 | 95.8% |
  | frozen: no cap | 6,938 | 96.0% |
  | frozen: cap from day 90 | 7,249 | 96.9% |
  | frozen: cap from day 0 | 7,401 | 97.3% |

  About 70% of the gain. The rest is the rows the cap never reaches: about 150 of 1,299
  cards planned before day 90 fall due after day 150, where the cap would have had them
  back, and 125 of those fall due after the term has ended. That is phase 6, as a read
  rule and not a rewrite of anyone's rows.
- **Decided: no independent review this run.** The change is one `min` and three call
  sites, and the mutations cover each. The playbook asks for a review of anything big.
- **Two small things on the way.** `sm2.py` now imports the cap from `fsrs.py`, so its
  self-test runs as `python -m tools.flashcards.sm2` (the docstring says so; nothing else
  ran it as a file). And `update_card_sm2` writes `last_reviewed` as the string `"now()"`:
  I checked it against a scratch local Postgres 16 and it parses as the current time.
- **Counts:** pytest 2,940 passed, exit 0 (2,894 before, 46 new). Python only, so no
  frontend gate ran here; CI ran them all.
- **CI:** `29833df` green on the first attempt (run 50802946587): pytest, typecheck and build
  with every browser harness, supply-chain audit. It is also the result for `88a0351`,
  whose re-run my push cancelled. I held this entry until it finished.
- Next: phase 6, the read rule for rows planned before the cap, test first. Then item 13.
## 2026-12-21: the memory engine, phase 4: the measurement, and a correction (eleventh cloud run)

- **Item:** backlog item 1, phase 4. CI was green at `c515465`, the journal was current and
  there was no note from Caleb, so nothing came first.
- **Shipped:** `1197eed`. `python -m tools.flashcards.term` is the instrument: one student,
  the whole OA bank, a term, every scheduler marked against a true memory kept beside it.
  With defaults it is the term pinned in `test_fsrs_schedule.py`, review for review (it
  reproduces phase 2's 7,419 and 7,814 reviews on seed 11). No endpoint, no migration, no
  flag, no dependency, nothing on screen. 26 seconds for twelve seeds.
- **Two truths, because one was not enough.** Phases 2 and 3 marked everything against FSRS
  itself. This adds a second reading of a miss: "frozen", where a miss is chance and the
  first answer sets the card's difficulty for good. Students sit between the two. A result
  that holds under both I trust; one that flips is open.
- **Test first:** `tests/flashcards/test_term.py` failed on the missing module, then passed.
- **Measured** (180 days, mean of seeds 1 to 12, no skipped days; "left under 90%" is the
  mean number of cards a day's study leaves at 90% recall or under):

  | truth: model | reviews | known at the end | left under 90% |
  |---|---|---|---|
  | SM-2, the default | 7,492 | 94.4% | 73.5 |
  | SM-2 capped at 60 days | 7,950 | 95.8% | 67.0 |
  | FSRS, Again and Good | 7,946 | 96.4% | 0 |
  | FSRS, Easy on 30% of right answers at random | 7,155 | 95.7% | 112.1 |

  | truth: frozen | reviews | known at the end | left under 90% |
  |---|---|---|---|
  | SM-2, the default | 6,938 | 96.0% | 4.2 |
  | SM-2 capped at 60 days | 7,401 | 97.3% | 2.1 |
  | FSRS, Again and Good | 7,162 | 97.4% | 0 |
  | FSRS, Easy when true recall is 95% or more | 6,851 | 97.3% | 0 |
  | FSRS, Easy on 30% at random | 6,434 | 96.9% | 67.4 |
  | Oracle, plans from the truth | 6,157 | 96.9% | 0 |

- **The question the backlog asked: how many cards end at difficulty 9 or more?** 190 of
  1,299 (15%) at 180 days, 169 at 150, 219 at 240. Two misses after a right first answer
  are enough (2.1, 7.4, 9.2) and a Good gives back about 0.014. No card sits between 3 and
  5: a card is either never missed or over 5. Those 190 cards take 27% of all reviews.
- **What that costs.** Under the model's own truth, nothing: the cards are that hard. If
  misses are chance, FSRS asks 1,005 reviews more than an oracle (16%) and meets its hard
  cards at 94.0% recall where the target is 90%. Those reviews are not lost: the student
  ends at 97.4% where the oracle's ends at 96.9%. The ratchet errs toward asking again.
- **Decided: typed answers do not feed Hard and Easy.** A grade that reads the true memory
  perfectly wins back 311 of those 1,005 reviews (4% of the load) under one truth and
  nothing under the other. A grade that knows nothing cuts 10% of reviews and leaves 67 to
  112 cards a day under 90% where there were none. The grade the app has is an AI score
  told to be "very lenient", on one card in five, and I cannot measure it keyless. The best
  case is small and the bad case is the thing the engine exists to prevent. So backlog
  item 13 is decided too: remove the dead write, one scheduling path.
- **A correction to phase 2.** I wrote that FSRS "ends two points higher" than SM-2. The
  independent reviewer capped SM-2 at the same 60 days, and most of the gap went with it:
  95.8% against 96.4% under the model, 97.3% against 97.4% frozen, on about the same
  reviews (FSRS 3% fewer when frozen, level under the model). The cap earned those points,
  not the algorithm. At 150 days the review counts even change order. Phase 2's numbers
  were right and its reading of them was not.
- **What FSRS does show.** Cards left under 90%: none, against 67 a day for capped SM-2
  under the model (by construction: there FSRS is the oracle, and the tool says so) and
  2 a day frozen. So the simulation cannot say FSRS beats a capped SM-2 by much. What FSRS
  alone gives is a forecast that is exact on its own rows, where SM-2's slipping count is a
  floor (phase 3a).
- **Decided: cap the default scheduler next, not the flag.** A 60-day cap on SM-2 needs no
  migration and no flag and buys 1.3 to 1.4 points of end-of-term recall for 6 to 7% more
  reviews at 180 days (2.7 to 3.0 points for 15 to 16% at 240) under both truths. That is
  phase 5. Turning FSRS on by default waits for evidence a simulation cannot give: the
  default parameters fitted against real review history. I never touch that data; if Caleb
  wants it, `flashcard_attempts` is where it is.
- **With 30% of days skipped:** the order holds. SM-2 94.6%, capped 95.6%, FSRS 95.7% under
  the model; 96.1%, 97.0%, 96.7% frozen. Every scheduler's busiest day more than doubles
  (72 to 161 for SM-2, 77 to 185 for FSRS).
- **Independent review, by a fresh subagent given the files and eleven invariants, not my
  conclusions.** It confirmed the arithmetic (eight invariants by experiment) and found the
  report wrong in what it compared. Fixed before the push:
  1. FSRS was capped and SM-2 was not, so the table compared two things at once. The capped
     SM-2 row is the control, and the correction above is what it showed.
  2. SM-2's "hard cards" column was not a difficulty. Read through the conversion, a card
     the day after a miss reads 8. Those columns are empty for SM-2 now.
  3. Under the model's truth FSRS is the oracle exactly. The tool's header says so.
  4. "Frozen" deals difficulty by coin, two values only. It bounds "misses are chance" and
     is no model of cards that are hard in themselves. The docstring says so.
  5. Three seeds understated the spread, and day 60, 120 and 180 marks were samples (and
     mislabelled for short terms). The report is a mean over twelve seeds with the spread,
     and "left under 90%" is the mean day and the worst.
  6. `nan%` printed, `--days 0` raised, and "Easy when strong" matched the plain row with
     no reason given (at 180 days Easy lands only on capped cards whose next review is
     after the term; the report now counts the times Easy was told).
  7. Fourteen of its thirty mutations survived my first tests: the frozen truth, the
     scheduler's difficulty against the truth's, where recall is read from, and the whole
     report were unpinned. 23 tests added.
  Not fixed, in the tool's docstring: every study day is 09:00 and only due cards are
  reviewed, where the app counts due dates by calendar day and schedules whatever a deck
  held.
- **The tests I did not watch fail first.** The review's 23 came after the code, so I broke
  the code on purpose: 30 mutations, 30 caught, and one control that must survive did. Two
  survived the first pass (a skipped day counting due cards; a share taken of cards, not
  reviews) and each got a test that catches it.
- **Counts:** pytest 2,894 passed, exit 0, after rebasing onto `527888a` (another run's
  fix; 2,840 before either, 45 of the new ones mine). Python only, so no frontend gate ran
  here.
- **CI:** `1197eed` green on the first attempt (run 50796374326): pytest, typecheck and
  build with every browser harness, supply-chain audit. My push cancelled the run on
  `527888a`, another run's fix, so this run is the result for both commits. I held this
  entry until it finished.
- Next: phase 5, the 60-day cap on the default scheduler, test first. Then item 13's dead
  write.
## 2026-12-21: slipped cards the round can never ask, and two phases built twice (tenth cloud run)

- **What happened, plainly.** I started on phase 3b three seconds before the eighth run
  pushed it, and did not fetch again until my own build was finished and green. I rebased,
  kept my backend as phase 3c, and the ninth run pushed 3c while I was verifying mine. Two
  phases built twice; neither of mine shipped. What shipped is the one thing both reviews
  left open. The lesson is in the playbook: fetch before every build and every full
  harness run, not only at the start.
- **Item, in the end:** backlog item 16. The ninth run's review found it and left it: the
  forecast counted slipped rows the review mix can never ask, so the count never drained and
  "at least 14 cards have slipped ... and come first" could be said of cards that never come.
- **Test first:** seven tests in `tests/api/test_flashcards_forecast.py`; five failed on the
  old endpoint, then passed. Two more in `tests/flashcards/test_forecast.py` for
  `forecast.slipped`. Afterwards I broke the fix six ways on purpose (a twin counted twice,
  a rewritten question counted, the floor not said, an unbounded scan, another student's
  text, another student's profile): six of six caught.
- **Shipped:** `527888a`. `GET /api/flashcards/forecast` applies the round's own rule before
  it counts. It reads the text of the slipped rows, weakest first, a page of 100 at a time,
  three pages at most, as `_review_cards` does, and leaves out every row whose question is
  no longer in the role's bank or that a weaker row already holds. Recall, the week, the
  topics and the next cards are made from the rows that remain. Past 300 slipped rows the
  rest are counted unseen and `complete` is false, so the screen says "at least". The text
  read on the way is reused for the next cards. A failed check leaves the forecast as it
  was. No frontend change, no migration, no dependency.
- **Two older tests changed, and why.** Their rows had made-up question text, so under the
  new rule they were rightly left out. I gave them questions from the bank; what each test
  asserts is unchanged, and one read-order assertion now lists the two reads there are.
- **Cost:** with cards slipped, one profile read and one to three text reads more than
  before; the read that named the next five cards is usually saved. With none slipped,
  nothing more.
- **What I built and did not ship, for whoever picks these up:**
  - *A rescue card (my 3b).* Three concepts and a critique picked "the review poster is the
    forecast", the same call the eighth run made. Mine put the forecast in Tonight's deck:
    recall said in tens ("about 9 in 10", because a percentage reads as a grade), a strip of
    the week, the first card up. Its review found three real things. Two are still true of
    the screen on `solo` and are in the backlog: tonight's deck can change under START
    (item 14, now with the fix that worked), and a round of one card pays the full bonus.
  - *Found on the way:* at 320x568 START is under the tab bar for every deck, on the
    lock's own screen (new backlog item). A phone on its side hides the review deck's
    blurb, which is where "come first" would have gone in my build.
  - *A harness finding:* fresh browser contexts cannot see a stale forecast; going Home and
    back by the tab bar in one page can. It is in item 14.
- **Measured:**
  - pytest 2,849 passed (2,840 before, 9 new), exit 0.
  - Python only in what shipped, so no frontend gate was needed for it; CI ran them all.
  - On the builds I did not ship, for the record: every browser harness green twice (24 of
    24 on my 3b, 23 of 23 on my 3c), which is why I trust the two findings above.
- **CI:** my push cancelled the docs-only run on `ac2a1b9`, and the next run's push
  (`1197eed`, phase 4's simulated term, two new files) cancelled mine at `527888a` with
  pytest and the audit already green. Run 50796374326 on `1197eed` covers both commits and
  is green: pytest, typecheck and build with every browser harness, supply-chain audit. I
  held this entry until it finished.
- Next: phase 4, the difficulty measurement, unless a run is already on it: fetch first.

## 2026-12-21: the memory engine, phase 3c: the round serves what has slipped (ninth cloud run)

- **Item:** backlog item 1, phase 3c. CI was green at `9f7f307`, the journal was current and
  there was no note from Caleb, so nothing came first.
- **Decided: a card served and never answered is not "due", and is not lost either.** Its
  `next_due` is the day it was served, so by date it led every round. But it holds no memory
  to lose, and the new-card pick already counts it as served, so calling it "not due" would
  hide it until the whole bank had been dealt. It now waits behind every reviewed card and
  goes before any card never served.
- **Decided: a slipped card is served whatever its date says.** The poster counts it, so the
  round serves it. Slipped and due nearly always agree; where they differ (a date that says
  tomorrow, 0.1 days after the card slipped) the forecast wins.
- **Test first:** `tests/api/test_flashcards_review_mix.py` (slipped, unanswered and new cards
  compete for ten places) failed 7 of 10 on the old read, and `TestReviewOrder` failed on the
  missing function. Then both passed.
- **Shipped:** `c515465`. `forecast.review_order` ranks one student's rows: slipped, weakest
  first, with the same reading of a row the forecast counts from; then the other reviewed
  cards due by date; then the unanswered. `GET /api/flashcards/generate` with no topic reads
  the caller's states once (the forecast's own paged read, now with `next_due`), ranks them
  in a thread, and reads card text a page of 100 at a time in that order: one read as a
  rule, three at most. A row whose question has left the bank takes no place. A stem held
  on two rows is asked once. `get_due_cards` had no caller left and is removed. No
  migration, no flag, no new dependency.
- **On screen:** one sentence changed. "At least 14 cards have slipped to 90% or under and
  come first." The poster's accessible name says "come first" once. The lock's rule against
  that sentence is amended in `docs/design-locks.md` with what changed on the server. No
  concepts this time: it is a clause in a locked line, not a new thing on screen.
- **Independent review, by a fresh subagent given the diff and nine invariants, not my
  conclusions.** It fuzzed `review_order` on 40,000 random row lists (garbage included): no
  raise, no order change under shuffling, and the slipped prefix always equal to the
  forecast's own slipping set. Its findings, and what I did:
  1. **A new card could repeat a question already in the round.** The new-card pick wraps
     when the bank runs out and knows nothing of the cards above it; a served-fronts read
     that comes back short does the same. Older than this change, and my stub hid it. Fixed
     in the round: picks are de-duplicated against the round and themselves.
  2. **A hundred slipped rows without text hid the servable ones behind them.** I took the
     top 100 before checking the bank. Now it reads on, up to three pages.
  3. The count on the poster includes slipped rows the bank no longer holds, which can never
     be asked, so it never drains. Not fixed: the forecast reads no card text by design. The
     lock says it; backlog item 16.
  4. Six mutations no test caught (the slipping boundary, reviewed-with-no-interval, the
     date, empty columns, the exception type, the top-up). Tests added for each.
  5. Left alone, in the backlog: the round now costs two or three reads where it cost one;
     `date.today()` is the host's day and the FSRS writer uses UTC (the same on Render);
     a schedule column that is not a number would fail the response, as it would have before.
- **The tests I did not watch fail first.** The review's tests came with their fixes, so I
  broke each fix on purpose afterwards: nine mutations. Two survived the first time, which
  meant two of my new tests proved nothing (the duplicate test never dealt the stems I held;
  the boundary card was due by date anyway). I rewrote both; nine of nine are caught now. I
  also cut two tests by accident while editing and only saw it because a mutation that had
  been caught stopped being caught.
- **Measured:**
  - 1,300 synthetic rows, 15% never answered: of a round of ten, the old read served 0
    slipped cards and 10 unanswered; the new one serves 10 slipped.
  - `review_order`: 7.6 ms for 929 rows, 11 ms for 1,300, 38 ms for 5,000, in a thread.
  - pytest 2,840 passed (2,807 before, 33 new), exit 0.
  - Logic harnesses 59 of 59. Typecheck clean. Slop detector clean on 32 sources.
  - Browser: `flashcards_stage_assert`, `flashcards_landscape_assert`,
    `flashcards_forfeit_assert`, `flashcards_multiselect_assert` and the craft gate, exit 0
    each. The other 18 harnesses ran in CI only.
  - The longer line: the layout harness passed again at all thirteen sizes with the bill and
    Tonight's deck drawn 2% wider than this box draws them, more than CI's 1 to 2px.
- **CI:** `c515465` green on the first attempt (run 50785820873): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: phase 4, the difficulty measurement, and with it the SM-2 against FSRS comparison on
  cards under 90%.

## 2026-12-21: the memory engine, phase 3b: the forecast on screen (eighth cloud run)

- **Item:** backlog item 1, phase 3b. CI was green at `b995063`, its docs commit was running,
  and no note from Caleb, so nothing came first.
- **Concepts:** three, injected into the real built deck pick and screenshotted at 1440x900,
  1280x720 and 390x844 (`.tmp/solo-concepts/`, scratch): a "memory check" sign over the wall
  with a key to a detail sheet; the review-mix poster grown into the forecast; a line on the
  marquee with a chip to the sheet.
- **Critique, by a fresh subagent given the charter, the lock and the pictures, not my
  preference.** It ranked the poster first and the sign last (a third object that is neither
  deck nor action, and it ate the wall at 1280x720). It cut the sheet whole: a dashboard for a
  student with ten minutes, per-topic counts that broke the "at least" rule and did not add
  up, and question text shown before the round. I took all of that.
- **Decided: the review poster is the forecast, and nothing else is.** The review mix is the
  deck that acts on the forecast, so that is where it reads. No sheet, no chart, no topic
  rows, no list of next cards. That drops the backlog's "each card in `next` one tap from
  reviewed": previewing questions is worse than not listing them.
- **Decided: one new rule for tonight's deck.** After a deck asked for by link, ten or more
  slipped cards put the review mix up, tagged "Slipping". Before this the review mix was the
  last choice, so a memory engine could schedule reviews that nothing ever offered. Ten is a
  full round; under it the mix is mostly new cards.
- **Test first:** `tests/flashcards_forecast_logic.mjs` failed on the missing module, then on
  the missing rule, then passed. Seven browser scenarios in `flashcards_stage_assert.mjs`
  were run against the old build and failed (six then; the seventh came with the review),
  then passed on the new one.
- **Shipped:** `c40dd01`. `components/flashcards/forecast.ts` is the wording, with no React:
  "about" on every chance of recall, "at least" on every count that is a floor, nothing from
  a failed read, an empty history or a broken payload. `useFlashcardForecast` reads the
  endpoint once, never retries, keeps nothing between visits, and is read again after a
  finished round. The lock amendment is in `docs/design-locks.md` (Flashcards, `solo`
  2026-12-21, criteria 19 to 23). No new dependency, no backend change.
- **Independent review, by a second fresh subagent given the diff and ten invariants.** It
  fuzzed the wording on 34,813 payloads with no throw. Six real findings, all fixed:
  1. **I promised what the server does not do.** My copy said slipped cards "come first" and
     "14+ due". The review mix serves by due date, and a card served and never answered
     (a forfeited round) is due before any slipped one. The copy now says how many have
     slipped and nothing about the order. Making the mix serve them first is phase 3c.
  2. "No cards are due yet" was a claim the forecast cannot make. With none slipped there
     is now no sentence at all.
  3. The floor failed open: a payload missing `estimated` or `complete` gave a bare "14".
     A bare number now needs `complete: true` beside a real `estimated`.
  4. My "asked for once" check waited 600 ms; the app's retry fires at 1,000. It waits past
     it now. I rebuilt with the no-retry rule taken out and watched it fail (2 reads, not 1).
  5. I had moved the whole layout harness onto the forecast, so the old deck pick was no
     longer checked at any size. The old pass is back untouched; the forecast is a second
     pass at every size.
  6. A forecast kept in memory from an earlier visit could put that visit's deck up for a
     moment. It is not kept.
  Left as it is: the forecast can land after the rack and change tonight's deck once, as
  late weak spots already do. START plays the deck on the card when pressed.
- **The gate that failed twice, and why I did not stop.** The craft gate's clipped-child
  rule failed on the phone deck pick. My first fix was a guess (the weak-spot flag) and it
  failed again. I then probed the page: the gate's keyboard walk scrolls the stage to the
  chosen poster, the bill had pushed that poster a row down, and the absolutely positioned
  "Tonight's deck" kicker had scrolled out of the shell. The playbook's two strikes are two
  failures after real fixes; the first was not one. The kicker is now in the card's grid,
  lifted by a margin, the same pixels. The gate is untouched. I undid the guess.
- **Measured:**
  - Browser harnesses 23 of 23 (exit 0), the craft gate among them: `/flashcards` on the
    phone at 4x CPU throttle holds 60 fps at rest and through the opening with the bill up.
  - Contrast: 71 pieces of type measured on the deck pick (67 before), all AA.
  - Layout: the bill, START beside it, the last poster and the weak-spot flag reachable and
    uncut at all ten sizes of criterion 12.
  - Logic harnesses 59 of 59 (58 before). Typecheck clean. Slop detector clean on 32 sources.
  - pytest 2,807 passed, as before: no Python changed.
- **CI:** `c40dd01` green on the first attempt (run 50771422966): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: phase 3c, the review mix serves what has slipped, weakest first, so the poster's
  count and the round agree. Then phase 4, the difficulty measurement.

## 2026-12-21: the memory engine, phase 3a: the forecast (seventh cloud run)

- **Item:** backlog item 1, phase 3. CI was green at `fba9490` and the journal was current,
  so nothing came first.
- **Decided: phase 3 is two runs.** The forecast's numbers and its endpoint ship now (3a);
  the screen is next (3b). The flashcards screen is a locked showpiece with 300 lines of
  lock, and a forecast drawn on it deserves its own concepts, critique and lock, not the
  tail of a run. 3a stands on its own: the endpoint answers for any signed-in student.
- **Test first:** three files, 47 tests, failed on the missing module, then passed:
  `tests/flashcards/test_forecast.py` (the arithmetic), `test_flashcard_store_forecast.py`
  (the paged read), `tests/api/test_flashcards_forecast.py` (the endpoint). Eight more
  came from the review below. Those eight I wrote in the same edit as their fixes, so I
  did not watch them fail first; instead I broke each fix on purpose afterwards and saw
  the matching test fail (four mutations, four caught).
- **Shipped:** `b995063`. `GET /api/flashcards/forecast` returns, for the caller only:
  `recall_now` (mean chance of recall today over reviewed cards), `slipping` (cards at or
  under the 90% target), `days` (today plus seven days if nothing is reviewed), `topics`
  weakest first with labels, and `next` (five cards: the slipped ones weakest first, then
  the soonest to slip, with their front text). `tools/flashcards/forecast.py` is the pure
  arithmetic. `fsrs.memory_of` is now the one reading of a row, used by both `schedule`
  and the forecast. No new dependency, no migration, nothing on screen.
- **Decided: no flag.** The forecast reads SM-2 cards through the scheduler's own
  conversion, so it works today under the default. The response says how many cards are
  `estimated` that way.
- **Measured: how true is it?** The phase 2 simulated student (whole OA bank, 180 days,
  true memory kept beside the scheduler), forecast against that true memory, seeds 11, 3
  and 99, with and without 30% of days skipped:
  - FSRS with its columns: exact, card for card. That is by construction (the truth is the
    model), so it shows the plumbing is right and nothing more.
  - SM-2, the default: the mean is good, within 0.9 points of true at every check (for
    example day 179: forecast 94.7%, true 94.3%). Per card the median error is 1.5 points
    and the 95th percentile 7.
  - SM-2's `slipping` count is not good. Day 60: 39 forecast, 59 true. Day 179: 24
    forecast, 182 true. SM-2's long intervals outrun the memory, and the conversion takes
    each interval as the 90% point, so under SM-2 "slipping" means "due by SM-2" and is a
    floor on what is really fading. The screen must not show that count as fact while
    `estimated` is high. It is also the strongest reason yet to turn FSRS on.
  - FSRS before migration 020: mean within 2.2 points by day 179 (it drifts low), slipping
    37 against 23.
  - Same caveat as phase 2: the "true" memory is FSRS itself.
- **Speed:** 13 ms for 929 cards, about 25 ms for 1,300 on this box. It runs in a thread,
  off the event loop.
- **Independent review, by a fresh subagent given the diff and the invariants.** It fuzzed
  old `schedule` against new on 300,000 random rows and found no difference, and put 3,000
  batches of garbage through `forecast` with no raise and no value out of range. No
  blocking defect. What it found, and what I did:
  1. Nothing tested that `schedule` still counts whole days (it changed the code to pass
     part days and every test passed). Added the test.
  2. A card missed six hours ago read as slipping (stability 0.2 days) though it is not due
     until tomorrow. A card now slips no sooner than a day after its review.
  3. Failed reads were swallowed silently. They are logged, by type only.
  4. Reaching the 5,000-row bound looked like a complete read. The store now returns
     `(rows, complete)` like `db._fetch_all`, and the response carries `complete`.
  5. A topic tag that is not text would have raised. It is read as text.
  6. The arithmetic ran on the event loop. Moved to a thread.
  7. SM-2 numbers looked more certain than they are. That is `estimated`.
  Left alone: if the deployment's `db-max-rows` is under 1,000 every page comes back short
  and the read looks complete. `_fetch_all` documents the same limit and cannot detect it
  either.
- **Counts:** pytest 2,807 passed (2,752 before, 55 new), exit 0. Python only, so no
  frontend gate ran here; CI ran them all.
- **CI:** `b995063` green on the first attempt (run 50753900133): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: phase 3b, the forecast on screen: two or three concepts, a critique, a lock, the
  build. Then phase 4, which now has a sharper question (see the backlog).

## 2026-12-21: the memory engine, phase 2 (sixth cloud run)

- **Item:** backlog item 1, phase 2: FSRS can schedule, behind a flag, default off. CI was
  green at `1302551` and its journal entries were in, so nothing came first.
- **Test first:** three files, 58 tests, failed on the missing names, then passed:
  `tests/flashcards/test_fsrs_schedule.py` (one review of a stored row, and a simulated
  term), `tests/flashcards/test_flashcard_store_fsrs.py` (the store before and after the
  migration), `tests/api/test_flashcards_complete_fsrs.py` (the endpoint, flag on and off).
- **Shipped:** `919f9e3`. With `FLASHCARD_SCHEDULER=fsrs`, `POST /api/flashcards/complete`
  plans each card with `fsrs.schedule`. Unset, or set to anything else, it is SM-2 exactly
  as before: the flag-off test pins the same intervals, ease factors and due dates.
- **The four things phase 1 asked for:**
  (a) `tools/db/migrations/020_flashcards_memory_state.sql` adds nullable `stability` and
  `difficulty`. I did not apply it; `APPLIED.md` lists it as not applied. The store asks
  for the columns first and repeats without them only when the database answers "no such
  column" (42703 or PGRST204), so flag and migration can go on in either order.
  (b) A correct tap is Good, a miss is Again.
  (c) The model gets the real time since `last_reviewed`, in whole 24-hour periods, as
  the reference counts them. The state is read from the student's own rows in one query
  for the deck, so the numbers a client echoes back no longer decide anything under FSRS,
  and both the read and the write are scoped to the caller.
  (d) `COURSE_INTERVAL_CAP = 60` days.
- **Decided: 60 days, from measurement.** I found no course length in the repo and did
  not invent one. I simulated one student for 180 days on the whole OA bank (1,299 cards,
  one new ladder deck a day, then every due card), with recall drawn from the forgetting
  curve of a memory model kept beside the scheduler. Seed 11, reviews / end-of-term
  recall averaged over all cards: SM-2 7,419 / 94.3%; FSRS uncapped 7,411 / 94.8%; cap 90:
  7,613 / 95.8%; cap 60: 7,814 / 96.3%; cap 45: 8,285 / 97.0%. So 60 costs 5% more reviews
  than SM-2 and ends two points higher, and it keeps the model's first three intervals
  (2, 11, 46) untouched. Only the planned interval is capped, never the stored stability.
  Across seeds 11, 3 and 99: reviews 1.05x, 1.06x and 1.08x SM-2's; busiest day 78 to 81
  due against 70 to 74; recall 96.3 to 96.4% against 94.2 to 94.3%.
- **A wrong turn worth keeping:** my first simulation gave every review a fixed 85% chance
  of a right answer. At 70% it showed FSRS asking for 1.8x SM-2's reviews. That was the
  simulation, not the scheduler: with fixed accuracy, asking sooner never helps, so a
  scheduler that reacts to misses only looks expensive. The test now uses the
  forgetting-curve student. Its caveat: the "true" memory is the FSRS model itself, so it
  favours FSRS by construction. It shows the load is sane, not that FSRS is better for
  these students. Only their own review history could show that.
- **Independent review, by a fresh subagent given the diff and not my conclusions.** It
  found four real things, all fixed test-first before the push:
  1. Stale memory state. SM-2 writes `interval_days` and `easiness` and knows nothing of
     the new columns, so with the flag turned off and on again a stored stability of 46
     would have erased an SM-2 lapse (interval 48 where 2 was right). `schedule` now
     trusts the stored state only while the ease factor beside it is the one that state
     was written with.
  2. A card id spelled another way (upper case, braces) matched its row and then raised
     in the endpoint. Ids are normalised to the database's spelling first.
  3. One id that is no UUID failed the read for the whole deck. It now costs only itself.
  4. The fallback repeated on any error. It now repeats only on a missing column.
  It also showed that one of my tests (`<= 1` where I meant `abs(...) <= 1`) would have
  passed against a collapse.
- **Found and left for the backlog:** the typed-answer endpoint `/api/flashcards/check`
  also schedules with SM-2 when given a `card_id`, but the app never sends one, so in
  practice deck completion is the only scheduler. I left it alone. With only Again and
  Good, FSRS difficulty rises on every miss and comes back by 0.1% of the gap per review:
  that is the published model, and phase 3 should show it before anyone tunes it.
- **Counts:** pytest 2,752 passed (2,694 before, 58 new), exit 0. Migration 020 lints
  clean. Python only, so no frontend gate ran here; CI ran them all.
- **CI:** `919f9e3` green on the first attempt (run 50745476312): pytest, typecheck and
  build with every browser harness, supply-chain audit. I held this entry until it finished.
- Next: the memory engine, phase 3, the "what you'll forget next" forecast: concepts
  first, then a lock, then the build.

## 2026-12-21: the memory engine, phase 1 (fifth cloud run)

- **Item:** the memory engine's first phase. Backlog item 1, the voice-consult flake, was
  fixed by another run in `eed91d9` nine minutes before this one started, and that run had
  not journalled yet. So I left item 1 and its journal entry to it and took the next item.
- **Research:** the algorithm's own wiki, "The Algorithm"
  (github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm), and two reference
  implementations: open-spaced-repetition/py-fsrs for the formulas, clamps and test values,
  and open-spaced-repetition/fsrs-rs for the conversion from SM-2 (`memory_state_from_sm2`).
- **Decided: FSRS-6, not FSRS-7.** The wiki now leads with FSRS-7 (34 parameters, two
  stabilities, fractional days). I chose 6 because its interval has a closed form, it works
  in whole days like the card table does, and it has published test values in two reference
  implementations. FSRS-7's interval needs an iterative solver and I found no published
  vectors to test against. It can replace 6 later behind the same functions.
- **Test first:** `tests/flashcards/test_fsrs.py`, 45 tests, failed on the missing module,
  then passed.
- **Shipped:** `1b4b8b1`, `tools/flashcards/fsrs.py`. The engine (`review`,
  `retrievability`, `interval_for`), the SM-2 conversion (`state_from_sm2`), and
  `next_review` with `sm2.next_review`'s signature on the same three columns. No caller
  changed, so no student's schedule changed. No new dependency.
- **Reference values reproduced:** the reference's memory state after Again and five Goods
  at 0, 0, 1, 3, 8, 21 days (stability 53.62691, difficulty 6.3574867, to 1e-4); its
  thirteen-review interval history (0, 2, 11, 46, 163, 498, 0, 0, 2, 4, 7, 12, 21); ten
  Easy reviews reaching difficulty 1.0; a same-day Hard leaving stability unchanged.
- **Cross-check, in a scratch venv only:** I installed the reference package (`fsrs`
  6.3.4) outside the repo and ran 2,000 random review histories through both. Over 31,690
  reviews the largest relative difference in stability was 1.1e-14, in difficulty 3.6e-15,
  and no interval differed. This stood in for a subagent review: the reference is a
  stricter reader of this file than a second opinion would be.
- **The SM-2 conversion has no published test values** that I could find, so its tests
  assert what it is defined to do: the SM-2 interval becomes the 90% interval, and a Good
  review on the due day multiplies stability by the old ease factor.
- **"The old SM-2 tests pass through an adapter":** SM-2 had no pytest, only `sm2.py`'s
  self-test. That self-test now runs as one contract against both schedulers. Its two
  SM-2 constants (1 day, then 6) are pinned for SM-2 alone: they are SM-2's numbers, not
  the interface. FSRS gives 2 days, then 11, for the same Goods.
- **What the adapter costs, measured:** 2,000 simulated cards, 12 reviews each, the
  three-column adapter against the exact engine. The interval was identical on 53.9% of
  24,000 reviews. By the exact interval's length: 15 days and over, median 0.2% off and
  95th percentile 6.2%; 4 to 14 days, median 0 and 95th percentile 25%; 1 to 3 days,
  median 0 and 95th percentile one whole day. The loss is the rounding of stability to
  whole days. The 1.3 easiness floor was hit 15 times.
- **Schedules side by side, every answer on the due day:** all quality 4: SM-2 1, 6, 15,
  38, 95, 238 days; FSRS 2, 11, 46, 162, 495, 1,340. Quality 5, 5, 5, 2, 5, 5, 5 (what deck
  completion sends): SM-2 1, 6, 17, 1, 1, 6, 17; FSRS 8, 65, 392, 7, 27, 105, 414.
- **Decided for phase 2,** and written into the backlog: real `stability` and `difficulty`
  columns as a migration file I never apply; a correct tap is Good, not Easy; pass the real
  days since the last review; cap the interval to the length of a course.
- **Counts:** pytest 2,694 passed (2,649 before, 45 new), exit 0. Python only, so no
  frontend gate ran here; CI ran them all.
- **CI:** `1b4b8b1` green (run 50737158271, second attempt): pytest, typecheck, build with
  every browser harness, supply-chain audit. The first attempt failed only on the
  `next/font/google` flake and got its one re-run. My push cancelled `eed91d9`'s own run
  (50735172161) mid-way, so this run is the CI result for that commit too.
- Next: the memory engine, phase 2. Item 1's journal entry and backlog line belong to the
  run that fixed it; if they are still missing next run, write them from `eed91d9`.

## 2026-12-21: the flake was telling the truth (fourth cloud run)

- **Item:** backlog item 1, the flaky check in `voice_consult_assert`. CI was green at
  `9d6ba35`, and the newest commit already had its journal entry, so nothing came first.
- **Reproduced:** a scratch loop of the typed fold check failed 1 run in 10 at 360x800, and
  10 in 40 once a `MutationObserver` in the page wrote down every commit. The journal's
  "end key at y 342" was a misreading: 342 is the hands key, and END was the element out.
- **Cause, measured:** two defects, and neither was in the test.
  1. `useConsult` reset the stuck counter in an effect. When a step ticked, one frame was
     committed with the new step's key and the step before's skip key together, 52px
     taller (END at y 785 to 842 on an 800px screen). The check failed when it measured
     inside that frame.
  2. The settled layout was wrong too. Upright, the typed room's rows came to 674px in a
     600px room at a hands step: END sat at y 733 to 790 with the tab bar starting at 732,
     so a student could not end the consult from there. At 390x844 the tab bar covered
     14px of it. With a note above the field the rows were 14px over at 360x800. The
     harness passed all of it because "on screen" meant inside the viewport.
- **Test first:** `voice_consult_assert` now measures "on screen" against the room's own
  box, talked and typed, and watches every commit for a skip key beside a hands key.
  Against the old build 11 checks failed: the skip valve at all eight sizes, and END at
  both phones. I did not make any wait longer or any assertion looser.
- **Shipped:** `eed91d9`. The counter resets while rendering, so the stale frame is never
  committed. The patient's floor in the typed room is 120px (was 150px), a hands step's
  script takes what is left (it had a 220px floor that only ever applied when the rows
  did not fit), and the row shares are 4fr and 5fr instead of 0.8fr and 1fr, since a lone
  share under 1fr leaves spare room to stretch the bar. Lock amended, marked `solo`.
- **Numbers (from command output):** `voice_consult_assert` 257 checks (was 249), ten runs
  in a row green; END's bottom edge at a typed hands step, 360x800: 790 before, 716 after,
  in a room ending at 720; script height there 146px; typecheck green; logic harnesses
  58/58; all 23 browser harness files, 2,506 `PASS` lines, 0 `FAIL`, exit 0. No Python
  changed, so I left pytest to CI.
- **Decided:** to fix the app and not the wait. The backlog asked for a state-based wait,
  but a wait would have hidden a frame students see and a key they could not reach. I
  looked at before and after screenshots at 360x800 and 390x844; at 360x800 the hands
  step's script shows the newest line's name and first line, and scrolls.
- **CI:** green, by way of the next push. `eed91d9`'s own run (50735172161) was cancelled
  when the fifth run pushed `1b4b8b1` on top of it; pytest and the supply-chain audit had
  already passed there. Run 50737158271 on `1b4b8b1`, which contains this commit, is green
  on all three jobs: pytest, typecheck and build with every browser harness, supply-chain
  audit. I held this entry back until that run finished, so as not to cancel it in turn.
- Next: backlog item 1, the memory engine, phase 2 (the fifth run shipped phase 1).

## 2026-12-21: the baseline numbers (third cloud run)

- **Item:** backlog item 1. CI was green at `9ee0b41` (run 50720565186), so nothing came first.
- **Shipped:** `frontend/scripts/solo_baseline.mjs`, so every later run measures the same
  way. Next 16 no longer prints "First Load JS", so the script reads each route's
  prerendered HTML and adds up the scripts and stylesheets it names, then loads seven
  screens signed in on a phone and adds up the JS the browser really fetched, then times the
  League opening frame by frame at 4x CPU slowdown. It prints and asserts nothing, so it
  lives outside `tests/` and gates nothing.
- **No failing test first:** this item measures, it changes no behaviour. The check is the
  script's own output, pasted below.
- **JS named in the HTML, per route (raw / gzip):** `/` 806.8 / 252.9 kB; `/checkin`
  807.1 / 253.0; `/homepage` 809.6 / 254.1; `/chat`, `/flashcards`, `/cases`,
  `/leaderboard`, `/studio` 809.7 / 254.1 to 254.2; the five `/admin` routes 807.5 to
  808.0 / 253.3 to 253.5; `/craft` 819.5 / 256.8. Two dynamic routes
  (`/cases/[caseId]/talk`, `/admin/students/[id]`) have no prerendered HTML and are not
  measured.
- **JS a signed-in phone fetched to show the screen (raw / gzip):** `/checkin` 737.7 /
  228.1 kB (13 files); `/studio` 786.6 / 247.8 (21); `/homepage` 809.1 / 254.9 (20);
  `/chat` 811.4 / 256.5 (21); `/cases` 819.2 / 258.9 (20); `/flashcards` 824.4 / 261.5
  (21); `/leaderboard` 826.4 / 260.8 (20).
- **CSS, every route but `/craft`:** 597.4 kB raw, 100.1 kB gzip. One file is 581.5 kB of
  it. It has no embedded images: it is about 6,100 rules and 153 keyframes, every screen's
  styles at once, the staff console's included. This is the finding of the run, and it is
  backlog item 3 now.
- **League opening at 4x slowdown (3 runs each):** phone 390x844 57.1, 57.4, 58.4 fps
  (median run: 193 frames in 3,347ms, worst frame 107.6ms); laptop 1440x900 56.4, 57.2,
  57.8 fps (187 frames in 3,254ms, worst frame 68.2ms). The lock's floor is 24.
- **Counts:** pytest 2,649 passed; logic harnesses 58/58; browser harnesses 23 files, 2,498
  `PASS` lines, 0 `FAIL`, exit 0; typecheck and build green. All on the build box, at
  `9ee0b41`. The rebase then pulled in `8eca2e3`, which is docs only, so I did not re-run.
- **Decided:** the JS is nearly the same on every route (about 255 kB gzipped), so the
  routes share almost all their code and there is little per-screen splitting to win
  cheaply. The stylesheet is the cheaper win, so it went into the backlog above the fonts
  and below the memory engine. I did not start it: one item per run.
- **CI:** `9d6ba35` green (run 50725644741): pytest, typecheck and build with every browser
  harness, supply-chain audit.
- Next: backlog item 1, the voice-consult flake. Then the memory engine, phase 1.

## 2026-12-21: the check-in line, with room to spare (second cloud run)

- **Item:** CI on `solo` was red at `f18b881` when this run started, so that was the item.
  An earlier run was still on the same failure and I had no way to see it. It pushed
  `58fad67` while my gates ran, and my rebase met it.
- **Cause, measured:** on the build box the weekend plates cleared each other's words by
  0.5px, and "Earlier" cleared a Saturday by 0.1px. CI draws the type wider, so both went over.
- **Test first:** `checkin_gate_assert` now asks for 2px of clear space, not just no overlap.
  Against `f18b881` it failed on phone, tablet and phone-landscape here, as CI had. Against
  `58fad67` it passes, so there it is a guard and not a red test.
- **Shipped:** `9ee0b41`. It keeps the earlier run's rest stops and adds what that left: the
  2px rule, an 84px "Earlier" stop upright, and a sideways line of 58px, 53px and 62px stops
  that fits its window. At 62px and 54px fourteen stops ran 36px past an 844px screen.
- **Numbers (from command output):** smallest clear space, upright, 8.5px; sideways, above
  4px (the harness passes with the rule raised to 4px); sideways line 800px in an 800px
  window. `checkin_gate_assert` 69 checks; `craft_gate_assert` 1,249; logic harnesses 58/58;
  all 23 browser harness files green before the rebase, and check-in, craft gate and
  `mobile_audit` again after it. CI pytest: 2,649 passed.
- **CI:** `9ee0b41` green (run 50720565186): pytest, typecheck, build, every browser
  harness, supply-chain audit. The earlier run's journal push `eaf3b97` shows as cancelled
  only because this push replaced it in the queue.
- **Decided:** two runs doing one job is waste, and nothing in the playbook stops it. I
  added a lesson: look for a moving branch before building. I did not add a lock file,
  since a run that dies would leave it behind.
- Next: backlog item 1, the baseline numbers. Then the voice-consult flake.

## 2026-12-21: the check-in line on a Monday (first cloud run)

- **Item:** CI on `solo` was red, so that was the run. The craft gate failed on
  `/checkin (answered)` at phone and tablet: "SUN 20" was 33% covered by a plate.
- **Cause:** a stop that holds the train names its tier on its plate, and that plate (96px
  for "20/20 Vision") is wider than its stop (72px). Beside a 50px rest stop it lay over
  the neighbour's day. The craft gate serves the real day, so it only showed on a Monday.
  A student would have seen it whenever a tier was reached on a Monday or a Friday.
- **Test first:** `checkin_gate_assert` now pins the clock to each day of one week, before
  and after the tap, at three streak lengths and all four audited widths, and fails if any
  plate covers a neighbour's words. It failed on phone, tablet and phone-landscape (the
  last one a second defect: Saturday and Sunday rest stops touching).
- **Fix:** `f18b881` makes a named stop as wide as its plate (106px). CI went red on it:
  the fonts there draw 1 to 2px wider than in the cloud box, and Sat/Sun still met by 1px.
  `58fad67` widens rest stops to 58px (54px on a phone's side). Lock amended, marked `solo`.
- **Numbers (from command output):** logic harnesses 58/58; browser harnesses 23 files,
  2,531 passing checks on the first full local run; `checkin_gate_assert` 66 to 69 checks;
  smallest gap between a plate and a neighbour's words 6.5px (it was below zero); CI
  pytest job green on both pushes. Both CI results are on the next line.
- **CI:** `f18b881` red (run 50711728884, the new week walk caught Sat/Sun by 1px); `58fad67`
  green (run 50715873538): pytest, typecheck, build, every browser harness, supply-chain audit.
- **Flake seen once:** `voice_consult_assert`, "phone 360x800 typed: and with the hands key
  on show", failed in one full run and passed 3 of 3 alone (249 checks each). Untouched
  screen. It is backlog item 2 now.
- **Decided:** I did not take backlog item 1 as well. One item per run, and red CI came first.
- Next: backlog item 1, the baseline numbers. Then the memory engine, phase 1.

## 2026-12-21: sky's the limit

- Caleb widened the brief: as creative and as advanced as possible, automatically and
  constantly. I rewrote the charter around six things no other training app does: a
  memory engine, a practice clinic, vision simulators, an eye you can take apart,
  offline study, and feedback that teaches. The hard limits are unchanged.
- The playbook gained a room check (usage and a run lock), epics shipped one phase per
  run, concepts before code, and weekly imagine runs.
- The backlog now interleaves four epics with the chores.
- Next: backlog item 1, the baseline numbers. Then the memory engine, phase 1.

## 2026-12-21: set up

- Branched `solo` from `competition` at `d18018e`, in its own clone at
  `C:/Users/caleb/Projects/eyebot-solo`, with no `.env`, so nothing here can make a paid call.
- The clone pushes only `solo`, via its pre-push hook and `remote.origin.push`.
- Wrote the charter, the playbook and the first backlog. Pointed `CLAUDE.md`, the
  session-start hook and `/verify` at `solo`.
- Next: backlog item 1, the baseline numbers.
