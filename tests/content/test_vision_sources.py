"""Every effect a vision simulator may draw quotes a passage that is in this repo.

The simulators (solo backlog, "see what patients see") show a student what a patient with a
condition sees. The charter's limit is that a simulator depicts only what the repo's sources
describe, so the list of effects is a ledger, `frontend/src/components/vision/sources.json`,
and this file is what holds it to the sources:

- a quote is the text of a flashcard's stem or explanation, or of one line of the knowledge
  base. A card's options are never a source: three of every four are wrong on purpose;
- the passage it is quoted from names the condition. For a card that means its stem, its
  explanation or a CORRECT option: a card about cataract lists "Acute glaucoma" as a wrong
  answer, and that must not make it a source about glaucoma;
- the quote itself carries a word for the effect it is cited for, so a true sentence about
  the condition cannot be cited for something it does not say;
- what a condition's sentences name and no picture can show (pain, nausea, a sensitivity to
  light) is listed as `unseen`, so the screen can say it is left out. Each is words of one of
  the condition's own cited sentences, and none is a word for an effect;
- a sentence quoted from a card says which deck the card is in (`deck`, a topic's key), so
  the drill's score can lead a student who missed a condition to the deck its sentences are
  from. It is the one topic whose card holds the quote and names the condition. A line of
  the knowledge base is in no deck.

It cannot judge the picture. It can only make sure no effect is drawn without a sentence a
student can be shown beside it.
"""
import json
import re
from pathlib import Path

import pytest

from tools.flashcards.static_cards import FLASHCARDS

ROOT = Path(__file__).resolve().parent.parent.parent
LEDGER = ROOT / "frontend" / "src" / "components" / "vision" / "sources.json"

CARDS = "tools/flashcards/static_cards.py"
KB = "workflows/ophthalmology_kb.md"

# The words a quote must carry to be cited for an effect. Adding an effect means adding its
# words here, in the test, where a looser ledger cannot loosen them.
EFFECT_WORDS = {
    "blur": r"blur",
    "distanceBlur": r"blurs? distance",
    "nearBlur": r"near",
    "glare": r"glare",
    "halo": r"halo",
    "fade": r"faded|yellowed",
    "nightLoss": r"night",
    # Each has to be said: "lost first" is not a tunnel.
    "sideLoss": r"peripheral vision is lost",
    "tunnel": r"tunnel vision",
    "centreLoss": r"central vision loss",
    "distortion": r"wavy|distortion",
    "curtain": r"curtain",
    "floaters": r"floaters",
    "flashes": r"flashes",
}

MIN_QUOTE = 25


def _cards():
    for topics in FLASHCARDS.values():
        for levels in topics.values():
            for cards in levels.values():
                yield from cards


def _card_passages():
    """(texts a quote may come from, text that may name the condition), one per card."""
    for card in _cards():
        quotable = [card["stem"], card["explanation"]]
        right = [card["options"][i] for i in card["correct"]]
        yield quotable, " ".join(quotable + right)


def _kb_passages():
    for line in (ROOT / KB).read_text(encoding="utf-8").splitlines():
        yield [line], line


PASSAGES = {CARDS: list(_card_passages()), KB: list(_kb_passages())}


def decks_holding(quote: str, aliases: list[str]) -> set[str]:
    """The topics with a card that holds the quote and names the condition."""
    found = set()
    for topics in FLASHCARDS.values():
        for topic, levels in topics.items():
            for cards in levels.values():
                for card in cards:
                    quotable = [card["stem"], card["explanation"]]
                    context = " ".join(quotable + [card["options"][i] for i in card["correct"]])
                    if any(quote in t for t in quotable) and any(a.lower() in context.lower() for a in aliases):
                        found.add(topic)
    return found


def deck_fault(src: dict, aliases: list[str]) -> str | None:
    """Why this citation's deck does not stand, or None when it does."""
    if src["file"] != CARDS:
        return "only a card is in a deck" if "deck" in src else None
    if "deck" not in src:
        return "a card's sentence does not say which deck the card is in"
    homes = decks_holding(src["quote"], aliases)
    if len(homes) > 1:
        return f"the quote is in {sorted(homes)}: one deck cannot be named for it"
    if homes != {src["deck"]}:
        return f"the card holding the quote is in {sorted(homes)}, not in {src['deck']!r}"
    return None


def find_passage(file: str, quote: str, aliases: list[str]) -> str | None:
    """Why this citation does not stand, or None when it does."""
    if file not in PASSAGES:
        return f"{file} is not a source (the card bank and the knowledge base are)"
    holders = [context for quotable, context in PASSAGES[file] if any(quote in t for t in quotable)]
    if not holders:
        return "the quote is in no stem, explanation or knowledge-base line of that file"
    named = [c for c in holders if any(a.lower() in c.lower() for a in aliases)]
    if not named:
        return f"the passage holding the quote names none of {aliases}"
    return None


def says(kind: str, quote: str) -> bool:
    """Whether a quote carries a word for the effect it is cited for."""
    return re.search(EFFECT_WORDS[kind], quote, re.I) is not None


def load():
    return json.loads(LEDGER.read_text(encoding="utf-8"))


def citations():
    for cond in load()["conditions"]:
        for effect in cond["effects"]:
            for src in effect["sources"]:
                yield cond, effect, src


def test_the_ledger_is_well_formed():
    conds = load()["conditions"]
    assert len(conds) >= 2, "phase 2 needs two conditions at least"
    ids = [c["id"] for c in conds]
    assert len(ids) == len(set(ids)), "condition ids repeat"
    for c in conds:
        assert set(c) - {"unseen"} == {"id", "name", "aliases", "effects"}, c["id"]
        assert re.fullmatch(r"[a-z]+(-[a-z]+)*", c["id"]), c["id"]
        assert c["name"].strip() and c["aliases"], c["id"]
        assert all(len(a) >= 3 for a in c["aliases"]), f"{c['id']}: an alias too short to mean anything"
        assert c["effects"], f"{c['id']} has no effect: nothing to draw is no simulator"
        kinds = [e["kind"] for e in c["effects"]]
        assert len(kinds) == len(set(kinds)), f"{c['id']} lists an effect twice"
        for e in c["effects"]:
            assert set(e) == {"kind", "sources"}, f"{c['id']}/{e.get('kind')}"
            assert e["kind"] in EFFECT_WORDS, f"{c['id']}: unknown effect {e['kind']!r}"
            assert e["sources"], f"{c['id']}/{e['kind']} cites nothing"
            for s in e["sources"]:
                assert set(s) - {"deck"} == {"file", "quote"}, f"{c['id']}/{e['kind']}"


def unseen_fault(cond: dict, words: str) -> str | None:
    """Why these words cannot be listed as named and not drawn, or None when they can."""
    if len(words) < 4 or words != words.strip():
        return "too short to mean anything"
    quotes = [s["quote"] for e in cond["effects"] for s in e["sources"]]
    if not any(re.search(rf"\b{re.escape(words)}\b", q, re.I) for q in quotes):
        return "not the words of any sentence the condition cites"
    drawn = [kind for kind in EFFECT_WORDS if says(kind, words)]
    if drawn:
        return f"a word for {drawn[0]!r}: that is drawn, or it is not this condition's"
    return None


def test_what_is_named_and_not_drawn_is_in_the_condition_s_own_sentences():
    listed = [(c, w) for c in load()["conditions"] for w in c.get("unseen", [])]
    assert listed, "angle closure's pain and nausea are named and cannot be drawn"
    for cond, words in listed:
        assert unseen_fault(cond, words) is None, f"{cond['id']}: {words!r}: {unseen_fault(cond, words)}"
    for cond in load()["conditions"]:
        unseen = cond.get("unseen", [])
        assert isinstance(unseen, list) and len(unseen) == len({w.lower() for w in unseen}), cond["id"]
        assert "unseen" not in cond or unseen, f"{cond['id']}: an empty list says nothing"


def test_every_effect_word_is_in_use():
    used = {e["kind"] for c in load()["conditions"] for e in c["effects"]}
    assert used == set(EFFECT_WORDS), "an effect nothing cites, or one this file has no words for"


@pytest.mark.parametrize(
    "cond,effect,src",
    [pytest.param(c, e, s, id=f"{c['id']}/{e['kind']}/{i}") for i, (c, e, s) in enumerate(citations())]
    if LEDGER.exists() else [],
)
def test_a_citation_quotes_the_repo(cond, effect, src):
    quote = src["quote"]
    assert len(quote) >= MIN_QUOTE and quote == quote.strip(), "a quote is a passage, not a word"
    assert says(effect["kind"], quote), (
        f"the quote has no word for {effect['kind']!r}: it cannot be cited for it"
    )
    why = find_passage(src["file"], quote, cond["aliases"])
    assert why is None, why
    why = deck_fault(src, cond["aliases"])
    assert why is None, why


# ── the checker itself, on passages I know ──────────────────────────────────
# Without these the three rules above are only as good as a ledger that happens to obey them.

def test_a_wrong_option_is_not_a_source():
    # "Flashing lights and dark floaters" is a wrong answer on a card about cataract.
    assert find_passage(CARDS, "Flashing lights and dark floaters", ["cataract"]) is not None


def test_a_wrong_option_does_not_name_the_condition():
    # The card is about cataract; "Acute glaucoma" is one of its wrong answers.
    quote = "Faded colours and poor night vision are typical cataract symptoms."
    assert find_passage(CARDS, quote, ["cataract"]) is None
    assert "names none" in find_passage(CARDS, quote, ["glaucoma"])
    stem = "Colours appearing faded or yellowed and poor night vision in an older adult suggest:"
    assert find_passage(CARDS, stem, ["cataract"]) is None, "a correct option names the condition"
    assert "names none" in find_passage(CARDS, stem, ["glaucoma"])


def test_a_deck_is_the_one_the_card_is_in():
    quote = "Faded colours and poor night vision are typical cataract symptoms."
    card = {"file": CARDS, "quote": quote}
    assert deck_fault({**card, "deck": "disorders_lens_cataract"}, ["cataract"]) is None
    assert "not in 'glaucoma'" in deck_fault({**card, "deck": "glaucoma"}, ["cataract"])
    assert "does not say which deck" in deck_fault(card, ["cataract"])
    # the deck is the card's that names the condition, as the citation's passage is
    assert "not in" in deck_fault({**card, "deck": "disorders_lens_cataract"}, ["glaucoma"])
    line = {"file": KB, "quote": "blurred near vision and photosensitivity after dilation"}
    assert deck_fault(line, ["dilation"]) is None
    assert "only a card" in deck_fault({**line, "deck": "pupil_dilation"}, ["dilation"])


def test_every_condition_the_drill_can_miss_has_a_deck():
    # The score's door needs one: a condition with only knowledge-base lines would have none.
    for cond in load()["conditions"]:
        decks = {s["deck"] for e in cond["effects"] for s in e["sources"] if "deck" in s}
        assert decks, f"{cond['id']} cites no card: its miss would lead nowhere"


def test_an_invented_sentence_and_an_outside_file_are_refused():
    assert "in no stem" in find_passage(CARDS, "Cataract makes everything look purple and striped.", ["cataract"])
    assert "not a source" in find_passage("README.md", "EyeBot", ["EyeBot"])
    assert find_passage(KB, "blurred near vision and photosensitivity after dilation", ["dilation"]) is None
    # two knowledge-base lines are never one passage
    assert find_passage(KB, "Amsler Grid Chart\nDetects central visual field defects", ["AMD"]) is not None


def test_the_unseen_check_refuses_what_it_should():
    closure = next(c for c in load()["conditions"] if c["id"] == "angle-closure")
    assert unseen_fault(closure, "nausea") is None
    assert unseen_fault(closure, "painful red eye") is None
    assert "not the words" in unseen_fault(closure, "headache"), "a symptom its sentences do not name"
    assert "not the words" in unseen_fault(closure, "pain"), "half a word is not the sentence's words"
    assert "a word for 'halo'" in unseen_fault(closure, "haloes around lights"), "an effect is drawn, never unseen"
    assert "too short" in unseen_fault(closure, "red")
    cataract = next(c for c in load()["conditions"] if c["id"] == "cataract")
    assert "not the words" in unseen_fault(cataract, "nausea"), "another condition's sentence does not count"


def test_a_sensitivity_to_light_is_not_cited_as_glare():
    # Glare is light spread over the picture. Photosensitivity and photophobia are how the
    # light feels, and no picture shows that: the drops' glare stands on the card that says glare.
    assert not says("glare", "blurred near vision and photosensitivity after dilation")
    assert says("glare", "Dilated pupils let in more light, causing glare/photophobia; sunglasses ease the discomfort outdoors.")
    assert not says("glare", "photophobia")


def test_a_true_sentence_is_not_cited_for_what_it_does_not_say():
    cataract = "Cataract causes gradual blur, poor night vision, faded colours, glare and haloes."
    for kind in ("blur", "nightLoss", "fade", "glare", "halo"):
        assert says(kind, cataract), kind
    for kind in ("curtain", "floaters", "flashes", "sideLoss", "tunnel", "centreLoss", "distortion", "nearBlur", "distanceBlur"):
        assert not says(kind, cataract), kind
    # "blur" alone is not which distance: each has to be said
    assert says("distanceBlur", "myopia (short sight) blurs DISTANCE vision")
    assert not says("nearBlur", "myopia (short sight) blurs DISTANCE vision")
    assert not says("centreLoss", "Peripheral vision is lost first"), "which part of the field has to be said"


def test_a_stage_of_field_loss_is_only_what_its_sentence_says():
    # The design lock: glaucoma's sentence is "lost first ... often goes unnoticed", and the
    # tunnel belongs to the conditions whose sentence says "tunnel vision".
    first = "Peripheral vision is lost first; central/reading vision is spared until late, so it often goes unnoticed."
    tunnel = "Constricting isopters (tunnel vision) occur in retinitis pigmentosa and advanced glaucoma and should be flagged."
    assert says("sideLoss", first) and not says("tunnel", first)
    assert says("tunnel", tunnel) and not says("sideLoss", tunnel)
    kinds = {c["id"]: [e["kind"] for e in c["effects"]] for c in load()["conditions"]}
    assert kinds["glaucoma"] == ["sideLoss"], "glaucoma is drawn as its sentence gives it, never as a tunnel"
    assert kinds["advanced-glaucoma"] == ["tunnel"]
    assert "tunnel" in kinds["retinitis-pigmentosa"] and "sideLoss" not in kinds["retinitis-pigmentosa"]
    assert kinds["dry-amd"] == ["centreLoss"] and kinds["wet-amd"] == ["distortion"], "dry and wet AMD are never one picture"
    dry = next(c for c in load()["conditions"] if c["id"] == "dry-amd")
    quotes = [s["quote"] for e in dry["effects"] for s in e["sources"]]
    assert not any(says("distortion", q) for q in quotes), "wet AMD's distortion is never on dry AMD's plate"
    # And the other way round. The card's sentence has two halves; each plate cites its own.
    wet = next(c for c in load()["conditions"] if c["id"] == "wet-amd")
    quotes = [s["quote"] for e in wet["effects"] for s in e["sources"]]
    assert not any(says("centreLoss", q) for q in quotes), "dry AMD's loss is never on wet AMD's plate"
    assert quotes[0] == "wet AMD tends to cause sudden distortion.", "its plate is its own half of the card"
    # Where the distortion is and what it does to a line are said, so they may be drawn.
    assert any(re.search(r"wavy in the centre", q) for q in quotes), "the lines are wavy, in the centre"
    assert any(re.search(r"central distortion", q) for q in quotes)
    # A word about time alone ("sudden", "slowly") makes no line of its own under the plate.
    assert "unseen" not in dry and "unseen" not in wet
    # The picture shows a loss the patient often does not notice: that is said in words.
    glaucoma = next(c for c in load()["conditions"] if c["id"] == "glaucoma")
    assert glaucoma.get("unseen") == ["it often goes unnoticed"]
    assert "not the words" in unseen_fault(glaucoma, "unnoticed until late"), "an option's words are not the sentence's"
    assert "a word for 'sideLoss'" in unseen_fault(glaucoma, "Peripheral vision is lost first"), "the loss is drawn, never unseen"


def test_retinal_detachment_is_its_three_signs_and_what_no_picture_shows():
    rd = next(c for c in load()["conditions"] if c["id"] == "retinal-detachment")
    assert [e["kind"] for e in rd["effects"]] == ["flashes", "floaters", "curtain"], "the card's own order"
    quotes = {e["kind"]: [s["quote"] for s in e["sources"]] for e in rd["effects"]}
    signs = "Flashes, floaters and a progressing shadow/curtain are classic warning signs of retinal detachment."
    assert quotes["flashes"][0] == signs and quotes["floaters"][0] == signs, "one sentence names all three"
    # The curtain's plate is the sentence that also says there is no pain and that the
    # curtain is progressing: a still picture shows neither, so the plate carries the words.
    assert quotes["curtain"][0] == "A painless progressing curtain with peripheral loss suggests retinal detachment needing urgent referral."
    assert rd.get("unseen") == ["painless", "progressing"]
    assert "not the words" in unseen_fault(rd, "painful"), "its sentences say painless, never painful"
    assert "a word for 'curtain'" in unseen_fault(rd, "progressing curtain"), "the curtain is drawn, never unseen"
    # Which way the curtain comes and that floaters come as many are said, so they may be drawn.
    assert any("loss of side vision and a 'curtain' coming across" in q for q in quotes["curtain"]), "the curtain comes across from the side: the stem of the card the plate's sentence explains"
    assert any("a shower of new floaters" in q for q in quotes["floaters"]), "floaters come as a shower"
    assert any("Flashes of light" in q for q in quotes["flashes"]), "a flash is light"
