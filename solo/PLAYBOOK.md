# Run playbook

Every run starts with no memory, so this file is the memory of how I work. Keep it under
about 150 lines: when I add a lesson, I prune one that no longer earns its place.

## Each run

0. **Where am I.** Runs happen in the cloud from a fresh checkout, or in the laptop clone
   at `C:/Users/caleb/Projects/eyebot-solo`. Use absolute paths (the Bash tool resets its
   folder every call). Then set up:
   - `git fetch origin solo competition && git checkout -B solo origin/solo`, unless
     you're already on `solo` with work in progress;
   - `git config user.name "Claude (EyeBot solo)" && git config user.email noreply@anthropic.com`;
   - `cp solo/pre-push .git/hooks/pre-push && chmod +x .git/hooks/pre-push`, the guard
     that refuses any push but `solo`;
   - a fresh checkout also needs `pip install -r requirements.txt -r requirements-dev.txt`,
     `npm ci --ignore-scripts` in `frontend/`, and for UI work
     `npx playwright install --with-deps chromium`.
   If the laptop clone's tree isn't clean, an earlier run died mid-way. Read the journal's
   top entry and the diff. A finished change that passes its gates gets committed;
   anything else gets `git stash push -u -m "abandoned <date>"` and a journal line.
1. **Room check.** If the `get_usage` tool is available and the 5-hour limit is above 70%
   or the weekly all-models limit is above 80%, end the run now with one plain line.
   Caleb's own work comes first. Runs can overlap, so step 9 always rebases onto the
   latest `origin/solo` before pushing.
2. **Orient (five minutes).** `git fetch origin`, `git log --oneline -5`, the top two
   journal entries, and `solo/FROM-CALEB.md` if it exists. Then
   `gh run list --branch solo --limit 3`. If the last CI run is red, fixing it is this
   run's item.
3. **Sync.** On Sundays, or once `origin/competition` is more than 20 commits ahead:
   `git merge origin/competition`, resolve conflicts keeping both sides' intent, run the
   full gates, and commit the merge. That is the whole run. Resolve hunks, never files:
   `git checkout --ours` or `--theirs` takes the whole file and drops the other side's
   clean changes with it (2026-12-27: its rate limits, until pytest said so;
   `git checkout -m <file>` brings the markers back). Then diff each resolved file against
   the side meant. Most of what a merge breaks has no conflict: a harness of theirs that
   counts what I added, a test of mine that names what they deleted. `start-harness.sh all`
   stops at the first red, so run the rest one by one against the same build.
   Read `competition`'s own CI before merging its tip
   (`gh api "repos/<owner>/<repo>/actions/runs?branch=competition&per_page=3"`): on
   2026-12-27 it had been red for two commits on a fit that passes on this box, and I
   merged it. If the tip is red, merge its last green commit, or fix what is red first.
4. **Pick.** Take the top open item in `BACKLOG.md`. For an epic, that means its next
   phase. If no epic is open, or it's been a week since the last one, make this an
   imagine run (see the charter). If fewer than three items are open, add audit
   findings too. Rotate the audits: performance, accessibility, tests and edge cases,
   dead code, content consistency, copy and clarity, mobile. Anything new on screen
   starts with concepts and a lock before code.
5. **Set the finish line.** `/goal <the item's check as visible output>, or stop after 40
   turns`. The check is a command's result: a test passing, a harness count, a number
   from the build. Never a feeling.
6. **Build.** Write the failing test first and watch it fail, then make it pass. Ship one
   item or one epic phase: complete, coherent and usable on its own. Before shipping
   anything big, have a fresh subagent review it against the charter.
7. **Verify.** Run `/verify`, which picks the gates from the diff. For a UI change:
   - on Caleb's laptop only, take the shared build lock with
     `mkdir C:/Users/caleb/Projects/SNEC_AI_CHATBOT/.tmp/revamp-build-lock` and remove it
     afterwards;
   - serve on `HARNESS_PORT=3177`;
   - run that screen's harness and the craft gate;
   - screenshot at 390x844 and 1440x900 into `.tmp/solo-shots/<date>/` and look at them.
8. **Two strikes.** If the same gate fails twice after real fixes, stop. Revert the
   item's changes, mark it `blocked: <why>` in the backlog, and say so in the journal.
9. **Ship.** Commit in my voice. Then `git fetch origin solo && git rebase origin/solo`
   (my own unpushed commits only). If that pulled anything in, re-run the gates. Then
   `git push origin HEAD:solo`. Watch CI:
   `gh run list --branch solo --limit 1`, then `gh run watch <id> --exit-status`. A red
   run is the next run's first item (the build fetches no font now: never re-run it).
10. **Journal.** Put the newest entry on top: the date, the item, the commits, the result,
   the numbers (pytest count, harnesses, anything measured), and what's next. Update the
   backlog, then commit and push both.
11. **Get better.** If anything this run wasted time or nearly went wrong, add one line to
    Lessons. If a lesson turned out wrong, fix it or delete it.

## Lessons

- Measure every design before building any. On 2026-12-24 a switchable scratch copy of the
  engine ranked eight designs in a minute and showed that no wording could fix what only
  structure could. And two generators made from one seed are one generator: the pick's
  first roll was the plan's. A test of evenness that plans one patient alone cannot see
  it. Test a draw through the calls a screen will make, and size a statistic against the
  fault planted before trusting its bound (my chi-square read 166 under a bound of 173).
- A fairness number pooled over everything can be two tilts cancelling (32% against 35%
  was -18 and +18 by the question's place). Split a balance by everything a student sees:
  on 2026-12-24 my know-nothing student scored 46% and the reviewer's, who also used
  whether a step is named (it is on screen), 70%. And a reason for leaving one pair out is
  a rule: run it over every pair, the old ones too, before the reviewer does.
- Ask what a number is for before spending phases on it. Five runs went to making the
  clinic's score hard to game before I asked whether it need be kept: on 2026-12-24 the
  answer was no, and a criterion said so in a paragraph. And "the answer is always X" is
  counted by every way a question can be set before it is written: my rule covered 55%.
- A gate piped into `head` or `tail` reports the pipe's exit status. Read the gate's own.
- When a merge brings a second build of something I built, read both whole before the
  first hunk, pick one for each layer (the round, the count, the screen) and say why:
  on 2026-12-30 that took an hour and the hunks ten minutes. His mocks seed the real day
  and the real signal, so a harness of mine that shifts the clock or cuts the network
  says so to the page too. His screens assume one global stylesheet:
  `route_styles_logic.mjs` names each route that needs a file, run it before the build.
  And fetch `competition` again before the push: it moved 28 commits in four hours.
- Before a rule deletes anything a student has, ask whether it could come back, and read
  the docstring that says so: on 2026-12-25 I wrote "could never be asked again" over a
  step the ledger's own test says returns "once it is read again", and my drop took 35
  unedited steps with it. A backlog line I wrote is a guess until I have measured it.
  And a sentence hidden moves what is under it: measure the keys in every state.
- A day read when a screen is planned is not the day of a press: on 2026-12-25 a sheet left
  open overnight dated its misses yesterday. Anything written with a date takes the date at
  the press, and the harness moves the page's clock (`page.clock.setSystemTime`) to see it.
  And play any rule that brings work back with the student who fails everything: mine met
  8 steps of 132 in sixty days until the reviewer did. Assert a guess before quoting it:
  "right every time" measured 58%.
- A guard in milliseconds does not stop a double click: the browser calls two clicks half
  a second apart one gesture. On 2026-12-25 "Forget them" came up under the key just
  pressed and a slow second click forgot. What must not be pressed twice refuses
  `detail` above 1, and nothing that destroys is drawn where the last key was: sample the
  old key's whole box, not its middle. And an init script writes its storage back at
  every reload: a check after a reload seeds by hand.
- If persisted client state changes shape, bump `PERSIST_SCHEMA_VERSION`.
- A test that stubs a function cannot see what the function does with a failure. On
  2026-12-25 "a read that fails is a 503" had passed for days on a stub that raised, over
  a lookup that never raises. Where a docstring promises an error, one test goes a layer
  below the stub, to the client.
- In the cloud `/opt/pw-browsers` holds another Chromium build than this repo's Playwright
  asks for. Symlink its `chromium-*`, `chromium_headless_shell-*` and `ffmpeg-*` folders into
  a scratch folder under the numbers the launch error names; `PLAYWRIGHT_BROWSERS_PATH=` it.
- To compare two builds, copy each `.next/standalone` (with `static` and `public`) to a
  scratch folder and serve each on its own port. Before trusting a port, compare its
  stylesheet names with the build's: a server started earlier keeps the port and the old
  files. Write one file per recording (46 in one JSON string is past Node's limit).
- In the cloud, `gh run list` and `gh run watch` are refused. Use
  `gh api "repos/<owner>/<repo>/actions/runs?branch=solo&per_page=3"` and poll it.
- The craft gate serves the real day, so a screen that draws dates can pass all week and
  fail on one weekday. Pin the clock in that screen's own harness and walk the week.
- CI draws text 1 to 2px wider than the cloud box. A layout that fits by a pixel here
  fails there: leave 5px or more in any fit I measure. And two browser contexts (a phone's,
  a laptop's) draw canvas text to the same bytes here and not there: compare pictures only
  within one page. Run a new timing check three times before pushing: the second run found
  the fault.
- Runs overlap, and two can pick the same item in the same minute. On 2026-12-21 another
  run pushed phase 3b three seconds after my first fetch and phase 3c an hour later; I built
  both a second time before I fetched again. `git fetch origin solo` after picking, before
  every build and before every full harness run (it takes 25 minutes, and a run starts
  every hour). If the item has landed, read its journal entry, take what its own review
  left open, and drop the rest: never fuse two designs. On 2026-12-23 I fetched after picking and not before
  my builds: another run had pushed the item four minutes in, and I built it for an hour.
  The fetch goes in the same command as every `npm run build`.
- A scratch browser script goes in `frontend/node_modules/.scratch/` (an ES module cannot
  find playwright from the scratchpad, and in `tests/` it is discovered as a gate).
- In the cloud the system Python is 3.13 and its pip can't install the requirements. Make a
  venv with `python3.12 -m venv <scratch>/venv` and run pytest with that venv's python, from the clone root.
  Start it and `npm ci` first, each in its own command.
- Next 16 prints no sizes from `next build`: `node frontend/scripts/solo_baseline.mjs` does.
  A size check on a box the stylesheet caps cannot fail: on 2026-12-24 "the strip is 56px
  or less" measured `max-height: 56px` while its words were cut. Measure the content
  (`scrollHeight`), in the longest state. A view whose key sits where the last view's did
  gets a double tap in its harness. A new route under an old folder: read `next.config.ts`
  redirects and the folder's layout first (`/cases/day` was a case id, and loaded its CSS).
  A fit measured here with 12 px to spare was 6 px short on CI (a wrapped line is 18 px):
  leave a line and a half, 30 px, in any fit of running text. And state set in an effect
  is a frame late: CI reads that frame. Draw from what is known on the first one.
- A layout check that flakes may be right. Before touching its wait, record every commit with
  a `MutationObserver` in the page and read the frames: the 2026-12-21 flake was a real stale
  frame (state reset in an effect) on top of a real overflow. Reset derived state while
  rendering, and measure "on screen" against the tab bar, never the viewport.
- A push to `solo` cancels the CI run before it, and the new run covers both commits (say
  so in the journal). Hold a docs-only push until the code push's run has finished, and if
  another run's push cancels mine, read the result on its commit.
- New columns beside old ones: list every writer of the old ones first. Phase 2's stored
  stability would have outlived an SM-2 write, and only the independent review saw it.
  Give the reviewer the diff and the invariants, never my conclusions. A read moved earlier is
  a new call in every test that stubbed only the read after it: grep `tests/` first.
- A test added with its fix was never seen failing. Break the fix on purpose afterwards and
  watch the test catch it, and say in the journal that this is what happened. Keep the
  mutations in a scratch script and re-run all of them after every test edit: on 2026-12-21
  two survived (tests that proved nothing) and one flipped back to surviving because I had
  cut two tests while editing the file's tail.
- A gate that fails gets a probe before a fix. On 2026-12-21 I guessed which element a craft
  rule had flagged, fixed the wrong one and spent a build on it. Re-run the rule's own test
  in the page (the detector's source is under `~/.npm/_npx/*/node_modules/impeccable`) and
  print the element. Remember the gate's keyboard walk leaves the page scrolled.
- Copy about what a round will serve is a claim about the server. Read the query that
  serves it before writing "come first"; the reviewer caught it, I had not looked. A code
  comment about another function is the same claim: read that function first. So is
  "only X draws it": look for banners, portals and overlays on the screens I think are clean.
- Before building on a source, read who may see it. On 2026-12-25 the backlog said "explain
  every miss from the case's own notes", and those notes are the station's answer key,
  kept from students by a module written for that. A platform element makes requests of
  its own (a closed `<details>` fetched a font when its page was left): the "nothing sent"
  check found it, and hiding the element in the page bisected it in a minute. A new key
  on a screen moves every Tab after it: grep the harness for `"Tab"` before the build.
  And a red harness costs a timeout per scenario: run it under `timeout`.
- A check must be able to fail where it stands. An observer that records a first sighting
  cannot test a second visit, and a step whose stylesheet is already loaded proves nothing:
  assert the precondition first. For "looks the same", record the old build twice before
  changing anything, so the noise floor is known. Run every new browser check against the
  old build, the ones I expect to pass too: on 2026-12-22 "the chunk is fetched" passed
  there, on the router's prefetches. And sort before hashing a computed style: Chromium
  lists custom properties in a different order in each process.
- A style set and measured in one `evaluate` may never be drawn. Under reduced motion every
  property has a 0.01 ms transition, read at its start until the next frame: on 2026-12-28
  a harness "widened" letters by 0.3em and every line still fitted. Set `transition: none`
  on the element first, assert the computed value changed, and try an absurd value once.
  And a fix one merge away is found by `git log origin/solo..origin/competition` first.
- Before deleting a rule, a class or a function nothing uses, grep `frontend/tests/` and
  `tests/` for its name. A harness can hold what no component uses, and I never edit one to
  pass: on 2026-12-22 `aurora_assert.mjs` held a class I had cut, and it cost a full run.
- A mutation script's patterns go stale when the code moves. Count "no match" as a failure,
  and keep one mutation that must survive, to show the script can tell the difference.
  A mutant that does not parse is caught for nothing: every mutant must still import.
- A rule with "where it can" is tested where it can: on 2026-12-23 "a view the condition
  leaves clear is as no view" ran on presbyopia, which has one view, and any code passed.
  Find the case in the data where the rule has a choice (short sight, two views) first. A
  claim that something "is in the backlog" is true only if the backlog is in the commit.
  And a pattern found twice in a file is a "no match" too: anchor it to the line before.
- A mutation script rewrites its files and writes them back at the end: never edit them
  while it runs, never start pytest beside it. A mutant a correct ledger hides is a rule
  with no test of its own. And a fault planted by hand is undone by its inverse edit, never
  by `git checkout <file>`: on 2026-12-29 that took my unstaged rewrite of the file with it.
  `git add` before planting, and `git stash pop` unstages again (`--index` keeps it).
- A field is not yet a sentence. On 2026-12-24 I wrote "you have done this, what comes
  next" over a step that is done, and the reviewer measured 3.5 steps between it and the
  answer. Before a comment words what a screen will say, print the cases and read the
  sentence over each. And an item that will outlast the next hourly start gets an "in hand"
  line pushed to the backlog first, with a time after which another run may take it.
- To see a harness fail on the old build, stash `src/` for the build only and pop it before
  the harness runs: the harness imports `src/`, and with the old module it agrees with the
  old screen. And a bound with a cap (`min(10, n + 3)`) can fail only below the cap: on
  2026-12-23 my loop ran n = 6, 7, 8, 10 and three of the four could not fail.
- Start any browser gate (the craft gate too) after the review's fixes, never beside the
  review: twice on 2026-12-22 a must-fix needed a rebuild and the run in flight was thrown
  away. A quote lengthened to its full stop brings new words: read each of them for
  `unseen`, and a clause after a semicolon can be another condition's symptom.
- A check on a colour reads every place a colour can be: ink, border, fill, gradient and
  shadow. On 2026-12-23 "gold on the answer alone" read two of them and a planted gold key
  passed. Plant the fault a check is named for, a build each, before trusting it. And a
  double click is not two fast presses: the screen draws between them. Press twice in one
  `evaluate`. Concepts are quickest made by rewriting the live page's panel in a browser.
- Never edit a file a reviewer is reading: on 2026-12-22 I changed a strength mid-review and
  its pictures and half its findings were of the old one. And a tolerance is sized to a
  strength: after changing one, run the mutations again (two survived the gentler wave).
- A drill's round is the clock's, so a harness step that presses "the first switch" or
  `nth=0` presses one this round may have disabled, and waits for ever in one run of three.
  Choose the control from the state (a view the condition changes), and run it four times.
  One planted fault a build when a fault can stop a wait: the crash hides every check after.
- A planted fault must still build: cutting the one use of a variable fails the lint, the
  old server answers, and the harness "catches" nothing (2026-12-23). Break the value, keep
  the name, and read the serve's exit before the harness's. Anything that moves the box (a
  scroll to its top) puts the next key under the last press: ask what is drawn where the
  finger was, at 320 px too.
- A count of pixels over a threshold cannot tell half gone from gone: on 2026-12-23 "the
  number is under the loss" had passed while the number could be read. Measure the share
  (how far each ink pixel has moved to the grey). A harness constant copied from the code
  holds nothing: import the function. And a word's middle is its box's, not its ink's.
- Anything written to the device is written by the press that caused it, from a fresh read,
  and never from a snapshot in an effect: on 2026-12-23 an effect keyed on the round wrote
  the round's first reading back on every "Next", over another tab. And a sentence that
  says a thing was saved or removed waits for the write to be read back.
- A harness that asks the source what to expect is wrong together with the source: on
  2026-12-23 a label cut in `cards.ts` passed, the harness's `doors()` having cut it too.
  Import the function for the shape, and spell one literal out for each rule it carries.
  Read the stage's own reader before designing a door: `?topic=` was already there.
- Two rules in one paragraph are tested together, at the edge of one in the case of the
  other: on 2026-12-23 "nothing kept takes no place" and "past eight the oldest goes" each
  passed alone, and an empty-handed ninth student pushed a waiting one out. And a long job
  piped into `cut` or `tail` shows nothing until it ends: write its output to a file.
  On 2026-12-24 I piped one anyway and sat blind for 16 minutes; it loaded a 650 kB page
  17,280 times. Size a loop before starting it. And a mock's wording gets the reading the
  engine's does: one heading over four forms was false for 45% of questions.
- A rule that hides something from a student makes what is left stand out. On 2026-12-24 I
  kept the answer out of earlier questions, measured the leak I was closing (26% to 8%) and
  not the one I opened: the unseen option was right 92% of the time. Before a draw is
  biased by anything, play it with a student who knows nothing (pick the new one, pick the
  lowest number) and compare with chance. And a rule that never fires on the data is cut.
- A flag is tested off against on, over random answers at every length, not only on the
  cases its rule names: on 2026-12-23 three wrong `waits` passed until then. And nothing
  heavy runs beside a browser harness (a mutation run cost it a frame-rate check).
- A rule over categories is not a reading of the sentences. On 2026-12-24 my "fair by the
  checklist's shape" passed 52 mutants and my own look at thirty questions; the reviewer
  printed every candidate and found list fragments, steps that recur and a checklist with no
  procedure phase. Before a rule picks content, print all it can pick and read it. And time
  a new logic test: mine took 37 s (words made again for every question) until I looked.
- A ledger's `about` and a test's docstring are claims like any comment: on 2026-12-24 mine
  said "introducing is never done" and 39 entries did it. Write them from what the test
  holds, after the test. A hand reading gets a reviewer who prints every pair: mine found a
  wipe "before" set against the same wipe "after" on six critical questions. And a probe
  build leaves `.next/types` naming the probe page: typecheck is red until a clean build.
