"""What a station files as a gap: the parts that scored below the pass mark.

It used to be any part whose feedback contained "miss", "lack" or "forgot", so "nothing was
missed" was filed as a miss. Stations have a topic each, so no two misses ever shared a name;
the gap is now named by the set the station belongs to.
"""
import pytest

from tools.api.routers.cases import _station_gaps

CASE = {"role": "OA", "topic": "patient_refusal_dilation"}


def _graded(**scores):
    parts = {"history": 8, "investigations": 8, "diagnosis": 8, "management": 8, **scores}
    return {f"{p}_score": s for p, s in parts.items()} | {f"{p}_feedback": "Nothing was missed." for p in parts}


def test_a_part_below_the_pass_mark_is_a_gap_and_the_rest_are_cleared():
    gaps, cleared = _station_gaps(CASE, _graded(history=5, management=6))
    assert gaps == ["history gap in Pupil Dilation"]
    assert cleared == [f"{p} gap in Pupil Dilation" for p in ("investigations", "diagnosis", "management")]


def test_two_stations_of_one_set_share_the_name():
    other = {"role": "PSA", "topic": "pupil_dilation_prep_fundus_exam"}
    assert _station_gaps(CASE, _graded(history=2))[0] == _station_gaps(other, _graded(history=2))[0]


@pytest.mark.parametrize("case", [{"topic": "nct_first_visit"}, {"role": "OA", "topic": "x", "topic_set": "red_eye"}])
def test_every_case_has_a_set(case):
    assert " gap in " in _station_gaps(case, _graded(history=0))[0][0]
