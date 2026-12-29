"""A quest or a chest pays exactly once, and is never used up without paying.

The claim was stored by one write and paid by another, each worked out from its own read. Two
taps at once could both pay, an earn that landed in between could wipe the mark, and a payment
that failed could leave the quest marked as claimed.
"""
import asyncio

import pytest
from httpx import ASGITransport, AsyncClient

from tests.fake_supabase import SID, FakeSupabase, student
from tools.api.server import app
from tools.gamification.chest import roll_chest
from tools.profile.update_profile import update_profile
from tools.shared.clock import app_today
from tools.shared.jwt_utils import create_access_token

OTHER = "00000000-0000-4000-8000-000000000002"
QUEST, CHEST = ("/api/home/quest/claim", {"kind": "stretch"}), ("/api/home/chest/claim", {})


@pytest.fixture
def store():
    # 999 points today finish the stretch quest, which counts points.
    with FakeSupabase(student_profiles=[student(xp_today=999), student(OTHER, xp_today=999)]).connected() as fake:
        yield fake


@pytest.fixture
def freeze_day(monkeypatch):
    """A day whose chest holds a streak freeze: a count, so paying twice shows."""
    drop = next(d for d in (roll_chest(str(i), app_today()) for i in range(200)) if d.freezes)
    monkeypatch.setattr("tools.api.routers.home.roll_chest", lambda *_: drop)


async def _post(claim, sub: str = SID, **extra) -> dict:
    path, body = claim
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t",
                           cookies={"eyebot_token": create_access_token(sub, "student", "OA")}) as ac:
        answer = await ac.post(path, json={**body, **extra})
    assert answer.status_code == 200
    return answer.json()


@pytest.mark.asyncio
async def test_a_quest_claimed_twice_pays_once(store):
    first, second = await _post(QUEST), await _post(QUEST)
    assert first == {"ok": True, "already_claimed": False, "reward_xp": first["reward_xp"]}
    assert second == {"ok": True, "already_claimed": True}
    assert store.row(SID)["xp"] == 1000 + first["reward_xp"]


@pytest.mark.asyncio
async def test_two_taps_at_once_pay_a_quest_once(store):
    answers = await asyncio.gather(*(_post(QUEST) for _ in range(4)))
    paid = [a["reward_xp"] for a in answers if not a["already_claimed"]]
    assert all(a["ok"] for a in answers) and len(paid) == 1
    assert store.row(SID)["xp"] == 1000 + paid[0]


@pytest.mark.asyncio
async def test_an_earn_at_the_same_moment_does_not_wipe_the_claim(store):
    answer, _ = await asyncio.gather(_post(QUEST), update_profile(SID, xp_delta=20, source="flashcards"))
    row = store.row(SID)
    assert row["daily_state"]["quests_claimed"] == ["stretch"]
    assert row["daily_state"]["activity"]["flashcards"] == 1
    assert row["xp"] == 1020 + answer["reward_xp"]


@pytest.mark.asyncio
@pytest.mark.parametrize("claim, mark", [(QUEST, "quests_claimed"), (CHEST, "chest_claimed")])
async def test_a_claim_that_could_not_be_saved_can_be_made_again(store, monkeypatch, claim, mark):
    before = dict(store.row(SID))

    async def down(*_a, **_k): raise RuntimeError("Server disconnected")
    with monkeypatch.context() as m:
        m.setattr("tools.shared.db.update_profile", down)
        assert (await _post(claim))["ok"] is False
    assert store.row(SID) == before
    again = await _post(claim)
    assert again["ok"] and not again["already_claimed"]
    assert store.row(SID)["daily_state"][mark]


@pytest.mark.asyncio
async def test_a_claim_whose_answer_was_lost_says_what_it_paid(store):
    store.lose_replies = 1
    answer = await _post(QUEST)
    assert answer["ok"] and not answer["already_claimed"]
    assert store.row(SID)["xp"] == 1000 + answer["reward_xp"]


@pytest.mark.asyncio
async def test_an_unfinished_quest_pays_nothing(store):
    store.row(SID)["xp_today"] = 0
    assert await _post(QUEST) == {"ok": False, "already_claimed": False}
    assert store.row(SID)["xp"] == 1000


@pytest.mark.asyncio
async def test_a_chest_opened_twice_pays_once(store, freeze_day):
    first, second = await _post(CHEST), await _post(CHEST)
    assert (first["already_claimed"], second["already_claimed"]) == (False, True)
    assert first["drop"] == second["drop"]
    assert store.row(SID)["streak_freezes"] == student()["streak_freezes"] + 1


@pytest.mark.asyncio
async def test_a_chest_opened_in_two_tabs_at_once_pays_once(store, freeze_day):
    answers = await asyncio.gather(*(_post(CHEST) for _ in range(4)))
    assert sorted(a["already_claimed"] for a in answers) == [False, True, True, True]
    assert store.row(SID)["streak_freezes"] == student()["streak_freezes"] + 1


@pytest.mark.asyncio
async def test_a_chest_and_a_quest_at_once_both_count(store, freeze_day):
    quest, chest = await asyncio.gather(_post(QUEST), _post(CHEST))
    row = store.row(SID)
    assert quest["ok"] and chest["ok"]
    assert row["daily_state"]["chest_claimed"] and row["daily_state"]["quests_claimed"] == ["stretch"]
    assert row["streak_freezes"] == student()["streak_freezes"] + 1
    assert row["xp"] == 1000 + quest["reward_xp"]


@pytest.mark.asyncio
@pytest.mark.parametrize("claim", [QUEST, CHEST])
async def test_a_claim_never_takes_its_student_from_the_body(store, claim):
    before = dict(store.row(OTHER))
    await _post(claim, student_id=OTHER)
    assert store.row(OTHER) == before and store.row(SID)["daily_state"]
