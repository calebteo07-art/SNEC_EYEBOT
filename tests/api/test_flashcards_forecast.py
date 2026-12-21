"""GET /api/flashcards/forecast: what the caller is about to forget.

The caller is the JWT's subject and nobody else. The forecast needs no flag: a
card scheduled by SM-2 is read through the same conversion the scheduler uses.
A failed read is an error, never an empty forecast that reads as "all is well".
"""
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.server import app
from tools.flashcards import fsrs

C1 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0001"
C2 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0002"
C3 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0003"


async def _get(headers=None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        return await ac.get("/api/flashcards/forecast", headers=headers or {})


def _ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


@pytest.fixture
def wired(monkeypatch):
    from tools.api.routers import student as mod

    class Wired:
        rows: list = []
        fronts: dict = {}
        state_reads: list = []
        front_reads: list = []
        states_fail = False
        complete = True
        fronts_fail = False

    w = Wired()
    w.rows, w.fronts, w.state_reads, w.front_reads = [], {}, [], []

    async def _states(student_id):
        w.state_reads.append(student_id)
        if w.states_fail:
            raise ConnectionError("supabase is down")
        return w.rows, w.complete

    async def _fronts(student_id, card_ids):
        w.front_reads.append((student_id, list(card_ids)))
        if w.fronts_fail:
            raise ConnectionError("supabase is down")
        return {cid: w.fronts[cid] for cid in card_ids if cid in w.fronts}

    monkeypatch.setattr(mod, "get_review_states", _states)
    monkeypatch.setattr(mod, "get_card_fronts", _fronts)
    return w


@pytest.mark.asyncio
async def test_it_needs_a_signed_in_caller(wired):
    assert (await _get()).status_code == 401
    assert wired.state_reads == []


@pytest.mark.asyncio
async def test_the_caller_is_the_token_and_nothing_else(wired):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        r = await ac.get("/api/flashcards/forecast?student_id=someone-else",
                         headers=auth_headers(role="OA", sub="stud-me"))
    assert r.status_code == 200
    assert wired.state_reads == ["stud-me"]


@pytest.mark.asyncio
async def test_nothing_reviewed_yet(wired):
    r = await _get(auth_headers(sub="stud-new"))
    assert r.status_code == 200
    assert r.json() == {"reviewed": 0, "estimated": 0, "complete": True, "recall_now": None,
                        "slipping": 0, "days": [], "topics": [], "next": []}
    assert wired.front_reads == []  # nothing to name, so nothing to ask for


@pytest.mark.asyncio
async def test_a_forecast_with_labels_and_fronts(wired, monkeypatch):
    monkeypatch.delenv("FLASHCARD_SCHEDULER", raising=False)  # works under the default
    wired.rows = [
        {"card_id": C1, "topic_tag": "pharmacology", "interval_days": 6, "easiness": 2.5,
         "repetitions": 2, "last_reviewed": _ago(12)},
        {"card_id": C2, "topic_tag": "pharmacology", "interval_days": 6, "easiness": 2.5,
         "repetitions": 2, "last_reviewed": _ago(0)},
        {"card_id": C3, "topic_tag": "ocular_emergencies", "interval_days": 1, "easiness": 2.5,
         "repetitions": 0, "last_reviewed": _ago(9)},
    ]
    wired.fronts = {C1: "Which drop dilates the pupil?", C3: "First step for a chemical splash?"}
    r = await _get(auth_headers(role="OA", sub="stud-me"))
    assert r.status_code == 200
    got = r.json()

    assert got["reviewed"] == 3 and got["slipping"] == 2
    assert got["estimated"] == 3 and got["complete"] is True  # all three are SM-2 rows
    assert 0 < got["recall_now"] < 1
    assert len(got["days"]) == 8 and got["days"][0]["recall"] == got["recall_now"]

    assert [(t["topic_tag"], t["label"]) for t in got["topics"]] == [
        ("ocular_emergencies", "Ocular Emergencies"), ("pharmacology", "Ocular Pharmacology")]

    assert [c["card_id"] for c in got["next"]] == [C3, C1, C2]
    assert [c["front"] for c in got["next"]] == [
        "First step for a chemical splash?", "Which drop dilates the pupil?", None]
    assert got["next"][0]["label"] == "Ocular Emergencies"
    stability = fsrs.state_from_sm2(2.5, 6).stability
    assert got["next"][1]["recall_now"] == pytest.approx(fsrs.retrievability(12, stability), abs=1e-3)
    assert wired.front_reads == [("stud-me", [C3, C1, C2])]


@pytest.mark.asyncio
async def test_a_failed_read_is_an_error_not_an_empty_forecast(wired):
    wired.states_fail = True
    r = await _get(auth_headers(sub="stud-me"))
    assert r.status_code == 503


@pytest.mark.asyncio
async def test_missing_fronts_cost_only_the_fronts(wired):
    wired.rows = [{"card_id": C1, "topic_tag": "pharmacology", "interval_days": 6,
                   "easiness": 2.5, "repetitions": 2, "last_reviewed": _ago(3)}]
    wired.fronts_fail = True
    r = await _get(auth_headers(sub="stud-me"))
    assert r.status_code == 200
    assert r.json()["next"][0]["front"] is None and r.json()["reviewed"] == 1


@pytest.mark.asyncio
async def test_a_read_that_stopped_short_says_so(wired):
    wired.complete = False
    assert (await _get(auth_headers(sub="stud-me"))).json()["complete"] is False


@pytest.mark.asyncio
async def test_rows_a_database_should_not_hold_never_fail_the_response(wired):
    good = {"card_id": C1, "topic_tag": "pharmacology", "interval_days": 6, "easiness": 2.5,
            "repetitions": 2, "last_reviewed": _ago(3)}
    wired.rows = [
        good, None, "row", {},
        {**good, "card_id": C2, "topic_tag": 7, "easiness": float("nan"), "stability": float("inf")},
        {**good, "card_id": C3, "interval_days": 10**12, "last_reviewed": "0001-01-01T00:00:00"},
        {**good, "card_id": "x", "interval_days": -4},
        {**good, "card_id": "y", "last_reviewed": "9999-12-31T23:59:59+00:00", "stability": -1},
    ]
    r = await _get(auth_headers(sub="stud-me"))
    assert r.status_code == 200
    got = r.json()
    assert got["reviewed"] == 4
    assert all(0 <= c["recall_now"] <= 1 for c in got["next"])
    assert all(0 <= d["recall"] <= 1 for d in got["days"])


@pytest.mark.asyncio
async def test_it_is_rate_limited_per_caller(wired):
    codes = [(await _get(auth_headers(sub="stud-busy"))).status_code for _ in range(31)]
    assert codes[:30] == [200] * 30 and codes[30] == 429
    assert (await _get(auth_headers(sub="stud-other"))).status_code == 200
