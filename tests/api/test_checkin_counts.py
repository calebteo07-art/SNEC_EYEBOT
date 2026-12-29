"""A check-in answer counts towards its topic, once a day.

The route marked the day done and threw the result away: no score, no answer on record, and
the question I got wrong never came back.
"""
from datetime import timedelta
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.routers import checkin as mod
from tools.api.server import app
from tools.checkin.question_pool import checkin_pool, question_id
from tools.shared.clock import app_today

CARD = checkin_pool("OA")[0]
RIGHT = CARD["options"][CARD["correct"][0]]
WRONG = next(o for o in CARD["options"] if o != RIGHT)


RECEIPT = f"checkin:{app_today().isoformat()}"


async def _answer(answer, *, done_today=False, queue=None):
    today = app_today().isoformat()
    saved, attempts = AsyncMock(), AsyncMock()
    queue = queue or AsyncMock()
    with patch.object(mod, "get_profile", AsyncMock(return_value={"checkin_history": [today] if done_today else []})), \
         patch.object(mod, "update_profile", saved), \
         patch.object(mod, "queue_missed_card", queue), \
         patch("tools.shared.db.insert_flashcard_attempt", attempts):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
            r = await ac.post("/api/checkin/answer", headers=auth_headers(sub=f"s-{answer[:3]}-{done_today}"),
                              json={"question_id": question_id(CARD["stem"]), "answer": answer})
    assert r.status_code == 200, r.text
    return saved, attempts, queue


@pytest.mark.asyncio
@pytest.mark.parametrize("answer,correct", [(WRONG, False), (RIGHT, True)])
async def test_the_answer_counts_and_only_a_miss_comes_back(answer, correct):
    saved, attempts, queue = await _answer(answer)
    assert saved.await_args.kwargs == {"checkin_done": True, "topic": CARD["topic_tag"],
                                       "score": float(correct), "one_answer": True, "receipt": RECEIPT}
    assert (attempts.await_args.kwargs["topic_tag"], attempts.await_args.kwargs["correct"]) == (CARD["topic_tag"], correct)
    assert queue.await_count == (0 if correct else 1)


@pytest.mark.asyncio
async def test_answering_again_the_same_day_counts_nothing_more():
    saved, attempts, queue = await _answer(WRONG, done_today=True)
    assert saved.await_args.kwargs == {"checkin_done": True, "receipt": RECEIPT}
    assert not attempts.await_count and not queue.await_count


@pytest.mark.asyncio
async def test_a_profile_that_cannot_be_read_does_not_look_like_a_first_answer():
    """get_profile answers a failed read with a blank profile unless it is told not to, and a
    blank one has no check-ins in it."""
    saved = AsyncMock()
    with patch("tools.profile.get_profile._read_row", AsyncMock(side_effect=RuntimeError("timeout"))), \
         patch.object(mod, "update_profile", saved):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
            r = await ac.post("/api/checkin/answer", headers=auth_headers(sub="s-unread"),
                              json={"question_id": question_id(CARD["stem"]), "answer": WRONG})
    assert r.status_code == 503 and not saved.await_count


@pytest.mark.asyncio
async def test_a_question_that_could_not_be_queued_does_not_fail_the_check_in():
    await _answer(WRONG, queue=AsyncMock(side_effect=RuntimeError("timeout")))


# ── The review queue ──────────────────────────────────────────────────────────

class _Table:
    """One student's `flashcards` rows behind the client calls the store makes."""

    def __init__(self, *rows):
        self.rows, self._filters, self._write, self._new = list(rows), {}, None, None

    def table(self, _name):
        self._filters, self._write, self._new = {}, None, None
        return self

    def select(self, *_a): return self
    def limit(self, _n): return self
    def eq(self, key, value): self._filters[key] = value; return self
    def update(self, values): self._write = values; return self
    def insert(self, rows): self._new = rows; return self

    async def execute(self):
        if self._new:
            self.rows += [{"repetitions": 0, "easiness": 2.5, "interval_days": 0, "last_reviewed": None,
                           "next_due": app_today().isoformat(), **r} for r in self._new]
        self.data = [r for r in self.rows if all(r.get(k) == v for k, v in self._filters.items())]
        if self._write:
            for row in self.data:
                row.update(self._write)
        return self


async def _queue(*rows):
    from tools.flashcards.flashcard_store import queue_missed_card
    table = _Table(*rows)

    async def client(): return table
    with patch("tools.flashcards.flashcard_store._get_client", new=client):
        await queue_missed_card("me", CARD)
    return table.rows


@pytest.mark.asyncio
async def test_a_question_i_have_never_been_served_is_due_tomorrow():
    (row,) = await _queue()
    assert (row["student_id"], row["front"], row["topic_tag"]) == ("me", CARD["stem"], CARD["topic_tag"])
    assert (row["repetitions"], row["next_due"]) == (0, (app_today() + timedelta(days=1)).isoformat())
    assert row["last_reviewed"], "it counts as a card I have answered, so the review round is offered for it"


@pytest.mark.asyncio
async def test_a_card_i_already_have_is_missed_not_copied():
    held = {"card_id": "c", "student_id": "me", "source": "static", "front": CARD["stem"], "repetitions": 4,
            "easiness": 2.7, "interval_days": 42, "last_reviewed": "2026-01-01T00:00:00+00:00", "next_due": "2099-01-01"}
    (row,) = await _queue(held)
    assert (row["repetitions"], row["interval_days"], row["next_due"]) == (0, 1, (app_today() + timedelta(days=1)).isoformat())
