"""Check-in endpoints — daily multiple-choice "brain icebreaker".

Each day a student is served one easy flashcard from their own bank — the easiest
tier of every topic in the role's scope — rotated with no repeat until the pool is
exhausted (pick_by_day_count). Options are shuffled deterministically per
student/day so the correct answer is not always in the same position. Grading is
fully deterministic (selected option text == correct option text) — no AI marks
the check-in.
"""
import logging
import random as _random

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel

from tools.api.sent import Sent
from tools.api.shared import limiter
from tools.checkin.question_pool import checkin_pool, find_card, question_id
from tools.flashcards.flashcard_sets import label_for
from tools.flashcards.flashcard_store import queue_missed_card
from tools.gamification import streak as streak_engine
from tools.profile.get_profile import get_profile
from tools.profile.update_profile import update_profile
from tools.shared import db
from tools.shared.clock import app_today
from tools.shared.jwt_utils import get_current_user, CurrentUser
from tools.shared.static_pools import pick_by_day_count

logger = logging.getLogger("eyebot.checkin")
router = APIRouter()

# Per-student daily question cache: student_id -> (date_iso, CheckinQuestionResponse)
_question_cache: dict[str, tuple[str, "CheckinQuestionResponse"]] = {}


# ── Check-in models ────────────────────────────────────────────────────────

class CheckinStatusResponse(BaseModel):
    checkin_done_today: bool
    streak: int
    weak_topic: str | None

class CheckinQuestionResponse(BaseModel):
    question: str
    topic: str
    options: list[str]
    question_id: str

class CheckinAnswerRequest(Sent):
    question_id: str
    answer: str          # the selected option's text

class CheckinAnswerResponse(BaseModel):
    correct: bool
    feedback: str
    correct_answer: str


# ── Helpers ────────────────────────────────────────────────────────────────

def _shuffle_options(options: list[str], seed: str) -> list[str]:
    """Deterministic per (student, question, day) option order."""
    opts = list(options)
    _random.Random(seed).shuffle(opts)
    return opts


async def _record_answer(student_id: str, card: dict, correct: bool, once: str) -> None:
    """Put the answer on record, and a question I got wrong in tomorrow's review."""
    try:
        await db.insert_flashcard_attempt(student_id=student_id, card_id=None, topic_tag=card["topic_tag"],
                                          correct=correct, score=0, once=once)
        if not correct:
            await queue_missed_card(student_id, card)
    except Exception:
        logger.exception("check-in answer NOT recorded student=%s topic=%s correct=%s",
                         student_id, card["topic_tag"], correct)


# ── Check-in endpoints ─────────────────────────────────────────────────────

@router.get("/api/checkin/status", response_model=CheckinStatusResponse)
async def checkin_status(current_user: CurrentUser = Depends(get_current_user)):
    student_id = current_user["sub"]
    try:
        profile = await get_profile(student_id)
    except Exception:
        return CheckinStatusResponse(checkin_done_today=False, streak=0, weak_topic=None)

    today = app_today()
    history = list(profile.get("checkin_history") or [])
    # Streak resolved from the durable check-in log (survives weekend rest days and a
    # freeze-bridged weekday; a lapsed streak reads as 0), and healed from history
    # when the stored column never persisted. `done` is true once today is logged.
    resolved = streak_engine.resolve_streak(
        profile.get("streak"), profile.get("streak_freezes"), history, today
    )
    streak = resolved["current"]
    done = resolved["done_today"] or bool(profile.get("checkin_done_today", False))

    try:
        weak = profile.get("weak_topics", []) or []
        weak_topic = weak[0] if weak else None
    except Exception:
        weak_topic = None

    return CheckinStatusResponse(checkin_done_today=done, streak=streak, weak_topic=weak_topic)


@router.get("/api/checkin/question", response_model=CheckinQuestionResponse)
@limiter.limit("10/minute")
async def checkin_question(request: Request, current_user: CurrentUser = Depends(get_current_user)):
    student_id = current_user["sub"]
    today = app_today().isoformat()

    cached = _question_cache.get(student_id)
    if cached and cached[0] == today:
        return cached[1]

    role = "OA"
    try:
        profile = await get_profile(student_id)
        role = (profile.get("role") or "OA").upper()
    except Exception:
        role = "OA"

    pool = checkin_pool(role)
    card = pool[pick_by_day_count(student_id, len(pool), "checkin", today=app_today())]
    qid = question_id(card["stem"])
    options = _shuffle_options(card["options"], f"{student_id}:{qid}:{today}")

    result = CheckinQuestionResponse(
        question=card["stem"],
        topic=label_for(role, card["topic_tag"]),
        options=options,
        question_id=qid,
    )
    _question_cache[student_id] = (today, result)
    return result


@router.post("/api/checkin/answer", response_model=CheckinAnswerResponse)
@limiter.limit("20/minute")
async def checkin_answer(request: Request, body: CheckinAnswerRequest, background: BackgroundTasks,
                         current_user: CurrentUser = Depends(get_current_user)):
    body.refuse_if_not_from(current_user)
    student_id = current_user["sub"]
    card = find_card(body.question_id)
    if card is None:
        raise HTTPException(status_code=400, detail="Unknown question.")

    correct_text = card["options"][card["correct"][0]]
    is_correct = body.answer.strip() == correct_text.strip()

    # Completing the check-in marks it done (keeps the streak alive) regardless of score.
    try:
        # The day's first answer counts towards the topic; trying the others after it does not.
        history = (await get_profile(student_id, strict=True)).get("checkin_history") or []
        today = app_today().isoformat()
        counts = today not in history
        result = {"topic": card["topic_tag"], "score": float(is_correct), "one_answer": True} if counts else {}
        # Two tabs can both be the first by that read. The receipt lets one of them count.
        await update_profile(student_id, checkin_done=True, receipt=f"checkin:{today}", **result)
    except Exception:
        # The page lets them answer again. Saying "done" would lose the streak tomorrow.
        raise HTTPException(status_code=503, detail="Your check-in didn't save. Please try again.")

    if counts:
        background.add_task(_record_answer, student_id, card, is_correct, f"{student_id}:checkin:{today}")
    return CheckinAnswerResponse(
        correct=is_correct,
        feedback=card.get("explanation", ""),
        correct_answer=correct_text,
    )
