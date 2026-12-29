"""The one-off that corrects totals counted before a session meant a session."""
from unittest.mock import AsyncMock, patch

import pytest

from tools.profile.recount_sessions import count_sessions, recount


def _answer(sid, ts):
    return {"student_id": sid, "topic_tag": "glaucoma", "correct": True, "ts": ts}


ANSWERS = [
    # one deck, its answers written together (and not in order)
    _answer("a", "2026-12-01T09:00:00.400+00:00"), _answer("a", "2026-12-01T09:00:00.100+00:00"),
    # another, two minutes later
    _answer("a", "2026-12-01T09:02:00+00:00"),
    _answer("b", "2026-12-01T09:00:00.200+00:00"),
]
LOGGED = [{"student_id": "a", "token_count": 0}, {"student_id": "a", "token_count": 0}]


def test_a_conversation_a_station_and_a_deck_each_count_once():
    assert count_sessions(LOGGED, ANSWERS) == {"a": 4, "b": 1}


async def _recount(write, complete=True):
    profiles = [{"student_id": "a", "session_count": 90}, {"student_id": "b", "session_count": 1},
                {"student_id": "new", "session_count": 3}]
    with patch("tools.shared.db.get_all_session_tokens", new=AsyncMock(return_value=(LOGGED, complete))), \
         patch("tools.shared.db.get_all_flashcard_attempts", new=AsyncMock(return_value=(ANSWERS, True))), \
         patch("tools.shared.db._fetch_all", new=AsyncMock(return_value=(profiles, True))), \
         patch("tools.shared.db.update_profile", new=AsyncMock()) as saved:
        try:
            await recount(write)
        finally:
            _recount.saved = {c.args[0]: c.kwargs for c in saved.await_args_list}


@pytest.mark.asyncio
async def test_it_writes_only_when_told_to():
    await _recount(write=False)
    assert _recount.saved == {}
    await _recount(write=True)
    assert _recount.saved == {"a": {"session_count": 4}, "new": {"session_count": 0}}


@pytest.mark.asyncio
async def test_a_log_read_in_part_changes_nothing():
    with pytest.raises(SystemExit):
        await _recount(write=True, complete=False)
    assert _recount.saved == {}
