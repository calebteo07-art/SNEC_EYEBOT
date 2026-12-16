"""GET /api/admin/staff marks the built-in admin's row (`builtin`) for admins only.

Only Accounts reads the flag, to offer that row no moves, and Accounts is admin-only.
Trainers read the staff list too (the Students cabinet's Staff drawer, and to keep staff
out of every student count), but they have no use for which account is the built-in one,
so their rows never carry the key (my call, 2026-12-16).
"""
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)

ROWS = [
    {"student_id": "", "full_name": "", "email": "root@test.com", "role": "admin",
     "status": "pending", "session_count": 0, "streak": 0, "last_active": "", "builtin": True},
    {"student_id": "t1", "full_name": "Coach Lim", "email": "coach@test.com", "role": "trainer",
     "status": "active", "session_count": 3, "streak": 1, "last_active": "", "builtin": False},
]


def _get(role: str):
    with patch("tools.shared.db.get_staff_roster", new=AsyncMock(return_value=[dict(r) for r in ROWS])):
        return client.get("/api/admin/staff",
                          cookies={"eyebot_token": create_access_token(f"staff_{role}", role, "")})


def test_admin_rows_carry_the_builtin_flag():
    r = _get("admin")
    assert r.status_code == 200, r.text
    staff = r.json()["staff"]
    assert [s["builtin"] for s in staff] == [True, False]


def test_trainer_rows_never_carry_the_builtin_flag():
    r = _get("trainer")
    assert r.status_code == 200, r.text
    staff = r.json()["staff"]
    assert len(staff) == 2
    assert all("builtin" not in s for s in staff), staff
    # Everything else is unchanged.
    assert staff[1]["full_name"] == "Coach Lim" and staff[1]["role"] == "trainer"
