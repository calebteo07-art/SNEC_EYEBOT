#!/usr/bin/env python3
"""Correct `session_count` on accounts that existed before it counted sessions.

The column used to go up on EVERY profile write: five tutor questions made five "sessions", and
so did picking a role or claiming a quest. New writes are right, but an old total stays inflated
until it is recounted from what was really logged. No migration: this only corrects values in a
column that is already there. Run it once, after the version that counts sessions is live, or the
old version keeps adding to it.

Usage:
    python -m tools.profile.recount_sessions           # show what would change, write nothing
    python -m tools.profile.recount_sessions --write
"""
import argparse
import asyncio
from collections import Counter
from datetime import datetime, timedelta

# One finished deck writes all its answers in a single request, so a pause this long between two
# answers means two decks.
_DECK_GAP = timedelta(seconds=30)


def count_sessions(logged: list[dict], answers: list[dict]) -> Counter:
    """Finished sessions per student. `logged` is chat_sessions, which holds one row for each
    tutor conversation and each station; `answers` is flashcard_attempts."""
    total = Counter(row["student_id"] for row in logged)
    last: dict[str, datetime] = {}
    for sid, ts in sorted((a["student_id"], datetime.fromisoformat(a["ts"])) for a in answers):
        if sid not in last or ts - last[sid] > _DECK_GAP:
            total[sid] += 1
        last[sid] = ts
    return total


async def recount(write: bool) -> int:
    """Correct every profile whose stored total is too high. Returns how many there are."""
    from tools.shared import db
    logged, all_logged = await db.get_all_session_tokens()
    answers, all_answers = await db.get_all_flashcard_attempts()
    profiles, all_profiles = await db._fetch_all(
        "student_profiles", "student_id, session_count", order_by="student_id")
    if not (all_logged and all_answers and all_profiles):
        raise SystemExit("The logs were not read in full, so nothing was changed.")
    true, wrong = count_sessions(logged, answers), 0
    for profile in profiles:
        sid, stored = profile["student_id"], int(profile.get("session_count") or 0)
        # The old count could only be too high, so a lower one is right already.
        if stored <= true[sid]:
            continue
        wrong += 1
        print(f"{sid}: {stored} -> {true[sid]}")
        if write:
            await db.update_profile(sid, session_count=true[sid])
    print(f"{wrong} {'corrected' if write else 'to correct (nothing written, add --write)'}")
    return wrong


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--write", action="store_true")
    asyncio.run(recount(parser.parse_args().write))
