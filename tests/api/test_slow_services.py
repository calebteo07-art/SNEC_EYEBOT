"""A slow database or a slow AI holds up one request, never the whole app.

Supabase's clients wait two minutes by default, four times longer than the proxy, so every
screen hung until the proxy gave up. And blocking calls share one pool of threads, sized to
the server's few CPUs: a handful of slow AI calls filled it, and password checks queued behind.
"""
import asyncio
import socket
import threading
import time
from unittest.mock import AsyncMock, patch

import httpx
import pytest

from tools.api.server import app
from tools.kb.supabase_client import get_client as real_sync_client
from tools.shared.db import _get_client as real_async_client
from tools.shared.jwt_utils import create_access_token


@pytest.fixture
def silent_database(monkeypatch):
    """A port that takes the connection and never answers."""
    sock = socket.create_server(("127.0.0.1", 0))
    monkeypatch.setenv("SUPABASE_URL", f"http://127.0.0.1:{sock.getsockname()[1]}")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "a.b.c")
    monkeypatch.setattr("tools.shared.db._client", None)
    monkeypatch.setattr("tools.kb.supabase_client._client", None)
    monkeypatch.setattr("tools.shared.db.DB_TIMEOUT_S", 1, raising=False)
    monkeypatch.setattr("tools.kb.supabase_client.DB_TIMEOUT_S", 1, raising=False)
    yield
    sock.close()


@pytest.mark.asyncio
async def test_the_app_gives_up_on_a_silent_database(silent_database):
    client = await real_async_client()
    started = time.monotonic()
    with pytest.raises(Exception):
        await asyncio.wait_for(client.table("student_profiles").select("*").execute(), 5)
    assert 0.9 < time.monotonic() - started < 4


@pytest.mark.asyncio
async def test_so_does_the_checklist_reader(silent_database):
    started = time.monotonic()
    with pytest.raises(Exception):
        await asyncio.wait_for(asyncio.to_thread(
            lambda: real_sync_client().table("checklists").select("*").execute()), 5)
    assert 0.9 < time.monotonic() - started < 4


def test_the_limit_is_well_inside_the_proxys():
    from tools.shared.config import DB_TIMEOUT_S
    assert 5 <= DB_TIMEOUT_S <= 10
    assert isinstance(DB_TIMEOUT_S, int), "the client drops the fraction, so 0.5 would mean none"


def test_forty_slow_calls_can_run_at_once():
    """Python's own default stops at 32 threads, and at five on a one-CPU server."""
    from tools.api.server import _size_thread_pool
    all_running = threading.Barrier(40)

    async def go():
        _size_thread_pool(64)
        await asyncio.gather(*(asyncio.to_thread(all_running.wait, 5) for _ in range(40)))

    asyncio.run(go())


@pytest.mark.asyncio
async def test_a_slow_examiner_does_not_hold_the_turn():
    case = {"case_id": "case_hung", "title": "t", "difficulty": "beginner", "topic": "x", "patient": {"name": "Mr Tan"},
            "rubric": {}}
    let_go = threading.Event()

    def hung(*_args):
        let_go.wait(3)
        return [1]

    with patch.dict("tools.api.shared._case_cache", {"case_hung": case}), \
         patch("tools.shared.db.get_profile", new=AsyncMock(return_value={"role": "OA"})), \
         patch("tools.api.routers.cases._station_checklist", return_value={"procedure_name": "x", "steps": [], "source": "checklist"}), \
         patch("tools.api.routers.cases._OBSERVE_TIMEOUT_S", 0.1, create=True), \
         patch("tools.api.routers.cases.observe", new=hung):
        # Not TestClient: it closes its event loop after each call, which waits for the thread.
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test",
                                     cookies={"eyebot_token": create_access_token("stu", "student", "OA")}) as client:
            started = time.monotonic()
            r = await client.post("/api/cases/case_hung/observe", json={"messages": [], "already_ticked": []})
            took = time.monotonic() - started
        let_go.set()
    assert r.status_code == 200 and r.json()["newly_satisfied"] == []
    assert took < 2
