"""A tutor conversation never becomes too long to continue, or to save.

Both request models carried `max_length=100`, which pydantic enforces before the handler runs.
The client sends the whole thread every time, so question 51 was a 422 that every retry repeated,
and the session behind it never reached chat_sessions either. The stations hit the same wall and
answer it with `_bounded`: shed the middle and say so.
"""
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)


@pytest.fixture(autouse=True)
def _question_tally():
    """An answered question is counted on the profile afterwards; not what this file is about."""
    with patch("tools.api.routers.chat.count_tutor_question", new=AsyncMock()):
        yield


def _thread(exchanges: int) -> list[dict]:
    out = []
    for i in range(exchanges):
        out += [{"role": "user", "content": f"cornea question {i}"},
                {"role": "assistant", "content": f"answer {i}"}]
    return out


@pytest.fixture
def ask():
    """Post to the tutor and return (status, the messages the model was given)."""
    sent = {}

    def _stream(**kw):
        sent.update(kw)
        yield "fine"

    def _post(messages):
        r = client.post("/api/chat", json={"messages": messages},
                        cookies={"eyebot_token": create_access_token("stu_1", "student", "OA")})
        return r.status_code, sent.get("messages")

    with patch("tools.api.routers.chat.stream_ask", new=_stream), \
         patch("tools.api.routers.chat.get_profile", new=AsyncMock(return_value={"role": "OA"})), \
         patch("tools.api.shared._student_context_block", new=AsyncMock(return_value="")), \
         patch("tools.api.routers.chat.get_or_create_context_cache", return_value=None):
        yield _post


@pytest.mark.parametrize("exchanges", [50, 51, 199])
def test_the_model_gets_the_whole_thread_past_fifty_questions(ask, exchanges):
    thread = _thread(exchanges) + [{"role": "user", "content": "and the cornea now?"}]
    status, given = ask(thread)
    assert status == 200
    assert [m["content"] for m in given] == [m["content"] for m in thread]


def test_a_very_long_thread_sheds_its_middle_and_says_so(ask):
    status, given = ask(_thread(400) + [{"role": "user", "content": "and the cornea now?"}])
    assert status == 200
    assert len(given) == 400
    assert given[0]["content"] == "cornea question 0"
    assert given[-1]["content"] == "and the cornea now?"
    assert any("earlier messages omitted" in m["content"] for m in given)


def test_a_picture_on_the_last_message_survives_the_shedding(ask):
    import base64
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 20).decode()
    status, given = ask(_thread(400) + [
        {"role": "user", "content": "what is this?", "images": [{"mime": "image/png", "data": png}]}])
    assert status == 200
    assert given[-1]["images"]


def test_one_over_long_message_is_cut_not_a_dead_end(ask):
    """An image reply may run to 8192 tokens, so a reply of ours can be longer than the 8000
    characters a message may have. It then sits in the thread and refuses every later turn."""
    status, given = ask([{"role": "user", "content": "cornea?"},
                         {"role": "assistant", "content": "a" * 9000},
                         {"role": "user", "content": "and then?"}])
    assert status == 200
    assert len(given[1]["content"]) == 8000


def test_a_refused_nric_does_not_reach_the_model_on_the_next_question(ask):
    """The refused message stays in the thread, and the whole thread is sent every time."""
    status, given = ask([{"role": "user", "content": "Patient NRIC S1234567D, can I dilate?"},
                         {"role": "assistant", "content": "Please leave out NRIC numbers."},
                         {"role": "user", "content": "can I dilate this patient?"}])
    assert status == 200
    assert "S1234567D" not in str(given)
    assert "can I dilate?" in given[0]["content"]


@pytest.mark.parametrize("exchanges", [51, 400])
def test_a_long_session_is_still_saved(exchanges):
    with patch("tools.shared.db.insert_session", new=AsyncMock()) as row, \
         patch("tools.api.routers.chat.update_profile", new=AsyncMock()):
        r = client.post("/api/end-session", json={"messages": _thread(exchanges), "topic": "Cornea"},
                        cookies={"eyebot_token": create_access_token("stu_1", "student", "OA")})
    assert r.status_code == 200
    assert row.await_args.kwargs["topic"] == "Cornea"
    assert row.await_args.kwargs["summary"] == f"answer {exchanges - 1}"
