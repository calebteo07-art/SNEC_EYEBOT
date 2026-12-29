"""Which cards the review round asks, and in what order: the weakest first."""
from datetime import date, timedelta

from tools.flashcards.review import review_order

TODAY = date(2026, 3, 11)


def _row(cid, *, interval, days_ago, reps=2, easiness=2.5, due=None):
    """A card answered `days_ago` days back and planned `interval` days out."""
    answered = TODAY - timedelta(days=days_ago)
    return {"card_id": cid, "interval_days": interval, "repetitions": reps, "easiness": easiness,
            "last_reviewed": f"{answered}T04:00:00+00:00",
            "next_due": (due or answered + timedelta(days=interval)).isoformat()}


def _never_answered(cid, served_days_ago):
    return {"card_id": cid, "interval_days": 0, "repetitions": 0, "easiness": 2.5, "last_reviewed": None,
            "next_due": (TODAY - timedelta(days=served_days_ago)).isoformat()}


def _ids(rows):
    return [r["card_id"] for r in review_order(rows, TODAY)]


def test_after_a_new_deck_the_misses_come_first():
    """Right or wrong, a new deck's cards all fall due the next day."""
    right = [_row(f"right{i}", interval=1, days_ago=1, reps=1, easiness=2.6) for i in range(3)]
    wrong = _row("wrong", interval=1, days_ago=1, reps=0, easiness=2.18)
    assert _ids([*right, wrong])[0] == "wrong"


def test_the_longer_past_its_own_interval_the_weaker():
    rows = [_row("just-due", interval=6, days_ago=6), _row("long-gone", interval=6, days_ago=30),
            _row("two-months", interval=60, days_ago=66)]
    assert _ids(rows) == ["long-gone", "two-months", "just-due"]


def test_a_card_that_is_not_due_is_left_out():
    assert _ids([_row("later", interval=6, days_ago=2), _row("missed-today", interval=1, days_ago=0, reps=0)]) == []


def test_a_card_never_answered_waits_behind_every_card_that_was():
    """It has been due since the day it was served, and holds nothing to forget."""
    rows = [_never_answered("new", 1), _never_answered("old", 40), _row("due", interval=6, days_ago=6)]
    assert _ids(rows) == ["due", "old", "new"]


def test_a_card_sent_away_before_the_cap_is_due_at_sixty_days():
    assert _ids([_row("old", interval=147, days_ago=60)]) == ["old"]
    assert _ids([_row("old", interval=147, days_ago=59)]) == []
