"""Every 512 px Eyecon tile has a 256 px, alpha-carrying counterpart (tools/avatar/make_tiles_256.py)."""
from pathlib import Path

import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "frontend" / "public" / "avatar" / "tiles"
DST = ROOT / "frontend" / "public" / "avatar" / "tiles-256"
TILES = sorted(SRC.glob("*/*.webp"))


def test_tile_library_is_present():
    assert len(TILES) == 83


@pytest.mark.parametrize("src", TILES, ids=lambda p: f"{p.parent.name}/{p.stem}")
def test_each_tile_has_a_256_counterpart(src):
    out = DST / src.relative_to(SRC)
    assert out.exists(), f"missing {out.relative_to(ROOT)} (run tools/avatar/make_tiles_256.py)"
    with Image.open(out) as im:
        assert im.size == (256, 256)
        assert "A" in im.getbands(), "alpha channel dropped"


def test_no_orphan_256_tiles():
    extra = {p.relative_to(DST) for p in DST.glob("*/*.webp")} - {p.relative_to(SRC) for p in TILES}
    assert not extra
