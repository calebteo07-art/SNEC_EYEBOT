#!/usr/bin/env python3
"""Read a student's profile from Supabase student_profiles table.

Returns a default profile dict if the student has no row (and creates the row).
Resets checkin_done_today if last_active is not today.

Usage:
    from tools.profile.get_profile import get_profile
    profile = await get_profile(student_id)               # to show it
    profile = await get_profile(student_id, strict=True)  # to write back anything built on it
"""
import asyncio
import logging
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from datetime import date

from tools.shared import db
from tools.shared.audit_log import log
from tools.shared.clock import app_today

logger = logging.getLogger("eyebot.profile")

# Seconds to wait between tries of a profile read. Most failures are a dropped connection
# that works on the next try.
_RETRY_WAITS = (0.2, 0.5)

_DEFAULTS = {
    "role": "",
    "weak_topics": [],
    "missed_findings": [],
    "retention_scores": {},
    "session_count": 0,
    "streak": 0,
    "last_active": None,
    "learning_velocity": "stable",
    "checkin_done_today": False,
    "supervisor_note": "",
    "xp": 0,
    "coins_earned": 0,
    "hearts": 5,
    "hearts_reset_date": None,
    # Streak rest-days + freeze (migration 005)
    "streak_freezes": 0,
    "best_streak": 0,
    "checkin_history": [],
    # Daily-goal XP ring source (migration 005)
    "xp_today": 0,
    "xp_today_date": None,
}


def _default_profile(student_id: str) -> dict:
    return {"student_id": student_id, **_DEFAULTS}


async def _read_row(student_id: str) -> dict:
    """The stored row, created if the student has none. Raises when it could not be read."""
    for wait in (*_RETRY_WAITS, None):
        try:
            profile = await db.get_profile(student_id)
            break
        except Exception:
            if wait is None:
                raise
        await asyncio.sleep(wait)
    if profile:
        return profile
    # create_profile leaves a row that appeared since the read alone, so read it again.
    await db.create_profile(student_id, **_DEFAULTS)
    return await db.get_profile(student_id) or _default_profile(student_id)


async def get_profile(student_id: str, *, strict: bool = False) -> dict:
    """Return the student's profile dict. Creates a default row if missing.
    Resets checkin_done_today if last_active is not today.

    By default it never raises: a failed read is a blank profile, for a page that would
    rather show something. Never write back anything built on that blank, because it replaces
    the student's real record and there are no backups. A caller that writes passes
    strict=True, which raises instead.
    """
    try:
        profile = await _read_row(student_id)
    except Exception as exc:
        log("profile_read_error", student_id=student_id, feature="profile", detail=str(exc))
        logger.error("profile read failed student=%s error=%s", student_id, exc)
        if strict:
            raise
        return _default_profile(student_id)

    # Reset checkin flag if this is a new day (SGT boundary)
    last_active = profile.get("last_active")
    if last_active:
        try:
            last_date = date.fromisoformat(str(last_active)) if isinstance(last_active, str) else last_active
            if last_date != app_today():
                profile["checkin_done_today"] = False
                try:
                    await db.update_profile(student_id, checkin_done_today=False)
                except Exception as exc:
                    log("profile_reset_error", student_id=student_id, feature="profile", detail=str(exc))
        except (ValueError, TypeError):
            pass

    return profile
