"""The patients the first-login tour calls in can really be called in by a brand-new student.

The tour ends on one patient per role (frontend/src/components/tour/lines.ts). A case that later
moves to a harder tier, another role or another file name would turn the tour's last button into a
quiet dead end, so the ids are read from that file and opened here through the real routes, with
the real case files, as a student who has done nothing yet and has no Lumens.
"""
import re
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

LINES = Path(__file__).parents[2] / "frontend" / "src" / "components" / "tour" / "lines.ts"
IDS = re.findall(r'caseId: "([^"]+)"', LINES.read_text(encoding="utf-8"))
BY_ROLE = {role: next((i for i in IDS if i.startswith(prefix)), None)
           for role, prefix in (("OA", "case_psa_"), ("PSA", "case_psa_"), ("OT", "case_ot_"))}


def _client(role: str) -> TestClient:
    client = TestClient(app)
    client.cookies.set("eyebot_token", create_access_token("new-student", "student", role))
    return client


@pytest.mark.parametrize("role", ["OA", "PSA", "OT"])
def test_a_new_student_can_open_the_tours_patient(role):
    case_id = BY_ROLE[role]
    assert case_id, f"the tour names no patient for {role}"
    new = {"student_id": "new-student", "role": role, "xp": 0, "coins_earned": 0}
    with patch("tools.api.routers.cases.get_profile", AsyncMock(return_value=new)), \
         patch("tools.api.routers.cases.get_case_progress", AsyncMock(return_value={})):
        client = _client(role)
        listed = client.get("/api/cases")
        assert listed.status_code == 200, listed.text
        row = next((c for c in listed.json()["cases"] if c["case_id"] == case_id), None)
        assert row is not None, f"{role} is never shown {case_id}"
        assert row["locked"] is False and row["completed"] is False
        opened = client.get(f"/api/cases/{case_id}")
        assert opened.status_code == 200, opened.text
        assert opened.json()["patient"]["name"] == row["patient"]["name"]
