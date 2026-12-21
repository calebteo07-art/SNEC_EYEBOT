# Backlog

Ranked, top first. Every item names the check that proves it's done. Mark an item
`blocked: <why>` instead of deleting it; move finished items to the journal.

1. **Baseline numbers.** Record where things stand so later runs can show they moved:
   First Load JS per route from `next build`, the pytest count, the browser harness
   count, and the League opening fps at 4x slowdown. Put them in the journal.
   Check: a journal entry with every number taken from a command's output.
2. **Self-host the fonts.** Move `next/font/google` in `frontend/src/app/layout.tsx` to
   `next/font/local` with the same CSS variables, so CI can't fail on Google Fonts.
   Check: `npm run build` and `npm run build:safe` both pass, the font fallback test
   passes, and before/after screenshots match.
3. **One consent read on `/api/leaderboard`.** `tools/api/routers/student.py` calls
   `get_active_leaderboard_profiles()` and `get_all_consent()` separately. Hand the
   consent rows in, the way the League result already does.
   Check: a pytest that counts consent reads fails first, then passes. Response unchanged.
4. **Staff-console leftovers.** `deltaPct` in
   `frontend/src/aurora/components/admin/masteryView.ts` and the `.console-dark` rules in
   `frontend/src/aurora/aurora.css`.
   Check: grep shows no users; typecheck, logic, build and harnesses green.
5. **Accessibility audit of the main screens** (home, tutor, flashcards, patients,
   League). Use Playwright's accessibility snapshot in the harness setup: missing names,
   focus order, contrast against the `--ct-` tokens. Add the findings here, ranked.
   Check: findings listed with the screen and the element.
