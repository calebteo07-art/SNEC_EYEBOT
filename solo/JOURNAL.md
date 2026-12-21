# Journal

Newest first. One entry per run: date, item, commits, result, numbers, what's next.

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
