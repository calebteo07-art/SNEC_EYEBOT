"""The home-art generator pays per image, so a run must never spend on an image it can't use.
generate_one is mocked in every test here: no call reaches the image model."""
import sys

import pytest

from tools.brand import generate_home_art as H


def _generate(monkeypatch, tmp_path, *only, fail=()):
    """Run main() in --generate mode with generate_one recorded. `fail` names come back None."""
    calls = []

    def fake(name):
        calls.append(name)
        if name in fail:
            return None
        out = tmp_path / f"{name}.png"
        out.write_bytes(b"png")
        return out

    monkeypatch.setattr(H, "TMP_DIR", tmp_path)
    monkeypatch.setattr(H, "generate_one", fake)
    argv = ["generate_home_art.py", "--generate"] + (["--only", ",".join(only)] if only else [])
    monkeypatch.setattr(sys, "argv", argv)
    return H.main(), calls


def test_a_full_run_generates_every_reference_before_the_image_drawn_from_it(monkeypatch, tmp_path):
    code, calls = _generate(monkeypatch, tmp_path)
    assert code == 0
    assert sorted(calls) == sorted(H.ART)            # every image once
    for name, ref in H.REFERENCE.items():
        assert calls.index(ref) < calls.index(name), calls


def test_only_with_both_still_orders_the_reference_first(monkeypatch, tmp_path):
    code, calls = _generate(monkeypatch, tmp_path, "chest-closed", "lumen-coin", "chest-open")
    assert code == 0
    assert calls == ["chest-open", "chest-closed", "lumen-coin"]


def test_an_image_whose_reference_failed_is_not_drawn_from_a_stale_one(monkeypatch, tmp_path):
    (tmp_path / "chest-open.png").write_bytes(b"an older chest")
    code, calls = _generate(monkeypatch, tmp_path, fail=("chest-open",))
    assert code == 1
    assert "chest-closed" not in calls


def test_a_reference_neither_in_the_run_nor_on_disk_stops_before_any_paid_call(monkeypatch, tmp_path):
    code, calls = _generate(monkeypatch, tmp_path, "lumen-coin", "chest-closed")
    assert code == 2
    assert calls == []


def test_only_the_dependent_image_uses_the_reference_already_on_disk(monkeypatch, tmp_path):
    (tmp_path / "chest-open.png").write_bytes(b"the approved open chest")
    code, calls = _generate(monkeypatch, tmp_path, "chest-closed")
    assert code == 0
    assert calls == ["chest-closed"]


def test_the_docstring_counts_what_art_holds():
    backdrops = [n for n, (_, aspect) in H.ART.items() if aspect]
    assert (len(H.ART), len(backdrops)) == (9, 1)
    assert "Nine images: one opaque lobby backdrop and eight keyed game objects." in " ".join(H.__doc__.split())


def test_generate_refuses_in_mock_mode(monkeypatch):
    monkeypatch.setattr(H, "MOCK_MODE", True)
    with pytest.raises(RuntimeError):
        H.generate_one("icon-bolt")
