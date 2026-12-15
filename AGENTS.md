# EyeBot: rules for contributors and their coding agents

I'm Caleb, EyeBot's maintainer. This file is for **anyone who is not me** and for any coding
agent (Claude Code, Codex, Cursor or another) working for them. `CLAUDE.md` holds my own rules
for my own sessions. Where the two disagree, **this file wins for you**: in particular,
`CLAUDE.md` tells an agent to push finished work straight to `main`. You must never do that.

Read this file in full before your first edit. The human quick start is `CONTRIBUTING.md`;
the work to pick up is in `docs/competition/roadmap.md`.

## Why the rules are strict

EyeBot is a production app used by real students at the Singapore National Eye Centre.
Two apps live in this one repository:

| Branch | What it is | Who changes it |
|---|---|---|
| `main` | The live app. Every push deploys to production on Render. | Me only. |
| `competition` | The redesign and every competition feature. Long-lived. | Everyone, through pull requests. |

A push to `main`, or a merged pull request into `main`, ships to real students within minutes.

## Git: the only workflow

1. Start from `competition`. In a fork, add my repo as `upstream`
   (`git remote add upstream https://github.com/calebteo07-art/SNEC_EYEBOT.git`), because a
   fork copies only `main` by default (as a collaborator, read `upstream` as `origin`). Then
   `git fetch upstream` and `git switch -c <you>/<lane>-<short-name> upstream/competition`.
2. Work on that branch. Commit small and often.
3. Before opening the pull request, rebase onto the newest `competition` and re-run the gates
   below: `git fetch upstream && git rebase upstream/competition`.
4. Push the branch to your fork (or, as a collaborator, to your own branch name) and open the
   pull request **into `competition`**:
   `gh pr create --repo calebteo07-art/SNEC_EYEBOT --base competition`. Fill in the
   template's checklist. I review and merge.

Never:
- push to `main`, open a pull request into `main`, or change `main` in any way;
- force-push `competition`, or push to it directly (only I merge into it);
- rewrite history that is already on `competition`;
- edit `.github/workflows/`, `render.yaml`, `Dockerfile` or `scripts/start-prod.sh` unless
  your lane says so (these deploy and gate the app);
- create or overwrite anything in `workflows/` (Markdown procedures and the Tutor's
  knowledge base; I change these myself). `.github/workflows/` is a different folder.

## Everything runs keyless

You never need my secrets, my Gemini key or the live database, and you must not ask
for them or go looking for them.

- **Backend tests** run with no `.env`. `tests/conftest.py` blocks every real Gemini call and
  every real Supabase call for every test, even on a machine that has keys.
- **Frontend harnesses** build the real app and drive it in Chromium with every `/api` call
  mocked in the harness (`frontend/tests/_mocks.mjs`). No backend runs, nothing reaches a model.
- **The backend in `MOCK_MODE`**: with no `GEMINI_API_KEY`, `tools/shared/gemini_client.py`
  returns canned text instead of calling Gemini.
- **What does not work keyless:** signing in to a locally running app. Accounts live in
  Supabase, so `uvicorn` + `next dev` give you the login page and nothing behind it. To see a
  screen, run its browser harness (see `CONTRIBUTING.md`); to try a backend change, write a
  test with the database functions stubbed, as the existing tests do.

### Money and keys

- **No live AI call on my keys, ever.** No Gemini text, image or video call, no cloud
  speech service, no paid API of any kind on my accounts. If your lane needs a paid call to
  be designed or measured, write it behind a mock first and ask me in the pull request; I
  decide and run it.
- Your own keys on your own accounts are your business, but code must still read every key
  from the environment, run without it, and fall back to the mock.
- Never commit `.env`, `credentials.json`, `token.json`, any key, token or password, a
  `data.sql` or any database dump, or a student's name, email or record. The repo is public.
  If you commit one by accident, tell me at once: deleting it in a later commit does not
  remove it from history.

## Gates before every pull request

Run these from the repo root on your branch, after rebasing onto `competition`. All must pass.
CI runs the same set on your pull request (forks included) and I will not merge red.

```bash
python -m pytest -q                         # backend, Python 3.12, no .env needed
cd frontend
npm ci --ignore-scripts                     # never `npm install`: it rewrites package-lock.json
npm run typecheck
npm run test:logic                          # every pure-logic harness
node tests/_impeccable.mjs detect           # design slop detector on the redesigned files
cd ..
HARNESS_PORT=3148 bash scripts/start-harness.sh all   # build + every browser harness (slow)
```

The full browser sweep takes a long time on a laptop. At minimum run the harnesses for the
screens you touched plus `craft_gate_assert.mjs` against a served build, passing the
server's address as the first argument (`node frontend/tests/<harness>.mjs
http://127.0.0.1:3148`; see `CONTRIBUTING.md`), and let CI run the whole sweep. A new feature or bug fix comes with a test
that failed before your change. Never run `next start`; the harness script serves the build.

## UI work goes through a design lock

The redesign has a written design system and a lock per screen in `docs/design-locks.md`.
The foundation lock ("Crafted toy", Phase 0) and its "Full arcade" amendment govern every
redesigned screen.

- Before building or restyling a screen, read its lock. To change a locked screen, name the
  acceptance criterion you are changing in the pull request. To redesign a screen that has
  not migrated yet, write its new lock first (job, one primary action, what is kept, what
  changes, acceptance criteria) and get my yes on the lock before code.
- Which screens are open is in `docs/competition/roadmap.md`. The wave 1 screens
  (Flashcards, Patients, Check-in) are mine right now: do not code them. A wave 2 or 3
  screen starts as a pull request with a mock and its lock marked PROPOSED, no product code.
  The new screen must look unlike its old version on `main` and unlike every other new
  screen, and the mock shows both.
- A migrated screen must pass the craft gate: add its route to `CRAFT_ROUTES` in
  `frontend/tests/craft_gate_assert.mjs` and its files to `frontend/tests/_craft_sources.mjs`.
  The gate checks contrast, text size, wrapped labels, overflow, focus rings, tap targets,
  frame rate under CPU throttle, fonts and console errors on phone, tablet and laptop.
- Iris (`frontend/public/brand/iris.png` and her sprite tiles) is never redrawn, recoloured
  or vectorised. No new generated image without my approval of the listed batch.

## Shared files: one small line each

Several lanes must touch the same registry files. Keep each change to the line or entry your
lane needs, never reformat or reorder them, and rebase right before the pull request:

- `frontend/src/components/game/screens.ts` (a route joins the game shell)
- `frontend/src/components/game/Scene.tsx` (a new scene name)
- `frontend/src/styles/index.css` (one `@import` for a screen's stylesheet)
- `frontend/tests/craft_gate_assert.mjs` (`CRAFT_ROUTES` / `CRAFT_STATES` entries)
- `frontend/tests/_craft_sources.mjs` (`CRAFT_SOURCES` entries)
- `docs/design-locks.md` (your screen's own section only)
- `tools/api/server.py` (registering a new router)

## Code rules that bite

- Python 3.12, FastAPI, async. Never block the event loop: wrap blocking calls (Gemini,
  bcrypt, the sync Supabase client) in `asyncio.to_thread` with a timeout.
- Identity comes from the JWT (`current_user["sub"]`), never from the request body.
- New endpoints use the shared rate `limiter` in `tools/api/shared.py`.
- No shared in-process state: anything shared between workers lives in Redis or Supabase.
- A database change is a new numbered file in `tools/db/migrations/`, written for Postgres
  and never applied by you. I apply it to the live database.
- Frontend: phone layouts key on `(pointer: coarse)`, never on width alone. Bump
  `PERSIST_SCHEMA_VERSION` when a persisted query's shape changes.
- Match the surrounding style. Change only what your task needs.

Architecture: `docs/ARCHITECTURE.md`. Security model: `docs/SECURITY.md`.

## Writing

Commit messages describe the change in plain words (`feat(flashcards): ...`,
`fix(tutor): ...`). Do not mention the agent, the session or the prompt that produced it.
Keep comments and docs factual and plain.
