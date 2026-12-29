"""GET /api/flashcards/generate with no topic: what the review round keeps of a card.

`test_flashcards_review.py` holds the round's order and its count. These three are beside
it: a served card carries the schedule its own row holds, the caller is the token and
nobody else, and a new card dealt to fill the round is never a question already in it.
"""
from datetime import timedelta

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.server import app
from tools.flashcards.static_cards import get_all_cards
from tools.shared.clock import app_today
from tools.shared.static_pools import get_rotation_order

BANK = [c["stem"] for c in get_all_cards("OA")]


def _due(cid, stem, **over):
    day = app_today() - timedelta(days=3)
    return {"card_id": cid, "front": stem, "back": "", "topic_tag": "triage", "repetitions": 2,
            "easiness": 2.5, "interval_days": 1, "last_reviewed": f"{day}T04:00:00+00:00",
            "next_due": (day + timedelta(days=1)).isoformat(), **over}


@pytest.fixture
def wired(monkeypatch):
    from tools.api.routers import student as mod

    class Wired:
        pass

    w = Wired()
    w.rows, w.due_reads, w.inserted = [], [], []
    w.served = None  # what the served-fronts read answers; None is every stem I hold

    async def _rows(student_id):
        w.due_reads.append(student_id)
        return w.rows

    async def _served(_sid): return {r["front"] for r in w.rows} if w.served is None else w.served
    async def _profile(_sid): return {"role": "OA", "xp": 0}

    async def _insert(_sid, cards):
        w.inserted.extend(c["front"] for c in cards)
        return [{**c, "card_id": f"new{i}"} for i, c in enumerate(cards)]

    monkeypatch.setattr(mod, "get_due_cards", _rows)
    monkeypatch.setattr(mod, "get_served_static_fronts", _served)
    monkeypatch.setattr(mod, "insert_cards", _insert)
    monkeypatch.setattr(mod, "get_profile", _profile)
    return w


async def _mix(n=10, headers=None, **params):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        return await ac.get("/api/flashcards/generate", params={"n": n, **params},
                            headers=headers or auth_headers(role="OA"))


@pytest.mark.asyncio
async def test_a_served_card_carries_its_own_schedule(wired):
    wired.rows = [_due("mine", BANK[0], repetitions=4, easiness=2.1, interval_days=2)]
    card = (await _mix()).json()[0]
    assert card["card_id"] == "mine"
    assert (card["repetitions"], card["easiness"], card["interval_days"]) == (4, 2.1, 2)


@pytest.mark.asyncio
async def test_the_caller_is_the_token_and_nothing_else(wired):
    wired.rows = [_due("mine", BANK[0])]
    r = await _mix(headers=auth_headers(sub="student-a", role="OA"), student_id="student-b")
    assert r.status_code == 200
    assert wired.due_reads == ["student-a"]


@pytest.mark.asyncio
@pytest.mark.parametrize("served", ["none", "all"])
async def test_a_new_card_never_repeats_a_question_already_in_the_round(wired, served):
    # The served-fronts read can come back short (one response holds 1,000 rows), and
    # once the whole bank is served the pick wraps to the start of my rotation. So I
    # hold, due, the very three cards the pick deals first: they must not be dealt
    # again under themselves.
    first = get_rotation_order("stud-test", len(BANK), "flashcards")[:3]
    wired.rows = [_due(f"mine{i}", BANK[at]) for i, at in enumerate(first)]
    wired.served = set() if served == "none" else set(BANK)
    stems = [c["stem"] for c in (await _mix(n=20)).json()]
    assert set(stems[:3]) == {BANK[at] for at in first}
    assert len(stems) == len(set(stems))
    assert not set(wired.inserted) & set(stems[:3])


@pytest.mark.asyncio
async def test_a_new_card_is_one_i_do_not_hold(wired):
    wired.rows = [_due("mine", BANK[0])]
    wired.served = set(BANK[:40])   # served before, most of them not due today
    cards = (await _mix()).json()
    assert len(cards) == 10 and len(wired.inserted) == 9
    assert not set(wired.inserted) & wired.served
