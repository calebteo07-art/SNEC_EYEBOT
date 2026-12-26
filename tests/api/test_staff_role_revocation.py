"""A staff token stops working the moment the account stops being staff.

The JWT lasts JWT_EXPIRE_HOURS (30 days by default) and carries the role it was issued
with. The guards trusted that role alone, so a demoted admin could still promote accounts,
and a removed trainer could still read every student's name and email, until it expired.
The supervisors table (plus SUPER_ADMIN_EMAIL) is the authority now, read per request.
"""
import importlib
import pkgutil
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api import routers
from tools.api.server import app
from tools.shared.jwt_utils import (
    _current_staff_role as real_lookup,   # taken before conftest's per-test stub goes in
    create_access_token,
    require_admin,
    require_staff,
)

client = TestClient(app)


@pytest.fixture(autouse=True)
def _use_the_real_lookup():
    with patch("tools.shared.jwt_utils._current_staff_role", new=real_lookup):
        yield


def _cookie(role: str, sub: str = "staff_1") -> dict:
    return {"eyebot_token": create_access_token(sub, role, "")}


@pytest.fixture
def account():
    """The caller's rows as the database holds them now. Default: no longer staff."""
    with patch("tools.shared.db.get_consent_by_student_id", new=AsyncMock(
                   return_value={"student_id": "staff_1", "email": "Staff@test.com"})) as consent, \
         patch("tools.shared.db.get_supervisor", new=AsyncMock(return_value=None)) as supervisor, \
         patch("tools.shared.db.get_all_supervisors", new=AsyncMock(   # the last-admin guard's read
                   return_value=[{"email": "boss@test.com", "role": "admin"}])):
        yield {"consent": consent, "supervisor": supervisor}


def _guarded(guard) -> list[tuple[str, str]]:
    """Every (method, path) whose dependencies include `guard`, from every router module.

    Not from app.routes: newer FastAPI lists an included router there as one opaque entry, so
    the scan was complete on 0.136 and empty on 0.168.
    """
    modules = [importlib.import_module(f"{routers.__name__}.{m.name}")
               for m in pkgutil.iter_modules(routers.__path__)]
    return sorted(
        (method, route.path.replace("{", "").replace("}", ""))
        for module in modules
        for route in module.router.routes
        if any(d.call is guard for d in route.dependant.dependencies)
        for method in route.methods
    )


def test_the_route_scan_finds_both_tiers():
    """An empty scan would make the two parametrised tests below pass by running nothing."""
    assert ("POST", "/api/admin/promote") in _guarded(require_admin)
    assert ("GET", "/api/admin/students") in _guarded(require_staff)


@pytest.mark.parametrize("method,path", _guarded(require_admin))
def test_a_demoted_admins_old_token_is_refused(method, path, account):
    r = client.request(method, path, cookies=_cookie("admin"))
    assert r.status_code == 403, f"{method} {path} -> {r.status_code}"
    account["supervisor"].assert_awaited_once_with("staff@test.com")


@pytest.mark.parametrize("method,path", _guarded(require_staff))
def test_a_removed_trainers_old_token_is_refused(method, path, account):
    r = client.request(method, path, cookies=_cookie("trainer"))
    assert r.status_code == 403, f"{method} {path} -> {r.status_code}"


def test_a_demoted_admin_cannot_promote_a_second_account(account):
    with patch("tools.shared.db.upsert_supervisor", new=AsyncMock()) as write:
        r = client.post("/api/admin/promote", json={"email": "mate@test.com", "new_role": "admin"},
                        cookies=_cookie("admin"))
    assert r.status_code == 403
    write.assert_not_awaited()


def test_an_admin_moved_to_trainer_keeps_staff_reads_only(account):
    account["supervisor"].return_value = {"email": "staff@test.com", "role": "trainer"}
    with patch("tools.shared.db.get_staff_roster", new=AsyncMock(return_value=[])):
        assert client.get("/api/admin/staff", cookies=_cookie("admin")).status_code == 200
    assert client.delete("/api/admin/promote/x@test.com", cookies=_cookie("admin")).status_code == 403


def test_a_current_admin_still_gets_in(account):
    account["supervisor"].return_value = {"email": "staff@test.com", "role": "admin"}
    with patch("tools.shared.db.upsert_supervisor", new=AsyncMock()), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()):
        r = client.post("/api/admin/promote", json={"email": "a@test.com", "new_role": "trainer"},
                        cookies=_cookie("admin"))
    assert r.status_code == 200, r.text


def test_the_super_admin_needs_no_supervisors_row(account, monkeypatch):
    monkeypatch.setenv("SUPER_ADMIN_EMAIL", " Staff@Test.com ")
    with patch("tools.shared.db.get_staff_roster", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.upsert_supervisor", new=AsyncMock()), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()):
        assert client.get("/api/admin/staff", cookies=_cookie("admin")).status_code == 200
        assert client.post("/api/admin/promote", json={"email": "a@test.com", "new_role": "trainer"},
                           cookies=_cookie("admin")).status_code == 200


def test_a_blank_super_admin_setting_matches_nobody(account, monkeypatch):
    """No consent row means no email, and "" must not equal an unset SUPER_ADMIN_EMAIL."""
    monkeypatch.delenv("SUPER_ADMIN_EMAIL", raising=False)
    account["consent"].return_value = None
    assert client.get("/api/admin/staff", cookies=_cookie("admin")).status_code == 403


@pytest.mark.parametrize("broken", ["consent", "supervisor"])
def test_an_unreadable_role_fails_closed(broken, account):
    account[broken].side_effect = RuntimeError("supabase down")
    with patch("tools.shared.db.get_staff_roster", new=AsyncMock(return_value=[])) as roster:
        r = client.get("/api/admin/staff", cookies=_cookie("admin"))
    assert r.status_code == 503
    roster.assert_not_awaited()


def test_a_student_token_is_refused_without_a_read(account):
    assert client.get("/api/admin/students", cookies=_cookie("student")).status_code == 403
    account["consent"].assert_not_awaited()
    account["supervisor"].assert_not_awaited()


# ── GET /api/progress/{student_id}: the same staff check, inline in chat.py ──────

def test_a_removed_trainer_cannot_read_a_students_progress(account):
    with patch("tools.api.routers.chat._get_progress", new=AsyncMock(return_value={})) as read:
        r = client.get("/api/progress/stu_9", cookies=_cookie("trainer"))
    assert r.status_code == 403
    read.assert_not_awaited()


def test_a_current_trainer_can_read_a_students_progress(account):
    account["supervisor"].return_value = {"email": "staff@test.com", "role": "supervisor"}
    with patch("tools.api.routers.chat._get_progress", new=AsyncMock(return_value={"ok": 1})):
        assert client.get("/api/progress/stu_9", cookies=_cookie("trainer")).status_code == 200


def test_a_student_reading_their_own_progress_costs_no_extra_read(account):
    with patch("tools.api.routers.chat._get_progress", new=AsyncMock(return_value={"ok": 1})):
        assert client.get("/api/progress/stu_9", cookies=_cookie("student", "stu_9")).status_code == 200
        assert client.get("/api/progress/stu_8", cookies=_cookie("student", "stu_9")).status_code == 403
    account["consent"].assert_not_awaited()
    account["supervisor"].assert_not_awaited()
