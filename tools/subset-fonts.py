"""Subset the bundled display fonts to the characters the game uses.

Run from the repository root with the original font files in one directory:
  uvx --with brotli --from fonttools python tools/subset-fonts.py <fonts-dir>

Russo One reserves its font name, so the subset is renamed and its digits are
made equal width for counters. DSEG7 also
reserves its name and ships unmodified as the author's WOFF2 file.
"""

import sys
from pathlib import Path

from fontTools import subset

root = Path(__file__).resolve().parent.parent
source = Path(sys.argv[1])
ascii_text = "".join(chr(c) for c in range(0x20, 0x7F))
used = set(ascii_text)
for path in [root / "index.html", *sorted((root / "src").rglob("*.ts"))]:
    used.update(path.read_text(encoding="utf-8"))
game_text = "".join(sorted(c for c in used if c.isprintable() or c == "\u3000"))
# The shared text faces also serve JSON captions, CSS content and the poster.
for path in [*sorted((root / "src").rglob("*.json")),
             *sorted((root / "src").rglob("*.css")),
             root / "tools" / "introduction" / "poster.ts"]:
    used.update(path.read_text(encoding="utf-8"))
shared_text = "".join(sorted(c for c in used if c.isprintable() or c == "\u3000"))
# Keep the technique face small, including the supplied subset's revival text.
move_source = (root / "src" / "engine" / "hold-story.ts").read_text(encoding="utf-8")
move_text = move_source.split("export const moves = [", 1)[1].split("] as const", 1)[0]
fonts = {
    "reggaeone.woff2": ("ReggaeOne-Regular.ttf", move_text + "復活！必殺ライブチャレンジライブで必殺技を決めろ！成功でボーナス！？必殺ゲージ", None),
    "rocknroll.woff2": ("RocknRollOne-Regular.ttf", game_text, None),
    "sign.woff2": ("RussoOne-Regular.ttf", ascii_text + "×", "Melslot Sign"),
    "noto-sans-jp.woff2": ("NotoSansJP[wght].ttf", shared_text, None),
    "noto-serif-jp.woff2": ("NotoSerifJP[wght].ttf", shared_text, None),
}


def tabular_digits(font):
    """Give 0-9 the widest digit's advance, centring each outline in it."""
    cmap = font.getBestCmap()
    names = [cmap[ord(c)] for c in "0123456789"]
    metrics = font["hmtx"].metrics
    widest = max(metrics[n][0] for n in names)
    glyf = font["glyf"]
    for n in names:
        advance, lsb = metrics[n]
        shift = (widest - advance) // 2
        glyph = glyf[n]
        if shift and glyph.numberOfContours > 0:
            glyph.coordinates.translate((shift, 0))
            glyph.recalcBounds(glyf)
        metrics[n] = (widest, lsb + shift)


selected = sys.argv[2:] or fonts.keys()
for name in selected:
    original, text, family = fonts[name]
    options = subset.Options()
    options.flavor = "woff2"
    # Retain vertical substitutions for the poster's Japanese headline and
    # copy, as well as the variable fonts' other layout features.
    options.layout_features = ["*"] if name.startswith("noto-") else ["kern", "palt", "liga"]
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    font = subset.load_font(str(source / original), options)
    if name.startswith("noto-"):
        missing = set(map(ord, text)) - font.getBestCmap().keys()
        if missing:
            raise ValueError(f"{name}: missing characters {''.join(map(chr, sorted(missing)))}")
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    if family:
        # Counters tick through digits; Russo One has no tnum feature.
        tabular_digits(font)
        table = font["name"]
        for record in list(table.names):
            if record.nameID in (1, 3, 4, 16):
                table.setName(family, record.nameID, record.platformID,
                              record.platEncID, record.langID)
            elif record.nameID == 6:
                table.setName(family.replace(" ", "") + "-Regular", 6,
                              record.platformID, record.platEncID, record.langID)
    out = root / "public" / "fonts" / name
    subset.save_font(font, str(out), options)
    print(name, out.stat().st_size, "bytes")
