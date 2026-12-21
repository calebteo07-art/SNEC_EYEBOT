"""GET /api/flashcards/forecast: what the caller is about to forget.

The caller is the JWT's subject and nobody else. The forecast needs no flag: a
card scheduled by SM-2 is read through the same conversion the scheduler uses.
A failed read is an error, never an empty forecast that reads as "all is well".
"""
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.server import app
from tools.flashcards import fsrs

C1 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0001"
C2 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0002"
C3 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0003"
C4 = "0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f0004"

from tools.flashcards.static_cards import get_all_cards  # noqa: E402

# Questions the OA bank holds today: only these can be asked again.
BANK = [c["stem"] for c in get_all_cards("OA")[:4]]


async def _get(headers=None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        return await ac.get("/api/flashcards/forecast", headers=headers or {})


def _ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


@pytest.fixture
def wired(monkeypatch):
    from tools.api.routers import student as mod

    class Wired:
        rows: list = []
        fronts: dict = {}
        state_reads: list = []
        front_reads: list = []
        states_fail = False
        complete = True
        fronts_fail = False

    w = Wired()
    w.rows, w.fronts, w.state_reads, w.front_reads = [], {}, [], []

    async def _states(student_id):
        w.state_reads.append(student_id)
        if w.states_fail:
            raise ConnectionError("supabase is down")
        return w.rows, w.complete

    async def _fronts(student_id, card_ids):
        w.front_reads.append((student_id, list(card_ids)))
        if w.fronts_fail:
            raise ConnectionError("supabase is down")
        return {cid: w.fronts[cid] for cid in card_ids if cid in w.fronts}

    async def _profile(student_id):
        w.profile_reads.append(student_id)
        if w.profile_fail:
            raise ConnectionError("supabase is down")
        return {"role": "OA"}

    w.profile_reads, w.profile_fail = [], False
    monkeypatch.setattr(mod, "get_review_states", _states)
    monkeypatch.setattr(mod, "get_card_fronts", _fronts)
    monkeypatch.setattr(mod, "get_profile", _profile)  # the role whose bank can ask a card
    return w


@pytest.mark.asyncio
async def test_it_needs_a_signed_in_caller(wired):
    assert (await _get()).status_code == 401
    assert wired.state_reads == []


@pytest.mark.asyncio
async def test_the_caller_is_the_token_and_nothing_else(wired):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        r = await ac.get("/api/flashcards/forecast?student_id=someone-else",
                         headers=auth_headers(role="OA", sub="stud-me"))
    assert r.status_code == 200
    assert wired.state_reads == ["stud-me"]


@pytest.mark.asyncio
async def test_nothing_reviewed_yet(wired):
    r = await _get(auth_headers(sub="stud-new"))
    assert r.status_code == 200
    assert r.json() == {"reviewed": 0, "estimated": 0, "complete": True, "recall_now": None,
                        "slipping": 0, "days": [], "topics": [], "next": []}
    assert wired.front_reads == []  # nothing to name, so nothing to ask for


@pytest.mark.asyncio
async def test_a_forecast_with_labels_and_fronts(wired, monkeypatch):
    monkeypatch.delenv("FLASHCARD_SCHEDULER", raising=False)  # works under the default
    wired.rows = [
        {"card_id": C1, "topic_tag": "pharmacology", "interval_days": 6, "easiness": 2.5,
         "repetitions": 2, "last_reviewed": _ago(12)},
        {"card_id": C2, "topic_tag": "pharmacology", "interval_days": 6, "easiness": 2.5,
         "repetitions": 2, "last_reviewed": _ago(0)},
        {"card_id": C3, "topic_tag": "ocular_emergencies", "interval_days": 1, "easiness": 2.5,
         "repetitions": 0, "last_reviewed": _ago(9)},
    ]
    wired.fronts = {C1: BANK[0], C3: BANK[1]}
    r = await _get(auth_headers(role="OA", sub="stud-me"))
    assert r.status_code == 200
    got = r.json()

    assert got["reviewed"] == 3 and got["slipping"] == 2
    assert got["estimated"] == 3 and got["complete"] is True  # all three are SM-2 rows
    assert 0 < got["recall_now"] < 1
    assert len(got["days"]) == 8 and got["days"][0]["recall"] == got["recall_now"]

    assert [(t["topic_tag"], t["label"]) for t in got["topics"]] == [
        ("ocular_emergencies", "Ocular Emergencies"), ("pharmacology", "Ocular Pharmacology")]

    assert [c["card_id"] for c in got["next"]] == [C3, C1, C2]
    assert [c["front"] for c in got["next"]] == [BANK[1], BANK[0], None]
    assert got["next"][0]["label"] == "Ocular Emergencies"
    stability = fsrs.state_from_sm2(2.5, 6).stability
    assert got["next"][1]["recall_now"] == pytest.approx(fsrs.retrievability(12, stability), abs=1e-3)
    # The slipped cards' text is read to see that the bank can still ask them; then the
    # one named card whose text is not yet in hand.
    assert wired.front_reads == [("stud-me", [C3, C1]), ("stud-me", [C2])]


@pytest.mark.asyncio
async def test_a_card_sm2_sent_past_the_course_cap_counts_as_slipped_at_the_cap(wired, monkeypatch):
    # The poster and the round read one rule: interval 147, reviewed 61 days ago.
    monkeypatch.delenv("FLASHCARD_SCHEDULER", raising=False)
    wired.rows = [
        {"card_id": C1, "topic_tag": "pharmacology", "interval_days": 147, "easiness": 2.5,
         "repetitions": 5, "last_reviewed": _ago(61)},
        {"card_id": C2, "topic_tag": "pharmacology", "interval_days": 147, "easiness": 2.5,
         "repetitions": 5, "last_reviewed": _ago(57)},
    ]
    wired.fronts = {C1: BANK[0], C2: BANK[1]}
    got = (await _get(auth_headers(role="OA", sub="stud-me"))).json()
    assert got["slipping"] == 1 and got["reviewed"] == 2 and got["estimated"] == 2
    assert [d["slipping"] for d in got["days"]] == [1, 1, 1, 2, 2, 2, 2, 2]
    assert [c["card_id"] for c in got["next"]] == [C1, C2]
    assert got["next"][0]["recall_now"] < 0.9 < got["next"][1]["recall_now"]


@pytest.mark.asyncio
async def test_a_failed_read_is_an_error_not_an_empty_forecast(wired):
    wired.states_fail = True
    r = await _get(auth_headers(sub="stud-me"))
    assert r.status_code == 503


@pytest.mark.asyncio
async def test_missing_fronts_cost_only_the_fronts(wired):
    wired.rows = [{"card_id": C1, "topic_tag": "pharmacology", "interval_days": 6,
                   "easiness": 2.5, "repetitions": 2, "last_reviewed": _ago(3)}]
    wired.fronts_fail = True
    r = await _get(auth_headers(sub="stud-me"))
    assert r.status_code == 200
    assert r.json()["next"][0]["front"] is None and r.json()["reviewed"] == 1


@pytest.mark.asyncio
async def test_a_read_that_stopped_short_says_so(wired):
    wired.complete = False
    assert (await _get(auth_headers(sub="stud-me"))).json()["complete"] is False


@pytest.mark.asyncio
async def test_rows_a_database_should_not_hold_never_fail_the_response(wired):
    good = {"card_id": C1, "topic_tag": "pharmacology", "interval_days": 6, "easiness": 2.5,
            "repetitions": 2, "last_reviewed": _ago(3)}
    wired.rows = [
        good, None, "row", {},
        {**good, "card_id": C2, "topic_tag": 7, "easiness": float("nan"), "stability": float("inf")},
        {**good, "card_id": C3, "interval_days": 10**12, "last_reviewed": "0001-01-01T00:00:00"},
        {**good, "card_id": "x", "interval_days": -4},
        {**good, "card_id": "y", "last_reviewed": "9999-12-31T23:59:59+00:00", "stability": -1},
    ]
    # Every row has a question the bank holds: this test is about the numbers, not the text.
    bank = [c["stem"] for c in get_all_cards("OA")[:6]]
    wired.fronts = dict(zip([C1, C2, C3, "x", "y"], bank))
    r = await _get(auth_headers(sub="stud-me"))
    assert r.status_code == 200
    got = r.json()
    assert got["reviewed"] == 4
    assert all(0 <= c["recall_now"] <= 1 for c in got["next"])
    assert all(0 <= d["recall"] <= 1 for d in got["days"])


@pytest.mark.asyncio
async def test_it_is_rate_limited_per_caller(wired):
    codes = [(await _get(auth_headers(sub="stud-busy"))).status_code for _ in range(31)]
    assert codes[:30] == [200] * 30 and codes[30] == 429
    assert (await _get(auth_headers(sub="stud-other"))).status_code == 200


# ── A slipped card that can never be asked is not counted (backlog item 16) ──
# The review mix asks a row only while my role's bank still holds its question,
# and a question held on two rows once. A row it can never ask is never reviewed,
# so it would stay in "at least 14 slipped" for good, and the count never drains.

def _slipped(card_id, days_ago, topic="pharmacology"):
    return {"card_id": card_id, "topic_tag": topic, "interval_days": 6, "easiness": 2.5,
            "repetitions": 2, "last_reviewed": _ago(days_ago)}


def _fresh(card_id):
    return _slipped(card_id, 0)


@pytest.mark.asyncio
async def test_a_slipped_row_the_bank_no_longer_holds_is_left_out_of_everything(wired):
    wired.rows = [_slipped(C1, 12), _slipped(C2, 30, topic="ocular_emergencies"), _fresh(C3)]
    wired.fronts = {C1: BANK[0], C2: "A question since rewritten", C3: BANK[2]}
    got = (await _get(auth_headers(role="OA", sub="stud-me"))).json()

    assert got["slipping"] == 1 and got["reviewed"] == 2
    assert got["days"][0]["slipping"] == 1
    assert [t["topic_tag"] for t in got["topics"]] == ["pharmacology"]
    assert [c["card_id"] for c in got["next"]] == [C1, C3]
    assert got["complete"] is True
    assert wired.profile_reads == ["stud-me"]
    assert all(sid == "stud-me" for sid, _ids in wired.front_reads)


@pytest.mark.asyncio
async def test_only_rows_that_can_never_be_asked_is_nothing_slipping(wired):
    wired.rows = [_slipped(C1, 12), _slipped(C2, 30), _fresh(C3)]
    wired.fronts = {C1: "Rewritten", C3: BANK[2]}  # C2 has no text at all
    got = (await _get(auth_headers(role="OA", sub="stud-me"))).json()
    assert got["slipping"] == 0 and got["reviewed"] == 1
    assert got["recall_now"] is not None


@pytest.mark.asyncio
async def test_a_question_held_on_two_slipped_rows_is_counted_once(wired):
    wired.rows = [_slipped(C1, 12), _slipped(C2, 30), _slipped(C4, 20)]
    wired.fronts = {C1: BANK[0], C2: BANK[0], C4: BANK[1]}
    got = (await _get(auth_headers(role="OA", sub="stud-me"))).json()
    assert got["slipping"] == 2
    assert [c["card_id"] for c in got["next"]] == [C2, C4], "the weaker of the two rows is the one asked"


@pytest.mark.asyncio
async def test_nothing_slipped_reads_nothing_more(wired):
    wired.rows = [_fresh(C1)]
    wired.fronts = {C1: "Rewritten"}
    got = (await _get(auth_headers(role="OA", sub="stud-me"))).json()
    assert got["slipping"] == 0 and got["reviewed"] == 1, "a card that is not slipping is never tested against the bank"
    assert wired.profile_reads == []
    assert wired.front_reads == [("stud-me", [C1])], "only the read that names the next card"


@pytest.mark.asyncio
@pytest.mark.parametrize("broken", ["fronts_fail", "profile_fail"])
async def test_a_failed_check_keeps_the_forecast_as_it_was(wired, broken):
    wired.rows = [_slipped(C1, 12), _slipped(C2, 30)]
    wired.fronts = {C1: BANK[0], C2: "Rewritten"}
    setattr(wired, broken, True)
    r = await _get(auth_headers(role="OA", sub="stud-me"))
    assert r.status_code == 200
    assert r.json()["slipping"] == 2 and r.json()["reviewed"] == 2


@pytest.mark.asyncio
async def test_past_the_rows_the_round_itself_reads_the_count_is_a_floor(wired):
    # The review mix looks 300 rows down the slipped list and no further, so the check
    # does the same; what lies beyond is counted unseen and said to be a floor.
    from tools.api.routers.student import REVIEW_PAGE, REVIEW_PAGES
    seen = REVIEW_PAGE * REVIEW_PAGES
    ids = [f"0b0f6d3a-9a51-4c53-8a2e-{i:012d}" for i in range(seen + 40)]
    # Weakest first is longest ago first: the rows the check reads are all rewritten.
    wired.rows = [_slipped(cid, 400 - i * 0.5) for i, cid in enumerate(ids)]
    wired.fronts = {cid: "Rewritten" for cid in ids}
    got = (await _get(auth_headers(role="OA", sub="stud-me"))).json()
    assert got["slipping"] == 40
    assert got["complete"] is False
    slipped_reads = [ids_ for _sid, ids_ in wired.front_reads][:REVIEW_PAGES]
    assert [len(p) for p in slipped_reads] == [REVIEW_PAGE] * REVIEW_PAGES
