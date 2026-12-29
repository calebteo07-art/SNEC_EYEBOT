"""A slow grade reaches the student, and one handover is graded once.

Next's proxy drops a request that sends nothing for 30 seconds. A grade may take 90 and its
coaching 30 more, and submit said nothing until both were done. The student read "the grader
didn't answer, submit again" while the attempt was stored and paid behind them, and the second
grade then paid nothing. Two in flight at once were both paid in full.

These drive the app over raw ASGI, because TestClient cannot see what was sent while the grade
was still running.
"""
import asyncio
import json
import threading
from contextlib import ExitStack
from unittest.mock import AsyncMock, patch

import pytest

from tools.api.server import app
from tools.cases.evaluate_response import GraderUnavailable
from tools.shared.jwt_utils import create_access_token

pytestmark = pytest.mark.asyncio

_CASE = {
    "case_id": "case_slow", "title": "Routine IOP check", "difficulty": "beginner",
    "topic": "nct_glaucoma_suspect", "estimated_minutes": 15,
    "patient": {"name": "Mr Tan", "age": 60, "presenting_complaint": "review"},
    "examination_findings": {}, "rubric": {},
}
_HANDOVER = {"messages": [{"role": "user", "content": "Good morning."}], "findings": "IOP 14 and 15.",
             "recommendation": "Hand over to the doctor.", "performed_steps": [1]}
_DOMAINS = {f"{d}_{k}": v for d in ("history", "investigations", "diagnosis", "management")
            for k, v in (("score", 8), ("feedback", "Good."))}


class _Submit:
    """One submit, which can be read while it is still running."""

    def __init__(self, handover=_HANDOVER):
        self.handover, self.sent, self.left = handover, [], asyncio.Event()

    @property
    def body(self) -> bytes:
        return b"".join(m.get("body", b"") for m in self.sent if m["type"] == "http.response.body")

    async def run(self):
        body = json.dumps(self.handover).encode()
        token = create_access_token("stu_slow", "student", "OA")
        scope = {
            "type": "http", "asgi": {"version": "3.0", "spec_version": "2.3"}, "http_version": "1.1",
            "method": "POST", "scheme": "http", "path": "/api/cases/case_slow/submit", "query_string": b"",
            "raw_path": b"/api/cases/case_slow/submit", "root_path": "",
            "client": ("127.0.0.1", 1), "server": ("t", 80),
            "headers": [(b"host", b"t"), (b"cookie", f"eyebot_token={token}".encode()),
                        (b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
        }
        unread = [{"type": "http.request", "body": body, "more_body": False}]

        async def receive():
            if unread:
                return unread.pop()
            await self.left.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            self.sent.append(message)

        await app(scope, receive, send)
        return self


class _Grader:
    def __init__(self):
        self.calls, self.may_answer, self.fails = 0, threading.Event(), False

    def __call__(self, *_a, **_k):
        self.calls += 1
        self.may_answer.wait(10)
        if self.fails:
            raise GraderUnavailable("quota")
        return dict(_DOMAINS)


@pytest.fixture
def station():
    grader = _Grader()
    with ExitStack() as es:
        p = es.enter_context
        p(patch.dict("tools.api.shared._case_cache", {"case_slow": _CASE}, clear=False))
        p(patch("tools.shared.db.get_profile", new=AsyncMock(return_value={"role": "OA"})))
        p(patch("tools.shared.db.get_case_results", new=AsyncMock(return_value=[])))
        p(patch("tools.api.routers.cases._station_checklist", return_value={
            "procedure_name": "NCT", "source": "checklist",
            "steps": [{"step_number": 1, "action": "Greet", "critical": False}]}))
        p(patch("tools.api.routers.cases.evaluate_case", new=grader))
        p(patch("tools.api.routers.cases.ask", return_value="{}"))
        p(patch("tools.api.keepalive.KEEPALIVE_S", 0.05))
        grader.paid = p(patch("tools.api.routers.cases._pay_station", new=AsyncMock(return_value=True)))
        grader.stored = p(patch("tools.api.routers.cases._persist_submit", new=AsyncMock()))
        yield grader


async def _until(true, timeout=5.0):
    for _ in range(int(timeout / 0.01)):
        if true():
            return True
        await asyncio.sleep(0.01)
    return False


async def test_a_slow_grade_keeps_the_connection_busy_and_arrives(station):
    job = _Submit()
    request = asyncio.create_task(job.run())
    kept_busy = await _until(lambda: len(job.body) >= 3)
    still_grading = not request.done()
    station.may_answer.set()
    await asyncio.wait_for(request, 10)
    assert kept_busy and still_grading, "nothing was sent while the grade ran, so the proxy hangs up on it"
    assert b"no-transform" in dict(job.sent[0]["headers"]).get(b"cache-control", b""), "gzip would hold it back"
    reply = json.loads(job.body)
    assert reply["result"]["history_score"] == 8 and reply["lumens_awarded"] > 0
    assert await _until(lambda: station.stored.await_count == 1)


async def test_a_grader_that_fails_late_still_says_so(station):
    """The status line has gone out as 200 by then, so the reply has to carry the failure."""
    station.fails = True
    job = _Submit()
    request = asyncio.create_task(job.run())
    assert await _until(lambda: len(job.body) >= 2)
    station.may_answer.set()
    await asyncio.wait_for(request, 10)
    reply = json.loads(job.body)
    assert reply["status"] == 503 and "result" not in reply
    station.paid.assert_not_awaited()
    station.stored.assert_not_awaited()


async def test_a_grader_that_fails_quickly_is_a_plain_503(station):
    station.fails = True
    station.may_answer.set()
    with patch("tools.api.keepalive.KEEPALIVE_S", 5):
        job = await _Submit().run()
    assert job.sent[0]["status"] == 503


async def test_the_same_handover_sent_twice_is_graded_and_paid_once(station):
    first, again = _Submit(), _Submit()
    one = asyncio.create_task(first.run())
    assert await _until(lambda: station.calls == 1)
    first.left.set()                                   # the phone lost its signal
    two = asyncio.create_task(again.run())
    await asyncio.sleep(0.1)
    station.may_answer.set()
    await asyncio.wait_for(asyncio.gather(one, two, return_exceptions=True), 10)
    late = await _Submit().run()                       # and once more after it was graded
    assert station.calls == 1
    assert station.paid.await_count == 1
    assert await _until(lambda: station.stored.await_count == 1)
    assert json.loads(again.body)["lumens_awarded"] == json.loads(late.body)["lumens_awarded"] > 0


async def test_a_handover_that_failed_can_really_be_sent_again(station):
    station.fails = True
    station.may_answer.set()
    await _Submit().run()
    station.fails = False
    assert json.loads((await _Submit().run()).body)["result"]
    assert station.calls == 2


async def test_a_changed_handover_is_graded_on_its_own_words(station):
    station.may_answer.set()
    await _Submit().run()
    await _Submit({**_HANDOVER, "recommendation": "Escalate now."}).run()
    assert station.calls == 2


async def test_a_grade_is_stored_after_the_student_leaves(station):
    job = _Submit()
    request = asyncio.create_task(job.run())
    assert await _until(lambda: len(job.body) >= 2)
    job.left.set()
    await asyncio.wait({request}, timeout=1)
    station.may_answer.set()
    assert await _until(lambda: station.stored.await_count == 1), "the attempt was lost with the connection"
