"""A station with no critical step has not checked anyone's safety, and must not say it did.

`safe` was "no critical step missed", which is also true when there was none to miss. So a
student who pressed on a ruptured globe read "Safety check passed", and their trainer "Safe".
"""
from unittest.mock import AsyncMock, patch

import pytest

from tools.api.routers.cases import DomainScore, _persist_submit
from tools.cases.station_score import compute_station_score

_DOMAINS = {"history": 8, "investigations": 8, "diagnosis": 8, "management": 8}


def _score(critical, performed):
    steps = [{"step_number": n, "action": f"step {n}", "critical": critical and n == 1} for n in (1, 2, 3)]
    return compute_station_score(_DOMAINS, steps, performed)


def test_no_critical_step_is_neither_safe_nor_unsafe():
    s = _score(critical=False, performed=[1, 2, 3])
    assert s["safe"] is None
    assert s["breakdown"]["judgement"]["capped"] is False


def test_it_costs_the_student_nothing():
    assert _score(False, [1, 2, 3])["score_100"] == _score(True, [1, 2, 3])["score_100"]


def test_a_critical_step_still_decides_it():
    assert _score(True, [1])["safe"] is True
    assert _score(True, [2, 3])["safe"] is False


def test_the_reply_can_carry_it():
    assert DomainScore.model_fields["safe"].annotation == (bool | None)


@pytest.mark.asyncio
@pytest.mark.parametrize("critical, performed, stored", [(False, [1], None), (True, [1], True), (True, [2], False)])
async def test_the_trainer_is_not_told_safe_either(critical, performed, stored):
    log = AsyncMock()
    with patch("tools.api.routers.cases.log_session", new=AsyncMock()), \
         patch("tools.api.routers.cases.log_case_completion", new=log):
        await _persist_submit(student_id="s", case={"title": "t"}, case_id="c", messages=[],
                              score=_score(critical, performed), award=0, gaps=([], []), passed=True,
                              coaching={}, checklist_detail=[], paid=True)
    assert log.await_args.kwargs["safe"] is stored
