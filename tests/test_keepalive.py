"""Guards on the keep-alive ping in .github/workflows/keep-alive.yml.

Every 10 minutes it GETs `/health/ready`, which beats Render's idle spin-down AND gives
the free Supabase project database activity. On 2026-12-11 the idle database stopped
answering (HTTP 526 on every endpoint): the cron that render.yaml declared had never been
created on Render, and when it had been planned it pinged `/health`, which does no I/O.
Lock in what makes the ping work, so a future edit can't quietly undo it.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github" / "workflows" / "keep-alive.yml"


def _lines() -> list[str]:
    """The workflow without its comments, which quote the command they explain."""
    text = WORKFLOW.read_text(encoding="utf-8")
    return [ln for ln in text.splitlines() if not ln.strip().startswith("#")]


def _curl() -> str:
    """The ping command: the folded `run:` block, joined into one line."""
    lines = _lines()
    start = next(i for i, ln in enumerate(lines) if ln.strip().startswith("run:"))
    indent = len(lines[start]) - len(lines[start].lstrip())
    body = []
    for ln in lines[start + 1:]:
        if ln.strip() and len(ln) - len(ln.lstrip()) <= indent:
            break
        body.append(ln.strip())
    cmd = " ".join(b for b in body if b)
    assert cmd.startswith("curl "), cmd
    return cmd


def test_keepalive_runs_on_a_schedule():
    assert any(ln.strip().startswith("- cron:") for ln in _lines())


def test_keepalive_ping_touches_the_database():
    # /health does no I/O, so pinging it kept Render awake while the database idled.
    assert _curl().endswith("/health/ready"), _curl()


def test_keepalive_fails_loudly_and_cannot_hang():
    flags = _curl().split()
    # --fail turns readiness's 503 (database down) into a failed run, which GitHub emails.
    assert "--fail" in flags and "--max-time" in flags
    assert any(ln.strip().startswith("timeout-minutes:") for ln in _lines())


def test_render_yaml_declares_no_cron_that_does_not_exist():
    # render.yaml is meant to MATCH the live service; Render never ran its cron.
    assert "type: cron" not in (ROOT / "render.yaml").read_text(encoding="utf-8")
