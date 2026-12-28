"""A slow database holds up one request, and not for long.

Supabase's clients wait two minutes by default, four times longer than the proxy, so every
screen hung until the proxy gave up.
"""
import asyncio
import socket
import time

import pytest

from tools.kb.supabase_client import get_client as real_sync_client
from tools.shared.db import _get_client as real_async_client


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
