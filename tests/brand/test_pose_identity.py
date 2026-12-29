"""Every pose the app shows is the Iris of iris.png, not a lookalike.

The old cheer.webp was a different character: a green-tinged, wrinkled body standing on a dark
ragged shadow, shown at every moment a student succeeded. Both faults are measurable.
"""
import re
from pathlib import Path

import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "frontend" / "public" / "brand"
POSES = sorted((BRAND / "poses").glob("*.webp"))


def _look(path: Path) -> tuple[float, float]:
    """(how pink the lower body is, the share of near-black in her bottom edge)."""
    im = Image.open(path).convert("RGBA")
    px = im.load()
    x0, y0, x1, y1 = im.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox()
    w, h = x1 - x0, y1 - y0
    skin = [px[x, y] for y in range(y0 + h * 68 // 100, y0 + h * 90 // 100, 2)
            for x in range(x0 + w // 4, x0 + w * 3 // 4, 2) if px[x, y][3] > 200]
    foot = [px[x, y] for y in range(y0 + h * 85 // 100, y1) for x in range(x0, x1) if px[x, y][3] > 120]
    pink = sum(p[0] - p[1] for p in skin) / len(skin)
    dark = sum(sum(p[:3]) < 200 for p in foot) / len(foot)
    return pink, dark


def test_there_are_poses_to_check():
    assert {p.stem for p in POSES} >= {"wave", "groove"}


@pytest.mark.parametrize("path", POSES, ids=lambda p: p.stem)
def test_pose_is_our_iris(path):
    pink, dark = _look(path)
    ours, _ = _look(BRAND / "iris.png")
    assert pink > ours * 0.8, f"{path.name}: skin is {pink:.0f} pink against Iris's {ours:.0f}"
    assert dark < 0.02, f"{path.name}: {dark:.0%} of her base is a baked-in shadow"


def test_every_pose_the_app_asks_for_exists():
    src = "\n".join(p.read_text(encoding="utf8") for p in (ROOT / "frontend" / "src").rglob("*.ts*"))
    asked = set(re.findall(r"/brand/poses/([\w-]+\.webp)", src))
    assert asked, "no pose found in the source: the pattern has drifted"
    assert asked <= {p.name for p in POSES}
