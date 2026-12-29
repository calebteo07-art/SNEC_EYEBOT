"""Every station knows which deck teaches it, or that none does.

The debrief of a failed station links to the cards for its topic. Station topics and deck
topics are two separate lists, and nothing connected them. This walks the whole library, so a
new station has to be placed on purpose.
"""
import json
from pathlib import Path

import pytest

from tools.cases.station_deck import deck_for
from tools.flashcards.flashcard_sets import topics_for

CASES = [c for f in sorted(Path("cases").rglob("*.json"))
         if "case_id" in (c := json.loads(f.read_text(encoding="utf-8")))]

# No deck that role can open teaches these.
NO_DECK = {
    "auto_refraction_new_patient", "confrontation_visual_field_hemianopia",
    "modified_logmar_va_testing", "near_vision_presbyopia", "pinhole_test_interpretation",
    "ishihara_colour_vision_screening_documentation", "ishihara_documentation",
    "nct_glaucoma_suspect", "nct_screening_elevated_iop", "nct_screening_unreliable_readings_technique",
}


def test_the_library_was_found():
    assert len(CASES) > 150


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["case_id"])
def test_every_station_leads_to_a_deck_its_role_can_open(case):
    deck = deck_for(case)
    assert (deck is None) == (case["topic"] in NO_DECK)
    assert deck is None or deck in dict(topics_for(case["role"]))


@pytest.mark.parametrize("role,topic,deck", [
    ("OA", "patient_refusal_dilation", "pupil_dilation"),
    ("PSA", "nct_first_visit", "iop_nct"),
    ("PSA", "amsler_grid_patient_education", "amsler_macula"),
    ("OA", "ishihara_colour_vision_screening", "colour_vision"),
    ("PSA", "snellen_va_pinhole", "pinhole"),
    ("OA", "logmar_va_adult_new_patient", "distance_va"),
    ("OA", "near_vision_testing_presbyopia", "near_vision"),
    ("OA", "retinal_detachment_symptoms", "disorders_uvea_retina"),
    ("OT", "rnfl_oct_glaucoma_monitoring", "oct_rnfl"),
    ("OT", "cirrus_oct_macular_scan", "oct_macula"),
    ("OT", "hvf_24_2_glaucoma_monitoring", "hvf"),
    ("OT", "gvf_advanced_glaucoma", "gvf"),
    ("OT", "eye_drop_instillation_technique", "dayward_theatre"),
    ("OT", "pentacam_keratoconus_screening", "corneal_topography"),
    ("OT", "dr_grading_sorc_retinopathy", "dr_grading"),
])
def test_it_is_the_deck_for_what_the_station_tests(role, topic, deck):
    assert deck_for({"role": role, "topic": topic}) == deck
