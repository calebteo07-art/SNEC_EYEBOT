"""`tools.flashcards.term`: a simulated term of study, the instrument that
measures a scheduler before any student meets it.

The numbers it prints go in the journal, so these tests are about whether the
instrument can be trusted: it reproduces the term already pinned in
test_fsrs_schedule.py, it is repeatable, and each thing it counts means what
its name says.
"""
import inspect
import random
from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from tests.flashcards import test_fsrs_schedule as pinned
from tools.flashcards import forecast, fsrs, term
from tools.flashcards.fsrs import AGAIN, EASY, GOOD

NOW = datetime(2026, 12, 21, 9, 0, tzinfo=timezone.utc)
SMALL = [["a", "b", "c"], ["d", "e"]]  # every card met by day 1


def _never_again(row, rating, now):
    return {"interval_days": 10_000, "easiness": 2.5, "repetitions": 1}


def _every_day(row, rating, now):
    return {"interval_days": 1, "easiness": 2.5, "repetitions": 1}


class TestItIsTheTermAlreadyPinned:
    """Same student, same seed, same draws: the two simulations must agree to
    the review, or one of them is measuring something else."""

    @pytest.mark.parametrize("step, pinned_step", [
        (term.sm2_step, pinned._sm2_step),
        (term.fsrs_step, pinned._fsrs_step),
    ])
    def test_reviews_load_and_recall_match(self, step, pinned_step):
        mine, theirs = term.simulate(step), pinned.Term(pinned_step)
        assert mine.cards == theirs.cards
        assert list(mine.due_per_day) == theirs.due_per_day
        assert mine.reviews == theirs.reviews
        assert mine.known_at_the_end == pytest.approx(theirs.known_at_the_end, abs=1e-12)

    def test_a_term_with_skipped_days_or_ratings_draws_the_same_answers(self):
        # Skips and ratings have their own dice, so turning one on never
        # reshuffles which answers come out right.
        def a_grade_that_rolls(correct, recall, rng):
            rng.random()
            return GOOD if correct else AGAIN

        plain = term.simulate(term.sm2_step, days=60, skip=0.3)
        assert plain == term.simulate(term.sm2_step, days=60, skip=0.3,
                                      rating_of=a_grade_that_rolls)

    def test_what_the_scheduler_is_told_never_reaches_the_true_memory(self):
        # A step that ignores the rating plans the same days, so the truth,
        # and with it every answer, must come out the same.
        plain = term.simulate(_every_day, decks=SMALL, days=40)
        told = term.simulate(_every_day, decks=SMALL, days=40,
                             rating_of=lambda correct, recall, rng: EASY)
        assert plain == replace(told, told_easy=0)


class TestRepeatable:
    def test_the_same_seed_gives_the_same_term(self):
        assert term.simulate(term.fsrs_step, days=60, seed=5) == term.simulate(term.fsrs_step, days=60, seed=5)

    def test_another_seed_gives_another(self):
        assert term.simulate(term.fsrs_step, days=60, seed=5) != term.simulate(term.fsrs_step, days=60, seed=6)


class TestWhatItCounts:
    def test_a_card_never_shown_again_is_never_reviewed_and_is_forgotten(self):
        got = term.simulate(_never_again, decks=SMALL, days=60)
        assert got.cards == 5 and got.reviews == 0
        assert got.recall_at_review == ()
        assert got.under_target[-1] == 5
        assert got.known_at_the_end < 0.9

    def test_a_card_shown_every_day_is_reviewed_every_day(self):
        got = term.simulate(_every_day, decks=SMALL, days=10)
        # a, b, c are due on days 1 to 9, d and e on days 2 to 9.
        assert got.reviews == 3 * 9 + 2 * 8
        assert len(got.recall_at_review) == got.reviews
        assert all(0.0 < recall <= 1.0 for _, recall in got.recall_at_review)

    def test_under_target_is_counted_after_each_days_study(self):
        got = term.simulate(_never_again, decks=SMALL, days=60)
        assert len(got.under_target) == 60
        assert got.under_target[0] == 0  # just studied: nothing has had a day to fade
        assert got.under_target == tuple(sorted(got.under_target))  # nothing ever comes back
        # Asked every day, every card has just been answered when the count is taken.
        # Counted before study, the cards missed yesterday would show.
        assert set(term.simulate(_every_day, decks=SMALL, days=40).under_target) == {0}

    def test_under_target_starts_at_ninety_percent(self):
        # A card right at first sight holds 2.3 days of stability: 91% after two
        # days and 87% after three. One card, never shown again, seed chosen so
        # its first answer is right.
        got = term.simulate(_never_again, decks=[["a"]], days=5, seed=1)
        assert got.true_difficulties == (pytest.approx(fsrs.review(None, GOOD).difficulty),)
        assert got.under_target == (0, 0, 0, 1, 1)

    def test_recall_at_a_review_is_the_true_memorys_not_the_schedulers(self):
        # Asked daily, the row always says "one day, ease 2.5", which the
        # scheduler's own reading would call 90% every time. The truth moves.
        got = term.simulate(_every_day, decks=SMALL, days=30)
        recalls = {round(recall, 6) for _, recall in got.recall_at_review}
        assert len(recalls) > 10
        assert round(fsrs.retrievability(1, fsrs.review(None, GOOD).stability), 6) in recalls

    def test_a_stem_twice_in_one_deck_is_met_once(self):
        got = term.simulate(_every_day, decks=[["a", "a", "b"]], days=10)
        assert got.cards == 2 and len(got.recall_at_review) == got.reviews == 18

    def test_due_cards_under_fsrs_are_met_near_the_target(self):
        got = term.simulate(term.fsrs_step, days=120)
        mean = sum(recall for _, recall in got.recall_at_review) / len(got.recall_at_review)
        assert 0.85 < mean < 0.95

    def test_the_schedulers_difficulty_is_read_off_every_row(self):
        got = term.simulate(term.fsrs_step, days=120)
        assert len(got.difficulties) == got.cards
        assert all(1.0 <= d <= 10.0 for d in got.difficulties)
        assert got.hard_cards == sum(d >= term.HARD_FROM for d in got.difficulties)

    def test_the_schedulers_difficulty_is_not_the_truths(self):
        # Told Again whatever happened, the scheduler's difficulty climbs on
        # every review while a frozen truth holds one of its two values.
        got = term.simulate(term.fsrs_step, decks=SMALL, days=30, truth="frozen",
                            rating_of=lambda correct, recall, rng: AGAIN)
        assert min(got.difficulties) > 9.0 > max(got.true_difficulties)

    def test_an_sm2_rows_difficulty_is_the_conversion_of_its_columns(self):
        got = term.simulate(_every_day, decks=SMALL, days=10)
        assert set(got.difficulties) == {fsrs.state_from_sm2(2.5, 1).difficulty}

    def test_a_reviews_difficulty_is_the_one_the_scheduler_held_before_it(self):
        # Told Again every time, a card stands at 6.41 after its first sight and
        # higher after every review. Its first review must record the 6.41.
        got = term.simulate(term.fsrs_step, decks=SMALL, days=30,
                            rating_of=lambda correct, recall, rng: AGAIN)
        first = fsrs.review(None, AGAIN).difficulty
        assert min(d for d, _ in got.recall_at_review) == pytest.approx(first)


class TestSkippedDays:
    def test_a_student_who_never_studies_meets_no_card(self):
        got = term.simulate(term.fsrs_step, decks=SMALL, days=30, skip=1.0)
        assert got.cards == 0 and got.reviews == 0
        assert got.known_at_the_end == 0.0 and got.difficulties == ()

    def test_skipping_leaves_cards_waiting(self):
        every = term.simulate(term.fsrs_step, days=120)
        some = term.simulate(term.fsrs_step, days=120, skip=0.3)
        assert sum(some.under_target) > sum(every.under_target)
        assert some.study_days < every.study_days == 120

    def test_nothing_is_reviewed_on_a_skipped_day(self):
        got = term.simulate(_every_day, decks=SMALL, days=200, skip=0.5)
        assert 0 < got.study_days < 200
        assert sum(1 for due in got.due_per_day if due) <= got.study_days

    def test_the_decks_are_dealt_on_study_days_so_none_is_lost(self):
        got = term.simulate(_every_day, decks=SMALL, days=200, skip=0.5)
        assert got.cards == 5


class TestTheFrozenTruth:
    """The other reading of a miss: chance, not a sign the card is hard. The
    true difficulty is set by the first answer and never moves."""

    def test_under_it_a_miss_does_not_shorten_the_true_memorys_future(self):
        ratchet = term.simulate(term.fsrs_step, days=180)
        frozen = term.simulate(term.fsrs_step, days=180, truth="frozen")
        # Same scheduler; the truth is kinder, so the student knows more.
        assert frozen.known_at_the_end > ratchet.known_at_the_end

    def test_a_cards_true_difficulty_is_its_first_answers_and_nothing_else(self):
        got = term.simulate(term.fsrs_step, days=180, truth="frozen")
        right, wrong = fsrs.review(None, GOOD).difficulty, fsrs.review(None, AGAIN).difficulty
        assert set(got.true_difficulties) == {right, wrong}
        share = got.true_difficulties.count(right) / got.cards
        assert 0.70 < share < 0.80  # first sight is right 3 times in 4
        moved = term.simulate(term.fsrs_step, days=180)
        assert len(set(moved.true_difficulties)) > 50  # the published model moves it

    def test_a_miss_still_costs_the_true_memory_its_stability(self, monkeypatch):
        # Only the difficulty is frozen. Watch the truth's own reviews (the
        # oracle makes no others): what a lapse leaves must be what the next
        # review of that card starts from.
        real, lapsed, started_from = fsrs.review, set(), set()

        def watched(state, rating, elapsed_days=0):
            after = real(state, rating, elapsed_days)
            if state is not None:
                started_from.add(state.stability)
                if rating == AGAIN and elapsed_days >= 1:
                    assert after.stability < state.stability
                    lapsed.add(after.stability)
            return after

        monkeypatch.setattr(fsrs, "review", watched)
        term.simulate(term.ORACLE, days=120, truth="frozen")
        assert len(lapsed) > 20 and len(lapsed & started_from) > 0.9 * len(lapsed)

    def test_the_oracle_schedules_from_the_truth_and_needs_fewer_reviews(self):
        fsrs_term = term.simulate(term.fsrs_step, days=180, truth="frozen")
        oracle = term.simulate(term.ORACLE, days=180, truth="frozen")
        assert oracle.reviews < fsrs_term.reviews
        assert oracle.longest_interval <= fsrs.COURSE_INTERVAL_CAP

    def test_under_the_models_own_truth_fsrs_is_the_oracle(self):
        assert term.simulate(term.ORACLE) == term.simulate(term.fsrs_step)

    def test_the_oracle_holds_the_true_difficulty(self):
        got = term.simulate(term.ORACLE, days=90, truth="frozen")
        assert got.difficulties == got.true_difficulties

    def test_an_unknown_truth_is_refused(self):
        with pytest.raises(ValueError):
            term.simulate(term.fsrs_step, decks=SMALL, days=5, truth="kind")


class TestRatings:
    def test_every_right_answer_rated_easy_leaves_fewer_hard_cards(self):
        good = term.simulate(term.fsrs_step, days=120)
        easy = term.simulate(term.fsrs_step, days=120,
                             rating_of=lambda correct, recall, rng: EASY if correct else AGAIN)
        assert easy.hard_cards < good.hard_cards

    def test_sm2_reads_any_right_answer_as_the_app_does(self):
        # Deck completion sends quality 5 for right and 2 for wrong, whatever the rating.
        easy = term.simulate(term.sm2_step, decks=SMALL, days=40,
                             rating_of=lambda correct, recall, rng: EASY if correct else AGAIN)
        assert replace(easy, told_easy=0) == term.simulate(term.sm2_step, decks=SMALL, days=40)


class TestTheCappedSm2:
    def test_it_never_plans_past_the_course_cap_and_is_sm2_until_then(self):
        capped, plain = term.simulate(term.sm2_capped_step), term.simulate(term.sm2_step)
        assert capped.longest_interval == fsrs.COURSE_INTERVAL_CAP < plain.longest_interval
        assert capped.due_per_day[:40] == plain.due_per_day[:40]
        assert capped.reviews > plain.reviews


class TestTheGrades:
    def test_a_miss_is_again_whatever_the_grade(self):
        for grade in (term.easy_at_random(1.0), term.easy_when_strong(0.0)):
            assert grade(False, 0.99, random.Random(1)) == AGAIN

    def test_easy_at_random_says_easy_on_its_share_of_right_answers(self):
        rng, grade = random.Random(4), term.easy_at_random(0.3)
        told = [grade(True, 0.5, rng) for _ in range(4000)]
        assert set(told) == {GOOD, EASY}
        assert 0.27 < told.count(EASY) / 4000 < 0.33

    def test_easy_when_strong_says_easy_from_its_line_up(self):
        grade = term.easy_when_strong(0.95)
        assert grade(True, 0.95, None) == EASY and grade(True, 0.9499, None) == GOOD

    def test_the_term_counts_the_times_easy_was_told(self):
        got = term.simulate(_every_day, decks=SMALL, days=10,
                            rating_of=lambda correct, recall, rng: EASY)
        assert got.told_easy == 5 + got.reviews  # every first sight and every review
        assert term.simulate(_every_day, decks=SMALL, days=10).told_easy == 0


def _a_term(**over) -> term.Term:
    base = dict(cards=8, study_days=3, reviews=4, due_per_day=(0, 1, 3), longest_interval=7,
                known_at_the_end=0.5, under_target=(0, 2, 1), difficulties=(2.0, 9.0, 9.5, 5.0),
                true_difficulties=(2.0, 2.0, 2.0, 2.0), told_easy=6,
                recall_at_review=((2.0, 1.0), (9.0, 0.6), (9.5, 0.8), (5.0, 0.4)))
    return term.Term(**{**base, **over})


class TestTheSummary:
    def test_every_number_is_what_its_name_says(self):
        got = term.summarise([_a_term(), _a_term(reviews=8, known_at_the_end=0.7)])
        assert got["reviews"] == 6 and got["spread"] == 2
        assert got["peak"] == 3
        assert got["known"] == pytest.approx(0.6)
        assert got["under_mean"] == pytest.approx(1.0) and got["under_worst"] == 2
        assert got["hard"] == 2
        assert got["at_review"] == pytest.approx(0.7)
        assert got["at_hard"] == pytest.approx(0.7)  # the 9.0 and the 9.5, not the 5.0
        assert got["share"] == pytest.approx(0.5)    # of reviews, not of cards
        assert got["told_easy"] == 6

    def test_a_scheduler_that_keeps_no_difficulty_has_none_reported(self):
        got = term.summarise([_a_term()], keeps_difficulty=False)
        assert got["hard"] is None and got["at_hard"] is None and got["share"] is None
        assert got["at_review"] == pytest.approx(0.7)

    def test_nothing_to_measure_is_none_and_prints_as_a_dash(self):
        empty = term.simulate(term.fsrs_step, decks=SMALL, days=5, skip=1.0)
        got = term.summarise([empty])
        assert got["known"] is None and got["at_review"] is None and got["at_hard"] is None
        row = term._row("nobody", got)
        assert "nan" not in row and row.split()[-1] == "0" and "-" in row.split()

    def test_sm2_is_the_only_kind_reported_without_a_difficulty(self):
        without = [name for name, step, _, keeps in term.SCHEDULERS if not keeps]
        assert without == [name for name, step, _, _ in term.SCHEDULERS
                           if step in (term.sm2_step, term.sm2_capped_step)] and len(without) == 2


class TestTheReport:
    def test_it_prints_every_scheduler_under_both_truths(self, capsys):
        assert term.main(["--days", "30", "--seeds", "11,3"]) == 0
        out = capsys.readouterr().out
        assert "nan" not in out
        model, frozen = out.split("truth: frozen")[0].split("truth: model")[1], out.split("truth: frozen")[1]
        for name, *_ in term.SCHEDULERS:
            assert name in model and name in frozen
        rows = lambda block: [line.split()[-10:] for line in block.splitlines() if line.startswith("  FSRS, Again")]
        assert rows(model) != rows(frozen)

    def test_it_reports_the_term_it_was_asked_for(self):
        got = term.report(30, [11, 3], 0.3)
        assert "30 days" in got and "30% of days skipped" in got and "2 seeds (11, 3)" in got
        terms = [term.simulate(term.sm2_step, days=30, seed=seed, skip=0.3) for seed in (11, 3)]
        assert term._row("SM-2, no cap (as it was)", term.summarise(terms, False)) in got

    @pytest.mark.parametrize("argv", [["--days", "0"], ["--skip", "1.5"], ["--seeds", ""],
                                      ["--seeds", "a,b"]])
    def test_a_term_that_cannot_be_run_is_refused_at_the_door(self, argv, capsys):
        with pytest.raises(SystemExit) as stop:
            term.main(argv)
        assert stop.value.code == 2


# ── A day's budget of reviews ────────────────────────────────────────────────

ELEVEN = [list("abcdefghijk")]


def _asked(log):
    """`_every_day`, writing down each card it reviews and the day."""
    def step(row, rating, now):
        if "card_id" in row:
            log.append(((now - NOW).days, row["card_id"]))
        return {"interval_days": 1, "easiness": 2.5, "repetitions": 1}
    return step


def _row(card_id, interval, reviewed_days_ago):
    reviewed = NOW - timedelta(days=reviewed_days_ago)
    return {"card_id": card_id, "interval_days": interval, "easiness": 2.5, "repetitions": 2,
            "last_reviewed": reviewed.isoformat(),
            "next_due": (reviewed + timedelta(days=interval)).date().isoformat()}


class TestADailyBudget:
    def test_a_budget_of_ten_leaves_the_eleventh_due_card_for_tomorrow(self):
        got = term.simulate(_every_day, decks=ELEVEN, days=3, budget=10)
        assert got.cards == 11  # first sights are the day's deck, not reviews
        assert got.due_per_day == (0, 11, 11)
        assert got.answered_per_day == (0, 10, 10)
        assert got.reviews == 20 == len(got.recall_at_review)

    @pytest.mark.parametrize("order", ["weakest", "oldest"])
    def test_the_card_left_over_is_asked_first_the_next_day(self, order):
        log = []
        term.simulate(_asked(log), decks=ELEVEN, days=3, budget=10, order=order)
        first_day = {stem for day, stem in log if day == 1}
        second_day = [stem for day, stem in log if day == 2]
        assert len(first_day) == 10 and len(second_day) == 10
        assert [second_day[0]] == sorted(set("abcdefghijk") - first_day)

    def test_strongest_first_never_reaches_the_card_left_over(self):
        log = []
        term.simulate(_asked(log), decks=ELEVEN, days=9, budget=10, order="strongest")
        assert len({stem for _, stem in log}) == 10

    def test_no_budget_answers_every_due_card(self):
        got = term.simulate(term.sm2_capped_step, days=60)
        assert got.answered_per_day == got.due_per_day and got.reviews == sum(got.due_per_day)

    def test_a_budget_of_nothing_reviews_nothing_and_the_pile_only_grows(self):
        got = term.simulate(_every_day, decks=SMALL, days=6, budget=0)
        assert got.reviews == 0 and got.answered_per_day == (0,) * 6
        assert got.due_per_day == (0, 3, 5, 5, 5, 5)

    def test_nothing_is_answered_on_a_skipped_day(self):
        got = term.simulate(_every_day, decks=ELEVEN, days=60, skip=0.5, budget=10)
        assert all(a <= d for a, d in zip(got.answered_per_day, got.due_per_day))
        assert 0 in got.answered_per_day[2:] and max(got.answered_per_day) == 10

    def test_the_round_is_the_head_of_the_review_mixes_own_order(self, monkeypatch):
        calls, log = [], []

        def spy(rows, now, today):
            rows = list(rows)
            for row in rows:  # each is a `flashcards` row, due the day its plan says
                planned = datetime.fromisoformat(row["last_reviewed"]) + timedelta(days=row["interval_days"])
                assert row["next_due"] == planned.date().isoformat() and row["card_id"]
            calls.append((now, today, forecast.review_order(rows, now, today)))
            return calls[-1][2]

        monkeypatch.setattr(term, "review_order", spy)

        def step(row, rating, now):
            if "card_id" in row:
                log.append(((now - NOW).days, row["card_id"]))
            return term.fsrs_step(row, rating, now)

        got = term.simulate(step, days=30, budget=3)
        assert max(got.due_per_day) > 20  # a real pile, so the head is a choice
        assert len(calls) == 30
        for day, (now, today, order) in enumerate(calls):
            assert now == NOW + timedelta(days=day) and today == now.date()
            assert [stem for d, stem in log if d == day] == order[:3]
            assert got.due_per_day[day] == len(order)

    def test_a_budget_below_nothing_or_an_order_nobody_knows_is_refused(self):
        with pytest.raises(ValueError, match="budget"):
            term.simulate(_every_day, decks=SMALL, days=3, budget=-1)
        with pytest.raises(ValueError, match="order"):  # budget or none: a typo is never ignored
            term.simulate(_every_day, decks=SMALL, days=3, order="alphabetical")
        with pytest.raises(ValueError, match="order"):
            term.waiting({}, NOW, "alphabetical")

    def test_a_round_is_the_review_mixes_own_ten(self):
        from tools.api.routers import student
        assert inspect.signature(student.flashcards_generate).parameters["n"].default == term.ROUND

    def test_more_rounds_a_day_leave_more_known(self):
        one, three = (term.simulate(term.sm2_capped_step, days=60, budget=term.ROUND * rounds)
                      for rounds in (1, 3))
        assert one.reviews < three.reviews
        assert one.known_at_the_end < three.known_at_the_end
        assert one.due_per_day[-1] > three.due_per_day[-1]


class TestTheOrders:
    # Slipped 8 days into a 2-day plan, 40 into a 30-day one, and due today.
    ROWS = {"weak": _row("weak", 2, 8), "old": _row("old", 30, 40), "today": _row("today", 5, 5),
            "not yet": _row("not yet", 30, 3)}

    def test_weakest_is_the_review_mix(self):
        assert term.waiting(self.ROWS, NOW, "weakest") == ["weak", "old", "today"]
        assert term.waiting(self.ROWS, NOW, "weakest") == forecast.review_order(
            self.ROWS.values(), NOW, NOW.date())

    def test_oldest_goes_by_the_date_a_card_fell_due(self):
        assert term.waiting(self.ROWS, NOW, "oldest") == ["old", "weak", "today"]

    def test_oldest_breaks_a_tie_by_the_order_the_cards_were_met(self):
        rows = {"z": _row("z", 2, 8), "a": _row("a", 2, 8)}
        assert term.waiting(rows, NOW, "oldest") == ["z", "a"]

    def test_strongest_is_the_card_the_scheduler_thinks_is_best_held(self):
        assert term.waiting(self.ROWS, NOW, "strongest") == ["today", "old", "weak"]

    def test_every_order_serves_the_same_cards(self):
        for order in term.ORDERS:
            assert sorted(term.waiting(self.ROWS, NOW, order)) == ["old", "today", "weak"]

    def test_weakest_is_the_default(self):
        assert term.ORDERS[0] == "weakest"
        assert term.waiting(self.ROWS, NOW) == term.waiting(self.ROWS, NOW, "weakest")


class TestTheRoundReport:
    def test_it_prints_every_budget_in_every_order_under_both_truths(self, capsys):
        assert term.main(["--days", "20", "--seeds", "11,3", "--rounds", "1,2"]) == 0
        out = capsys.readouterr().out
        assert "nan" not in out and "FSRS" not in out  # the rounds table, not the schedulers
        model, frozen = out.split("truth: frozen")[0].split("truth: model")[1], out.split("truth: frozen")[1]
        for block in (model, frozen):
            lines = [line.split() for line in block.splitlines() if line.startswith("  ")]
            assert [line[:2] for line in lines[1:]] == [
                [str(rounds), order] for rounds in (1, 2) for order in term.ORDERS] + [["every", "due"]]

    def test_each_row_is_the_default_scheduler_under_that_budget(self):
        got = term.round_report(20, [11, 3], 0.0, [2])
        terms = [term.simulate(term.sm2_capped_step, days=20, seed=seed, budget=2 * term.ROUND,
                               order="oldest") for seed in (11, 3)]
        assert term._round_row("2 oldest", terms) in got
        every = [term.simulate(term.sm2_capped_step, days=20, seed=seed) for seed in (11, 3)]
        assert term._round_row("every due card", every) in got

    def test_every_row_is_the_apps_default_step(self, monkeypatch):
        steps = []
        real = term.simulate
        monkeypatch.setattr(term, "simulate", lambda step, **kw: steps.append(step) or real(step, **kw))
        term.round_report(5, [1], 0.0, [1])
        assert len(steps) == 2 * (len(term.ORDERS) + 1) and set(steps) == {term.sm2_capped_step}

    def test_left_is_what_still_waits_after_the_last_days_study(self):
        got = _a_term(due_per_day=(0, 4, 9), answered_per_day=(0, 3, 3))
        assert term._round_row("x", [got]).split()[-1] == "6"

    @pytest.mark.parametrize("rounds", ["0", "1,a", "", "-2"])
    def test_rounds_that_cannot_be_played_are_refused_at_the_door(self, rounds, capsys):
        with pytest.raises(SystemExit) as stop:
            term.main(["--rounds", rounds])
        assert stop.value.code == 2


# ── Pacing: the day's new deck held back while a pile waits ──────────────────

PACED = [list("abcdefghijk"), ["l"], ["m"]]


def _once(row, rating, now):
    """Due the day after it is met, then never again."""
    return {"interval_days": 1 if "card_id" not in row else 10_000, "easiness": 2.5, "repetitions": 1}


class TestHoldingTheNewDeck:
    def test_a_pile_over_the_line_holds_the_new_deck_for_a_day(self):
        # Day 1: eleven wait, ten are answered, one is left, so "l" stays in
        # the box. Day 2: the one is answered and "l" is dealt.
        every_day = term.simulate(_once, decks=PACED, days=2, budget=10)
        held = term.simulate(_once, decks=PACED, days=2, budget=10, hold_over=0)
        assert (every_day.cards, every_day.held_days, every_day.decks_dealt) == (12, 0, 2)
        assert (held.cards, held.held_days, held.decks_dealt) == (11, 1, 1)
        after = term.simulate(_once, decks=PACED, days=3, budget=10, hold_over=0)
        assert (after.cards, after.held_days, after.decks_dealt) == (12, 1, 2)

    def test_a_pile_at_the_line_holds_nothing(self):
        got = term.simulate(_once, decks=PACED, days=2, budget=10, hold_over=1)
        assert (got.cards, got.held_days) == (12, 0)

    def test_the_line_is_read_after_the_days_reviews(self):
        # Eleven wait on the morning of day 1, over a line of ten; ten answered
        # leave one, under it.
        got = term.simulate(_once, decks=PACED, days=2, budget=10, hold_over=10)
        assert (got.cards, got.held_days) == (12, 0)

    def test_a_held_deck_is_the_next_one_dealt_and_none_is_lost(self):
        got = term.simulate(_once, decks=PACED, days=4, budget=10, hold_over=0)
        assert (got.cards, got.decks_dealt, got.held_days) == (13, 3, 1)

    def test_a_pile_that_never_clears_holds_the_deck_for_good(self):
        got = term.simulate(_every_day, decks=SMALL, days=6, budget=0, hold_over=0)
        assert (got.cards, got.decks_dealt, got.held_days) == (3, 1, 5)
        assert got.study_days == 6  # a day of reviews alone is still a study day

    def test_nothing_is_held_once_the_bank_is_dealt(self):
        got = term.simulate(_every_day, decks=ELEVEN, days=6, budget=10, hold_over=0)
        assert got.due_per_day[-1] == 11 and (got.decks_dealt, got.held_days) == (1, 0)

    def test_every_study_day_either_deals_or_holds_while_the_bank_lasts(self):
        got = term.simulate(term.sm2_capped_step, days=60, budget=term.ROUND, hold_over=10, skip=0.3)
        assert 0 < got.held_days < got.study_days < 60
        assert got.decks_dealt + got.held_days == got.study_days

    def test_no_line_is_the_term_it_always_was(self):
        plain = term.simulate(term.sm2_capped_step, days=40, budget=term.ROUND)
        assert (plain.held_days, plain.decks_dealt) == (0, 40)
        # A line no pile reaches changes nothing.
        assert plain == term.simulate(term.sm2_capped_step, days=40, budget=term.ROUND, hold_over=10_000)

    def test_a_student_who_answers_every_due_card_has_no_pile_to_hold_for(self):
        assert (term.simulate(term.sm2_capped_step, days=40, hold_over=0)
                == term.simulate(term.sm2_capped_step, days=40))

    def test_a_held_deck_costs_no_draw(self):
        # The cards a line never touches get the same answers with it or without.
        held = term.simulate(_once, decks=PACED, days=2, budget=10, hold_over=0)
        plain = term.simulate(_once, decks=PACED[:1], days=2, budget=10)
        assert held.recall_at_review == plain.recall_at_review
        assert held.true_difficulties == plain.true_difficulties

    def test_a_line_below_nothing_is_refused(self):
        with pytest.raises(ValueError, match="hold_over"):
            term.simulate(_every_day, decks=SMALL, days=3, budget=10, hold_over=-1)


class TestTheRoundPlayedInstead:
    def test_on_a_held_day_the_decks_time_goes_to_more_reviews(self):
        got = term.simulate(_once, decks=PACED, days=3, budget=10, hold_over=0, held_round=10)
        assert got.answered_per_day == (0, 11, 0)
        assert got.held_days == 1  # the line was read before the extra round
        assert (got.cards, got.reviews) == (12, 11)

    def test_it_is_no_more_than_a_round(self):
        got = term.simulate(_every_day, decks=[list("abcdefghijklmnopqrstuvwxy"), ["z"]], days=2,
                            budget=10, hold_over=0, held_round=10)
        assert got.due_per_day == (0, 25) and got.answered_per_day == (0, 20)

    def test_a_day_that_deals_its_deck_gets_no_extra_reviews(self):
        got = term.simulate(_every_day, decks=PACED, days=3, budget=10, hold_over=5, held_round=10)
        assert got.held_days == 0 and got.answered_per_day == (0, 10, 10)

    def test_no_extra_round_once_the_bank_is_dealt(self):
        got = term.simulate(_every_day, decks=ELEVEN, days=3, budget=10, hold_over=0, held_round=10)
        assert got.answered_per_day == (0, 10, 10)

    def test_a_round_instead_of_nothing_is_refused(self):
        with pytest.raises(ValueError, match="held_round"):  # no line, so no deck is ever held
            term.simulate(_every_day, decks=SMALL, days=3, budget=10, held_round=10)
        with pytest.raises(ValueError, match="held_round"):
            term.simulate(_every_day, decks=SMALL, days=3, budget=10, hold_over=0, held_round=-1)


class TestKnownOfTheBank:
    def test_the_bank_is_every_card_there_is_to_meet_counted_once(self):
        got = term.simulate(_every_day, decks=[["a", "b"], ["b", "c"], ["d"]], days=1)
        assert (got.cards, got.bank) == (2, 4)
        assert term.simulate(term.sm2_capped_step, days=1).bank == len(
            {stem for deck in term.oa_decks() for stem in deck})

    def test_a_card_never_met_counts_as_not_known(self):
        got = _a_term(cards=8, bank=32, known_at_the_end=0.8)
        assert got.known_of_bank == pytest.approx(0.2)

    def test_with_the_whole_bank_met_it_is_known_at_the_end(self):
        got = term.simulate(term.sm2_capped_step, decks=SMALL, days=9)
        assert got.cards == got.bank == 5
        assert got.known_of_bank == pytest.approx(got.known_at_the_end)

    def test_an_empty_bank_knows_nothing(self):
        assert term.simulate(term.sm2_capped_step, decks=[], days=3).known_of_bank == 0.0

    def test_meeting_fewer_cards_does_not_look_better_for_it(self):
        # Three of five met: the share of the bank owns up to the two never seen.
        got = term.simulate(_every_day, decks=SMALL, days=2, budget=0, hold_over=0)
        assert got.cards == 3 and got.known_at_the_end > 0.5
        assert got.known_of_bank == pytest.approx(got.known_at_the_end * 3 / 5)


class TestThePacingReport:
    ARGV = ["--days", "20", "--seeds", "11,3", "--rounds", "1,2", "--hold", "0,20"]

    def test_it_prints_every_rule_at_every_budget_under_both_truths(self, capsys):
        assert term.main(self.ARGV) == 0
        out = capsys.readouterr().out
        assert "nan" not in out and "FSRS" not in out and "strongest" not in out
        model, frozen = out.split("truth: frozen")[0].split("truth: model")[1], out.split("truth: frozen")[1]
        names = [f"{rounds}, {rule}" for rounds in (1, 2) for rule in (
            "a deck every day", "held over 0", "held over 0, a round instead",
            "held over 20", "held over 20, a round instead")]
        for block in (model, frozen):
            lines = [line for line in block.splitlines() if line.startswith("  ")][1:]
            assert [line[2:term._PACE_NAME + 2].strip() for line in lines] == names

    def test_each_row_is_the_default_scheduler_under_that_rule(self):
        got = term.pacing_report(20, [11, 3], 0.0, [2], [5])
        run = lambda **rule: [term.simulate(term.sm2_capped_step, days=20, seed=seed,
                                            budget=2 * term.ROUND, **rule) for seed in (11, 3)]
        assert term._pace_row("2, a deck every day", run()) in got
        assert term._pace_row("2, held over 5", run(hold_over=5)) in got
        assert term._pace_row("2, held over 5, a round instead",
                              run(hold_over=5, held_round=term.ROUND)) in got

    def test_every_row_is_the_apps_step_in_the_apps_order(self, monkeypatch):
        seen = []
        real = term.simulate
        monkeypatch.setattr(term, "simulate",
                            lambda step, **kw: seen.append((step, kw.get("order", "weakest"))) or real(step, **kw))
        term.pacing_report(5, [1], 0.0, [1], [0])
        assert len(seen) == 2 * 3 and set(seen) == {(term.sm2_capped_step, "weakest")}

    def test_every_number_in_a_row_is_what_its_name_says(self):
        a = _a_term(cards=8, bank=16, reviews=4, held_days=2, known_at_the_end=0.5,
                    due_per_day=(0, 4, 9), answered_per_day=(0, 3, 3))
        b = _a_term(cards=4, bank=16, reviews=8, held_days=4, known_at_the_end=1.0,
                    due_per_day=(0, 2, 5), answered_per_day=(0, 2, 5))
        # met, held, answers (reviews and first sights), known, of bank, most, left
        assert term._pace_row("x", [a, b]).split()[1:] == ["6", "3", "12", "75.0%", "25.0%", "7", "3"]

    def test_a_row_for_nobody_has_no_nan(self):
        row = term._pace_row("x", [_a_term(cards=0, bank=0, reviews=0, known_at_the_end=0.0,
                                           due_per_day=(), answered_per_day=())])
        assert "nan" not in row and "-" in row.split()

    @pytest.mark.parametrize("argv", [["--hold", "0"], ["--rounds", "1", "--hold", "-1"],
                                      ["--rounds", "1", "--hold", "a"], ["--rounds", "1", "--hold", ""]])
    def test_a_line_that_cannot_be_held_is_refused_at_the_door(self, argv, capsys):
        with pytest.raises(SystemExit) as stop:
            term.main(argv)
        assert stop.value.code == 2
