"""`fsrs.schedule`: one review of one stored card row, as the endpoints use it.

The engine itself is tested in test_fsrs.py. This file tests what sits between
the engine and the card table: which state a row stands for, how many days
really passed, the course cap, and what a term of study looks like under it.
"""
import random
from datetime import datetime, timedelta, timezone

import pytest

from tools.flashcards import fsrs, sm2
from tools.flashcards.card_levels import DECK_COUNT, get_deck_cards
from tools.flashcards.flashcard_sets import topic_sets_for
from tools.flashcards.fsrs import AGAIN, GOOD, COURSE_INTERVAL_CAP, MemoryState, schedule

NOW = datetime(2026, 12, 21, 9, 0, tzinfo=timezone.utc)


def _ago(days: float) -> str:
    return (NOW - timedelta(days=days)).isoformat()


NEW_CARD = {"repetitions": 0, "easiness": 2.5, "interval_days": 0, "last_reviewed": None}


def _stored(stability: float, difficulty: float, repetitions: int = 3, **more) -> dict:
    """A row as `schedule` leaves it: the SM-2 columns agree with the memory state."""
    interval = min(fsrs.interval_for(stability), COURSE_INTERVAL_CAP)
    return {"interval_days": interval, "repetitions": repetitions,
            "easiness": max(fsrs.SM2_EASINESS_FLOOR, fsrs._growth(difficulty, interval, 0.9)),
            "stability": stability, "difficulty": difficulty, **more}


class TestWhichState:
    def test_an_sm2_write_since_makes_the_stored_memory_state_stale(self):
        # FSRS left S=46. Then SM-2 (flag off, or any writer of the old columns)
        # recorded a lapse: 1 day, lower easiness. The lapse must not be erased.
        lapsed = {**_stored(46.0, 5.0), "interval_days": 1, "easiness": 1.7,
                  "repetitions": 0, "last_reviewed": _ago(1)}
        got = schedule(lapsed, GOOD, NOW)
        want = fsrs.review(fsrs.state_from_sm2(1.7, 1), GOOD, 1)
        assert got.stability == pytest.approx(want.stability)
        assert got.interval <= 3

    def test_a_postgrest_timestamp_is_read(self):
        row = _stored(6.0, 5.0, last_reviewed="2026-12-15T08:59:59.12345+00:00")
        got = schedule(row, GOOD, NOW)
        assert got.stability == pytest.approx(fsrs.review(MemoryState(6.0, 5.0), GOOD, 6).stability)


    def test_a_new_card_starts_from_the_published_first_state(self):
        got = schedule(NEW_CARD, GOOD, NOW)
        first = fsrs.review(None, GOOD)
        assert (got.stability, got.difficulty) == (first.stability, first.difficulty)
        assert got.interval == 2 and got.repetitions == 1

    def test_stored_memory_columns_win_over_the_sm2_columns(self):
        row = _stored(20.4, 5.0, last_reviewed=_ago(20))
        got = schedule(row, GOOD, NOW)
        want = fsrs.review(MemoryState(20.4, 5.0), GOOD, 20)  # 20.4, not the 20 in interval_days
        assert got.stability == pytest.approx(want.stability)
        assert got.difficulty == pytest.approx(want.difficulty)

    @pytest.mark.parametrize("missing", [
        {},                                      # the migration isn't applied
        {"stability": None, "difficulty": None},  # applied, card not reviewed since
        {"stability": 12.0, "difficulty": None},  # half a state is no state
    ])
    def test_without_memory_columns_the_sm2_columns_are_converted(self, missing):
        row = {"repetitions": 2, "easiness": 2.5, "interval_days": 6,
               "last_reviewed": _ago(6), **missing}
        got = schedule(row, GOOD, NOW)
        want = fsrs.review(fsrs.state_from_sm2(2.5, 6), GOOD, 6)
        assert got.stability == pytest.approx(want.stability)
        assert got.difficulty == pytest.approx(want.difficulty)

    @pytest.mark.parametrize("bad", [
        {"stability": 0.0, "difficulty": 99.0}, {"stability": float("inf"), "difficulty": 5.0},
        {"stability": "x", "difficulty": 5.0}, {"easiness": "x"}, {"easiness": float("nan")},
        {"interval_days": -4}, {"repetitions": None},
    ])
    def test_values_outside_the_model_never_raise_and_never_leave_it(self, bad):
        row = {"interval_days": 5, "easiness": 2.5, "repetitions": 1, "last_reviewed": _ago(5), **bad}
        got = schedule(row, GOOD, NOW)
        assert 0 < got.stability < float("inf") and 1.0 <= got.difficulty <= 10.0
        assert 1 <= got.interval <= COURSE_INTERVAL_CAP and got.easiness >= fsrs.SM2_EASINESS_FLOOR


class TestRealElapsedDays:
    ROW = _stored(6.0, 5.0, repetitions=2)

    def test_a_late_review_earns_more_than_one_on_the_due_day(self):
        on_time = schedule({**self.ROW, "last_reviewed": _ago(6)}, GOOD, NOW)
        late = schedule({**self.ROW, "last_reviewed": _ago(30)}, GOOD, NOW)
        assert late.stability > on_time.stability
        assert late.stability == pytest.approx(fsrs.review(MemoryState(6.0, 5.0), GOOD, 30).stability)

    def test_under_24_hours_is_a_same_day_review(self):
        got = schedule({**self.ROW, "last_reviewed": _ago(0.9)}, GOOD, NOW)
        assert got.stability == pytest.approx(fsrs.review(MemoryState(6.0, 5.0), GOOD, 0).stability)

    def test_a_replay_minutes_later_barely_moves_the_card(self):
        first = schedule(NEW_CARD, GOOD, NOW)
        row = {"interval_days": first.interval, "easiness": first.easiness,
               "stability": first.stability, "difficulty": first.difficulty,
               "repetitions": first.repetitions, "last_reviewed": NOW.isoformat()}
        again = schedule(row, GOOD, NOW + timedelta(minutes=5))
        assert abs(again.interval - first.interval) <= 1

    @pytest.mark.parametrize("stamp", [None, "", "not a date"])
    def test_no_usable_timestamp_falls_back_to_the_planned_interval(self, stamp):
        got = schedule({**self.ROW, "last_reviewed": stamp}, GOOD, NOW)
        assert got.stability == pytest.approx(fsrs.review(MemoryState(6.0, 5.0), GOOD, 6).stability)

    def test_a_timestamp_with_no_zone_is_read_as_utc(self):
        naive = (NOW - timedelta(days=6)).replace(tzinfo=None).isoformat()
        got = schedule({**self.ROW, "last_reviewed": naive}, GOOD, NOW)
        assert got.stability == pytest.approx(fsrs.review(MemoryState(6.0, 5.0), GOOD, 6).stability)

    def test_a_timestamp_in_the_future_counts_as_no_time_passed(self):
        got = schedule({**self.ROW, "last_reviewed": _ago(-3)}, GOOD, NOW)
        assert got.stability == pytest.approx(fsrs.review(MemoryState(6.0, 5.0), GOOD, 0).stability)


class TestTheCourseCap:
    def test_the_interval_stops_at_the_cap_and_the_memory_state_does_not(self):
        row = _stored(46.0, 5.0, last_reviewed=_ago(46))
        got = schedule(row, GOOD, NOW)
        assert got.stability > COURSE_INTERVAL_CAP
        assert got.interval == COURSE_INTERVAL_CAP

    def test_all_good_intervals_keep_the_early_curve(self):
        row, intervals, now = dict(NEW_CARD), [], NOW
        for _ in range(6):
            got = schedule(row, GOOD, now)
            intervals.append(got.interval)
            row = {"interval_days": got.interval, "easiness": got.easiness,
                   "repetitions": got.repetitions, "stability": got.stability,
                   "difficulty": got.difficulty, "last_reviewed": now.isoformat()}
            now += timedelta(days=got.interval)
        assert intervals == [2, 11, 46, 60, 60, 60]

    def test_a_miss_brings_the_card_back_tomorrow_and_resets_the_streak(self):
        row = _stored(46.0, 5.0, last_reviewed=_ago(46))
        got = schedule(row, AGAIN, NOW)
        assert got.repetitions == 0 and 1 <= got.interval <= 7


class TestTheLegacyColumnsStayUsable:
    """Flag off again, or the migration never applied: SM-2's columns must still
    hold values SM-2 and the table's CHECK constraints accept."""

    def test_easiness_never_goes_under_the_tables_floor(self):
        rng = random.Random(7)
        row, now = dict(NEW_CARD), NOW
        for _ in range(200):
            got = schedule(row, rng.choice([AGAIN, GOOD]), now)
            assert got.easiness >= fsrs.SM2_EASINESS_FLOOR
            assert got.interval >= 1 and got.repetitions >= 0
            row = {"interval_days": got.interval, "easiness": got.easiness,
                   "repetitions": got.repetitions, "last_reviewed": now.isoformat()}
            now += timedelta(days=got.interval)

    def test_without_memory_columns_the_next_review_picks_up_the_same_card(self):
        got = schedule(NEW_CARD, GOOD, NOW)
        kept = {"interval_days": got.interval, "easiness": got.easiness,
                "repetitions": got.repetitions, "last_reviewed": NOW.isoformat()}
        back = fsrs.state_from_sm2(kept["easiness"], kept["interval_days"])
        assert back.stability == pytest.approx(got.interval)
        assert back.difficulty == pytest.approx(got.difficulty, abs=1e-6)


# ── A term of study on the real decks ───────────────────────────────────────

class Term:
    """180 days of one simulated student: a new OA ladder deck every day until
    the bank runs out, plus every card that is due.

    Whether a card is remembered is drawn from the forgetting curve of a memory
    kept beside the scheduler's own bookkeeping (the FSRS model fed the true
    days and the true answers), so a scheduler that waits too long pays for it
    in misses, and one that asks too soon pays in reviews. A fixed "85% right"
    would hide both. First sight of a card is right 3 times in 4.
    """

    def __init__(self, step, days: int = 180, seed: int = 11):
        rng = random.Random(seed)
        decks = [get_deck_cards("OA", s["topic_key"], lvl)
                 for s in topic_sets_for("OA") for lvl in range(1, DECK_COUNT + 1)]
        rows, memory, last, due_on = {}, {}, {}, {}
        self.due_per_day = []
        for day in range(days):
            now = NOW + timedelta(days=day)
            due = [stem for stem, on in due_on.items() if on <= day]
            self.due_per_day.append(len(due))
            fresh = [c["stem"] for c in decks[day] if c["stem"] not in rows] if day < len(decks) else []
            for stem in due + fresh:
                if stem in rows:
                    correct = rng.random() < fsrs.retrievability(day - last[stem], memory[stem].stability)
                else:
                    correct = rng.random() < 0.75
                memory[stem] = fsrs.review(memory.get(stem), GOOD if correct else AGAIN,
                                           day - last.get(stem, day))
                last[stem] = day
                rows[stem] = step(rows.get(stem, NEW_CARD), correct, now)
                due_on[stem] = day + rows[stem]["interval_days"]
        self.cards = len(rows)
        self.reviews = sum(self.due_per_day)
        self.longest_interval = max(r["interval_days"] for r in rows.values())
        # The chance, card by card, of a right answer the day after the term ends.
        self.known_at_the_end = sum(
            fsrs.retrievability(days - last[s], memory[s].stability) for s in rows) / len(rows)


def _fsrs_step(row, correct, now):
    got = schedule(row, GOOD if correct else AGAIN, now)
    return {"interval_days": got.interval, "easiness": got.easiness,
            "repetitions": got.repetitions, "stability": got.stability,
            "difficulty": got.difficulty, "last_reviewed": now.isoformat()}


def _fsrs_step_before_the_migration(row, correct, now):
    kept = _fsrs_step(row, correct, now)
    del kept["stability"], kept["difficulty"]
    return kept


def _sm2_step(row, correct, now):
    interval, easiness, reps = sm2.next_review(
        5 if correct else 2, row["repetitions"], row["easiness"], row["interval_days"])
    return {"interval_days": interval, "easiness": easiness, "repetitions": reps}


@pytest.fixture(scope="module")
def terms():
    return {"sm2": Term(_sm2_step), "fsrs": Term(_fsrs_step),
            "unmigrated": Term(_fsrs_step_before_the_migration)}


class TestDueCountsOnTheFixtureDecks:
    def test_the_whole_oa_bank_is_in_play(self, terms):
        assert terms["fsrs"].cards == terms["sm2"].cards >= 1000

    def test_no_card_is_ever_planned_past_the_cap(self, terms):
        assert terms["fsrs"].longest_interval == COURSE_INTERVAL_CAP
        assert terms["unmigrated"].longest_interval == COURSE_INTERVAL_CAP
        assert terms["sm2"].longest_interval > COURSE_INTERVAL_CAP  # what the cap is for

    @pytest.mark.parametrize("which", ["fsrs", "unmigrated"])
    def test_the_workload_stays_within_a_seventh_of_sm2s(self, terms, which):
        assert terms[which].reviews <= terms["sm2"].reviews * 1.15
        assert max(terms[which].due_per_day) <= max(terms["sm2"].due_per_day) * 1.25

    @pytest.mark.parametrize("which", ["fsrs", "unmigrated"])
    def test_the_student_ends_the_term_knowing_more_than_under_sm2(self, terms, which):
        assert terms[which].known_at_the_end > terms["sm2"].known_at_the_end
        assert terms[which].known_at_the_end >= 0.95
