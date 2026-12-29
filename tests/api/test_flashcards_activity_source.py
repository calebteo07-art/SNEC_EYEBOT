"""A completed deck is ONE completion, however many topics it covers.

flashcards_complete calls update_profile once per topic in the deck. The XP award is
guarded with i == 0 so a deck pays once; the activity source needs the same guard, or a
three-topic deck counts as three deck completions and a "clear 3 decks" quest is cleared
by finishing one.
"""
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from tests.api.conftest import new_card_states
from tools.api.server import app
from tools.shared.jwt_utils import create_access_token

client = TestClient(app)


def test_a_multi_topic_deck_records_exactly_one_flashcard_completion():
    body = {"results": [
        {"card_id": "c1", "correct": True, "topic_tag": "gonioscopy"},
        {"card_id": "c2", "correct": True, "topic_tag": "visual fields"},
        {"card_id": "c3", "correct": False, "topic_tag": "tonometry"},
    ]}
    # update_card_sm2 and db.insert_flashcard_attempt are real DB writes the handler
    # fires for every result carrying a card_id / topic_tag -- mocked so this test never
    # touches the (production) database, matching the pattern in test_flashcards_complete.py.
    with patch("tools.api.routers.student.update_profile", AsyncMock(return_value=None)) as upd, \
         patch("tools.api.routers.student.get_profile", AsyncMock(return_value={"xp": 0})), \
         patch("tools.api.routers.student.get_card_states", new_card_states), \
         patch("tools.api.routers.student.update_card_sm2", AsyncMock()), \
         patch("tools.api.routers.student.db.insert_flashcard_attempt", AsyncMock()):
        resp = client.post(
            "/api/flashcards/complete", json=body,
            cookies={"eyebot_token": create_access_token("ann", "student", "OA")},
        )
    assert resp.status_code == 200
    # Non-empty proves the request actually reached the handler -- a 422 on a bad payload
    # would leave call_args_list empty and the assertion below would pass vacuously.
    assert upd.call_args_list
    sourced = [c for c in upd.call_args_list if c.kwargs.get("source") == "flashcards"]
    assert len(sourced) == 1


def _post(body, states=new_card_states):
    with patch("tools.api.routers.student.update_profile", AsyncMock(return_value=None)) as upd, \
         patch("tools.api.routers.student.get_profile", AsyncMock(return_value={"xp": 0})), \
         patch("tools.api.routers.student.get_card_states", states), \
         patch("tools.api.routers.student.update_card_sm2", AsyncMock()), \
         patch("tools.api.routers.student.db.insert_flashcard_attempt", AsyncMock()):
        resp = client.post("/api/flashcards/complete", json=body,
                           cookies={"eyebot_token": create_access_token("ann", "student", "OA")})
    assert resp.status_code == 200
    return [c.kwargs for c in upd.call_args_list]


def test_a_deck_finished_below_the_pass_mark_is_still_one_session():
    calls = _post({"xp_delta": 5, "results": [
        {"card_id": f"c{i}", "correct": i < 3, "topic_tag": "tonometry" if i % 2 else "gonioscopy"}
        for i in range(10)]})
    assert calls[0].get("source") is None, "not cleared"
    assert [bool(c.get("finished")) for c in calls] == [True, False], "one deck, one session"


def test_drilling_the_cards_just_missed_is_not_another_session():
    from datetime import datetime, timezone

    async def _answered_today(_sid, ids):
        rows = await new_card_states(_sid, ids)
        return {k: {**v, "last_reviewed": datetime.now(timezone.utc).isoformat()} for k, v in rows.items()}

    calls = _post({"xp_delta": 5, "results": [
        {"card_id": "c1", "correct": True, "topic_tag": "tonometry"}]}, _answered_today)
    assert not any(c.get("finished") or c.get("source") for c in calls)
