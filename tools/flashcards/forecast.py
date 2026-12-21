#!/usr/bin/env python3
"""What a student is about to forget.

The scheduler keeps, for every reviewed card, how long its memory lasts. Read
against the clock, that says how likely the student is to recall each card
today, which cards have already slipped to the scheduler's 90% target, and
which go next if nothing is reviewed. `review_order` is the same reading put
to work: the order the review mix serves a student's own cards in.

Each row is read with `fsrs.memory_of`, exactly as `fsrs.schedule` reads it, so
the forecast needs no flag: a card scheduled by SM-2 is converted the same way
the scheduler would convert it. For those cards the forecast is an estimate
built on SM-2's interval, not a fitted memory, and that interval is read no
longer than the course cap: a card SM-2 sent out 147 days before the cap went
in counts as slipped, and is served, 60 days after its last review.

Usage (from other tools):
    from tools.flashcards.forecast import forecast, review_order
"""

from collections.abc import Iterable, Mapping
from datetime import date, datetime
from typing import NamedTuple

from tools.flashcards import fsrs

HORIZON_DAYS = 7   # the forecast looks a week ahead
SOONEST = 5        # how many cards "what goes next" names


class _Card(NamedTuple):
    card_id: str
    topic_tag: str
    stability: float
    elapsed: float  # days since the last review
    stored: bool    # the row's own memory state, not an estimate from SM-2 columns

    def recall(self, days_ahead: float = 0) -> float:
        return fsrs.retrievability(self.elapsed + days_ahead, self.stability)

    @property
    def slips_in(self) -> float:
        # By the model's definition recall reaches DESIRED_RETENTION exactly
        # `stability` days after a review. Zero or less: already slipped. No card
        # is planned sooner than a day out (`fsrs.interval_for`), so a card just
        # missed counts from the day it can come back, not from the hour after.
        return max(self.stability, 1.0) - self.elapsed


def _reviewed(rows: Iterable, now: datetime) -> list[_Card]:
    """The rows that hold a memory: reviewed at a readable time, with an id."""
    cards = []
    for row in rows:
        if not isinstance(row, Mapping) or not row.get("card_id"):
            continue
        state = fsrs.memory_of(row)
        elapsed = fsrs.days_since(row.get("last_reviewed"), now)
        if state is None or elapsed is None:
            continue
        cards.append(_Card(str(row["card_id"]), str(row.get("topic_tag") or "general"),
                           state.stability, elapsed, fsrs.memory_is_stored(row)))
    return cards


def _mean_recall(cards: list[_Card], days_ahead: float = 0) -> float:
    return round(sum(c.recall(days_ahead) for c in cards) / len(cards), 4)


def _slipping(cards: list[_Card], days_ahead: float = 0) -> int:
    return sum(1 for c in cards if c.slips_in <= days_ahead)


def forecast(rows: Iterable, now: datetime,
             horizon_days: int = HORIZON_DAYS, soonest: int = SOONEST) -> dict:
    """The forecast over one student's `flashcards` rows.

    Returns:
        reviewed    cards that hold a memory (never-reviewed rows are left out)
        estimated   how many of those are read from SM-2 columns, not a stored state
        recall_now  the mean chance of recall today, or None with nothing reviewed
        slipping    cards at or below the 90% target today
        days        today and each day ahead, if nothing is reviewed:
                    {day, recall, slipping}
        topics      {topic_tag, reviewed, recall_now, slipping}, weakest first
        next        up to `soonest` cards: the slipped ones, weakest first, then
                    the ones that slip soonest:
                    {card_id, topic_tag, recall_now, slips_in_days}
    """
    cards = _reviewed(rows, now)
    if not cards:
        return {"reviewed": 0, "estimated": 0, "recall_now": None, "slipping": 0,
                "days": [], "topics": [], "next": []}

    by_topic: dict[str, list[_Card]] = {}
    for card in cards:
        by_topic.setdefault(card.topic_tag, []).append(card)
    topics = [
        {"topic_tag": tag, "reviewed": len(group),
         "recall_now": _mean_recall(group), "slipping": _slipping(group)}
        for tag, group in by_topic.items()
    ]
    topics.sort(key=lambda t: (t["recall_now"], t["topic_tag"]))

    # Slipped cards by how little is left of them; the rest by the day they slip.
    order = sorted(cards, key=lambda c: (
        (0, c.recall(), c.card_id) if c.slips_in <= 0 else (1, c.slips_in, c.card_id)))

    return {
        "reviewed": len(cards),
        "estimated": sum(1 for c in cards if not c.stored),
        "recall_now": _mean_recall(cards),
        "slipping": _slipping(cards),
        "days": [
            {"day": day, "recall": _mean_recall(cards, day), "slipping": _slipping(cards, day)}
            for day in range(horizon_days + 1)
        ],
        "topics": topics,
        "next": [
            {"card_id": c.card_id, "topic_tag": c.topic_tag,
             "recall_now": round(c.recall(), 4), "slips_in_days": round(c.slips_in, 2)}
            for c in order[:soonest]
        ],
    }


def _due_on(stamp) -> date | None:
    """A row's `next_due` as a date, or None if it isn't one."""
    try:
        return date.fromisoformat(str(stamp)[:10])
    except ValueError:
        return None


def slipped(rows: Iterable, now: datetime) -> list[str]:
    """The ids of the cards `forecast` counts as slipping, weakest first: the same
    rows, in the same order, that lead `review_order`."""
    held = [c for c in _reviewed(rows, now) if c.slips_in <= 0]
    return [c.card_id for c in sorted(held, key=lambda c: (c.recall(), c.card_id))]


def review_order(rows: Iterable, now: datetime, today: date) -> list[str]:
    """The card ids the review mix serves, in order, from one student's rows.

    First the cards `forecast` counts as slipping, weakest first, whatever their
    `next_due` says: the count on the screen and the round then agree. Next the
    other reviewed cards that are due by date (a card planned at the interval cap
    is due long before it slips), oldest due first. Last the cards served and
    never answered. Their `next_due` is the day they were served, so by date
    alone they would lead every round; they hold no memory to lose, so they wait
    behind every card that does, and still come before a card never served.
    A card neither slipped nor due is left out.
    """
    slipped, due, unanswered = [], [], []
    for row in rows:
        if not isinstance(row, Mapping) or not row.get("card_id"):
            continue
        card_id = str(row["card_id"])
        held = _reviewed([row], now)
        if held and held[0].slips_in <= 0:
            slipped.append((held[0].recall(), card_id))
        elif (due_on := _due_on(row.get("next_due"))) and due_on <= today:
            (due if row.get("last_reviewed") else unanswered).append((due_on, card_id))
    return [card_id for group in (slipped, due, unanswered) for _, card_id in sorted(group)]
