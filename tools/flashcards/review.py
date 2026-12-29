"""When a stored card is due.

A row is a `flashcards` row as Supabase returns it. Days are Singapore days.
"""
from collections.abc import Mapping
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
