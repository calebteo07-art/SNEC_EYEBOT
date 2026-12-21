"""Deck completion under FLASHCARD_SCHEDULER: SM-2 by default, FSRS when asked.

With the flag off nothing about scheduling changes. With it on, the server
reads each card's own stored state (never the numbers the client echoes back),
a correct tap is Good and a miss is Again, and the real time since the last
review is what the model sees.
"""
from datetime import date, datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.server import app
from tools.flashcards import fsrs, sm2
from tools.shared.config import flashcard_scheduler


async def _post(body):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        return await ac.post("/api/flashcards/complete", json=body,
                             headers=auth_headers(role="OA", sub="stud-fsrs"))


@pytest.fixture
def wired(monkeypatch):
    """The endpoint with its store calls replaced by recorders."""
    from tools.api.routers import student as mod

    class Wired:
        sm2_writes: list = []
        fsrs_writes: list = []
        state_reads: list = []
        rows: dict = {}

    w = Wired()
    w.sm2_writes, w.fsrs_writes, w.state_reads, w.rows = [], [], [], {}

    async def _sm2_write(cid, interval, ease, reps, due):
        w.sm2_writes.append((cid, interval, ease, reps, due))

    async def _fsrs_write(student_id, card_id, plan, next_due, reviewed_at):
        w.fsrs_writes.append((student_id, card_id, plan, next_due, reviewed_at))

    async def _states(student_id, card_ids):
        w.state_reads.append((student_id, list(card_ids)))
        return {cid: w.rows[cid] for cid in card_ids if cid in w.rows}

    async def _profile(_sid):
        return {"xp": 10}

    async def _update_profile(_sid, **_k):
        pass

    monkeypatch.setattr(mod, "update_card_sm2", _sm2_write)
    monkeypatch.setattr(mod, "update_card_schedule", _fsrs_write)
    monkeypatch.setattr(mod, "get_card_states", _states)
    monkeypatch.setattr(mod, "get_profile", _profile)
    monkeypatch.setattr(mod, "update_profile", _update_profile)
    return w


C1 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0001"
C2 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0002"

BODY = {"xp_delta": 5, "results": [
    {"card_id": C1, "correct": True, "repetitions": 0, "easiness": 2.5, "interval_days": 0},
    {"card_id": C2, "correct": False, "repetitions": 2, "easiness": 2.4, "interval_days": 6},
]}


class TestTheFlag:
    @pytest.mark.parametrize("value", [None, "", "sm2", "SM2", "nonsense"])
    def test_anything_but_fsrs_is_sm2(self, value):
        env = {} if value is None else {"FLASHCARD_SCHEDULER": value}
        assert flashcard_scheduler(env) == "sm2"

    @pytest.mark.parametrize("value", ["fsrs", " FSRS "])
    def test_fsrs_is_opt_in(self, value):
        assert flashcard_scheduler({"FLASHCARD_SCHEDULER": value}) == "fsrs"


class TestFlagOff:
    @pytest.mark.asyncio
    async def test_scheduling_is_exactly_sm2_and_no_state_is_read(self, wired, monkeypatch):
        monkeypatch.delenv("FLASHCARD_SCHEDULER", raising=False)
        r = await _post(BODY)
        assert r.status_code == 200
        assert wired.state_reads == [] and wired.fsrs_writes == []
        got = {w[0]: w[1:4] for w in wired.sm2_writes}
        assert got == {C1: sm2.next_review(5, 0, 2.5, 0), C2: sm2.next_review(2, 2, 2.4, 6)}
        assert {w[0]: w[4] for w in wired.sm2_writes} == {
            cid: (date.today() + timedelta(days=days)).isoformat()
            for cid, (days, _, _) in got.items()}


class TestFlagOn:
    @pytest.fixture(autouse=True)
    def _on(self, monkeypatch):
        monkeypatch.setenv("FLASHCARD_SCHEDULER", "fsrs")

    @pytest.mark.asyncio
    async def test_one_read_for_the_deck_scoped_to_the_caller(self, wired):
        wired.rows = {C1: {"interval_days": 0}, C2: {"interval_days": 0}}
        r = await _post(BODY)
        assert r.status_code == 200
        assert wired.state_reads == [("stud-fsrs", [C1, C2])]
        assert wired.sm2_writes == []
        assert {w[0] for w in wired.fsrs_writes} == {"stud-fsrs"}

    @pytest.mark.asyncio
    async def test_a_correct_tap_is_good_and_a_miss_is_again(self, wired):
        wired.rows = {C1: {"interval_days": 0}, C2: {"interval_days": 0}}
        await _post(BODY)
        plans = {w[1]: w[2] for w in wired.fsrs_writes}
        good, again = fsrs.review(None, fsrs.GOOD), fsrs.review(None, fsrs.AGAIN)
        assert plans[C1].stability == good.stability and plans[C1].interval == 2
        assert plans[C2].stability == again.stability and plans[C2].repetitions == 0

    @pytest.mark.asyncio
    async def test_the_stored_row_decides_not_the_numbers_in_the_request(self, wired):
        last = datetime.now(timezone.utc) - timedelta(days=30, hours=1)
        wired.rows = {C1: {"interval_days": 6, "repetitions": 2,
                           "easiness": fsrs._growth(5.0, 6, 0.9),
                           "stability": 6.0, "difficulty": 5.0,
                           "last_reviewed": last.isoformat()}}
        body = {"results": [{"card_id": C1, "correct": True,
                             "repetitions": 0, "easiness": 9.9, "interval_days": 999}]}
        await _post(body)
        (_, _, plan, next_due, reviewed_at), = wired.fsrs_writes
        want = fsrs.review(fsrs.MemoryState(6.0, 5.0), fsrs.GOOD, 30)  # 30 real days, not 6
        assert plan.stability == pytest.approx(want.stability)
        assert plan.repetitions == 3
        today = datetime.now(timezone.utc).date()
        assert next_due == (today + timedelta(days=plan.interval)).isoformat()
        assert abs(datetime.fromisoformat(reviewed_at) - datetime.now(timezone.utc)) < timedelta(minutes=1)

    @pytest.mark.asyncio
    async def test_a_card_that_is_not_the_callers_is_never_written(self, wired):
        wired.rows = {C1: {"interval_days": 0}}  # c2 belongs to someone else
        r = await _post(BODY)
        assert r.status_code == 200
        assert [w[1] for w in wired.fsrs_writes] == [C1]

    @pytest.mark.asyncio
    async def test_no_interval_passes_the_course_cap(self, wired):
        last = datetime.now(timezone.utc) - timedelta(days=60)
        wired.rows = {C1: {"interval_days": 60, "stability": 300.0, "difficulty": 4.0,
                           "easiness": fsrs._growth(4.0, 60, 0.9),
                           "repetitions": 6, "last_reviewed": last.isoformat()}}
        await _post({"results": [{"card_id": C1, "correct": True}]})
        assert wired.fsrs_writes[0][2].interval == fsrs.COURSE_INTERVAL_CAP

    @pytest.mark.asyncio
    async def test_a_failed_state_read_never_fails_the_deck(self, wired, monkeypatch):
        from tools.api.routers import student as mod

        async def _boom(*_a):
            raise RuntimeError("supabase is down")

        monkeypatch.setattr(mod, "get_card_states", _boom)
        r = await _post(BODY)
        assert r.status_code == 200 and r.json()["xp"] == 10
        assert wired.fsrs_writes == [] and wired.sm2_writes == []

    @pytest.mark.asyncio
    async def test_one_failed_write_does_not_stop_the_others(self, wired, monkeypatch):
        from tools.api.routers import student as mod
        wired.rows = {C1: {"interval_days": 0}, C2: {"interval_days": 0}}
        written = []

        async def _flaky(student_id, card_id, plan, next_due, reviewed_at):
            if card_id == C1:
                raise RuntimeError("write failed")
            written.append(card_id)

        monkeypatch.setattr(mod, "update_card_schedule", _flaky)
        r = await _post(BODY)
        assert r.status_code == 200 and written == [C2]

    @pytest.mark.asyncio
    async def test_a_deck_with_no_card_ids_reads_nothing(self, wired):
        r = await _post({"results": [{"correct": True}]})
        assert r.status_code == 200 and wired.state_reads == []

    @pytest.mark.asyncio
    async def test_an_id_spelled_another_way_still_finds_its_card(self, wired):
        wired.rows = {C1: {"interval_days": 0}}
        r = await _post({"results": [{"card_id": "{" + C1.upper() + "}", "correct": True}]})
        assert r.status_code == 200
        assert wired.state_reads == [("stud-fsrs", [C1])]
        assert [w[1] for w in wired.fsrs_writes] == [C1]

    @pytest.mark.asyncio
    async def test_an_id_that_is_no_uuid_costs_only_itself(self, wired):
        wired.rows = {C1: {"interval_days": 0}}
        r = await _post({"results": [{"card_id": "not-a-uuid", "correct": True},
                                     {"card_id": C1, "correct": True}]})
        assert r.status_code == 200
        assert wired.state_reads == [("stud-fsrs", [C1])]
        assert [w[1] for w in wired.fsrs_writes] == [C1]

    @pytest.mark.asyncio
    async def test_a_row_the_model_cannot_read_costs_only_itself(self, wired, monkeypatch):
        from tools.api.routers import student as mod
        wired.rows = {C1: {"interval_days": 0}, C2: {"interval_days": 0}}
        real = fsrs.schedule

        def _one_bad_row(row, rating, now):
            if rating == fsrs.GOOD:
                raise OverflowError("math range error")
            return real(row, rating, now)

        monkeypatch.setattr(mod.fsrs, "schedule", _one_bad_row)
        r = await _post(BODY)
        assert r.status_code == 200 and r.json()["xp"] == 10
        assert [w[1] for w in wired.fsrs_writes] == [C2]
