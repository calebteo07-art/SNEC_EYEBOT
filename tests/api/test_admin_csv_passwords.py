# tests/api/test_admin_csv_passwords.py
"""A class import hands back a temporary password only where the welcome email failed
(my call, 2026-12-17). A student whose email went has theirs in their inbox, so the reply
carries no password key for them at all; a student whose email failed has no other way in
(Forgot password needs email too), so theirs stays in the reply for staff to hand over."""
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)

_ROWS = [("Ann Lee", "ann@test.com", "OA"), ("Ben Tan", "ben@test.com", "OT"), ("Cara Ng", "cara@test.com", "PSA")]
_PWS = ["Pw-Ann-111", "Pw-Ben-222", "Pw-Cara-333"]


def _csv() -> bytes:
    return ("full_name,email,role\n" + "".join(f"{n},{e},{r}\n" for n, e, r in _ROWS)).encode()


def _import(mail_outcomes):
    """Import the three rows; `mail_outcomes` is send_email's side_effect, one per row in order
    (None = sent, an Exception = failed)."""
    with patch.multiple(
            "tools.shared.db",
            get_all_approved=AsyncMock(return_value=[]),
            get_all_supervisors=AsyncMock(return_value=[]),
            get_consent_by_student_id=AsyncMock(return_value={"email": "admin@test.com", "student_id": "csv_admin"}),
            upsert_approved=AsyncMock(),
            upsert_auth=AsyncMock(),
            insert_audit_event=AsyncMock()), \
         patch("tools.api.routers.admin.seed_student_name", new=AsyncMock()), \
         patch("tools.api.routers.admin.hash_password", return_value="hash"), \
         patch("tools.api.routers.admin.generate_password", side_effect=list(_PWS)), \
         patch("tools.shared.gmail_sender.send_email", side_effect=mail_outcomes) as send:
        r = client.post("/api/admin/upload-csv", files={"file": ("class.csv", _csv(), "text/csv")},
                        cookies={"eyebot_token": create_access_token("csv_admin", "admin", "")})
    assert r.status_code == 200, r.text
    # Every student's own email still carries their password: only the reply changes.
    for call, pw in zip(send.call_args_list, _PWS):
        assert pw in call.kwargs["html"]
    return r


def _by_email(r):
    return {c["email"]: c for c in r.json()["credentials"]}


def test_a_row_whose_email_went_has_no_password_key():
    r = _import([None, None, None])
    creds = _by_email(r)
    assert creds["ann@test.com"]["email_sent"] is True
    assert "password" not in creds["ann@test.com"]
    for pw in _PWS:
        assert pw not in r.text          # nowhere in the reply, under any key


def test_a_row_whose_email_failed_keeps_its_password():
    r = _import([Exception("gmail down"), None, None])
    ann = _by_email(r)["ann@test.com"]
    assert ann["email_sent"] is False
    assert ann["password"] == "Pw-Ann-111"
    assert ann["email_error"] == "gmail down"


def test_a_mixed_import_returns_each_row_by_its_own_email():
    r = _import([None, Exception("quota"), None])
    body = r.json()
    assert body["imported"] == 3 and body["skipped"] == 0
    creds = _by_email(r)
    assert [c["email"] for c in body["credentials"]] == [e for _, e, _ in _ROWS]   # order kept
    assert "password" not in creds["ann@test.com"] and creds["ann@test.com"]["email_sent"] is True
    assert creds["ben@test.com"]["password"] == "Pw-Ben-222" and creds["ben@test.com"]["email_sent"] is False
    assert "password" not in creds["cara@test.com"] and creds["cara@test.com"]["email_sent"] is True
    assert "Pw-Ann-111" not in r.text and "Pw-Cara-333" not in r.text
    assert {c["full_name"] for c in body["credentials"]} == {n for n, _, _ in _ROWS}


def test_an_import_where_every_email_fails_returns_every_password():
    r = _import([Exception("gmail down")] * 3)
    creds = _by_email(r)
    assert [creds[e]["password"] for _, e, _ in _ROWS] == _PWS
    assert all(c["email_sent"] is False for c in creds.values())


def test_reimporting_the_same_class_never_resets_or_returns_a_password():
    """The repeat case: uploading the same list twice must not regenerate anyone's password
    (the add-account clobber) nor hand back a credential for an account that already exists,
    even with every email failing, the one case where a password would otherwise come back."""
    upsert_auth = AsyncMock()
    with patch.multiple(
            "tools.shared.db",
            get_all_approved=AsyncMock(return_value=[{"email": e} for _, e, _ in _ROWS]),
            get_all_supervisors=AsyncMock(return_value=[]),
            get_consent_by_student_id=AsyncMock(return_value={"email": "admin@test.com", "student_id": "csv_admin"}),
            upsert_approved=AsyncMock(),
            upsert_auth=upsert_auth,
            insert_audit_event=AsyncMock()), \
         patch("tools.api.routers.admin.seed_student_name", new=AsyncMock()), \
         patch("tools.api.routers.admin.hash_password", return_value="hash"), \
         patch("tools.api.routers.admin.generate_password", side_effect=list(_PWS)) as gen_pw, \
         patch("tools.shared.gmail_sender.send_email", side_effect=Exception("gmail down")):
        r = client.post("/api/admin/upload-csv", files={"file": ("class.csv", _csv(), "text/csv")},
                        cookies={"eyebot_token": create_access_token("csv_admin", "admin", "")})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["imported"] == 0 and body["skipped"] == 3
    assert body["credentials"] == []
    for pw in _PWS:
        assert pw not in r.text
    gen_pw.assert_not_called()
    upsert_auth.assert_not_called()
