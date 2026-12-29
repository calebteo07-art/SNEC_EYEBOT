"""Everybody on the League, read once for all who look within a few seconds.

Home and the League both need the whole cohort to place one student, and each visit used to read
it for itself. The rows are the same whoever asks, so visits close together share one read, and
visits at the same moment wait for the one already under way.

What is shared is the raw rows, never an answer worked out for somebody. The viewer's own row is
laid over a copy, so a student always sees the points they have just earned, and nobody else's
visit can pick up anything of theirs.

This is the per-process read cache the production rules allow: nothing is counted or decided in
it, and an empty one just reads again. With two server processes each keeps its own, so somebody
who hides, or whose access ends, can stay on the board served by the other one until its copy
runs out.
"""
import asyncio
import time
from dataclasses import dataclass, field
from datetime import date

from tools.shared import db
from tools.shared.clock import app_today

# How far behind another student's row may be. The League page keeps its own copy for a minute.
_TTL_S = 15.0


@dataclass(frozen=True)
class Cohort:
    """`profiles` holds the board's columns only. The rows are shared: read them, never write."""
    profiles: list[dict]
    names: dict[str, str]
    _offered: set[str] = field(default_factory=set)

    def first_to(self, job: str) -> bool:
        """True once per shared read. The League's own jobs are settled in the database; this only
        saves every visit from asking it again."""
        first = job not in self._offered
        self._offered.add(job)
        return first


_kept: tuple[float, date, Cohort] | None = None
_reading: asyncio.Task | None = None


def forget() -> None:
    """The next visit reads again. A read already under way answers those waiting on it and is
    not kept, since it may have started before whatever just changed."""
    global _kept, _reading
    _kept = _reading = None


async def _read() -> Cohort:
    global _kept, _reading
    began, day, me = time.monotonic(), app_today(), asyncio.current_task()
    try:
        consent = await db.get_all_consent(db.NAME_COLUMNS)
        cohort = Cohort(profiles=await db.get_active_leaderboard_profiles(consent=consent),
                        names={r["student_id"]: r.get("student_name") or "" for r in consent})
        if _reading is me:
            _kept = (began, day, cohort)
        return cohort
    finally:
        if _reading is me:
            _reading = None


async def _shared() -> Cohort:
    global _reading
    if _kept and time.monotonic() - _kept[0] < _TTL_S and _kept[1] == app_today():
        return _kept[2]
    if _reading is None:
        _reading = asyncio.create_task(_read())
    # Shielded: one visitor closing the page must not end the read for the others.
    return await asyncio.shield(_reading)


async def league_cohort(me: dict | None) -> Cohort:
    """The cohort with `me`, the viewer's own row as just read, in place of the shared one.
    Raises when it could not be read; a failed read is never kept."""
    earlier = _kept[2] if _kept else None
    cohort = await _shared()
    my_id = (me or {}).get("student_id")
    at = next((i for i, p in enumerate(cohort.profiles) if p.get("student_id") == my_id), None)
    if at is None:
        if my_id and cohort is earlier:   # signed in for the first time since it was read
            forget()
            return await _shared()
        return cohort
    profiles = list(cohort.profiles)
    profiles[at] = {k: me.get(k, v) for k, v in profiles[at].items()}
    return Cohort(profiles, cohort.names, cohort._offered)
