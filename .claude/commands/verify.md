---
description: EyeBot's gates on competition, the redesign. Picks the checks from what the change touches, runs them, and stops the commit, push or pull request on any red. Claude Code runs it right before each commit; run it again before a push.
when_to_use: Before any commit, push or pull request on competition, and whenever asked to verify, check or confirm that a change works.
---

# Verify: competition (the redesign)

Pick the checks from the diff, run them, and report each one. Everything runs keyless
(`MOCK_MODE`, every `/api` call mocked in the harnesses): never set `GEMINI_API_KEY` for a
gate. Not Caleb? The same checks come before your pull request into `competition`; you
never push to `competition` or `main` (`AGENTS.md`).

## 1. What changed

- Before a commit: `git diff --cached --name-only`
- Before a push or pull request: `git diff --name-only origin/competition...HEAD`

## 2. Before a commit: the fast checks

| The change touches | Run |
|---|---|
| `tools/`, `tests/`, `cases/`, `requirements*.txt` | `python -m pytest -q` |
| `frontend/` | in `frontend/`: `npm run typecheck`, `npm run test:logic` (includes the craft source lint) |
| `frontend/src/` components or styles | also, in `frontend/`: `node tests/_impeccable.mjs detect` |
| only docs, `*.md` or `.claude/` | nothing |

## 3. Before a push or pull request: what CI runs

Everything in step 2 for the whole change, plus, for any `frontend/` change:

1. On Caleb's laptop, one production build at a time: take the lock first with
   `mkdir C:/Users/caleb/Projects/SNEC_AI_CHATBOT/.tmp/revamp-build-lock` (it fails while
   another build holds it: wait and retry) and remove it when the build or harness run ends.
2. `npm run build` in `frontend/` (`npm run build:safe` when `node_modules` is a junction).
3. Serve once on your own port, never 3000, and never `next start`:
   `HARNESS_PORT=3148 bash scripts/start-harness.sh serve`. Then run, each with the address
   as its first argument:
   - the browser harnesses for the screens you touched:
     `node frontend/tests/<screen>_assert.mjs http://127.0.0.1:3148`
   - the design gate on any UI change:
     `node frontend/tests/craft_gate_assert.mjs http://127.0.0.1:3148`
   Stop with `HARNESS_PORT=3148 bash scripts/start-harness.sh stop`.
   A shared component, a `--ct-` token or the game shell: run them all with
   `bash scripts/start-harness.sh all` (`SKIP_BUILD=1` reuses the build).

After `git rebase origin/competition`, if it pulled anything in, run step 3 again. After the
push, check CI with `gh run list --branch competition`. A first attempt that fails only on
`next/font/google` gets one re-run; any other failure is real.

## 4. State that must stick

A user-facing state rule (shows once a day, streaks, a submit that must not double)
also needs `/ship-check`: a regression test for the repeat case and a check on the
running app.

## 5. Report

One line per check, with the real result: the command and its count (`pytest: <n>
passed`, `<screen>_assert: <n>/<n>`). Never "should pass". Read the exit status of the
command itself: a gate piped into `head` or `tail` reports the pipe's status, not the
gate's. Anything red: stop, show the failing output, and fix it or say so. Never commit,
push or open a pull request red.
