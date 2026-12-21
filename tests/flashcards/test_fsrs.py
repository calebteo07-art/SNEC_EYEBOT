"""The memory engine: FSRS-6 beside SM-2.

Three groups. The first reproduces values published with the reference
implementation's own tests, so the engine is the published algorithm and not my
reading of it. The second is the conversion from a card's SM-2 columns. The third
holds both schedulers to the one contract their callers rely on.
"""
import math

import pytest

from tools.flashcards import fsrs, sm2
from tools.flashcards.fsrs import AGAIN, EASY, GOOD, HARD, MemoryState


def _run(reviews):
    """Fold (rating, days since the last review) pairs into a memory state."""
    state = None
    for rating, elapsed in reviews:
        state = fsrs.review(state, rating, elapsed)
    return state


# ── Published reference values ──────────────────────────────────────────────

def test_default_parameters_are_the_published_fsrs6_set():
    assert fsrs.DEFAULT_PARAMETERS == (
        0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722,
        0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425,
        0.0912, 0.0658, 0.1542,
    )


def test_memory_state_matches_the_reference():
    # The reference's test_memo_state: Again, then five Goods, reviewed 0, 0, 1,
    # 3, 8 and 21 days after the review before.
    state = _run([(AGAIN, 0), (GOOD, 0), (GOOD, 1), (GOOD, 3), (GOOD, 8), (GOOD, 21)])
    assert state.stability == pytest.approx(53.62691, abs=1e-4)
    assert state.difficulty == pytest.approx(6.3574867, abs=1e-4)


def test_interval_history_matches_the_reference():
    # The reference's test_review_card: thirteen ratings, each given on the day
    # the card falls due, at 90% retention. Its 0-day entries are minute-long
    # learning steps, which reach the memory model as same-day reviews.
    ratings = [GOOD] * 6 + [AGAIN, AGAIN] + [GOOD] * 5
    published = [0, 2, 11, 46, 163, 498, 0, 0, 2, 4, 7, 12, 21]
    state, elapsed, history = None, 0, []
    for rating, expected in zip(ratings, published):
        state = fsrs.review(state, rating, elapsed)
        interval = fsrs.interval_for(state.stability)
        history.append(interval if expected else 0)
        elapsed = expected
    assert history == published


def test_ten_easy_reviews_reach_the_easiest_difficulty():
    state = _run([(EASY, 0)] * 10)
    assert state.difficulty == 1.0


def test_a_same_day_hard_never_lowers_stability():
    first = fsrs.review(None, GOOD)
    assert fsrs.review(first, HARD, 0).stability == first.stability


def test_stability_never_falls_below_its_floor():
    state = None
    for _ in range(1000):
        state = fsrs.review(state, AGAIN, 1)
        assert state.stability >= fsrs.STABILITY_MIN


# ── The model's own definitions ─────────────────────────────────────────────

@pytest.mark.parametrize("rating, stability", [(AGAIN, 0.212), (HARD, 1.2931), (GOOD, 2.3065), (EASY, 8.2956)])
def test_a_first_rating_sets_the_published_starting_stability(rating, stability):
    assert fsrs.review(None, rating).stability == stability


def test_first_difficulty_follows_the_published_formula():
    assert fsrs.review(None, AGAIN).difficulty == pytest.approx(6.4133)
    assert fsrs.review(None, GOOD).difficulty == pytest.approx(6.4133 - math.exp(0.8334 * 2) + 1)
    assert fsrs.review(None, EASY).difficulty == 1.0  # the formula gives -4.77, clamped


@pytest.mark.parametrize("stability", [0.5, 1, 2.3065, 30, 400])
def test_stability_is_the_interval_at_ninety_percent(stability):
    assert fsrs.retrievability(stability, stability) == pytest.approx(0.9)
    assert fsrs.interval_for(stability) == max(1, round(stability))


def test_retrievability_starts_at_one_and_only_falls():
    curve = [fsrs.retrievability(day, 10) for day in range(0, 400, 7)]
    assert curve[0] == 1.0
    assert all(later < earlier for earlier, later in zip(curve, curve[1:]))
    assert curve[-1] > 0
    assert fsrs.retrievability(-3, 10) == 1.0  # a clock that ran backwards


def test_a_lower_target_retention_waits_longer():
    assert fsrs.interval_for(20, 0.8) > fsrs.interval_for(20, 0.9) > fsrs.interval_for(20, 0.95)


def test_intervals_stay_between_one_day_and_the_cap():
    assert fsrs.interval_for(0.001) == 1
    assert fsrs.interval_for(1e9) == fsrs.MAXIMUM_INTERVAL


def test_success_grows_stability_and_a_lapse_never_does():
    state = MemoryState(12.0, 5.0)
    hard, good, easy = (fsrs.review(state, r, 12).stability for r in (HARD, GOOD, EASY))
    assert 12.0 < hard < good < easy
    assert fsrs.review(state, AGAIN, 12).stability < 12.0


def test_an_overdue_success_earns_more_than_an_early_one():
    state = MemoryState(12.0, 5.0)
    assert fsrs.review(state, GOOD, 30).stability > fsrs.review(state, GOOD, 12).stability > fsrs.review(state, GOOD, 2).stability


def test_difficulty_stays_in_range_under_any_run_of_ratings():
    for rating in (AGAIN, HARD, GOOD, EASY):
        state = None
        for _ in range(200):
            state = fsrs.review(state, rating, 3)
            assert 1.0 <= state.difficulty <= 10.0


def test_an_unknown_rating_is_refused():
    with pytest.raises(ValueError):
        fsrs.review(None, 0)
    with pytest.raises(ValueError):
        fsrs.review(MemoryState(3.0, 5.0), 5, 1)


# ── From SM-2 columns ───────────────────────────────────────────────────────

@pytest.mark.parametrize("easiness, interval", [(2.5, 6), (2.1, 15), (1.7, 40), (2.36, 1)])
def test_a_converted_card_keeps_its_interval_and_its_growth(easiness, interval):
    # The published conversion reads the SM-2 interval as the 90% interval and the
    # ease factor as the growth a Good review earns on the due day.
    state = fsrs.state_from_sm2(easiness, interval)
    assert state.stability == pytest.approx(interval)
    assert 1.0 < state.difficulty < 10.0
    assert fsrs.review(state, GOOD, interval).stability / interval == pytest.approx(easiness)


def test_conversion_clamps_difficulty():
    assert fsrs.state_from_sm2(1.3, 6).difficulty == 10.0
    assert fsrs.state_from_sm2(9.0, 6).difficulty == 1.0
    assert fsrs.state_from_sm2(float("nan"), 6) == fsrs.state_from_sm2(2.5, 6)


@pytest.mark.parametrize("quality, rating", [(-4, AGAIN), (0, AGAIN), (1, AGAIN), (2, AGAIN), (3, HARD), (4, GOOD), (5, EASY), (11, EASY)])
def test_sm2_quality_maps_onto_four_ratings(quality, rating):
    assert fsrs.rating_from_quality(quality) == rating


# ── One contract, two schedulers ────────────────────────────────────────────

SCHEDULERS = [pytest.param(sm2.next_review, id="sm2"), pytest.param(fsrs.next_review, id="fsrs")]


@pytest.mark.parametrize("next_review", SCHEDULERS)
def test_the_sm2_self_test_holds(next_review):
    # sm2.py's own self-test, with its SM-2 constants (1 day, then 6) left to the
    # test below.
    interval, easiness, reps = next_review(5, 0, 2.5, 0)
    assert interval >= 1 and reps == 1
    first = interval

    interval, easiness, reps = next_review(5, reps, easiness, interval)
    assert interval >= first and reps == 2
    second = interval

    interval, easiness, reps = next_review(4, reps, easiness, interval)
    assert interval > second and reps == 3
    third = interval

    interval, easiness, reps = next_review(1, reps, easiness, interval)
    assert 1 <= interval < third and reps == 0

    for _ in range(20):
        interval, easiness, reps = next_review(0, reps, easiness, interval)
    assert easiness >= 1.3 and interval >= 1 and reps == 0


@pytest.mark.parametrize("next_review", SCHEDULERS)
def test_the_result_fits_the_card_columns(next_review):
    for quality in range(6):
        for reps, easiness, interval in [(0, 2.5, 0), (1, 2.5, 1), (4, 1.3, 30), (9, 3.1, 400)]:
            new_interval, new_easiness, new_reps = next_review(quality, reps, easiness, interval)
            assert type(new_interval) is int and new_interval >= 1
            assert type(new_reps) is int and new_reps >= 0
            assert isinstance(new_easiness, float) and new_easiness >= 1.3  # chk_easiness


def test_sm2_keeps_its_own_constants():
    assert sm2.next_review(5, 0, 2.5, 0)[0] == 1
    assert sm2.next_review(5, 1, 2.6, 1)[0] == 6


def test_the_adapter_is_the_engine_on_a_new_card():
    for quality, rating in [(1, AGAIN), (3, HARD), (4, GOOD), (5, EASY)]:
        interval, _, reps = fsrs.next_review(quality, 0, 2.5, 0)
        assert interval == fsrs.interval_for(fsrs.review(None, rating).stability)
        assert reps == (0 if rating == AGAIN else 1)


def test_the_adapter_carries_difficulty_through_the_easiness_column():
    # Easiness is written so that reading it back with the new interval gives the
    # difficulty the engine reached.
    for quality in (3, 4, 5):
        state = fsrs.state_from_sm2(2.5, 6)
        after = fsrs.review(state, fsrs.rating_from_quality(quality), 6)
        interval, easiness, _ = fsrs.next_review(quality, 2, 2.5, 6)
        assert interval == fsrs.interval_for(after.stability)
        assert fsrs.state_from_sm2(easiness, interval).difficulty == pytest.approx(after.difficulty)


def test_the_adapter_reads_a_late_review_as_late():
    on_time = fsrs.next_review(4, 3, 2.5, 10)[0]
    late = fsrs.next_review(4, 3, 2.5, 10, elapsed_days=25)[0]
    early = fsrs.next_review(4, 3, 2.5, 10, elapsed_days=3)[0]
    assert late > on_time > early


def test_the_adapter_survives_what_a_client_can_send():
    for easiness in (float("nan"), float("inf"), -2.0, 0.0, 1e12):
        for interval in (-5, 0, 1, 10**9):
            new_interval, new_easiness, new_reps = fsrs.next_review(4, 3, easiness, interval)
            assert 1 <= new_interval <= fsrs.MAXIMUM_INTERVAL
            assert math.isfinite(new_easiness) and new_easiness >= 1.3
