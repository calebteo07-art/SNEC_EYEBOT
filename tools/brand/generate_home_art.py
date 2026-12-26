#!/usr/bin/env python3
"""Home lobby art via Nano-Banana flash — PAID, go-ahead-gated (design-locks: Home, 2026-12-14).

Nine images: one opaque lobby backdrop and eight keyed game objects. iris.png rides along
as a STYLE reference only (every prompt forbids drawing the character), so the new art shares
her soft 3D toy rendering. Objects render on the canonical chroma green and are keyed to alpha
and normalised to 512² with tools/shared/keying — the same pipeline as generate_poses.py.
Output lands in .tmp/home-art/ for review; --install converts the approved files to WebP under
frontend/public/brand/home/.

Usage:
    python tools/brand/generate_home_art.py --estimate             # prints prompts, NO calls
    python tools/brand/generate_home_art.py --generate [--only chest-closed,lumen-coin]
    python tools/brand/generate_home_art.py --install [--only ...]
"""
import argparse
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # repo root, so `tools.*` resolves by path

from PIL import Image

from tools.avatar import generate_sprites
from tools.shared import keying
from tools.shared.gemini_client import MOCK_MODE

MODEL = generate_sprites.MODELS["flash"]
PROJECT_ROOT = Path(__file__).resolve().parents[2]
TMP_DIR = PROJECT_ROOT / ".tmp" / "home-art"
PUBLIC_DIR = PROJECT_ROOT / "frontend" / "public" / "brand" / "home"

_STYLE = (
    "Use the reference image ONLY as the style guide: match its soft stylised 3D toy rendering, "
    "materials and lighting (matte clay with soft subsurface, rounded bevels, warm key light from "
    "the upper left, gentle cool rim light). Do NOT draw the character from the reference. "
    "Saturated but never neon; accents in bright azure blue and warm gold. "
    "No text, no letters, no numbers, no logos, no watermark."
)
_KEYED = (
    f"A single object, centered, filling most of the frame, on a plain flat solid chroma-green "
    f"({keying.BG_KEY}) background. No glow, no light rays, no cast shadow on the background, no border."
)

# name -> (subject line, aspect ratio or None for the keyed 512² objects)
# CHEST_CLOSED_FROM_OPEN is the one object drawn from another: the first closed chest came back
# as a different chest from the open one, and the ceremony swaps one for the other in place.
ART: dict[str, tuple[str, str | None]] = {
    "lobby-wide": (
        "A cozy miniature diorama of a game-style eye-clinic waiting room, seen from a slight high "
        "angle. Warm cream walls, honey wooden floor, a big round window with soft morning light. On a "
        "counter at the right: a toy-like slit lamp and a phoropter with correct real-world shapes. A "
        "wall eye chart drawn as rows of small simple dots. Potted plants, a shelf of colourful card "
        "decks. The left 60 percent of the picture is calm, simple wall and floor (interface panels "
        "will cover it); details cluster at the right and the edges. No people, no characters.",
        "16:9",
    ),
    "icon-deck": (
        "A small fanned stack of three chunky rounded playing cards; the front card shows a simple "
        "eye symbol with correct proportions (white sclera, blue iris, black round pupil).",
        None,
    ),
    "icon-scope": (
        "A toy-like direct ophthalmoscope with correct real-world anatomy: a cylindrical knurled "
        "handle, a head with a round viewing aperture and a lens dial, and a small brow rest. Silver "
        "and azure blue.",
        None,
    ),
    "icon-tutor": ("A plump glossy speech bubble in azure blue with three white dots inside it.", None),
    "icon-bolt": ("A chunky faceted gold lightning-bolt gem with soft highlights.", None),
    "chest-closed": (
        "A small round-lidded treasure chest with toy proportions: warm gold body, azure blue metal "
        "bands, a white keyhole plate. Closed.",
        None,
    ),
    "chest-open": (
        "A small round-lidded treasure chest with toy proportions: warm gold body, azure blue metal "
        "bands, a white keyhole plate. The lid is open and gold coins are piled inside, a few spilling "
        "over the rim.",
        None,
    ),
    "lumen-coin": (
        "One thick gold coin seen at a slight angle, a simple embossed eye on its face, bevelled rim.",
        None,
    ),
    "streak-flame": (
        "A chunky stylised flame, orange core turning gold at the tips, soft and rounded like a toy.",
        None,
    ),
}


# The wide lobby came back inside a wooden shadow-box frame; the room has to run to the screen edge.
CROP: dict[str, tuple[float, float, float, float]] = {"lobby-wide": (0.03, 0.045, 0.97, 0.955)}
REFERENCE: dict[str, str] = {"chest-closed": "chest-open"}  # name -> the generated image it must match
_SAME_OBJECT = (
    "The exact same treasure chest as the reference image: same gold body, same azure blue riveted "
    "bands, same square white keyhole plate, same proportions, camera angle and rendering. The only "
    "change: the lid is fully closed and no coins are visible. No text, no letters, no watermark."
)


def prompt(name: str) -> str:
    if name in REFERENCE:
        return f"{_SAME_OBJECT} {_KEYED}"
    subject, aspect = ART[name]
    return f"{subject} {_STYLE}" if aspect else f"{subject} {_KEYED} {_STYLE}"


def run_order(names: list[str]) -> list[str]:
    """The names with each one's REFERENCE ahead of it when both are in the run, so an image
    is never drawn from a reference that hasn't been generated yet (or from an older one)."""
    ordered: list[str] = []

    def add(name: str) -> None:
        if name in ordered:
            return
        if REFERENCE.get(name) in names:
            add(REFERENCE[name])
        ordered.append(name)

    for n in names:
        add(n)
    return ordered


def generate_one(name: str) -> Path | None:
    """Render one image (LIVE + PAID); key and normalise the objects. Refuses in MOCK_MODE."""
    if MOCK_MODE:
        raise RuntimeError("generate_one needs a live GEMINI_API_KEY; refusing to fabricate art in MOCK_MODE")
    aspect = ART[name][1]
    iris = generate_sprites.IRIS_REF
    if name in REFERENCE:  # _load_reference reads this module global
        generate_sprites.IRIS_REF = TMP_DIR / f"{REFERENCE[name]}.png"
    try:
        data = generate_sprites.generate_image_bytes(prompt(name), model=MODEL, reference=True, aspect_ratio=aspect)
    finally:
        generate_sprites.IRIS_REF = iris
    if not data:
        print(f"  [{name}] no image generated")
        return None
    img = Image.open(io.BytesIO(data))
    if aspect is None:
        img = keying.normalize_512(keying.despill_green(keying.key_out(img, keying.BG_KEY)))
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
        img = Image.open(src)
        if ART[name][1]:  # backdrops: opaque, capped at 1920 on the long edge
            img = img.convert("RGB")
            if name in CROP:
                w, h = img.size
                l, t, r, b = CROP[name]
                img = img.crop((round(w * l), round(h * t), round(w * r), round(h * b)))
            img.thumbnail((1920, 1920))
        img.save(PUBLIC_DIR / f"{name}.webp", "WEBP", quality=82, method=6)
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
            print(f"- {n}:\n    {prompt(n)}\n")
        return 0
    if args.install:
        return install(names)
    names = run_order(names)
    # Checked before the first paid call: a reference this run won't make and that isn't on disk.
    unmet = [n for n in names if n in REFERENCE and REFERENCE[n] not in names
             and not (TMP_DIR / f"{REFERENCE[n]}.png").exists()]
    if unmet:
        print(f"no reference for {unmet}: add {sorted({REFERENCE[n] for n in unmet})} to --only. NO calls made.")
        return 2
    failed: list[str] = []
    for n in names:
        if REFERENCE.get(n) in failed:  # its reference failed here: an older file on disk would mismatch
            print(f"  [{n}] skipped: its reference {REFERENCE[n]} failed")
            failed.append(n)
        elif generate_one(n) is None:
            failed.append(n)
    if failed:
        print(f"FAILED: {failed}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
