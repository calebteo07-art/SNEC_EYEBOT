"""What a student is about to forget: the forecast over their reviewed cards.

Each card's memory is read the way `fsrs.schedule` reads it (stored state while
it is current, else the SM-2 columns), so the forecast and the scheduler never
disagree about a card. A card slips on the day its chance of recall reaches the
scheduler's 90% target, which for FSRS is `stability` days after its review.
"""
from datetime import date, datetime, timedelta, timezone

import pytest

from tools.flashcards import fsrs
from tools.flashcards.forecast import HORIZON_DAYS, forecast, review_order, slipped

NOW = datetime(2026, 12, 21, 8, 0, tzinfo=timezone.utc)


def _row(card_id, days_ago, stability, topic="pharmacology", difficulty=5.0, interval=None):
    """A row `fsrs.schedule` would have written `days_ago` days back."""
    interval = fsrs.interval_for(stability) if interval is None else interval
    return {
        "card_id": card_id, "topic_tag": topic,
        "interval_days": interval, "repetitions": 2,
        "easiness": fsrs._sm2_easiness(difficulty, interval),
        "stability": stability, "difficulty": difficulty,
        "last_reviewed": (NOW - timedelta(days=days_ago)).isoformat(),
    }


def _sm2_row(card_id, days_ago, interval, easiness=2.5, topic="pharmacology"):
    return {
        "card_id": card_id, "topic_tag": topic, "interval_days": interval,
        "repetitions": 2, "easiness": easiness,
        "last_reviewed": (NOW - timedelta(days=days_ago)).isoformat(),
    }


class TestMemoryOf:
    def test_a_current_stored_state_is_used_as_it_is(self):
        assert fsrs.memory_of(_row("a", 1, 12.5, difficulty=6.2)) == fsrs.MemoryState(12.5, 6.2)

    def test_a_row_without_memory_columns_is_converted_from_sm2(self):
        assert fsrs.memory_of(_sm2_row("a", 1, 6, 2.3)) == fsrs.state_from_sm2(2.3, 6)

    def test_a_state_sm2_has_since_overwritten_is_not_trusted(self):
        row = {**_row("a", 1, 46.0), "interval_days": 1, "easiness": 2.5}  # an SM-2 lapse
        assert fsrs.memory_of(row) == fsrs.state_from_sm2(2.5, 1)

    @pytest.mark.parametrize("interval", [61, 147, 456, fsrs.MAXIMUM_INTERVAL])
    def test_an_sm2_row_planned_past_the_course_cap_is_read_as_the_cap_writes_it(self, interval):
        # Until the cap went in SM-2 sent a card out 147 and then 456 days. No write
        # brings such a row back, so it is read as `sm2.course_review` plans it now.
        capped = fsrs.state_from_sm2(2.3, fsrs.COURSE_INTERVAL_CAP)
        assert fsrs.memory_of(_sm2_row("a", 1, interval, 2.3)) == capped
        assert capped.stability == pytest.approx(fsrs.COURSE_INTERVAL_CAP)

    @pytest.mark.parametrize("interval", [1, 59, 60])
    def test_an_sm2_row_inside_the_cap_is_read_as_it_was(self, interval):
        assert fsrs.memory_of(_sm2_row("a", 1, interval, 2.3)) == fsrs.state_from_sm2(2.3, interval)

    def test_the_cap_holds_no_stored_state(self):
        # A fitted memory is not a plan: stability 400 is 400 whatever interval is beside it.
        for interval in (60, 147):
            assert fsrs.memory_of(_row("a", 1, 400.0, interval=interval)).stability == 400.0

    def test_a_stale_state_beside_an_old_long_interval_is_read_at_the_cap(self):
        row = {**_row("a", 1, 400.0), "interval_days": 147, "easiness": 2.5}  # SM-2 wrote last
        assert fsrs.memory_of(row) == fsrs.state_from_sm2(2.5, fsrs.COURSE_INTERVAL_CAP)

    @pytest.mark.parametrize("row", [
        {}, {"interval_days": 0}, {"interval_days": None, "stability": 4.0, "difficulty": 5.0},
        {"interval_days": "soon"},
    ])
    def test_a_card_never_reviewed_has_no_memory(self, row):
        assert fsrs.memory_of(row) is None

    def test_it_is_the_state_schedule_reviews(self):
        for row in (_row("a", 3, 12.5), _sm2_row("b", 3, 6, 2.1), _sm2_row("c", 3, 147, 2.1)):
            state, elapsed = fsrs.memory_of(row), 3
            plan = fsrs.schedule(row, fsrs.GOOD, NOW)
            assert (plan.stability, plan.difficulty) == fsrs.review(state, fsrs.GOOD, elapsed)

    def test_schedule_still_counts_whole_days_while_the_forecast_counts_part_days(self):
        row = {**_row("a", 0, 12.5), "last_reviewed": (NOW - timedelta(hours=36)).isoformat()}
        plan = fsrs.schedule(row, fsrs.GOOD, NOW)
        assert (plan.stability, plan.difficulty) == fsrs.review(fsrs.memory_of(row), fsrs.GOOD, 1)
        assert plan.stability != fsrs.review(fsrs.memory_of(row), fsrs.GOOD, 1.5).stability

    def test_which_cards_carry_a_fitted_memory(self):
        assert fsrs.memory_is_stored(_row("a", 1, 12.5)) is True
        assert fsrs.memory_is_stored(_sm2_row("a", 1, 6)) is False
        assert fsrs.memory_is_stored({**_row("a", 1, 46.0), "interval_days": 1, "easiness": 2.5}) is False
        assert fsrs.memory_is_stored({}) is False


class TestDaysSince:
    def test_it_counts_part_days(self):
        stamp = (NOW - timedelta(hours=36)).isoformat()
        assert fsrs.days_since(stamp, NOW) == pytest.approx(1.5)

    def test_a_stamp_from_the_future_is_no_time_at_all(self):
        assert fsrs.days_since((NOW + timedelta(hours=5)).isoformat(), NOW) == 0

    def test_a_naive_stamp_is_utc_and_z_is_read(self):
        assert fsrs.days_since("2026-12-20T08:00:00", NOW) == 1
        assert fsrs.days_since("2026-12-20T08:00:00Z", NOW) == 1

    @pytest.mark.parametrize("stamp", [None, "", "now()", 12])
    def test_an_unreadable_stamp_is_none(self, stamp):
        assert fsrs.days_since(stamp, NOW) is None


class TestOneCard:
    def test_reviewed_this_minute_it_is_fully_remembered(self):
        got = forecast([_row("a", 0, 10.0)], NOW)
        assert got["reviewed"] == 1 and got["recall_now"] == 1.0 and got["slipping"] == 0
        assert got["estimated"] == 0
        assert got["next"] == [
            {"card_id": "a", "topic_tag": "pharmacology", "recall_now": 1.0, "slips_in_days": 10.0}]

    def test_it_slips_on_the_day_stability_runs_out(self):
        before = forecast([_row("a", 9.5, 10.0)], NOW)
        on_the_day = forecast([_row("a", 10, 10.0)], NOW)
        assert before["slipping"] == 0 and before["recall_now"] > 0.9
        assert on_the_day["slipping"] == 1 and on_the_day["recall_now"] == pytest.approx(0.9, abs=1e-4)
        assert on_the_day["next"][0]["slips_in_days"] == 0

    def test_recall_is_the_forgetting_curve(self):
        got = forecast([_row("a", 25, 10.0)], NOW)
        assert got["recall_now"] == pytest.approx(fsrs.retrievability(25, 10.0), abs=1e-4)
        assert got["next"][0]["slips_in_days"] == -15.0

    def test_an_sm2_card_is_at_ninety_percent_on_its_due_day(self):
        got = forecast([_sm2_row("a", 6, 6)], NOW)
        assert got["recall_now"] == pytest.approx(0.9, abs=1e-4)
        late = forecast([_sm2_row("a", 12, 6)], NOW)
        stability = fsrs.state_from_sm2(2.5, 6).stability
        assert late["recall_now"] == pytest.approx(fsrs.retrievability(12, stability), abs=1e-4)
        assert late["slipping"] == 1

    def test_a_card_missed_today_is_not_slipping_before_it_can_come_back(self):
        # A miss leaves well under a day of stability, but the card is planned for
        # tomorrow: it counts as slipping from the day it can be reviewed, not before.
        plan = fsrs.schedule({}, fsrs.AGAIN, NOW - timedelta(hours=6))
        assert plan.stability < 1 and plan.interval == 1
        row = {"card_id": "a", "topic_tag": "pharmacology", "interval_days": plan.interval,
               "easiness": plan.easiness, "repetitions": 0, "stability": plan.stability,
               "difficulty": plan.difficulty,
               "last_reviewed": (NOW - timedelta(hours=6)).isoformat()}
        same_day = forecast([row], NOW)
        assert same_day["slipping"] == 0 and same_day["next"][0]["slips_in_days"] == 0.75
        assert same_day["recall_now"] == pytest.approx(fsrs.retrievability(0.25, plan.stability), abs=1e-4)
        assert same_day["days"][1]["slipping"] == 1
        assert forecast([row], NOW + timedelta(hours=18))["slipping"] == 1

    def test_an_sm2_card_planned_before_the_cap_slips_when_the_cap_would_have_had_it_back(self):
        # Interval 147: by its own date it is due in 86 days, after the term.
        day_before = forecast([_sm2_row("a", 59, 147)], NOW)
        assert day_before["slipping"] == 0 and day_before["next"][0]["slips_in_days"] == 1.0
        assert day_before["days"][1]["slipping"] == 1
        on_the_day = forecast([_sm2_row("a", 60, 147)], NOW)
        assert on_the_day["slipping"] == 1
        assert on_the_day["recall_now"] == pytest.approx(0.9, abs=1e-4)
        late = forecast([_sm2_row("a", 61, 147)], NOW)
        assert late["slipping"] == 1 and late["estimated"] == 1
        # It reads exactly as a row the cap wrote: the same card, planned at 60.
        assert late["recall_now"] == forecast([_sm2_row("a", 61, 60)], NOW)["recall_now"]

    def test_the_interval_cap_does_not_make_a_strong_card_look_weak(self):
        # Stability 400 is planned at the 60-day cap; on that day it is still well held.
        got = forecast([_row("a", 60, 400.0, interval=fsrs.COURSE_INTERVAL_CAP)], NOW)
        assert got["slipping"] == 0 and got["recall_now"] > 0.97


class TestWhatIsLeftOut:
    def test_cards_never_reviewed_or_unreadable_are_not_counted(self):
        rows = [
            _row("ok", 1, 5.0),
            {"card_id": "new", "topic_tag": "pharmacology", "interval_days": 0, "last_reviewed": None},
            {**_row("nostamp", 1, 5.0), "last_reviewed": None},
            {**_row("badstamp", 1, 5.0), "last_reviewed": "now()"},
            {**_row("noid", 1, 5.0), "card_id": None},
            "not a row", None,
        ]
        got = forecast(rows, NOW)
        assert got["reviewed"] == 1 and [c["card_id"] for c in got["next"]] == ["ok"]

    def test_nothing_reviewed_is_an_empty_forecast_not_a_perfect_one(self):
        assert forecast([], NOW) == {
            "reviewed": 0, "estimated": 0, "recall_now": None, "slipping": 0,
            "days": [], "topics": [], "next": []}

    def test_a_card_without_a_topic_is_general(self):
        got = forecast([{**_row("a", 1, 5.0), "topic_tag": None}], NOW)
        assert got["topics"][0]["topic_tag"] == "general"

    def test_topic_tags_of_any_type_are_read_as_text(self):
        rows = [{**_row("a", 1, 5.0), "topic_tag": 5}, {**_row("b", 2, 5.0), "topic_tag": ["x"]},
                _row("c", 3, 5.0)]
        got = forecast(rows, NOW)
        assert sorted(t["topic_tag"] for t in got["topics"]) == ["5", "['x']", "pharmacology"]

    def test_cards_read_from_sm2_columns_are_counted_as_estimates(self):
        rows = [_row("a", 1, 5.0), _sm2_row("b", 1, 6), _sm2_row("c", 2, 6)]
        got = forecast(rows, NOW)
        assert got["reviewed"] == 3 and got["estimated"] == 2


class TestTheWeekAhead:
    ROWS = [_row(f"c{i}", i, 2.0 + i) for i in range(12)]

    def test_today_then_one_entry_per_day(self):
        got = forecast(self.ROWS, NOW)
        assert [d["day"] for d in got["days"]] == list(range(HORIZON_DAYS + 1))
        assert HORIZON_DAYS == 7
        assert got["days"][0] == {"day": 0, "recall": got["recall_now"], "slipping": got["slipping"]}

    def test_left_alone_recall_only_falls_and_slipping_only_grows(self):
        days = forecast(self.ROWS, NOW)["days"]
        assert all(a["recall"] > b["recall"] for a, b in zip(days, days[1:]))
        assert all(a["slipping"] <= b["slipping"] for a, b in zip(days, days[1:]))

    def test_each_day_is_the_mean_chance_of_recall_that_day(self):
        rows = [_row("a", 1, 4.0), _row("b", 3, 20.0)]
        day3 = forecast(rows, NOW)["days"][3]
        mean = (fsrs.retrievability(4, 4.0) + fsrs.retrievability(6, 20.0)) / 2
        assert day3["recall"] == pytest.approx(mean, abs=1e-4)
        assert day3["slipping"] == 1  # "a" ran out on day 3, "b" has 14 days left

    def test_the_horizon_is_adjustable(self):
        assert len(forecast(self.ROWS, NOW, horizon_days=3)["days"]) == 4


class TestTopics:
    def test_weakest_topic_first_and_counts_add_up(self):
        rows = [
            _row("p1", 1, 30.0, "pharmacology"), _row("p2", 2, 30.0, "pharmacology"),
            _row("e1", 9, 3.0, "ocular_emergencies"),
            _row("a1", 5, 5.0, "anatomy_physiology"), _row("a2", 0, 5.0, "anatomy_physiology"),
        ]
        got = forecast(rows, NOW)
        assert [t["topic_tag"] for t in got["topics"]] == [
            "ocular_emergencies", "anatomy_physiology", "pharmacology"]
        assert sum(t["reviewed"] for t in got["topics"]) == got["reviewed"] == 5
        assert sum(t["slipping"] for t in got["topics"]) == got["slipping"] == 2
        anatomy = got["topics"][1]
        mean = (fsrs.retrievability(5, 5.0) + 1.0) / 2
        assert anatomy == {"topic_tag": "anatomy_physiology", "reviewed": 2,
                           "recall_now": pytest.approx(mean, abs=1e-4), "slipping": 1}


class TestWhatGoesNext:
    def test_slipped_cards_lead_weakest_first_then_the_soonest_to_slip(self):
        rows = [
            _row("far", 1, 50.0),            # 49 days left
            _row("soon", 4, 5.0),            # 1 day left
            _row("gone", 30, 2.0),           # long slipped, weakest
            _row("just", 11, 10.0),          # slipped yesterday
            _row("tomorrow-ish", 2, 4.5),    # 2.5 days left
        ]
        got = forecast(rows, NOW)
        assert [c["card_id"] for c in got["next"]] == ["gone", "just", "soon", "tomorrow-ish", "far"]

    def test_a_long_overdue_strong_card_ranks_by_recall_not_by_days_late(self):
        # 20 days late on stability 200 is better held than 3 days late on stability 1.
        rows = [_row("strong", 220, 200.0), _row("weak", 4, 1.0)]
        assert [c["card_id"] for c in forecast(rows, NOW)["next"]] == ["weak", "strong"]

    def test_the_list_is_capped(self):
        rows = [_row(f"c{i}", i, 3.0) for i in range(20)]
        assert len(forecast(rows, NOW)["next"]) == 5
        assert len(forecast(rows, NOW, soonest=3)["next"]) == 3

    def test_the_same_rows_give_the_same_forecast(self):
        rows = [_row(f"c{i}", 3, 3.0) for i in range(8)]  # eight-way tie
        assert forecast(rows, NOW) == forecast(list(reversed(rows)), NOW)


TODAY = NOW.date()


def _due(row, days_from_today):
    return {**row, "next_due": (TODAY + timedelta(days=days_from_today)).isoformat()}


def _unanswered(card_id, served_days_ago):
    """A row as `insert_cards` leaves it: served, never answered, due the day it was served."""
    return {"card_id": card_id, "topic_tag": "triage", "interval_days": 0, "repetitions": 0,
            "easiness": 2.5, "last_reviewed": None,
            "next_due": (TODAY - timedelta(days=served_days_ago)).isoformat()}


class TestReviewOrder:
    """The order the review mix serves a student's own cards in: what has slipped,
    weakest first; then what else is due; then what was served and never answered."""

    def test_slipped_cards_lead_weakest_first(self):
        rows = [
            _due(_row("just", 11, 10.0), -1),
            _due(_row("gone", 30, 2.0), -28),
            _due(_row("held", 1, 50.0), 49),      # neither slipped nor due: not served
        ]
        assert review_order(rows, NOW, TODAY) == ["gone", "just"]

    def test_a_card_never_answered_comes_after_every_reviewed_card(self):
        # Under the old read the unanswered card, due since the day it was served,
        # came before both of these.
        rows = [
            _unanswered("forfeited", 40),
            _due(_row("slipped", 6, 5.0), -1),
            _due(_row("due", 0.6, 1.0, interval=1), 0),  # due by date, 0.4 days short of slipping
        ]
        assert review_order(rows, NOW, TODAY) == ["slipped", "due", "forfeited"]

    def test_due_cards_go_oldest_due_first_and_so_do_unanswered_ones(self):
        rows = [
            _unanswered("u-new", 1), _unanswered("u-old", 9),
            _due(_row("d-new", 0.5, 1.0, interval=1), 0),
            # Planned at the 60-day cap on a stability of 162: due, and far from slipped.
            _due(_row("d-old", 61, 162.0, interval=60), -1),
        ]
        assert review_order(rows, NOW, TODAY) == ["d-old", "d-new", "u-old", "u-new"]

    def test_a_slipped_card_is_served_even_if_its_date_says_tomorrow(self):
        # The poster counts it, so the round serves it.
        assert review_order([_due(_row("a", 2.7, 2.6, interval=3), 1)], NOW, TODAY) == ["a"]

    def test_a_card_missed_in_the_last_day_is_not_served_again_today(self):
        missed = _due(_sm2_row("a", 0.2, 1), 1)
        assert review_order([missed], NOW, TODAY) == []

    def test_an_sm2_card_planned_before_the_cap_is_served_at_the_cap(self):
        # Reviewed 61 days ago and sent out 147: its date says 86 days from now.
        old = _due(_sm2_row("old", 61, 147), 86)
        assert review_order([old], NOW, TODAY) == ["old"]
        assert review_order([_due(_sm2_row("old", 59, 147), 88)], NOW, TODAY) == []
        # Among the slipped it takes its place by what is left of it, like any other.
        rows = [old, _due(_sm2_row("six", 30, 6), -24), _due(_sm2_row("capped", 60, 60), 0)]
        assert review_order(rows, NOW, TODAY) == ["six", "old", "capped"]
        assert review_order(rows, NOW, TODAY)[:3] == slipped(rows, NOW)

    def test_an_sm2_card_is_ranked_through_the_schedulers_conversion(self):
        rows = [_due(_sm2_row("six", 7, 6), -1), _due(_sm2_row("one", 9, 1), -8)]
        assert review_order(rows, NOW, TODAY) == ["one", "six"]

    def test_it_agrees_with_the_forecast_about_what_has_slipped(self):
        rows = [_due(_row(f"c{i}", i, 4.0 + i % 3), 0) for i in range(30)]
        rows += [_unanswered(f"u{i}", i) for i in range(5)]
        got = forecast(rows, NOW, soonest=100)
        slipped = [c["card_id"] for c in got["next"] if c["slips_in_days"] <= 0]
        assert len(slipped) == got["slipping"] > 0
        assert review_order(rows, NOW, TODAY)[:len(slipped)] == slipped

    def test_a_card_exactly_at_the_target_has_slipped_as_the_forecast_counts_it(self):
        # Its date says tomorrow, so only "slipped" can put it in the round.
        rows = [_due(_row("edge", 5, 5.0), 1)]
        assert forecast(rows, NOW)["slipping"] == 1
        assert review_order([_unanswered("u", 9), *rows], NOW, TODAY) == ["edge", "u"]

    def test_a_reviewed_card_with_no_interval_is_due_not_unanswered(self):
        # Reviewed, and nothing to read a memory from: it still goes before a card
        # nobody answered.
        reviewed = {**_unanswered("r", 0), "last_reviewed": (NOW - timedelta(days=3)).isoformat()}
        assert review_order([_unanswered("u", 9), reviewed], NOW, TODAY) == ["r", "u"]

    def test_the_same_rows_give_the_same_order(self):
        rows = [_due(_row(f"c{i}", 9, 3.0), -6) for i in range(8)]
        rows += [_unanswered(f"u{i}", 3) for i in range(4)]
        assert review_order(rows, NOW, TODAY) == review_order(list(reversed(rows)), NOW, TODAY)

    @pytest.mark.parametrize("next_due", [None, "", "soon", 12, "2026-13-45"])
    def test_an_unreadable_date_on_an_unanswered_card_is_not_due(self, next_due):
        assert review_order([{**_unanswered("a", 1), "next_due": next_due}], NOW, TODAY) == []

    def test_rows_that_are_not_cards_are_passed_over(self):
        rows = [None, "x", {}, {"card_id": ""}, _due(_row("a", 9, 3.0), -6)]
        assert review_order(rows, NOW, TODAY) == ["a"]

    def test_a_timestamp_for_a_date_is_read_by_its_day(self):
        row = {**_unanswered("a", 0), "next_due": f"{TODAY.isoformat()}T00:00:00+00:00"}
        assert review_order([row], NOW, TODAY) == ["a"]
        assert isinstance(TODAY, date)


class TestSlipped:
    """The ids `forecast` counts as slipping, in the order `review_order` leads with."""

    def test_it_is_the_forecasts_count_and_the_rounds_first_cards(self):
        from datetime import date
        from tools.flashcards.forecast import review_order, slipped
        rows = [_sm2_row("fresh", 1, 6), _sm2_row("faded", 30, 6), _sm2_row("just", 7, 6),
                _sm2_row("soon", 5.5, 6), _sm2_row("missed", 0.25, 1), None, {}, "row"]
        ids = slipped(rows, NOW)
        assert ids == ["faded", "just"]
        assert len(ids) == forecast(rows, NOW)["slipping"]
        assert review_order(rows, NOW, date(2026, 12, 21))[:len(ids)] == ids

    def test_nothing_slipped_and_nothing_held(self):
        from tools.flashcards.forecast import slipped
        assert slipped([_sm2_row("fresh", 1, 6)], NOW) == []
        assert slipped([], NOW) == []
