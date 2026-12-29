"""A trainer reads a station by its title and patient, never by `case_oa_003`.

`case_progress` stores only `case_id`, so both staff reads of one student's attempts must
join the case library before the row leaves the server. The names are an addition: a case
the library no longer has, or an index that failed to build, costs the names and nothing
else, and the screen falls back to the id.
"""
import contextlib
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tests.api.test_admin_student_detail import _detail_patches
from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)

INDEX = {"c1": {"topic": "Tonometry", "title": "Routine Glaucoma Follow-Up", "patient": "Mr Rajasekaran s/o Pillai"}}
ROWS = [
    {"case_id": "c1", "total_score": 30, "passed": True, "score_100": 72, "completed_at": "2026-12-01T00:00:00Z"},
    {"case_id": "gone", "total_score": 20, "passed": False, "score_100": 40, "completed_at": "2026-12-02T00:00:00Z"},
]


def _rows(path: str, key: str, index) -> list[dict]:
    with contextlib.ExitStack() as es:
        for p in _detail_patches() + [
            patch("tools.shared.db.get_case_results", new=AsyncMock(return_value=ROWS)),
            patch("tools.api.routers.admin.get_case_index", new=index),
        ]:
            es.enter_context(p)
        r = client.get(f"/api/admin/student/s1/{path}",
                       cookies={"eyebot_token": create_access_token("user_001", "admin", "OA")})
    assert r.status_code == 200, r.text
    return r.json()[key]


READS = [("detail", "cases"), ("attempts", "attempts")]


@pytest.mark.parametrize("path,key", READS)
def test_each_attempt_carries_its_title_and_patient(path, key):
    known, gone = _rows(path, key, AsyncMock(return_value=INDEX))
    assert known["case_id"] == "c1"
    assert known["case_title"] == "Routine Glaucoma Follow-Up"
    assert known["patient_name"] == "Mr Rajasekaran s/o Pillai"
    # A case the library no longer has: the id alone, with no invented or blank name.
    assert gone["case_id"] == "gone" and "case_title" not in gone and "patient_name" not in gone


@pytest.mark.parametrize("path,key", READS)
def test_a_failed_index_costs_the_names_and_nothing_else(path, key):
    rows = _rows(path, key, AsyncMock(side_effect=TimeoutError("wedged filesystem")))
    assert [r["case_id"] for r in rows] == ["c1", "gone"]
    assert all("case_title" not in r for r in rows)
