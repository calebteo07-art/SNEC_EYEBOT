"""A single oversized request must not be able to exhaust the instance.

The size guard runs as middleware, before routing and rate limiting, so it
rejects with 413 regardless of the target path.
"""
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tools.api.server import app

client = TestClient(app)


def test_oversized_request_body_rejected(monkeypatch):
    monkeypatch.setattr("tools.api.server.MAX_REQUEST_BYTES", 50)
    r = client.post(
        "/api/auth/login",
        content="x" * 500,
        headers={"content-type": "application/json"},
    )
    assert r.status_code == 413


def test_normal_request_body_not_size_rejected(monkeypatch):
    monkeypatch.setattr("tools.api.server.MAX_REQUEST_BYTES", 2_000_000)
    # The DB lookups are mocked so the request reaches and exits the handler
    # (here as a clean 403) without needing Supabase — CI has no .env, so an
    # unmocked login would raise and never let us assert on the size guard. The
    # denied login also WRITES an audit row on the way out, so that goes too (a
    # dev box with a populated .env wrote it to production; see
    # `_forbid_real_supabase` in tests/conftest.py).
    with patch("tools.shared.db.get_approved", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.get_supervisor", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()):
        r = client.post(
            "/api/auth/login",
            json={"email": "x@y.com", "password": "whatever"},
        )
    # May fail later for auth reasons, but must not be rejected for size.
    assert r.status_code != 413


def _chunked(*parts: bytes):
    """A generator body: httpx sends it as Transfer-Encoding: chunked, no Content-Length."""
    yield from parts


def test_a_body_with_no_declared_length_is_still_capped(monkeypatch):
    """The guard only read the Content-Length header, so leaving it out skipped the cap.
    FastAPI spools a whole multipart body to disk before it even checks sign-in, so the
    cap has to act while the body is arriving, not inside the handler."""
    monkeypatch.setattr("tools.api.server.MAX_REQUEST_BYTES", 200)
    head = (b'--b\r\nContent-Disposition: form-data; name="file"; filename="r.csv"\r\n'
            b"Content-Type: text/csv\r\n\r\n")
    r = client.post("/api/admin/upload-csv",
                    content=_chunked(head, b"x" * 500, b"\r\n--b--\r\n"),
                    headers={"content-type": "multipart/form-data; boundary=b"})
    assert "content-length" not in r.request.headers
    assert r.status_code == 413, r.text
    assert r.json()["detail"] == "Request body too large"


def test_a_small_body_with_no_declared_length_still_works():
    r = client.post("/api/auth/login", content=_chunked(b'{"email": ', b'"x@y.com"}'),
                    headers={"content-type": "application/json"})
    # Read in full and validated: the missing field is `password`, nothing about size.
    assert r.status_code == 422
    assert [e["loc"] for e in r.json()["detail"]] == [["body", "password"]]
