"""A missed card comes back tomorrow, and practising it tonight does not change that.

The page used to send each card's old state with the answer, and the server planned from it.
Practising a missed card therefore wiped the miss: a 42-day card I got wrong and then right,
a minute later, came back in 113 days instead of one.
"""
from datetime import date, timedelta
from unittest.mock import patch

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.routers import student as mod
from tools.api.server import app

TODAY = date(2026, 3, 11)


class Cards:
    """The student's own rows. Reads and writes go through the store's real signatures."""

    def __init__(self, **rows):
        self.rows = {cid: {"card_id": cid, "repetitions": 0, "easiness": 2.5, "interval_days": 0,
                           "last_reviewed": None, "next_due": TODAY.isoformat(), **row}
                     for cid, row in rows.items()}

    async def states(self, _student_id, card_ids):
        return {c: dict(self.rows[c]) for c in card_ids if c in self.rows}

    async def write(self, card_id, interval, easiness, reps, next_due):
        self.rows.setdefault(card_id, {}).update(
            interval_days=interval, easiness=easiness, repetitions=reps, next_due=next_due,
            last_reviewed=f"{TODAY.isoformat()}T04:00:00+00:00")

    def due_in(self, card_id):
        return (date.fromisoformat(self.rows[card_id]["next_due"]) - TODAY).days


def _held(interval, reps=3, *, due=0):
    """A card last answered `interval` days before the day it falls due."""
    due_on = TODAY + timedelta(days=due)
    return {"interval_days": interval, "repetitions": reps, "next_due": due_on.isoformat(),
            "last_reviewed": f"{due_on - timedelta(days=interval)}T04:00:00+00:00"}


@pytest.fixture
def play(monkeypatch):
    """Finish a round against `cards`; returns the profile writes it made."""
    async def _play(cards, *answers, **extra):
        saved = []

        async def _update(_sid, **k): saved.append(k)
        async def _profile(_sid): return {"xp": 0}
        async def _attempt(**_k): return None
        async def _levels(_sid): return {}
        monkeypatch.setattr(mod, "get_card_states", cards.states)
        monkeypatch.setattr(mod, "update_card_sm2", cards.write)
        monkeypatch.setattr(mod, "update_profile", _update)
        monkeypatch.setattr(mod, "get_profile", _profile)
        monkeypatch.setattr(mod.db, "insert_flashcard_attempt", _attempt)
        monkeypatch.setattr(mod.db, "get_completed_deck_levels", _levels)
        # An open page from before this change still sends the card's state from before the miss.
        results = [{"card_id": c, "correct": ok, "topic_tag": "glaucoma",
                    "repetitions": 3, "easiness": 2.5, "interval_days": 42} for c, ok in answers]
        with patch("tools.flashcards.sm2.app_today", return_value=TODAY), \
             patch.object(mod, "app_today", return_value=TODAY):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
                r = await ac.post("/api/flashcards/complete", json={"results": results, "xp_delta": 5, **extra},
                                  headers=auth_headers(role="OA"))
        assert r.status_code == 200, r.text
        return saved
    return _play


@pytest.mark.asyncio
@pytest.mark.parametrize("interval", [6, 42])
async def test_practising_a_missed_card_leaves_it_due_tomorrow(play, interval):
    cards = Cards(c=_held(interval))
    await play(cards, ("c", False))
    assert cards.due_in("c") == 1
    for _ in range(3):
        await play(cards, ("c", True))
    assert cards.due_in("c") == 1


@pytest.mark.asyncio
async def test_a_card_that_was_due_moves_on_from_its_own_row(play):
    cards = Cards(c=_held(6, reps=2))
    await play(cards, ("c", True))
    assert cards.due_in("c") == 16      # from the stored 6 days, not the 42 the page sent


@pytest.mark.asyncio
async def test_a_right_answer_before_the_card_is_due_keeps_its_date(play):
    cards = Cards(c=_held(6, due=5))
    await play(cards, ("c", True))
    assert cards.due_in("c") == 5


@pytest.mark.asyncio
async def test_a_wrong_answer_brings_a_card_back_early(play):
    cards = Cards(c=_held(42, due=30))
    await play(cards, ("c", False))
    assert cards.due_in("c") == 1


@pytest.mark.asyncio
async def test_a_new_card_is_due_and_no_card_waits_past_the_cap(play):
    cards = Cards(new={}, known=_held(42))
    await play(cards, ("new", True), ("known", True))
    assert (cards.due_in("new"), cards.due_in("known")) == (1, 60)


@pytest.mark.asyncio
async def test_a_card_that_is_not_mine_is_never_written(play):
    cards = Cards()
    await play(cards, ("someone-elses", False))
    assert cards.rows == {}


@pytest.mark.asyncio
async def test_practice_does_not_raise_the_topic_score(play):
    cards = Cards(a=_held(6), b=_held(6))
    assert [k.get("score") for k in await play(cards, ("a", False), ("b", True))] == [0.5]
    practice = await play(cards, ("a", True))
    # It pays, but it is not another deck for "Clear 2 flashcard decks" either.
    assert [(k.get("topic"), k.get("score"), k["xp_delta"], k.get("source")) for k in practice] == [(None, None, 5, None)]


@pytest.mark.asyncio
async def test_the_whole_deck_again_the_same_day_can_still_clear_it(play, monkeypatch):
    """It counts as a cleared deck, but the topic's score is not lifted by answers I just saw."""
    ids = [f"c{i}" for i in range(10)]
    cards = Cards(**{c: {} for c in ids})

    async def _mark(*_a): return None
    monkeypatch.setattr(mod.db, "mark_deck_complete", _mark)
    first = await play(cards, *[(c, False) for c in ids], topic_key="glaucoma", level=1)
    again = await play(cards, *[(c, True) for c in ids], topic_key="glaucoma", level=1)
    assert [(k["source"], k["topic"], k.get("score")) for k in first + again] == [
        (None, "glaucoma", 0.0), ("flashcards", "glaucoma", None)]


@pytest.mark.asyncio
async def test_a_deck_whose_cards_cannot_be_read_saves_nothing(monkeypatch):
    saved = []

    async def _down(*_a): raise RuntimeError("timeout")
    async def _update(_sid, **k): saved.append(k)
    async def _levels(_sid): return {}
    monkeypatch.setattr(mod, "get_card_states", _down)
    monkeypatch.setattr(mod, "update_profile", _update)
    monkeypatch.setattr(mod.db, "get_completed_deck_levels", _levels)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        r = await ac.post("/api/flashcards/complete", json={"results": [{"card_id": "c", "correct": True}]},
                          headers=auth_headers(role="OA"))
    assert (r.status_code, saved) == (503, [])


@pytest.mark.asyncio
async def test_marking_a_typed_reason_plans_nothing(monkeypatch):
    """The answer plans the card, once, when the round is saved. This route used to plan it
    too, for any card id sent to it."""
    written = []

    async def _write(*a): written.append(a)
    monkeypatch.setattr(mod, "update_card_sm2", _write)
    monkeypatch.setattr(mod, "ask", lambda *_a, **_k: '{"score": 100, "feedback": "Spot on."}')
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        r = await ac.post("/api/flashcards/check", headers=auth_headers(role="OA"), json={
            "question": "q", "student_answer": "a", "correct_answer": "a", "card_id": "someone-elses",
            "repetitions": 2, "easiness": 2.5, "interval_days": 6})
    assert (r.status_code, r.json()["score"], written) == (200, 100, [])
