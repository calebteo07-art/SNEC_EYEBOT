"""\"Consistently misses\" needs more than one miss.

Two findings that shared three words were read as one, so "history gap in ..." was stored
once and every later miss thrown away. The tutor and the staff room then said "consistently"
of that single miss, for good: nothing ever took it off again.
"""
import asyncio

import pytest

from tests.profile.test_update_profile import TUE, _main_update_kwargs, _profile, _run
from tools.api.routers.admin import _build_student_findings
from tools.api.shared import _student_context_block
from tools.profile.summarize_gaps import repeated_findings

GAP = "history gap in Pupil Dilation"


async def _after(before, **kwargs):
    return _main_update_kwargs(await _run(_profile(missed_findings=before), TUE, **kwargs))["missed_findings"]


@pytest.mark.asyncio
async def test_every_miss_is_kept():
    other = "history gap in Fall Risk & Assessment"
    assert await _after([GAP, other], new_missed_findings=[GAP]) == [GAP, other, GAP]


@pytest.mark.asyncio
async def test_doing_it_well_clears_it():
    kept = "management gap in Pupil Dilation"
    assert await _after([GAP, kept, GAP], cleared_findings=[GAP]) == [kept]


def test_one_miss_is_not_a_pattern_and_the_most_repeated_comes_first():
    assert repeated_findings(["a", "b", "b", "c", "c", "c"]) == ["c", "b"]
    assert repeated_findings(["a", "b"]) == repeated_findings([]) == repeated_findings(None) == []


@pytest.mark.parametrize("found,said", [([GAP], False), ([GAP, GAP], True)])
def test_the_tutor_and_the_report_say_it_only_of_a_repeat(found, said):
    profile = {"role": "OA", "missed_findings": found}
    tutor = asyncio.run(_student_context_block("s", profile=profile))
    report = str(_build_student_findings(profile, [], [], {}, True))
    assert ("Consistently misses" in tutor, "Consistently missed" in report) == (said, said)
