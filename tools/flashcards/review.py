"""When a stored card is due, and the order the review round asks them in.

A row is a `flashcards` row as Supabase returns it. Days are Singapore days.
"""
from collections.abc import Iterable, Mapping
from datetime import date, datetime, timedelta

from tools.flashcards.sm2 import COURSE_INTERVAL_CAP
from tools.shared.clock import SGT


def reviewed_on(row: Mapping) -> date | None:
    """The day the card was last answered, or None if it never was."""
    stamp = row.get("last_reviewed")
    return datetime.fromisoformat(stamp).astimezone(SGT).date() if stamp else None


def due_on(row: Mapping) -> date:
    """The day the card falls due. Rows planned 147 or 456 days out, before the course cap,
    are read as the cap would have planned them."""
    planned = date.fromisoformat(row["next_due"][:10])
    last = reviewed_on(row)
    return min(planned, last + timedelta(days=COURSE_INTERVAL_CAP)) if last else planned


def _strength(row: Mapping, today: date) -> tuple:
    """Lower is weaker. A card I got wrong last time has the least left of it, then the one
    furthest past its own interval: 24 days late on a 6-day card is worse than 6 late on 60.
    """
    held = min(max(row["interval_days"], 1), COURSE_INTERVAL_CAP)
    overdue = (today - reviewed_on(row)).days / held
    return row["repetitions"] > 0, -overdue, row["easiness"], row["card_id"]


def review_order(rows: Iterable[Mapping], today: date) -> list[Mapping]:
    """The due rows, weakest first. Cards served and never answered come last: they have been
    due since the day they were served, but there is nothing in them to forget."""
    due = [r for r in rows if due_on(r) <= today]
    answered = [r for r in due if r["last_reviewed"]]
    unanswered = [r for r in due if not r["last_reviewed"]]
    return (sorted(answered, key=lambda r: _strength(r, today))
            + sorted(unanswered, key=lambda r: (due_on(r), r["card_id"])))
