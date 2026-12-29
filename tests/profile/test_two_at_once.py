"""Two rewards at the same moment both count.

Every save reads the row, works out new totals and writes them. Two that overlapped both
started from the same totals, so the second write erased the first: a 100-point station and a
20-point tutor question at once added one of the two.

The store has no memory shared with the app beyond its rows, so what holds here for two
requests in one server process holds for two processes.
"""
import asyncio
from datetime import timedelta

import pytest

from tests.fake_supabase import SID, FakeSupabase, student
from tools.profile.update_profile import ProfileNotSaved, count_tutor_question, update_profile
from tools.shared import db
from tools.shared.clock import app_today


@pytest.fixture
def store():
    with FakeSupabase(student_profiles=[student(xp_today=60)]).connected() as fake:
        yield fake


@pytest.mark.asyncio
async def test_a_station_and_a_tutor_question_at_once_both_count(store):
    await asyncio.gather(
        update_profile(SID, topic="pupil_dilation", score=0.8, xp_delta=100, source="osce"),
        update_profile(SID, xp_delta=20))
    row = store.row(SID)
    assert (row["xp"], row["xp_week"], row["xp_today"], row["coins_earned"]) == (1120, 420, 180, 5120)
    assert row["daily_state"]["activity"]["osce"] == 1
    assert "pupil_dilation" in row["retention_scores"]


@pytest.mark.asyncio
async def test_five_tabs_at_once_all_count(store):
    await asyncio.gather(*(update_profile(SID, xp_delta=10, source="flashcards") for _ in range(5)))
    assert store.row(SID)["xp"] == 1050
    assert store.row(SID)["daily_state"]["activity"]["flashcards"] == 5


@pytest.mark.asyncio
async def test_a_tutor_question_is_counted_and_paid_at_the_same_moment(store):
    """The chat counts the question while the page sends its points."""
    await asyncio.gather(count_tutor_question(SID), update_profile(SID, xp_delta=5),
                         count_tutor_question(SID), update_profile(SID, xp_delta=5))
    assert store.row(SID)["daily_state"]["activity"]["tutor"] == 2
    assert store.row(SID)["xp"] == 1010


@pytest.mark.asyncio
async def test_a_check_in_beside_an_earn_keeps_the_streak_and_the_points(store):
    await asyncio.gather(update_profile(SID, checkin_done=True), update_profile(SID, xp_delta=20))
    row = store.row(SID)
    assert row["streak"] == 1 and row["checkin_history"] == [app_today().isoformat()]
    alone = row["xp"] - 1020   # the check-in's own bonus
    assert alone > 0 and row["coins_earned"] == 5020 + alone


@pytest.mark.asyncio
async def test_a_save_whose_answer_was_lost_is_not_added_again(store):
    """The write landed and its reply timed out. Trying again must find it, not repeat it."""
    store.lose_replies = 1
    await update_profile(SID, xp_delta=20)
    assert store.row(SID)["xp"] == 1020


@pytest.mark.asyncio
async def test_a_lost_answer_is_found_even_after_somebody_else_has_written(store):
    store.lose_replies = 1
    await asyncio.gather(update_profile(SID, xp_delta=20), update_profile(SID, xp_delta=100))
    assert store.row(SID)["xp"] == 1120


@pytest.mark.asyncio
async def test_a_second_try_that_landed_without_an_answer_is_not_called_unsaved(store, monkeypatch):
    """The first write was refused, the second landed and timed out. The student has the points."""
    real, tries = db.update_profile, []

    async def flaky(student_id, **fields):
        tries.append(fields)
        if len(tries) == 1:
            raise RuntimeError("Server disconnected")
        await real(student_id, **fields)
        raise TimeoutError("the read operation timed out")
    monkeypatch.setattr("tools.shared.db.update_profile", flaky)
    await update_profile(SID, xp_delta=20)
    assert store.row(SID)["xp"] == 1020 and len(tries) == 2


@pytest.mark.asyncio
async def test_a_row_that_keeps_changing_is_reported_not_overwritten(store, monkeypatch):
    real = db.update_profile

    async def beaten(student_id, **fields):
        await real(student_id, supervisor_note="", updated_at=str(id(fields)))   # always one step ahead
        await real(student_id, **fields)
    monkeypatch.setattr("tools.shared.db.update_profile", beaten)
    monkeypatch.setattr("tools.profile.update_profile._WAITS", (0, 0, 0))
    with pytest.raises(ProfileNotSaved):
        await update_profile(SID, xp_delta=20)
    assert store.row(SID)["xp"] == 1000


@pytest.mark.asyncio
async def test_two_saves_at_once_on_a_row_with_no_stamp_both_count(store):
    store.row(SID)["updated_at"] = None
    await asyncio.gather(update_profile(SID, xp_delta=100), update_profile(SID, xp_delta=20))
    assert store.row(SID)["xp"] == 1120
    assert store.row(SID)["updated_at"]   # and guarded like any other from here on


@pytest.mark.asyncio
async def test_a_row_that_could_not_be_seen_is_not_replaced_by_a_blank(store, monkeypatch):
    """A row that is not there is created and read again. If it still does not show, what comes
    back is a blank profile, which has no stamp. Saving from that must not wipe the real one."""
    real, reads = db.get_profile, []

    async def late(student_id):
        reads.append(student_id)
        return None if len(reads) <= 2 else await real(student_id)
    monkeypatch.setattr("tools.shared.db.get_profile", late)
    await update_profile(SID, xp_delta=20)
    assert store.row(SID)["xp"] == 1020


# ── The one conditional write ─────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_a_write_from_an_old_read_is_refused(store):
    seen = store.row(SID)["updated_at"]
    await db.update_profile(SID, unless_changed_since=seen, xp=1)
    with pytest.raises(db.ProfileChanged):
        await db.update_profile(SID, unless_changed_since=seen, xp=2)
    assert store.row(SID)["xp"] == 1


@pytest.mark.asyncio
async def test_a_write_from_a_read_with_no_stamp_is_refused_once_there_is_one(store):
    store.row(SID)["updated_at"] = None
    await db.update_profile(SID, unless_changed_since=None, xp=1)
    assert store.row(SID)["updated_at"]
    with pytest.raises(db.ProfileChanged):
        await db.update_profile(SID, unless_changed_since=None, xp=2)
    assert store.row(SID)["xp"] == 1


@pytest.mark.asyncio
async def test_a_plain_setting_is_stored_whatever_the_stamp(store):
    await db.update_profile(SID, display_name="Ann")
    assert store.row(SID)["display_name"] == "Ann"


@pytest.mark.asyncio
async def test_the_stamp_moves_on_even_when_the_clock_is_behind(store):
    """Another server's clock may be ahead. A stamp written twice would let an old read through."""
    ahead = (app_today() + timedelta(days=400)).isoformat() + "T00:00:00+00:00"
    store.row(SID)["updated_at"] = ahead
    await db.update_profile(SID, unless_changed_since=ahead, xp=1)
    assert store.row(SID)["updated_at"] > ahead


@pytest.mark.asyncio
async def test_the_real_client_sends_the_stamp_whole(monkeypatch):
    """The + of +00:00 is a space in a URL unless it is escaped, and then nothing ever matches."""
    import httpx
    from postgrest import AsyncPostgrestClient
    sent = []

    def answer(request):
        sent.append(httpx.QueryParams(request.url.query.decode())["updated_at"])
        return httpx.Response(200, json=[{"student_id": SID}])
    client = AsyncPostgrestClient("http://db.test")
    client.session = httpx.AsyncClient(base_url="http://db.test", transport=httpx.MockTransport(answer))

    async def connect(): return client
    monkeypatch.setattr("tools.shared.db._get_client", connect)
    await db.update_profile(SID, unless_changed_since="2026-12-29T03:12:44.123456+00:00", xp=1)
    await db.update_profile(SID, unless_changed_since=None, xp=1)
    assert sent == ["eq.2026-12-29T03:12:44.123456+00:00", "is.null"]
