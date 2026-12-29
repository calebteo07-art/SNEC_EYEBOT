"""The pool a day in the clinic books from: GET /api/cases/day.

The day (frontend/src/components/clinic/day.ts) books patients from cases and asks about
the order of each one's checklist. This route gives it the cases and the checklists, and
gives nothing the case routes would refuse:

  * a case outside the student's role pool is not in it;
  * a case the tier gate still locks is not in it (the checklist route refuses those);
  * a case whose checklist the database does not have, or has under another name, is not
    in it: the ledger reads a checklist by its exact name;
  * it carries the patient's name and age, the procedure, the minutes and the steps, and
    nothing else of the case (no findings, no history, no rubric);
  * a checklist is read once however many cases name it, and off the event loop; a name
    the database does not have is not asked for again on the next read;
  * a read that fails or times out is a 503, never an empty pool: the screen would tell the
    student they have nothing unlocked.
"""
import threading
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from fastapi.testclient import TestClient

from tools.api.server import app
from tools.shared.jwt_utils import create_access_token


def _case(case_id, role, difficulty, procedure, minutes=10, topic="visual_acuity"):
    return {
        "case_id": case_id, "title": f"title of {case_id}", "difficulty": difficulty,
        "topic": topic, "role": role, "estimated_minutes": minutes,
        "checklist_procedure": procedure,
        "patient": {"name": f"Patient {case_id}", "age": 61, "presenting_complaint": "a secret complaint"},
        "examination_findings": {"iop": "a secret finding"}, "rubric": {"x": 1}, "history": {"h": "secret"},
    }


def _checklist(name, n=3):
    return {"procedure_name": name, "total_steps": n, "steps": {"steps": [
        {"step_number": i, "action": f"{name} step {i}.", "critical": i == 2, "category": "procedure", "notes": "a note"}
        for i in range(1, n + 1)
    ]}}


CASES = {c["case_id"]: c for c in [
    _case("oa_easy", "OA", "beginner", "Distance Vision"),
    _case("oa_easy_2", "OA", "beginner", "Distance Vision", minutes=15),
    _case("oa_hard", "OA", "advanced", "Lens Meter"),
    _case("ot_easy", "OT", "beginner", "Basic Biometry"),
    _case("oa_no_checklist", "OA", "beginner", "A procedure nobody wrote down"),
    _case("oa_other_name", "OA", "beginner", "Tonometry"),
    {**_case("oa_unnamed", "OA", "beginner", ""), "checklist_procedure": None},
]}
DB = {name: _checklist(name) for name in ("Distance Vision", "Lens Meter", "Basic Biometry")}


def _lookup(calls, threads):
    def get(name):
        calls.append(name)
        threads.append(threading.get_ident())
        if name == "Tonometry":  # the database's partial match: another checklist's row
            return _checklist("Non-Contact Tonometry (SOP)")
        return DB.get(name)
    return get


def _get(account="student", student_role="OA", progress=None, calls=None, threads=None, loop=None):
    calls = [] if calls is None else calls
    threads = [] if threads is None else threads

    async def read_progress(_student_id):
        if loop is not None:
            loop.append(threading.get_ident())  # the event loop's own thread
        return progress or {}
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch.dict("tools.api.routers.cases._DAY_MISSING", {}, clear=True), \
         patch("tools.api.routers.cases.get_case_progress", new=read_progress), \
         patch("tools.api.routers.cases.get_checklist_by_name", side_effect=_lookup(calls, threads)):
        client = TestClient(app)
        cookies = {"eyebot_token": create_access_token("stu-day", account, student_role)}
        return client.get("/api/cases/day", cookies=cookies)


def _ids(response):
    assert response.status_code == 200, response.text
    return [p["id"] for p in response.json()["patients"]]


def test_it_needs_a_session():
    assert TestClient(app).get("/api/cases/day").status_code == 401


def test_a_new_student_gets_their_unlocked_cases_that_name_a_checklist():
    # Not the OT case (another pool), not the advanced one (locked), not the three whose
    # checklist is missing, misnamed or unnamed.
    assert _ids(_get()) == ["oa_easy", "oa_easy_2"]


def test_another_pool_gets_its_own():
    assert _ids(_get(student_role="OT")) == ["ot_easy"]


def test_a_case_the_tier_gate_has_unlocked_is_in():
    # Three completions in any topic open a tier whose own topic has no case below it.
    done = {cid: {"best_score": 30} for cid in ("oa_easy", "oa_easy_2", "oa_no_checklist")}
    locked = _ids(_get(progress={}))
    assert "oa_hard" not in locked
    # The gate is the case list's own: whatever it says of this progress, the pool agrees.
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch("tools.api.routers.cases.get_case_progress", new=AsyncMock(return_value=done)), \
         patch("tools.api.routers.cases.get_profile", new=AsyncMock(return_value={"role": "OA"})), \
         patch("tools.api.routers.cases.get_checklist_by_name", side_effect=_lookup([], [])):
        client = TestClient(app)
        cookies = {"eyebot_token": create_access_token("stu-day", "student", "OA")}
        listed = {c["case_id"]: c["locked"] for c in client.get("/api/cases", cookies=cookies).json()["cases"]}
        pool = _ids(client.get("/api/cases/day", cookies=cookies))
    named = {"oa_easy", "oa_easy_2", "oa_hard"}
    assert set(pool) == {cid for cid in named if not listed[cid]}
    assert listed["oa_hard"] is False, "the fixture is meant to unlock it"


def test_staff_see_every_pool_unlocked():
    assert _ids(_get(account="trainer", student_role="")) == ["oa_easy", "oa_easy_2", "oa_hard", "ot_easy"]


def test_a_patient_carries_the_checklist_and_nothing_else_of_the_case():
    body = _get().json()
    assert set(body) == {"patients"}
    first = body["patients"][0]
    assert first == {
        "id": "oa_easy", "name": "Patient oa_easy", "age": 61, "procedure": "Distance Vision", "minutes": 10,
        "steps": [
            {"number": 1, "action": "Distance Vision step 1.", "critical": False, "category": "procedure"},
            {"number": 2, "action": "Distance Vision step 2.", "critical": True, "category": "procedure"},
            {"number": 3, "action": "Distance Vision step 3.", "critical": False, "category": "procedure"},
        ],
    }
    assert "secret" not in _get().text
    assert body["patients"][1]["minutes"] == 15


def test_a_checklist_is_read_once_and_off_the_event_loop():
    calls, threads, loop = [], [], []
    _get(calls=calls, threads=threads, loop=loop)
    # Two cases name Distance Vision; the locked and the other pool's are never looked up.
    assert sorted(calls) == ["A procedure nobody wrote down", "Distance Vision", "Tonometry"]
    assert len(loop) == 1 and threads and loop[0] not in threads, "a checklist read ran on the event loop's thread"


def _with(lookup, progress=None, student_role="OA", missing=None):
    progress_read = progress if progress is not None else AsyncMock(return_value={})
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch.dict("tools.api.routers.cases._DAY_MISSING", missing if missing is not None else {}, clear=True), \
         patch("tools.api.routers.cases.get_case_progress", new=progress_read), \
         patch("tools.api.routers.cases.get_checklist_by_name", side_effect=lookup):
        client = TestClient(app)
        return client.get("/api/cases/day", cookies={"eyebot_token": create_access_token("stu-day", "student", student_role)})


def test_a_checklist_read_that_fails_is_an_error_and_not_an_empty_pool():
    def broken(name):
        raise RuntimeError("the database is away")
    r = _with(broken)
    assert r.status_code == 503 and "could not be read" in r.json()["detail"]


def test_a_checklist_read_that_hangs_is_an_error_too():
    import time as clock

    def slow(name):
        clock.sleep(0.4)
        return DB.get(name)
    with patch("tools.api.routers.cases._DAY_TIMEOUT", 0.05):
        r = _with(slow)
    assert r.status_code == 503
    assert _ids(_with(slow)) == ["oa_easy", "oa_easy_2"], "inside the real timeout the same read is served"


def test_a_name_the_database_does_not_have_is_not_asked_for_again():
    from tools.api.routers import cases as router
    token = {"eyebot_token": create_access_token("stu-day", "student", "OA")}
    calls = []
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch.dict("tools.api.routers.cases._DAY_MISSING", {}, clear=True), \
         patch("tools.api.routers.cases.get_case_progress", new=AsyncMock(return_value={})), \
         patch("tools.api.routers.cases.get_checklist_by_name", side_effect=_lookup(calls, [])):
        client = TestClient(app)
        first = client.get("/api/cases/day", cookies=token)
        asked_first = sorted(calls)
        calls.clear()
        second = client.get("/api/cases/day", cookies=token)
        asked_again = sorted(calls)
        # And only for a while: a checklist added later is found.
        for name in list(router._DAY_MISSING):
            router._DAY_MISSING[name] -= 601
        calls.clear()
        client.get("/api/cases/day", cookies=token)
        asked_late = sorted(calls)
    assert asked_first == ["A procedure nobody wrote down", "Distance Vision", "Tonometry"]
    assert asked_again == ["Distance Vision"], "the two names with no checklist of their own were asked for again"
    assert asked_late == asked_first
    assert _ids(first) == _ids(second) == ["oa_easy", "oa_easy_2"]


def test_a_checklist_with_a_step_that_cannot_be_read_leaves_its_cases_out():
    def odd(name):
        if name == "Distance Vision":
            return {"procedure_name": name, "steps": {"steps": [{"action": "a step with no number"}]}}
        return DB.get(name)
    assert _ids(_with(odd)) == []
    assert _ids(_with(lambda name: {"procedure_name": name, "steps": None})) == []


def test_a_student_with_no_role_in_the_token_gets_the_first_pool():
    # As `_check_case_access` reads it: no role is OA. Never every pool.
    assert _ids(_with(_lookup([], []), student_role="")) == ["oa_easy", "oa_easy_2"]


# The tests above stub the lookup. These go through it to the database's client, because
# the lookup the stations use turns a failed read into None, which here would mean "the
# database has no checklist by that name".

class _Database:
    """The Supabase client as the lookup calls it. `fail` raises at the query."""

    def __init__(self, fail=False):
        self.fail, self.asked = fail, []

    def table(self, _name):
        db = self

        class Query:
            exact = None

            def select(self, *_a):
                return self

            def eq(self, _column, value):
                self.exact = value
                return self

            def ilike(self, *_a):
                return self

            def limit(self, _n):
                return self

            def execute(self):
                if db.fail:
                    raise RuntimeError("the database is away")
                db.asked.append(self.exact)
                row = DB.get(self.exact)
                return SimpleNamespace(data=[row] if row else [])
        return Query()


def _through_the_lookup(client_of):
    """One read of the pool with the real lookup over `client_of()`. The response, and
    the names held as missing when it ended."""
    from tools.api.routers import cases as router
    from tools.kb import search
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch.dict("tools.api.routers.cases._DAY_MISSING", {}, clear=True), \
         patch.dict("tools.kb.search._CHECKLIST_CACHE", {}, clear=True), \
         patch.object(search, "_SUPABASE_ENABLED", True), \
         patch("tools.api.routers.cases.get_case_progress", new=AsyncMock(return_value={})), \
         patch("tools.kb.supabase_client.get_client", side_effect=client_of):
        client = TestClient(app)
        cookies = {"eyebot_token": create_access_token("stu-day", "student", "OA")}
        return client.get("/api/cases/day", cookies=cookies), sorted(router._DAY_MISSING)


def test_through_the_lookup_the_pool_is_the_same_and_the_missing_names_are_held():
    db = _Database()
    r, held = _through_the_lookup(lambda: db)
    assert _ids(r) == ["oa_easy", "oa_easy_2"]
    assert held == ["A procedure nobody wrote down", "Tonometry"]


def test_a_query_the_database_fails_is_a_503_and_no_name_is_held_as_missing():
    r, held = _through_the_lookup(lambda: _Database(fail=True))
    assert r.status_code == 503 and "could not be read" in r.json()["detail"]
    assert held == [], "a read that failed was taken for a checklist the database does not have"


def test_progress_that_could_not_be_read_is_a_503_and_not_a_day_of_beginner_cases():
    # Read as empty, it locked every case the student had unlocked and served a day of
    # foundational patients as if that were all they had: the list answers 503, so does this.
    calls = []
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch.dict("tools.api.routers.cases._DAY_MISSING", {}, clear=True), \
         patch("tools.api.routers.cases.get_case_progress", new=AsyncMock(side_effect=RuntimeError("timeout"))), \
         patch("tools.api.routers.cases.get_checklist_by_name", side_effect=_lookup(calls, [])):
        r = TestClient(app).get("/api/cases/day", cookies={"eyebot_token": create_access_token("stu-day", "student", "OA")})
    assert r.status_code == 503, r.text
    assert calls == [], "no checklist is read for a day that cannot be planned"


def test_a_client_that_cannot_be_made_is_a_503_and_no_name_is_held_as_missing():
    def no_client():
        raise RuntimeError("no connection")
    r, held = _through_the_lookup(no_client)
    assert r.status_code == 503
    assert held == []


def test_after_a_failed_read_the_next_one_serves_the_pool():
    from tools.kb import search
    token = {"eyebot_token": create_access_token("stu-day", "student", "OA")}
    db = _Database(fail=True)
    with patch("tools.api.routers.cases.list_available_cases", return_value=list(CASES)), \
         patch("tools.api.routers.cases.load_case", side_effect=lambda cid: CASES[cid]), \
         patch.dict("tools.api.shared._case_cache", {}, clear=True), \
         patch.dict("tools.api.routers.cases._DAY_MISSING", {}, clear=True), \
         patch.dict("tools.kb.search._CHECKLIST_CACHE", {}, clear=True), \
         patch.object(search, "_SUPABASE_ENABLED", True), \
         patch("tools.api.routers.cases.get_case_progress", new=AsyncMock(return_value={})), \
         patch("tools.kb.supabase_client.get_client", return_value=db):
        client = TestClient(app)
        first = client.get("/api/cases/day", cookies=token)
        db.fail = False
        second = client.get("/api/cases/day", cookies=token)
    assert first.status_code == 503
    assert _ids(second) == ["oa_easy", "oa_easy_2"], "the failed read was held against the next one"


def test_the_lookup_raises_when_the_read_fails():
    # One lookup serves the day and the stations, and neither takes a failed read for
    # "has none": a station would mark against its rubric, which is another set of steps.
    from tools.kb import search
    with patch.dict("tools.kb.search._CHECKLIST_CACHE", {}, clear=True), \
         patch.object(search, "_SUPABASE_ENABLED", True), \
         patch("tools.kb.supabase_client.get_client", return_value=_Database(fail=True)):
        with pytest.raises(Exception):
            search.get_checklist_by_name("Distance Vision")
