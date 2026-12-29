"""`get_due_cards`: the one read the review round and its count are made from.

`tools.flashcards.review` decides what is due; this holds what the read asks the
database for, since a row the filter leaves out can never be judged at all.
"""
from datetime import date
from unittest.mock import patch

import pytest

from tools.flashcards import flashcard_store as store

TODAY = date(2026, 12, 30)


class _Query:
    def __init__(self, rows):
        self.rows, self.columns, self.filters, self.ordered = rows, "", [], None

    def select(self, columns):
        self.columns = columns
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def or_(self, clause):
        self.filters.append(("or", clause))
        return self

    def order(self, column):
        self.ordered = column
        return self

    async def execute(self):
        class _Result:
            data = self.rows
        return _Result()


async def _read(rows=None):
    query = _Query(rows)

    class _Client:
        def table(self, name):
            assert name == "flashcards"
            return query

    async def _client():
        return _Client()

    with patch.object(store, "_get_client", _client), patch.object(store, "app_today", lambda: TODAY):
        return await store.get_due_cards("stu-1"), query


@pytest.mark.asyncio
async def test_it_asks_for_my_cards_due_by_a_singapore_day_longest_due_first():
    got, query = await _read([{"card_id": "c1"}])
    assert got == [{"card_id": "c1"}]
    assert ("eq", "student_id", "stu-1") in query.filters
    assert query.ordered == "next_due"
    (clause,) = [f[1] for f in query.filters if f[0] == "or"]
    assert clause.startswith("next_due.lte.2026-12-30,")


@pytest.mark.asyncio
async def test_a_card_planned_past_the_cap_before_there_was_one_is_fetched_once_sixty_days_old():
    # Planned 147 days out and last answered 60 days ago or more: its date says "not yet",
    # and `review.due_on` reads it at the cap. The read has to bring it for that to happen.
    _, query = await _read()
    (clause,) = [f[1] for f in query.filters if f[0] == "or"]
    assert clause.endswith(",and(interval_days.gt.60,last_reviewed.lt.2026-11-01)")


@pytest.mark.asyncio
async def test_it_brings_what_the_round_and_the_order_read():
    _, query = await _read()
    columns = {c.strip() for c in query.columns.split(",")}
    assert columns >= {"card_id", "front", "topic_tag", "repetitions", "easiness",
                       "interval_days", "last_reviewed", "next_due"}


@pytest.mark.asyncio
async def test_no_rows_is_an_empty_list():
    got, _ = await _read(None)
    assert got == []
