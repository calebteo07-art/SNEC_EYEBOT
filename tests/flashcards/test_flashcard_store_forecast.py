"""The store's two reads for the forecast: every card's state, and a few fronts.

A student can hold more cards than one PostgREST response carries (1,000 rows),
so the state read pages, in a fixed order, until a short page. Like the other
FSRS reads it asks for the memory columns first and repeats without them only
when the database says they aren't there.
"""
from unittest.mock import AsyncMock, patch

import pytest

from tools.flashcards import flashcard_store as store


class _ApiError(Exception):
    def __init__(self, code):
        super().__init__(f"{code}: column flashcards.stability does not exist")
        self.code = code


class _Query:
    def __init__(self, table):
        self.table, self.columns, self.filters, self.ordered, self.window = table, "", [], None, None

    def select(self, columns):
        self.columns = columns
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def in_(self, column, values):
        self.filters.append(("in", column, list(values)))
        return self

    def order(self, column):
        self.ordered = column
        return self

    def range(self, start, end):
        self.window = (start, end)
        return self

    async def execute(self):
        self.table.calls.append(self)
        if self.table.down or len(self.table.calls) > self.table.fails_after:
            raise ConnectionError("supabase is down")
        if not self.table.migrated and {"stability", "difficulty"} & {
                c.strip() for c in self.columns.split(",")}:
            raise _ApiError("42703")
        rows = self.table.rows
        if self.window:
            rows = rows[self.window[0]:self.window[1] + 1]

        class _Result:
            data = rows
        return _Result()


class _Table:
    def __init__(self, rows=(), migrated=True, down=False, fails_after=10**9):
        self.rows, self.migrated, self.down, self.calls = list(rows), migrated, down, []
        self.fails_after = fails_after

    def patched(self):
        table = self

        class _Client:
            def table(self, name):
                assert name == "flashcards"
                return _Query(table)
        return patch("tools.flashcards.flashcard_store._get_client",
                     new=AsyncMock(return_value=_Client()))


def _rows(n):
    return [{"card_id": f"c{i:05d}", "topic_tag": "pharmacology", "interval_days": 6} for i in range(n)]


class TestReviewStates:
    @pytest.mark.asyncio
    async def test_one_short_page_is_one_query_scoped_and_ordered(self):
        table = _Table(_rows(3))
        with table.patched():
            got = await store.get_review_states("stu-1")
        assert got == (_rows(3), True)
        (call,) = table.calls
        assert ("eq", "student_id", "stu-1") in call.filters
        assert call.ordered == "card_id" and call.window == (0, 999)
        for column in ("card_id", "topic_tag", "interval_days", "easiness", "last_reviewed",
                       "next_due", "stability", "difficulty"):
            assert column in call.columns
        assert "front" not in call.columns and "back" not in call.columns

    @pytest.mark.asyncio
    async def test_more_than_a_thousand_cards_are_all_read(self):
        table = _Table(_rows(2300))
        with table.patched():
            got, complete = await store.get_review_states("stu-1")
        assert complete and [r["card_id"] for r in got] == [r["card_id"] for r in _rows(2300)]
        assert [c.window for c in table.calls] == [(0, 999), (1000, 1999), (2000, 2999)]

    @pytest.mark.asyncio
    async def test_an_exactly_full_page_asks_once_more(self):
        table = _Table(_rows(1000))
        with table.patched():
            got, complete = await store.get_review_states("stu-1")
        assert len(got) == 1000 and complete
        assert len(table.calls) == 2

    @pytest.mark.asyncio
    async def test_the_read_is_bounded_and_says_when_it_stopped_short(self):
        table = _Table(_rows(50_000))
        with table.patched():
            got, complete = await store.get_review_states("stu-1")
        assert len(got) == store.FORECAST_MAX_CARDS == 5000
        assert complete is False  # no short page was seen: rows may remain

    @pytest.mark.asyncio
    async def test_a_failure_on_a_later_page_is_raised_not_a_partial_read(self):
        table = _Table(_rows(2300), fails_after=1)
        with table.patched(), pytest.raises(ConnectionError):
            await store.get_review_states("stu-1")

    @pytest.mark.asyncio
    async def test_before_the_migration_it_reads_without_memory_columns(self):
        table = _Table(_rows(1200), migrated=False)
        with table.patched():
            got, complete = await store.get_review_states("stu-1")
        assert len(got) == 1200 and complete
        # One refusal, then every page without the columns: never a refusal per page.
        assert ["stability" in c.columns for c in table.calls] == [True, False, False]
        assert all(("eq", "student_id", "stu-1") in c.filters for c in table.calls)

    @pytest.mark.asyncio
    async def test_an_outage_is_raised_and_asked_once(self):
        table = _Table(_rows(3), down=True)
        with table.patched(), pytest.raises(ConnectionError):
            await store.get_review_states("stu-1")
        assert len(table.calls) == 1


class TestCardFronts:
    @pytest.mark.asyncio
    async def test_fronts_come_back_by_id_for_this_student_only(self):
        table = _Table([{"card_id": "c1", "front": "What is IOP?"}, {"card_id": "c2", "front": "Name a mydriatic."}])
        with table.patched():
            got = await store.get_card_fronts("stu-1", ["c1", "c2"])
        assert got == {"c1": "What is IOP?", "c2": "Name a mydriatic."}
        (call,) = table.calls
        assert ("eq", "student_id", "stu-1") in call.filters
        assert ("in", "card_id", ["c1", "c2"]) in call.filters

    @pytest.mark.asyncio
    async def test_no_ids_is_no_query(self):
        table = _Table()
        with table.patched():
            assert await store.get_card_fronts("stu-1", []) == {}
        assert table.calls == []
