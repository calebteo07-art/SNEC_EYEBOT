"""An in-memory Supabase behind the calls tools/shared/db.py makes.

Tests that stub db functions one by one cannot see two things: what a read costs, and what
happens between one request's read and its write. This stands one level lower, in place of
the client, so the real db.py runs on top of it.

Every call gives way to the others before it touches the rows and again before it answers, as
a round trip does, and each statement lands whole, as Postgres runs it.
"""
import asyncio
import copy
import json
from contextlib import contextmanager
from datetime import datetime, timezone
from unittest.mock import patch

from supabase import PostgrestAPIError

from tools.profile.get_profile import _DEFAULTS
from tools.shared.clock import app_today, app_week_start

KEYS = {"student_profiles": ("student_id",), "student_consent": ("student_id",),
        "league_seal": ("key",), "league_week": ("student_id", "week_start"),
        "flashcards": ("card_id",), "flashcard_attempts": ("attempt_id",),
        "flashcard_deck_progress": ("student_id", "topic_key", "level")}


SID = "00000000-0000-4000-8000-000000000001"


def student(student_id: str = SID, **fields) -> dict:
    """A student_profiles row for somebody in the middle of a week, nothing earned today."""
    today, monday = app_today().isoformat(), app_week_start().isoformat()
    return {**_DEFAULTS, "student_id": student_id, "role": "OA", "division": 1, "xp": 1000, "coins_earned": 5000,
            "xp_week": 300, "xp_week_start": monday, "xp_today": 0, "xp_today_date": today, "last_active": today,
            "hearts_reset_date": today, "daily_state": None, "daily_state_date": None, "boosts": None,
            "updated_at": "2026-12-29T03:12:44.123456+00:00", **fields}


class FakeSupabase:
    def __init__(self, **tables: list[dict]):
        self.tables = {name: copy.deepcopy(rows) for name, rows in tables.items()}
        self.calls: list[tuple[str, str, int]] = []   # (what, table, bytes in the answer)
        self.lose_replies = 0                         # writes that land and then time out

    def table(self, name: str) -> "_Query":
        return _Query(self, name)

    def row(self, student_id: str) -> dict:
        return next(r for r in self.tables["student_profiles"] if r["student_id"] == student_id)

    def cost(self) -> tuple[int, int, int]:
        """(reads, writes, bytes answered) since the last call."""
        calls, self.calls = self.calls, []
        reads = sum(what == "select" for what, _, _ in calls)
        return reads, len(calls) - reads, sum(size for _, _, size in calls)

    @contextmanager
    def connected(self):
        async def client():
            return self
        with patch("tools.shared.db._get_client", new=client), \
             patch("tools.flashcards.flashcard_store._get_client", new=client):
            yield self


class _Query:
    def __init__(self, db: FakeSupabase, name: str):
        self.db, self.name, self.what, self.columns = db, name, "select", "*"
        self.values, self.tests, self.most, self.keep, self.keys = None, [], None, False, KEYS.get(name, ("id",))

    def _write(self, what, values):
        if isinstance(values, dict):   # Postgres reads "now()" in a timestamp column as the time
            values = {k: datetime.now(timezone.utc).isoformat() if v == "now()" else v for k, v in values.items()}
        self.what, self.values = what, values
        return self

    def select(self, columns="*"): self.columns = columns; return self
    def insert(self, rows): return self._write("insert", rows)
    def update(self, values): return self._write("update", values)
    def delete(self): return self._write("delete", None)
    def order(self, *_a, **_k): return self
    def limit(self, n): self.most = n; return self
    def eq(self, column, value): self.tests.append((column, [str(value)])); return self
    def is_(self, column, _null): self.tests.append((column, ["None"])); return self
    def in_(self, column, values): self.tests.append((column, [str(v) for v in values])); return self

    def upsert(self, rows, on_conflict=None, ignore_duplicates=False):
        self.keep, self.keys = ignore_duplicates, tuple(on_conflict.split(",")) if on_conflict else self.keys
        return self._write("upsert", rows)

    def _run(self) -> list[dict]:
        rows = self.db.tables.setdefault(self.name, [])
        if self.what in ("insert", "upsert"):
            answer = []
            for new in self.values if isinstance(self.values, list) else [self.values]:
                held = next((r for r in rows if all(k in new and r.get(k) == new[k] for k in self.keys)), None)
                if held is not None and self.what == "insert":
                    raise RuntimeError("duplicate key value violates unique constraint")
                if held is None:
                    rows.append(held := copy.deepcopy(new))
                elif self.keep:
                    continue
                else:
                    held.update(copy.deepcopy(new))
                answer.append(held)
            return answer
        found = [r for r in rows if all(str(r.get(c)) in v for c, v in self.tests)][:self.most]
        if self.what == "update":
            for row in found:
                row.update(copy.deepcopy(self.values))
        if self.what == "delete":
            self.db.tables[self.name] = [r for r in rows if r not in found]
        if self.columns != "*":
            wanted = [c.strip() for c in self.columns.split(",")]
            for column in wanted:
                if any(column not in r for r in found):
                    raise PostgrestAPIError({"code": "42703", "message": f"column {self.name}.{column} does not exist"})
            return [{c: r[c] for c in wanted} for r in found]
        return found

    async def execute(self) -> "_Query":
        await asyncio.sleep(0)
        try:
            self.data = copy.deepcopy(self._run())
        except (RuntimeError, PostgrestAPIError):
            self.db.calls.append((self.what, self.name, 0))   # refused, and still a round trip
            raise
        self.db.calls.append((self.what, self.name, len(json.dumps(self.data, separators=(",", ":")))))
        if self.what != "select" and self.db.lose_replies:
            self.db.lose_replies -= 1
            raise TimeoutError("the write landed, its answer did not")
        await asyncio.sleep(0)
        return self
