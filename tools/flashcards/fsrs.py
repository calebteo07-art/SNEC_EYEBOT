#!/usr/bin/env python3
"""FSRS-6 memory model for the SNEC flash-card engine.

Where SM-2 keeps one ease factor per card, FSRS keeps a memory state:

    stability      days until the chance of recall falls to 90%
    difficulty     1 (easy) to 10 (hard)
    retrievability the chance of recall today, read off the forgetting curve

So it can say what SM-2 can't: how likely a student is to remember a card right
now, and on which day that drops below a target.

This is the published algorithm with its published default parameters, in plain
Python with no dependency:
    https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
The formulas, clamps and test values follow the reference implementation,
open-spaced-repetition/py-fsrs. The SM-2 conversion follows
open-spaced-repetition/fsrs-rs (`memory_state_from_sm2`).

Deck completion schedules with `schedule` when FLASHCARD_SCHEDULER=fsrs
(see `tools.shared.config.flashcard_scheduler`); the default is still SM-2.
`next_review` has the signature of `tools.flashcards.sm2.next_review`.

Usage (from other tools):
    from tools.flashcards.fsrs import review, retrievability, interval_for, schedule, memory_of
"""

import math
from collections.abc import Mapping
from datetime import datetime, timezone
from typing import NamedTuple

AGAIN, HARD, GOOD, EASY = 1, 2, 3, 4

# FSRS-6 defaults, w[0] to w[20].
DEFAULT_PARAMETERS = (
    0.212, 1.2931, 2.3065, 8.2956,  # starting stability for Again, Hard, Good, Easy
    6.4133, 0.8334,                 # starting difficulty
    3.0194, 0.001,                  # difficulty step, and its pull back to the mean
    1.8722, 0.1666, 0.796,          # growth after a success
    1.4835, 0.0614, 0.2629, 1.6483,  # what is left after a lapse
    0.6014, 1.8729,                 # Hard penalty, Easy bonus
    0.5425, 0.0912, 0.0658,         # same-day reviews
    0.1542,                         # the forgetting curve's decay
)

STABILITY_MIN = 0.001
MAXIMUM_INTERVAL = 36500
DESIRED_RETENTION = 0.9

# The longest a card waits when a student keeps getting it right. Left alone,
# all-Good intervals run 2, 11, 46, 162, 495 days: the fourth is longer than
# any stretch of study this app is used for, so a known card would never come
# back before the assessment it was learned for. 60 days keeps the model's
# first three intervals untouched and brings every card back at least every two
# months. Only the planned interval is capped; the stored stability is not.
COURSE_INTERVAL_CAP = 60

_W = DEFAULT_PARAMETERS
_DECAY = -_W[20]
_FACTOR = 0.9 ** (1 / _DECAY) - 1  # makes retrievability(S, S) exactly 0.9

SM2_EASINESS_FLOOR = 1.3  # the flashcards table's chk_easiness
_SM2_DEFAULT_EASINESS = 2.5


class MemoryState(NamedTuple):
    stability: float
    difficulty: float


def retrievability(elapsed_days: float, stability: float) -> float:
    """The chance of recall `elapsed_days` after the last review."""
    return (1 + _FACTOR * max(0.0, elapsed_days) / stability) ** _DECAY


def interval_for(stability: float, retention: float = DESIRED_RETENTION) -> int:
    """Whole days until retrievability falls to `retention`: at least 1."""
    days = stability / _FACTOR * (retention ** (1 / _DECAY) - 1)
    return int(min(max(round(days), 1), MAXIMUM_INTERVAL))


def _clamp_difficulty(difficulty: float) -> float:
    return min(max(difficulty, 1.0), 10.0)


def _initial_difficulty(rating: int) -> float:
    return _W[4] - math.exp(_W[5] * (rating - 1)) + 1


def _next_difficulty(difficulty: float, rating: int) -> float:
    # A step that shrinks as difficulty nears 10, then a slight pull toward the
    # (unclamped) starting difficulty of an Easy card.
    stepped = difficulty - _W[6] * (rating - 3) * (10 - difficulty) / 9
    return _clamp_difficulty(_W[7] * _initial_difficulty(EASY) + (1 - _W[7]) * stepped)


def _growth(difficulty: float, stability: float, recall: float) -> float:
    """How many times over a Good review multiplies stability."""
    return 1 + (
        math.exp(_W[8])
        * (11 - difficulty)
        * stability ** -_W[9]
        * math.expm1((1 - recall) * _W[10])
    )


def _stability_after_success(state: MemoryState, recall: float, rating: int) -> float:
    bonus = _W[15] if rating == HARD else _W[16] if rating == EASY else 1.0
    return state.stability * (1 + (_growth(state.difficulty, state.stability, recall) - 1) * bonus)


def _stability_after_lapse(state: MemoryState, recall: float) -> float:
    long_term = (
        _W[11]
        * state.difficulty ** -_W[12]
        * ((state.stability + 1) ** _W[13] - 1)
        * math.exp((1 - recall) * _W[14])
    )
    return min(long_term, state.stability / math.exp(_W[17] * _W[18]))


def _stability_same_day(stability: float, rating: int) -> float:
    increase = math.exp(_W[17] * (rating - 3 + _W[18])) * stability ** -_W[19]
    if rating != AGAIN:
        increase = max(increase, 1.0)  # a same-day success never lowers stability
    return stability * increase


def review(state: MemoryState | None, rating: int, elapsed_days: float = 0) -> MemoryState:
    """The memory state after one review.

    Args:
        state:        The state before, or None for a card never reviewed.
        rating:       AGAIN (forgot), HARD, GOOD or EASY.
        elapsed_days: Days since the last review. Under one day is a same-day
                      review, which follows its own, gentler formula.
    """
    if rating not in (AGAIN, HARD, GOOD, EASY):
        raise ValueError(f"rating must be 1 to 4, got {rating!r}")

    if state is None:
        return MemoryState(max(_W[rating - 1], STABILITY_MIN), _clamp_difficulty(_initial_difficulty(rating)))

    if elapsed_days < 1:
        stability = _stability_same_day(state.stability, rating)
    else:
        recall = retrievability(elapsed_days, state.stability)
        if rating == AGAIN:
            stability = _stability_after_lapse(state, recall)
        else:
            stability = _stability_after_success(state, recall, rating)

    return MemoryState(max(stability, STABILITY_MIN), _next_difficulty(state.difficulty, rating))


# ── SM-2 on the way in and out ──────────────────────────────────────────────

def state_from_sm2(easiness: float, interval: float, retention: float = DESIRED_RETENTION) -> MemoryState:
    """Approximate a memory state from a card's SM-2 columns.

    The interval is read as the time to reach `retention`, and the ease factor as
    the growth a Good review earns on the due day, which fixes the difficulty.
    """
    if not math.isfinite(easiness):
        easiness = _SM2_DEFAULT_EASINESS
    stability = max(interval, STABILITY_MIN) * _FACTOR / (retention ** (1 / _DECAY) - 1)
    per_point = math.exp(_W[8]) * stability ** -_W[9] * math.expm1((1 - retention) * _W[10])
    return MemoryState(stability, _clamp_difficulty(11 - (easiness - 1) / per_point))


def rating_from_quality(quality: int) -> int:
    """SM-2 quality 0-5 as a rating: under 3 forgot, then Hard, Good, Easy."""
    return max(AGAIN, min(EASY, quality - 1))


def next_review(
    quality: int,
    repetitions: int,
    easiness: float,
    interval: int,
    elapsed_days: float | None = None,
) -> tuple[int, float, int]:
    """FSRS behind `sm2.next_review`'s signature, on the same three columns.

    The card table has no stability or difficulty column, so each call rebuilds
    the state from `easiness` and `interval`, reviews it, and writes the result
    back in the same terms: the interval is the rounded stability, and easiness
    is the growth factor that `state_from_sm2` turns back into the difficulty
    just reached. Rounding to whole days and the 1.3 easiness floor lose a
    little; columns of its own would lose nothing.

    Args:
        quality, repetitions, easiness, interval: as `sm2.next_review`.
        elapsed_days: Days since the last review. Defaults to `interval`, a
                      review on the due day.

    Returns:
        (new_interval, new_easiness, new_repetitions)
    """
    rating = rating_from_quality(quality)
    interval = min(interval, MAXIMUM_INTERVAL)

    if interval <= 0:  # SM-2 never leaves a reviewed card at 0 days
        after = review(None, rating)
    else:
        elapsed = interval if elapsed_days is None else max(0.0, elapsed_days)
        after = review(state_from_sm2(easiness, interval), rating, elapsed)

    new_interval = interval_for(after.stability)
    new_easiness = max(SM2_EASINESS_FLOOR, _growth(after.difficulty, new_interval, DESIRED_RETENTION))
    new_repetitions = 0 if rating == AGAIN else repetitions + 1
    return new_interval, new_easiness, new_repetitions


# ── One review of a stored card ─────────────────────────────────────────────

class Schedule(NamedTuple):
    """What one review writes back to a `flashcards` row."""
    interval: int
    easiness: float
    repetitions: int
    stability: float
    difficulty: float


def days_since(stamp, now: datetime) -> float | None:
    """Days, with the part day, from an ISO timestamp to `now`: never negative, and
    None if the stamp is unreadable."""
    try:
        then = datetime.fromisoformat(stamp)
    except (TypeError, ValueError):
        return None
    if then.tzinfo is None:
        then = then.replace(tzinfo=timezone.utc)
    return max(0.0, (now - then).total_seconds() / 86400)


def _days_since(stamp, now: datetime) -> int | None:
    """Whole 24-hour periods from an ISO timestamp to `now`, or None if unreadable."""
    days = days_since(stamp, now)
    return None if days is None else int(days)


def _number(value) -> float | None:
    """A finite float, or None for anything a database row shouldn't hold."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _sm2_easiness(difficulty: float, interval: int) -> float:
    """The ease factor `state_from_sm2` reads back as this difficulty."""
    return max(SM2_EASINESS_FLOOR, _growth(difficulty, interval, DESIRED_RETENTION))


def _stored_state(card: Mapping, interval: int, easiness: float | None) -> MemoryState | None:
    """The row's `stability` and `difficulty`, if they still describe the card.

    SM-2 writes `interval_days` and `easiness` and knows nothing of the memory
    columns, so after an SM-2 review they are out of date. `schedule` always
    writes the two sets together, so the stored state is trusted only while the
    ease factor beside it is the one that state was written with.
    """
    stability, difficulty = _number(card.get("stability")), _number(card.get("difficulty"))
    if stability is None or difficulty is None or easiness is None:
        return None
    if stability < STABILITY_MIN or not 1.0 <= difficulty <= 10.0 or interval < 1:
        return None
    if not math.isclose(easiness, _sm2_easiness(difficulty, interval), rel_tol=1e-9):
        return None
    return MemoryState(stability, difficulty)


def _sm2_columns(card: Mapping) -> tuple[int, float | None]:
    """The row's `interval_days`, within bounds, and its `easiness` if it has one."""
    interval = int(min(max(_number(card.get("interval_days")) or 0, 0), MAXIMUM_INTERVAL))
    return interval, _number(card.get("easiness"))


def memory_of(card: Mapping) -> MemoryState | None:
    """The memory state of a `flashcards` row, or None for a card never reviewed.

    The row's `stability` and `difficulty` when they are there and current (see
    `_stored_state`); otherwise converted from `easiness` and `interval_days`
    (migration 020 not applied, or a card last reviewed under SM-2). This is the
    one reading of a row: `schedule` reviews it and the forecast draws it.

    The conversion takes the SM-2 interval as the day recall reaches 90%, and no
    interval is planned past COURSE_INTERVAL_CAP now. A row SM-2 sent out 147 or
    456 days before the cap went in stays that way until it is next answered, so
    it is read here as the cap would have written it: the forecast counts it as
    slipped, and the review mix serves it, 60 days after its last review. Nothing
    is written. A stored state is a fitted memory, not a plan, and is never held.
    """
    interval, easiness = _sm2_columns(card)
    state = _stored_state(card, interval, easiness)
    if state is None and interval > 0:
        state = state_from_sm2(_SM2_DEFAULT_EASINESS if easiness is None else easiness,
                               min(interval, COURSE_INTERVAL_CAP))
    return state


def memory_is_stored(card: Mapping) -> bool:
    """True when `memory_of` reads the row's own `stability` and `difficulty`,
    False when it has to estimate them from the SM-2 columns (or has nothing)."""
    return _stored_state(card, *_sm2_columns(card)) is not None


def schedule(card: Mapping, rating: int, now: datetime,
             max_interval: int = COURSE_INTERVAL_CAP) -> Schedule:
    """Review a `flashcards` row as it is stored, and plan its next showing.

    The state is `memory_of` the row, and a row never reviewed starts fresh.
    The time passed is the real time since `last_reviewed`, so an overdue card
    that is still remembered earns the longer interval it has shown it can hold.

    `easiness` in the result is the SM-2 reading of the new state, so the old
    three columns stay valid for the fallback above and for SM-2 itself.
    """
    interval, _ = _sm2_columns(card)
    state = memory_of(card)

    elapsed = _days_since(card.get("last_reviewed"), now)
    after = review(state, rating, interval if elapsed is None else elapsed)

    new_interval = min(interval_for(after.stability), max_interval)
    return Schedule(
        interval=new_interval,
        easiness=_sm2_easiness(after.difficulty, new_interval),
        repetitions=0 if rating == AGAIN else int(max(_number(card.get("repetitions")) or 0, 0)) + 1,
        stability=after.stability,
        difficulty=after.difficulty,
    )
