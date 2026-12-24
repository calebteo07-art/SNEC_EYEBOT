"""What a day in the clinic may ask is a ledger read by hand. This holds it to the checklists.

The day's engine (frontend/src/components/clinic/day.ts) asks "what comes next?" about a
step of a patient's checklist and sets two other steps beside it, each either not due yet
(`later`) or already done (`done`). Which steps may be asked, and which may stand beside each,
is not a rule over categories: it is `frontend/src/components/clinic/asks.json`, every
entry read against its sentence. The reading is mine and this file cannot judge it. What it
can hold:

- the ledger quotes each step it names, and the quote is the snapshot's sentence to the
  letter (tests/fixtures/procedure_checklists.json), so a sentence that changes drops out
  of the game until it is read again;
- a `later` step comes after the step asked in the checklist's own order, and a `done`
  step before it;
- some floors a looser ledger must not loosen: no step whose words the checklist has twice,
  no row that ends where its list begins, no row of knowledge, no step that begins with a
  condition, no act that is the doctor's, no bare hand hygiene, and the two rows that say
  "distance vision readings" on a checklist that takes none. And no step filed as infection
  control or patient education is ever offered as done: each is rightly done again;
- what two reviews of the reading took out, by number, so that it does not come back.

These are floors. A step can pass every one of them and still be unfair beside another:
an independent reader put ten such entries into a copy of the ledger and this file passed
them all (solo/JOURNAL.md, 2026-12-24). A change to the ledger is read by someone, not only run.
"""
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent.parent
SNAPSHOT = ROOT / "tests" / "fixtures" / "procedure_checklists.json"
LEDGER = ROOT / "frontend" / "src" / "components" / "clinic" / "asks.json"

CHECKLISTS = {c["procedure_name"]: c["steps"] for c in json.loads(SNAPSHOT.read_text(encoding="utf-8"))}
ENTRIES = json.loads(LEDGER.read_text(encoding="utf-8"))["checklists"]

# BESIDE is the engine's (day.ts: CHOICES less the answer), spelled here so a ledger that
# cannot fill a question fails in this file too. QUESTIONS is this file's floor: a patient
# is asked one step, drawn, and a checklist read at fewer than four gives nearly the same
# question every time it is booked.
BESIDE = 2
QUESTIONS = 4

# Never offered as done: one rightly does each again.
AGAIN = {"infection_control", "patient_education"}
# Never shown at all, as a question or beside one.
NOT_AN_ACT = [
    (r":$", "the head of a list"),
    (r"^(if|when|for) ", "a step with a condition"),
    (r"^demonstrates knowledge", "a row of knowledge"),
    (r"^doctor to ", "the doctor's act"),
    (r"^perform hand hygiene\.$", "hand hygiene with no moment of its own"),
    (r"^performing 5 moments", "hand hygiene with no moment of its own"),
    (r"before and after", "not one moment"),
]


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _named(entry: dict) -> set[int]:
    return {n for ask in entry["asks"] for n in (ask["step"], *ask["later"], *ask["done"])}


def test_one_entry_a_checklist_and_no_other():
    assert [e["procedure"] for e in ENTRIES] == list(CHECKLISTS), "the snapshot's checklists, in its order"


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["procedure"])
def test_every_quote_is_the_checklists_sentence(entry):
    steps = {s["step_number"]: s for s in CHECKLISTS[entry["procedure"]]}
    assert {int(n) for n in entry["words"]} == _named(entry), "a quote for each step named, and for no other"
    for n, quote in entry["words"].items():
        assert int(n) in steps, f"the checklist has no step {n}"
        assert quote == steps[int(n)]["action"], f"step {n} is quoted in words the checklist does not have"


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["procedure"])
def test_later_is_after_and_done_is_before(entry):
    order = [s["step_number"] for s in CHECKLISTS[entry["procedure"]]]
    asked = [ask["step"] for ask in entry["asks"]]
    assert asked == sorted(set(asked), key=order.index), "each step asked once, in the checklist's order"
    assert len(asked) >= QUESTIONS, "enough steps asked that a patient's question changes from day to day"
    for ask in entry["asks"]:
        at = order.index(ask["step"])
        beside = ask["later"] + ask["done"]
        assert len(beside) == len(set(beside)), f"{ask['step']}: a step beside it twice"
        assert len(beside) >= BESIDE, f"{ask['step']}: fewer than two steps to stand beside it"
        for n in ask["later"]:
            assert order.index(n) > at, f"{ask['step']}: {n} is offered as not yet due and comes before it"
        for n in ask["done"]:
            assert order.index(n) < at, f"{ask['step']}: {n} is offered as done and comes after it"


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda e: e["procedure"])
def test_the_floors(entry):
    name = entry["procedure"]
    steps = {s["step_number"]: s for s in CHECKLISTS[name]}
    said = [_norm(s["action"]) for s in CHECKLISTS[name]]
    assert entry["left"].strip(), "what is left out of the checklist, and why"
    for n in _named(entry):
        words = _norm(steps[n]["action"])
        assert said.count(words) == 1, f"{n}: the checklist says these words twice"
        for pattern, what in NOT_AN_ACT:
            assert not re.search(pattern, words), f"{n} is {what}: {steps[n]['action']!r}"
        if name != "Distance Vision Testing LogMAR":
            assert "distance vision" not in words, f"{n}: a distance vision reading on a checklist that takes none"
    for ask in entry["asks"]:
        for n in ask["done"]:
            assert steps[n]["category"] not in AGAIN, f"{ask['step']}: {n} ({steps[n]['category']}) is rightly done again, and is offered as done"


def test_the_pieces_of_a_list_are_never_named():
    """No pattern tells "Patient Name" from an act, so the two checklists that are written as
    lists have every step they name spelled out. Basic Biometry 7, 8, 10 to 14, 18 and 19 and
    Cirrus OCT 6, 7, 10 to 14 are pieces; 1 of the first is knowledge."""
    named = {e["procedure"]: sorted(_named(e)) for e in ENTRIES}
    assert named["Basic Biometry"] == [2, 15, 17, 22, 24, 26, 28]
    assert named["Cirrus OCT"] == [1, 8, 16, 19, 20, 22, 24, 26]
    asked = {e["procedure"]: [a["step"] for a in e["asks"]] for e in ENTRIES}
    assert asked["History Taking"] == [1, 3, 4, 28, 29], "no question of the interview (5 to 26) is itself asked"
    assert asked["PFAER and Fall Risk Assessment"] == [2, 3, 22, 23, 25], "no row of the score sheet (16 to 21) is itself asked"
    assert asked["Humphrey Visual Field"] == [1, 3, 4, 13], "6 and 7 are headings"
    assert 8 not in named["Humphrey Visual Field"]
    assert 6 not in named["Cornea Topography"], '"Acquisition", one word'


def test_a_step_said_again_in_other_words_is_not_set_against_its_twin():
    """What the first review found by reading, held by number: a step offered as done while
    its like comes again, and two rows that both write the result down."""
    asks = {e["procedure"]: {a["step"]: a for a in e["asks"]} for e in ENTRIES}
    named = {e["procedure"]: _named(e) for e in ENTRIES}
    assert not {3, 4, 9} & named["Lens Meter Investigation"], "three rows clean the same optical surfaces"
    assert 13 not in named["Distance Vision Testing LogMAR"], "13 documents the reading and 22 records it"
    assert 12 not in named["Ishihara Colour Vision Testing"], "11 and 12 both record the result"
    amsler = asks["Amsler Grid Testing"]
    assert 11 not in amsler[8]["later"] and 8 not in amsler[11]["done"], "8 and 11 both write the findings down"
    assert 10 not in named["Amsler Grid Testing"], "a red flag only if something new is found"
    for ask in (amsler[1], amsler[5]):
        assert not {8, 11} <= set(ask["later"]), "nor are the two offered together"
    assert not {17, 18, 19, 20} & named["Non-Contact Tonometry"], "17 is the pressing of 16 again, and 20 says it with a condition"
    assert 12 not in named["Non-Contact Tonometry (SOP)"], "the other machine's test"
    lens = asks["Lens Meter Investigation"]
    assert 7 not in lens[5]["later"] and 5 not in lens[7]["done"], "the same knobs in nearly the same words"


def test_two_steps_that_differ_by_a_word_are_not_set_against_each_other():
    """A wipe "before the start" beside the same wipe "after the procedure" turns a critical
    question on one word. Held by number: (checklist, the step before, its twin after)."""
    asks = {e["procedure"]: {a["step"]: a for a in e["asks"]} for e in ENTRIES}
    twins = [
        ("Auto Kerato-Refractometry (SOP)", 8, 13), ("Non-Contact Tonometry (SOP)", 7, 13), ("Non-Contact Tonometry", 6, 21),
        ("Distance Vision Testing LogMAR", 7, 20), ("Near Vision Testing (SOP)", 7, 12), ("Cirrus OCT", 8, 24),
    ]
    for name, before, after in twins:
        assert after not in asks[name][before]["later"], f"{name}: {after} beside {before}"
        if after in asks[name]:
            assert before not in asks[name][after]["done"], f"{name}: {before} beside {after}"


def test_a_reading_for_one_eye_is_not_late_while_the_other_is_tested():
    asks = {e["procedure"]: {a["step"]: a for a in e["asks"]} for e in ENTRIES}
    assert 22 not in asks["Distance Vision Testing LogMAR"][19]["later"]
    assert 14 not in asks["Near Vision Testing (SOP)"][11]["later"]
    assert 9 not in asks["Ishihara Colour Vision Testing"][11]["done"]
    assert not {15, 16} & set(asks["Macula Potential (Acuity Test) Investigation"][17]["done"])
    assert 6 not in asks["Amsler Grid Testing"][8]["done"]
