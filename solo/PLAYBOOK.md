# Run playbook

Every run starts with no memory, so this file is the memory of how I work. Keep it under
about 150 lines: when I add a lesson, I prune one that no longer earns its place.

## Each run

0. **Where am I.** Use absolute paths only (the Bash tool resets its folder every call):
   `C:/Users/caleb/Projects/eyebot-solo`. Check `git -C <that path> branch --show-current`
   says `solo`. If the tree isn't clean, an earlier run died mid-way. Read the journal's
   top entry and the diff. A finished change that passes its gates gets committed;
   anything else gets `git stash push -u -m "abandoned <date>"` and a journal line.
1. **Orient (five minutes).** `git fetch origin`, `git log --oneline -5`, the top two
   journal entries, and `solo/FROM-CALEB.md` if it exists. Then
   `gh run list --branch solo --limit 3`. If the last CI run is red, fixing it is this
   run's item.
2. **Sync.** On Sundays, or once `origin/competition` is more than 20 commits ahead:
   `git merge origin/competition`, resolve conflicts keeping both sides' intent, run the
   full gates, and commit the merge. That is the whole run.
3. **Pick one item.** Take the top open item in `BACKLOG.md`. If fewer than three items
   are open, spend the run on an audit instead and add what I find, ranked. Rotate the
   audits: performance, accessibility, tests and edge cases, dead code, content
   consistency, copy and clarity, mobile.
4. **Set the finish line.** `/goal <the item's check as visible output>, or stop after 25
   turns`. The check is a command's result: a test passing, a harness count, a number
   from the build. Never a feeling.
5. **Build.** Write the failing test first and watch it fail. Make the smallest change
   that passes. One coherent change, small enough to review in five minutes.
6. **Verify.** Run `/verify`, which picks the gates from the diff. For a UI change:
   - take the shared build lock with
     `mkdir C:/Users/caleb/Projects/SNEC_AI_CHATBOT/.tmp/revamp-build-lock` and remove it
     afterwards;
   - serve on `HARNESS_PORT=3177`;
   - run that screen's harness and the craft gate;
   - screenshot at 390x844 and 1440x900 into `.tmp/solo-shots/<date>/` and look at them.
7. **Two strikes.** If the same gate fails twice after real fixes, stop. Revert the
   item's changes, mark it `blocked: <why>` in the backlog, and say so in the journal.
8. **Ship.** Commit in my voice, then `git push origin solo`. Watch CI:
   `gh run list --branch solo --limit 1`, then `gh run watch <id> --exit-status`. A first
   attempt that fails only on `next/font/google` gets one re-run. Anything else red is
   the next run's first item.
9. **Journal.** Put the newest entry on top: the date, the item, the commits, the result,
   the numbers (pytest count, harnesses, anything measured), and what's next. Update the
   backlog, then commit and push both.
10. **Get better.** If anything this run wasted time or nearly went wrong, add one line to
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
