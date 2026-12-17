#!/usr/bin/env python3
"""Resize the 512 px Eyecon tiles to 256 px for the Studio's slot screens.

The tiles are never redrawn or recoloured: each one is only scaled down (LANCZOS), alpha kept,
and written as WebP beside the originals' folder layout.

    frontend/public/avatar/tiles/<category>/<id>.webp
        -> frontend/public/avatar/tiles-256/<category>/<id>.webp

Usage:
    python tools/avatar/make_tiles_256.py            # write any missing or stale 256 px tile
    python tools/avatar/make_tiles_256.py --force    # rewrite every tile
    python tools/avatar/make_tiles_256.py --check    # exit 1 if any output is missing or older than its source

Idempotent: a tile whose output is newer than its source is left alone. Keyless, no network.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "frontend" / "public" / "avatar" / "tiles"
DST = ROOT / "frontend" / "public" / "avatar" / "tiles-256"
SIZE = 256


def sources() -> list[Path]:
    return sorted(SRC.glob("*/*.webp"))


def target(src: Path) -> Path:
    return DST / src.relative_to(SRC)


def stale(src: Path) -> bool:
    out = target(src)
    return not out.exists() or out.stat().st_mtime < src.stat().st_mtime


def resize(src: Path) -> None:
    out = target(src)
    out.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as im:
        im = im.convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        # alpha_quality 100 keeps the cut-out edges clean; method 6 is the slowest, smallest encode.
        im.save(out, "WEBP", quality=82, method=6, alpha_quality=100)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="write nothing; exit 1 if any output is missing or stale")
    ap.add_argument("--force", action="store_true", help="rewrite every tile")
    args = ap.parse_args()

    srcs = sources()
    if not srcs:
        print(f"no tiles under {SRC}", file=sys.stderr)
        return 1
    todo = [s for s in srcs if args.force or stale(s)]
    if args.check:
        for s in todo:
            print(f"stale: {target(s).relative_to(ROOT)}")
        print(f"{len(todo)} of {len(srcs)} tiles missing or stale")
        return 1 if todo else 0
    for s in todo:
        resize(s)
    print(f"wrote {len(todo)}, kept {len(srcs) - len(todo)} ({len(srcs)} tiles)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
