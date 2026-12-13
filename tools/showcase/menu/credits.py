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
    bonus = (ROOT / "src/bonus-track.ts").read_text(encoding="utf-8")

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
    source = literal(credits, "soundSource")
    return {
        "game_title": title,
        "brand": brand,
        "subtitle": subtitle,
        "sound_source": source,
        "sound_host": urlsplit(source).netloc,
        "reel_source": literal(credits, "reelSource"),
        "bonus_title": literal(bonus, "bonusTitle"),
        "credit_lines": "\n".join([*music, literal(credits, "soundCredit")]),
    }
