"""Shared test helpers for API endpoint tests."""
from tools.shared.jwt_utils import create_access_token


def auth_headers(role: str = "OA", sub: str = "stud-test") -> dict:
    """Return headers dict that authenticates an httpx AsyncClient request.

    Mints a JWT via the same utility prod uses and passes it in a Cookie header
    (the FastAPI app reads ``eyebot_token`` from cookies).
    """
    token = create_access_token(sub, "student", role)
    return {"Cookie": f"eyebot_token={token}"}


async def new_card_states(_student_id: str, card_ids: list[str]) -> dict[str, dict]:
    """Stands in for `get_card_states`: every card asked for is this student's and new."""
    return {cid: {"card_id": cid, "repetitions": 0, "easiness": 2.5, "interval_days": 0,
                  "last_reviewed": None, "next_due": "2026-01-01"} for cid in card_ids}
