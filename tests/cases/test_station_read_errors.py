"""A database blip at a station is an error, never a different station.

The checklist read answered an error with "no such checklist", so a station that opened
during a blip was built from the case's marking rubric. Only good reads are cached, so the
examiner and the grade then used the real checklist, and the step numbers the student had
ticked meant other steps. A blip at submit was worse: no steps at all scores the whole 40
checklist points and finds nothing unsafe.
"""
from contextlib import ExitStack
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.kb import search
from tools.shared.jwt_utils import create_access_token

_CASE = {
    "case_id": "case_blip", "title": "Routine IOP check", "difficulty": "beginner",
    "topic": "nct_glaucoma_suspect", "estimated_minutes": 15,
    "patient": {"name": "Mr Tan", "age": 60, "presenting_complaint": "review"},
    "examination_findings": {}, "rubric": {"history": {"key_points": ["Asks about compliance"]}},
}
_TURN = {"messages": [{"role": "user", "content": "Good morning."}]}
_CALLS = {
    "opening": ("GET", "station", None),
    "the examiner": ("POST", "observe", {**_TURN, "already_ticked": []}),
    "a procedure": ("POST", "action", {"action_label": "Measure IOP", "technique": "Chin on the rest",
                                       "finding": "", "satisfies_steps": [2]}),
    "the grade": ("POST", "submit", {**_TURN, "findings": "IOP normal.", "recommendation": "Hand over.",
                                     "performed_steps": [1, 2]}),
}


def _call(what):
    method, route, body = _CALLS[what]
    return TestClient(app, raise_server_exceptions=False).request(
        method, f"/api/cases/case_blip/{route}", json=body,
        cookies={"eyebot_token": create_access_token("stu_blip", "student", "OA")})


@pytest.fixture
def station():
    with ExitStack() as es:
        es.enter_context(patch.dict("tools.api.shared._case_cache", {"case_blip": _CASE}, clear=False))
        es.enter_context(patch("tools.shared.db.get_profile", new=AsyncMock(return_value={"role": "OA"})))
        yield es


def _down(*_a, **_k):
    raise RuntimeError("Server disconnected")


@pytest.mark.parametrize("what", _CALLS)
def test_a_checklist_that_could_not_be_read_is_never_swapped_for_another(station, what):
    station.enter_context(patch.object(search, "_SUPABASE_ENABLED", True))
    station.enter_context(patch("tools.kb.supabase_client.get_client", new=_down))
    graded = station.enter_context(patch("tools.api.routers.cases.evaluate_case"))
    r = _call(what)
    assert r.status_code == 503, r.text
    graded.assert_not_called()
