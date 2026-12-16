"""Durable audit trail for admin privilege-lifecycle actions (migration 014).

Every access/authority change — approve student, create staff, promote, demote,
unapprove — must write a durable audit_events row via db.insert_audit_event, attributed
to the acting admin (JWT sub, never the body). Previously these mutated access/authority
with zero attribution. Audit is best-effort, so these assert the WIRING (the call + its
args), patching db.insert_audit_event rather than hitting the DB.
"""
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)


def _admin() -> dict:
    return {"eyebot_token": create_access_token("user_001", "admin", "OA")}


def _approve_stubs():
    """Stub every DB/side-effect the approve path touches so only the audit call is real."""
    return patch.multiple(
        "tools.shared.db",
        get_approved=AsyncMock(return_value=None),
        get_supervisor=AsyncMock(return_value=None),  # duplicate guard: no existing staff row
        get_consent_by_student_id=AsyncMock(return_value={"email": "admin@test.com", "student_id": "user_001"}),
        upsert_approved=AsyncMock(),
        upsert_supervisor=AsyncMock(),
        upsert_auth=AsyncMock(),
        get_consent_by_email=AsyncMock(return_value=None),
        upsert_consent=AsyncMock(),
        update_consent=AsyncMock(),
    )


def test_promote_writes_audit_event():
    # The promote guard reads the caller's consent row and the supervisors table first.
    with patch("tools.shared.db.get_consent_by_student_id",
               new=AsyncMock(return_value={"email": "admin@test.com", "student_id": "user_001"})), \
         patch("tools.shared.db.get_all_supervisors", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.upsert_supervisor", new=AsyncMock()), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = client.post("/api/admin/promote",
                        json={"email": "Coach@test.com", "new_role": "trainer"},
                        cookies=_admin())
    assert r.status_code == 200
    audit.assert_awaited_once()
    kw = audit.call_args.kwargs
    assert kw["action"] == "promote"
    assert kw["actor"] == "user_001"            # JWT sub, never the request body
    assert kw["target"] == "coach@test.com"
    assert "trainer" in kw["detail"]


def test_demote_writes_audit_event():
    # The remove guard reads the caller's consent row and the supervisors table first.
    with patch("tools.shared.db.get_consent_by_student_id",
               new=AsyncMock(return_value={"email": "admin@test.com", "student_id": "user_001"})), \
         patch("tools.shared.db.get_all_supervisors", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.delete_supervisor", new=AsyncMock()), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = client.delete("/api/admin/promote/Coach@test.com", cookies=_admin())
    assert r.status_code == 200
    audit.assert_awaited_once()
    kw = audit.call_args.kwargs
    assert kw["action"] == "demote"
    assert kw["actor"] == "user_001"
    assert kw["target"] == "coach@test.com"


def test_unapprove_writes_audit_event():
    with patch("tools.shared.db.delete_approved", new=AsyncMock(return_value=True)), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = client.delete("/api/admin/approved/Stu@test.com", cookies=_admin())
    assert r.status_code == 200
    audit.assert_awaited_once()
    kw = audit.call_args.kwargs
    assert kw["action"] == "unapprove_student"
    assert kw["target"] == "stu@test.com"


def test_unapprove_404_does_not_audit():
    """The audit call must sit AFTER the 404 guard — a no-op delete records nothing."""
    with patch("tools.shared.db.delete_approved", new=AsyncMock(return_value=False)), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = client.delete("/api/admin/approved/ghost@test.com", cookies=_admin())
    assert r.status_code == 404
    audit.assert_not_awaited()


def test_approve_student_writes_audit_event():
    with _approve_stubs(), \
         patch("tools.shared.gmail_sender.send_email", return_value=None), \
         patch("tools.api.routers.admin.generate_password", return_value="TmpPass1!"), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = client.post("/api/admin/approved",
                        json={"email": "New@test.com", "full_name": "New User", "role": "OA"},
                        cookies=_admin())
    assert r.status_code == 200
    audit.assert_awaited_once()
    kw = audit.call_args.kwargs
    assert kw["action"] == "approve_student"
    assert kw["actor"] == "user_001"
    assert kw["target"] == "new@test.com"


def test_approve_staff_audits_as_create_staff():
    """Creating a trainer/admin is a privilege grant — audited distinctly from a student."""
    with _approve_stubs(), \
         patch("tools.shared.gmail_sender.send_email", return_value=None), \
         patch("tools.api.routers.admin.generate_password", return_value="TmpPass1!"), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = client.post("/api/admin/approved",
                        json={"email": "Coach@test.com", "full_name": "Coach", "role": "trainer"},
                        cookies=_admin())
    assert r.status_code == 200
    kw = audit.call_args.kwargs
    assert kw["action"] == "create_staff"
    assert kw["target"] == "coach@test.com"
    assert "trainer" in kw["detail"].lower()   # handler uppercases the role code


# ── CSV import: one event per import, counts only, never a password ─────────────

_CSV = (b"full_name,email,role\n"
        b"Ann Lee,ann@test.com,OA\n"
        b"Ben Tan,ben@test.com,OT\n"
        b",nobody@test.com,OA\n")
_PW = "Pw-Secret-123"


def _import_stubs(**over):
    stubs = dict(
        get_all_approved=AsyncMock(return_value=[]),
        get_all_supervisors=AsyncMock(return_value=[]),
        get_consent_by_student_id=AsyncMock(return_value={"email": "admin@test.com", "student_id": "user_001"}),
        upsert_approved=AsyncMock(),
        upsert_auth=AsyncMock(),
    )
    stubs.update(over)
    return patch.multiple("tools.shared.db", **stubs)


def _upload():
    return client.post("/api/admin/upload-csv", files={"file": ("class.csv", _CSV, "text/csv")},
                       cookies=_admin())


def test_csv_import_writes_one_audit_event_with_counts_and_no_password():
    # Ann's email goes, Ben's fails, the third row has no name.
    with _import_stubs(), \
         patch("tools.api.routers.admin.seed_student_name", new=AsyncMock()), \
         patch("tools.api.routers.admin.hash_password", return_value="hash"), \
         patch("tools.api.routers.admin.generate_password", return_value=_PW), \
         patch("tools.shared.gmail_sender.send_email", side_effect=[None, Exception("gmail down")]), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = _upload()
    assert r.status_code == 200, r.text
    assert r.json()["imported"] == 2 and r.json()["skipped"] == 1
    audit.assert_awaited_once()
    kw = audit.call_args.kwargs
    assert kw["action"] == "import_csv"
    assert kw["actor"] == "user_001"            # JWT sub, never the file
    assert kw["detail"] == "imported=2 skipped=1 emails_failed=1"
    assert _PW not in repr(audit.call_args)


def test_csv_import_that_adds_nobody_is_still_recorded():
    with _import_stubs(get_all_approved=AsyncMock(return_value=[
            {"email": "ann@test.com"}, {"email": "ben@test.com"}])), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        r = _upload()
    assert r.status_code == 200, r.text
    assert audit.call_args.kwargs["detail"] == "imported=0 skipped=3 emails_failed=0"


def test_csv_import_that_crashes_partway_still_records_what_it_did():
    # Ann's account is made; Ben's approved-row write blows up, so the request fails.
    with _import_stubs(upsert_approved=AsyncMock(side_effect=[None, RuntimeError("db down")])), \
         patch("tools.api.routers.admin.seed_student_name", new=AsyncMock()), \
         patch("tools.api.routers.admin.hash_password", return_value="hash"), \
         patch("tools.api.routers.admin.generate_password", return_value=_PW), \
         patch("tools.shared.gmail_sender.send_email", return_value=None), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as audit:
        crash_client = TestClient(app, raise_server_exceptions=False)
        r = crash_client.post("/api/admin/upload-csv",
                              files={"file": ("class.csv", _CSV, "text/csv")}, cookies=_admin())
    assert r.status_code == 500
    audit.assert_awaited_once()
    assert audit.call_args.kwargs["detail"] == "imported=1 skipped=0 emails_failed=0"
    assert _PW not in repr(audit.call_args)
