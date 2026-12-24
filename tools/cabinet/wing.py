"""The silver wing cabinet.

"menu" is the machine of the game, whose top holds the menu. "whole" has the crown
of the real machine instead. "parts" are the pieces that the game moves by itself."""

import math
from pathlib import Path

import numpy as np

from kit import Kit
from shapes import beside, bezier, box, inset, mirror, poly, profile

ROOT = Path(__file__).resolve().parent
SIDES = (list, mirror)

LCD = (8.9, 16.9, 82.2, 46.2375)
REELS = (19, 69.6, 62, 26.4)
STOPS = (33.4, 50, 66.6)
ARROWS = (28.2, 50, 71.8)
LOWER = [
    (8.0, 133.6),
    (92.0, 133.6),
    (95.6, 137.6),
    (92.2, 163.2),
    (88.6, 166.5),
    (11.4, 166.5),
    (7.8, 163.2),
    (4.4, 137.6),
]
# Inner and outer edge of the left pillar as (y, x).
INNER = profile(
    [
        (6, 15),
        (11, 12),
        (15, 8.6),
        (18, 7.2),
        (40, 6.9),
        (60, 7.0),
        (63.6, 8.6),
        (68.4, 13.4),
        (73.4, 15.3),
        (83.4, 15.2),
        (92.4, 12),
        (99.6, 9.4),
        (108, 8.4),
    ]
)
OUTER = profile(
    [
        (-4, 1.3),
        (12, 1.2),
        (40, 1.7),
        (56, 1.9),
        (68, 1.1),
        (80, 1.1),
        (92, 2.6),
        (108, 5.0),
    ]
)


class Paint:
    def __init__(self, kit):
        self.black = kit.gloss("#0a0b0f")
        self.satin = kit.solid("#14161c", rough=0.42, coat=0.3, grain=0.25)
        self.chrome = kit.solid("#e6ebf2", metal=1, rough=0.07)
        self.smoked = kit.solid("#5b626e", metal=1, rough=0.12)
        self.silver = kit.solid("#cfd6e0", metal=1, rough=0.2)
        self.pewter = kit.solid("#9aa3b2", metal=1, rough=0.26)
        self.pearl = kit.solid("#f6f9ff", metal=0.2, rough=0.25, coat=1.0)
        self.void = kit.solid("#0b0c10", rough=0.7)
        self.glass = kit.solid("#0a0404", rough=0.12, coat=1.0)


# ---- feathers ----


def shine(floor, fade, centre, reach, sharp):
    """Light inside a vane: thin lit edges and a bright streak along the shaft."""

    def glow(t, q):
        edge = floor + 0.55 * abs(q) ** 6
        edge += 0.12 * abs(math.sin(math.pi * 1.5 * (q + 1)))
        streak = 1.25 * math.exp(-((q / 0.14) ** 2))
        streak *= max(0, 1 - abs(t - centre) / reach) ** sharp
        return edge * (1.25 - fade * t) + streak

    return glow


def vane(kit, paint, side, spine, width, group, power, glow, quill, metal, dots, top):
    """A clear vane with a metal shaft, two pearl lines and three points of light."""
    resin = kit.resin(group, "#93a5ba", power, 0.5, 0.92, 0.03, soft=True)
    lamp = kit.lens(group, "#e6eef8", 0.55, 0.05, 4.5, 0.4)
    kit.feather(
        side(spine),
        width,
        0.42,
        resin,
        group,
        ribs=3,
        rib=0.21,
        ridge=1.4,
        glow=glow,
    )
    shaft = beside(spine, quill, lambda t: 0.52)
    taper = lambda t: 0.32 * (1 - max(0, (t - 0.55) / 0.45) ** 1.8) + 0.025
    kit.feather(side(shaft), taper, 0.9, metal, ridge=2)
    for q in (-0.35, 0.35):
        height = lambda t: 0.42 * width(t) * (1 - abs(q) ** 1.4) + 0.06
        line = beside(spine, lambda t: q * width(t), height)[2:26]
        hair = lambda t: 0.072 * math.sin(math.pi * min(1, t * 0.9 + 0.08)) + 0.01
        kit.feather(side(line), hair, 0.9, paint.pearl, ridge=2, across=5)
    spots = [(side([spine[i]])[0], r) for i, r in dots]
    kit.beads([(p[0], p[1], r) for p, r in spots], lamp, top, group)


def pillars(kit, paint, whole):
    top = 8.5 if whole else 14.6
    ys = np.linspace(top, 107, 110)
    glow = shine(0.07, 0.8, 0.36, 0.42, 1.5)
    outline = [(INNER(y), y) for y in ys] + [(OUTER(y) + 1.6, y) for y in ys[::-1]]
    back = kit.reflector("pillar", 0.12, 1.9)
    for side in SIDES:
        kit.extrude(side(outline), -7.5, 1.0, back, 0.1, group="pillar")
        for k in range(17):
            y = 111.5 - k * 6.1
            wide = math.exp(-(((y - 85.6) / 13) ** 2))
            rise = 13.5 + 2.5 * wide
            if not whole and y - rise < 13.5:
                if y < 20:
                    continue
                rise = y - 13.5
            a = (INNER(y) + 0.2, y, -1.2)
            b = (OUTER(y - rise) - 0.2, y - rise, 0.6)
            across = a[0] - b[0]
            spine = bezier(
                a,
                (a[0] - across * 0.55, y - rise * 0.1, 1.0),
                (b[0] + across * 0.16, y - rise * 0.42, 1.8),
                b,
                30,
            )
            width = lambda t, w=1.95 + 0.45 * wide: (
                w
                * (0.5 + 0.5 * math.sin(math.pi * min(1, t * 1.15 + 0.1)))
                * (1 - max(0, (t - 0.5) / 0.5) ** 2.4)
                + 0.05
            )
            vane(
                kit,
                paint,
                side,
                spine,
                width,
                "pillar",
                1.75,
                glow,
                lambda t: -(width(t) + 0.18),
                paint.pewter,
                ((5, 0.44), (9, 0.38), (13, 0.3)),
                2.0,
            )
        ys_edge = np.linspace(12 if whole else 15, 107, 90)
        inner = side([(INNER(y) + 0.5, y) for y in ys_edge])
        outer = side([(INNER(y) - 0.45, y) for y in ys_edge])
        kit.extrude(inner + outer[::-1], -7, 9.8, paint.black, 0.42, 4)
        kit.tube([(x, y, 0) for x, y in outer], 0.26, 2.6, paint.chrome)


def plume(kit, paint, start, end, count, root, tip, flow, wide, z):
    """A row of feathers above the LCD, from the middle outwards on both sides.

    Each function takes 0 for the feather in the middle and 1 for the outermost."""
    glow = shine(0.09, 0.6, 0.45, 0.5, 1.3)
    for side in SIDES:
        for k in range(count):
            u = k / (count - 1)
            x, low, high, d = start + (end - start) * u, root(u), tip(u), flow(u)
            level = z + 1.3 * (1 - u)
            spine = bezier(
                (x, low, level - 1.2),
                (x - d * 0.12, low - (low - high) * 0.52, level + 0.9),
                (x - d * 0.5, low - (low - high) * 0.86, level + 1.7),
                (x - d, high, level + 0.6),
                32,
            )
            width = lambda t, w=wide(u): (
                w
                * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.15 + 0.1)))
                * (1 - max(0, (t - 0.5) / 0.5) ** 2.1)
                + 0.04
            )
            vane(
                kit,
                paint,
                side,
                spine,
                width,
                "plume",
                1.9,
                glow,
                lambda t: 1.08 * width(t),
                paint.silver,
                ((11, 0.3), (15, 0.34), (19, 0.26)),
                level + 2.1,
            )


# ---- top ----


def menu(kit, paint):
    """The black window of the counters and the buttons of the game's menu."""
    case = [(1.0, 1.2), (99.0, 1.2), (99.0, 14.9), (1.0, 14.9)]
    kit.extrude(poly(case, [3, 3, 0.8, 0.8]), -8, 10, paint.satin, 0.6, 4)
    back = kit.reflector("plume", 0.16, 1.7)
    kit.extrude(
        poly(inset(case, 0.7), [2.4, 2.4, 0.6, 0.6]), 1.4, 0.9, back, 0.1, group="plume"
    )
    plume(
        kit,
        paint,
        31.0,
        8.0,
        9,
        lambda u: 15.0,
        lambda u: 1.7,
        lambda u: 5.0 + 1.2 * u,
        lambda u: 2.0,
        3.0,
    )
    rim = [
        poly(case, [3, 3, 0.8, 0.8]),
        poly(inset(case, 0.7), [2.4, 2.4, 0.5, 0.5]),
    ]
    kit.extrude(rim, 2.0, 4.6, paint.chrome, 0.25, 3)
    window = [
        (27.5, 1.5),
        (72.5, 1.5),
        (76.0, 7.6),
        (72.5, 14.3),
        (27.5, 14.3),
        (24.0, 7.6),
    ]
    frame = [poly(inset(window, -0.75), 1.6), poly(window, 1.1)]
    kit.extrude(frame, 4.4, 3.4, paint.chrome, 0.32, 4)
    pane = kit.solid("#030406", rough=0.5, coat=0.05, coat_rough=0.2)
    shader = pane.node_tree.nodes["Principled BSDF"]
    shader.inputs["Specular IOR Level"].default_value = 0.16
    kit.extrude(poly(window, 1.1), 4.4, 2.6, pane, 0.2)
    for x in (6.6, 82.0, 93.4):
        button(kit, paint, x)


def button(kit, paint, x):
    r, y, z = 4.95, 7.7, 6.6
    ring = [(r, 0), (r, 0.9), (r * 0.92, 1.25), (r * 0.84, 0.9), (r * 0.82, 0.2)]
    face = [(r * 0.82, 0.3), (r * 0.66, 0.8), (r * 0.5, 0.75), (0, 0.6)]
    kit.lathe(ring, x, y, paint.chrome, z)
    kit.lathe(face, x, y, paint.black, z, smooth=60)


def crown(kit, paint):
    """Feathers across the whole width and two lit chevrons in the middle."""
    back = kit.reflector("plume", 0.16, 1.7)
    fan = [(50, 5.0), (40, 4.0), (24, 4.2), (10, 6.2), (6.5, 15.4), (50, 15.4)]
    for side in SIDES:
        kit.extrude(side(poly(fan, 0.4)), -4.5, 1.6, back, 0.1, group="plume")
    plume(
        kit,
        paint,
        45.5,
        9.6,
        13,
        lambda u: 15.6 - 0.8 * u,
        lambda u: 2.6 - 1.2 * math.sin(math.pi * min(1, u * 1.1)) - 0.5 * u**3,
        lambda u: 5.5 + 3.4 * u,
        lambda u: 2.1 + 0.3 * u,
        1.0,
    )
    for side in SIDES:
        arm = bezier(
            (49, 13.6, 5.2), (36, 15.0, 6.2), (20, 15.2, 5.6), (8.2, 12.2, 3.6), 50
        )
        thick = lambda t: (
            0.95 * (1 - 0.55 * t) * (1 - max(0, (t - 0.75) / 0.25) ** 1.6) + 0.03
        )
        kit.feather(side(arm), thick, 0.75, paint.silver)
        arm = bezier(
            (48, 11.6, 5.2), (37, 13.0, 6.2), (27, 13.3, 5.6), (19, 11.9, 4.4), 40
        )
        kit.feather(side(arm), lambda t: 0.6 * (1 - t) ** 0.8 + 0.03, 0.8, paint.chrome)
    chevron(kit, paint, 14.2, 23.0, 2.7, 1.12, 5.6)
    chevron(kit, paint, 9.0, 12.2, 2.5, 0.92, 6.8)
    gem = [(50, 10.7), (52.5, 13.9), (50, 17.0), (47.5, 13.9)]
    kit.extrude(poly(inset(gem, -0.6), 0.25), 8.0, 1.7, paint.chrome, 0.35, 4)
    milk = kit.lens("crest", "#d3dae4", 0.0, 0.34, 2.4, 0.4)
    kit.extrude(poly(gem, 0.15), 9.2, 0.9, milk, 0.45, 3, group="crest")


def chevron(kit, paint, bottom, reach, top, wide, z):
    resin = kit.resin("crest", "#a9b9ca", 2.6, 0.4, 0.35, 0.05)
    lamp = kit.lens("crest", "#eef3fa", 0.55, 0.05, 5.5, 0.4)
    width = lambda t: (
        wide * (1 - 0.2 * t) * (1 - max(0, (t - 0.45) / 0.55) ** 1.7) + 0.03
    )
    glow = lambda t, q: (
        (0.3 + 1.25 * math.exp(-((q / 0.42) ** 2)) + 0.35 * abs(q) ** 6)
        * (1.15 - 0.35 * t)
    )
    seat = lambda t: (
        (width(t) + 1.25 * (1 - 0.55 * t)) * (1 - max(0, (t - 0.9) / 0.1) ** 2 * 0.9)
    )
    for side in SIDES:
        rise = bottom - top
        spine = bezier(
            (50, bottom, z + 1.2),
            (50 - reach * 0.34, bottom - rise * 0.55, z + 1.3),
            (50 - reach * 0.66, bottom - rise * 0.86, z + 1.0),
            (50 - reach, top, z),
            44,
        )
        lifted = lambda d: side([(x, y, height + d) for x, y, height in spine])
        kit.feather(lifted(-0.5), seat, 0.25, paint.black, ridge=2)
        for q in (1, -1):
            edge = beside(
                spine,
                lambda t: q * (width(t) + 0.62 * (1 - 0.6 * t)),
                lambda t: 0.35,
            )
            taper = lambda t: 0.4 * (1 - 0.75 * t) + 0.03
            kit.feather(side(edge), taper, 1.0, paint.silver, ridge=2)
        kit.feather(
            lifted(0.45),
            width,
            0.55,
            resin,
            "crest",
            ribs=3,
            rib=0.12,
            ridge=1.5,
            glow=glow,
        )
        spots = [
            (*side([spine[i]])[0][:2], 0.4 - 0.14 * i / 43) for i in range(9, 37, 4)
        ]
        kit.beads(spots, lamp, z + 2.0, "crest")


# ---- middle ----


def body(kit, paint, whole):
    ys = np.linspace(9, 106, 90)
    left = [(OUTER(y) + 1.3, y) for y in ys if whole or y > 14]
    left += [(5, 108), (2.6, 114), (2.4, 129), (4.0, 134), (5.0, 160)]
    left += [(4.0, 166), (2.0, 172), (3.0, 173.6)]
    top = [(92, 6.5), (80, 5), (20, 5), (8, 6.5)] if whole else []
    kit.extrude(left + mirror(left)[::-1] + top, -13, 6, paint.satin, 0.6)


def screens(kit, paint):
    """The LCD and the window of the reels with the ring of light around it."""
    x, y, w, h = LCD
    ring = lambda d, r: box(x - d, y - d, w + 2 * d, h + 2 * d, r)
    kit.extrude([ring(1.75, 2.2), ring(1.3, 1.8)], -3, 4.5, paint.chrome, 0.2)
    kit.slope(ring(1.35, 1.8), 1.3, ring(0, 0.7), -2.2, paint.black)
    dark = ("#0d0f14", 0.0, 0.16, 1.0)
    kit.plate(ring(0, 0.7), -2.2, kit.lens("lcd", *dark), "lcd")

    x, y, w, h = REELS
    ring = lambda d, r: box(x - d, y - d, w + 2 * d, h + 2 * d, r)
    kit.extrude([ring(3.2, 3.4), ring(2.75, 3.0)], -5, 6.6, paint.chrome, 0.2)
    outline = [
        (0, -2, 0.4),
        (0.05, 0.6, 0.8),
        (0.3, 1.2, 0.35),
        (0.6, 1.42, 0.8),
        (0.75, 1.45, 2.4),
        (0.9, 1.42, 0.8),
        (1.2, 1.2, 0.35),
        (1.45, 0.6, 0.8),
        (1.5, -2, 0.4),
    ]
    resin = kit.resin("rframe", "#a9b9ca", 2.6, 0.5, 0.75)
    edge = lambda d: ring(2.75 - d, 3.0 - d * 0.85)
    kit.ribbed(edge, outline, resin, "rframe", 2.0, 0.45)
    kit.extrude([ring(1.25, 1.7), ring(0.95, 1.4)], -5, 6.2, paint.chrome, 0.12)
    kit.slope(ring(0.95, 1.4), 0.9, ring(0, 0.6), -3.4, paint.black)
    kit.plate(ring(0, 0.6), -3.4, kit.lens("reel", *dark), "reel")


def arrows(kit, paint):
    """Double arrows that point from each reel to its stop button."""
    shelf = [(12, 98.9), (88, 98.9), (92, 107), (8, 107)]
    kit.extrude(poly(shelf, 1), -8, 6.4, paint.black, 0.4)
    smoke = kit.lens("nav", "#0d0f14", 0.0, 0.16, 3.0, 0.4)
    for x in ARROWS:
        for y, w in ((100.6, 6.6), (102.4, 4.6)):
            shape = [
                (x - w, y - 1.0125),
                (x - w + 1.9, y - 1.0125),
                (x, y + 0.35),
                (x + w - 1.9, y - 1.0125),
                (x + w, y - 1.0125),
                (x, y + 1.75),
            ]
            kit.extrude(poly(shape, 0.12), -1.4, 0.9, smoke, 0.22, group="nav")
            rim = [poly(inset(shape, -0.3), 0.15), poly(shape, 0.12)]
            kit.extrude(rim, -1.4, 0.75, paint.pewter, 0.1)


def deck(kit, paint):
    """The desk with the counters, the lever, the stop buttons and the lock."""
    section = [
        (103.9, -4.4, 8.0),
        (104.3, -2.8, 6.8),
        (113.2, 7.0, 2.6),
        (113.9, 7.8, 2.0),
        (114.8, 8.1, 1.9),
        (121, 7.4, 2.2),
        (127.4, 6.2, 3.0),
        (129.6, 4.6, 3.8),
        (130.8, 0.5, 4.6),
        (131.2, -6, 5.2),
    ]
    rows = []
    for y, z, x in section:
        bow = 0.4 if y < 106 else 1.9
        row = [
            (50 + (50 - x) * v, y + (1 - v * v) * bow, z - 2.2 * abs(v) ** 6)
            for v in np.linspace(-1, 1, 61)
        ]
        rows.append([(x, y, -9), *row, (100 - x, y, -9)])
    kit.sheet(rows, paint.black, smooth=28)
    lip = [
        (50 + 47.9 * v, 114.5 + (1 - v * v) * 1.9, 7.9 - 2.2 * abs(v) ** 6)
        for v in np.linspace(-1, 1, 60)
    ]
    kit.tube(lip, 0.42, 0, paint.chrome)
    low = [
        (50 + (x - 50) * 0.972, y + 13.9 - 0.4 * (1 - ((x - 50) / 48) ** 2), z - 2.4)
        for x, y, z in lip
    ]
    kit.tube(low, 0.3, 0, paint.smoked)

    counter = poly([(28.5, 105.6), (71.5, 105.6), (74.5, 113.0), (25.5, 113.0)], 1.2)
    kit.extrude(counter, 0.6, 2.6, paint.black, 0.35)
    kit.tube([(x, y, 0) for x, y in counter], 0.2, 3.1, paint.smoked, closed=True)
    for x, w in ((37.6, 15.4), (63.6, 7.6)):
        kit.extrude(box(x, 107.1, w, 4.4, 0.5), 3.3, 0.12, paint.glass, 0.05)

    for side in SIDES:
        arm = bezier(
            (23, 119.6, 7.4), (17, 118.2, 7.8), (9, 118.0, 7.6), (3.2, 116.6, 6.0), 30
        )
        kit.feather(
            side(arm), lambda t: 1.6 * (1 - t) ** 0.7 + 0.04, 0.42, paint.silver
        )
    island = [(21.5, 116.9), (78.5, 116.9), (74.5, 129.2), (25.5, 129.2)]
    corners = [1.2, 1.2, 3.2, 3.2]
    rim = [poly(inset(island, -1.5), [2, 2, 4.4, 4.4]), poly(island, corners)]
    kit.extrude(rim, 4, 5.6, paint.silver, 0.7, 4)
    kit.extrude(poly(island, corners), 4, 3.8, kit.gloss("#08090c"), 0.3)

    r = 4.1
    ring = [(1.5, 0), (1.5, 0.35), (1.42, 0.7), (1.3, 0.9), (1.2, 0.8), (1.12, 0.2)]
    for x in STOPS:
        outline = [(r * a, b) for a, b in ring] + [(r * 1.1, -0.6)]
        kit.lathe(outline, x, 123.0, paint.chrome, 7.8)
        kit.lathe([(r * 1.1, -0.6), (0, -0.6)], x, 123.0, paint.black, 7.8)
    r = 4.2
    ring = [(1.5, 0), (1.5, 0.4), (1.4, 0.8), (1.22, 0.9), (1.1, 0.4), (0.8, 0.2)]
    kit.lathe([(r * a, b) for a, b in ring], 11.6, 123.2, paint.chrome, 7.4)
    kit.lathe([(r * 0.8, 0.2), (0, 0.2)], 11.6, 123.2, paint.black, 7.4)
    kit.lathe([(r * 0.34, 0.2), (r * 0.34, r)], 11.6, 123.2, paint.chrome, 7.4)
    r = 2.4
    ring = [(1, 0), (1, 0.5), (0.86, 0.8), (0.7, 0.75), (0.66, 0.3), (0, 0.3)]
    kit.lathe([(r * a, b) for a, b in ring], 91.4, 122.6, paint.chrome, 7.2)
    slot = box(91.4 - r * 0.12, 122.6 - r * 0.42, r * 0.24, r * 0.84, 0.05)
    kit.extrude(slot, 7.5, 0.05, kit.solid("#030304", rough=0.9), 0.01)
    for i in range(3):
        y = 121.2 + i * 2.1
        end = 80.0 - i * 0.7
        vent = [(end, y), (86.6, y), (86.6, y + 1.1), (end - 0.4, y + 1.1)]
        kit.extrude(poly(vent, 0.4), 6.9, 0.8, paint.smoked, 0.3)


def base(kit, paint):
    """The lit picture at the bottom, its frame and the grille."""
    ring = lambda d, r=2.0: poly(inset(LOWER, d), r)
    kit.extrude([ring(-1.0), ring(0)], -8, 8.6, paint.chrome, 0.35)
    outline = [
        (0, -3, 0.4),
        (0.05, 0.2, 0.9),
        (0.42, 1.3, 0.32),
        (0.9, 1.75, 0.6),
        (1.2, 1.9, 2.8),
        (1.5, 1.75, 0.6),
        (1.98, 1.3, 0.32),
        (2.35, 0.2, 0.9),
        (2.4, -3, 0.4),
    ]
    resin = kit.resin("frame", "#a9b9ca", 2.6, 0.5, 0.75)
    edge = lambda d: ring(d, 2.0 - d * 0.2)
    kit.ribbed(edge, outline, resin, "frame", 2.8, 0.7)
    kit.extrude([ring(2.4, 1.5), ring(2.8, 1.35)], -8, 8.3, paint.chrome, 0.15)
    kit.slope(ring(2.8, 1.35), 0.2, ring(3.5, 1.1), -2.2, paint.void)
    film = ROOT / "panel.jpg"
    kit.picture(ring(3.3, 0.8), film, -2.2, (0.497, 0.355), 1.12, "panel")

    foot = [(6.7, 167.5), (93.3, 167.5), (97.2, 172.4)]
    foot += [(96.0, 173.6), (4.0, 173.6), (2.8, 172.4)]
    kit.extrude(poly(foot, 1.0), -8, 7, paint.black, 0.8, 4)
    grille = poly([(10.2, 168.9), (89.8, 168.9), (91.4, 172.3), (8.6, 172.3)], 0.8)
    kit.extrude(grille, -1.2, 0.5, kit.net("#7d8592", 0.38, 1.15, 0.2), 0.15)
    rim = poly([(9.8, 168.4), (90.2, 168.4), (92.1, 172.8), (7.9, 172.8)], 1.1)
    kit.extrude([rim, grille], -1.2, 1.1, paint.smoked, 0.2)


def parts(kit, paint):
    """The caps of the stop buttons, the ball of the lever and the debug button."""
    r = 4.1
    angles = np.linspace(0, math.pi / 2, 12)
    dome = [(r, -0.5), (r, 0.72)]
    dome += [(r * math.cos(a), 0.72 + 0.88 * math.sin(a)) for a in angles]
    for x, color in zip(STOPS, ("#8a1322", "#0b3f9c")):
        cap = kit.lens("stops", color, 0.15, 0.2, 2.2, 0.8)
        kit.lathe(dome, x, 123.0, cap, 7.8, "stops", smooth=60)
    kit.ball(11.6, 123.2, 4.2, paint.black, 7.4 + 4.2 * 1.35)
    button(kit, paint, 18.0)


def build(variant):
    kit = Kit()
    kit.light()
    kit.camera()
    paint = Paint(kit)
    if variant == "parts":
        parts(kit, paint)
        return kit
    whole = variant == "whole"
    body(kit, paint, whole)
    pillars(kit, paint, whole)
    screens(kit, paint)
    arrows(kit, paint)
    deck(kit, paint)
    base(kit, paint)
    (crown if whole else menu)(kit, paint)
    return kit
