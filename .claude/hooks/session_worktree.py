"""SessionStart hook: put every session in its own git worktree.

Why: this repo is worked by SEVERAL concurrent Claude sessions. When they all
edit the shared main checkout they share one index, one `.next`, one working
tree and one local `main` — so commits swallow each other's WIP, builds wipe
each other's chunks, and a plain `git push` ships another session's unpushed,
unverified commits to prod. (Full incident log: the
`project_concurrent_sessions_isolated_ship` memory.)

CLAUDE.md carries the same rule, but a session-start directive is much harder
to skim past than one line in a long file — and EnterWorktree is explicitly
gated on "the user or project instructions told me to", so this is the trigger.

Contract: reads hook JSON on stdin (cwd, source); prints one JSON object with
hookSpecificOutput.additionalContext. ALWAYS exits 0 — a nudge hook must never
wedge a session (same fail-open rule as bash_guard.py / session_snapshot.py).
"""
import json
import os
import sys

WORKTREE_MARKER = os.path.join(".claude", "worktrees")
# Only the `competition` branch (the redesign) carries its roadmap; `main` is the live app.
COMPETITION_MARKER = os.path.join("docs", "competition", "roadmap.md")
# Only the `solo` branch, which Claude builds alone in its own clone, carries a charter.
SOLO_MARKER = os.path.join("solo", "CHARTER.md")

ENTER = """\
WORKTREE-PER-SESSION — standing user policy (2026-08-05).

You are in the SHARED main checkout, which other Claude sessions are editing
right now. Its local `main` carries their unpushed commits and its working tree
carries their WIP files — committing or pushing from here ships their work.

**Before your first Edit/Write, call EnterWorktree.** It branches from
origin/main (worktree.baseRef=fresh), so you start clean and stay clean.
Read-only questions, reviews and searches need no worktree.

Working on the competition redesign? After EnterWorktree, base it on that branch
with `git switch -c <short-name> origin/competition`: redesign work ships to
`competition`, never to `main`.

Frontend gates need node_modules, which a fresh worktree lacks — see the
"Worktree per session" block in CLAUDE.md for the junction/npm ci recipe.\
"""

SHIP = """\
WORKTREE-PER-SESSION — this session is already isolated in its own worktree.

Ship a completed task straight to `main` (gates green first — `main` auto-deploys):
  git add <only this task's files>   &&  git commit
  git fetch origin main
  git rebase origin/main    # if this pulls anything in, RE-RUN the gates
  git push origin HEAD:main # fast-forward; carries only your commits
Re-fetch immediately before the push: origin/main has moved twice inside one
verify cycle before. Stay in the worktree afterwards — it is good for the whole
session, and exiting drops the node_modules you set up. Cleanup is the keep/remove
prompt at session exit; only call ExitWorktree if the user asks.\
"""

SHIP_COMPETITION = """\
WORKTREE-PER-SESSION — this session is already isolated in its own worktree, and the
worktree is on the `competition` redesign.

Ship a completed task to `competition`, NEVER to `main` (`main` is the live app and
auto-deploys; it only gets live-app fixes from a worktree based on origin/main):
  git add <only this task's files>   &&  git commit
  git fetch origin competition
  git rebase origin/competition    # if this pulls anything in, RE-RUN the gates
  git push origin HEAD:competition # fast-forward; carries only your commits
Then check `gh run list --branch competition` (a cancelled run is not a pass).
Re-fetch immediately before the push: other sessions push to `competition` too.
Stay in the worktree afterwards — it is good for the whole session, and exiting
drops the node_modules you set up. Only call ExitWorktree if the user asks.\
"""

SHIP_SOLO = """\
SOLO — this is the `solo` branch, which Claude builds alone. Read solo/CHARTER.md
first; it overrides everything else. No worktree is needed here.

Ship a finished item to `solo` only, gates green first (/verify):
  git add <only this item's files>   &&  git commit
  git fetch origin solo && git rebase origin/solo   # runs can overlap
  git push origin HEAD:solo
Then watch `gh run list --branch solo --limit 1` (a cancelled run is not a pass).
Never write to `main` or `competition`: solo/pre-push, installed first, refuses them.
Keyless always: no .env, no API keys, no paid calls.\
"""


def checkout_root(cwd):
    """The worktree's top folder (the one holding `.git`), or cwd if none is found."""
    d = os.path.abspath(cwd)
    while True:
        if os.path.exists(os.path.join(d, ".git")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            return os.path.abspath(cwd)
        d = parent


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception:
        payload = {}
    cwd = payload.get("cwd") or os.getcwd()
    in_worktree = WORKTREE_MARKER in os.path.normpath(cwd)
    if os.path.isfile(os.path.join(checkout_root(cwd), SOLO_MARKER)):
        context = SHIP_SOLO
    elif not in_worktree:
        context = ENTER
    elif os.path.isfile(os.path.join(checkout_root(cwd), COMPETITION_MARKER)):
        context = SHIP_COMPETITION
    else:
        context = SHIP
    print(json.dumps({
        "suppressOutput": True,
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": context,
        },
    }))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
