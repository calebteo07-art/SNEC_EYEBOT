#!/usr/bin/env python3
"""Eyecon Studio bay backdrops via Nano-Banana flash — PAID, go-ahead-gated (design-locks: Eyecon Studio).

Two opaque backdrops of the toy spaceship's fitting bay, one per orientation. iris.png rides along
as a STYLE reference only (every prompt forbids drawing the character), so the bay shares the
soft 3D toy rendering of Home's lobby (generate_home_art.py). The turntable, console, banner, cursor
and Iris are drawn by the page on top, so the paintings leave those places calm.
Output lands in .tmp/studio-art/ for review; --install converts the approved files to WebP under
frontend/public/brand/studio/.

Usage:
    python tools/brand/generate_studio_art.py --estimate             # prints prompts, NO calls
    python tools/brand/generate_studio_art.py --generate [--only bay-wide]
    python tools/brand/generate_studio_art.py --install [--only ...]
"""
import argparse
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # repo root, so `tools.*` resolves by path

from PIL import Image

from tools.avatar import generate_sprites
from tools.shared.gemini_client import MOCK_MODE

MODEL = generate_sprites.MODELS["flash"]
PROJECT_ROOT = Path(__file__).resolve().parents[2]
TMP_DIR = PROJECT_ROOT / ".tmp" / "studio-art"
PUBLIC_DIR = PROJECT_ROOT / "frontend" / "public" / "brand" / "studio"

_STYLE = (
    "Use the reference image ONLY as the style guide: match its soft stylised 3D toy rendering and "
    "materials (matte clay with soft subsurface, rounded bevels, chunky toy proportions). Do NOT draw "
    "the character from the reference. Lighting: a dark, cool scene lit by hard-edged light panels and "
    "one crisp cone of white light from above; saturated deep navy and azure blues with small warm gold "
    "accents; never neon, no haze, no fog, no lens flare, no bokeh. "
    "No text, no letters, no numbers, no logos, no watermark, no people, no characters."
)
_BAY = (
    "the inside of a toy spaceship's fitting bay, like a chunky children's toy playset seen straight on "
    "from eye level. Deep navy blue wall panels with rounded seams and small round rivets, a few thin "
    "hard-edged light strips set into the panels in bright azure. A large round iris-aperture bay door "
    "(closed, made of curved overlapping blades in a thick bevelled ring) is set into the back wall. "
    "A smooth dark blue deck floor with a few simple inlaid lines."
)

# name -> (subject, aspect ratio). The page draws the turntable over the floor in front of the door,
# and its roster console over the calm part, so the details stay where nothing covers them.
ART: dict[str, tuple[str, str]] = {
    "bay-wide": (
        f"A wide view of {_BAY} The round bay door is centred at about 25 percent from the left edge, "
        "its bottom edge just above the floor. The floor in front of the door is empty and plain. "
        "The right 55 percent of the picture is calm, simple wall and floor (interface panels will "
        "cover it); small details sit only at the top edge and the far right edge.",
        "16:9",
    ),
    "bay-tall": (
        f"A tall view of {_BAY} The round bay door is centred horizontally in the upper third of the "
        "picture, its bottom edge just above the floor. The floor in front of the door is empty and "
        "plain. The lower 55 percent of the picture is calm, simple floor and lower wall (interface "
        "panels will cover it).",
        "9:16",
    ),
}


def prompt(name: str) -> str:
    return f"{ART[name][0]} {_STYLE}"


def generate_one(name: str) -> Path | None:
    """Render one backdrop (LIVE + PAID). Refuses in MOCK_MODE."""
    if MOCK_MODE:
        raise RuntimeError("generate_one needs a live GEMINI_API_KEY; refusing to fabricate art in MOCK_MODE")
    data = generate_sprites.generate_image_bytes(prompt(name), model=MODEL, reference=True, aspect_ratio=ART[name][1])
    if not data:
        print(f"  [{name}] no image generated")
        return None
    img = Image.open(io.BytesIO(data))
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    out = TMP_DIR / f"{name}.png"
    img.save(out)
    print(f"  [{name}] saved {out} ({img.size[0]}x{img.size[1]})")
    return out


def install(names: list[str]) -> int:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    missing = 0
    for name in names:
        src = TMP_DIR / f"{name}.png"
        if not src.exists():
            print(f"  [{name}] not generated yet: {src}")
            missing += 1
            continue
        img = Image.open(src).convert("RGB")
        img.thumbnail((1920, 1920))  # opaque, capped at 1920 on the long edge
        img.save(PUBLIC_DIR / f"{name}.webp", "WEBP", quality=80, method=6)
        print(f"  [{name}] installed ({(PUBLIC_DIR / f'{name}.webp').stat().st_size:,} bytes)")
    return 1 if missing else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--estimate", action="store_true")
    mode.add_argument("--generate", action="store_true")
    mode.add_argument("--install", action="store_true")
    ap.add_argument("--only", default="", help="comma-separated names")
    args = ap.parse_args()
    names = [n for n in args.only.split(",") if n] or list(ART)
    unknown = [n for n in names if n not in ART]
    if unknown:
        print(f"unknown name(s): {unknown}; known: {list(ART)}")
        return 2
    if args.estimate:
        print(f"ESTIMATE: {len(names)} image(s) via {MODEL} (style reference = iris.png). NO calls made.\n")
        for n in names:
            print(f"- {n} ({ART[n][1]}):\n    {prompt(n)}\n")
        return 0
    if args.install:
        return install(names)
    failed = [n for n in names if generate_one(n) is None]
    if failed:
        print(f"FAILED: {failed}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
