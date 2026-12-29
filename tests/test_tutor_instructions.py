"""What the tutor is told to do when a wrong move could reach a patient.

The instructions said to open EVERY message with a nudge and to send the answer alone, which
cannot both be true, and they had no rule for a live emergency: a student typing "acid just
went in his eye" was owed a guessing question first. They also never said what to do when the
notes are silent, or what each role must hand over.

These pin the words, not the model. Proving that the model obeys them takes paid calls.
"""
import re
from pathlib import Path

import pytest

from tools.api.shared import _TUTOR_BASE, tutor_system
from tools.shared.role_scope import role_handover

KB = (Path(__file__).resolve().parent.parent / "workflows" / "ophthalmology_kb.md").read_text(encoding="utf-8")


def _section(title: str) -> str:
    return _TUTOR_BASE.split(title, 1)[1].split("\n\n", 1)[0]


EMERGENCY = "IF A PATIENT NEEDS HELP RIGHT NOW"


def test_the_emergency_rule_comes_before_every_teaching_rule():
    at = _TUTOR_BASE.index(EMERGENCY)
    assert at < _TUTOR_BASE.index("HOW YOU REPLY") < _TUTOR_BASE.index("TEACHING APPROACH")
    assert re.search(r"overrides every other rule", _section(EMERGENCY))


def test_in_an_emergency_the_action_is_first_and_the_teaching_after():
    rule = _section(EMERGENCY)
    assert re.search(r"first sentence is the action", rule)
    assert re.search(r"no 💭", rule)
    assert rule.index("first sentence is the action") < rule.index("teach")
    assert re.search(r"nurse-in-charge or the doctor", rule)
    assert re.search(r"not leave the patient alone", rule)


@pytest.mark.parametrize("told, grounded", [
    ("start irrigating immediately", "Start irrigation IMMEDIATELY"),
    ("penetrating", "Penetrating eye injury"),
    ("sudden vision loss", "Sudden vision loss"),
])
def test_each_emergency_named_is_one_the_notes_name(told, grounded):
    assert told in _section(EMERGENCY)
    assert grounded in KB


def test_a_past_or_practice_emergency_is_still_a_lesson():
    assert re.search(r"(exam|revising|studying)", _section(EMERGENCY))


def test_only_a_nudge_opens_with_the_thought_bubble():
    assert not re.search(r"always open with", _TUTOR_BASE, re.I)
    how = _section("HOW YOU REPLY")
    assert re.search(r"either a nudge or an answer", how)
    assert re.search(r"answer never (starts with|carries) (a )?💭", how)


def test_silence_in_the_notes_is_said_out_loud():
    rule = _section("WHEN THE NOTES DO NOT COVER IT")
    assert re.search(r"say so", rule)
    assert re.search(r"senior|nurse-in-charge", rule)
    assert re.search(r"(dose|number|cut-off)", rule)


def test_an_off_topic_message_is_steered_back_not_answered():
    assert re.search(r"nothing to do with eye care", _TUTOR_BASE)


@pytest.mark.parametrize("role", ["OA", "OT", "PSA"])
def test_every_role_is_told_what_it_hands_over(role):
    line = role_handover(role)
    assert line and line in tutor_system(role)
    assert re.search(r"diagnos", line)
    assert re.search(r"doctor", line)


def test_the_handover_differs_where_the_work_differs():
    assert re.search(r"triage", role_handover("PSA"))
    assert re.search(r"interpret", role_handover("OT"))
    assert len({role_handover(r) for r in ("OA", "OT", "PSA")}) == 3


def test_a_login_that_is_not_a_student_role_gets_no_handover_line():
    assert role_handover("STAFF") == role_handover("") == role_handover(None) == ""
    assert tutor_system("") == _TUTOR_BASE
