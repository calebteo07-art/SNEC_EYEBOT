"""`field` on GET /api/league/result: last week's final standings in the caller's own league.

The Monday replay re-runs last week's race, so it needs the whole league's finish, not just
the caller's. It may carry only what the board already shows, and only for the caller's own
league and the week that just closed, both read from the caller's own `league_week` row (the
JWT sub). Nothing a client sends can widen it.

Every DB seam is faked. `league_week` is faked as a table that answers by week, the way the
real query does, and it holds rows from another league and from two other weeks: if the
handler ever asks for the wrong week or keeps the wrong division, they show up here.
"""
import asyncio
from contextlib import ExitStack
from datetime import date
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)
pytestmark = pytest.mark.usefixtures("cohort_read_each_visit")

WEEK = date(2026, 12, 14)        # a Monday (SGT): the live week
PREV = "2026-12-07"              # the week that just closed: the replay's week
OLDER = "2026-11-30"             # a week before that
LIVE = WEEK.isoformat()

ROW_KEYS = {"name", "rank_final", "xp_final", "outcome", "is_you", "avatar_config"}
RESULT_KEYS = {"week_start", "outcome", "rank_final", "xp_final",
               "from_division_name", "to_division_name"}


def _lw(sid, week, division, xp, rank, outcome):
    return {"student_id": sid, "week_start": week, "division": division,
            "xp_final": xp, "rank_final": rank, "outcome": outcome}


# Last week in Volt (division 2), shuffled on purpose: the order must come from rank_final.
LEAGUE_WEEK = [
    _lw("eve", PREV, 2, 1200, 7, "held"),
    _lw("cy", PREV, 2, 2900, 3, "promoted"),
    _lw("me", PREV, 2, 2840, 6, "held"),
    _lw("ann", PREV, 2, 3100, 1, "promoted"),
    _lw("hid", PREV, 2, 2860, 5, "held"),           # ranked, then hid from the board
    _lw("dee", PREV, 2, 2880, 4, "held"),
    _lw("gone", PREV, 2, 900, 8, "held"),           # access revoked since: off the board
    _lw("late_hid", PREV, 2, 400, None, None),      # hidden at the close: sealed, never ranked
    _lw("bob", PREV, 2, 2950, 2, "promoted"),
    # Another league, the same week.
    _lw("sol1", PREV, 3, 3900, 1, "promoted"),
    _lw("sol2", PREV, 3, 3800, 2, "promoted"),
    # Volt again, but other weeks.
    _lw("old1", OLDER, 2, 5000, 1, "promoted"),
    _lw("me", OLDER, 2, 1500, 3, "promoted"),
    _lw("next1", LIVE, 2, 9000, 1, None),
]


def _prof(sid, division, **extra):
    return {"student_id": sid, "role": "OA", "division": division, "xp": 1000,
            "xp_week": 0, "xp_week_start": LIVE,
            "avatar_config": {"preset": f"eyecon-{sid}"}, **extra}


# The board's population today. Ann, Bob and Cy were promoted out of Volt on Monday, so their
# profiles already say division 3: the league comes from the closed week's rows, never from
# where anyone stands now.
PROFILES = [
    _prof("ann", 3), _prof("bob", 3), _prof("cy", 3),
    _prof("dee", 2), _prof("me", 2), _prof("eve", 2, avatar_config=None),
    _prof("hid", 2, leaderboard_hidden=True),
    _prof("late_hid", 2, leaderboard_hidden=True),
    _prof("sol1", 4), _prof("sol2", 4), _prof("old1", 3), _prof("next1", 2),
]
CONSENT = [
    {"student_id": sid, "student_name": name} for sid, name in [
        ("ann", "Ann Tan"), ("bob", "Bob Lee"), ("cy", "Cy Ong"), ("dee", "Dee Lim"),
        ("me", "Siti Hajar"), ("eve", "Eve Koh"), ("hid", "Hana Ho"),
        ("late_hid", "Lena Wu"), ("gone", "Gary Goh"), ("sol1", "Sol One"),
        ("sol2", "Sol Two"), ("old1", "Olu Old"), ("next1", "Nia Next"),
    ]
]

EXPECTED_FIELD = [
    {"name": "Ann Tan", "rank_final": 1, "xp_final": 3100, "outcome": "promoted",
     "is_you": False, "avatar_config": {"preset": "eyecon-ann"}},
    {"name": "Bob Lee", "rank_final": 2, "xp_final": 2950, "outcome": "promoted",
     "is_you": False, "avatar_config": {"preset": "eyecon-bob"}},
    {"name": "Cy Ong", "rank_final": 3, "xp_final": 2900, "outcome": "promoted",
     "is_you": False, "avatar_config": {"preset": "eyecon-cy"}},
    {"name": "Dee Lim", "rank_final": 4, "xp_final": 2880, "outcome": "held",
     "is_you": False, "avatar_config": {"preset": "eyecon-dee"}},
    {"name": "Siti Hajar", "rank_final": 6, "xp_final": 2840, "outcome": "held",
     "is_you": True, "avatar_config": {"preset": "eyecon-me"}},
    {"name": "Eve Koh", "rank_final": 7, "xp_final": 1200, "outcome": "held",
     "is_you": False, "avatar_config": None},
]


def _cookies(sub: str) -> dict:
    return {"eyebot_token": create_access_token(sub, "student", "OA")}


def get_result(*, sub="me", table=None, profiles=None, consent=None, seen=None,
               query="", fail=None):
    """GET the result with the clock pinned to WEEK and every DB read faked.

    `get_league_week` and `get_league_week_all` both answer from `table` by week, as the
    real queries do. `fail` maps a db function name to a side_effect that replaces it.
    Returns (response, {name: mock})."""
    table = LEAGUE_WEEK if table is None else table

    async def one_row(student_id, week_start):
        return next((r for r in table
                     if r["student_id"] == student_id and r["week_start"] == week_start), None)

    async def week_rows(week_start):
        return [r for r in table if r["week_start"] == week_start]

    fakes = {
        "get_league_week": AsyncMock(side_effect=one_row),
        "get_profile": AsyncMock(return_value={"league_result_seen_week": seen} if seen else {}),
        "get_league_week_all": AsyncMock(side_effect=week_rows),
        "get_active_leaderboard_profiles": AsyncMock(
            return_value=PROFILES if profiles is None else profiles),
        "get_all_consent": AsyncMock(return_value=CONSENT if consent is None else consent),
    }
    for name, effect in (fail or {}).items():
        fakes[name] = AsyncMock(side_effect=effect)

    with ExitStack() as stack:
        stack.enter_context(patch("tools.shared.clock.app_week_start", return_value=WEEK))
        for name, fake in fakes.items():
            stack.enter_context(patch(f"tools.shared.db.{name}", new=fake))
        r = client.get(f"/api/league/result{query}", cookies=_cookies(sub))
    return r, fakes


# ── Shape and order ───────────────────────────────────────────────────────────

def test_field_rows_have_the_board_shape_and_come_in_finishing_order():
    """Six keys per row, nothing else, sorted by rank_final, and every existing key of the
    result unchanged beside it. `pool_final` is the league's size at the close: 8 ranked
    rows, though only 6 are still on the board to show."""
    r, _ = get_result()
    assert r.status_code == 200
    body = r.json()
    assert set(body) == RESULT_KEYS | {"field", "pool_final"}
    assert body["pool_final"] == 8
    assert body["week_start"] == PREV
    assert body["outcome"] == "held"
    assert body["rank_final"] == 6
    assert body["xp_final"] == 2840
    assert body["from_division_name"] == body["to_division_name"] == "Volt"

    field = body["field"]
    assert all(set(row) == ROW_KEYS for row in field)
    assert field == EXPECTED_FIELD
    assert [row["rank_final"] for row in field] == sorted(row["rank_final"] for row in field)
    assert all("student_id" not in row for row in field)   # ids never leave the server


def test_a_league_above_thirty_is_sent_whole():
    """The rollover never splits a league, so one can pass 30. A cap would leave everyone
    from 31st down out of their own replay: here the caller finished 41st of 45."""
    big = [_lw(f"s{i:02d}", PREV, 1, 5000 - i, i + 1, "held") for i in reversed(range(45))]
    big_profiles = [_prof(f"s{i:02d}", 1) for i in range(45)]
    big_consent = [{"student_id": f"s{i:02d}", "student_name": f"Name {i:02d}"}
                   for i in range(45)]
    body = get_result(sub="s40", table=big, profiles=big_profiles,
                      consent=big_consent)[0].json()
    assert body["rank_final"] == 41
    assert body["pool_final"] == 45
    field = body["field"]
    assert [row["rank_final"] for row in field] == list(range(1, 46))
    assert [row["rank_final"] for row in field if row["is_you"]] == [41]


# ── Hidden students ───────────────────────────────────────────────────────────

def test_students_hidden_from_the_board_are_left_out():
    """Hidden now means hidden in the replay too, even for a week they raced visibly: the
    opt-out has no exceptions. A sealed row that was never ranked (hidden at the close) and a
    student no longer on the board (access revoked) are left out the same way.

    `pool_final` still counts whoever hid or left after the close: it is the league's size
    when it closed, so "6th of 8" stays true when only 6 ships are left to draw."""
    body = get_result()[0].json()
    field = body["field"]
    names = [row["name"] for row in field]
    assert "Hana Ho" not in names       # ranked 5th, then hid
    assert "Lena Wu" not in names       # hidden at the close, never ranked
    assert "Gary Goh" not in names      # not on the board any more
    assert 5 not in [row["rank_final"] for row in field]   # the gap is honest, not renumbered
    assert body["pool_final"] == 8      # Hana and Gary counted; Lena (never ranked) is not

    # Hana un-hiding brings her back into the field, and the league size does not move.
    unhidden = [p | {"leaderboard_hidden": False} if p["student_id"] == "hid" else p
                for p in PROFILES]
    body = get_result(profiles=unhidden)[0].json()
    assert "Hana Ho" in [row["name"] for row in body["field"]]
    assert body["pool_final"] == 8

    # The caller hiding takes them out of their own replay, as the board does.
    hidden_me = [p | {"leaderboard_hidden": True} if p["student_id"] == "me" else p
                 for p in PROFILES]
    field = get_result(profiles=hidden_me)[0].json()["field"]
    assert "Siti Hajar" not in [row["name"] for row in field]
    assert not any(row["is_you"] for row in field)


# ── Names as the board shows them ─────────────────────────────────────────────

STAFF_TABLE = [
    _lw("me", PREV, 2, 800, 4, "held"),
    _lw("staff_plain", PREV, 2, 2000, 1, "promoted"),   # no roster row, no chosen name
    _lw("staff_mail", PREV, 2, 1500, 2, "promoted"),    # roster name is an email
    _lw("staff_named", PREV, 2, 1200, 3, "promoted"),   # email roster, chose a name
    _lw("stu_mail", PREV, 2, 500, 5, "held"),           # a student seeded with an email
]
STAFF_PROFILES = [
    _prof("me", 2),
    _prof("staff_plain", 3),
    _prof("staff_mail", 3, display_name=""),
    _prof("staff_named", 3, display_name="Coach Tan"),
    _prof("stu_mail", 2, display_name="  "),
]
STAFF_CONSENT = [
    {"student_id": "me", "student_name": "Siti Hajar"},
    {"student_id": "staff_mail", "student_name": "lim.k@snec.sg"},
    {"student_id": "staff_named", "student_name": "tan.w@snec.sg"},
    {"student_id": "stu_mail", "student_name": "s1234@student.sp.edu.sg"},
]


def test_staff_and_email_only_names_read_as_the_board_shows_them():
    """Staff with no roster row and no chosen name read "Student", and an email is never a
    name. Checked against /api/leaderboard itself, so the two can never drift apart."""
    field = get_result(table=STAFF_TABLE, profiles=STAFF_PROFILES,
                       consent=STAFF_CONSENT)[0].json()["field"]
    names = [row["name"] for row in field]
    assert names == ["Student", "Student", "Coach Tan", "Siti Hajar", "Student"]
    assert not any("@" in n for n in names)

    with patch("tools.shared.clock.app_today", return_value=WEEK), \
         patch("tools.shared.clock.app_week_start", return_value=WEEK), \
         patch("tools.shared.db.get_active_leaderboard_profiles", new_callable=AsyncMock,
               return_value=STAFF_PROFILES), \
         patch("tools.shared.db.get_all_consent", new_callable=AsyncMock,
               return_value=STAFF_CONSENT), \
         patch("tools.shared.db.take_seal", new_callable=AsyncMock, return_value=False), \
         patch("tools.shared.db.set_rank_prev_bulk", new_callable=AsyncMock), \
         patch("tools.api.routers.student.run_rollover", new_callable=AsyncMock):
        board = client.get("/api/leaderboard", cookies=_cookies("me")).json()
    assert sorted(names) == sorted(e["name"] for e in board["entries"])


# ── is_you ────────────────────────────────────────────────────────────────────

def test_is_you_marks_the_caller_by_id_and_nobody_else():
    """Exactly one row is the caller's, keyed by id rather than name: two students can share
    a name, and the replay must not hand the caller someone else's ship."""
    field = get_result()[0].json()["field"]
    assert [row["name"] for row in field if row["is_you"]] == ["Siti Hajar"]

    field = get_result(sub="dee")[0].json()["field"]
    assert [row["rank_final"] for row in field if row["is_you"]] == [4]

    twin = [c | {"student_name": "Siti Hajar"} if c["student_id"] == "eve" else c
            for c in CONSENT]
    field = get_result(consent=twin)[0].json()["field"]
    assert [row["name"] for row in field].count("Siti Hajar") == 2
    assert [row["rank_final"] for row in field if row["is_you"]] == [6]


# ── Scope: the caller's own league and last week, from the JWT ────────────────

def test_field_is_scoped_to_the_callers_league_and_last_week():
    """Another league's rows and other weeks' rows exist in the fake table and never appear.
    The week is the one that just closed, the league is the one on the caller's own row, and
    query parameters change nothing."""
    r, fakes = get_result()
    names = {row["name"] for row in r.json()["field"]}
    assert names == {row["name"] for row in EXPECTED_FIELD}
    assert not names & {"Sol One", "Sol Two"}           # division 3, same week
    assert not names & {"Olu Old", "Nia Next"}          # division 2, other weeks
    assert {row["xp_final"] for row in r.json()["field"] if row["is_you"]} == {2840}
    fakes["get_league_week"].assert_awaited_once_with("me", PREV)
    fakes["get_league_week_all"].assert_awaited_once_with(PREV)

    # A client cannot ask for another league or week.
    probed = get_result(query=f"?week_start={OLDER}&division=3&student_id=sol1")[0].json()
    assert probed["field"] == EXPECTED_FIELD
    assert probed["pool_final"] == r.json()["pool_final"] == 8

    # The league is the caller's row from the closed week, not where they stand today: Ann
    # was promoted out of Volt, so her profile says division 3, but her replay is Volt's.
    ann = get_result(sub="ann")[0].json()
    assert ann["from_division_name"] == "Volt"
    assert [row["name"] for row in ann["field"]] == [row["name"] for row in EXPECTED_FIELD]
    assert [row["name"] for row in ann["field"] if row["is_you"]] == ["Ann Tan"]

    # And Sol One's replay is Solar's race, with none of Volt in it.
    sol = get_result(sub="sol1")[0].json()
    assert [row["name"] for row in sol["field"]] == ["Sol One", "Sol Two"]
    assert sol["pool_final"] == 2


# ── A null result is unchanged ────────────────────────────────────────────────

def test_a_null_result_is_unchanged_and_pays_for_no_field_reads():
    """Already seen, or no closed row: exactly `{"result": None}`, as before. The field reads
    sit behind that check, so the ordinary page load never scans the cohort."""
    for kwargs in ({"seen": PREV}, {"sub": "nobody"}):
        r, fakes = get_result(**kwargs)
        assert r.status_code == 200
        assert r.json() == {"result": None}
        for name in ("get_league_week_all", "get_active_leaderboard_profiles",
                     "get_all_consent"):
            fakes[name].assert_not_awaited()


# ── A failed read is never a 500 ──────────────────────────────────────────────

async def _hang(*_args, **_kwargs):
    await asyncio.sleep(5)


@pytest.mark.parametrize("fail", [
    {"get_league_week_all": RuntimeError('relation "league_week" does not exist')},
    {"get_active_leaderboard_profiles": RuntimeError("supabase timeout")},
    {"get_all_consent": RuntimeError("connection reset")},
    {"get_active_leaderboard_profiles": _hang},
], ids=["league_week", "profiles", "consent", "hang"])
def test_a_failed_field_read_returns_the_result_without_field(fail):
    """The ceremony still shows; only the replay is lost, and `pool_final` goes with it so
    the card never pairs a league size with no field. A read that hangs is cut off by the
    timeout rather than holding the request open."""
    with patch("tools.api.routers.student._FIELD_TIMEOUT_S", 0.2):
        r, _ = get_result(fail=fail)
    assert r.status_code == 200
    body = r.json()
    assert "field" not in body and "pool_final" not in body
    assert set(body) == RESULT_KEYS
    assert body["outcome"] == "held" and body["rank_final"] == 6


# ── One consent read per request ──────────────────────────────────────────────

def test_the_result_reads_the_consent_table_once():
    """The board helper and the name map both need `student_consent`. The route used to read
    it twice per request, once inside get_active_leaderboard_profiles and once for the names.
    Here the helper runs for real over faked base tables, so a second scan shows up as a
    second await, and the body must match the one the faked-helper tests pin."""
    approved = [{"email": f"{c['student_id']}@snec.test"} for c in CONSENT]
    consent = [c | {"email": f"{c['student_id']}@snec.test"} for c in CONSENT]
    base = {
        "get_all_profiles": AsyncMock(return_value=PROFILES),
        "get_all_approved": AsyncMock(return_value=approved),
        "get_all_consent": AsyncMock(return_value=consent),
        "get_all_supervisors": AsyncMock(return_value=[]),
    }

    async def one_row(student_id, week_start):
        return next((r for r in LEAGUE_WEEK
                     if r["student_id"] == student_id and r["week_start"] == week_start), None)

    async def week_rows(week_start):
        return [r for r in LEAGUE_WEEK if r["week_start"] == week_start]

    with ExitStack() as stack:
        stack.enter_context(patch("tools.shared.clock.app_week_start", return_value=WEEK))
        stack.enter_context(patch("tools.shared.db.super_admin_email", return_value=""))
        stack.enter_context(patch("tools.shared.db.get_league_week",
                                  new=AsyncMock(side_effect=one_row)))
        stack.enter_context(patch("tools.shared.db.get_league_week_all",
                                  new=AsyncMock(side_effect=week_rows)))
        stack.enter_context(patch("tools.shared.db.get_profile",
                                  new=AsyncMock(return_value={})))
        for name, fake in base.items():
            stack.enter_context(patch(f"tools.shared.db.{name}", new=fake))
        r = client.get("/api/league/result", cookies=_cookies("me"))

    assert r.status_code == 200
    assert base["get_all_consent"].await_count == 1, (
        f"consent scanned {base['get_all_consent'].await_count}x")
    assert base["get_all_profiles"].await_count == 1
    body = r.json()
    assert body == get_result()[0].json()
    assert body["field"] == EXPECTED_FIELD and body["pool_final"] == 8
