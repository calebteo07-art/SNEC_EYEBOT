"""A long class import never goes quiet, so its reply is never lost.

Next's proxy drops a request that sends nothing for 30 seconds. An import answered only
once every row was done, at about two seconds a student, so a class of fifteen got a 500
while the import carried on behind it. The admin lost the result, and with it the only copy
of any password whose welcome email had failed.

These drive the app over raw ASGI: TestClient hands back a finished response, so it cannot
see what was sent while the import was still running.
"""
import asyncio
import json
import threading
from unittest.mock import AsyncMock, patch

import pytest

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

pytestmark = pytest.mark.asyncio

_CSV = "full_name,email,role\nAda Tan,ada@test.com,OA\nBen Lim,ben@test.com,OT\n"


class _Import:
    """One upload whose emails wait until `emails_may_go` is set."""

    def __init__(self):
        self.sent, self.left = [], asyncio.Event()
        self.emails_may_go = threading.Event()

    @property
    def body(self) -> bytes:
        return b"".join(m.get("body", b"") for m in self.sent if m["type"] == "http.response.body")

    def _send_email(self, to, **_kwargs):
        self.emails_may_go.wait(10)
        if to == "ben@test.com":
            raise RuntimeError("mail refused")

    async def run(self):
        body = (f'--x\r\nContent-Disposition: form-data; name="file"; filename="class.csv"\r\n'
                f"Content-Type: text/csv\r\n\r\n{_CSV}\r\n--x--\r\n").encode()
        token = create_access_token("admin_1", "admin", "")
        scope = {
            "type": "http", "asgi": {"version": "3.0", "spec_version": "2.3"}, "http_version": "1.1",
            "method": "POST", "scheme": "http", "path": "/api/admin/upload-csv", "query_string": b"",
            "raw_path": b"/api/admin/upload-csv", "root_path": "",
            "client": ("127.0.0.1", 1), "server": ("t", 80),
            "headers": [(b"host", b"t"), (b"cookie", f"eyebot_token={token}".encode()),
                        (b"content-type", b"multipart/form-data; boundary=x"),
                        (b"content-length", str(len(body)).encode())],
        }
        unread = [{"type": "http.request", "body": body, "more_body": False}]

        async def receive():
            if unread:
                return unread.pop()
            await self.left.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            self.sent.append(message)

        await app(scope, receive, send)


async def _until(true, timeout=5.0):
    for _ in range(int(timeout / 0.01)):
        if true():
            return True
        await asyncio.sleep(0.01)
    return False


@pytest.fixture
def audit():
    with patch("tools.shared.db.get_all_approved", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.get_all_supervisors", new=AsyncMock(return_value=[])), \
         patch("tools.shared.db.get_consent_by_student_id", new=AsyncMock(return_value={"email": "a@test.com"})), \
         patch("tools.shared.db.upsert_approved", new=AsyncMock()), \
         patch("tools.shared.db.upsert_auth", new=AsyncMock()), \
         patch("tools.api.routers.admin.seed_student_name", new=AsyncMock()), \
         patch("tools.api.routers.admin._KEEPALIVE_S", 0.05, create=True), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()) as event:
        yield event


async def test_a_slow_import_keeps_the_connection_busy_and_still_returns_the_result(audit):
    job = _Import()
    with patch("tools.shared.gmail_sender.send_email", new=job._send_email):
        request = asyncio.create_task(job.run())
        kept_busy = await _until(lambda: len(job.body) >= 3)
        still_running = not request.done()
        job.emails_may_go.set()
        await asyncio.wait_for(request, 10)
    assert kept_busy and still_running, "nothing was sent while the import ran, so the proxy hangs up on it"
    # Leading spaces are legal JSON, so a page that only knows the old reply still reads it.
    data = json.loads(job.body)
    assert data["imported"] == 2
    passwords = {c["email"]: c.get("password") for c in data["credentials"]}
    assert passwords["ada@test.com"] is None
    assert passwords["ben@test.com"], "the one copy of a password whose email failed"


async def test_the_reply_may_not_be_held_back_by_compression(audit):
    """Next gzips JSON, and gzip holds the spaces back until the end."""
    job = _Import()
    job.emails_may_go.set()
    with patch("tools.shared.gmail_sender.send_email", new=job._send_email):
        await asyncio.wait_for(job.run(), 10)
    headers = dict(job.sent[0]["headers"])
    assert b"no-transform" in headers.get(b"cache-control", b"")
    assert headers[b"content-type"].startswith(b"application/json")


async def test_an_import_finishes_and_is_recorded_after_the_admin_leaves(audit):
    job = _Import()
    with patch("tools.shared.gmail_sender.send_email", new=job._send_email):
        request = asyncio.create_task(job.run())
        await _until(lambda: job.sent, timeout=1)
        job.left.set()
        await asyncio.wait({request}, timeout=1)
        audit.assert_not_awaited()
        job.emails_may_go.set()
        assert await _until(lambda: audit.await_count == 1), "the import died with the page"
    assert "imported=2" in audit.await_args.kwargs["detail"]
