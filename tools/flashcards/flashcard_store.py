"""Async Supabase CRUD for the flashcards table.

Replaces Google Sheets snec_flashcards for all card persistence.
All functions are async — await them in FastAPI routes or asyncio.run() in scripts.

Usage:
    from tools.flashcards.flashcard_store import insert_cards, get_review_states, update_card_sm2
"""
import uuid
from datetime import timedelta

from tools.flashcards.fsrs import Schedule
from tools.flashcards.sm2 import COURSE_INTERVAL_CAP, course_review, due_date
from tools.shared.clock import app_today
from tools.shared.db import _get_client


async def insert_cards(student_id: str, cards: list[dict]) -> list[dict]:
    """Insert flash cards into Supabase. Returns list of saved cards with card_id.

    Each card dict must have: front, back, topic_tag.
    A new UUID is minted per row unless the card already carries a card_id.
    """
    if not cards:
        return []
    client = await _get_client()
    rows = []
    for c in cards:
        card_id = c.get("card_id") or str(uuid.uuid4())
        rows.append({
            "card_id": card_id,
            "student_id": student_id,
            "topic_tag": c.get("topic_tag", "general"),
            "front": c["front"],
            "back": c["back"],
            "source": c.get("source", "session"),
        })
    await client.table("flashcards").insert(rows).execute()
    return [
        {"card_id": r["card_id"], "front": r["front"], "back": r["back"], "topic_tag": r["topic_tag"]}
        for r in rows
    ]


async def get_served_static_fronts(student_id: str) -> set[str]:
    """Front text of all source='static' cards already issued to this student."""
    client = await _get_client()
    result = (
        await client.table("flashcards")
        .select("front")
        .eq("student_id", student_id)
        .eq("source", "static")
        .execute()
    )
    return {r["front"] for r in (result.data or [])}


async def get_served_static_card_ids(student_id: str) -> dict[str, str]:
    """front -> card_id for this student's static cards.

    Lets a replayed deck reuse the rows it already has instead of inserting a second
    copy per card: duplicates would fork the card's SM-2 schedule and let the review
    deck serve the same stem twice. Newest row wins if a student somehow has two."""
    client = await _get_client()
    result = (
        await client.table("flashcards")
        .select("card_id, front")
        .eq("student_id", student_id)
        .eq("source", "static")
        .execute()
    )
    return {r["front"]: r["card_id"] for r in (result.data or [])}


async def get_due_cards(student_id: str) -> list[dict]:
    """Every card that may be due, longest due first, with its text and its schedule.

    A few may not be due after all: `tools.flashcards.review.review_order` decides. The
    second half of the filter finds cards sent past the course cap before there was one.
    PostgREST answers at most 1,000 rows, so past that the longest due are the ones read.
    """
    client = await _get_client()
    today = app_today()
    capped = today - timedelta(days=COURSE_INTERVAL_CAP - 1)
    result = (
        await client.table("flashcards")
        .select("card_id, front, back, topic_tag, repetitions, easiness, interval_days, last_reviewed, next_due")
        .eq("student_id", student_id)
        .or_(f"next_due.lte.{today},and(interval_days.gt.{COURSE_INTERVAL_CAP},last_reviewed.lt.{capped})")
        .order("next_due")
        .execute()
    )
    return result.data or []


async def update_card_sm2(
    card_id: str,
    interval: int,
    easiness: float,
    reps: int,
    next_due: str,
) -> None:
    """Persist SM-2 review result for a card."""
    client = await _get_client()
    await (
        client.table("flashcards")
        .update({
            "interval_days": interval,
            "easiness": easiness,
            "repetitions": reps,
            "next_due": next_due,
            "last_reviewed": "now()",
        })
        .eq("card_id", card_id)
        .execute()
    )


# ── FSRS (FLASHCARD_SCHEDULER=fsrs) ──────────────────────────────────────────
# `stability` and `difficulty` arrive with migration 020. Until it is applied the
# database refuses any call that names them, so both functions ask once with the
# memory columns and, if the answer is "no such column", once without: scheduling
# then runs on the three SM-2 columns (see `fsrs.schedule`) and no review is lost.
# Any other failure is raised as it is: asking twice would double the wait in an
# outage and hide the error.

_SM2_STATE = "card_id, repetitions, easiness, interval_days, last_reviewed, next_due"
_MEMORY_STATE = _SM2_STATE + ", stability, difficulty"


def _no_memory_columns(exc: Exception) -> bool:
    """PostgREST's two ways of saying a column isn't there: 42703 from Postgres on a
    select, PGRST204 from its schema cache on a write."""
    return getattr(exc, "code", None) in ("42703", "PGRST204")


async def get_card_states(student_id: str, card_ids: list[str], memory: bool = False) -> dict[str, dict]:
    """card_id -> stored schedule, for this student's cards only. `memory` asks for the
    FSRS columns too: only the FSRS scheduler reads them, and before migration 020 asking
    costs a refused read."""
    if not card_ids:
        return {}
    client = await _get_client()

    async def _read(columns: str) -> list[dict]:
        result = await (
            client.table("flashcards")
            .select(columns)
            .eq("student_id", student_id)
            .in_("card_id", card_ids)
            .execute()
        )
        return result.data or []

    if not memory:
        rows = await _read(_SM2_STATE)
    else:
        try:
            rows = await _read(_MEMORY_STATE)
        except Exception as exc:
            if not _no_memory_columns(exc):
                raise
            rows = await _read(_SM2_STATE)
    return {r["card_id"]: r for r in rows}


# ── The forecast's reads ─────────────────────────────────────────────────────
# One PostgREST response carries at most 1,000 rows and a role's bank is larger,
# so the state read pages in a fixed order until a short page. FORECAST_MAX_CARDS
# bounds it: several times the largest bank, so only a runaway table reaches it.

_PAGE = 1000
FORECAST_MAX_CARDS = 5000
_FORECAST_SM2 = "card_id, topic_tag, repetitions, easiness, interval_days, last_reviewed, next_due"
_FORECAST_MEMORY = _FORECAST_SM2 + ", stability, difficulty"


async def get_review_states(student_id: str) -> tuple[list[dict], bool]:
    """Every card this student holds, with its scheduling state and no card text.

    Returns (rows, complete). As in `tools.shared.db._fetch_all`, only a short page
    proves nothing is left: reaching FORECAST_MAX_CARDS without one is complete=False.
    A failure on any page is raised, never returned as a partial read.
    """
    client = await _get_client()

    async def _page(columns: str, start: int) -> list[dict]:
        result = await (
            client.table("flashcards")
            .select(columns)
            .eq("student_id", student_id)
            .order("card_id")
            .range(start, start + _PAGE - 1)
            .execute()
        )
        return result.data or []

    columns, rows = _FORECAST_MEMORY, []
    for start in range(0, FORECAST_MAX_CARDS, _PAGE):
        try:
            page = await _page(columns, start)
        except Exception as exc:
            if columns is _FORECAST_SM2 or not _no_memory_columns(exc):
                raise
            columns = _FORECAST_SM2
            page = await _page(columns, start)
        rows.extend(page)
        if len(page) < _PAGE:
            return rows, True
    return rows, False


async def get_card_fronts(student_id: str, card_ids: list[str]) -> dict[str, str]:
    """card_id -> front text, for this student's cards only."""
    if not card_ids:
        return {}
    client = await _get_client()
    result = await (
        client.table("flashcards")
        .select("card_id, front")
        .eq("student_id", student_id)
        .in_("card_id", card_ids)
        .execute()
    )
    return {r["card_id"]: r["front"] for r in (result.data or [])}


async def update_card_schedule(
    student_id: str,
    card_id: str,
    plan: Schedule,
    next_due: str,
    reviewed_at: str,
) -> None:
    """Persist one FSRS review: the memory state, and the SM-2 columns beside it."""
    client = await _get_client()
    sm2_columns = {
        "interval_days": plan.interval,
        "easiness": plan.easiness,
        "repetitions": plan.repetitions,
        "next_due": next_due,
        "last_reviewed": reviewed_at,
    }

    async def _write(payload: dict) -> None:
        await (
            client.table("flashcards")
            .update(payload)
            .eq("card_id", card_id)
            .eq("student_id", student_id)
            .execute()
        )

    try:
        await _write({**sm2_columns, "stability": plan.stability, "difficulty": plan.difficulty})
    except Exception as exc:
        if not _no_memory_columns(exc):
            raise
        await _write(sm2_columns)


async def queue_missed_card(student_id: str, card: dict) -> None:
    """File a bank card I got wrong outside a round (the check-in) as missed: due tomorrow.

    A card keeps one row for life, so one I already have is planned again, never copied."""
    client = await _get_client()
    result = (
        await client.table("flashcards")
        .select("card_id, repetitions, easiness, interval_days")
        .eq("student_id", student_id)
        .eq("source", "static")
        .eq("front", card["stem"])
        .limit(1)
        .execute()
    )
    if result.data:
        row = result.data[0]
    else:
        saved = await insert_cards(student_id, [{"front": card["stem"], "back": card["explanation"],
                                                 "topic_tag": card["topic_tag"], "source": "static"}])
        row = {"card_id": saved[0]["card_id"], "repetitions": 0, "easiness": 2.5, "interval_days": 0}
    interval, easiness, reps = course_review(2, row["repetitions"], row["easiness"], row["interval_days"])
    await update_card_sm2(row["card_id"], interval, easiness, reps, due_date(interval))
