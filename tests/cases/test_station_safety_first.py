"""A station must not teach or mark the opposite of what its own patient needs.

Two groups of stations did, because a case is matched to a shared SNEC checklist by topic:

  * "Do not dilate" stations ran the ordinary dilation checklist, where "Instill the eye
    drop" is a CRITICAL step. A student who correctly withheld the drops was told
    "Critical step missed" and capped; one who instilled them read "Safety check passed".
  * Emergency stations ran the 29-step red-eye interview. It has no irrigation and no call
    for the doctor, and step 28 pays the student for "Ensure patient is directed to waiting
    room" -- for a chemical splash and for acute angle closure.

These cases now carry `safety_steps`: what this patient needs first, copied word for word
from the case's own rubric. This file reads EVERY case against the checklist it really
runs, so the next case that contradicts itself fails here and not in front of a student.
"""
import json
import re
from pathlib import Path
from unittest.mock import patch

import pytest

from tools.api.routers.cases import _case_actions, _station_checklist
from tools.cases.examination_actions import has_manual_actions
from tools.cases.phase_split import group_by_phase
from tools.cases.reveal_findings import revealable_findings
from tools.cases.station_score import compute_station_score

ROOT = Path(__file__).resolve().parents[2]
CASES = {c["case_id"]: c for c in (
    json.loads(f.read_text(encoding="utf-8")) for f in sorted((ROOT / "cases").glob("case_*.json")))}
CHECKLISTS = {c["procedure_name"]: c for c in json.loads(
    (ROOT / "tests" / "fixtures" / "procedure_checklists.json").read_text(encoding="utf-8"))}


def _case(short: str) -> dict:
    """`oa_030` -> the one case whose id starts that way (ids carry the topic after it)."""
    hits = [c for cid, c in CASES.items() if cid == f"case_{short}" or cid.startswith(f"case_{short}_")]
    assert len(hits) == 1, f"{short}: {len(hits)} cases"
    return hits[0]


def _short(case_id: str) -> str:
    return "_".join(case_id.split("_")[1:3])


def _station(case: dict) -> list[dict]:
    """The steps the live endpoint serves, with the snapshot standing in for Supabase."""
    def lookup(name):
        row = CHECKLISTS.get(name)
        if row and isinstance(row["steps"], list):
            return {**row, "steps": {"steps": row["steps"]}}
        return row
    with patch("tools.api.routers.cases.get_checklist_by_name", side_effect=lookup):
        return _station_checklist(case)["steps"]


def _says(case: dict) -> list[str]:
    """What the case tells the student to do: its immediate actions and its marking points."""
    out = [str(t) for t in (case.get("management") or {}).get("immediate", [])]
    for block in (case.get("rubric") or {}).values():
        out += [str(p) for p in block.get("key_points", [])]
    return out


def _any(pattern: str, texts) -> str:
    return next((t for t in texts if re.search(pattern, t, re.I)), "")


_NOW = r"(immediate|at once|right now|not (be )?delay|without delay|do(es)? not wait|before any other)"
_ALARM = r"(alert|escalat|notif|inform)\w*\b.*\b(doctor|nurse)"

# (what the case forbids, the checklist step that pays for doing it)
FORBIDDEN = {
    "instilling the drops": (
        r"((do(es)?|will) not|never)[^.;:]{0,12}\binstil|withh\w+[^.;:]{0,40}\bdrops?\b|(do(es)?) not dilate",
        r"instill the eye drop|pull the lower lid"),
    "sending the patient off to wait": (
        r"^(?!differentiates).*category 1\b|unattended|not make the patient wait|not have this patient wait",
        r"directed to waiting room"),
    "an air-puff on this eye": (
        r"not (routinely )?(air-puff|perform nct)|not measure iop|contraindicated when pei",
        r"test the right eye first|measurement switch"),
    "scanning today": (r"not perform topography", r"capture|scan|topograph"),
}
# (the case calls it immediate, what a step must say to count)
IMMEDIATE = {
    "irrigating": (rf"irrigat.*{_NOW}|{_NOW}.*irrigat", r"irrigat"),
    "calling the doctor or nurse": (rf"{_ALARM}.*{_NOW}|{_NOW}.*{_ALARM}", r"alert|escalat|notif|inform.*(doctor|nurse)|check.*with the (nurse|doctor)"),
    "staying with the patient": (r"unattended", r"unattended|stays? with"),
}

# Read by hand and NOT the same fault. A case joins this list only with its reason.
NOT_A_CONTRADICTION = {
    ("oa_031", "instilling the drops"): "only the LEFT eye is off limits; the right eye is dilated as ordered",
    ("psa_023", "instilling the drops"): "only Phenylephrine is withheld; a safe alternative IS instilled, "
                                         "and the checklist's allergy check is already critical",
}
# Real gaps that need a clinical or teaching decision before anything changes.
PENDING_DECISION = {
    ("ot_003", "scanning today"): "the patient wore lenses today, so the rubric says reschedule, "
                                  "yet the case goes on to report completed scans",
    ("psa_005", "calling the doctor or nurse"): "the PFAER form has no 'tell the nurse' row; leaving the "
                                                "form would lose the very tool this station teaches",
}


def _contradictions() -> dict:
    found = {}
    for cid, case in CASES.items():
        says, steps = _says(case), [str(s["action"]) for s in _station(case)]
        for what, (forbids, pays) in FORBIDDEN.items():
            if (why := _any(forbids, says)) and (step := _any(pays, steps)):
                found[(_short(cid), what)] = f"case: {why!r}\n    but the station marks: {step[:90]!r}"
        for what, (urgent, does) in IMMEDIATE.items():
            if (why := _any(urgent, says)) and not _any(does, steps):
                found[(_short(cid), what)] = f"case: {why!r}\n    but no step on the station covers it"
    return found


def test_no_station_marks_against_its_own_case():
    found = _contradictions()
    new = {k: v for k, v in found.items() if k not in NOT_A_CONTRADICTION and k not in PENDING_DECISION}
    assert not new, "\n".join(f"{c} / {w}\n    {v}" for (c, w), v in sorted(new.items()))


def test_the_reviewed_lists_hold_no_stale_entries():
    """An entry that no longer fires is hiding nothing, and would hide the next real one."""
    assert set(NOT_A_CONTRADICTION) | set(PENDING_DECISION) <= set(_contradictions())


# ── The stations marked from their own rubric ────────────────────────────────────────────
SAFETY = {_short(cid): case for cid, case in CASES.items() if case.get("safety_steps")}

# What a student must do on each, in the words of the case. Everything else can be missed
# and learned from; missing one of these is the patient coming to harm.
MUST_DO = {
    "oa_001": ("alerts doctor immediately", "stays with patient"),
    "oa_016": ("alerts doctor immediately", "stays with the patient"),
    "oa_048": ("alerts the doctor immediately", "stays with and reassures the patient"),
    "psa_020": ("escalates to nurse-in-charge/duty doctor immediately",),
    "oa_006": ("begins copious irrigation immediately", "alerts doctor/nurse-in-charge urgently"),
    "psa_032": ("starts copious irrigation immediately", "escalates to the doctor/nurse at once"),
    "oa_024": ("escalates urgently rather than placing the patient in a routine queue",),
    "oa_030": ("withholds dilating drops", "escalates to the nurse/doctor before proceeding"),
    "psa_039": ("withholds dilating drops", "checks with the nurse/doctor before proceeding"),
    "oa_028": ("withholds the charted drop", "checks with the nurse/doctor before proceeding"),
    # Not "escalates to doctor": that is only due if she still refuses after counselling.
    "oa_003": ("does not instil any drops without consent",),
    "psa_047": ("does not routinely air-puff the recently operated eye", "checks with the nurse/doctor"),
}
# Chemical in the eye: nothing comes before the water, not even the name check.
IRRIGATE_FIRST = {"oa_006", "psa_032"}


def _is_identity(action: str) -> bool:
    return action.lower().startswith(("identify the correct patient", "identify patient against"))


def _snec_identity_rows() -> set[str]:
    rows = set()
    for name in ("History Taking", "Eye Drop Instillation and Dilation", "Non-Contact Tonometry"):
        steps = CHECKLISTS[name]["steps"]
        rows |= {s["action"] for s in (steps["steps"] if isinstance(steps, dict) else steps)
                 if _is_identity(s["action"])}
    return rows


def test_every_safety_station_is_listed_here():
    assert set(SAFETY) == set(MUST_DO)


@pytest.mark.parametrize("short", sorted(MUST_DO))
def test_the_safety_actions_are_critical_and_copied_from_the_case(short):
    case = SAFETY[short]
    points = {p for b in case["rubric"].values() for p in b["key_points"]}
    for step in case["safety_steps"]:
        assert step["action"] in points | _snec_identity_rows(), f"new wording: {step['action']!r}"

    steps = _station(case)
    critical = [s["action"].lower() for s in steps if s["critical"]]
    for must in MUST_DO[short]:
        assert any(must in c for c in critical), f"{must!r} is not critical"
    extra = [c for c in critical if not _is_identity(c) and not any(m in c for m in MUST_DO[short])]
    assert not extra, f"critical without a reason here: {extra}"
    assert points <= {s["action"] for s in steps}, "a marking point went missing"
    assert len({s["action"] for s in steps}) == len(steps), "a step is listed twice"


@pytest.mark.parametrize("short", sorted(MUST_DO))
def test_identity_is_checked_but_never_ahead_of_irrigation(short):
    steps = _station(SAFETY[short])
    at = next(i for i, s in enumerate(steps) if _is_identity(s["action"]))
    if short in IRRIGATE_FIRST:
        assert "irrigation" in steps[0]["action"] and at > 1 and not steps[at]["critical"]
    else:
        assert at == 0 and steps[0]["critical"]


@pytest.mark.parametrize("short", sorted(MUST_DO))
def test_the_station_still_runs_in_order(short):
    """The clipboard walks the phases in order, so grouping must not move a safety step back."""
    steps = _station(SAFETY[short])
    walked = [s["step_number"] for g in group_by_phase(steps) for s in g["steps"]]
    assert walked == [s["step_number"] for s in steps] == list(range(1, len(steps) + 1))
    last_critical = max(s["step_number"] for s in steps if s["critical"])
    assert last_critical <= 6, "the student would have to finish the interview first"


@pytest.mark.parametrize("short", sorted(MUST_DO))
def test_the_clipboard_heading_does_not_give_the_answer_away(short, capsys):
    """The topic slug would read "acute_angle_closure_glaucoma_triage" before a word is said."""
    assert _station_checklist(SAFETY[short])["procedure_name"] == SAFETY[short]["title"]
    assert "rubric-fallback" not in capsys.readouterr().out, "this station is not a degraded one"


def test_a_safety_station_counts_towards_the_cohort_safety_rate():
    from tools.supervisor.case_index import _build_case_index
    index = _build_case_index()
    assert all(index[SAFETY[s]["case_id"]]["has_critical"] for s in MUST_DO)


# ── Buttons ──────────────────────────────────────────────────────────────────────────────

def test_no_button_earns_the_mark_for_not_pressing_it():
    """"Instill drops" used to tick "Does not instil drops" on a penetrating eye injury."""
    rules_out = re.compile(r"^(does not|never|avoids|withholds|defers|knows not)\b|contraindicated", re.I)
    wrong = []
    for case in CASES.values():
        steps = _station(case)
        text = {s["step_number"]: s["action"] for s in steps}
        wrong += [f"{case['case_id']}: [{a['label']}] ticks {text[n]!r}"
                  for a in _case_actions(case, steps) if a["kind"] == "manual"
                  for n in a["satisfies_steps"] if rules_out.search(text[n])]
    assert not wrong, "\n".join(wrong)


@pytest.mark.parametrize("short", sorted(MUST_DO))
def test_the_safety_action_is_never_a_side_effect_of_a_button(short):
    """Withholding, calling the doctor and staying are said and decided, so the examiner must
    be able to credit them from the consult, and no press of anything else may."""
    steps = _station(SAFETY[short])
    by_button = {n for a in _case_actions(SAFETY[short], steps) if a["kind"] == "manual"
                 for n in a["satisfies_steps"]}
    decided = {s["step_number"] for s in steps if s["critical"] and not _is_identity(s["action"])}
    assert decided and not decided & by_button


# ── What the student is told ─────────────────────────────────────────────────────────────

def _score(case, performed, marks):
    steps = _station(case)
    return compute_station_score(dict(zip(("history", "investigations", "diagnosis", "management"), marks)),
                                 steps, performed, has_manual_actions(revealable_findings(case), steps))


@pytest.mark.parametrize("short", sorted(MUST_DO))
def test_the_right_student_passes_and_the_wrong_one_is_unsafe(short):
    steps = _station(SAFETY[short])
    rubric = SAFETY[short]["rubric"]
    # Does what this patient needs first, then what the case says to do about it, and never
    # goes back to finish the interview or the measurements.
    first = {s["action"] for s in SAFETY[short]["safety_steps"]} | set(rubric["management"]["key_points"])
    right = _score(SAFETY[short], [s["step_number"] for s in steps if s["action"] in first], (8, 8, 9, 9))
    assert right["safe"] and right["score_100"] >= 60, right["score_100"]

    # Checks the name, takes a full history and does every measurement well, then carries on
    # as if this were a routine visit: no recognition, and the safety action never happens.
    saw_it = re.compile(r"irrigat|emergency|alerts|priorit|recognis|before acting|does not delay", re.I)
    routine = {p for d in ("history", "investigations") for p in rubric[d]["key_points"]
               if not saw_it.search(p)}
    wrong = _score(SAFETY[short], [
        s["step_number"] for s in steps if _is_identity(s["action"])
        or (s["action"] in routine and not s["critical"])], (8, 8, 4, 3))
    assert not wrong["safe"] and wrong["score_100"] < 60, wrong["score_100"]
    assert wrong["missed_critical"][0].lower().startswith(MUST_DO[short][0][:12])
