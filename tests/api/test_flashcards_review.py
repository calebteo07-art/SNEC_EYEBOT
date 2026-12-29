"""The review round and the count that offers it."""
from datetime import timedelta

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.routers import student as mod
from tools.api.server import app
from tools.flashcards.static_cards import get_all_cards
from tools.shared.clock import app_today

BANK = [c["stem"] for c in get_all_cards("OA")]


def _due(cid, stem, *, days_ago=1, interval=1, reps=1, answered=True):
    day = app_today() - timedelta(days=days_ago)
    return {"card_id": cid, "front": stem, "back": "", "topic_tag": "glaucoma", "repetitions": reps,
            "easiness": 2.5, "interval_days": interval,
            "last_reviewed": f"{day}T04:00:00+00:00" if answered else None,
            "next_due": (day + timedelta(days=interval)).isoformat()}


@pytest.fixture
def get(monkeypatch):
    async def _get(path, rows):
        async def _rows(_sid):
            if isinstance(rows, Exception):
                raise rows
            return rows
        async def _profile(_sid): return {"role": "OA"}
        async def _fronts(_sid): return {r["front"] for r in rows}
        async def _insert(_sid, cards): return [{**c, "card_id": f"new{i}"} for i, c in enumerate(cards)]
        monkeypatch.setattr(mod, "get_due_cards", _rows)
        monkeypatch.setattr(mod, "get_profile", _profile)
        monkeypatch.setattr(mod, "get_served_static_fronts", _fronts)
        monkeypatch.setattr(mod, "insert_cards", _insert)
        async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://t") as ac:
            return await ac.get(path, headers=auth_headers(role="OA"))
    return _get


@pytest.mark.asyncio
async def test_twelve_due_cards_are_ten_questions_the_misses_first(get):
    rows = [_due(f"right{i}", BANK[i]) for i in range(9)] + [_due(f"miss{i}", BANK[20 + i], reps=0) for i in range(3)]
    ids = [c["card_id"] for c in (await get("/api/flashcards/generate?n=10", rows)).json()]
    assert len(ids) == 10
    assert set(ids[:3]) == {"miss0", "miss1", "miss2"}


@pytest.mark.asyncio
async def test_the_count_is_the_cards_the_round_would_ask(get):
    """Not one whose question has left the bank, one never answered, one not due yet, or a
    second row of the same question."""
    rows = [_due("a", BANK[0]), _due("b", BANK[1], reps=0), _due("twin", BANK[1]),
            _due("gone", "A question that was rewritten"), _due("unanswered", BANK[2], answered=False),
            _due("tomorrow", BANK[3], days_ago=0)]
    assert (await get("/api/flashcards/due", rows)).json() == {"due": 2}
    ids = [c["card_id"] for c in (await get("/api/flashcards/generate?n=10", rows)).json()]
    assert ids[:3] == ["b", "a", "unanswered"]
    assert all(i.startswith("new") for i in ids[3:]), "the rest of the ten are cards not seen yet"


@pytest.mark.asyncio
async def test_a_count_that_could_not_be_read_is_an_error_not_zero(get):
    assert (await get("/api/flashcards/due", RuntimeError("timeout"))).status_code == 503


@pytest.mark.asyncio
async def test_a_review_that_could_not_be_read_is_not_a_round_of_new_cards(get):
    assert (await get("/api/flashcards/generate?n=10", RuntimeError("timeout"))).status_code == 503
