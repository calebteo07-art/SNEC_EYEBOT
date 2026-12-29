# Backlog

Ranked, top first. Every item and every epic phase names the check that proves it's
done. Mark an item `blocked: <why>` instead of deleting it; move finished work to the
journal. Epics ship one phase per run, and every phase works on its own.

1. **Epic: the memory engine.** Phase 1 (2026-12-21): `tools/flashcards/fsrs.py` is
   FSRS-6, exact against the reference. Phase 2 (2026-12-21): deck completion schedules
   with it when `FLASHCARD_SCHEDULER=fsrs`; default off, migration 020 written and not
   applied.
   Phase 3a (2026-12-21): `GET /api/flashcards/forecast` and `tools/flashcards/forecast.py`,
   no flag needed.
   Phase 3b (2026-12-21): the forecast is on the review-mix poster, and ten or more
   slipped cards make the review mix tonight's deck (lock: Flashcards, `solo` amendment).
   Phase 3c (2026-12-21): the review mix serves slipped cards first, weakest first
   (`forecast.review_order`), and the poster says so.
   Phase 4 (2026-12-21): `python -m tools.flashcards.term` measures a term under two
   truths. 190 of 1,299 cards end at difficulty 9 or more; typed answers do not feed Hard
   and Easy; most of FSRS's lead over SM-2 was the 60-day cap (journal).
   Phase 5 (2026-12-21): the default scheduler plans no card past 60 days
   (`sm2.course_review`, every SM-2 writer goes through it), and the term tool's capped row
   is the app's own step.
   Phase 6 (2026-12-21): an SM-2 row planned past the cap is read at the cap
   (`fsrs.memory_of`), so the forecast counts it and the review mix serves it 60 days
   after its last review. Nothing is written.
   Phase 7 (2026-12-21): `simulate(budget=, order=)` and `--rounds` in the term tool. A deck
   a day outruns three review rounds a day (92.1% known at three, 72.5% at one, the pile
   clears only at five); weakest first leaves the most known while behind (journal).
   Phase 8 (2026-12-21): `simulate(hold_over=, held_round=)`, `known_of_bank` and
   `--rounds 1,2,3 --hold 0,20,40`. Holding the new deck while a pile waits keeps about
   96% of the cards met and loses 14 to 50 points over the whole bank at every line up to
   300 (journal). Decided: the deck pick does not say "review first".
   The epic rests here: what is left needs real review history.
   Merged with `competition` on 2026-12-30: the review round, its count and its scheduling
   rules are `competition`'s now (`tools/flashcards/review.py`, `GET /api/flashcards/due`,
   cards planned from their own rows and moved only when due). Mine behind it: the forecast
   endpoint, FSRS under the flag through the same read and the same gate, the term tool.
   On the poster the forecast says a recall and a week and counts nothing to review (lock
   amendment 2026-12-30). What that left:
   - The term tool still measures `forecast.review_order`, an order the app no longer
     serves (`term.py` lines near 73 and 148, and the docstrings in `forecast.py`). Make
     its "weakest" order `review.review_order`, re-run phases 7 and 8, and say what moved.
     Check: `test_term.py` holds the tool's order to the round's own function.
   - `competition` puts the review mix up as tonight's deck from one due card. Phase 8
     measured that holding new decks for a waiting pile costs 14 to 50 points over the bank,
     and one due card makes a round of one review and nine new cards. A note for Caleb is
     in the journal (2026-12-30); it is his rule, so nothing changes here.
   - The forecast's response carries fields no screen reads now (`slipping`, `estimated`,
     `days[].slipping`, `topics`, `next`, and the read of card text for `next`). Either a
     screen uses them (a "what goes next" list is the charter's first line) or they go.
   - Lock criteria 19 to 21 of the 2026-12-21 amendment still describe "14+ slipped" and
     the ten-slipped rule; the 2026-12-30 amendment withdraws them in a paragraph above.
     Rewrite the three in place.
   - `POST /api/flashcards/complete` reads every card id of a deck in one query, so an id
     that is no UUID fails the deck with 503 (`competition`'s behaviour; the page sends
     only ids the server gave it). My normalising of ids went with the merge.
   - Open, unranked: the result leans on FSRS's long tail for a card met once. If review
     history ever exists, check how much of a once-seen card is left after 100 days before
     trusting it.
   - blocked: FSRS on by default. A simulation cannot show it beats a capped SM-2. It needs
     the parameters fitted to real review history, which I never touch.

2. **Done 2026-12-21 (`d3e158b`): each screen's stylesheet loads with its own route.**
   598.8 kB raw on every route became 225.2 to 298.5 (journal). What is left of it:
   - Done 2026-12-22 (`78fcf26`): the Monday ceremony, with the League's stylesheet, is
     fetched only when there is a result to play. `/homepage` is 245.6 kB raw.
   - Done 2026-12-22 (`b7616d3`): the rules no element can match are gone from the seven
     stylesheets from before the redesign, 761 of them. Every route is 85.8 kB raw lighter;
     the shared part is 139.4 kB. `frontend/tests/dead_styles_logic.mjs` holds every
     stylesheet to it. What those files still style: the sign-in, the change-password
     card, the studio with its shell and rail, the command palette, the API failure
     notice and the staff drill-down helpers (calendar, heatmap, stat card).
   - Done 2026-12-22 (`e77b2ee`): the old shell's rules (`aurora/rail.css`, cut from
     `aurora.css`) and `aurora/studio.css` load on `/studio` alone. Every other route is
     22.5 kB raw lighter and every route is under 200: `/cases` 188.7, `/admin` 182.6.
     The shared part is 116.9 kB.
   - Rules for components no route seems to import: my import walk from every page reached
     none of `aurora/components/StatCard.tsx`, `ProgressBar.tsx`, `Heatmap.tsx`,
     `EngagementBlock.tsx`, `CoBrand.tsx`, `Lumen.tsx`, `aurora/MotionSurface.tsx`,
     `screens/adminShared.tsx`, `fx/TransitionProvider.tsx` or `components/ui/button.tsx`.
     The walk was a rough one: confirm it (the route styles test's `closure` is the careful
     reader), then delete the files nothing imports together with their rules in
     `aurora.css` (the stat card, the progress bar, the co-brand lockup, the diagnostic
     helpers, the engagement calendar), after grepping `tests/` for each name.
     Check: typecheck and build green; `dead_styles_logic.mjs` fails on a rule left behind.
   - Done 2026-12-27 (the merge of `competition`): the studio left the old shell for a
     screen of its own (`components/studio`, `styles/studio.css`, on `/studio` alone), so
     `aurora/studio.css` and its springs are gone and `rail.css` is on no route.
   - Done 2026-12-29: the old shell is gone. `aurora/rail.css`, `AtlasRail.tsx`, the old
     branch of `AppShell.tsx`, `BrandSplash` with `brand-mascot.css`, `fx/Reveal.tsx` with
     `aurora/motion.css`, `Wordmark` and the palette's `crafted` switch: 898 lines of
     source. `route_styles_logic.mjs` part 5 fails if a file, a class or a route without a
     game screen comes back. What it left:
     - `competition` still has all of it. The next merge will conflict in `AppShell.tsx`,
       `(shell)/layout.tsx`, `CommandPalette.tsx` and `index.css` if those change there:
       keep the deletion, and part 5 says by name what came back.
     - Harnesses still seed `eyebot_rail_pinned` (`aurora_assert`, `tour_assert`), wait for
       `.aurora-shell` beside the roots that exist (`mobile_audit`,
       `font_fallback_assert`), or read `brand-splash` in a diagnosis
       (`flashcards_forfeit_assert`). Harmless, and dead: sweep them in one commit, each
       harness run before and after. The checks that no `.aurora-rail` or `.aurora-shell`
       is drawn (`aurora_assert`, `console_assert`, `route_styles_assert`) are live: keep them.
     - A device that used the rail keeps `eyebot_rail_pinned` in its storage for ever
       (one key, a character). Not worth a migration.
     - `docs/design-locks.md` still describes the Atlas Rail, `motion.css` and
       `BrandSplash` in the locks from before the redesign (lines near 163 and 4562). They
       are history; a line saying so at the first of them would stop a reader building on it.
     - The palette is the last thing drawn in `--surface`, `--hairline` and `--ink-2` on a
       game screen: its plate is the old shell's white card over the arcade. Its face was
       fixed on 2026-12-22; its look needs concepts and a lock.
   - Merged 2026-12-30: `lost.css` ("After hours", 47 kB raw) and `password.css` (4 kB)
     are on every route, since any screen can draw them: every route's CSS is about 43 kB
     raw heavier than on 2026-12-29 (`/homepage` 110.7 to 154.0, the sign-in 90.3 to 133.3).
     Most of `lost.css` is the 404's corridor and the crash screen, drawn on almost no
     visit. Split what an error boundary draws (its own chunk, as the tour and the ceremony
     bring theirs) from the small slips that live screens draw (`DoorSlip`, the signal pill).
     Check: `/homepage` CSS under 125 kB raw, and `lost_assert` green on the same build.
   - The tour's chunk imports `tour.css` and `patients.css` itself, and `(lost)/admin`
     imports the staff room's seven (`route_styles_logic.mjs` part 0 and part 2). The next
     merge: any new component of `competition`'s that draws another screen's parts needs
     the same, and the test names the route.
   - `EyeconStudio.tsx` writes `aurora-api-error--page`, a class whose rule I deleted on
     2026-12-22: the studio's failed-load notice has lost its width and margin. And
     `aurora/components/StatCard.tsx` is imported by nothing.
   - `GET /api/cases/{id}/checklist` calls the blocking checklist reader on the event loop
     and answers 500 when the read fails (`cases.py` near 748; the same on `competition`,
     and no screen calls the route). Thread it under a timeout and answer 503, or delete it.
   - `ApiErrorNotice` is drawn by the studio alone, and its rules load on every route
     (about 1 kB, in `aurora.css`). Move them to `styles/studio.css`.
     Check: `route_styles_assert.mjs` finds no `.aurora-api-error` rule on Home (read the class in `ApiErrorNotice.tsx` first).
   - `styles/fonts.css` and `font_fallback_assert.mjs` still name Manrope and Bricolage
     in their comments: both faces went with the old studio on 2026-12-27.
   - About 60 custom properties and one `@property` have no reader now (`--angle`,
     `--fx-paper`, `--fx-z-wipe`, `--grad-ocean`, `--grad-gemini`, and in `eyebot.css`
     `--faint`, `--r-full`, `--sh-sm`, `--surface-2`, `--surface-3`, `--sidebar-w`,
     `--topbar-h`, among others). List the ones no stylesheet and no inline style reads,
     delete them, and extend the test to hold it.
     Check: the test fails on an unread property first.
   - `.aurora-gemini-accent` (in `aurora/tokens.css`) is written by no component.
     `aurora_assert.mjs` builds one and checks it, so it stays, and the test lists it as
     held. Decide: use it, or delete it together with its three checks and say why.
   - The test is a floor (its comment lists the holes): a word in any string counts as a
     class, a prefix an id uses covers classes, and a selector's classes are checked one
     by one. Closing them means reading where a string ends up, which is a parser.
   - The staff room loads all seven of its files on every part. Not worth a cut unless
     staff phones show it.

3. **Done 2026-12-22 (`de0a817`): every typeface is a file in `src/fonts`, and none is preloaded.**
   The build fetches nothing; every route preloads 268.8 kB less (journal). What is left:
   - Done 2026-12-22: the offline banner, the tour and the command palette are in the face
     of the screen they are over (`craftedFace` in `components/game/screens.ts`, `.ct-face`
     in `craft.css`, the tour's card in `tour.css`). No redesigned screen fetches Inter or
     JetBrains Mono for them; `outside_faces_assert.mjs` reads the glyphs. What is left:
     - The change-password card (a portal to `<body>`, opened from the account sheet and
       forced by `CheckInGuard`) and the error screen (`ErrorBoundary`) are still in Inter
       over a redesigned screen. Both are from before the redesign: they need a look of
       their own (concepts and a lock), not only a face.
     - The tour card stays up when the session ends mid-tour: `TourProvider` never clears
       its steps on sign-out, and `CheckInGuard` sends the student to `/` before it looks
       at the tour. The card is then over the sign-in, in a face that screen has not
       loaded. Clear the steps when the user goes.
       Check: a tour harness step that answers `/api/auth/me` with 401 mid-tour and finds
       no card on `/`.
     - The harness reads only the tour's first card. Walk the stops (the staff room's
       too) and read each card's glyphs.
     - `CheckInGate.tsx` raises one toast with `toast.error` directly, in sonner's own
       system stack; every other toast goes through `.ct-toast`.
     - The banner itself is from before the redesign: orange on a translucent plate, over
       the HUD on a phone, where it is hard to read, and its line has a dash my own copy
       rules would not pass. Concepts and a lock.
     - The arrows in the palette's hints and on the tour's button are in neither Atkinson
       file, so the system draws them (JetBrains Mono held the hints' arrows).
   - The Tailwind theme in `styles/index.css` reads `--font-dm-sans`, `--font-jetbrains`
     and `--font-instrument`, which nothing defines, so Tailwind's base rule for `<html>`
     and for `code`, `kbd` and `pre` is void. Caleb's deletion list says delete the three
     lines. Before that, list every `code`, `kbd` and `pre` on screen and what face each
     would then get (Tailwind's default mono would pull an old face onto a game screen),
     and take the three names off `KNOWN_UNDEFINED` in `fonts_local_logic.mjs`.
     Check: computed `font-family` of every `code`, `kbd` and `pre`, before and after.
   - `font_fallback_assert.mjs` does not visit `/`, the one screen that draws the old
     faces (it waits for a shell the sign-in does not have). Add it.
     Check: the harness fails on a build with `--font-outfit` undefined.
   - A letter outside latin (ā, ł, ễ, Greek) in the old faces now falls to the next font in
     the list, as it always has in the redesign's three. The places that can show one: the
     sign-in's and the password card's error text. If
     a student's name ever needs it, add latin-ext to the Atkinson text face first: that
     is where names are drawn.
   - The sign-in's first visit on a device shows the fallback and then swaps (the two
     files used to be preloaded). `next/font/local` also measures the fallback's metrics
     from the file, so they differ from Google's table by under a point (Inter's
     size-adjust 107.12% to 107.89%). If the swap shows, preload Inter and Outfit from
     the sign-in's own route, not from the root layout.

4. **Epic: see what patients see.** Vision simulators for the conditions the repo's
   sources describe, drawn with WebGL or canvas over a clinic scene. No new dependency.
   Phase 1 (2026-12-22, `4eddafd`): the ledger
   (`frontend/src/components/vision/sources.json`, eleven conditions, held by
   `tests/content/test_vision_sources.py`) and the lock, "Through their eyes"
   (`docs/design-locks.md`). The concept mock is `.tmp/vision-concepts/mock.html` on the
   box that made it, and is not in the repo: the lock is what to build from.
   Phase 2 (2026-12-22, `5718b03`): the screen at `/vision` with cataract and presbyopia, a
   sixth tab, `plan.ts`, `effects.ts`, `scene.ts`, held by `vision_logic.mjs` and
   `vision_assert.mjs`. The lock's "Built" section has every decision.
   Phase 2b, first part (2026-12-22, `51c7ef4`): after dilating drops and acute angle
   closure; `unseen` in the ledger and "Not in the picture" on the plate; photosensitivity
   is no longer cited as glare; long names wrap.
   Phase 2b, second part (2026-12-22, `aaba78a`): short sight, with `distanceBlur` on the
   board and at night and never on the label; the pinhole is its `unseen`.
   Phase 2b, third part (2026-12-22, `df9d8d3`): the field losses. Glaucoma (`sideLoss`),
   advanced glaucoma and retinitis pigmentosa (`tunnel`), dry AMD (`centreLoss`): a soft
   grey as light as the picture. Nine conditions are offered.
   Phase 2b, fourth part (2026-12-22, `ced4f04`): wet AMD's `distortion`, an even wave across
   the middle of the picture. Ten conditions are offered.
   Phase 2b, fifth part (2026-12-22, `160486e` and `6fc53f2`): retinal detachment's `curtain`, `floaters`
   and `flashes`, the first picture that moves, and its reduced-motion rule. All eleven
   conditions are offered: phase 2b is done.
   Phase 3 (2026-12-23): the recognition drill. `drill.ts` makes a round of ten (every
   offered condition but acute angle closure, each beside three that are not alike to it,
   two of them its kin), and the screen asks "Which of these does the picture show?" with
   the name, the plate and the switches hidden. Held by `vision_drill_logic.mjs` and
   `vision_assert.mjs` section 7. The lock has a "Built (phase 3)" section.
   Phase 3b (2026-12-23): after a wrong answer the answer and my own are two rows that
   switch whose picture is shown, each saying what it draws in this view; the plate holds
   both conditions' sentences; the switches are back after every answer. `here` in
   `drill.ts`. The lock has a "Built (phase 3b)" section.
   Phase 3c (2026-12-23): "Not sure" is a fifth answer under the four names, a miss with
   nothing said; every miss of the ten is asked once more after them ("Second try 1 of 3",
   on another view where the condition changes more than one, beside the condition it was
   mistaken for); the score is the first asking's. `queue`, `NOT_SURE` and `tally` in
   `drill.ts`. The lock has a "Built (phase 3c)" section.
   Phase 3d (2026-12-23): the tunnel, the centre's loss and the distortion are centred on
   the point each view's eye looks at (`gazeOf` in `scene.ts`: the board's number, the
   label's middle line), not on the frame's middle. Dry AMD takes all of the board's number
   (it took 91%); the tunnel leaves it whole. The lock has a "Built (phase 3d)" section.
   Phase 4 (2026-12-23): the drill remembers. A first asking missed is kept on the device
   with its day (`kept.ts`); from another day on it opens the round, oldest first, and is
   let go by a first asking got right on another day. Nothing says so while it asks; a
   right answer and the score do. The lock has a "Built (phase 4)" section.
   Phase 5 (2026-12-23): a miss leads to its deck. The ledger says which deck each cited
   card is in (`deck`, held by the pytest); under the score's misses the decks of mine are
   links to `/flashcards?topic=`, which starts and writes nothing (`cards.ts`). The lock has
   a "Built (phase 5)" section.
   Phase 6 (2026-12-23, `2d65ab9`): a kept miss is asked early, not first. The kept and
   three patients never missed (`MIXED` in `drill.ts`) are the round's opening, each kept
   miss in a place the seed gives; the score says "to ask early". The lock has a "Built
   (phase 6)" section.
   Phase 7 (2026-12-23): a kept miss comes back as a second try does. The view and the
   answer given are kept with the id and the day (`kept.ts`); a day on, `round` opens it on
   another view, beside what it was mistaken for. A record without them is asked as it
   was. The lock has a "Built (phase 7)" section.
   Phase 8 (2026-12-23): a record a student, not one a device. An answer is written beside
   the other students' misses (`put` in `kept.ts`, `others` in the record), eight students'
   misses a device, the one who answered longest ago going first; a record from before is
   read as it was. The lock has a "Built (phase 8)" section.
   Phase 9 (2026-12-23): a second try says "Missed earlier this round." (one line at 390
   px; it was first "You missed this one earlier in this round.", two lines there),
   and the last patient missed alone has no second try where the device holds the miss: it
   waits for the next day, and its row in the score says so (`waits` in `drill.ts`'s
   `queue`). Where nothing is kept it comes back at once, as before. The lock has a "Built
   (phase 9)" section.
   The drill rests here: the next run takes item 5. What the phases left is below, unranked.
   - What phase 9 left, from its review:
     - One question between is not much: the ninth missed alone is asked again one patient
       later, and with the ninth and tenth missed the tenth's second try follows the
       ninth's. I drew the line at "none between".
     - The wait is decided at the tenth answer. A record cleared after it (another tab, the
       browser's storage) leaves the miss asked nowhere, and the score still says "Kept on
       this device: 1" and "Waits for the next day you practise": both are what was
       written, not the device read again.
     - A private window takes the write and forgets it on closing: the miss waits for a day
       that window never sees. (The two comments in `VisionScreen.tsx` that said a private
       window keeps nothing are corrected.) Whether a page can tell such a window at all
       (a storage estimate, a persistence probe) is not looked into.
     - The round's day is the day it began. A tenth patient missed after midnight is kept as
       yesterday's, so "Another round" asks it early at once.
     - "The next day you practise" means on this device.
     - A session that ends mid-round (`who` is null) writes nothing, so the last miss comes
       back at once: read from the code, and no test covers it (a signed-out visit cannot
       open the screen at all).
     - Done 2026-12-23: the harness's step where storage holds again for the second try
       was seen failing, on a build that decides the wait again at every answer.
     - The second try's line is one line at 390 px and two at 320, where the question is
       then across the fold (phase 3c's limit, unchanged). A second try with two options
       of three lines still has "Not sure" a short scroll away at 390 by 844.
     - In the cloud a repaint of the distortion at 4x CPU slowdown took 424, 424 and 619 ms
       in one run of six (bound 500) and 32 to 68 ms in the others, with nothing else
       running. If CI ever shows it, record the frames before touching the bound.
   - What phase 8 left, from its review:
     - Nothing ages out: a record stays until eight later students with misses push it
       out. Each miss has its day, so dropping another student's record whose newest miss
       is older than some number of days needs no new field. Decide the number.
     - Someone holding the device can read eight students' misses, the order they last
       practised in and roughly when; the mark is 32 bits and, if ids have a fixed form,
       can be worked back to an id with no list.
     - Signing out leaves the record. A student cannot take their misses off a device they
       will not use again; a "forget this device" control would need concepts.
     - A tab on the old build, or a build rolled back, writes the one-student record: the
       others go, and so do the earlier misses of a student who was beside the record.
     - The ninth student with a miss pushes out the one who answered longest ago, however
       many misses waited, and nothing tells either. The cap of eight is my choice, unmeasured.
     - A student beside the record who opens a round and leaves without answering keeps
       their old place in the order.
     - Harness: the score's "Kept on this device: N" is not read with other students'
       records present, and the cap is the logic test's alone. Where the first student's
       miss is in the round is asked of `queue`; the page is tied to it by the options and
       by "2 days ago".
     - The harness's second student has an address at the institution's domain, as 23
       older fixtures do. A made-up domain across `frontend/tests` would be cleaner.
     - Two ids with one mark (one pair in 2^32) share a record, as they always did.
   - What phase 7 left, from its review:
     - The answer once given is always among the four, in silence: among the first four
       patients, one listing it as a wrong option is the kept miss 53 times in 100 (28 with
       the id alone, 25 by place). Offering it only some of the time would blunt it and
       lose some of the telling apart. Decide with the numbers.
     - One view is kept. The third day may open on the first day's view again, and a day on
       may open on the view the second try was on (short sight, two views: always). Keeping
       every view missed on would close both.
     - A miss said again as "Not sure" drops the answer kept before.
     - Someone holding the device can read what was answered and on which view.
     - `readKept` keeps a view the condition leaves clear and an answer alike to it; `round`
       uses neither. Dropping them on reading needs `alike` in `kept.ts`.
     - A kept view or answer changes the other nine patients' views and options for the
       same seed (the places stay). Anything that replays a round must pass the same records.
     - The harness asks from a record with a view and an answer only a day on; the third
       day (a record rewritten on day two) is the logic test's.
   - What phase 6 left, from its review:
     - Place is blunted, not gone: with one kept, a patient among the first four is it one
       time in four, where any patient would be one in ten.
     - "Early" is not counted out: the score does not say "among the first five", and with
       seven or more kept it means anywhere in the ten.
     - A round left early may not reach a kept miss (one kept, left after three patients:
       one time in four).
     - The logic test's band for one kept is 15% to 35% a place over 400 seeds: a bias that
       moves the fourth place to the first three rounds in ten passes it. More seeds would
       let it narrow.
     - `round(offered, s, [])` is compared with `round(offered, s)`, the new code on both
       sides; seed 7's two literals are the only anchor to the round as it was.
     - The harness holds the screen to `queue` for where a kept patient is; the rule (among
       the first five) is the logic test's, and the harness's own "at < 5" reads the module.
     - Looked at 390x844 only. At 320x568 the longer sentence under "Right." is a scroll
       away, as it was.
   - What phase 5 left, from its reviews:
     - The shelf is under the misses: a scroll away at 390x844 with three misses, and at
       320x568 with one. A line above the fold that says it is there (an in-page link to
       the heading), or the shelf above the list from three misses on. Concepts.
     - Back from the stage opens the explore screen, not the score: the round is gone.
       Keeping the round's seed and answers for the tab's life would bring it back.
     - The plate's "From your flashcards" could name the deck where it is mine ("From your
       flashcards: Glaucoma deck", plain words, at the verdict), so the score's link is a
       name already met. For a deck that is not mine the caption is not quite true now.
     - "You missed After dilating drops.": a name written for a list, mid-sentence. The
       ledger would need a second form of each name, or the line a colon.
     - The link opens the topic, not the card. A rung that holds the cited card could be
       asked for (`level=`), but only a cleared ladder may choose its rung today.
     - The order is the order missed; the reviewer would put the deck with most misses first.
     - The harness's section 9 runs at 390x844 only, has no slow read of the decks and no
       double tap on "See my score" beside a link (the reviewer ran all three by hand, at
       four sizes: nothing moved, nothing under the tap). "No deck beside a question or a
       verdict" cannot fail as the screen is built (the shelf is inside the score's branch).
     - `/vision` now reads `/api/flashcards/topics` on every open (cached ten minutes, two
       retries on a failure). If it shows, read it when the round ends.
     - "A deck's name is the server's" was added after a planted fault slipped past the
       check before it, and was not itself seen failing.
   - What phase 4 left, from its reviews:
     - Done in phase 8: one record a device.
     - The mark is a 32-bit hash of the id: it can be matched against a list of ids.
     - Done in phase 9: a second try says "earlier in this round".
     - "before" is held by the logic test and never seen in the harness ("2 days ago" is,
       since phase 8).
     - Nothing in the harness asserts that no request is made while a round is played (the
       reviewer watched: none but GETs).
     - At 320x568 the sentence under "Right." is a scroll away, as the answer's row is.
     - If the signed-in student changes while a round is open, the round's answers are
       written under the new mark. The screen would have to stay mounted across a sign-in.
     - Done in phase 9: the tenth patient missed alone waits for the next day.
   - What phase 3d left, from its reviews:
     - Nothing says the patch moves with the eye: a student could take the board for
       covered. No sentence in the ledger says it, so the frame cannot yet. Look in the
       knowledge base for one that does ("central scotoma", "eccentric viewing").
     - Dry AMD's board is a grey block in the board's outline: by day it can read as a
       picture that did not load, at night as a screen switched off under a lit lamp.
     - On the label "1 drop" goes without a trace and the ends of the lines beside it can
       still be read ("Ri…ye", "4 tim… a day"): it reads as a whole instruction with the
       amount missing. The 84% is a mean.
     - The tunnel on the label keeps every word and the bottle fades into a grey close to
       its own: a card on grey, not a field that has closed. Its grey differs by view
       (190 by day, 228 on the label, 25 at night), which can be read as meaning something.
     - Wet AMD's board reads as a waving flag and "1 drop" as italics; the ceiling panels
       wave too.
     - The night view's point has no pixel check of its own: it rests on
       `gazeOf("board") === gazeOf("night")` and the one board drawn for both.
     - The harness holds `gazeOf` to the ink's box within 2 px, reading the source's
       function beside the served picture: a build older than the source would pass.
     - `seen` following the eye is used by no offered condition (none has a tunnel with
       floaters); the logic test alone holds it.
     - The distortion clamps its samples at the frame when the point is within its reach
       of an edge. Neither point is.
   - What phase 3c left, from its reviews:
     - Done in phase 9 for the tenth patient missed alone. A round of its own ("these two
       again tomorrow") for every miss is still open.
     - A guess is still right one time in four. "Not sure" makes not guessing free; nothing
       makes a guess cost. Counting "sure" answers apart would need a second press.
     - With two names of three lines among a second try's options at 390 by 844, "Not sure"
       is a short scroll away (the second try's sentence takes a line the hint does not).
     - At 320x568 a second try's two-line sentence pushes the question across the fold.
     - "Second try: Missed again" is also what "Not sure" twice reads as.
     - `queue` checks only the ten's answers; `tally` checks all. The screen cannot send a
       wrong one.
     - No harness step taps at a person's speed (two touches 180 ms apart): the checks
       press as soon as the target is drawn, which is the earliest a tap can land. The
       reviewer's scratch script did both.
     - The half second is one number in four places in `VisionScreen.tsx`.
   - What phase 3b left, from its reviews:
     - Once the box is scrolled past the rows and the line, nothing in view names the
       picture but the plate's headings. A caption by the views would cost the fold at
       390 px: measure it, then decide.
     - At 320x568 a wrong answer shows "Not this one." and the rows are a scroll away,
       with only the box's fade to say so. The row there leaves out what it draws.
     - A view my answer leaves clear shows the healthy picture under "Your answer" and
       says "Clear. Your notes name no effect here.", which can read as "my notes are
       empty". It does not point to the view that would show it.
     - What a row says it draws is the whole condition in this view, whatever the
       switches under it are set to.
     - The harness never holds the moving picture (retinal detachment) inside the
       contrast: the wrong answer it picks stands still, and the round is the clock's. A
       seed the harness chooses (a pinned `Date.now`) would let it ask for that patient.
       The reviewer ran it by hand: the loop started and stopped with the rows.
     - A row's accessible name ends with its state's words, beside `aria-checked`: a
       screen reader hears "Show this picture, not checked".
     - Under the healthy eye the switches and the plate stay the last shown condition's,
       as they do on the explore screen.
   - What phase 3 left, from its reviews:
     - No "not sure": a guess can score, which undercuts trusting what I know.
     - A miss does not come back later in the round, and nothing reaches the memory engine
       (a missed condition's cards could be due sooner). Nothing of a round is kept at all.
     - Acute angle closure could be asked with its unseen words beside the picture ("a
       painful red eye, nausea"): a question of another sort, and the lock would need it.
     - Glaucoma's picture is close to the healthy one by design, so as a picture alone it
       is the hardest of the ten. Watch whether it reads as a coin toss.
     - For a screen reader, short sight's question is "blurs distance vision", a verb's
       words (the second part's weakness below, now a whole question).
     - `alike` ignores a view both conditions leave clear, on purpose. If a near-only
       condition is ever added it can stand beside presbyopia, both clear on the board:
       decide then whether a round should open such a question on the view that tells.
     - At 320x568 the box under the picture is about 100 px: the question shows and the
       options are a scroll away. The same box holds the explore screen's words; a shorter
       picture at that size, in the drill only, would be a change to the lock's layout.
     - In the page's order the count ("Patient 3 of 10") comes after the options, so a
       screen reader hears it last. A heading that carries it would read first.
     - The harness reads names by text and by spoken attributes; it does not read the
       accessibility tree.
   - What the fifth part left, from its reviews:
     - "In one eye" is said nowhere (the lock's brief asks for it in words). The stem "like
       a curtain coming down' in one eye" is not cited; a plate shows one sentence per
       effect. Decide with the second-sentence question below.
     - "Not in the picture: painless and progressing." is two adjectives with no noun, and
       "flashes, floaters and curtain" wants an article. Both are the frame's limits: the
       same concepts as the onset question below.
     - On the label the curtain is grey on pale grey and hard to see (the third part's
       pale-view weakness again). At 390 px the floaters are close to dust.
     - A flashes-only loop paints the same bytes nine frames in ten. Skip the paint when no
       flash is lit and no floater is drawn.
       Check: the harness's paint counter under the flashes alone, failing first.
     - Under reduced motion the floaters are in the same places in all three views.
     - Nothing is labelled "pause": the switches and the healthy eye stop what moves.
     - The harness's new checks were not seen failing one by one (the flash count was).
   - What the fourth part left, from its review:
     - How to say an onset beside a still picture. "Sudden", "progresses slowly",
       "gradual" and "early" are on four plates, unmarked and unlisted. Listing one as
       `unseen` gave "Not in the picture: sudden.", which is no sentence. The frame would
       need quotation marks round the notes' words, or a line of its own for time; either
       changes every plate, so it wants concepts.
     - The plate shows one sentence per effect, so "the lines have become wavy in the
       centre", which says more to a student than "distortion", is cited and never shown.
       A second sentence on a plate is a change to the lock.
     - The harness's new checks passed on their first run and were not seen failing; the
       four timings of the distortion are two off and two on.
     - The bank's "New distortion and a fresh scotoma can signal active (wet) AMD" is no
       longer cited: nothing draws a scotoma for wet AMD. Decide whether it should.
   - What the third part left, from its review:
     - The bank's field cards give glaucoma an arcuate scotoma (and the knowledge base
       "Arcuate/Bjerrum scotoma → glaucoma"). The picture draws the plate's sentence only.
       Decide whether a second sentence and a second picture belong, or a line on the plate.
     - On a pale view the grey is close to the background: dry AMD's patch on the label can
       be taken for a smear, and the tunnel on the label reads as a bottle on a grey card.
     - Glaucoma's edge is faint at 320 px, where the frame's round corners cover the part
       that is most lost.
     - "Not in the picture: it often goes unnoticed." has an "it" with nothing before it,
       and the brief says the near-healthy picture is that lesson already.
     - Words on a plate that are neither a mark nor unseen: glaucoma's "central/reading
       vision is spared until late" (drawn, and not marked), retinitis pigmentosa's
       "constricting peripheral fields", advanced glaucoma's "Constricting isopters".
     - The full-size steepness check is the tunnel's alone, and the repaint timing
       switches the tunnel off on two of its four presses.
   - What the second part left, from its review:
     - "Uncorrected" is on the plate alone: the name, the line and the switch do not say
       the picture is the eye without its glasses (the lock records it). A sourced way to
       say it in the frame would close it.
     - The label is a verb's words ("Blurs distance vision"), so the switch on the label
       view reads "Blurs distance vision not drawn here", the weakest string on the screen.
     - A blur kind is named in three places in `effects.ts` (`BLURS`, the `Exclude` type,
       the chain in `render`). Make it one before a fourth blur.
     - The even blur also blurs the corridor's near walls and floor. No source says blur
       grows with distance; left as the plainest way.
   - What the first part left, from its review:
     - `unseenIn` in `plan.ts` matches inside a word; only the pytest's whole-word rule
       refuses "pain" for "painful". Give the TypeScript the same rule.
     - "Not in the picture: photosensitivity and photophobia" is two words for one thing,
       and can read as two symptoms. No sourced wording fixes it yet.
     - Nothing can test that a condition's `unseen` is complete: each new condition's
       sentences are read by the reviewer for words left neither marked nor listed.
     - The harness's 200% zoom check of the names has never been seen failing.
     - A wrapped "not drawn here" starts under the tick box, not under the label.
   - What phase 2 left, from its review:
     - 568x320 on its side stays one column (the two-column rule starts at 640px) and is
       not in the harness's sizes. Measure it, then decide.
     - Everything on the canvas is a readback, so a browser that randomises canvas reads
       (a strict privacy mode) shows noise. Draw the healthy picture straight, and say so
       in words when a known pixel reads wrong.
     - Haloes are drawn at night only (the lock), beside day lamps that get glare. The
       sentence gives haloes no time of day. Decide in the lock.
     - A switch for an effect not drawn here still says "pressed", and under the healthy
       eye every switch does. Valid, mildly misleading.
     - Two harness checks were never seen failing: a label cut to an ellipsis, and the
       fade going stale. Plant each in a scratch build and watch.
     - Criterion 7 is checked by attributes, not by the accessibility tree; the 200% zoom
       check reads only the page and the line; forced colours and the slow-font path have
       no test.
     - A view's first blurred picture takes about 350 ms at 4x CPU slowdown. Blur the
       other two views while the page is idle, or blur at half size.
     - At night the two lamps' glare joins into one patch over the top of the board.
     - The Vision tab's art is drawn in code. Rendered art, like the other five, needs
       the generator and a key: Caleb's.
   - Left out of the ledger, with why: hemianopia and optic neuritis (the lock). Not yet
     looked at properly: a vitreous haemorrhage ("sudden floaters and vision loss") and
     higher-order aberrations after refractive surgery ("glare, haloes, starbursts").

5. **Done 2026-12-23: one consent read on `/api/leaderboard`, and on Home's league strip.**
   Each route reads `student_consent` once and hands the rows to
   `get_active_leaderboard_profiles(consent=)`: four table reads a request where there
   were five. Held by `test_leaderboard_reads_each_table_once` and
   `test_the_strip_reads_each_table_once`. What is left of it:
   - `admin_activity` in `tools/api/routers/admin.py` reads consent and then calls the
     helper with nothing, so the staff feed still scans the table twice. Hand it in.
     Check: a pytest that counts the feed's consent reads, failing first.
   - Home opens with the same four cohort reads the board makes, a few seconds apart, on
     every visit. A short per-worker read cache of the ranked cohort (the case cache's
     kind: idempotent, never shared state) would serve both; decide how stale a rank on
     Home may be first.
   - `_league_standing`'s docstring says "two full-table reads"; it is four.

6. **Epic: a day in the clinic.** A practice day built from `cases/`: a queue of patients,
   triage and next-step decisions under a clock, scored against the existing checklists.
   Deterministic, keyless.
   - Phase 1 (2026-12-24, `85d88df`): `frontend/src/components/clinic/day.ts`, held by
     `clinic_day_logic.mjs` and `tests/cases/test_clinic_day_phases.py`. Booked patients,
     "what comes next?" four times each, a clinic clock, a waiting room, and a summary with
     every miss. The clock, the queue and the score are sound. The question rule (wrong
     options from another phase) is a floor and **not fair enough to show a student**.
   - Phase 1b (2026-12-24, `8339169`): **the ledger of what may be asked**,
     `frontend/src/components/clinic/asks.json`, held by `tests/cases/test_clinic_asks.py`.
     150 questions over the 21 checklists, each with the steps that may stand beside it,
     read by hand and reviewed once. The engine asks only from it and drops a step whose
     sentence has changed. Two critical and two others a patient. The Humphrey visual field
     is asked. What the review left open, for whoever touches the ledger next:
     - Arguable entries I kept: "Ask patient to remove glasses or contact lenses if worn"
       (a condition in its tail) in three checklists; Non-Contact Tonometry (SOP) 2, two
       checks in one row; Basic Biometry 17, which names the choices 18 and 19; History 3,
       a manner of listening; steps asked whose twin in other words is never shown beside
       them (Basic Biometry 15, Cirrus 16, Humphrey 13, NCT (SOP) 16).
     - The pytest holds floors, not fairness: ten unfair entries planted by the reviewer
       passed it. A change to the ledger needs a reader.
     - The Humphrey visual field and three others have exactly four or five questions: one
       sentence edited in the database and the checklist is no longer booked. Nothing says
       so to anyone. A count of what dropped, for staff, belongs with the screen.
     - Done 2026-12-24 (`c5eaa4f`): the procedure is picked first, and the pick and the plan
       have a stream each.
     - A miss on a 20-minute case costs twice the clock of one on a 10-minute case.
   - Phase 2a (2026-12-24, `d44aa29`): **a question names one step as done.** `Decision.after`
     is a step the ledger lists as done at the step asked. A "done" option stands only
     beside an `after` the ledger reads as coming after it (a stand); where nothing proves
     one, both wrong options are "not yet". 146 of the 150 are asked. `Facing.done` is gone.
     What it left, for the lock and for whoever reads the ledger next:
     - **The wording is the lock's first decision.** `after` is a fact and not the step
       just before: 2.95 steps lie between it and the step asked on average, and the
       fall-risk score (22) is asked after "history of falls" (16) with four assessments
       unmade. The screen may say "this is done; of these, which is still to do and comes
       first". It may not say "you have just done this, what is next".
     - Sentences that read oddly as "done": I-Care 12 (a list of presses), Amsler 6 (a
       manner), History 19 and 23 (one question of a block), PFAER 16 (a piece of a list),
       NCT 7 ("if worn"), Distance 6 (an occluder can be picked up before the patient is
       identified). The ledger let them stand beside a step; naming one as done is a new
       use. Read each, and give the ledger a list of what may be named if any fails.
     - **The Humphrey visual field's two cases are not booked**: its cleaning (13) has
       nothing read as after it and one proved step behind it. I-Care 12 (the measurement
       itself, critical), Cornea Topography 7 and Amsler 11 are not asked. Each comes back
       with one more reading in the ledger (a relation among I-Care 6, 7 and 8; a `later`
       for Humphrey 13), read by hand and reviewed. Never by loosening the engine.
     - Cornea Topography and I-Care have exactly four questions now: the same four every
       time, and one edited sentence unbooks them.
     - 53% of questions are two "not yet": the earliest of three wins. More readings
       between "done" steps (more stands) is what makes more of them two-sided.
     - A screen can still read `patient.steps` and print every step before the one asked.
       Nothing in the engine stops it: the lock must.
     - Every seed plans another day than before this change. Harmless while no day is
       stored; the first stored day pins the dice.
   - Phase 1c: who is called first. The order is the booking's today. Choosing it needs
     an urgency for each case, quoted from the case's own `management.immediate` or
     `triage_category` (five cases have one): a second ledger.
   - Phase 2b (2026-12-24): **the lock, "The day sheet"** in `docs/design-locks.md`, chosen
     by a fresh critic from three concepts and a measured merge. The route is `/cases/day`.
     The mocks are `.tmp/clinic-concepts/mock.html` on the box that made them, not in the
     repo: the lock is what to build from. What it left:
     - The merge was mocked and measured by me after the review; no critic has read it.
       The phase that builds the screen gives its first build to one.
     - "Partway through the checklist." and "Nothing is done yet." are mine, and the second
       rests on the step asked being the checklist's first. Read both over every question
       with no step named before they ship.
     - The allowance's 0.4 s a word and 10 s to decide are the critic's numbers, unmeasured
       on a student.
     - The door's place in the waiting room is not drawn.
     - How a day is named (a seed from the date and the student, and what "Another day"
       adds) is not decided.
   - Phase 2c (2026-12-24): **two of the three things the engine owed the lock.**
     `Decision.allowance` (`allowanceFor`: 10 s and 0.4 s a word, in fives, 30 to 120) with
     `planDay(…, timed)`; "Not sure" moves the clock as a wrong answer does, is never a
     critical step missed, and `summary` counts it apart (`unsure`, `wrong`, `slow`, `lost`).
     The third was built and withdrawn (next line). What it left:
     - `answer` wants a finite number of seconds on a day with no timer too.
     - No real question has more than 166 words, so no allowance is over 80 s today.
     - A step whose sentence is blank can still be offered if the ledger's words are blank
       too (`read`, from phase 1b; the real checklists have none).
   - Phase 2c-ii (2026-12-24): **a wrong option a patient has been shown is not repeated
     while a fresh one of its kind is left** (`drawn` in `day.ts`). The right answer is kept
     out of nothing. Over 2,000 days, all later questions together: a shown option is right
     32% of the time and a fresh one 35% (24% and 47% before); the best choice by "shown"
     alone is right 35.6% (46.1% before). The check I had set is met only in that pooled
     form, and the review showed what the pooling hides. What it left:
     - By the question's place the tilt is still there: shown minus fresh is -18 points on
       a patient's second question and +18 on the fourth; by "shown" and place a student who
       knows nothing scores 40.1% (46.3% before). By checklist it runs from -50 (Cornea
       Topography) to +27 (the fall-risk assessment).
     - Two options are never offered now (the fall-risk assessment, 23 beside "done" 2 or
       16; each is offered elsewhere). The harness names them.
     - The commonest pair of wrong options for a question is shown 43% of the time (38%
       before); six questions have one pair above 60% that were under 35%. A student who
       plays several days meets the same pairs. Three options all shown: 29% (26% before).
   - Phase 2c-iii (2026-12-24, `c5eaa4f`): **a patient is asked one question; eight
     patients a day on eight checklists.** In-day memory of verdicts is at chance (34%
     against 33%, under 38% at every place in the day; it was 68% on a patient's later
     questions). `pickPatients` draws the procedure and then its case, `planDay` has its
     own stream, the visual field is booked again, and the fresh-first draw is gone. The
     lock is amended (criterion 7 rewritten, "The flow", "Known and left"). What it left:
     - `Visit.decisions` is a list of one, `Facing.index` is always 0 and a
       `PatientResult`'s counts are 0 or 1. Collapse them with the screen if it reads
       simpler; the clock and the summary are untouched and tested as they are.
     - A wrong answer costs the patient's whole visit again (a pure guesser ends 74 minutes
       over a 111-minute day), and a critical step missed marks a patient on one press.
       Try a flat cost when the screen exists.
     - Eight decisions a day, where there were sixteen. A checklist comes back about every
       2.4 days. `PATIENTS` could be 12 on a laptop; decide with the screen.
     - The two checklists with no case (endothelial cell count, I-Care) are never booked:
       132 of the 146 questions are met on real days. A case each is content I cannot add.
     - The lock's flow (the verdict's key goes to the next patient, the strip opens the
       sheet) is unmocked.
   - Phase 2c-iv (2026-12-24): **the ledger carried through, and a weighted draw.** 156
     readings added (a before b and b before c: a before c, each pair read by me and then
     by a reviewer; 54 implied pairs left out, each named with its reason in `APART` in
     `tests/cases/test_clinic_asks.py`, which now holds the ledger closed). `settings()` in
     `day.ts` lists every way a question can be set with its chance: every stand that fits,
     a step's weight one over the questions it can stand beside, a step never asked an
     eighth, a "not yet" step halved for each place down the list (three times at most).
     By day 30 the student who remembers how often a sentence was the answer: 55% to 46%.
     The blind word list where no step is named: 66% to 43%. My check was under 45% for
     both: one met, one a point short. What it left:
     - Pairs the ledger had before this phase that the same reasons now argue against, and
       that I left as they were: Distance Vision `done` 1 and 3 at 6 (an occluder may be
       chosen before the patient is called); Endothelial Cell Count `done` 13 and 14 at 17
       (the right eye may be printed before the left is captured); the lens meter's 1
       beside 10 ("switch on" beside "switch off"). Read each and take it out or say why.
     - Two planted faults nothing catches: the step asked leaning early (`roll ** 1.08`:
       the evenness check allows four standard deviations), and a plan seed cut to 16 bits.
     - `listed` in the harness (section 1) cannot fail once the loop above it passes.
     - The harness takes 35 s (16 s before): three students over 4,800 days and every
       question's settings on every plan. Keep the settings of a checklist if it grows.
   - Phase 2c-v (2026-12-24): **the ceilings are played, and the score is not kept.** The
     logic test now plays three more students and holds each on both sides: "apart" (the
     "often" memory kept apart by whether a step is named) 72% by day 30, 95% where no
     step is named and 63% where one is; "pair" (which sentence was the answer beside each
     step named) 81%; "fitted" (never played, a word list from the other twenty checklists)
     74%, 88% and 68%. Four other ways of setting the questions, measured on a scratch
     engine, left "apart" at 63% to 81% and "fitted" at 68% to 78% (journal). The check I
     had set (each under 55%) is not met and I stopped chasing it by the draw: a right
     answer cannot tell a student who knows the order from one who remembers the key or
     how visits tend to go. The lock's criterion 11 is the consequence: no score outlives
     the day (the steps missed may be kept, never a count). What it left:
     - From its review: "apart" where no step is named is a pure tell (the answers and the
       "not yet" steps of such questions are apart but for one sentence), and so are the
       nine steps that are only ever the answer. With one "done" and one "not yet" beside
       the answer the three students are at 53% to 65%: that form is the hardest to game,
       and it is a quarter of the questions. A draw that leans to it is worth measuring
       if a score is ever wanted.
     - "About 60 in 100" by category (the lock, `Facing`'s comment) is played in no test.
       The blind word list's "wash" matches nothing: the sentence is "Perform hand
       hygiene."
     - (c) Nine steps are only ever the answer (seven wipes before a test, the visual
       field's first two): a wipe is never `done` and nothing is read as before it.
     - (e) Small ones the weighting opened, 38% to 43% each: the option most like the named
       step, the most-seen option where a step is named, the odd one out where none is.
     - A kept score, if ever wanted, needs more questions than 146 or another kind of
       question, and the lock amended first (criterion 11). "Which of these three comes
       last" for the closing steps is one; a question on what a finding in the case means
       for the next step is another, and needs a source for each.
     - The harness takes about 50 s on the cloud box.
   - Phase 2d (2026-12-24): **the screen.** `/cases/day` is `components/clinic/DayScreen.tsx`
     with its words in `words.ts` and its pool from `GET /api/cases/day`; the door is a plate
     on the waiting room's wall. Flow and door chosen by a critic from mocks, the build read
     by a reviewer; the lock's "As built" has every departure. `clinic_day_assert` holds
     criteria 2 to 6, 8, 9 and 11 and the craft gate passes. What it left:
     - Nobody has played it. The 0.4 s a word, the cost of a wrong answer (the whole visit
       again; a flat cost is untried) and eight patients are still unmeasured on a student.
     - On 320x568 a question with a long step named shows the heading and one option at
       rest. The sheet's rows end at the fold with no cue that the page scrolls.
     - The door's plate takes the row the hall's first label peeked into on a phone.
     - From the review, not done: `critical` and `category` are in the pool's payload before
       the answer (the checklist route serves them too); the tier gate is now written three
       times (`get_cases`, `_check_case_access`, `get_day_pool`): one function for all three,
       with the gate sweep run over it; a checklist with a duplicate step number or a case
       with no minutes throws inside the plan and the screen has no boundary of its own for
       it; `/cases/DAY` is a 404; under `build:safe` (webpack) the patients' stylesheet may
       load after the waiting room's, where two rules tie.
     - Tests it has not got: the rate limit on the pool; PSA; the day's name on another
       date; the timer's radios by touch; every setting of every question in the words test
       (it samples 1,600 planned ones; the reviewer ran all 1,287 settings by hand, clean).
     - The screen writes six lines of its own (loading, the two error lines, "Reload",
       "The waiting room", the radio group's "Timer" and the options' "Answers"). Move them
       to `words.ts` if a seventh appears.
     - A link from a miss to its deck.
   - Phase 2e (2026-12-25): **a step missed is asked again another day.**
     `components/clinic/kept.ts` keeps a procedure, a step and a day on the device for
     every answer that is not right; `planDay(..., back)` and `pickPatients(..., first)`
     bring it back from another day on, half a day at most, until a right answer on another
     day. The lock's "Built (phase 2e)" has the rules, the words and what a reviewer found.
     Held by `clinic_kept_logic.mjs` and `clinic_day_assert` section 7. What it left:
     - Untested in a browser: a second tab writing mid-day (the fresh read at each press),
       a screen with no user, the summary where one miss of several was not written.
     - The mark is the id's 32-bit hash: anyone with the id can make it. The vision drill's
       is the same. If a device's record ever needs to be private from a classmate with a
       class list, both need a salt kept server-side, which is a request the day does not
       make today.
     - For a student who misses nearly everything, what is owed grows to every step they
       have met (107 after sixty days) and a miss can wait weeks. Oldest first is the only
       order tried; weakest first needs a count, which criterion 11 does not allow.
     - The sheet has two more lines above the first row: at 320x568 one patient's name is
       above the key at rest.
   - Phase 2f (2026-12-25): **a key that forgets what is kept.** Under the sheet's rows,
     where the device holds a step of the student's: "Kept on this device", one plain key,
     the question asked once more in place ("Keep them" at the resting key's place and as
     wide as it), and "Forgotten" only once the device is read back. `forget` in `kept.ts`
     takes the student's record and mark off the device and leaves every other record.
     The lock's "Built (phase 2f)" has the rules; `clinic_day_assert` section 8 and
     `clinic_kept_logic.mjs` hold them. What it left, from its review:
     - On a laptop the three keys are 24 px tall (`--ct-target` under a fine pointer), as
       the timer's two are.
     - "Forgotten" is decided from one read of the device and the sheet planned from the
       next: another tab writing between the two is untested.
     - Whether the screen is mounted again when the signed-in student changes is unread;
       what came of a forgetting is keyed to the student's mark, so it is not shown to the
       next one either way. No harness signs a second student in.
   - Phase 2g (2026-12-25): **nothing kept leaves no mark; nothing kept is dropped.** `put`
     with nothing kept writes what `forget` writes, so the last owed step let go takes the
     record and the mark off the device. **Decided, not to be picked again: a kept step the
     pool cannot be asked today is never dropped.** An edited sentence is asked again once
     the ledger reads it, and one edit un-asks other steps (35 over 354 single edits): the
     drop I built first would have deleted owed misses, and the reviewer showed it. The
     lock's "Built (phase 2g)" has the numbers. What it left:
     - A record written before this phase as `{who, missed: []}` is never tidied (nothing
       changes, so nothing is written) and has no section or key. No device has one: `solo`
       has never been deployed. If it ever matters, tidy at the press that opens the clinic.
     - The sentence "Steps you missed, to be asked again another day." is untrue of a step
       whose procedure never comes back (a case retired, a checklist renamed). Only the key
       removes it. A wording that promises less ("kept to be asked again") is one option.
     - Done 2026-12-25 (`91de0aa`): a checklist read that fails is a 503 for the day and
       holds nothing as missing. The day calls `read_checklist_by_name`, which raises;
       the stations keep `get_checklist_by_name`, which answers None.
     - `keepThem` does not restart the quarter second a new view gets: a double tap on
       "Keep them" lands its second tap on whatever is under it. With the section's
       sentence always drawn the keys do not move and nothing gold is under them, which
       `clinic_day_assert` section 8 holds, but the guard is one layout away from mattering.
   - Phase 3 (2026-12-25, `957dd79`): **each miss in its place in the checklist.** The
     summary's card for a miss is the checklist from the first step the question showed to
     the last, the question's steps marked and long runs between them folded (`stretch` in
     `words.ts`; the lock's "Built (phase 3)"). **Decided, not to be picked again: the day
     quotes nothing from a case.** A case's notes are the graded station's answer key
     (`tools/cases/patient_view.py`), and no source in the repo says why a step matters.
     What it left:
     - A card is about three quarters of its checklist: a kept miss asked again has its
       whole question inside the earlier card about 74 times in 100 (the reviewer's
       number, in no test). Allowed because no score is kept; play it in the logic test if
       a score is ever wanted.
     - Up to fourteen folds are tab stops before "Another day". If a keyboard student says
       so, a skip link from the summary's sentence to the key.
     - Nothing holds a checklist's step numbers to 1..n: with a gap, "Steps 9 to 12" names
       a step that is not there. A line in `tests/cases/test_clinic_asks.py`.
     - The browser check builds what it expects from `W.stretch`: one card spelled out by
       hand for the pinned seed would hold the screen without the words.
     - The fold's 44 px is read at 390 only.

7. **Staff-console leftovers.** `deltaPct` in
   `frontend/src/aurora/components/admin/masteryView.ts`. (The `.console-dark` rules went
   on 2026-12-22 with `b7616d3`.)
   Check: grep shows no users; typecheck, logic, build and harnesses green.

8. **Epic: study anywhere.** `frontend/public/sw.js` and `manifest.json` exist. Make
   flashcards and case reading work fully offline, then sync answers when the connection
   returns. Check: a harness that goes offline mid-session and loses nothing.

9. **Accessibility audit of the main screens** (home, tutor, flashcards, patients,
   League). Use Playwright's accessibility snapshot: missing names, focus order, contrast
   against the `--ct-` tokens. Add the findings here, ranked.
   Check: findings listed with the screen and the element.

10. **Epic: an eye you can take apart.** Interactive anatomy, layer by layer, labelled
    from the knowledge base. Start with SVG and canvas; add 3D only if it earns a
    dependency (see the charter).

11. **Fold checks that measure the viewport.** `voice_consult_assert` passed from 2026-12-15
    with END under the tab bar, because "on screen" meant inside the viewport. Read the other
    browser harnesses' fold and "in view" checks (League, flashcards, tutor, home) and hold
    each to the tab bar's top edge or its screen's own box. Also: the typed room at 320x640
    is exempt from the fold check and its hands step still overflows.
    Check: every changed check fails against a planted overflow, then passes; findings
    listed here.

12. **SM-2 scheduling trusts the request.** Under the default scheduler,
    `/api/flashcards/complete` plans from the `repetitions`, `easiness` and `interval_days`
    the client sends, and `update_card_sm2` writes by `card_id` alone. The FSRS path reads
    the caller's own rows and scopes its write; give SM-2 the same read and scope. Also
    `results` has no length bound.
    (The other request that could do this, `/api/flashcards/check`, lost its write on
    2026-12-21, so completion is the only one left.)
    Check: a pytest where a request's numbers disagree with the stored row fails first,
    then passes; a write to another student's card is refused.

13. **Done 2026-12-21 (`3ec8c38`): a typed answer never schedules.** What is left of it:
    the Celery app has no task. `tools/workers/celery_app.py` includes nothing, the compose
    file's `worker` service listens on `cards` and `sm2` for nobody, `docs/ARCHITECTURE.md`
    says the folder holds media and digest tasks, and `celery[redis]` is still a
    requirement (`redis` is listed on its own line, so the rate limiter does not lean on
    it). Decide: remove the worker, the service, the requirement and the doc lines, or
    keep the shell for a job that needs it. Removing a requirement changes the image, so
    the Docker build in CI is the check.
    Check: grep shows no `celery` outside the decision's own note; pytest, the build and
    the supply-chain audit green.

14. **The forecast can change tonight's deck after I have read it.** The forecast and the weak
    spots each land after the topics, so the card under START can change once or twice in
    the first second. START plays what is on the card when pressed, so nothing wrong is
    played, but a target that changes is a target. Hold tonight's deck until the reads it
    depends on have settled or failed (a short skeleton), then never change it unasked.
    Check: a stage scenario that delays `/api/progress` and the forecast and sees one
    choice, not three.
    A way that worked in a build I did not ship (the tenth cloud run, see the journal):
    `refetchOnMount: "always"` on the forecast, START disabled until `isFetchedAfterMount`
    or 1.2 s, the choice taken once into state and taken again only on a poster press or on
    coming back to the deck pick. A harness in fresh contexts cannot see a stale reading;
    going Home and back by the tab bar inside one page can.

15. **The craft gate's clipped-child rule reads scroll position.** It flags any absolutely
    positioned child outside the shell's box, and content scrolled out of the stage's own
    scroller is outside it. Whether it fires depends on where the keyboard walk left the
    stage. List the other absolutely positioned, non-decorative children inside scrollers
    (the weak-spot flag is one) and move the ones that can be moved into flow.
    Check: the gate passes with the stage scrolled to its end on every game screen.

16. **Done 2026-12-21 (`527888a`): the slipped count leaves out rows that can never be
    asked.** What is left of it: recall is still averaged over reviewed rows that are not
    slipping and whose question has left the bank (they are never tested against it), and a
    student with more than 300 slipped rows gets "at least". A `retired` mark written when a
    round passes a row over would settle both without reading text.
    Check: a pytest where a retired row is in no number of the forecast.

17. **The new-card pick deals second rows once the bank is served.** `pick_next_unseen`
    wraps, and the review mix then inserts a new `flashcards` row for a stem I already hold,
    forking its schedule. Also `get_served_static_fronts` and `get_served_static_card_ids`
    are single reads of a table that can pass 1,000 rows per student, so "served" can come
    back short. Page those reads, and on a wrap reuse the row I hold.
    Check: a pytest where every stem is served and a round inserts nothing.

18. **The review round's reads.** It now pages every state row (two reads past 1,000 cards)
    and then reads text, where it made one indexed read; the forecast reads the same rows
    on the same screen. Measure the round's latency against a seeded local Postgres or a
    stub with real delays, and if it shows, rank in SQL (a view or an RPC over `stability`
    and `last_reviewed`) once migration 020 is applied.
    Check: the measurement, in the journal.

19. **On the smallest phone START is under the tab bar.** At 320x568 the deck pick's card
    ends below the bar for every deck: START's foot was at about 685 px under the shortest
    topic card and the bar's top is near 500, measured before the forecast was on screen.
    The lock's layout says "START above the fold". Decide: a shorter card at that size (drop
    the blurb, as the phone on its side does), or amend the lock.
    Check: a harness at 320x568 holds START's foot above the tab bar, failing first.

20. **A one-card round pays like ten.** The accuracy bonus is up to 40 Lumens whatever
    the deck's length, and a review round can now be as short as the cards that have
    slipped. Scale the bonus by cards played out of ten, or decide it is fine and write
    that in the lock.
    Check: a logic test on `sessionBonus` with a short round, failing first.
