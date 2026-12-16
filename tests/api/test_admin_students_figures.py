"""GET /api/admin/students carries each student's station score and recall (my call,
2026-12-16), the same two figures their folder's "Their level" shows:

- station_score: the mean of their best current-scale score per station
  (cohort_analytics.osce_by_student), with stations_scored, the stations behind it;
- recall: their whole-bank flashcard accuracy, 0-100 (flashcard_by_student), with
  recall_answers, the answers behind it.

They come from the shared cohort read (cohort_reads), so the list costs no extra scan. The
figures decorate the roster, they are not the roster: a failed or slow read leaves them null
and the list still renders. A count is null only when its read failed, and 0 when the read
worked and the student has nothing yet, so the page can tell "couldn't read" from "none".
"""
import asyncio
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token
from tools.supervisor.cohort_reads import CohortReads
from tools.supervisor.osce_analysis import GRADE_SCALE_CURRENT

client = TestClient(app)


def _case(sid, case_id, score, passed=True):
    return {"student_id": sid, "case_id": case_id, "score_100": score, "passed": passed,
            "safe": True, "grade_scale": GRADE_SCALE_CURRENT}


CASES = [
    _case("S1", "C001", 60, passed=False),
    _case("S1", "C001", 80),          # a retake: the best attempt counts
    _case("S1", "C002", 70),
    _case("S3", "C001", 50, passed=False),
]
CARDS = (
    [{"student_id": "S1", "correct": True}] * 3 + [{"student_id": "S1", "correct": False}]
    + [{"student_id": "S2", "correct": False}] * 2
)


def _reads(flashcard_ok=True):
    return CohortReads(profiles=[], staff_excluded=0, case_rows=list(CASES),
                       card_rows=list(CARDS) if flashcard_ok else [], flashcard_ok=flashcard_ok)


@pytest.fixture(autouse=True)
def roster():
    """Three signed-in students on the roster; the cohort read is patched per test."""
    profiles = [{"student_id": s, "role": "OA", "session_count": 1, "streak": 0,
                 "last_active": ""} for s in ("S1", "S2", "S3")]
    consent = [{"student_id": s, "email": f"{s.lower()}@test.com", "student_name": f"Student {s}"}
               for s in ("S1", "S2", "S3")]
    approved = [{"email": f"{s.lower()}@test.com"} for s in ("S1", "S2", "S3")]
    with patch("tools.shared.db.get_all_profiles", new=AsyncMock(return_value=profiles)), \
         patch("tools.shared.db.get_all_consent", new=AsyncMock(return_value=consent)), \
         patch("tools.shared.db.get_all_approved", new=AsyncMock(return_value=approved)):
        yield


def _get(reads, role="trainer"):
    with patch("tools.api.routers.admin.get_cohort_reads", new=reads):
        r = client.get("/api/admin/students",
                       cookies={"eyebot_token": create_access_token(f"figs_{role}", role, "")})
    assert r.status_code == 200, r.text
    return {s["student_id"]: s for s in r.json()["students"]}


def _figs(row):
    return (row["station_score"], row["stations_scored"], row["recall"], row["recall_answers"])


def test_each_student_carries_station_score_and_recall_with_their_counts():
    rows = _get(AsyncMock(return_value=_reads()))
    assert _figs(rows["S1"]) == (75.0, 2, 75.0, 4)    # best of C001 (80) and C002 (70)
    assert _figs(rows["S2"]) == (None, 0, 0.0, 2)      # no station yet; recall of 0 is real
    assert _figs(rows["S3"]) == (50.0, 1, None, 0)     # no answers yet


def test_admins_get_the_same_figures():
    rows = _get(AsyncMock(return_value=_reads()), role="admin")
    assert _figs(rows["S1"]) == (75.0, 2, 75.0, 4)


def test_an_unreadable_flashcard_table_nulls_recall_only():
    rows = _get(AsyncMock(return_value=_reads(flashcard_ok=False)))
    assert _figs(rows["S1"]) == (75.0, 2, None, None)
    assert _figs(rows["S2"]) == (None, 0, None, None)


def test_a_failed_cohort_read_leaves_the_roster_and_nulls_every_figure():
    rows = _get(AsyncMock(side_effect=RuntimeError("supabase down")))
    assert set(rows) == {"S1", "S2", "S3"}
    for row in rows.values():
        assert _figs(row) == (None, None, None, None)
        assert row["full_name"].startswith("Student ")


def test_a_slow_cohort_read_times_out_and_the_roster_still_renders():
    async def slow():
        await asyncio.sleep(5)
        return _reads()
    with patch("tools.api.routers.admin._FIGURES_TIMEOUT_S", 0.05):
        rows = _get(slow)
    assert set(rows) == {"S1", "S2", "S3"}
    assert all(_figs(row) == (None, None, None, None) for row in rows.values())


def test_the_scoring_runs_off_the_event_loop():
    calls = []
    real = asyncio.to_thread

    async def spy(fn, *a, **kw):
        calls.append(getattr(fn, "__name__", repr(fn)))
        return await real(fn, *a, **kw)
    with patch("tools.api.routers.admin.asyncio.to_thread", new=spy):
        _get(AsyncMock(return_value=_reads()))
    assert "_roster_figures" in calls, calls
