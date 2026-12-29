"""A profile that couldn't be read is never written back.

get_profile() answers a failed read with a blank profile, which is right for a page that
only shows it. update_profile() built on that blank and stored the result, so one failed
read during an earn turned 8,420 Lumens into 20 and a 34-day streak into 1. There are no
backups to restore from.

The database here is one in-memory row, so each test compares what is stored before and after.
"""
import copy
from contextlib import ExitStack
from datetime import date
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tests.api.conftest import new_card_states
from tools.api.server import app
from tools.profile.get_profile import get_profile
from tools.profile.update_profile import ProfileNotSaved, update_profile
from tools.shared.jwt_utils import create_access_token

SID = "stu_long_record"
_ROW = {
    "student_id": SID, "role": "OA", "division": 1, "xp": 8420, "xp_today": 60, "xp_week": 410,
    "coins_earned": 9100, "streak": 34, "best_streak": 34, "streak_freezes": 2,
    "checkin_history": [f"2026-01-{d:02d}" for d in range(1, 21)], "session_count": 212,
    "retention_scores": {"glaucoma": 0.41, "cataract": 0.9}, "weak_topics": ["glaucoma"],
    "missed_findings": ["history gap in glaucoma"], "hearts": 3, "supervisor_note": "Strong on IOP.",
    "learning_velocity": "improving", "checkin_done_today": False,
}


class _Store:
    """One student_profiles row. `failing` is how many reads fail before one works."""

    def __init__(self):
        self.row, self.failing, self.reads, self.broken_column = copy.deepcopy(_ROW), 0, 0, None

    async def get(self, _student_id):
        self.reads += 1
        if self.failing:
            self.failing -= 1
            raise RuntimeError("Server disconnected")
        return copy.deepcopy(self.row)

    async def update(self, _student_id, **fields):
        if self.broken_column in fields:
            raise RuntimeError("Server disconnected")
        self.row.update(copy.deepcopy(fields))

    async def upsert(self, student_id, **fields):
        self.row = {**(self.row or {"student_id": student_id}), **copy.deepcopy(fields)}

    async def create(self, student_id, **fields):
        if self.row is None:
            self.row = {"student_id": student_id, **copy.deepcopy(fields)}


@pytest.fixture
def store():
    s = _Store()
    with ExitStack() as stack:
        for name, fake in {"get_profile": s.get, "update_profile": s.update,
                           "upsert_profile": s.upsert, "create_profile": s.create}.items():
            stack.enter_context(patch(f"tools.shared.db.{name}", new=fake, create=True))
        stack.enter_context(patch("tools.shared.db.seal_week_score", new=AsyncMock()))
        stack.enter_context(patch("tools.profile.get_profile._RETRY_WAITS", (0, 0), create=True))
        yield s


_DOWN = 99  # every read fails

_WRITES = {
    "an earn": {"xp_delta": 20, "source": "flashcards", "topic": "glaucoma", "score": 1.0},
    "a check-in": {"checkin_done": True},
    "a station grade": {"topic": "glaucoma", "score": 0.8, "new_missed_findings": ["management gap"],
                        "xp_delta": 96, "source": "osce"},
    "a tutor chat": {"source": "tutor"},
    "a forfeit": {"xp_delta": -30},
    "a sign-in": {"role": "OA"},
}


@pytest.mark.asyncio
@pytest.mark.parametrize("what", _WRITES)
async def test_a_failed_read_leaves_every_stored_field_alone(store, what):
    store.failing = _DOWN
    with pytest.raises(ProfileNotSaved):
        await update_profile(SID, **_WRITES[what])
    assert store.row == _ROW


@pytest.mark.asyncio
async def test_a_brief_blip_is_retried_onto_the_real_record(store):
    store.failing = 1
    await update_profile(SID, xp_delta=20)
    assert store.row["xp"] == 8440
    assert store.row["coins_earned"] == 9120


@pytest.mark.asyncio
async def test_a_write_that_failed_is_not_reported_as_saved(store):
    store.broken_column = "xp"
    with pytest.raises(ProfileNotSaved):
        await update_profile(SID, xp_delta=20)


@pytest.mark.asyncio
@pytest.mark.parametrize("what, broken_column", [
    ("an earn", "xp"), ("an earn", "coins_earned"), ("an earn", "daily_state"),
    ("a station grade", "xp_week"), ("a check-in", "checkin_history"), ("a check-in", "xp"),
])
async def test_a_save_that_half_fails_stores_nothing_so_sending_it_again_pays_once(
        store, what, broken_column, monkeypatch):
    """"Not saved" makes the page send the round again. With one part stored and another not,
    the second send added the weekly and lifetime points twice."""
    # The day after the last stored check-in, so checking in extends the streak and pays.
    monkeypatch.setattr("tools.profile.update_profile.app_today", lambda: date(2026, 1, 21))
    store.broken_column = broken_column
    with pytest.raises(ProfileNotSaved):
        await update_profile(SID, **_WRITES[what])
    assert store.row == _ROW
    store.broken_column = None
    await update_profile(SID, **_WRITES[what])
    paid = store.row["xp"] - _ROW["xp"]
    assert paid > 0
    assert store.row["coins_earned"] - _ROW["coins_earned"] == paid
    # Counted once for a finished round, and a check-in is not one.
    assert store.row["session_count"] == _ROW["session_count"] + ("source" in _WRITES[what])


@pytest.mark.asyncio
async def test_a_write_that_landed_without_an_answer_is_not_paid_twice(store):
    """The database can store a save and its reply still time out. Called "not saved", the page
    would send the round again on top of it."""
    real, answers = store.update, []

    async def lands_but_times_out_once(student_id, **fields):
        await real(student_id, **fields)
        answers.append(fields)
        if len(answers) == 1:
            raise TimeoutError("the read operation timed out")

    store.update = lands_but_times_out_once
    with patch("tools.shared.db.update_profile", new=store.update):
        await update_profile(SID, xp_delta=20)
    assert store.row["xp"] == _ROW["xp"] + 20
    assert answers[0] == answers[1], "the second try must write the same values, not add again"


@pytest.mark.asyncio
async def test_a_check_in_whose_streak_did_not_land_is_not_reported_as_done(store):
    store.broken_column = "checkin_history"
    with pytest.raises(ProfileNotSaved):
        await update_profile(SID, checkin_done=True)


@pytest.mark.asyncio
async def test_a_page_that_only_shows_the_profile_still_never_raises(store):
    store.failing = _DOWN
    assert (await get_profile(SID))["xp"] == 0
    assert store.row == _ROW


@pytest.mark.asyncio
async def test_creating_a_missing_row_never_resets_one_that_just_appeared(store):
    """Two first requests at once: this one reads nothing, then the other creates the row and
    earns 50 before this one writes its defaults."""
    earned, reads = {**store.row, "xp": 50}, []

    async def nothing_then_the_row(_sid):
        reads.append(1)
        if len(reads) == 1:
            store.row = copy.deepcopy(earned)
            return None
        return copy.deepcopy(store.row)

    with patch("tools.shared.db.get_profile", new=nothing_then_the_row):
        await update_profile(SID, xp_delta=20)
    assert store.row["xp"] == 70


# ── What the student is told ────────────────────────────────────────────────

client = TestClient(app)


def _call(method, path, role="student", **kwargs):
    token = create_access_token(SID, role, "OA" if role == "student" else "")
    return client.request(method, path, cookies={"eyebot_token": token}, **kwargs)


def test_tutor_points_that_were_dropped_are_an_error(store):
    store.failing = _DOWN
    r = _call("POST", "/api/gamification/sync", json={"xp_delta": 5})
    assert r.status_code == 503, r.text     # the page rolls back and queues them to send again
    assert store.row == _ROW


def test_points_that_saved_are_not_an_error_when_the_new_balance_is_unknown(store):
    """An error here would queue the points again; a zero would show the student 0 Lumens."""
    async def fail_after_the_write(student_id):
        if store.row != _ROW:
            raise RuntimeError("Server disconnected")
        return copy.deepcopy(store.row)

    with patch("tools.shared.db.get_profile", new=fail_after_the_write):
        r = _call("POST", "/api/gamification/sync", json={"xp_delta": 5})
    assert (r.status_code, r.json()) == (200, {})
    assert store.row["xp"] == 8425


def test_a_check_in_that_was_dropped_is_an_error(store):
    from tools.checkin.question_pool import checkin_pool, question_id
    store.failing = _DOWN
    card = checkin_pool("OA")[0]
    r = _call("POST", "/api/checkin/answer", json={"question_id": question_id(card["stem"]), "answer": "x"})
    assert r.status_code == 503, r.text     # the page lets them answer again
    assert store.row == _ROW


def test_a_deck_that_was_dropped_saves_nothing_so_it_can_be_sent_again(store):
    store.failing = _DOWN
    with patch("tools.shared.db.mark_deck_complete", new=AsyncMock()) as cleared, \
         patch("tools.shared.db.get_completed_deck_levels", new=AsyncMock(return_value={})), \
         patch("tools.shared.db.insert_flashcard_attempt", new=AsyncMock()) as attempt, \
         patch("tools.api.routers.student.get_card_states", new=new_card_states), \
         patch("tools.api.routers.student.update_card_sm2", new=AsyncMock()) as scheduled:
        r = _call("POST", "/api/flashcards/complete", json={
            "xp_delta": 40, "topic_key": "glaucoma", "level": 1,
            "results": [{"card_id": "c1", "correct": True, "topic_tag": "glaucoma"}]})
    assert r.status_code == 503, r.text
    assert store.row == _ROW
    # Sending it again must not count the deck or its answers twice.
    assert not cleared.await_count and not attempt.await_count and not scheduled.await_count


_QUEST = {"kind": "decks", "title": "Clear a deck", "target": 1, "reward_xp": 30,
          "metric": "flashcards", "progress": 1, "complete": True, "claimed": False}
_STATE = {"activity": {"flashcards": 1, "osce": 0, "tutor": 0, "topics": {}},
          "quests_claimed": [], "chest_claimed": False}


def test_a_chest_or_quest_claim_from_an_unread_profile_writes_nothing(store):
    with patch("tools.api.routers.home._quest_payload", return_value=([_QUEST], _STATE)):
        for path, body in (("/api/home/chest/claim", None), ("/api/home/quest/claim", {"kind": "decks"})):
            store.failing = _DOWN
            assert _call("POST", path, json=body).json()["ok"] is False
            assert store.row == _ROW


def test_a_quest_whose_payout_was_dropped_can_be_claimed_again(store):
    store.broken_column = "xp"
    with patch("tools.api.routers.home._quest_payload", return_value=([_QUEST], _STATE)):
        r = _call("POST", "/api/home/quest/claim", json={"kind": "decks"})
    assert r.json()["ok"] is False
    assert store.row["daily_state"]["quests_claimed"] == []
    assert store.row["xp"] == 8420


# ── The same mistake in other places ────────────────────────────────────────

def test_a_trainer_never_sees_a_blank_note_for_a_profile_that_was_not_read(store):
    """The folder seeds its note box from this, and Save stores the box."""
    store.failing = _DOWN
    with patch("tools.shared.db.get_consent_by_student_id", new=AsyncMock(return_value={})), \
         patch("tools.shared.db.get_sessions", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.get_case_results", new=AsyncMock(return_value=[])):
        r = _call("GET", f"/api/admin/student/{SID}/detail", role="admin")
    assert r.status_code == 500, r.text
