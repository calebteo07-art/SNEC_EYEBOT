"""The open house laptop's own database answers the app's real client the way Supabase does."""
import json
import pathlib
import re
import socket
import struct
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from postgrest.exceptions import APIError
from supabase import create_client

from scripts import start_i_and_i as launcher
from tools.demo import database, setup_i_and_i as demo

ROOT = pathlib.Path(__file__).resolve().parents[1]
KEY = "aaa.bbb.ccc"
AMY, BEN = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"


@pytest.fixture
def server():
    srv = database.serve(0, KEY)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield srv
    srv.shutdown()
    srv.server_close()


@pytest.fixture
def db(server):
    return create_client(f"http://127.0.0.1:{server.server_port}", KEY)


def refused(call) -> str:
    with pytest.raises(APIError) as e:
        call.execute()
    return e.value.code


def test_a_new_row_gets_the_same_defaults_as_the_real_tables(db):
    row = db.table("student_profiles").insert({"student_id": AMY}).execute().data[0]
    assert (row["role"], row["streak"], row["checkin_done_today"], row["learning_velocity"]) == ("", 0, False, "stable")
    assert (row["weak_topics"], row["retention_scores"], row["checkin_history"]) == ([], {}, [])
    assert row["updated_at"].endswith("+00:00")
    assert row["last_active"] is None
    other = db.table("student_profiles").insert({"student_id": BEN}).execute().data[0]
    db.table("student_profiles").update({"weak_topics": ["iop"]}).eq("student_id", AMY).execute()
    assert other["weak_topics"] == []
    assert db.table("student_profiles").select("weak_topics").eq("student_id", BEN).execute().data == [{"weak_topics": []}]


def test_the_defaults_the_reference_leaves_out_match_the_migrations():
    """The reference shows '' and jsonb defaults as blank, so database.py names them itself."""
    found: dict[str, dict] = {}
    for f in sorted((ROOT / "tools/db/migrations").glob("0*.sql")):
        sql = re.sub(r"--[^\n]*", "", f.read_text(encoding="utf-8"))
        for table, body in re.findall(r"(?:create table(?: if not exists)?|alter table(?: if exists)?)\s+(\w+)([^;]*);", sql, re.I):
            for col, value in re.findall(r"(\w+)\s+(?:text|jsonb)\s+(?:not null\s+)?default\s+'(|\[\]|\{\})'(?!\w)", body, re.I):
                found.setdefault(table, {})[col] = json.loads(value) if value else ""
    required = {t: {c for c, spec in cols.items() if spec.required} for t, cols in database.TABLES.items()}
    found = {t: kept for t, cols in found.items() if (kept := {c: v for c, v in cols.items() if c in required[t]})}
    assert found == database.UNSHOWN_DEFAULTS


def test_filters_order_and_pages(db):
    db.table("flashcards").insert([
        {"student_id": AMY, "front": f"q{n}", "back": "a", "next_due": f"2027-01-0{n}"} for n in (3, 1, 2)]).execute()
    db.table("flashcards").insert({"student_id": BEN, "front": "his", "back": "a", "next_due": "2027-01-01"}).execute()
    mine = lambda: db.table("flashcards").select("front").eq("student_id", AMY)  # noqa: E731
    assert [r["front"] for r in mine().order("next_due").execute().data] == ["q1", "q2", "q3"]
    assert [r["front"] for r in mine().order("next_due", desc=True).limit(1).execute().data] == ["q3"]
    assert [r["front"] for r in mine().order("next_due").range(1, 2).execute().data] == ["q2", "q3"]
    assert [r["front"] for r in mine().lte("next_due", "2027-01-02").order("front").execute().data] == ["q1", "q2"]
    assert len(db.table("flashcards").select("*").in_("student_id", [AMY, BEN]).execute().data) == 4


def test_empty_values_sort_like_postgres(db):
    db.table("student_profiles").insert([
        {"student_id": AMY, "last_active": None}, {"student_id": BEN, "last_active": "2027-01-05"}]).execute()
    first = lambda desc: db.table("student_profiles").select("student_id").order(  # noqa: E731
        "last_active", desc=desc).execute().data[0]["student_id"]
    assert first(False) == BEN and first(True) == AMY


def test_times_compare_across_time_zones(db):
    db.table("case_progress").insert({"student_id": AMY, "case_id": "c", "completed_at": "2027-01-07T08:00:00+08:00"}).execute()
    since = lambda t: len(db.table("case_progress").select("id").gte("completed_at", t).execute().data)  # noqa: E731
    assert since("2027-01-07T00:00:00+00:00") == 1
    assert since("2027-01-07T00:00:00.5+00:00") == 0
    row = db.table("case_progress").select("completed_at").execute().data[0]
    assert row["completed_at"] == "2027-01-07T00:00:00+00:00"
    saved = db.table("leaderboard_settings").upsert({"cohort": "SNEC", "enabled": True, "updated_at": "now()"}).execute().data[0]
    assert saved["updated_at"] > "2026"


def test_a_name_is_found_whatever_its_capitals(db):
    db.table("documents").insert({"id": AMY, "filename": "a", "module": 1, "category": "c", "title": "t"}).execute()
    db.table("checklists").insert({"document_id": AMY, "checklist_type": "x", "module": 1, "steps": {"steps": []},
                                   "procedure_name": "Goldmann (GAT), 50% check"}).execute()
    find = lambda n: len(db.table("checklists").select("procedure_name, steps, total_steps").ilike(  # noqa: E731
        "procedure_name", f"%{n}%").limit(1).execute().data)
    assert find("goldmann (gat), ") == 1 and find("schiotz") == 0


def test_saving_again_updates_and_a_second_copy_is_refused(db):
    save = lambda **more: db.table("student_profiles").upsert(  # noqa: E731
        {"student_id": AMY, **more}, on_conflict="student_id").execute()
    save(xp=5, display_name="Amy")
    save(xp=9)
    db.table("student_profiles").upsert({"student_id": AMY, "xp": 1}, on_conflict="student_id", ignore_duplicates=True).execute()
    assert db.table("student_profiles").select("xp,display_name").execute().data == [{"xp": 9, "display_name": "Amy"}]
    assert refused(db.table("student_profiles").insert({"student_id": AMY})) == "23505"
    db.table("student_consent").insert({"student_id": AMY, "email": "a@example.com"}).execute()
    assert refused(db.table("student_consent").insert({"student_id": BEN, "email": "a@example.com"})) == "23505"
    assert len(db.table("student_consent").select("*").execute().data) == 1


def test_mistakes_are_refused_not_hidden(db):
    assert refused(db.table("student_profiles").select("nope")) == "42703"
    assert refused(db.table("student_profiles").select("*").eq("nope", 1)) == "42703"
    assert refused(db.table("student_profiles").insert({"student_id": AMY, "nope": 1})) == "PGRST204"
    assert refused(db.table("nope").select("*")) == "PGRST205"
    assert refused(db.table("case_progress").insert({"student_id": AMY})) == "23502"
    assert refused(db.table("case_progress").insert({"student_id": "not-an-id", "case_id": "c"})) == "22P02"
    assert refused(db.table("student_profiles").delete()) == "21000"
    # A batch goes in whole or not at all.
    assert refused(db.table("case_progress").insert([{"student_id": AMY, "case_id": "c"}, {"student_id": AMY, "case_id": None}])) == "23502"
    assert db.table("case_progress").select("*").execute().data == []


def test_only_the_app_can_ask(server):
    stranger = create_client(f"http://127.0.0.1:{server.server_port}", "ddd.eee.fff")
    assert refused(stranger.table("student_auth").select("*")) == "401"
    assert server.server_address[0] == "127.0.0.1"


def test_eight_laptops_at_once_lose_nothing(server):
    def laptop(n: int) -> None:
        mine = create_client(f"http://127.0.0.1:{server.server_port}", KEY)
        for i in range(20):
            mine.table("case_progress").insert({"student_id": AMY, "case_id": f"{n}-{i}"}).execute()

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(laptop, range(8)))
    rows = create_client(f"http://127.0.0.1:{server.server_port}", KEY).table("case_progress").select("id,case_id").execute().data
    assert len({r["id"] for r in rows}) == len({r["case_id"] for r in rows}) == 160


def test_one_half_sent_request_holds_nobody_up(server, db, capfd):
    """The app looks up a checklist on its main thread, so waiting here froze every laptop for 30 s."""
    with socket.create_connection(("127.0.0.1", server.server_port)) as slow:
        slow.sendall(b"POST /rest/v1/case_progress HTTP/1.1\r\nHost: x\r\napikey: " + KEY.encode()
                     + b"\r\nContent-Length: 500\r\n\r\n")
        time.sleep(0.2)
        got = []
        other = threading.Thread(target=lambda: got.append(db.table("documents").select("id").execute().data), daemon=True)
        other.start()
        other.join(3)
        assert got == [[]]
        slow.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER,
                        struct.pack("hh" if sys.platform == "win32" else "ii", 1, 0))  # hang up rudely
    time.sleep(0.3)
    assert "Traceback" not in capfd.readouterr().err


def test_the_demo_fills_it_and_a_restart_puts_it_back(db, tmp_path, monkeypatch):
    content = tmp_path / "content.json"
    content.write_text(json.dumps({
        "documents": [{"id": AMY, "filename": "a.pdf", "module": 1, "category": "c", "title": "t"}],
        "checklists": [{"id": BEN, "document_id": AMY, "checklist_type": "x", "procedure_name": "p", "module": 1,
                        "steps": {"steps": []}}]}), encoding="utf-8")
    monkeypatch.setattr(demo, "CONTENT_FILE", content)
    first = demo.reset(db, date(2027, 1, 7), "a-password")
    guest = demo.person_id("guest1@example.com")
    db.table("student_profiles").update({"xp": 999999}).eq("student_id", guest).execute()
    db.table("case_progress").insert({"student_id": guest, "case_id": "extra"}).execute()
    assert demo.reset(db, date(2027, 1, 8), "a-password") == first
    for table, n in first.items():
        assert len(db.table(table).select("*").execute().data) == n, table
    assert db.table("student_profiles").select("xp").eq("student_id", guest).execute().data[0]["xp"] < 999999


@pytest.mark.parametrize(("url", "key", "here"), [("", "", True), ("https://x.supabase.co", "k", False),
                                                  ("https://x.supabase.co", "", False), ("", "k", False)])
def test_the_laptop_holds_the_data_unless_a_database_is_named(monkeypatch, url, key, here):
    monkeypatch.setenv("SUPABASE_URL", url)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", key)
    assert launcher.data_stays_here() is here
