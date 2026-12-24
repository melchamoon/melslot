"""短い停止音の作例。a=低く沈む音、c=沈めてから跳ね上げる音、d=連打。それぞれ第1〜第3停止の3段階がある。

1打ごとに層を混ぜてつぶし、そのあとで長さの形を付ける。先に減衰させてから圧縮すると、頭だけが立って薄く聞こえる。
使い方: python stops.py <出力フォルダー> [a|c|d ...]"""

import os
import sys
import numpy as np
from scipy import signal
from scipy.interpolate import PchipInterpolator
import engine
from engine import *
import lib
from thick import thick

db = lambda x: 10 ** (x / 20)
st = lambda a: np.stack([a, a], 1)


def smi(f):
    return 69 + 12 * np.log2(np.asarray(f, float) / 440)


def path(dur, pts):
    """[(ミリ秒, Hz), …] を音程の曲線にする"""
    t = T(n_(dur)) * 1000
    e = dur * 1000
    q = [p for p in pts if p[0] < e]
    nx = [p for p in pts if p[0] >= e]
    if nx and nx[0][0] > e and q:
        a, b = q[-1], nx[0]
        u = (e - a[0]) / (b[0] - a[0])
        nx = [(e, a[1] * (b[1] / a[1]) ** u)]  # 長さより先の点は、途中で切る
    q = q + nx[:1] if nx else q
    x = np.array([p[0] for p in q], float)
    y = smi([p[1] for p in q])
    if len(x) == 1:
        return np.full(len(t), y[0])
    return np.interp(t, x, y) if len(x) < 3 else PchipInterpolator(x, y)(np.clip(t, x[0], x[-1]))


def low(dur, pts, drv=4.5, asym=0.25):
    """低音。正弦波を強く歪ませ、小さなスピーカーでも聞こえる倍音を作る"""
    s = np.sin(2 * np.pi * np.cumsum(hz(path(dur, pts))) / FS)
    y = np.tanh(s * drv + asym) - np.tanh(asym)
    return st(y / np.abs(y).max())


def voi(dur, pts, shape="sinsq", octs=((0, 1),), uni=5, det=0.1):
    return stack(path(dur, pts), shape, octs, uni, det)


def air(dur, pts, q=0.8, mode="bp"):
    return filt(noise(n_(dur)), hz(path(dur, pts)), q, mode)


def shp(n, hold, rel, a=0.0006, end=0.012):
    t = T(n)
    e = np.clip(t / a, 0, 1) * np.where(t < hold, 1, np.exp(-np.maximum(t - hold, 0) / rel))
    k = min(n, n_(end))
    e[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return e[:, None]


def sh(x, hold, rel, a=0.0006):
    return x * shp(len(x), hold, rel, a)


def nrm(x):
    p = np.sort((x**2).mean(1))
    return x / (np.sqrt(p[-max(1, len(x) // 3) :].mean()) + 1e-9)


def fuse(dur, layers, g, hold, rel, a=0.0006):
    """層を混ぜてつぶし、最後に長さの形を付ける。layers=[(音, 秒, dB), …]"""
    n = n_(dur)
    o = np.zeros((n, 2))
    for x, at, gain in layers:
        i = n_(at) if at > 0 else 0
        k = min(len(x), n - i)
        if k > 0:
            o[i : i + k] += (nrm(x) * db(gain))[:k]
    return np.tanh(o * g) / np.tanh(g) * shp(n, hold, rel, a)


def seq(*it, choke=0.004):
    """(打音, 秒, dB) を並べる。次の打音が始まったら前の音を切る"""
    L = max(n_(at) * (at > 0) + len(x) for x, at, _ in it)
    o = np.zeros((L, 2))
    ts = sorted(at for _, at, _ in it)
    for x, at, g in it:
        i = n_(at) if at > 0 else 0
        nx = [t for t in ts if t > at + 1e-6]
        x = x * db(g)
        if nx and choke:
            c = n_(nx[0] - at) + n_(choke)
            if c < len(x):
                x = x[:c].copy()
                k = min(c, n_(choke))
                x[-k:] *= np.linspace(1, 0, k)[:, None]
        o[i : i + len(x)] += x
    return o


def over(*it):
    L = max((n_(at) if at > 0 else 0) + len(x) for x, at, _ in it)
    o = np.zeros((L, 2))
    for x, at, g in it:
        i = n_(at) if at > 0 else 0
        o[i : i + len(x)] += x * db(g)
    return o


def click(f=5200, d=0.004, dur=0.03):
    return sh(air(dur, [(0, f * 1.3), (dur * 1000, f * 0.7)], 0.7), 0, d)


K = [
    (0, 330),
    (10, 280),
    (20, 222),
    (30, 170),
    (40, 143),
    (55, 118),
    (70, 92),
    (90, 80),
    (150, 70),
]  # 手本に多い「250Hz前後から80Hzへ約0.08秒」の沈み方


def kickb(pts=K, dur=0.2, hold=0.09, rel=0.035, g=1.6, mid=-8, snap=-9, skin=-13):
    m = [(t, f * 2.02) for t, f in pts]
    return fuse(
        dur,
        [
            (low(dur, pts), 0, 0),
            (low(dur, m, 6), 0, mid),
            (sh(air(dur, [(0, 1500), (dur * 1000, 320)], 0.7), 0.03, 0.05), 0, skin),
            (click(), 0, snap),
        ],
        g,
        hold,
        rel,
    )


def A(i):  # ドゥン：低音だけ。止めるたびに深く、長く沈む
    P = [
        [(0, 460), (10, 250), (22, 176), (40, 128), (70, 92), (110, 72), (180, 58), (320, 49)],
        [(0, 500), (12, 262), (28, 180), (55, 130), (100, 92), (160, 68), (240, 56), (420, 49)],
        [(0, 560), (14, 280), (36, 188), (80, 140), (150, 104), (240, 74), (340, 54), (480, 42), (700, 36.7)],
    ][i]
    dur = [0.42, 0.56, 0.8][i]
    hold = [0.12, 0.18, 0.255][i]
    rel = [0.055, 0.072, 0.09][i]
    lo = low(dur, P, 5.5, 0.35)
    md = low(dur, [(t, f * 2.0) for t, f in P], 7, 0.5)
    bd = low(dur, [(0, 900), (14, 330), (45, 215), (130, 170), (400, 150)], 5, 0.4)
    ru = sh(air(dur, [(0, 900), (200, 260), (dur * 1000, 150)], 0.6), hold * 0.6, rel * 1.3)
    main = fuse(
        dur,
        [
            (lo, 0, 0),
            (sh(md, hold * 0.8, rel), 0, -7),
            (sh(bd, 0.05, 0.05), 0, -6),
            (ru, 0, -10),
            (sh(air(dur, [(0, 5200), (140, 700)], 0.7), 0.004, 0.03), 0, -15),
            (air(dur, [(0, 8000), (180, 4200), (dur * 1000, 2400)], 0.5, "lp"), 0, [-13, -14, -17][i]),
        ],
        1.7,
        hold,
        rel,
    )
    pre = kickb([(0, 420), (10, 240), (24, 165), (45, 118), (70, 90)], 0.09, 0.05, 0.02, 1.6, -8, -12)
    x = [main, main, seq((pre, 0, -2), (main, 0.07, 0))][i]  # 打音の数は増やさず、深さと長さで段階を付ける
    return room(x, [0.3, 0.38, 0.5][i], 0.13, 0.7, 1.3), (0.74, 0.21, 0.05), dict(crest=5.5, w=0.95)


def C(i):  # ドゥイッ：いったん沈めてから跳ね上げる。普段の停止音と同じ動きを太くしたもの
    V = [
        [
            (0, 1150),
            (12, 720),
            (28, 400),
            (44, 760),
            (58, 520),
            (76, 430),
            (94, 520),
            (114, 700),
            (134, 960),
            (156, 1300),
            (178, 1750),
            (230, 3300),
        ],
        [
            (0, 1500),
            (14, 820),
            (30, 400),
            (48, 980),
            (66, 480),
            (92, 330),
            (120, 430),
            (152, 720),
            (186, 1200),
            (222, 1950),
            (252, 2900),
            (310, 5200),
        ],
        [
            (0, 1900),
            (16, 900),
            (36, 390),
            (56, 1250),
            (80, 460),
            (118, 262),
            (160, 300),
            (205, 520),
            (255, 1000),
            (305, 1950),
            (345, 3300),
            (410, 6400),
        ],
    ][i]
    L = [
        [(0, 380), (12, 240), (30, 165), (60, 112), (110, 84), (200, 73)],
        [(0, 430), (14, 250), (36, 165), (80, 108), (150, 72), (280, 49)],
        [(0, 520), (14, 280), (40, 180), (90, 118), (170, 78), (280, 52), (420, 37)],
    ][i]
    dur = [0.3, 0.42, 0.58][i]
    hold = [0.145, 0.225, 0.325][i]
    rel = [0.024, 0.026, 0.03][i]
    v_ = over(
        (voi(dur, V, "sinsq", ((0, 1), (-12, 0.45)), 5, 0.09), 0, 0),
        (voi(dur, V, "pulse", ((0, 1), (12, 0.35)), 7, 0.15), 0, -6),
    )
    a_ = air(dur, [(t, f * 3) for t, f in V], 1.2)
    main = fuse(
        dur,
        [(low(dur, L, 4.5), 0, -1.5), (v_, 0, -1), (sh(a_, hold, rel), 0, -11), (click(6000), 0, -9)],
        1.7,
        hold,
        rel,
    )
    pre = fuse(
        0.09,
        [
            (low(0.09, [(0, 360), (12, 220), (30, 150), (56, 100)]), 0, 0),
            (voi(0.09, [(0, 1700), (14, 900), (34, 480), (56, 380)], "sinsq", ((0, 1), (-12, 0.4))), 0, -2),
            (click(), 0, -10),
        ],
        1.7,
        0.05,
        0.016,
    )
    x = [main, seq((pre, 0, -2), (main, 0.06, 0)), seq((pre, 0, -2.5), (pre, 0.056, -1.5), (main, 0.112, 0))][i]
    return (
        room(x, [0.26, 0.32, 0.42][i], 0.16, 1.0, 0.9),
        [(0.36, 0.52, 0.12), (0.34, 0.5, 0.16), (0.35, 0.47, 0.18)][i],
        dict(crest=6, w=1.0),
    )


def D(i):  # ダダダン：低音は落ち、高音は上がる打音を 54ミリ秒おきに連打し、低い一打で止める
    s = 0.054
    lo = [(0, 320), (7, 236), (16, 184), (27, 142), (40, 110), (54, 84)]

    def hit(j=0, dur=0.07, h=0.047):
        return fuse(
            dur,
            [
                (low(dur, lo, 4.8), 0, 0),
                (low(dur, [(t, f * 2) for t, f in lo], 7, 0.4), 0, -8),
                (
                    voi(
                        dur,
                        [(0, 520), (8, 820), (17, 1300), (28, 1900), (54, 1700)],
                        "sinsq",
                        ((0, 1), (-12, 0.6)),
                        5,
                        0.1,
                    ),
                    0,
                    -6,
                ),
                (click(6200), 0, -6),
                (sh(air(dur, [(0, 5200), (70, 1500)], 0.7), 0.006, 0.018), 0, -8),
            ],
            2.0,
            h,
            0.009,
        )

    def last(dur, hold, rel, P):
        return fuse(
            dur,
            [
                (low(dur, P, 5, 0.3), 0, 0),
                (low(dur, [(t, f * 2) for t, f in P], 7, 0.4), 0, -7),
                (sh(air(dur, [(0, 3800), (90, 900), (400, 300)], 0.6, "lp"), 0.02, 0.07), 0, -6),
                (click(5200), 0, -6),
            ],
            2.0,
            hold,
            rel,
        )

    e = [
        last(0.27, 0.085, 0.036, [(0, 420), (10, 250), (24, 170), (50, 112), (90, 84), (200, 73)]),
        last(0.34, 0.11, 0.046, [(0, 470), (12, 262), (30, 174), (64, 110), (120, 74), (260, 49)]),
        last(0.44, 0.15, 0.062, [(0, 540), (14, 290), (36, 190), (80, 122), (150, 80), (260, 52), (420, 37)]),
    ][i]
    n = [1, 3, 6][i]
    x = seq(*[(hit(), j * s, -2.2 + j * (1.4 / max(1, n))) for j in range(n)], (e, n * s, 0.6))
    return room(x, [0.22, 0.28, 0.38][i], 0.12, 0.95, 0.9), (0.62, 0.27, 0.11), dict(crest=5, w=1.0)


def room(x, t60, wet, bright, size):
    return verb(x, t60, wet, bright, size, hp=190)


def sh3(x):
    P = (np.abs(np.fft.rfft(x, axis=0)) ** 2).sum(1)
    f = np.fft.rfftfreq(len(x), 1 / FS)
    q = np.array([P[(f > 25) & (f < 200)].sum(), P[(f >= 200) & (f < 2000)].sum(), P[f >= 2000].sum()])
    return q / q.sum()


def sat(x, p):
    return np.tanh(x / (np.sqrt(np.sort((x**2).mean(1))[-max(1, len(x) // 4) :].mean()) + 1e-9) * p)


def liven(x):
    e = lib.env(x, hop=88, win=882)
    w = np.where(e > e.max() * 10 ** (-20 / 20))[0]
    return x[w[0] * 88 : (w[-1] + 1) * 88 + 441]


def crestof(x):
    y = liven(x)
    return 20 * np.log10(np.abs(y).max() / np.sqrt((y**2).mean()))


SETS = dict(a=A, c=C, d=D)


def one(key, i):
    """帯域比と左右の広がりを整え、波高率が目安に届くまで全体を歪ませる"""
    engine.reseed(500 + ord(key) * 7 + i)
    engine.TGT = None
    x, tg, o = SETS[key](i)
    x = dc(x)
    M_, S_ = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    S_ = (S_ - signal.sosfilt(signal.butter(2, 150, "lowpass", fs=FS, output="sos"), S_)) * o["w"]
    x = np.stack([M_ + S_, M_ - S_], 1)
    if o.get("hp"):
        x = signal.sosfilt(signal.butter(3, 420, "highpass", fs=FS, output="sos"), x, axis=0)
    L, Mi, H_ = split(x, 200, 2000)
    g = np.zeros(3)
    t = np.array(tg) / sum(tg)
    for _ in range(14):
        y = L * db(g[0]) + Mi * db(g[1]) + H_ * db(g[2])
        s = sh3(sat(y, 0.8))
        g = np.clip(g + 0.6 * 10 * np.log10(t / (s + 1e-4)), -10, 10)
        g -= g.mean() * 0.35
    p = 0.45
    y = sat(L * db(g[0]) + Mi * db(g[1]) + H_ * db(g[2]), p)
    while crestof(y[::2]) > o["crest"] and p < 3.2:
        p *= 1.12
        y = sat(L * db(g[0]) + Mi * db(g[1]) + H_ * db(g[2]), p)
    y = tail(y, -44, 0.03)
    y = signal.resample_poly(y, 1, FS // SR, axis=0)
    return np.asarray(y / np.abs(y).max() * 0.86, np.float32)


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for key in sys.argv[2:] or SETS:
        for i in range(3):
            y = one(key, i)
            lib.save(f"{out}/{key}{i + 1}.wav", y)
            print(key, i + 1, thick(y), flush=True)
