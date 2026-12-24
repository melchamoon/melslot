"""Render the cabinet and its lamps into the game's images."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent
sys.path.append(str(ROOT.parent / "live3d"))
from bake import run_blender

PUBLIC = ROOT.parents[1] / "public"
# Pixels for the full width, enough for a phone with three pixels per point.
WIDTH = 1200
SAMPLES = 200
# Where each image goes. Only debug builds contain the posters.
IMAGES = {
    "menu-body": "assets/housing.webp",
    "menu-pillar": "assets/housing-pillar.webp",
    "menu-plume": "assets/housing-plume.webp",
    "menu-rframe": "assets/housing-ring.webp",
    "menu-frame": "assets/housing-frame.webp",
    "menu-nav": "assets/housing-arrow.webp",
    "parts-cap-red": "assets/housing-cap-red.webp",
    "parts-cap-blue": "assets/housing-cap-blue.webp",
    "parts-ball": "assets/housing-lever.webp",
    "parts-seat": "assets/housing-button.webp",
    "whole-body": "posters/housing.webp",
    "whole-pillar": "posters/housing-pillar.webp",
    "whole-plume": "posters/housing-plume.webp",
    "whole-crest": "posters/housing-crest.webp",
}


def digest(*paths):
    total = hashlib.sha256()
    for path in paths:
        total.update(path.name.encode() + b"\0" + path.read_bytes())
    return total.hexdigest()


def record():
    """Remember which sources made the images. The game's tests compare them."""
    sources = sorted([*ROOT.glob("*.py"), ROOT / "panel.jpg"])
    images = {name: digest(PUBLIC / name) for name in sorted(IMAGES.values())}
    text = json.dumps({"sources": digest(*sources), "images": images}, indent=2)
    (ROOT / "rendered.json").write_text(text + "\n")


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        size = str(WIDTH), str(SAMPLES)
        forge = "--python", ROOT / "forge.py", "--", folder, *size
        run_blender(*forge, "menu", "whole", "parts")
        for name, target in IMAGES.items():
            quality = "90" if name.endswith("body") else "82"
            subprocess.run(
                ["cwebp", "-quiet", "-m", "6", "-q", quality, "-alpha_q", quality]
                + [Path(folder) / f"{name}.png", "-o", PUBLIC / target],
                check=True,
            )
    record()
