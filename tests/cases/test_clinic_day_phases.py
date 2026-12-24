"""The clinic day's logic test reads each checklist's phases from a file. This holds the file.

The day's engine (frontend/src/components/clinic/day.ts) asks "what comes next" and takes
its wrong options from another phase of the same checklist. The phases are the server's
(`assign_phases`); the engine is handed them and never works them out. Its logic test runs
in node, so it reads them from frontend/tests/_clinic_phases.json, and that file is true
only while this test passes: one list of phases a checklist, in step order, equal to what
`assign_phases` gives for the snapshot in tests/fixtures/procedure_checklists.json.

To write the file again after the snapshot or the split changes:
    python -m tests.cases.test_clinic_day_phases
"""
import json
from pathlib import Path

from tools.cases.phase_split import assign_phases

ROOT = Path(__file__).resolve().parent.parent.parent
SNAPSHOT = ROOT / "tests" / "fixtures" / "procedure_checklists.json"
PHASES = ROOT / "frontend" / "tests" / "_clinic_phases.json"


def _expected() -> dict[str, list[int]]:
    checklists = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    return {c["procedure_name"]: assign_phases(c["steps"]) for c in checklists}


def test_the_file_is_the_servers_split_of_every_checklist():
    held = json.loads(PHASES.read_text(encoding="utf-8"))
    expected = _expected()
    assert sorted(held) == sorted(expected), "one entry a checklist in the snapshot, and no other"
    for name, phases in expected.items():
        assert held[name] == phases, f"{name}: the file's phases are not assign_phases'"


def test_every_split_is_in_order_and_names_a_phase_for_every_step():
    """What the engine leans on: a later step is never in an earlier phase."""
    checklists = {c["procedure_name"]: c for c in json.loads(SNAPSHOT.read_text(encoding="utf-8"))}
    for name, phases in _expected().items():
        assert len(phases) == len(checklists[name]["steps"]), name
        assert set(phases) <= {1, 2, 3}, name
        assert phases == sorted(phases), f"{name}: a step's phase is earlier than the step before it"


if __name__ == "__main__":
    PHASES.write_text(json.dumps(_expected(), indent=1) + "\n", encoding="utf-8")
    print(f"wrote {PHASES}")
