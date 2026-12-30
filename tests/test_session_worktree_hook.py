"""The SessionStart hook names the branch a worktree ships to.

`main` is the live app and auto-deploys; `competition` is the redesign. A worktree
on `competition` must be told to push there, never to `main`. So must a checkout of
`i-and-i`, the open house copy of the live app.
"""
import json
import pathlib
import subprocess
import sys

HOOK = pathlib.Path(__file__).resolve().parents[1] / ".claude" / "hooks" / "session_worktree.py"


def _context(cwd):
    out = subprocess.run(
        [sys.executable, str(HOOK)],
        input=json.dumps({"cwd": str(cwd), "source": "startup"}),
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(out)["hookSpecificOutput"]["additionalContext"]


def _worktree(tmp_path, competition):
    root = tmp_path / ".claude" / "worktrees" / "wt"
    (root / "frontend").mkdir(parents=True)
    (root / ".git").write_text("gitdir: elsewhere\n")
    if competition:
        (root / "docs" / "competition").mkdir(parents=True)
        (root / "docs" / "competition" / "roadmap.md").write_text("# roadmap\n")
    return root


def test_main_worktree_ships_to_main(tmp_path):
    ctx = _context(_worktree(tmp_path, competition=False))
    assert "git push origin HEAD:main" in ctx
    assert "HEAD:competition" not in ctx


def test_competition_worktree_ships_to_competition(tmp_path):
    ctx = _context(_worktree(tmp_path, competition=True))
    assert "git push origin HEAD:competition" in ctx
    assert "HEAD:main" not in ctx


def test_competition_detected_from_a_subfolder(tmp_path):
    ctx = _context(_worktree(tmp_path, competition=True) / "frontend")
    assert "git push origin HEAD:competition" in ctx


def test_shared_checkout_points_redesign_work_at_competition(tmp_path):
    ctx = _context(tmp_path)
    assert "EnterWorktree" in ctx
    assert "origin/competition" in ctx


def _i_and_i(root):
    (root / "docs").mkdir(parents=True, exist_ok=True)
    (root / "docs" / "i-and-i.md").write_text("# I&I\n")
    return root


def test_i_and_i_ships_to_i_and_i_from_its_own_clone(tmp_path):
    (tmp_path / ".git").mkdir()
    ctx = _context(_i_and_i(tmp_path))
    assert "git push origin HEAD:i-and-i" in ctx
    assert "HEAD:main" not in ctx
    assert "EnterWorktree" not in ctx


def test_i_and_i_ships_to_i_and_i_from_a_worktree(tmp_path):
    ctx = _context(_i_and_i(_worktree(tmp_path, competition=False)) / "frontend")
    assert "git push origin HEAD:i-and-i" in ctx
    assert "HEAD:main" not in ctx


def test_this_branch_is_i_and_i():
    """The page that marks the branch is really here, so the rule above applies to it."""
    assert "git push origin HEAD:i-and-i" in _context(HOOK.parents[2])
