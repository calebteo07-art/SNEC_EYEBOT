"""The two league routes a signed-in account can call are capped per account.

The board is the heaviest read a student has (every profile, every consent row, and two
sealed weekly jobs behind it) and carried no cap at all, so one account in a loop could
hold the single worker. conftest resets the counters between tests.
"""
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)
pytestmark = pytest.mark.usefixtures("cohort_read_each_visit")


def _cookie(sub: str) -> dict:
    return {"eyebot_token": create_access_token(sub, "student", "OA")}


def _board(sub: str, role: str = "") -> int:
    return client.get("/api/leaderboard", params={"role": role} if role else None,
                      cookies=_cookie(sub)).status_code


def test_the_board_is_capped_per_account_not_per_address():
    with patch("tools.shared.db.get_active_leaderboard_profiles", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.get_all_consent", new=AsyncMock(return_value=[])):
        # Alternating the role filter must not mint a second budget.
        codes = [_board("lb_loop", "OA" if i % 2 else "") for i in range(32)]
        other = _board("lb_someone_else")
    assert codes[:30] == [200] * 30, codes
    assert codes[-1] == 429, codes
    assert other == 200, "one account's loop used up another's budget"


def test_preference_writes_are_capped_per_account():
    with patch("tools.shared.db.update_profile", new=AsyncMock()) as write:
        codes = [client.post("/api/leaderboard/prefs", json={"hidden": True},
                             cookies=_cookie("lb_prefs")).status_code for _ in range(12)]
        other = client.post("/api/leaderboard/prefs", json={"hidden": True},
                            cookies=_cookie("lb_prefs_other")).status_code
    assert codes[:10] == [200] * 10, codes
    assert codes[-1] == 429, codes
    assert other == 200
    assert write.await_count == 11
