"""Async Supabase CRUD for the flashcards table.

Replaces Google Sheets snec_flashcards for all card persistence.
All functions are async — await them in FastAPI routes or asyncio.run() in scripts.

Usage:
    from tools.flashcards.flashcard_store import insert_cards, get_due_cards, update_card_sm2
"""
import uuid
from datetime import timedelta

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


async def get_card_states(student_id: str, card_ids: list[str]) -> dict[str, dict]:
    """card_id -> stored schedule, for this student's cards only."""
    if not card_ids:
        return {}
    client = await _get_client()
    result = (
        await client.table("flashcards")
        .select("card_id, repetitions, easiness, interval_days, last_reviewed, next_due")
        .eq("student_id", student_id)
        .in_("card_id", card_ids)
        .execute()
    )
    return {r["card_id"]: r for r in (result.data or [])}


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
