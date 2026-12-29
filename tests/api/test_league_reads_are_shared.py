"""Home and the League stay quick with a few hundred students.

Every visit to either read every student's whole row, the roster, the consent table (twice, on
Home) and the staff list, one after another. A class opening Home together did that thirty times
over. The rows are the same for everybody, so visits a few seconds apart share one read. What is
the viewer's own is always read for them.
"""
import asyncio
import re
from pathlib import Path
from unittest.mock import patch

import pytest
from httpx import ASGITransport, AsyncClient

from tests.fake_supabase import FakeSupabase, student
from tools.api.server import app
from tools.gamification import league_cohort
from tools.profile.update_profile import update_profile
from tools.shared import db
from tools.shared.clock import app_today
from tools.shared.jwt_utils import create_access_token

N = 12
COHORT_TABLES = {"student_profiles", "student_consent", "approved_students", "supervisors"}


def sid(n: int) -> str:
    return f"00000000-0000-4000-8000-{n:012d}"


@pytest.fixture
def store():
    """Student n has 100 + n points this week, so the last one leads."""
    tables = dict(
        student_profiles=[student(sid(n), xp_week=100 + n, leaderboard_hidden=False, display_name=None,
                                  avatar_config=None, rank_prev=None, rank_prev_day=None) for n in range(N)],
        student_consent=[{"student_id": sid(n), "student_name": f"Student {n}", "email": f"s{n}@example.test"} for n in range(N)],
        approved_students=[{"email": f"s{n}@example.test"} for n in range(N)],
        supervisors=[])
    with FakeSupabase(**tables).connected() as fake:
        yield fake


async def _get(path: str, n: int) -> dict:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t",
                           cookies={"eyebot_token": create_access_token(sid(n), "student", "OA")}) as ac:
        answer = await ac.get(path)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def _you(n: int) -> dict:
    return next(e for e in (await _get("/api/leaderboard", n))["entries"] if e["is_you"])


def _whole_table_reads(store) -> dict[str, int]:
    calls, store.calls = store.calls, []
    return {t: sum(1 for what, table, _ in calls if what == "select" and table == t) for t in COHORT_TABLES}


# ── One read, whoever asks ────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_a_class_opening_home_and_the_league_together_reads_the_cohort_once(store):
    await asyncio.gather(*(_get(path, n) for n in range(N) for path in ("/api/home", "/api/leaderboard")))
    reads = _whole_table_reads(store)
    own = 2 * N   # each visit still reads its own student's row
    assert reads == {"student_profiles": own + 1, "student_consent": 1, "approved_students": 1, "supervisors": 1}


@pytest.mark.asyncio
async def test_a_later_visit_reads_only_the_viewers_own_row(store):
    await _get("/api/leaderboard", 0)
    store.calls = []
    for path in ("/api/home", "/api/leaderboard"):
        await _get(path, 1)
        assert [(what, table) for what, table, _ in store.calls] == [("select", "student_profiles")], path
        store.calls = []


@pytest.mark.asyncio
async def test_the_shared_read_runs_out(store, monkeypatch):
    await _get("/api/leaderboard", 0)
    monkeypatch.setattr(league_cohort, "_TTL_S", 0)
    store.row(sid(1))["xp_week"] = 900
    assert (await _get("/api/leaderboard", 0))["entries"][0]["xp"] == 900


@pytest.mark.asyncio
async def test_yesterdays_read_is_never_used_today(store):
    """Closing last week reads the final scores, and must not use rows from before it ended."""
    await _get("/api/leaderboard", 0)
    store.calls = []
    with patch.object(league_cohort, "app_today", return_value=app_today().replace(year=2030)):
        await _get("/api/leaderboard", 0)
    assert _whole_table_reads(store)["student_consent"] == 1


@pytest.mark.asyncio
async def test_a_failed_read_is_not_kept(store):
    async def down(*_a, **_k): raise RuntimeError("Server disconnected")
    with patch("tools.shared.db.get_all_consent", down):
        assert (await _get("/api/leaderboard", 0))["entries"] == []
        assert (await _get("/api/home", 0))["league"] is None
    assert len((await _get("/api/leaderboard", 0))["entries"]) == N
    assert (await _get("/api/home", 0))["league"]["pool_size"] == N


@pytest.mark.asyncio
async def test_one_visitor_leaving_does_not_end_the_read_for_the_rest(store):
    first = asyncio.create_task(league_cohort.league_cohort(None))
    second = asyncio.create_task(league_cohort.league_cohort(None))
    await asyncio.sleep(0)
    first.cancel()
    assert len((await second).profiles) == N


@pytest.mark.asyncio
async def test_a_student_who_signs_in_for_the_first_time_is_placed_at_once(store):
    await _get("/api/leaderboard", 0)
    new = sid(99)
    store.tables["student_profiles"].append({**store.row(sid(0)), "student_id": new, "xp_week": 900})
    store.tables["student_consent"].append({"student_id": new, "student_name": "New", "email": "new@example.test"})
    store.tables["approved_students"].append({"email": "new@example.test"})
    assert (await _you(99))["rank"] == 1


# ── Nobody is shown somebody else ─────────────────────────────────────────────

@pytest.mark.asyncio
async def test_everyone_at_once_sees_their_own_place(store):
    boards = await asyncio.gather(*(_get("/api/leaderboard", n) for n in range(N)))
    homes = await asyncio.gather(*(_get("/api/home", n) for n in range(N)))
    for n, (board, home) in enumerate(zip(boards, homes)):
        mine = [e for e in board["entries"] if e["is_you"]]
        assert [(e["name"], e["rank"], e["xp"]) for e in mine] == [(f"Student {n}", N - n, 100 + n)]
        assert home["league"]["rank"] == N - n


@pytest.mark.asyncio
async def test_points_just_earned_show_at_once(store):
    await _get("/api/leaderboard", 1)
    await update_profile(sid(0), xp_delta=500)
    me = await _you(0)
    assert (me["rank"], me["xp"]) == (1, 600)
    assert (await _get("/api/home", 0))["league"]["rank"] == 1


@pytest.mark.asyncio
async def test_my_own_row_is_never_left_in_the_shared_one(store):
    """It is laid over a copy. Somebody else's next visit gets the row everybody shares."""
    await _get("/api/leaderboard", 1)
    await update_profile(sid(0), xp_delta=500)
    await _you(0)
    seen = {e["name"]: e["xp"] for e in (await _get("/api/leaderboard", 1))["entries"]}
    assert seen["Student 0"] == 100   # a few seconds old, and the same for everyone but them


@pytest.mark.asyncio
async def test_hiding_takes_effect_for_everybody_at_once(store):
    await _get("/api/leaderboard", 1)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t",
                           cookies={"eyebot_token": create_access_token(sid(0), "student", "OA")}) as ac:
        assert (await ac.post("/api/leaderboard/prefs", json={"hidden": True})).json()["ok"]
    assert "Student 0" not in [e["name"] for e in (await _get("/api/leaderboard", 1))["entries"]]


@pytest.mark.asyncio
async def test_a_read_already_under_way_does_not_bring_a_hidden_student_back(store):
    reading = asyncio.create_task(league_cohort.league_cohort(None))
    while not store.calls and not reading.done():
        await asyncio.sleep(0)
    store.row(sid(0))["leaderboard_hidden"] = True
    league_cohort.forget()
    await reading
    assert "Student 0" not in [e["name"] for e in (await _get("/api/leaderboard", 1))["entries"]]


@pytest.mark.asyncio
async def test_nothing_private_is_read_or_sent(store):
    board = await _get("/api/leaderboard", 0)
    assert "example.test" not in str(board) and sid(1) not in str(board)
    cohort = await league_cohort.league_cohort(None)
    assert not {"supervisor_note", "missed_findings", "retention_scores", "weak_topics"} & set(cohort.profiles[0])


def test_the_columns_exist():
    """An unknown column is an error for the whole read, so a typo here would empty every board."""
    text = (Path(db.__file__).parents[1] / "db" / "SCHEMA-REFERENCE.md").read_text(encoding="utf8")

    def columns(table: str) -> set[str]:
        section = text.split(f"\n## {table}\n", 1)[1].split("\n## ", 1)[0]
        return set(re.findall(r"^\| `(\w+)` \|", section, re.M))
    assert set(db.BOARD_COLUMNS.split(", ")) <= columns("student_profiles")
    assert set(db.NAME_COLUMNS.split(", ")) <= columns("student_consent")


# ── The jobs that ride on the League's traffic ────────────────────────────────

@pytest.mark.asyncio
async def test_the_leagues_jobs_are_offered_once_and_not_on_every_visit(store):
    for n in range(4):
        await _get("/api/home", n)      # a Home visit reads the cohort and is not a League visit
    store.calls = []
    for n in range(4):
        await _get("/api/leaderboard", n)
    seals = [what for what, table, _ in store.calls if table == "league_seal"]
    assert len(seals) == 2   # the week and the day, once each
    assert store.row(sid(N - 1))["rank_prev"] == 1


@pytest.mark.asyncio
async def test_a_promotion_shows_on_the_next_look(store):
    from datetime import timedelta
    from tools.gamification.league_rollover import run_rollover
    from tools.shared.clock import app_week_start
    last = app_week_start() - timedelta(days=7)
    for n in range(N):
        store.row(sid(n))["xp_week_start"] = last.isoformat()
    before = await league_cohort.league_cohort(None)
    assert await run_rollover(before.profiles, last)
    leader = next(p for p in (await league_cohort.league_cohort(None)).profiles if p["student_id"] == sid(N - 1))
    assert leader["division"] == 2


@pytest.mark.asyncio
async def test_a_database_missing_a_column_still_gets_its_board(store):
    for row in store.tables["student_profiles"]:
        del row["rank_prev"]
    assert len((await _get("/api/leaderboard", 0))["entries"]) == N


# ── The profile read ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_opening_home_writes_nothing(store):
    store.row(sid(0))["last_active"] = "2026-01-01"
    await _get("/api/home", 0)
    assert [what for what, _, _ in store.calls if what != "select"] == []


@pytest.mark.asyncio
@pytest.mark.parametrize("later_by", range(8))
async def test_a_page_opened_during_a_check_in_does_not_undo_it(store, later_by):
    from tools.profile.get_profile import get_profile
    store.row(sid(0)).update(last_active="2026-01-01", checkin_done_today=True)

    async def open_a_page():
        for _ in range(later_by):
            await asyncio.sleep(0)
        await get_profile(sid(0))
    await asyncio.gather(update_profile(sid(0), checkin_done=True), open_a_page())
    assert store.row(sid(0))["checkin_done_today"] is True
