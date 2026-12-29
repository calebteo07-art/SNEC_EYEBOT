"""The store's two FSRS calls, before and after migration 020.

`stability` and `difficulty` are columns a database may not have yet. Reads and
writes ask for them first and, if the database refuses, repeat without them, so
turning the flag on ahead of the migration costs precision and never a review.
"""
from unittest.mock import AsyncMock, patch

import pytest

from tools.flashcards import flashcard_store as store
from tools.flashcards.fsrs import Schedule


class _ApiError(Exception):
    def __init__(self, code):
        super().__init__(f"{code}: column flashcards.stability does not exist")
        self.code = code


class _Query:
    """Records one PostgREST call chain; fails if it names a missing column."""

    def __init__(self, table):
        self.table, self.op, self.columns, self.filters, self.payload = table, None, "", [], None

    def select(self, columns):
        self.op, self.columns = "select", columns
        return self

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def in_(self, column, values):
        self.filters.append(("in", column, list(values)))
        return self

    async def execute(self):
        self.table.calls.append(self)
        named = set(self.payload or {}) | {c.strip() for c in self.columns.split(",")}
        if self.table.down:
            raise ConnectionError("supabase is down")
        if not self.table.migrated and named & {"stability", "difficulty"}:
            # PostgREST: 42703 from a select, PGRST204 from an update.
            raise _ApiError("42703" if self.op == "select" else "PGRST204")

        class _Result:
            data = self.table.rows if self.op == "select" else []
        return _Result()


class _Table:
    def __init__(self, migrated, rows=(), down=False):
        self.migrated, self.rows, self.calls, self.down = migrated, list(rows), [], down

    def client(self):
        table = self

        class _Client:
            def table(self, name):
                assert name == "flashcards"
                return _Query(table)
        return _Client()


def _patched(table):
    return patch("tools.flashcards.flashcard_store._get_client",
                 new=AsyncMock(return_value=table.client()))


PLAN = Schedule(interval=11, easiness=2.1, repetitions=2, stability=10.96, difficulty=5.3)


@pytest.mark.asyncio
async def test_states_come_back_by_card_id_for_this_student_only():
    table = _Table(True, [{"card_id": "c1", "stability": 4.0}, {"card_id": "c2", "stability": None}])
    with _patched(table):
        got = await store.get_card_states("stu-1", ["c1", "c2"], memory=True)
    assert set(got) == {"c1", "c2"} and got["c1"]["stability"] == 4.0
    (call,) = table.calls
    assert ("eq", "student_id", "stu-1") in call.filters
    assert ("in", "card_id", ["c1", "c2"]) in call.filters


@pytest.mark.asyncio
async def test_states_before_the_migration_come_back_without_memory_columns():
    table = _Table(False, [{"card_id": "c1", "interval_days": 6}])
    with _patched(table):
        got = await store.get_card_states("stu-1", ["c1"], memory=True)
    assert got == {"c1": {"card_id": "c1", "interval_days": 6}}
    assert len(table.calls) == 2
    assert "stability" not in table.calls[1].columns
    assert ("eq", "student_id", "stu-1") in table.calls[1].filters


@pytest.mark.asyncio
async def test_without_the_flag_the_memory_columns_are_never_asked_for():
    # Deck completion reads these rows on every deck. Before migration 020 a read that
    # names the memory columns is refused, so only the FSRS scheduler asks for them.
    table = _Table(False, [{"card_id": "c1", "interval_days": 6}])
    with _patched(table):
        got = await store.get_card_states("stu-1", ["c1"])
    assert got == {"c1": {"card_id": "c1", "interval_days": 6}}
    (call,) = table.calls
    assert "stability" not in call.columns and "next_due" in call.columns
    assert ("eq", "student_id", "stu-1") in call.filters


@pytest.mark.asyncio
async def test_no_card_ids_is_no_query():
    table = _Table(True)
    with _patched(table):
        assert await store.get_card_states("stu-1", []) == {}
    assert table.calls == []


@pytest.mark.asyncio
async def test_a_write_carries_both_sets_of_columns_and_is_scoped_to_the_owner():
    table = _Table(True)
    with _patched(table):
        await store.update_card_schedule("stu-1", "c1", PLAN, "2027-01-01", "2026-12-21T09:00:00+00:00")
    (call,) = table.calls
    assert call.payload == {
        "interval_days": 11, "easiness": 2.1, "repetitions": 2,
        "next_due": "2027-01-01", "last_reviewed": "2026-12-21T09:00:00+00:00",
        "stability": 10.96, "difficulty": 5.3,
    }
    assert ("eq", "card_id", "c1") in call.filters
    assert ("eq", "student_id", "stu-1") in call.filters


@pytest.mark.asyncio
async def test_a_write_before_the_migration_still_lands_on_the_old_columns():
    table = _Table(False)
    with _patched(table):
        await store.update_card_schedule("stu-1", "c1", PLAN, "2027-01-01", "2026-12-21T09:00:00+00:00")
    assert len(table.calls) == 2
    assert table.calls[1].payload == {
        "interval_days": 11, "easiness": 2.1, "repetitions": 2,
        "next_due": "2027-01-01", "last_reviewed": "2026-12-21T09:00:00+00:00",
    }
    assert ("eq", "student_id", "stu-1") in table.calls[1].filters


@pytest.mark.asyncio
async def test_an_outage_is_not_mistaken_for_a_missing_column():
    # Only "no such column" earns the second call. Anything else is a real
    # failure: repeating it would double the wait and hide it.
    table = _Table(True, down=True)
    with _patched(table):
        with pytest.raises(ConnectionError):
            await store.get_card_states("stu-1", ["c1"], memory=True)
        with pytest.raises(ConnectionError):
            await store.update_card_schedule("stu-1", "c1", PLAN, "2027-01-01", "2026-12-21T09:00:00+00:00")
    assert len(table.calls) == 2
