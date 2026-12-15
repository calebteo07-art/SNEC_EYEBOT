<!-- Pull requests go into `competition`, never `main` (main deploys to production).
     Rules: AGENTS.md. Quick start and gates: CONTRIBUTING.md. Lanes: docs/competition/roadmap.md. -->

## What and why

<!-- One or two sentences. Which lane in docs/competition/roadmap.md? -->

Lane:

## How I checked it

<!-- What you ran and what you saw. Screenshots for any UI change (phone and laptop). -->

## Gates (all green, run after rebasing onto `competition`)

- [ ] Base branch is `competition`, rebased onto its newest commit
- [ ] `python -m pytest -q`
- [ ] `cd frontend && npm ci --ignore-scripts && npm run typecheck`
- [ ] `npm run test:logic`
- [ ] `node tests/_impeccable.mjs detect`
- [ ] Browser harnesses for the screens I touched, plus `craft_gate_assert.mjs`, against a served build
- [ ] A test that failed before this change and passes now (feature or bug fix)

## Rules

- [ ] No live AI or other paid call on the maintainer's keys; everything runs keyless
- [ ] No secrets, `.env`, `data.sql`, database dump or student data in the diff
- [ ] Nothing in `workflows/`; `package-lock.json` changed only if I changed a dependency
- [ ] UI change: the screen's lock in `docs/design-locks.md` is followed, or the criterion I'm changing is named here
- [ ] Shared registry files (`screens.ts`, `Scene.tsx`, `styles/index.css`, the craft gate lists, `design-locks.md`, `server.py`): one small entry each, nothing reordered
- [ ] Database change: a new file in `tools/db/migrations/`, not applied
