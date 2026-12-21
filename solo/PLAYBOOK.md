# Run playbook

Every run starts with no memory, so this file is the memory of how I work. Keep it under
about 150 lines: when I add a lesson, I prune one that no longer earns its place.

## Each run

0. **Where am I.** Use absolute paths only (the Bash tool resets its folder every call):
   `C:/Users/caleb/Projects/eyebot-solo`. Check `git -C <that path> branch --show-current`
   says `solo`. If the tree isn't clean, an earlier run died mid-way. Read the journal's
   top entry and the diff. A finished change that passes its gates gets committed;
   anything else gets `git stash push -u -m "abandoned <date>"` and a journal line.
1. **Room check.** If the `get_usage` tool is available and the 5-hour limit is above 70%
   or the weekly all-models limit is above 80%, end the run now with one plain line.
   Caleb's own work comes first. Also end the run if another solo run is still going:
   check for an untracked `.tmp/solo-run.lock` younger than two hours. Otherwise create
   that lock, and delete it when the run ends.
2. **Orient (five minutes).** `git fetch origin`, `git log --oneline -5`, the top two
   journal entries, and `solo/FROM-CALEB.md` if it exists. Then
   `gh run list --branch solo --limit 3`. If the last CI run is red, fixing it is this
   run's item.
3. **Sync.** On Sundays, or once `origin/competition` is more than 20 commits ahead:
   `git merge origin/competition`, resolve conflicts keeping both sides' intent, run the
   full gates, and commit the merge. That is the whole run.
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
   - take the shared build lock with
     `mkdir C:/Users/caleb/Projects/SNEC_AI_CHATBOT/.tmp/revamp-build-lock` and remove it
     afterwards;
   - serve on `HARNESS_PORT=3177`;
   - run that screen's harness and the craft gate;
   - screenshot at 390x844 and 1440x900 into `.tmp/solo-shots/<date>/` and look at them.
8. **Two strikes.** If the same gate fails twice after real fixes, stop. Revert the
   item's changes, mark it `blocked: <why>` in the backlog, and say so in the journal.
9. **Ship.** Commit in my voice, then `git push origin solo`. Watch CI:
   `gh run list --branch solo --limit 1`, then `gh run watch <id> --exit-status`. A first
   attempt that fails only on `next/font/google` gets one re-run. Anything else red is
   the next run's first item.
10. **Journal.** Put the newest entry on top: the date, the item, the commits, the result,
   the numbers (pytest count, harnesses, anything measured), and what's next. Update the
   backlog, then commit and push both.
11. **Get better.** If anything this run wasted time or nearly went wrong, add one line to
    Lessons. If a lesson turned out wrong, fix it or delete it.

## Lessons

- Never `next start` under the standalone build; `scripts/start-harness.sh` serves it.
- Port 3000 is shared on this laptop. Always `HARNESS_PORT=3177`.
- A gate piped into `head` or `tail` reports the pipe's exit status. Read the gate's own.
- A CI failure saying "next/font/google queries have exactly one entry" is a known flake.
  Re-run once.
- Run pytest from the clone root, so Python imports this clone and not another checkout.
- Grid items need `min-width: 0`, and `overflow: hidden` flex children squash.
- If persisted client state changes shape, bump `PERSIST_SCHEMA_VERSION`.
