"""役割ごとの作例。採用した音と検討した案から、作り方の違うものを選んだ。
使い方: python recipes.py <出力フォルダー> [作例の名前...]"""

import os
import sys
import engine
from engine import *
from lib import save
from parts import *
from targets import tgt
from thick import thick

CUES = {}


def cue(f):
    CUES[f.__name__] = f
    return f


@cue
def lever_a():
    p = [(0, m("Ab4")), (0.028, m("Ab3") - 3), (0.27, m("Ab4") + 7, 1.3)]
    b = slide(p, 0.27, "sinsq", 0.12, uni=5, det=0.1)
    s = slide(p, 0.27, "saw", 0.09, octs=((0, 1), (12, 0.7)), uni=7)
    w = rush(0.24, 500, 6500, 1.1, 1.2, False)
    k = kick(0.1, 260, 85, 0.012, 0.035, 0.8, 2.6)
    return master(
        space(lay((b, 0, 0), (s, 0, -5), (w, 0, -5), (k, 0, -3), (tick(0.03, 5200), 0, -6)), 0.35, 0.22, 1.0, 0.7),
        0.55,
        7,
    )


def coins(times, lo, up=34, g=0):
    return roll(
        lambda i: lay(
            (zap(lo + [0, 5, 2, 7][i % 4], up, 0.02, 0.085, 0.045), 0, 0), (tick(0.045, 7800, 0.7, 0.013), 0, -3)
        ),
        times,
    )


@cue
def bell_a():
    st = 0.042
    me = run(
        ["Ab4", "C5", "Eb5", "F5", "Ab5"] * 2 + ["C6"],
        st,
        0.075,
        "sinsq",
        0.045,
        octs=((-12, 0.35), (0, 1), (12, 0.6)),
        uni=5,
        det=0.1,
    )
    be = run(["Ab5", "C6", "Eb6", "F6", "Ab6"] * 2 + ["C7"], st, 0.14, "bell", 0.06, octs=((0, 1),), uni=3, det=0.05)
    c = coins([i * 0.063 for i in range(7)], m("Eb4"))
    return master(
        space(
            lay(
                (me, 0, 0),
                (be, 0, -5),
                (c, 0, -2),
                (roll(lambda i: kick(0.06, 240, 110, 0.01, 0.022, 0.2, 2), [0, 0.126, 0.252, 0.378]), 0, -8),
            ),
            0.4,
            0.2,
            1.15,
            0.8,
        ),
        0.55,
        7,
    )


def bigland(root, rise=0.42, hold=0.9, frm=-17, vib=0.3):  # 急上昇→高音で保持
    n = rise + hold
    a = slide(
        [(0, root + frm), (rise, root, 0.75)],
        n,
        "saw",
        0.75,
        octs=((-12, 0.7), (0, 1), (12, 0.6)),
        h=rise + hold * 0.35,
        uni=7,
        det=0.14,
    )
    b = keen(root, hold, 0.004, 0.55, 0.25, vib)
    return lay((drive(a, 2.2), 0, 0), (b, rise * 0.9, -1))


@cue
def sesstrong_a():
    ts = [0, 0.06, 0.12, 0.18, 0.24]
    k = roll(
        lambda i: lay(
            (kick(0.1, 520, 58, 0.02, 0.045, 0.9, 3.4), 0, 0),
            (slide([(0, m("Ab5") + i * 2), (0.055, m("Ab4") + i * 2)], 0.07, "saw", 0.04), 0, -2),
        ),
        ts,
    )
    t0 = 0.31
    x = lay(
        (k, 0, 0),
        (boom(1.0, 300, 42, 0.3, 1.2), t0, 2),
        (slide([(0, m("Ab4")), (1.0, m("Ab6"), 1.3)], 1.0, "saw", 0.5, h=0.2), t0, 0),
        (slide([(0, m("Eb7")), (0.95, m("Eb5"), 0.7)], 0.95, "saw", 0.42, octs=((0, 1), (12, 0.4))), t0, -2),
        (
            tone(m("Ab5"), 0.9, "sinsq", 0.35, octs=((-12, 0.7), (0, 1), (7, 0.7), (12, 0.8)), uni=7, bend=-6, bt=0.03),
            t0,
            0,
        ),
        (guitar([m("Ab2"), m("Eb3"), m("Ab3")], 1.0), t0, -1),
        (crash(1.2, 0.34), t0, -6),
    )
    return master(space(x, 1.0, 0.28, 1.1, 1.4), 0.62, 9.5)


@cue
def navi_a():
    f = lambda i: slide(
        [(0, m("D7") + 8), (0.022, m("D6") - (0 if i else 2)), (0.4 if i else 0.07, m("D6") + (4 if i else 0), 1.2)],
        0.4 if i else 0.075,
        "saw",
        0.13 if i else 0.05,
        octs=((-12, 0.5), (0, 1), (5, 0.8), (12, 0.6)),
        uni=7,
        det=0.12,
    )
    x = lay(
        (drive(roll(f, [0, 0.078]), 2), 0, 0),
        (roll(lambda i: kick(0.07, 420, 95, 0.014, 0.028, 0.8, 2.5), [0, 0.078]), 0, -4),
        (roll(lambda i: tick(0.06, 7500, 0.6, 0.018), [0, 0.078]), 0, -6),
    )
    return master(space(pingpong(x, 0.075, 0.35, 0.22, 3), 0.5, 0.26, 1.15, 0.9), 0.55, 7.5)


@cue
def talk_a():
    p = lay(
        (tone(m("Eb5"), 0.05, "sinsq", 0.028, octs=((-12, 0.5), (0, 1), (12, 0.3)), uni=5, bend=-9, bt=0.012), 0, -2),
        (
            tone(m("Ab5"), 0.17, "sinsq", 0.055, octs=((-12, 0.5), (0, 1), (12, 0.35)), uni=5, bend=-7, bt=0.014),
            0.038,
            0,
        ),
    )
    w = rush(0.14, 900, 5200, 0.8, 1.0, False)
    return master(
        chorus(
            space(
                lay((p, 0, 0), (w, 0, -7), (kick(0.05, 210, 130, 0.008, 0.018, 0.1, 1.5), 0, -8)), 0.28, 0.26, 1.0, 0.7
            ),
            8,
            2,
            1,
            0.35,
        ),
        0.5,
        5,
    )


def fill(ts, fs):
    return roll(lambda i: lay((tom(fs[i], 0.24, 0.1), 0, 0), (snare(0.12, 210, 0.035), 0, -4)), ts)


@cue
def part_a():
    st = [0, 0.1, 0.2]
    r = [0, 5, 7]
    f = lambda i: lay(
        (
            slide(
                [(0, m("D6") + r[i]), (0.03, m("D5") + r[i]), (0.12, m("D5") + r[i] + 2)],
                0.13,
                "saw",
                0.08,
                octs=((-12, 0.8), (0, 1), (7, 0.6), (12, 0.6)),
            ),
            0,
            1,
        ),
        (guitar([m("D3") + r[i], m("A3") + r[i], m("D4") + r[i]], 0.13, 0.5), 0, -3),
        (kick(0.12, 520, 56, 0.02, 0.05, 0.9, 3.4), 0, 0),
    )
    t0 = 0.32
    x = lay(
        (roll(f, st), 0, 0),
        (boom(1.1, 320, 42, 0.33, 1.2), t0, 2),
        (
            drive(
                slide(
                    [(0, m("D5") - 5), (0.16, m("D6"), 0.7), (1.2, m("D6") + 2)],
                    1.2,
                    "saw",
                    0.55,
                    octs=((-12, 0.8), (0, 1), (7, 0.6), (12, 0.7)),
                    h=0.35,
                ),
                2.2,
            ),
            t0,
            2,
        ),
        (slide([(0, m("A7")), (1.0, m("A5"), 0.7)], 1.0, "saw", 0.4, octs=((0, 1), (12, 0.4))), t0, -4),
        (guitar([m("D3"), m("A3"), m("D4"), m("A4")], 1.6), t0, -1),
        (keen(m("D7"), 1.1, 0.004, 0.5, 0.25, 0.3), t0 + 0.14, -3),
        (crash(1.5, 0.42), t0, -5),
        (sparkle(0.8, (0, 7, 12), m("D6"), 30), t0 + 0.3, -9),
    )
    return master(space(x, 1.0, 0.28, 1.12, 1.4), 0.62, 10)


@cue
def vwin_a():
    ts = [0, 0.065, 0.13, 0.195]
    k = roll(
        lambda i: lay(
            (kick(0.11, 560, 56, 0.02, 0.045, 0.9, 3.4), 0, 0),
            (zap(m("D6"), 24, 0.012, 0.08, 0.04, "saw", ((-12, 0.6), (0, 1)), 7), 0, -3),
        ),
        ts,
    )
    t0 = 0.27
    dur = 1.9
    ky = slide(
        [(0, m("D5")), (0.13, m("A7") - 7, 0.7), (dur, m("A7") - 7)],
        dur,
        "saw",
        1.4,
        octs=((-12, 0.7), (0, 1), (12, 0.5)),
        s=0.6,
        h=1.0,
        uni=7,
        det=0.12,
    )
    ke = keen(m("D7"), dur, 0.003, 1.2, 0.6, 0.35)
    ha = keen(m("A7"), dur, 0.003, 1.2, 0.5, 0.3, ((0, 1),))
    x = lay(
        (k, 0, 0),
        (drive(ky, 2.2), t0, 2),
        (ke, t0 + 0.1, 1),
        (ha, t0 + 0.1, -6),
        (chord(m("D4"), dur, (0, 7, 12, 19), 1.1, h=0.6), t0, -2),
        (guitar([m("D3"), m("A3"), m("D4")], dur), t0, -4),
        (boom(1.2, 320, 40, 0.35, 1.2), t0, 1),
        (sub(m("D2"), dur, 1.0, 10), t0, 0),
        (crash(1.8, 0.6), t0, -6),
        (noise(n_(dur)) * 0.5 * ad(n_(dur), 0.002, 1.2, 0.4)[:, None], t0, -13),
    )
    return master(space(x, 0.9, 0.24, 1.15, 1.3), 0.62, 10.5, end=2.45, fade=0.2)


@cue
def revive_a():
    s = 0.34
    su = slide([(0, m("D4")), (s, m("D6"), 2.0)], s, "saw", 9, s=1) * np.linspace(0.05, 1, n_(s))[:, None] ** 1.5
    t0 = s + 0.075
    x = lay(
        (su, 0, -3),
        (rush(s, 500, 9500, 0.8, 2.0, True), 0, -3),
        (boom(1.0, 340, 40, 0.3, 1.2), t0, 2),
        (kick(0.25, 600, 46, 0.025, 0.1, 1, 3.8), t0, 1),
        (guitar([m("D3"), m("A3"), m("D4"), m("A4")], 1.1), t0, 1),
        (bigland(m("D7"), 0.12, 0.7, -14), t0, 0),
        (crash(1.1, 0.32), t0, -5),
    )
    return master(space(x, 0.7, 0.2, 1.1, 1.2), 0.62, 10, end=1.35, fade=0.12)


@cue
def fail_a():
    n = 0.95
    p = slide(
        [(0, m("D5")), (0.09, m("C#5") - 1), (n, m("D3") - 3, 0.7)],
        n,
        "saw",
        0.42,
        octs=((-12, 0.9), (0, 1), (12, 0.3)),
        det=0.22,
    )
    p = filt(p, curve(len(p), [(0, 5200), (n, 380)], 0.6), 1.0)
    th = lay((kick(0.4, 260, 38, 0.04, 0.16, 0.3, 3), 0, 0), (boom(0.9, 180, 36, 0.26, 0.5, 0.3), 0, 0))
    return master(
        space(lay((p, 0, 0), (rush(0.8, 5000, 300, 0.8, 0.5, False), 0, -8), (th, 0.42, 1)), 1.1, 0.36, 0.7, 1.7),
        0.55,
        7.5,
    )


@cue
def gaugemax_a():
    ar = run(
        ["D5", "F#5", "A5", "D6", "F#6", "A6", "D7"],
        0.045,
        0.13,
        "saw",
        0.07,
        octs=((-12, 0.8), (0, 1), (12, 0.5)),
        uni=7,
        grow=0.6,
        bend=-3,
        bt=0.012,
    )
    t0 = 0.32
    x = lay(
        (ar, 0, 0),
        (roll(lambda i: kick(0.1, 520, 58, 0.02, 0.045, 0.9, 3.4), [0, 0.08, 0.16, 0.24]), 0, -1),
        (rush(0.32, 1000, 9500, 0.8, 1.4, True), 0, -5),
        (boom(1.0, 310, 42, 0.3, 1.2), t0, 2),
        (bigland(m("D7"), 0.12, 1.0, -12), t0, 1),
        (chord(m("D5"), 1.1, (0, 7, 12, 16), 0.5), t0, -1),
        (guitar([m("D3"), m("A3"), m("D4")], 1.2), t0, -2),
        (crash(1.3, 0.4), t0, -5),
        (sparkle(0.8, (0, 4, 7, 12), m("D6"), 32), t0 + 0.2, -8),
    )
    return master(space(x, 1.0, 0.28, 1.12, 1.4), 0.62, 10)


@cue
def train_d():  # タムのフィルに、最後の2打だけ床を踏むような低音を足す
    s = 0.104
    f = fill([0, s * 2, s * 3, s * 4, s * 5, s * 6, s * 7], [200, 200, 170, 150, 130, 115, 100])
    t0 = s * 8
    k = lay((kick(0.3, 500, 48, 0.03, 0.13, 1, 3.6), s * 6, -4), (kick(0.3, 500, 44, 0.03, 0.15, 1, 3.8), s * 7, -2))
    x = space(lay((f, 0, 0), (k, 0, -2)), 0.18, 0.09, 0.9, 0.9)
    return master(x, 0.6, 9, end=t0 + 0.10, fade=0.10)


@cue
def wait_c():  # 途中で切られる待ち時間の音。余韻を頭へ折り返し、どの繰り返しも同じ波形にする
    step, dur = 0.15, 4.2
    n = n_(step)
    o = np.zeros((n * 2, 2))
    for i, (q, g) in enumerate((("F2", 1.0), ("F3", 0.8))):
        p = m(q) + 9 * np.exp(-T(n) / 0.012)
        t = E(stack(p, "sinsq", ((0, 1), (12, 0.55), (19, 0.12)), 5, 0.06), 0.003, 0.022, h=0.03)
        body = filt(noise(n), 430, 1.1, "bp") * np.exp(-T(n) / 0.02)[:, None]
        x = drive(lay((t, 0, 0), (body, 0, -9)), 2.0) * g
        np.add.at(o, (n_(i * step) + np.arange(len(x))) % len(o), x)
    y = master(np.tile(o, (int(np.ceil(dur * FS / len(o))) + 2, 1)), 0.12, 4, width=0.7, fade=0.01, thr=-90)
    s = int(round(step * 2 * SR))  # 圧縮が落ち着いた2周目から切り出す
    y = y[s : s + int(dur * SR)].copy()
    y[: SR // 1000] *= np.linspace(0, 1, SR // 1000)[:, None] ** 1.5
    return gate(y, 0.005)


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or CUES:
        engine.reseed(7)
        engine.TGT = tgt(name)
        y = CUES[name]()
        save(f"{out}/{name}.wav", y)
        print(name, thick(y), flush=True)
