"""Render the molten metal title pieces into the game's images."""

import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from letters import PIECES

ROOT = Path(__file__).resolve().parent
sys.path.append(str(ROOT.parent / "live3d"))
from bake import run_blender

ASSETS = ROOT.parents[1] / "public" / "assets"
# Image pixels per percent of the LCD's width, enough for a tablet or 5K display.
DENSITY = 14
# Both sevens of the reels stop in the same place, so they share one size.
REEL = ("572", "288")


def encode(source, target, width, quality, alpha):
    subprocess.run(
        ["cwebp", "-quiet", "-m", "6", "-q", str(quality), "-alpha_q", str(alpha)]
        + ["-resize", str(width), "0", source, "-o", target],
        check=True,
    )


def print_reel(source, target):
    """Shrink a seven of the reels into a PNG."""
    small = source.with_suffix(".webp")
    subprocess.run(
        ["cwebp", "-quiet", "-m", "6", "-near_lossless", "60"]
        + ["-resize", *REEL, source, "-o", small],
        check=True,
    )
    subprocess.run(["dwebp", "-quiet", small, "-o", target], check=True)


if __name__ == "__main__":
    names = sys.argv[1:] or list(PIECES)
    if any(name not in PIECES for name in names):
        raise SystemExit("python3 tools/molten/render.py [" + " ".join(PIECES) + "]")
    with TemporaryDirectory() as scratch:
        folder = Path(scratch)
        run_blender("--python", ROOT / "forge.py", "--", folder, *names)
        for name, box in json.loads((folder / "boxes.json").read_text()).items():
            if name.startswith("reel-"):
                color = name.removeprefix("reel-")
                print_reel(folder / f"{name}.png", ASSETS / "reels" / f"7-{color}.png")
                print(f"{name}: run node tools/aim-symbols.ts next")
                continue
            left, top, scale = PIECES[name][1]["window"]
            x, y, width = (scale * part for part in box)
            pixels = round(width * DENSITY)
            encode(folder / f"{name}.png", ASSETS / f"molten-{name}.webp", pixels, 88, 90)
            encode(
                folder / f"{name}-rim.png",
                ASSETS / f"molten-{name}-rim.webp",
                pixels // 2,
                40,
                70,
            )
            print(
                f"{name}: left: {left + x:.2f}cqw; top: {top + y:.2f}cqw; "
                f"width: {width:.2f}cqw;"
            )
