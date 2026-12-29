"""The day's quests are fixed for the day.

The adaptive quest names one of the student's weak topics, and it was picked again on every
read from the list as it stood. A good deck takes its topic off that list, so finishing the
quest swapped it for a different one with nothing done, and the reward could not be claimed.
"""
import asyncio

import pytest
from httpx import ASGITransport, AsyncClient

from tests.fake_supabase import SID, FakeSupabase, student
from tools.api.server import app
from tools.flashcards.flashcard_sets import topics_for
from tools.profile.update_profile import update_profile
from tools.shared.clock import app_today
from tools.shared.jwt_utils import create_access_token

TOPICS = [key for key, _ in topics_for("OA")][:4]


@pytest.fixture
def store(monkeypatch):
    # A student with topics just under the line, so one good deck lifts any of them off the list.
    row = student(weak_topics=TOPICS, retention_scores={t: 0.64 for t in TOPICS})
    with FakeSupabase(student_profiles=[row], student_consent=[], approved_students=[], supervisors=[]).connected() as s:
        yield s


async def _call(method: str, path: str, **kw) -> dict:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t",
                           cookies={"eyebot_token": create_access_token(SID, "student", "OA")}) as ac:
        return (await ac.request(method, path, **kw)).json()


async def _adaptive() -> dict:
    return next(q for q in (await _call("GET", "/api/home"))["quests"] if q["kind"] == "adaptive")


async def _clear_a_deck(topic: str) -> None:
    await update_profile(SID, topic=topic, score=1.0, xp_delta=10, source="flashcards")


@pytest.mark.asyncio
async def test_finishing_the_quest_leaves_it_there_to_claim(store):
    asked = await _adaptive()
    topic = asked["metric"].removeprefix("topic:")
    for _ in range(asked["target"]):
        await _clear_a_deck(topic)
    assert topic not in store.row(SID)["weak_topics"]

    done = await _adaptive()
    assert (done["metric"], done["title"]) == (asked["metric"], asked["title"])
    assert done["complete"]
    before = store.row(SID)["xp"]
    paid = await _call("POST", "/api/home/quest/claim", json={"kind": "adaptive"})
    assert paid["reward_xp"] and store.row(SID)["xp"] == before + paid["reward_xp"]
    assert (await _adaptive())["claimed"]


@pytest.mark.asyncio
async def test_work_done_before_home_was_opened_counts_towards_the_same_quest(store):
    """Straight into a deck from a bookmark: the quest is the one Home would have shown."""
    asked = await _adaptive()
    store.row(SID).update(student(weak_topics=TOPICS, retention_scores={t: 0.64 for t in TOPICS}))
    await _clear_a_deck(asked["metric"].removeprefix("topic:"))
    assert (await _adaptive())["metric"] == asked["metric"]


@pytest.mark.asyncio
async def test_a_topic_that_turns_weak_today_waits_for_tomorrow(store):
    store.row(SID).update(weak_topics=[], retention_scores={})
    asked = await _adaptive()
    assert asked["metric"] == "flashcards"
    await update_profile(SID, topic=TOPICS[0], score=0.1, xp_delta=0, source="flashcards")
    assert store.row(SID)["weak_topics"] == [TOPICS[0]]
    assert (await _adaptive())["title"] == asked["title"]


@pytest.mark.asyncio
async def test_two_decks_at_once_still_leave_one_quest(store):
    asked = await _adaptive()
    topic = asked["metric"].removeprefix("topic:")
    other = next(t for t in TOPICS if t != topic)
    await asyncio.gather(_clear_a_deck(topic), _clear_a_deck(other))
    assert (await _adaptive())["metric"] == asked["metric"]


@pytest.mark.asyncio
async def test_tomorrow_picks_again(store):
    await _clear_a_deck(TOPICS[0])
    row = store.row(SID)
    row["daily_state_date"] = "2026-01-01"
    row["daily_state"]["quest_topic"] = "yesterdays_topic"
    assert (await _adaptive())["metric"].removeprefix("topic:") in row["weak_topics"]


@pytest.mark.asyncio
async def test_a_quest_this_role_cannot_play_is_never_kept(store):
    """Moved from OT to OA during the day: an OT-only topic has no deck to clear any more."""
    row = store.row(SID)
    row.update(daily_state_date=app_today().isoformat(), daily_state={"quest_topic": "oct_macula"})
    assert (await _adaptive())["metric"] == "flashcards"
