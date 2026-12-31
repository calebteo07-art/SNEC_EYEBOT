"""The open house copy never opens the live database, and its demo data fits the real tables."""
import asyncio
import hashlib
import json
import pathlib
import re
from datetime import date
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.demo import setup_i_and_i as demo
from tools.kb import supabase_client
from tools.kb.supabase_client import get_client as real_sync_client
from tools.shared import config, db
from tools.shared.db import _get_client as real_async_client  # before conftest blocks it

ROOT = pathlib.Path(__file__).resolve().parents[1]
FAKE_LIVE = "abcdefghijklmnopqrst"
WEDNESDAY = date(2027, 1, 6)


@pytest.fixture
def fake_live(monkeypatch):
    monkeypatch.setattr(config, "_LIVE_PROJECT_SHA256", hashlib.sha256(FAKE_LIVE.encode()).hexdigest())
    monkeypatch.setenv("SUPABASE_URL", f"https://{FAKE_LIVE}.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "not-a-key")
    monkeypatch.setattr(db, "_client", None)
    monkeypatch.setattr(supabase_client, "_client", None)


@pytest.mark.parametrize("url", [
    f"https://{FAKE_LIVE}.supabase.co", f"https://{FAKE_LIVE}.supabase.co/rest/v1",
    f"HTTPS://{FAKE_LIVE.upper()}.supabase.co", f"{FAKE_LIVE}.supabase.co",
    f"postgresql://u:p@db.{FAKE_LIVE}.supabase.co:5432/postgres",
])
def test_the_live_database_is_refused(fake_live, url):
    with pytest.raises(RuntimeError, match="live"):
        config.refuse_live_database(url)


@pytest.mark.parametrize("url", ["", "https://tsrqponmlkjihgfedcba.supabase.co", "http://127.0.0.1:54321"])
def test_any_other_database_is_allowed(fake_live, url):
    config.refuse_live_database(url)


def test_both_ways_into_the_database_refuse_the_live_one(fake_live):
    with pytest.raises(RuntimeError, match="live"):
        asyncio.run(real_async_client())
    with pytest.raises(RuntimeError, match="live"):
        real_sync_client()


def _tables() -> dict[str, dict[str, tuple[bool, bool]]]:
    """{table: {column: (required, has a default)}} from the schema reference."""
    out, table = {}, None
    for line in (ROOT / "tools/db/SCHEMA-REFERENCE.md").read_text(encoding="utf-8").splitlines():
        if m := re.match(r"^## (\w+)$", line):
            table = out.setdefault(m.group(1), {})
        elif table is not None and (m := re.match(r"^\| `(\w+)` \|([^|]*)\|([^|]*)\|([^|]*)\|", line)):
            table[m.group(1)] = (m.group(3).strip() == "yes", bool(m.group(4).strip()))
    return out


def test_every_demo_row_fits_its_table():
    tables = _tables()
    rows = demo.people_rows(WEDNESDAY, "a-password")
    assert set(rows) >= {"approved_students", "student_auth", "student_consent", "student_profiles",
                         "supervisors", "case_progress", "flashcard_attempts", "chat_sessions"}
    for table, items in rows.items():
        cols = tables[table]
        assert items, table
        for row in items:
            assert set(row) <= set(cols), (table, set(row) - set(cols))
            missing = [c for c, (need, default) in cols.items()
                       if need and not default and row.get(c) is None and c not in ("id",)]
            assert not missing, (table, missing)


def test_everyone_is_made_up_and_can_be_cleared_again():
    rows = demo.people_rows(WEDNESDAY, "a-password")
    ids = set(demo.demo_ids())
    for table, items in rows.items():
        for row in items:
            if "email" in row:
                assert row["email"].endswith("@example.com"), table
            if row.get("student_id"):
                assert row["student_id"] in ids, table


def test_the_visitor_can_still_check_in_today_and_the_league_is_this_week():
    rows = demo.people_rows(WEDNESDAY, "a-password")
    for p in rows["student_profiles"]:
        assert WEDNESDAY.isoformat() not in p["checkin_history"]
        assert p["xp_week_start"] == "2027-01-04"
        assert p["avatar_config"]
    visitor = next(p for p in rows["student_profiles"] if p["student_id"] == demo.person_id(demo.VISITOR))
    assert visitor["last_active"] == "2027-01-05" and visitor["streak"] >= 5
    rivals = [p for p in rows["student_profiles"] if p["division"] == visitor["division"]]
    assert len(rivals) >= 6
    assert any(p["xp_week"] > visitor["xp_week"] for p in rivals)
    assert any(p["xp_week"] < visitor["xp_week"] for p in rivals)


def test_every_laptop_has_its_own_guest():
    rows = demo.people_rows(WEDNESDAY, "a-password")
    for n in range(1, demo.GUESTS + 1):
        email = f"guest{n}@example.com"
        assert [r["full_name"] for r in rows["approved_students"] if r["email"] == email] == [f"Guest {n}"]
        profile, = (p for p in rows["student_profiles"] if p["student_id"] == demo.person_id(email))
        assert profile["xp"] > 0
    looks = [p["avatar_config"]["portrait"] for p in rows["student_profiles"]]
    assert len(set(looks)) == len(looks)


def test_scores_add_up_and_name_real_stations():
    cases = {p.stem for p in (ROOT / "cases").glob("*.json")}
    ids = {json.loads((ROOT / "cases" / f"{c}.json").read_text(encoding="utf-8"))["case_id"] for c in cases}
    for r in demo.people_rows(WEDNESDAY, "a-password")["case_progress"]:
        assert r["case_id"] in ids
        parts = r["checklist_coverage"], r["consult_technique"], r["judgement_safety"]
        assert sum(parts) == r["score_100"] and parts[0] <= 40 and max(parts[1:]) <= 30
        assert r["passed"] == (r["score_100"] >= 60)


def test_only_the_teaching_content_leaves_a_backup(tmp_path):
    dump = tmp_path / "data.sql"
    dump.write_text(
        'COPY "public"."student_consent" ("student_id", "email") FROM stdin;\nid-1\tsomeone@real.sg\n\\.\n'
        'COPY "public"."documents" ("id", "filename", "module", "page_count") FROM stdin;\nd1\ta.pdf\t1\t\\N\n\\.\n'
        'COPY "public"."checklists" ("id", "document_id", "steps") FROM stdin;\n'
        'c1\td1\t{"steps": [{"notes": "say \\\\"hello\\\\"\\\\nthen wait"}]}\n\\.\n', encoding="utf-8", newline="\n")
    out = demo.content_from_backup(dump)
    assert set(out) == {"documents", "checklists"}
    assert out["documents"] == [{"id": "d1", "filename": "a.pdf", "module": 1, "page_count": None}]
    assert out["checklists"][0]["steps"]["steps"][0]["notes"] == 'say "hello"\nthen wait'
    assert "real.sg" not in json.dumps(out)


def test_every_laptop_can_sign_in_at_the_same_time(monkeypatch):
    """The app sees one address for all of them, so the usual 5 a minute would lock guests out."""
    from tools.api.server import app

    monkeypatch.setenv("LOGIN_RATE_LIMIT", "60/minute")  # what scripts/start_i_and_i.py sets
    with patch("tools.shared.db.get_approved", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.get_supervisor", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()):
        codes = [TestClient(app).post("/api/auth/login", json={"email": "x@example.com", "password": "p"}).status_code
                 for _ in range(12)]
    assert codes == [403] * 12


def test_every_station_is_open_at_the_booth_and_locked_everywhere_else(monkeypatch):
    """A guest can't earn their way to a station in one visit, so none is locked for them."""
    from tools.api.routers import cases
    from tools.cases.load_case import list_available_cases, load_case

    every = [load_case(cid) for cid in list_available_cases()]
    hard = next(c for c in every if c["difficulty"] == "advanced" and c.get("role") in (None, "any", "OA"))
    guest = {"sub": "I-G1", "email": "guest1@example.com", "role": "student", "student_role": "OA"}

    def locked() -> list[bool]:
        with patch.object(cases, "get_case_progress", new=AsyncMock(return_value={})), \
             patch.object(cases, "get_profile", new=AsyncMock(return_value={"role": "OA"})):
            listed = asyncio.run(cases.get_cases(topic_set=None, current_user=guest)).cases
            try:
                asyncio.run(cases._check_case_access("I-G1", hard, "OA"))
                refused = False
            except cases.HTTPException as exc:
                refused = exc.status_code == 403
        assert len(listed) > 50
        return [any(c.locked for c in listed), refused]

    monkeypatch.delenv("OPEN_ALL_STATIONS", raising=False)
    assert locked() == [True, True]
    monkeypatch.setenv("OPEN_ALL_STATIONS", "1")  # what scripts/start_i_and_i.py sets
    assert locked() == [False, False]


def test_the_schema_file_lets_the_app_in_and_nobody_else(tmp_path, monkeypatch):
    """New Supabase projects stopped giving the secret key any table by default (2026-05-30)."""
    monkeypatch.setattr(demo, "SCHEMA_FILE", tmp_path / "schema.sql")
    demo.write_schema()
    sql = re.sub(r"--[^\n]*", "", (tmp_path / "schema.sql").read_text(encoding="utf-8")).lower()
    grants = re.findall(r"^grant [^;]+;", sql, re.M)
    for what in ("all tables", "all sequences", "all functions"):
        assert any(f"on {what} in schema public to service_role;" in g for g in grants), what
    assert not [g for g in grants if "anon" in g or "authenticated" in g or "public;" in g]
    assert sql.rindex("create table") < sql.index("on all tables in schema public to service_role")
