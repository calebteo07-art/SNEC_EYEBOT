"""The default scheduler under the course cap.

SM-2 alone plans a well-known card 150 and then 300-odd days out, past any
assessment the card was learned for. `sm2.course_review` is SM-2 held to the
same 60 days FSRS is held to, and it is the only way the app plans an SM-2 row.
"""
import re
from pathlib import Path

import pytest

from tools.flashcards import fsrs, sm2, term
from tools.flashcards.fsrs import AGAIN, COURSE_INTERVAL_CAP, GOOD

_TOOLS = Path(__file__).resolve().parents[2] / "tools"


class TestCourseReview:
    @pytest.mark.parametrize("quality", range(6))
    @pytest.mark.parametrize("reps,easiness,interval", [
        (0, 2.5, 0), (1, 2.6, 1), (2, 2.7, 6), (3, 1.3, 30), (2, 2.5, 22)])
    def test_under_the_cap_it_is_sm2_untouched(self, quality, reps, easiness, interval):
        want = sm2.next_review(quality, reps, easiness, interval)
        assert want[0] < COURSE_INTERVAL_CAP
        assert sm2.course_review(quality, reps, easiness, interval) == want

    def test_a_right_answer_that_would_plan_past_the_cap_plans_the_cap(self):
        plain = sm2.next_review(5, 3, 2.5, 40)
        assert plain[0] == 104
        assert sm2.course_review(5, 3, 2.5, 40) == (COURSE_INTERVAL_CAP, plain[1], plain[2])

    def test_the_edges_of_the_cap(self):
        # 23 * 2.6 rounds to 60: exactly the cap, and it is SM-2's own number.
        assert sm2.next_review(5, 2, 2.5, 23)[0] == 60 == sm2.course_review(5, 2, 2.5, 23)[0]
        # 24 * 2.6 rounds to 62: the first plan the cap changes.
        assert sm2.next_review(5, 2, 2.5, 24)[0] == 62
        assert sm2.course_review(5, 2, 2.5, 24)[0] == COURSE_INTERVAL_CAP

    def test_only_the_interval_is_held_easiness_and_repetitions_move_as_in_sm2(self):
        row = (0, 2.5, 0)
        for _ in range(12):
            interval, easiness, reps = sm2.course_review(5, *row)
            assert (easiness, reps) == sm2.next_review(5, *row)[1:]
            row = (reps, easiness, interval)
        assert row == (12, pytest.approx(3.7), COURSE_INTERVAL_CAP)

    @pytest.mark.parametrize("stored", [61, 150, 320, 10_000])
    def test_a_row_planned_past_the_cap_before_this_comes_back_to_it(self, stored):
        assert sm2.course_review(5, 4, 2.8, stored)[0] == COURSE_INTERVAL_CAP

    def test_a_miss_is_tomorrow_whatever_the_row_held(self):
        assert sm2.course_review(2, 9, 3.4, 320) == sm2.next_review(2, 9, 3.4, 320)
        assert sm2.course_review(2, 9, 3.4, 320)[0] == 1

    def test_the_cap_is_the_one_fsrs_plans_under(self):
        assert sm2.COURSE_INTERVAL_CAP is fsrs.COURSE_INTERVAL_CAP == 60


class TestEveryWriterPlansUnderTheCap:
    def test_nothing_in_the_app_calls_uncapped_sm2(self):
        # sm2.py defines it and the term tool keeps it as the row to measure against.
        allowed = {_TOOLS / "flashcards" / "sm2.py", _TOOLS / "flashcards" / "term.py"}
        # (fsrs.py has a `next_review` of its own, from phase 1, that no writer calls.)
        uncapped = re.compile(r"flashcards\.sm2 import[^\n]*\bnext_review\b|\bsm2\.next_review\(")
        callers = [str(p.relative_to(_TOOLS)) for p in sorted(_TOOLS.rglob("*.py"))
                   if p not in allowed and uncapped.search(p.read_text(encoding="utf-8"))]
        assert callers == []

    def test_the_two_writers_are_the_ones_found(self):
        callers = {p.relative_to(_TOOLS).as_posix(): len(re.findall(
                       r"\bcourse_review\(", p.read_text(encoding="utf-8")))
                   for p in _TOOLS.rglob("*.py")}
        # sm2.py defines it, the term tool measures it, deck completion writes with it, and so
        # does the store when a check-in miss is filed as a missed card.
        assert {k: n for k, n in callers.items() if n} == {
            "flashcards/sm2.py": 1, "flashcards/term.py": 1, "api/routers/student.py": 1,
            "flashcards/flashcard_store.py": 1}


class TestTheTermToolMeasuresTheAppsOwnStep:
    def test_the_capped_step_is_course_review(self):
        row = {"repetitions": 3, "easiness": 2.5, "interval_days": 40}
        for rating, quality in ((GOOD, 5), (AGAIN, 2)):
            interval, easiness, reps = sm2.course_review(quality, 3, 2.5, 40)
            assert term.sm2_capped_step(row, rating, None) == {
                "interval_days": interval, "easiness": easiness, "repetitions": reps}

    def test_the_report_names_the_capped_row_as_the_default(self):
        names = {step: name for name, step, _, _ in term.SCHEDULERS[:2]}
        assert "default" in names[term.sm2_capped_step]
        assert "default" not in names[term.sm2_step] and "no cap" in names[term.sm2_step]

    def test_the_report_says_which_row_has_no_cap(self):
        assert term.SCHEDULERS[0][1] is term.sm2_step
        assert "Every row but the first stops at 60 days." in term.LEGEND
