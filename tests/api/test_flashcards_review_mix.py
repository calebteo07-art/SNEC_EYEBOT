"""GET /api/flashcards/generate with no topic: the review mix.

Ten places, and three kinds of card that want them. The cards the forecast calls
slipped come first, weakest first, so the count on the review poster and the round
it starts agree. Then the other reviewed cards that are due. Then cards that were
served and never answered (a forfeited round), which under the old read came before
everything. New cards fill what is left. A row whose text has left the bank takes
no place, and the caller is the token and nobody else.
"""
from datetime import date, datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient

from tests.api.conftest import auth_headers
from tools.api.server import app
from tools.flashcards import fsrs
from tools.flashcards.static_cards import get_all_cards
from tools.shared.static_pools import get_rotation_order

BANK = [c["stem"] for c in get_all_cards("OA")]


def _id(i):
    return f"0b0f6d3a-9a51-4c53-8a2e-3f6f3f1f{i:04d}"


def _ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def _day(days_from_today):
    return (date.today() + timedelta(days=days_from_today)).isoformat()


def _reviewed(i, days_ago, stability, due_in):
    interval = fsrs.interval_for(stability)
    return {"card_id": _id(i), "topic_tag": "triage", "interval_days": interval, "repetitions": 2,
            "easiness": fsrs._sm2_easiness(5.0, interval), "stability": stability,
            "difficulty": 5.0, "last_reviewed": _ago(days_ago), "next_due": _day(due_in)}


def _unanswered(i, served_days_ago):
    return {"card_id": _id(i), "topic_tag": "triage", "interval_days": 0, "repetitions": 0,
            "easiness": 2.5, "last_reviewed": None, "next_due": _day(-served_days_ago)}


@pytest.fixture
def wired(monkeypatch):
    from tools.api.routers import student as mod

    class Wired:
        pass

    w = Wired()
    w.rows, w.fronts, w.complete = [], {}, True
    w.state_reads, w.front_reads, w.inserted = [], [], []
    w.states_fail = w.fronts_fail = False
    w.served = None  # what the served-fronts read answers; None is every stem I hold

    def hold(row, stem):
        w.rows.append(row)
        w.fronts[row["card_id"]] = stem
    w.hold = hold

    async def _states(student_id):
        w.state_reads.append(student_id)
        if w.states_fail:
            raise RuntimeError("not a connection error: any failure deals new cards")
        return w.rows, w.complete

    async def _fronts(student_id, card_ids):
        w.front_reads.append((student_id, list(card_ids)))
        if w.fronts_fail:
            raise ConnectionError("supabase is down")
        return {cid: w.fronts[cid] for cid in card_ids if cid in w.fronts}

    async def _served(_sid): return set(w.fronts.values()) if w.served is None else w.served
    async def _profile(_sid): return {"role": "OA", "xp": 0}

    async def _insert(_sid, cards):
        w.inserted.extend(c["front"] for c in cards)
        return [{**c, "card_id": f"new{i}"} for i, c in enumerate(cards)]

    monkeypatch.setattr(mod, "get_review_states", _states)
    monkeypatch.setattr(mod, "get_card_fronts", _fronts)
    monkeypatch.setattr(mod, "get_served_static_fronts", _served)
    monkeypatch.setattr(mod, "insert_cards", _insert)
    monkeypatch.setattr(mod, "get_profile", _profile)
    return w


async def _mix(n=10, headers=None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        return await ac.get("/api/flashcards/generate", params={"n": n},
                            headers=headers or auth_headers(role="OA"))


@pytest.mark.asyncio
async def test_slipped_unanswered_and_new_cards_compete_for_ten_places(wired):
    # Six slipped, weaker the longer ago (same stability). Two due and not slipped.
    # Five forfeited weeks ago, which the old read served before any of the others.
    for i in range(6):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5 - i), BANK[i])
    wired.hold(_reviewed(6, 0.6, 1.0, due_in=0), BANK[6])
    wired.hold(_reviewed(7, 0.7, 1.0, due_in=0), BANK[7])
    for i in range(8, 13):
        wired.hold(_unanswered(i, 30 + i), BANK[i])
    wired.hold(_reviewed(13, 1, 50.0, due_in=49), BANK[13])  # held: not in the round

    r = await _mix()
    assert r.status_code == 200
    got = [c["card_id"] for c in r.json()]
    assert got[:6] == [_id(i) for i in (5, 4, 3, 2, 1, 0)], "slipped, weakest first"
    assert set(got[6:8]) == {_id(6), _id(7)}, "then the rest that is due"
    assert got[8:] == [_id(12), _id(11)], "then the longest unanswered, and no room for more"
    assert wired.inserted == [], "ten of my own cards: nothing new is dealt"
    assert [c["stem"] for c in r.json()] == [wired.fronts[c] for c in got]


def _sm2(i, days_ago, interval, due_in):
    """A row the default scheduler wrote: no memory columns."""
    return {"card_id": _id(i), "topic_tag": "triage", "interval_days": interval, "repetitions": 5,
            "easiness": 2.5, "last_reviewed": _ago(days_ago), "next_due": _day(due_in)}


@pytest.mark.asyncio
async def test_a_card_sm2_sent_past_the_course_cap_comes_back_at_the_cap(wired, monkeypatch):
    # Planned 147 days out before the cap went in, reviewed 61 days ago: by its
    # date it is due in 86 days. No write moves it, so the round reads it at 60.
    monkeypatch.delenv("FLASHCARD_SCHEDULER", raising=False)
    wired.hold(_sm2(0, 61, 147, due_in=86), BANK[0])
    wired.hold(_sm2(1, 59, 147, due_in=88), BANK[1])   # a day short of the cap: held
    wired.hold(_sm2(2, 30, 60, due_in=30), BANK[2])    # planned under the cap: held
    r = await _mix()
    assert r.status_code == 200
    assert [c["card_id"] for c in r.json()][0] == _id(0)
    assert not {_id(1), _id(2)} & {c["card_id"] for c in r.json()}
    assert len(wired.inserted) == 9


@pytest.mark.asyncio
async def test_new_cards_fill_what_my_own_leave(wired):
    for i in range(3):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), BANK[i])
    wired.hold(_unanswered(3, 2), BANK[3])
    r = await _mix()
    cards = r.json()
    assert [c["card_id"] for c in cards[:4]] == [_id(2), _id(1), _id(0), _id(3)]
    assert len(cards) == 10 and len(wired.inserted) == 6
    assert not set(wired.inserted) & set(wired.fronts.values()), "a new card is one I do not hold"


@pytest.mark.asyncio
async def test_a_card_whose_text_left_the_bank_takes_no_place(wired):
    # Twelve slipped; the two weakest are no longer in the bank. The old read took
    # ten rows, dropped these two and dealt two new cards in their place.
    for i in range(12):
        stem = f"A question since rewritten {i}" if i >= 10 else BANK[i]
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), stem)
    r = await _mix()
    assert [c["card_id"] for c in r.json()] == [_id(i) for i in range(9, -1, -1)]
    assert wired.inserted == []


@pytest.mark.asyncio
async def test_one_question_held_twice_is_asked_once(wired):
    wired.hold(_reviewed(0, 12, 5.0, due_in=-5), BANK[0])
    wired.hold(_unanswered(1, 3), BANK[0])
    r = await _mix()
    assert [c["stem"] for c in r.json()].count(BANK[0]) == 1
    assert r.json()[0]["card_id"] == _id(0), "the copy with a memory is the one served"


@pytest.mark.asyncio
async def test_a_served_card_carries_its_own_schedule(wired):
    row = {**_reviewed(0, 12, 5.0, due_in=-5), "repetitions": 4, "easiness": 2.1, "interval_days": 5}
    wired.hold(row, BANK[0])
    card = (await _mix()).json()[0]
    assert (card["repetitions"], card["easiness"], card["interval_days"]) == (4, 2.1, 5)


@pytest.mark.asyncio
async def test_the_caller_is_the_token_and_nothing_else(wired):
    wired.hold(_reviewed(0, 12, 5.0, due_in=-5), BANK[0])
    headers = auth_headers(sub="student-a", role="OA")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as ac:
        r = await ac.get("/api/flashcards/generate",
                         params={"n": 10, "student_id": "student-b"}, headers=headers)
    assert r.status_code == 200
    assert wired.state_reads == ["student-a"]
    assert [sid for sid, _ in wired.front_reads] == ["student-a"]


@pytest.mark.asyncio
async def test_one_read_of_text_is_the_rule_and_it_asks_in_order(wired):
    for i in range(300):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), BANK[i])
    r = await _mix(n=20)
    assert len(r.json()) == 20
    (_, asked), = wired.front_reads
    assert len(asked) == 100
    assert asked[0] == _id(299), "the weakest is asked for first"


@pytest.mark.asyncio
async def test_a_page_of_cards_without_text_does_not_hide_the_ones_behind_it(wired):
    # The hundred weakest have left the bank; five slipped cards behind them have not.
    for i in range(5):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), BANK[i])
    for i in range(5, 105):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), f"A question since rewritten {i}")
    r = await _mix()
    assert [c["card_id"] for c in r.json()[:5]] == [_id(i) for i in (4, 3, 2, 1, 0)]
    assert len(wired.front_reads) == 2 and len(wired.inserted) == 5


@pytest.mark.asyncio
async def test_the_text_reads_are_bounded(wired):
    for i in range(1000):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), f"A question since rewritten {i}")
    r = await _mix()
    assert len(r.json()) == 10 and len(wired.front_reads) == 3


@pytest.mark.asyncio
async def test_a_card_due_tomorrow_and_not_slipped_is_not_in_the_round(wired):
    wired.hold(_reviewed(0, 0.5, 2.0, due_in=1), BANK[0])
    r = await _mix()
    assert _id(0) not in [c["card_id"] for c in r.json()]
    assert wired.front_reads == []


@pytest.mark.asyncio
async def test_empty_schedule_columns_read_as_a_new_card(wired):
    row = {**_unanswered(0, 3), "repetitions": None, "easiness": None, "interval_days": None}
    wired.hold(row, BANK[0])
    card = (await _mix()).json()[0]
    assert (card["card_id"], card["repetitions"], card["easiness"], card["interval_days"]) == (_id(0), 0, 2.5, 0)


@pytest.mark.asyncio
@pytest.mark.parametrize("served", ["none", "all"])
async def test_a_new_card_never_repeats_a_question_already_in_the_round(wired, served):
    # The served-fronts read can come back short (one response holds 1,000 rows), and
    # once the whole bank is served the pick wraps to the start of my rotation. So I
    # hold, slipped, the very three cards the pick deals first: they must not be dealt
    # again under themselves.
    first = get_rotation_order("stud-test", len(BANK), "flashcards")[:3]
    for i, at in enumerate(first):
        wired.hold(_reviewed(i, 10 + i, 5.0, due_in=-5), BANK[at])
    wired.served = set() if served == "none" else set(BANK)
    stems = [c["stem"] for c in (await _mix(n=20)).json()]
    assert stems[:3] == [BANK[at] for at in reversed(first)]
    assert len(stems) == len(set(stems))
    assert not set(wired.inserted) & set(stems[:3])


@pytest.mark.asyncio
@pytest.mark.parametrize("broken", ["states_fail", "fronts_fail"])
async def test_a_failed_read_still_deals_a_round(wired, broken):
    wired.hold(_reviewed(0, 12, 5.0, due_in=-5), BANK[0])
    setattr(wired, broken, True)
    r = await _mix()
    assert r.status_code == 200
    assert len(r.json()) == 10 and len(wired.inserted) == 10


@pytest.mark.asyncio
async def test_a_student_with_no_cards_reads_no_text(wired):
    r = await _mix()
    assert len(r.json()) == 10
    assert wired.front_reads == []
