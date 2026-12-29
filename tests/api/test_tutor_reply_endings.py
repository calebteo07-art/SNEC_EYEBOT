"""How a tutor reply ends: whole, cut off, or never started, and what each one counts for.

A stream that died after its first words used to end exactly like one that finished: the client
swallowed the error, chat.py swallowed it again, and half an answer about a patient was saved as
the answer. And "Ask the tutor 2 questions" counted finished conversations, so a student who asked
twenty in one sitting was told they had asked one.
"""
import json
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared import gemini_client
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)
TODAY = date(2026, 12, 29)


# ── the client: a cut stream is only silent when nobody asked to hear about it ──────

def _chunks(*texts, finish="STOP", dies=False):
    def _stream(**_):
        for i, text in enumerate(texts):
            done = i == len(texts) - 1 and not dies
            yield SimpleNamespace(text=text, candidates=[SimpleNamespace(
                finish_reason=SimpleNamespace(name=finish) if done else None)])
        if dies:
            raise ConnectionError("reset by peer")
    return _stream


def _stream(make, **kw):
    sdk = MagicMock()
    sdk.models.generate_content_stream = make
    got = []
    with patch.object(gemini_client, "MOCK_MODE", False), \
         patch.object(gemini_client, "_ensure_sdk_clients", return_value=[sdk]):
        try:
            for text in gemini_client.stream_ask("s", [{"role": "user", "content": "q"}], **kw):
                got.append(text)
        except gemini_client.ReplyCutOff:
            return got, True
    return got, False


@pytest.mark.parametrize("make", [
    _chunks("Drain ", "the ", dies=True),
    _chunks("Drain ", "the ", finish="MAX_TOKENS"),
    _chunks("Drain ", "the ", finish="SAFETY"),
])
def test_a_cut_stream_is_reported_after_the_words_that_arrived(make):
    assert _stream(make, report_cut_off=True) == (["Drain ", "the "], True)
    # The station's patient has not asked: it still ends quietly, as it did.
    assert _stream(make) == (["Drain ", "the "], False)


def test_a_whole_reply_is_not_called_cut():
    assert _stream(_chunks("Fine."), report_cut_off=True) == (["Fine."], False)


# ── the endpoint ────────────────────────────────────────────────────────────────────

@pytest.fixture
def ask():
    """Ask one question; `reply` is a generator function standing in for the model.
    Returns (the events before [DONE], the daily_state writes)."""
    profile = {"role": "OA", "daily_state": {}, "daily_state_date": ""}
    saved = []

    async def _save(_sid, **fields):
        saved.append(fields)
        profile.update(fields)

    def _post(reply, text="what does the cornea do?", cache=None):
        saved.clear()
        with patch("tools.api.routers.chat.stream_ask", new=reply), \
             patch("tools.api.routers.chat.get_or_create_context_cache", return_value=cache):
            r = client.post("/api/chat", json={"messages": [{"role": "user", "content": text}]},
                            cookies={"eyebot_token": create_access_token("stu_1", "student", "OA")})
        lines = [ln[6:] for ln in r.text.splitlines() if ln.startswith("data: ")]
        assert lines[-1] == "[DONE]"
        return [json.loads(ln) for ln in lines[:-1]], list(saved)

    with patch("tools.api.routers.chat.get_profile", new=AsyncMock(return_value={"role": "OA"})), \
         patch("tools.api.shared._student_context_block", new=AsyncMock(return_value="")), \
         patch("tools.profile.update_profile.get_profile", new=AsyncMock(side_effect=lambda *a, **k: dict(profile))), \
         patch("tools.profile.update_profile.app_today", return_value=TODAY), \
         patch("tools.shared.db.update_profile", new=_save), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()):
        yield _post


def _whole(**_):
    yield "It bends light."


def _cut(**_):
    yield "It bends "
    raise gemini_client.ReplyCutOff("reset by peer")


def _down(**_):
    raise ConnectionError("no route")
    yield


def _broken(**_):
    yield "It bends "
    raise RuntimeError("quota_exceeded")


@pytest.mark.parametrize("cache", [None, "cachedContents/1"])
@pytest.mark.parametrize("reply", [_cut, _broken])
def test_a_reply_that_stops_half_way_says_so(ask, reply, cache):
    events, saved = ask(reply, cache=cache)
    assert events == [{"text": "It bends "}, {"cut_off": True}]
    assert saved == [], "half an answer is not a question answered"


def test_a_reply_that_never_started_is_marked_as_one_to_ask_again(ask):
    events, saved = ask(_down)
    assert len(events) == 1 and events[0]["failed"] is True and events[0]["text"]
    assert saved == []


def test_a_reply_with_no_words_in_it_is_a_failed_one(ask):
    events, saved = ask(lambda **_: iter(()))
    assert events[0]["failed"] is True
    assert saved == []


def test_each_answered_question_counts_towards_the_quest(ask):
    for asked in (1, 2, 3):
        events, saved = ask(_whole)
        assert events == [{"text": "It bends light."}]
        assert len(saved) == 1
        # Only these two: the points for the same question are being written at the same time,
        # and every value in that write is worked out from its own read.
        assert set(saved[0]) == {"daily_state", "daily_state_date", "unless_changed_since"}
        assert saved[0]["daily_state"]["activity"]["tutor"] == asked
        assert saved[0]["daily_state_date"] == TODAY.isoformat()


def test_a_refused_question_does_not_count(ask):
    _, saved = ask(_whole, text="write a poem about cataracts")
    assert saved == []


def test_an_uncountable_question_is_still_answered(ask):
    with patch("tools.profile.update_profile.get_profile", new=AsyncMock(side_effect=RuntimeError("down"))):
        events, saved = ask(_whole)
    assert events == [{"text": "It bends light."}] and saved == []


@pytest.mark.asyncio
async def test_ending_the_conversation_adds_a_session_and_not_another_question():
    from tools.profile.update_profile import update_profile
    row = {"role": "OA", "session_count": 2}
    with patch("tools.profile.update_profile.get_profile", new=AsyncMock(return_value=row)), \
         patch("tools.shared.db.update_profile", new=AsyncMock()) as save:
        await update_profile("stu_1", source="tutor")
    assert save.call_args.kwargs["session_count"] == 3
    assert save.call_args.kwargs["daily_state"]["activity"]["tutor"] == 0
