#!/usr/bin/env python3
"""Update a student's profile in Supabase student_profiles after a session.

Usage:
    from tools.profile.update_profile import update_profile
    await update_profile(student_id, topic="glaucoma", score=0.75)
"""
import asyncio
import logging
import random
import sys
import uuid
from collections.abc import Callable
from datetime import date
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from tools.gamification import streak as streak_engine
from tools.gamification.chest import boost_multiplier
from tools.gamification.daily_state import RECEIPTS_KEPT, read_daily_state, receipt_mark, record_activity
from tools.gamification.leaderboard import weekly_tally
from tools.gamification.league import apply_division_bonus, division_multiplier, division_name
from tools.gamification.quests import todays_topic
from tools.profile.get_profile import get_profile
from tools.shared import db
from tools.shared.audit_log import log
from tools.shared.clock import app_now, app_today, app_week_start

logger = logging.getLogger("eyebot.profile")

WEAK_THRESHOLD = 0.65

# How far a new score moves a topic: a round or a station, and a single question.
ROUND_WEIGHT = 0.3
ANSWER_WEIGHT = 0.1

# Lumens awarded for completing the daily check-in (the core daily ritual), granted once
# per day when the check-in advances the streak. Kept modest so the check-in is a reliable
# daily anchor without dwarfing graded work (a passing OSCE station pays far more).
CHECKIN_BONUS = 50


class ProfileNotSaved(Exception):
    """What the student was about to be told they earned is not stored."""


def _fraction(value) -> float:
    """Bound a retention score to the 0-1 fraction every consumer assumes.

    `retention_scores` is read as a fraction everywhere — mastery multiplies it by 100,
    weak_topics compares it against WEAK_THRESHOLD, and the cohort/report/progress
    readers average it raw — but one writer's `score` is client-supplied
    (POST /api/gamification/sync). Bounding it at the single write keeps every reader
    honest without each having to re-clamp.
    """
    return min(1.0, max(0.0, float(value)))


def _calc_velocity(old_scores: dict, new_scores: dict) -> str:
    if not old_scores or not new_scores:
        return "stable"
    old_avg = sum(old_scores.values()) / len(old_scores)
    new_avg = sum(new_scores.values()) / len(new_scores)
    diff = new_avg - old_avg
    if diff > 0.05:
        return "improving"
    if diff < -0.05:
        return "declining"
    return "stable"


def _parse_date(value):
    try:
        return date.fromisoformat(str(value)) if value else None
    except (ValueError, TypeError):
        return None


async def seal_outgoing_week(profile: dict, week_start) -> None:
    """Preserve last week's final score before `weekly_tally` overwrites it.

    xp_week is never cleared at the Monday boundary — it is ignored once xp_week_start goes
    stale. So the closed week's score is still readable right up until this student's next
    earn, and that earn destroys it. Sealing here (idempotent on the composite PK) means a
    00:00 Monday earn can no longer erase a week of work. Best-effort: a failure here must
    never block the student's XP award."""
    stamp = str(profile.get("xp_week_start") or "")
    score = int(profile.get("xp_week") or 0)
    if not stamp or stamp == week_start.isoformat() or score <= 0:
        return
    try:
        await db.seal_week_score(profile.get("student_id"), stamp,
                                 int(profile.get("division") or 1), score)
    except Exception:
        pass


# Before each try. Losing the race means somebody else's write landed, so the next try is soon.
_WAITS = (0, 0.02, 0.05, 0.1, 0.2, 0.4, 0.8, 1.2)


async def change_profile(student_id: str, work: Callable[[dict, date], dict | None],
                         receipt: str | None = None) -> dict:
    """The one way to change what a student has earned, or raise ProfileNotSaved.

    Reads the row, asks `work(profile, today)` which columns to store, and stores them only if
    nobody has written the row since. If somebody has, it starts again from the new row, so two rewards at
    the same moment both count: from two tabs, or from two server processes. `work` may run
    several times, so it only calculates. It returns None to leave the row alone.

    Everything goes in ONE write, so it all lands or none of it does. The price is that a new
    column goes in it only once its migration is applied. The row must have been read: a blank
    profile written back would replace the student's whole record.

    `receipt` is the one-time id of a reward that may be sent twice. It is stored with the
    points, so the second time finds it and pays nothing. Every write leaves one, because a
    write can land and its answer still time out: the next read says which it was.

    Returns the profile as it now stands."""
    mark = receipt_mark(receipt or uuid.uuid4().hex)
    failures: list[Exception] = []
    for wait in _WAITS:
        await asyncio.sleep(wait * random.uniform(0.5, 1.5))
        try:
            profile = await get_profile(student_id, strict=True)
        except Exception as exc:
            raise ProfileNotSaved("profile could not be read") from exc
        today = app_today()
        try:
            state = read_daily_state(profile, today)
        except Exception as exc:
            log("daily_state_error", student_id=student_id, feature="gamification", detail=str(exc))
            state = read_daily_state({}, today)
        if mark in state["receipts"]:
            return profile
        if len(failures) == 2:
            log("profile_write_error", student_id=student_id, feature="profile", detail=str(failures[-1]))
            raise ProfileNotSaved("profile could not be written") from failures[-1]
        fields = work(profile, today)
        if fields is None:
            return profile
        state = fields.get("daily_state") or state
        fields = {**fields, "daily_state_date": today.isoformat(),
                  "daily_state": {**state, "receipts": [*state["receipts"], mark][-RECEIPTS_KEPT:],
                                  "quest_topic": todays_topic(profile, state, student_id, today)}}
        if "xp_week" in fields:
            # Seal the OUTGOING week before this write discards it: xp_week is ignored at the
            # boundary, not cleared, so this is the last moment last week's score exists
            # anywhere. No-ops (no I/O) except on the one earn that crosses a Monday.
            await seal_outgoing_week(profile, app_week_start())
        try:
            await db.update_profile(student_id, unless_changed_since=profile.get("updated_at"), **fields)
            return {**profile, **fields}
        except db.ProfileChanged:
            continue
        except Exception as exc:
            failures.append(exc)
    raise ProfileNotSaved("the profile kept changing")


async def count_tutor_question(student_id: str) -> None:
    """One answered question towards today's "Ask the tutor" quest. Never raises.

    The points for the same question are saved at the same moment by another request."""
    try:
        await change_profile(student_id, lambda profile, today: {
            "daily_state": record_activity(read_daily_state(profile, today), "tutor")})
    except Exception as exc:
        log("daily_state_error", student_id=student_id, feature="gamification", detail=str(exc))


async def update_profile(student_id: str, *, receipt: str | None = None, **what) -> dict | None:
    """Store what a student has just done, or raise ProfileNotSaved. `what` is `earned`'s.

    Returns the Lumens it paid and the two multipliers that were on them, for a page to say
    why the figure is not the one it sent. None when this receipt had already been paid."""
    pay: dict | None = None

    def work(profile: dict, today: date) -> dict:
        nonlocal pay
        boost = boost_multiplier(profile, app_now())
        fields = earned(profile, today, boost=boost, **what)
        had, division = int(profile.get("coins_earned") or 0), profile.get("division")
        pay = {"paid": int(fields.get("coins_earned", had)) - had, "league": division_name(division),
               "league_multiplier": division_multiplier(division), "boost": boost}
        return fields

    try:
        await change_profile(student_id, work, receipt)
        return pay
    except ProfileNotSaved as exc:
        log("profile_update_error", student_id=student_id, feature="profile", detail=str(exc))
        logger.error("profile NOT updated student=%s xp_delta=%s checkin=%s: %s: %s", student_id,
                     what.get("xp_delta", 0), what.get("checkin_done", False), exc, exc.__cause__)
        raise


def earned(
    profile: dict,
    today: date,
    topic: str | None = None,
    score: float | None = None,
    new_missed_findings: list[str] | None = None,
    cleared_findings: list[str] | None = None,
    checkin_done: bool = False,
    role: str | None = None,
    xp_delta: int = 0,
    hearts_used: int = 0,
    source: str | None = None,
    one_answer: bool = False,
    finished: bool = False,
    boost: float | None = None,
) -> dict:
    """The columns to store for what was just done, worked out from `profile`. No I/O.

    `finished`: a session that ended without a `source`, a deck below its pass mark.
    `one_answer`: `score` is one question (the check-in), not a round of them.
    `boost`: the chest's multiplier, when the caller has read it. Otherwise it is read here.

    Every one is an absolute value, so it is right only for the row it was worked out from:
    change_profile stores it only onto that row."""
    today_iso = today.isoformat()

    # Streak — only recalculated when the student completes the daily check-in.
    # The engine treats weekends as rest days and bridges a single missed weekday
    # with a banked freeze (see tools/gamification/streak.py). checkin_history (the
    # durable log of check-in dates) is the source of truth: the last check-in is the
    # most recent date in it, and when the incremental `streak` column failed to
    # persist (the old missing last_checkin_date column) the running count is healed
    # from that log so an existing streak is never lost.
    current_streak = int(profile.get("streak") or 0)
    new_streak = current_streak
    new_freezes = int(profile.get("streak_freezes") or 0)
    best_streak = int(profile.get("best_streak") or 0)
    history = list(profile.get("checkin_history") or [])
    streak_advanced = False

    if checkin_done:
        recon = streak_engine.streak_state_from_history(history, today)
        base_streak = current_streak if current_streak > 0 else recon["streak"]
        base_freezes = new_freezes or recon["freezes"]
        result = streak_engine.advance_streak(
            recon["last_checkin"], today, base_streak, base_freezes
        )
        new_streak = result["streak"]
        new_freezes = result["freezes"]
        streak_advanced = result["changed"] and result["streak"] > base_streak
        if today_iso not in history:
            history.append(today_iso)
            history = history[-21:]
        best_streak = max(best_streak, recon["best"], new_streak)

    # Retention scores — already a dict from Supabase JSONB
    retention = dict(profile.get("retention_scores") or {})
    old_retention = dict(retention)

    if topic and score is not None:
        # Both operands are bounded, so the blend is a 0-1 fraction by construction.
        # Clamping the STORED value too heals a row poisoned before this guard existed —
        # bounding only the incoming score would still blend 0.7 of an out-of-range
        # history forward on an otherwise legitimate write.
        value = _fraction(score)
        if not one_answer:
            old = _fraction(retention.get(topic, value))
            retention[topic] = round(ROUND_WEIGHT * value + (1 - ROUND_WEIGHT) * old, 3)
        elif topic in retention or value < WEAK_THRESHOLD:
            # A topic never scored starts at the weak line: one miss flags it, and one easy
            # question right says nothing about it.
            old = _fraction(retention.get(topic, WEAK_THRESHOLD))
            retention[topic] = round(ANSWER_WEIGHT * value + (1 - ANSWER_WEIGHT) * old, 3)

    # Weak topics
    weak_topics = [t for t, s in retention.items() if s < WEAK_THRESHOLD]

    # Missed findings: the last 20, one entry a miss, so a finding's count is how often it
    # stands there (see summarize_gaps.repeated_findings). Doing it well takes it off.
    findings = [f for f in (profile.get("missed_findings") or []) if f not in (cleared_findings or [])]
    findings = (findings + list(new_missed_findings or []))[-20:]

    velocity = _calc_velocity(old_retention, retention)

    updates: dict = {
        "last_active": today_iso,
        "retention_scores": retention,
        "weak_topics": weak_topics,
        "missed_findings": findings,
        "learning_velocity": velocity,
    }
    # A session is something finished: a tutor conversation, a deck or a station. Those writes
    # name a source, except a deck that was not cleared, which says `finished`. It counted every write once, so each tutor question was one and
    # the beginner support meant for five sessions ended after five questions.
    if source or finished:
        updates["session_count"] = int(profile.get("session_count") or 0) + 1
    if checkin_done:
        updates["streak"] = new_streak
        updates["checkin_done_today"] = True
    if role:
        updates["role"] = role
    if checkin_done:
        updates.update(streak_freezes=new_freezes, best_streak=best_streak, checkin_history=history)

    # Streak bonus for completing the daily check-in — computed up-front so it applies even
    # when the check-in carries no xp_delta of its own. (The bug this replaces left the bonus
    # inside the `xp_delta or hearts_used` guard below, so a plain check-in awarded nothing.)
    streak_bonus = CHECKIN_BONUS if (checkin_done and streak_advanced) else 0

    # THE DIVISION MULTIPLIER, applied exactly once, here. This function is the only place
    # any Lumen is credited in the app — OSCE grading, flashcard decks, tutor chat and the
    # check-in all arrive through it — so scaling at the four call sites instead would be
    # four chances to drift, and the drift would be silent (XP still lands, at the wrong
    # rate, and no screen says so).
    #
    # Applied to the SUM, not to xp_delta alone, so the check-in's streak bonus scales too:
    # it is computed above rather than passed in, which makes it the one award that could
    # quietly escape. apply_division_bonus passes penalties through untouched — a forfeit is
    # -30 flat at every tier — so nothing below needs to know the sign.
    #
    # The boost rides the SAME single multiplier site as the division bonus, and rounds
    # once with it. It is an expiry, not a banked charge, so nothing is consumed here —
    # there is no read-modify-write and therefore no race between concurrent submits.
    if boost is None:
        boost = boost_multiplier(profile, app_now())
    gain = apply_division_bonus(xp_delta + streak_bonus, profile.get("division"), boost)

    # The daily activity tally — the substrate every Home quest computes from. A tutor question
    # is counted as it is answered (count_tutor_question), so ending the conversation is not
    # one more.
    if source and source != "tutor":
        try:
            updates.update(daily_state=record_activity(read_daily_state(profile, today), source, topic),
                           daily_state_date=today_iso)
        except Exception as exc:
            log("daily_state_error", student_id=profile.get("student_id"), feature="gamification", detail=str(exc))

    # XP / hearts / daily + weekly tallies / lifetime Lumens. Every tally spends `gain`,
    # never the raw delta: three of four scaled would give a student a weekly rank and a
    # level that disagree.
    last_reset = _parse_date(profile.get("hearts_reset_date"))
    if xp_delta != 0 or hearts_used != 0 or streak_bonus > 0:
        current_hearts = 5 if last_reset != today else int(profile.get("hearts") or 5)
        updates.update(xp=max(0, int(profile.get("xp") or 0) + gain),
                       hearts=max(0, current_hearts - hearts_used), hearts_reset_date=today_iso)

        # xp_today (the daily-goal ring source) — resets each SGT day.
        xtd = _parse_date(profile.get("xp_today_date"))
        base_today = int(profile.get("xp_today") or 0) if xtd == today else 0
        updates.update(xp_today=max(0, base_today + gain), xp_today_date=today_iso)

        # xp_week (the weekly-leaderboard tally) — resets each SGT week (Monday).
        week_start = app_week_start()
        updates.update(xp_week=weekly_tally(profile.get("xp_week"), profile.get("xp_week_start"),
                                            week_start, gain),
                       xp_week_start=week_start.isoformat())

        # coins_earned (lifetime Lumens, monotonic) — only ever increases (never on a
        # forfeit/penalty), drives the home Lumens badge tiers.
        if gain > 0:
            updates["coins_earned"] = int(profile.get("coins_earned") or 0) + gain
    elif last_reset != today:
        # Still reset hearts daily even when xp_delta/hearts_used are both 0.
        updates.update(hearts=5, hearts_reset_date=today_iso)

    return updates
