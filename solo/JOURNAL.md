# Journal

Newest first. One entry per run: date, item, commits, result, numbers, what's next.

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
