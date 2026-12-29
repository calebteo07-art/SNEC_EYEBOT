"""A card is due on a Singapore day.

The server runs in UTC, eight hours behind. Before 8 am here it was still yesterday there, so
the cards due today were not served and a new due date landed a day early.
"""
from datetime import datetime
from unittest.mock import patch

import pytest

from tools.flashcards.flashcard_store import get_due_cards
from tools.flashcards.sm2 import due_date
from tools.shared.clock import SGT

BEFORE_WORK = datetime(2026, 3, 11, 7, 0, tzinfo=SGT)  # 23:00 on the 10th, UTC


class _Query:
    """Records every filter, answers with no rows."""
    data: list = []

    def __init__(self):
        self.calls = []

    def __getattr__(self, name):
        def call(*args, **_kwargs):
            self.calls.append((name, *args))
            return self
        return call

    async def execute(self):
        return self


def test_a_new_due_date_counts_from_the_singapore_day():
    with patch("tools.shared.clock.app_now", return_value=BEFORE_WORK):
        assert due_date(1) == "2026-03-12"


@pytest.mark.asyncio
async def test_cards_due_today_are_served_before_eight():
    query = _Query()

    async def client():
        return query

    with patch("tools.flashcards.flashcard_store._get_client", new=client), \
         patch("tools.shared.clock.app_now", return_value=BEFORE_WORK):
        await get_due_cards("s")
    # The second half finds a card sent away for 147 days before there was a cap: it is due 60
    # days after its last answer. The last day it could have been answered is 10 January.
    assert ("or_", "next_due.lte.2026-03-11,and(interval_days.gt.60,last_reviewed.lt.2026-01-11)") in query.calls
