# tests/api/test_flashcard_check_never_schedules.py
"""The typed-answer grade never schedules a card.

`/api/flashcards/check` once took a `card_id` with the card's SM-2 numbers and wrote
a new schedule from them. The screen never sent an id, so the write never ran for a
student; what it left open was a request that could re-plan any card, anyone's, from
numbers of its own choosing. Deck completion is the one place a card is scheduled.
A typed answer is graded and that is all.
"""
import re
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tools.api.routers import student
from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)
_TOOLS = Path(__file__).resolve().parents[2] / "tools"
_GRADE = '{"score": 100, "feedback": "spot on"}'
_ANSWER = {"question": "Normal IOP range?", "student_answer": "10 to 21 mmHg",
           "correct_answer": "10-21 mmHg"}
_SCHEDULE_WRITES = ("update_card_sm2", "update_card_schedule")


def _cookie():
    return {"eyebot_token": create_access_token("stu_sm2", "student", "OA")}


def _check(body):
    """Post a typed answer with every scheduling write watched."""
    spies = {name: AsyncMock() for name in _SCHEDULE_WRITES}
    with patch("tools.api.routers.student.ask", return_value=_GRADE), \
         patch.multiple("tools.api.routers.student", **spies):
        r = client.post("/api/flashcards/check", json=body, cookies=_cookie())
    return r, spies


def test_a_typed_answer_is_graded():
    r, _ = _check(_ANSWER)
    assert r.status_code == 200
    assert r.json()["score"] == 100 and r.json()["feedback"] == "spot on"


def test_a_card_id_in_the_request_schedules_nothing():
    r, spies = _check({**_ANSWER, "card_id": "someone-elses-card",
                       "repetitions": 4, "easiness": 2.6, "interval_days": 50})
    # The old fields are ignored, not refused: an older client still gets its grade.
    assert r.status_code == 200 and r.json()["score"] == 100
    for name, spy in spies.items():
        assert spy.await_count == 0, name


def test_the_request_has_no_scheduling_fields():
    assert set(student.FlashcardCheckRequest.model_fields) == {
        "question", "student_answer", "correct_answer"}


def test_a_card_is_scheduled_by_deck_completion_and_by_a_missed_check_in_only():
    """Every call of a schedule write in the app sits in `/api/flashcards/complete`, but for
    the one in the store's `queue_missed_card`: a check-in miss comes back tomorrow."""
    call = re.compile(r"\b(?:%s)\(" % "|".join(_SCHEDULE_WRITES))
    define = re.compile(r"^async def (?:%s)\(" % "|".join(_SCHEDULE_WRITES), re.M)
    callers = {}
    for path in sorted(_TOOLS.rglob("*.py")):
        text = path.read_text(encoding="utf-8")
        if n := len(call.findall(text)) - len(define.findall(text)):
            callers[path.relative_to(_TOOLS).as_posix()] = n
    assert callers == {"api/routers/student.py": 2, "flashcards/flashcard_store.py": 1}
    store = (_TOOLS / "flashcards" / "flashcard_store.py").read_text(encoding="utf-8")
    queue = store.index("async def queue_missed_card(")
    assert [found.start() > queue for found in call.finditer(store)
            if not define.match(store, found.start() - len("async def "))] == [True]

    source = (_TOOLS / "api" / "routers" / "student.py").read_text(encoding="utf-8")
    start = source.index('@router.post("/api/flashcards/complete"')
    end = source.index("\n@router.", start + 1)
    for found in call.finditer(source):
        assert start <= found.start() < end, source[found.start():found.start() + 40]


def test_no_worker_task_schedules_a_card():
    assert not (_TOOLS / "workers" / "tasks" / "sm2_review.py").exists()
    celery_app = (_TOOLS / "workers" / "celery_app.py").read_text(encoding="utf-8")
    assert "sm2_review" not in celery_app
