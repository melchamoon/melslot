"""Shared game title and credit information for videos and the offline viewer."""

import json
import re
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[3]


def game_labels() -> dict:
    """Use the game's title and credit literals, even for a menu-only rebuild."""
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    credits = (ROOT / "src/credits.ts").read_text(encoding="utf-8")
    bonus = json.loads((ROOT / "src/bonus-tracks.json").read_text(encoding="utf-8"))
    roles = re.findall(r'"([^"\n]+)"\s*\+\s*bonusTracks\.(\w+)\.title', credits)
    if len(roles) != len(bonus) or {key for _, key in roles} != bonus.keys():
        raise ValueError("Missing or duplicated bonus credit in src/credits.ts")

    def literal(source, name):
        match = re.search(r"export const " + name + r'\s*=\s*("[^"\n]+")', source)
        if not match:
            raise ValueError(f"Missing game credit: {name}")
        return json.loads(match[1])

    (title,) = re.findall(r"<title>([^<]+)</title>", page)
    title = unescape(title)
    brand, subtitle = title.split(" ", 1)
    music = re.findall(r'label:\s*"(BGM：[^"\n]+)"', credits)
    if not music:
        raise ValueError("No BGM credits in src/credits.ts")
    # The licensed DRIVE piece belongs with its composer's credits, not
    # under the three seven songs. Reuse the same label and game title.
    (drive,) = [role + bonus[key]["title"] for role, key in roles if key == "driveBonus"]
    (owner,) = [label for label in music if "hitoshi" in label]
    effects = literal(credits, "soundCredit")
    duet = owner + "　" + drive
    with_drive = [duet if label == owner else label for label in music]
    source = literal(credits, "soundSource")
    return {
        "game_title": title,
        "brand": brand,
        "subtitle": subtitle,
        "sound_source": source,
        "sound_host": urlsplit(source).netloc,
        "bonus_lines": "\n".join(role + bonus[key]["title"] for role, key in roles if key != "driveBonus"),
        "credit_lines": "\n".join([*with_drive, effects]),
        "play_credits": "\n".join([*music, effects]),
        "drive_credit": duet,
    }
