import pytest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tools.api.server import app
from tools.cases.log_case_completion import log_case_completion
from tools.shared.jwt_utils import create_access_token


@pytest.mark.asyncio
async def test_log_case_completion_passes_rich_grade_through():
    captured = {}

    async def _insert(**kwargs):
        captured.update(kwargs)

    with patch("tools.cases.log_case_completion.db.insert_case_result", new=_insert):
        await log_case_completion(
            "stu-001", "case_x", 32, True,
            score_100=80, safe=True, consult_technique=24, judgement_safety=24,
            missed_critical=["Measure IOP"], coaching={"focus": "escalate sooner"},
            checklist_coverage=32, grade_scale=2,
        )
    assert captured["score_100"] == 80
    assert captured["safe"] is True
    assert captured["consult_technique"] == 24
    assert captured["judgement_safety"] == 24
    assert captured["missed_critical"] == ["Measure IOP"]
    assert captured["coaching"] == {"focus": "escalate sooner"}
    # The 40-point bucket and the scheme stamp that keeps /30 rows readable next to /50 ones.
    assert captured["checklist_coverage"] == 32
    assert captured["grade_scale"] == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("failures, saved", [(0, True), (2, True), (99, False)])
async def test_a_graded_attempt_is_tried_again_and_its_loss_is_never_silent(failures, saved):
    """The student has been shown their grade by now. A lost row puts the patient back in the
    queue and hides the attempt from staff, and it used to leave a line only in a file that
    nobody reads."""
    tries = []

    async def _insert(**kwargs):
        tries.append(kwargs)
        if len(tries) <= failures:
            raise RuntimeError("Server disconnected")

    with patch("tools.cases.log_case_completion.db.insert_case_result", new=_insert), \
         patch("tools.cases.log_case_completion._RETRY_WAITS", (0, 0), create=True):
        if saved:
            await log_case_completion("stu-001", "case_x", 32, True, score_100=80)
        else:
            with pytest.raises(RuntimeError):
                await log_case_completion("stu-001", "case_x", 32, True, score_100=80)
    assert len(tries) == min(failures + 1, 3)
    assert all(t["score_100"] == 80 for t in tries)


@pytest.mark.asyncio
async def test_a_conversation_that_did_not_save_is_not_reported_as_logged():
    from tools.chatbot.log_session import log_session
    with patch("tools.shared.db.insert_session", new=AsyncMock(side_effect=RuntimeError("down"))):
        with pytest.raises(RuntimeError):
            await log_session("stu-001", [{"role": "assistant", "content": "Hello"}])


def test_leaving_the_tutor_still_works_when_the_conversation_did_not_save(caplog):
    client = TestClient(app)
    with patch("tools.shared.db.insert_session", new=AsyncMock(side_effect=RuntimeError("down"))), \
         patch("tools.api.routers.chat.update_profile", new=AsyncMock()), caplog.at_level("ERROR"):
        r = client.post("/api/end-session", json={"messages": [{"role": "user", "content": "Hi"}], "topic": "Hi"},
                        cookies={"eyebot_token": create_access_token("stu-001", "student", "OA")})
    assert r.status_code == 200, r.text
    assert r.json()["session_id"] == ""
    assert "session NOT logged" in caplog.text
