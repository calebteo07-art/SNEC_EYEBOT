"""The two staff-access writes refuse the changes no admin should be able to make.

POST /api/admin/promote:
1. Your own role. The console hides the moves on your own row, but a second tab (or a
   stale page) can still send the request, so the server has to say no too. "You" is the
   consent row of the JWT sub, never anything in the body.
2. The last admin made a trainer. With no admin left in `supervisors`, nobody can grant
   admin again from the console.

DELETE /api/admin/promote/{email} (removing staff access), the same two rules:
3. Your own access, and the last admin's. No page sends this request any more, but a
   hand-made one still can.

All are 409s with words an admin can read. A read the guard depends on failing is a 503
and no write: the guard never fails open.
"""
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)

CALLER_SUB = "admin_promote_guard"
CALLER_EMAIL = "me@test.com"
OWN_ROLE = "You can't change your own role."
LAST_ADMIN = "There must be at least one admin, so this admin can't be made a trainer."
OWN_ACCESS = "You can't remove your own access."
LAST_ADMIN_REMOVED = "There must be at least one admin, so this admin's access can't be removed."
GENERIC = "Operation failed. Please try again."


def _cookie() -> dict:
    return {"eyebot_token": create_access_token(CALLER_SUB, "admin", "")}


def _promote(email: str, new_role: str):
    return client.post("/api/admin/promote", json={"email": email, "new_role": new_role},
                       cookies=_cookie())


def _remove(path_email: str):
    return client.delete(f"/api/admin/promote/{path_email}", cookies=_cookie())


@pytest.fixture(autouse=True)
def db():
    """Every db call the endpoint can make, stubbed. The caller resolves to CALLER_EMAIL
    and `supervisors` holds the caller plus one other admin and a trainer, so a demotion
    is allowed unless a test says otherwise."""
    with patch("tools.shared.db.get_consent_by_student_id",
               new=AsyncMock(return_value={"student_id": CALLER_SUB, "email": CALLER_EMAIL})) as consent, \
         patch("tools.shared.db.get_all_supervisors", new=AsyncMock(return_value=[
             {"email": CALLER_EMAIL, "role": "admin"},
             {"email": "boss@test.com", "role": "admin"},
             {"email": "coach@test.com", "role": "trainer"},
         ])) as supervisors, \
         patch("tools.shared.db.get_supervisor", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.upsert_supervisor", new=AsyncMock()) as upsert, \
         patch("tools.shared.db.delete_supervisor", new=AsyncMock()) as delete, \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        yield {"consent": consent, "supervisors": supervisors, "upsert": upsert,
               "delete": delete, "audit": audit}


def _promote_audited(audit: AsyncMock) -> bool:
    return any(c.kwargs.get("action") == "promote" for c in audit.await_args_list)


def _demote_audited(audit: AsyncMock) -> bool:
    return any(c.kwargs.get("action") == "demote" for c in audit.await_args_list)


# ── 1. your own role ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("new_role", ["trainer", "admin"])
def test_own_role_change_is_refused(db, new_role):
    # Case and padding in the body must not slip past the comparison.
    r = _promote("  ME@Test.com ", new_role)
    assert r.status_code == 409, r.text
    assert r.json()["detail"] == OWN_ROLE
    db["upsert"].assert_not_awaited()
    assert not _promote_audited(db["audit"])


def test_own_email_is_resolved_from_the_jwt_sub(db):
    db["consent"].return_value = {"student_id": CALLER_SUB, "email": " Me@Test.COM "}
    r = _promote("me@test.com", "trainer")
    assert r.status_code == 409, r.text
    db["consent"].assert_awaited_once_with(CALLER_SUB)
    db["upsert"].assert_not_awaited()


@pytest.mark.parametrize("consent", [None, {"student_id": CALLER_SUB, "email": ""}])
def test_unresolvable_caller_fails_closed(db, consent):
    """Login always leaves a consent row carrying the login email (identity.py), so a JWT
    without one is an anomaly, and /api/auth/me hands the console a blank email for it: the
    page can't spot your own row either. Refusing is the only safe answer."""
    db["consent"].return_value = consent
    r = _promote("coach@test.com", "admin")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == GENERIC
    db["upsert"].assert_not_awaited()
    assert not _promote_audited(db["audit"])


def test_caller_identity_read_failure_is_503_and_no_write(db):
    db["consent"].side_effect = RuntimeError("supabase down")
    r = _promote("coach@test.com", "admin")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == GENERIC
    db["upsert"].assert_not_awaited()
    assert not _promote_audited(db["audit"])


# ── 2. the last admin ────────────────────────────────────────────────────────

def test_demoting_the_only_admin_is_refused(db):
    # Stored in mixed case on purpose: the target match must not miss it.
    db["supervisors"].return_value = [
        {"email": "Boss@Test.com", "role": "admin"},
        {"email": "coach@test.com", "role": "trainer"},
        # A legacy row signs in as a trainer (auth._normalise_staff_role), so it is no admin.
        {"email": "old@test.com", "role": "supervisor"},
        # No address, no sign-in: not another admin.
        {"email": "", "role": "admin"},
    ]
    r = _promote("boss@test.com", "trainer")
    assert r.status_code == 409, r.text
    assert r.json()["detail"] == LAST_ADMIN
    db["upsert"].assert_not_awaited()
    assert not _promote_audited(db["audit"])


def test_demoting_an_admin_when_another_admin_exists_succeeds(db):
    r = _promote("Boss@test.com", "trainer")
    assert r.status_code == 200, r.text
    db["upsert"].assert_awaited_once_with("boss@test.com", role="trainer")
    kw = db["audit"].call_args.kwargs
    assert kw["action"] == "promote"
    assert kw["actor"] == CALLER_SUB
    assert kw["target"] == "boss@test.com"


def test_admin_count_read_failure_is_503_and_no_write(db):
    db["supervisors"].side_effect = RuntimeError("supabase down")
    r = _promote("boss@test.com", "trainer")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == GENERIC
    db["upsert"].assert_not_awaited()
    assert not _promote_audited(db["audit"])


# ── regressions: ordinary promotions still go through ────────────────────────

def test_promoting_a_student_to_trainer_still_succeeds(db):
    # Not in supervisors at all, so the last-admin rule has nothing to protect.
    r = _promote("Student@test.com", "trainer")
    assert r.status_code == 200, r.text
    db["upsert"].assert_awaited_once_with("student@test.com", role="trainer")
    assert _promote_audited(db["audit"])


def test_demoting_a_trainer_alone_in_the_table_is_not_a_last_admin_case(db):
    db["supervisors"].return_value = [{"email": "coach@test.com", "role": "trainer"}]
    r = _promote("coach@test.com", "trainer")
    assert r.status_code == 200, r.text
    db["upsert"].assert_awaited_once_with("coach@test.com", role="trainer")


def test_making_someone_admin_does_not_depend_on_the_admin_count(db):
    # The last-admin rule only guards a move to trainer; granting admin can't strand anyone.
    db["supervisors"].side_effect = RuntimeError("supabase down")
    r = _promote("coach@test.com", "admin")
    assert r.status_code == 200, r.text
    db["upsert"].assert_awaited_once_with("coach@test.com", role="admin")
    assert _promote_audited(db["audit"])


def test_invalid_role_is_still_a_400_before_any_read(db):
    r = _promote("coach@test.com", "overlord")
    assert r.status_code == 400
    db["consent"].assert_not_awaited()
    db["supervisors"].assert_not_awaited()
    db["upsert"].assert_not_awaited()


# ── 3. removing staff access (DELETE /api/admin/promote/{email}) ─────────────

@pytest.mark.parametrize("path_email", ["ME@Test.com", "%20me@test.com%20"])
def test_removing_your_own_access_is_refused(db, path_email):
    # Case and padding in the path must not slip past the comparison.
    r = _remove(path_email)
    assert r.status_code == 409, r.text
    assert r.json()["detail"] == OWN_ACCESS
    db["delete"].assert_not_awaited()
    assert not _demote_audited(db["audit"])


def test_remove_resolves_you_from_the_jwt_sub(db):
    db["consent"].return_value = {"student_id": CALLER_SUB, "email": " Me@Test.COM "}
    r = _remove("me@test.com")
    assert r.status_code == 409, r.text
    db["consent"].assert_awaited_once_with(CALLER_SUB)
    db["delete"].assert_not_awaited()


@pytest.mark.parametrize("consent", [None, {"student_id": CALLER_SUB, "email": ""}])
def test_remove_with_an_unresolvable_caller_fails_closed(db, consent):
    db["consent"].return_value = consent
    r = _remove("coach@test.com")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == GENERIC
    db["delete"].assert_not_awaited()
    assert not _demote_audited(db["audit"])


def test_remove_caller_identity_read_failure_is_503_and_no_write(db):
    db["consent"].side_effect = RuntimeError("supabase down")
    r = _remove("coach@test.com")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == GENERIC
    db["delete"].assert_not_awaited()
    assert not _demote_audited(db["audit"])


def test_removing_the_only_admin_is_refused(db):
    db["supervisors"].return_value = [
        {"email": "Boss@Test.com", "role": "admin"},
        {"email": "coach@test.com", "role": "trainer"},
        {"email": "old@test.com", "role": "supervisor"},  # signs in as a trainer
        {"email": "", "role": "admin"},                    # no address, no sign-in
    ]
    r = _remove("boss@test.com")
    assert r.status_code == 409, r.text
    assert r.json()["detail"] == LAST_ADMIN_REMOVED
    db["delete"].assert_not_awaited()
    assert not _demote_audited(db["audit"])


def test_removing_an_admin_when_another_admin_exists_succeeds(db):
    r = _remove("%20Boss@test.com%20")
    assert r.status_code == 200, r.text
    db["delete"].assert_awaited_once_with("boss@test.com")
    kw = db["audit"].call_args.kwargs
    assert kw["action"] == "demote"
    assert kw["actor"] == CALLER_SUB
    assert kw["target"] == "boss@test.com"


def test_removing_a_trainer_still_succeeds(db):
    r = _remove("Coach@test.com")
    assert r.status_code == 200, r.text
    db["delete"].assert_awaited_once_with("coach@test.com")
    assert _demote_audited(db["audit"])


def test_removing_a_trainer_alone_in_the_table_is_not_a_last_admin_case(db):
    db["supervisors"].return_value = [{"email": "coach@test.com", "role": "trainer"}]
    r = _remove("coach@test.com")
    assert r.status_code == 200, r.text
    db["delete"].assert_awaited_once_with("coach@test.com")


def test_remove_admin_count_read_failure_is_503_and_no_write(db):
    # The guard can't tell an admin from a trainer without the table, so it refuses both.
    db["supervisors"].side_effect = RuntimeError("supabase down")
    r = _remove("coach@test.com")
    assert r.status_code == 503, r.text
    assert r.json()["detail"] == GENERIC
    db["delete"].assert_not_awaited()
    assert not _demote_audited(db["audit"])
