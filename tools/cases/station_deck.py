"""The flashcard deck that teaches a station's topic. Pure data and one function.

Stations and decks name their topics separately, and `topic_sets.resolve_set` cannot answer
this: it names the station's set, and several sets span more than one deck. Hence a written
map. `tools/supervisor/topic_crosswalk.py` holds the other direction, for staff reports.

tests/cases/test_station_deck.py walks every case, so a new station that lands on no deck
fails there instead of losing its link.
"""
from __future__ import annotations

from tools.cases.topic_sets import resolve_set
from tools.flashcards.flashcard_sets import topics_for

# Stations whose set's deck never teaches what they test.
_BY_TOPIC = {"retinal_detachment_symptoms": "disorders_uvea_retina",
             "confrontation_visual_field_hemianopia": None}

# Sets that one deck covers.
_BY_SET = {
    "ocular_emergencies": "ocular_emergencies", "red_eye": "red_eye", "history_taking": "history_taking",
    "tonometry_iop": "iop_nct", "eye_drops": "eye_drops", "pupil_dilation": "pupil_dilation",
    "fall_risk": "fall_risk", "perioperative": "perioperative", "triage_referral": "triage",
    "corneal_topography": "corneal_topography", "dayward_theatre": "dayward_theatre",
    "orthoptics": "orthoptics", "precataract_pam": "pam",
}

# The rest hold several decks, told apart by a word in the station's topic. First match wins.
_BY_WORD = [
    ("amsler", "amsler_macula"), ("ishihara", "colour_vision"), ("near_vision", "near_vision"),
    ("pinhole", "pinhole"), ("logmar", "distance_va"), ("e_chart", "distance_va"),
    ("asoct", "asoct"), ("endothelial", "endothelial"), ("flare", "flare"),
    ("ascan", "ascan_biometry"), ("optical", "optical_biometry"),
    ("rnfl", "oct_rnfl"), ("macular", "oct_macula"), ("retinal_imaging", "retinal_imaging"),
    ("aberrometry", "aberrometry"), ("auto_refraction", "auto_refraction"), ("lens_meter", "lens_meter"),
    ("dr_grading", "dr_grading"), ("gvf", "gvf"), ("hvf", "hvf"), ("humphrey", "hvf"),
]


def deck_for(case: dict) -> str | None:
    """The deck's topic key, or None when no deck this case's role can open teaches it."""
    role, topic = case.get("role") or "OA", case.get("topic") or ""
    if topic in _BY_TOPIC:
        deck = _BY_TOPIC[topic]
    else:
        deck = (_BY_SET.get(case.get("topic_set") or resolve_set(role, topic))
                or next((d for word, d in _BY_WORD if word in topic), None))
    return deck if deck in dict(topics_for(role)) else None
