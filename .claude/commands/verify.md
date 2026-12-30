---
description: EyeBot's gates on main, the live app. Picks the checks from what the change touches, runs them, and stops the commit or push on any red. Claude Code runs it right before each commit; run it again before a push.
when_to_use: Before any commit or push on main, and whenever asked to verify, check or confirm that a change works.
---

# Verify: main (the live app)

`main` auto-deploys to students on Render, so nothing red leaves this machine. Pick the
checks from the diff, run them, and report each one. Everything runs keyless
(`MOCK_MODE`): never set `GEMINI_API_KEY` for a gate.

## 1. What changed

- Before a commit: `git diff --cached --name-only`
- Before a push: `git diff --name-only origin/i-and-i...HEAD`

## 2. Before a commit: the fast checks

| The change touches | Run |
|---|---|
| `tools/`, `tests/`, `cases/`, `requirements*.txt` | `python -m pytest -q` |
| `frontend/` | in `frontend/`: `npm run typecheck`, `npm run test:logic` |
| `frontend/src/` components or styles | also, in `frontend/`: `node tests/_impeccable.mjs detect` |
| only docs, `*.md` or `.claude/` | nothing |

## 3. Before a push: what CI runs

Everything in step 2 for the whole push, plus, for any `frontend/` change:

1. `npm run build` in `frontend/` (`npm run build:safe` when `node_modules` is a junction).
2. The browser harnesses for the screens you touched. Serve once on your own port, never
   3000, and never `next start`:
   `HARNESS_PORT=3148 bash scripts/start-harness.sh serve`, then
   `node frontend/tests/<screen>_assert.mjs http://127.0.0.1:3148`, then
   `HARNESS_PORT=3148 bash scripts/start-harness.sh stop`.
   A shared component, a style token or the shell: run them all with
   `bash scripts/start-harness.sh all` (`SKIP_BUILD=1` reuses the build).

After `git rebase origin/i-and-i`, if it pulled anything in, run step 3 again.

## 4. State that must stick

A user-facing state rule (shows once a day, streaks, a submit that must not double)
also needs `/ship-check`: a regression test for the repeat case and a check on the
running app.

## 5. Report

One line per check, with the real result: the command and its count (`pytest: <n>
passed`, `<screen>_assert: <n>/<n>`). Never "should pass". Read the exit status of the command itself: a gate piped into
`head` or `tail` reports the pipe's status, not the gate's. Anything red: stop, show the
failing output, and fix it or say so. Never commit or push red.
