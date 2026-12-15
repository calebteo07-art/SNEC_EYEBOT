# Contributing to EyeBot

Thanks for helping. This is the quick start for my competition teammates: from nothing to
every gate green on your own machine, with **no keys, no `.env` and no database**. The rules
(for you and for your coding agent) are in `AGENTS.md`; read them first. The work to pick up
is in `docs/competition/roadmap.md`.

The short version: branch from `competition`, open a pull request into `competition`, never
touch `main` (it deploys to production).

## What you need

- **Git**, and on Windows **Git for Windows** (its Git Bash runs the harness script)
- **Python 3.12** (production and CI run 3.12)
- **Node 24** and npm
- The **GitHub CLI** (`gh`) is handy for pull requests, not required

## 1. Get the code on the `competition` branch

Fork `calebteo07-art/SNEC_EYEBOT` on GitHub, then:

```bash
git clone https://github.com/<your-username>/SNEC_EYEBOT.git
cd SNEC_EYEBOT
git remote add upstream https://github.com/calebteo07-art/SNEC_EYEBOT.git
git fetch upstream
git switch -c <you>/<lane>-<short-name> upstream/competition
```

A fork copies only `main` unless you untick "Copy the main branch only", which is why you
branch from `upstream/competition`. If I added you as a collaborator instead, clone my repo
and use `origin` wherever this file says `upstream`.

## 2. Backend: install and test

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt -r requirements-dev.txt
python -m pytest -q
```

No `.env` is needed. `tests/conftest.py` blocks every real Gemini and Supabase call for
every test, so the suite costs nothing even on a machine that has keys.

## 3. Frontend: install, typecheck, logic harnesses

```bash
cd frontend
npm ci --ignore-scripts
npm run typecheck
npm run test:logic
node tests/_impeccable.mjs detect
npx playwright install chromium
cd ..
```

- **`npm ci`, never `npm install`.** `npm install` rewrites `package-lock.json` for your own
  platform and breaks the Linux build. Change a dependency only if your lane needs it, and
  say so in the pull request.
- `--ignore-scripts` matches CI: no package's install script runs on your machine.
- `test:logic` runs every pure-logic harness in `frontend/tests/` (Node, no browser).
- `_impeccable.mjs detect` is the design slop detector on the redesigned source files.

## 4. Browser harnesses: see the real app with the API mocked

The browser harnesses build the production app, serve it, and drive it in Chromium with
every `/api` call answered by a mock in the harness. This is how you look at a screen
without a backend or an account. Run from the repo root (Git Bash on Windows):

```bash
HARNESS_PORT=3148 bash scripts/start-harness.sh serve                     # build and serve
node frontend/tests/tutor_assert.mjs http://127.0.0.1:3148                # one harness
node frontend/tests/craft_gate_assert.mjs http://127.0.0.1:3148           # the design gate
HARNESS_PORT=3148 bash scripts/start-harness.sh stop                      # stop the server
```

- Always pass the server's address to a harness as its first argument. Some harnesses also
  read `HARNESS_PORT`, but not all of them do: without the address, the craft gate tries
  port 3000.
- `bash scripts/start-harness.sh all` builds and runs every browser harness, the same sweep
  CI runs. It is slow on a laptop and stops at the first failure. Add `SKIP_BUILD=1` to
  reuse the last build. Stop the server before you rebuild.
- Pick any free port; 3000 may already be your dev server.
- Never run `next start`; the script serves the standalone build the way production does.

## What works keyless, and what does not

Checked on 2026-12-15 from a fresh clone of `competition` with no `.env` and no key in the
environment (Windows 11, Node 24.13; Python 3.14, since that machine has no 3.12; CI covers
3.12).

| Step | Keyless? | What happened |
|---|---|---|
| `pip install -r requirements.txt -r requirements-dev.txt` | Yes | about 4 minutes |
| `python -m pytest -q` | Yes | 2591 passed in under 3 minutes |
| `npm ci --ignore-scripts` | Yes | about 30 seconds |
| `npm run typecheck` | Yes | clean |
| `npm run test:logic` | Yes | 49/49 logic harnesses passed |
| `node tests/_impeccable.mjs detect` | Yes | clean |
| `npx playwright install chromium` | Yes | downloads Chromium the first time (a few hundred MB) |
| `start-harness.sh serve` (production build + serve) | Yes | built and served in under a minute on that machine |
| `tutor_assert.mjs` against the served build | Yes | every check passed |
| `craft_gate_assert.mjs` against the served build | Yes | all checks passed, with the address passed as the first argument |
| `uvicorn tools.api.server:app` | Yes | starts; `/health` reports `mock_mode: true` |
| Signing in (`POST /api/auth/login`) | **No** | 500: Supabase settings are missing |

**What does not work keyless:**

- **Signing in to a locally run app.** Accounts live in Supabase. `uvicorn
  tools.api.server:app --port 8000` starts in `MOCK_MODE`, but every login request fails
  with a 500 that asks for the Supabase settings, so nothing behind the login page is
  reachable through `npm run dev` either (not run in the check above). Use the
  browser harnesses to see a screen. `docs/DEVELOPING.md` describes running against your own Supabase project; I have
  not checked that an empty project can be set up from `tools/db/migrations/`, so treat it
  as untested, and never point anything at the live database.
- **Real AI answers.** With no `GEMINI_API_KEY` the backend runs in `MOCK_MODE` and returns
  canned text for the Tutor, the patients and marking. That is enough to build and test
  everything; real model runs are mine to make (see `AGENTS.md`).

## 5. Open the pull request

```bash
git fetch upstream
git rebase upstream/competition      # then re-run the gates above
git push -u origin HEAD
gh pr create --repo calebteo07-art/SNEC_EYEBOT --base competition
```

The template lists the gates; tick what you ran. CI runs the full set on your pull request,
forks included, with no secrets. I review and merge into `competition`.
