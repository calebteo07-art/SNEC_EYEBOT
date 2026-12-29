"""SM-2 under the course cap: no card waits longer than 60 days.

SM-2 alone sends a well-known card 150 and then 450 days out, past any assessment it was
learned for. `course_review` is the only way the app plans a card.
"""
import re
from pathlib import Path

import pytest

from tools.flashcards import sm2
from tools.flashcards.sm2 import COURSE_INTERVAL_CAP

_TOOLS = Path(__file__).resolve().parents[2] / "tools"


@pytest.mark.parametrize("quality", range(6))
@pytest.mark.parametrize("reps,easiness,interval", [
    (0, 2.5, 0), (1, 2.6, 1), (2, 2.7, 6), (3, 1.3, 30), (2, 2.5, 22)])
def test_under_the_cap_it_is_sm2_untouched(quality, reps, easiness, interval):
    want = sm2.next_review(quality, reps, easiness, interval)
    assert want[0] < COURSE_INTERVAL_CAP
    assert sm2.course_review(quality, reps, easiness, interval) == want


def test_a_plan_past_the_cap_is_the_cap_and_only_the_interval_is_held():
    plain = sm2.next_review(5, 3, 2.5, 40)
    assert plain[0] == 104
    assert sm2.course_review(5, 3, 2.5, 40) == (60, plain[1], plain[2])


def test_a_miss_is_tomorrow_whatever_the_card_held():
    assert sm2.course_review(2, 9, 3.4, 320)[0] == 1


def test_nothing_in_the_app_plans_a_card_without_the_cap():
    uncapped = re.compile(r"sm2 import[^\n]*\bnext_review\b|\bsm2\.next_review\(")
    assert [p.name for p in _TOOLS.rglob("*.py")
            if p.name != "sm2.py" and uncapped.search(p.read_text(encoding="utf-8"))] == []
