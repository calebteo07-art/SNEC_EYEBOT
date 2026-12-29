"""A reward goes to the student who earned it, once, however often it is sent.

A tutor reward that could not be sent waits on the device and goes out later, with whatever
session cookie is there by then. On a shared computer that paid the next student. A deck saved
again after its answer was lost was paid and logged twice.
"""
import asyncio
from datetime import timedelta
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from tests.fake_supabase import SID, FakeSupabase, student
from tools.api.server import app
from tools.checkin.question_pool import checkin_pool, question_id
from tools.flashcards.card_levels import DECK_COUNT
from tools.flashcards.flashcard_sets import topics_for
from tools.shared.clock import app_now, app_today
from tools.shared.jwt_utils import create_access_token

OTHER = "00000000-0000-4000-8000-000000000002"
TOPIC = topics_for("OA")[0][0]
CARDS = [f"card-{n}" for n in range(10)]
YESTERDAY = (app_today() - timedelta(days=1)).isoformat()


@pytest.fixture
def store():
    cards = [{"card_id": c, "student_id": SID, "topic_tag": TOPIC, "repetitions": 0, "easiness": 2.5,
              "interval_days": 0, "last_reviewed": None, "next_due": YESTERDAY} for c in CARDS]
    with FakeSupabase(student_profiles=[student(), student(OTHER)], flashcards=cards).connected() as fake:
        yield fake


async def _post(path: str, body: dict, sub: str = SID):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t",
                           cookies={"eyebot_token": create_access_token(sub, "student", "OA")}) as ac:
        return await ac.post(path, json=body)


def _question(**extra) -> dict:
    return {"xp_delta": 5, "hearts_used": 0, "receipt": "r-1", "student_id": SID, **extra}


def _deck(**extra) -> dict:
    return {"results": [{"card_id": c, "correct": True, "topic_tag": TOPIC, "score": 10} for c in CARDS],
            "xp_delta": 100, "topic_key": TOPIC, "level": 1, "receipt": "deck-1", "student_id": SID, **extra}


# ── A tutor question ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_a_question_sent_twice_pays_once_and_says_so(store):
    first, second = await _post("/api/gamification/sync", _question()), await _post("/api/gamification/sync", _question())
    assert first.status_code == second.status_code == 200
    assert first.json()["xp"] == second.json()["xp"] == 1005


@pytest.mark.asyncio
async def test_a_question_replayed_from_two_places_at_once_pays_once(store):
    await asyncio.gather(*(_post("/api/gamification/sync", _question()) for _ in range(3)))
    assert store.row(SID)["xp"] == 1005


@pytest.mark.asyncio
async def test_two_questions_both_pay(store):
    await asyncio.gather(*(_post("/api/gamification/sync", _question(receipt=f"r-{n}")) for n in range(3)))
    assert store.row(SID)["xp"] == 1015


@pytest.mark.asyncio
async def test_yesterdays_question_is_known_today(store):
    await _post("/api/gamification/sync", _question())
    store.row(SID)["daily_state_date"] = YESTERDAY
    await _post("/api/gamification/sync", _question())
    assert store.row(SID)["xp"] == 1005


# ── Somebody else is signed in by now ─────────────────────────────────────────

@pytest.mark.asyncio
@pytest.mark.parametrize("path, body", [
    ("/api/gamification/sync", _question()),
    ("/api/flashcards/complete", _deck()),
    ("/api/flashcards/forfeit", {"student_id": SID}),
    ("/api/checkin/answer", {"question_id": "q", "answer": "a", "student_id": SID}),
    ("/api/cases/any/forfeit", {"student_id": SID}),
    ("/api/cases/any/submit", {"messages": [], "findings": "f", "recommendation": "r", "student_id": SID}),
])
async def test_the_next_student_is_neither_paid_nor_charged(store, path, body):
    before = [dict(r) for r in store.tables["student_profiles"]]
    answer = await _post(path, body, sub=OTHER)
    assert answer.status_code == 409
    assert store.tables["student_profiles"] == before
    assert not store.tables.get("flashcard_attempts") and not store.tables.get("flashcard_deck_progress")


@pytest.mark.asyncio
async def test_a_page_opened_before_this_change_still_works(store):
    assert (await _post("/api/gamification/sync", {"xp_delta": 5, "hearts_used": 0})).json()["xp"] == 1005
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t",
                           cookies={"eyebot_token": create_access_token(SID, "student", "OA")}) as ac:
        assert (await ac.post("/api/flashcards/forfeit")).json()["xp"] == 975


# ── A deck ────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_a_deck_saved_again_is_paid_and_logged_once(store):
    first, second = await _post("/api/flashcards/complete", _deck()), await _post("/api/flashcards/complete", _deck())
    kept = {"xp": 1100, "level": 3, "cleared": True, "practice": False}
    assert first.json() == {**kept, "pay": {"paid": 100, "league": "Ember", "league_multiplier": 1.0, "boost": 1.0}}
    assert second.json() == {**kept, "pay": None}, "the second pays nothing, so it has no reason to give"
    row = store.row(SID)
    assert row["daily_state"]["activity"]["flashcards"] == 1 and row["session_count"] == 1
    assert len(store.tables["flashcard_attempts"]) == len(CARDS)
    assert len(store.tables["flashcard_deck_progress"]) == 1


@pytest.mark.asyncio
async def test_a_deck_says_which_bonuses_it_was_paid_with(store):
    store.row(SID).update(division=2, boosts={"xp2x_until": (app_now() + timedelta(minutes=5)).isoformat()})
    pay = (await _post("/api/flashcards/complete", _deck())).json()["pay"]
    assert pay == {"paid": 220, "league": "Volt", "league_multiplier": 1.1, "boost": 2.0}
    assert store.row(SID)["xp"] == 1000 + pay["paid"], "the figure is what went into the balance"


@pytest.mark.asyncio
async def test_a_topic_already_cleared_says_it_was_practice(store):
    store.tables["flashcard_deck_progress"] = [
        {"student_id": SID, "topic_key": TOPIC, "level": n} for n in range(1, DECK_COUNT + 1)]
    reply = (await _post("/api/flashcards/complete", _deck())).json()
    assert reply["practice"] is True and reply["pay"]["paid"] == 0
    assert store.row(SID)["xp"] == 1000


@pytest.mark.asyncio
async def test_the_same_cards_in_a_new_round_are_logged_again(store):
    await _post("/api/flashcards/complete", _deck())
    await _post("/api/flashcards/complete", _deck(receipt="deck-2"))
    assert len(store.tables["flashcard_attempts"]) == 2 * len(CARDS)
    assert store.row(SID)["xp"] == 1200


# ── The check-in and a station ────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_a_check_in_answered_in_two_tabs_counts_once(store):
    card = checkin_pool("OA")[0]
    wrong = next(o for n, o in enumerate(card["options"]) if n not in card["correct"])
    body = {"question_id": question_id(card["stem"]), "answer": wrong}
    with patch("tools.api.routers.checkin.queue_missed_card", AsyncMock()):
        answers = await asyncio.gather(*(_post("/api/checkin/answer", body) for _ in range(3)))
    assert [a.status_code for a in answers] == [200] * 3
    row = store.row(SID)
    assert row["streak"] == 1 and len(row["checkin_history"]) == 1
    alone = (row["xp"], row["retention_scores"])

    store.tables["student_profiles"] = [student()]
    with patch("tools.api.routers.checkin.queue_missed_card", AsyncMock()):
        await _post("/api/checkin/answer", body)
    assert alone == (store.row(SID)["xp"], store.row(SID)["retention_scores"])
    assert len(store.tables["flashcard_attempts"]) == 1


@pytest.mark.asyncio
async def test_a_station_paid_again_in_the_background_is_paid_once(store):
    """The points landed and the database then went quiet, so the page's save looked lost."""
    from tools.api.routers.cases import _pay_station
    from tools.shared import db
    real, reads = db.get_profile, []

    async def one_read(student_id):
        reads.append(student_id)
        if len(reads) > 1:
            raise RuntimeError("Server disconnected")
        return await real(student_id)
    reward = dict(student_id=SID, case={"topic": TOPIC}, score={"score_100": 80}, gaps=([], []), award=90, receipt="handover")
    store.lose_replies = 1
    with patch("tools.shared.db.get_profile", one_read), patch("tools.profile.get_profile._RETRY_WAITS", (0,)):
        assert await _pay_station(**reward) is False
    assert store.row(SID)["xp"] == 1090
    assert await _pay_station(**reward) is True
    assert store.row(SID)["xp"] == 1090
