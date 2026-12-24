"""音色の部品。打撃、弦、シンバル、上昇音などを engine.py の波形から組み立てる。"""

import numpy as np
from numba import njit
from scipy import signal
import engine
from engine import *


def nz(x, db=0.0):
    w = n_(0.04)
    p = (x**2).mean(1)
    c = signal.fftconvolve(p, np.ones(w) / w, "same") if len(p) > w else np.array([p.mean()])
    return x / np.sqrt(max(c.max(), 1e-12)) * 0.2 * 10 ** (db / 20)


def lay(*it):
    """(音, 秒, dB) を重ねる"""
    return mix(*[(nz(x, db), at, 1.0) for x, at, db in it])


def E(x, a, d, s=0.0, h=0.0):
    n = len(x)
    k = np.ones(n)
    r = max(1, int(n * 0.28))
    k[-r:] = np.cos(np.linspace(0, np.pi / 2, r)) ** 1.2 if n > n_(0.2) else 1
    return gate(x * (ad(n, a, d, s, h) * k)[:, None])


def zap(lo, up=38, tau=0.017, dur=0.1, dec=0.05, shape="sinsq", octs=((0, 1), (12, 0.45)), uni=3, det=0.12):
    n = n_(dur)
    return E(stack(lo + up * np.exp(-T(n) / tau), shape, octs, uni, det), 0.0008, dec)


def tone(
    k,
    dur,
    shape="saw",
    dec=0.25,
    a=0.002,
    s=0.0,
    h=0.0,
    octs=((-12, 0.5), (0, 1), (12, 0.5)),
    uni=7,
    det=0.13,
    bend=0.0,
    bt=0.05,
    vib=0.0,
):
    n = n_(dur)
    p = np.full(n, float(k)) + bend * np.exp(-T(n) / bt)
    if vib:
        p = p + vib * np.sin(2 * np.pi * 6.2 * T(n)) * np.clip(T(n) / 0.25, 0, 1)
    return E(stack(p, shape, octs, uni, det), a, dec, s, h)


def run(notes, step, dur, shape="sinsq", dec=0.09, octs=((0, 1), (12, 0.5)), uni=3, det=0.1, bend=0, grow=0.0, **k):
    o = np.zeros((1, 2))
    N = len(notes)
    for i, q in enumerate(notes):
        if q is None:
            continue
        g = 1 + grow * (i / (max(1, N - 1)))
        o = add(
            o,
            tone(m(q) if isinstance(q, str) else q, dur, shape, dec, octs=octs, uni=uni, det=det, bend=bend, **k),
            i * step,
            g,
        )
    return o


def tick(dur=0.03, f=7000, q=0.8, dec=0.007):
    n = n_(dur)
    return E(filt(noise(n), f, q, "bp"), 0.0004, dec)


def slide(
    pts,
    dur,
    shape="saw",
    dec=0.4,
    octs=((-12, 0.6), (0, 1), (12, 0.6)),
    uni=7,
    det=0.17,
    a=0.003,
    s=0.0,
    h=0.0,
    k=1.0,
    lfo=None,
):
    n = n_(dur)
    p = curve(n, pts, k)
    if lfo:
        kind, r0, r1, dep = lfo
        r = np.linspace(r0, r1, n)
        ph = np.cumsum(r) / FS
        p = p + dep * (np.sign(np.sin(2 * np.pi * ph)) if kind == "sq" else (2 * (ph % 1) - 1))
    return E(stack(p, shape, octs, uni, det), a, dec, s, h)


def chord(root, dur, ints=(0, 7, 12), dec=0.5, shape="saw", drv=2.4, cut=6500, **k):
    n = n_(dur)
    o = np.zeros((n, 2))
    for i in ints:
        o += stack(np.full(n, float(root + i)), shape, ((-12, 0.35), (0, 1)), 7, 0.12)
    return filt(E(drive(nz(o, 6), drv), 0.002, dec, **k), curve(n, [(0, cut), (dur, cut * 0.35)], 0.6), 0.8, "lp")


@njit(cache=True)
def _ks(exc, p, fb, br, n):
    b = exc.copy()
    o = np.empty(n)
    L = len(b)
    j = 0
    for i in range(n):
        v = b[j]
        nx = b[(j + 1) % L]
        o[i] = v
        b[j] = fb * ((1 - br) * v + br * nx)
        j = (j + 1) % L
    return o


def guitar(notes, dur, mute=0.0, drv=9.0, strum=0.006, bend=0.0):
    """弦の合成 → 強い歪み → 箱鳴り。左右で別々に弾いて広げる"""
    n = n_(dur)
    out = np.zeros((n, 2))
    for c in (0, 1):
        s = np.zeros(n)
        for i, q in enumerate(notes):
            f = float(hz(q + (0.06 if c else -0.05)))
            P = int(FS / f)
            e = engine.rng.uniform(-1, 1, P)
            e = signal.lfilter([0.35], [1, -0.65], e)
            y = _ks(e, P, 0.9985 - 0.02 * mute, 0.32 + 0.12 * mute, n)
            a = n_(i * strum)
            s[a:] += y[: n - a]
        if mute:
            s *= np.exp(-T(n) / (0.055))
        s = np.tanh(s * drv) * 0.7 + np.tanh(s * drv * 3) * 0.3
        s = signal.sosfilt(signal.butter(2, 85, "highpass", fs=FS, output="sos"), s)
        s = signal.sosfilt(signal.butter(4, 5600, "lowpass", fs=FS, output="sos"), s)
        out[:, c] = s
    out = bell_eq(bell_eq(out, 2600, 5, 0.8), 140, 4, 0.9)
    if not mute:
        out = (
            out
            * (np.exp(-np.maximum(0, T(n) - 0.12) / (dur * 0.34)) * np.clip((dur - T(n)) / (dur * 0.45), 0, 1) ** 0.8)[
                :, None
            ]
        )
    return gate(out, 0.03)


def scrape(dur=0.35, f0=500, f1=3800):
    n = n_(dur)
    r = curve(n, [(0, 60), (dur, 240)])
    ph = np.cumsum(r) / FS
    z = noise(n) * (0.4 + 0.6 * (np.sin(2 * np.pi * ph) > 0))[:, None]
    return drive(filt(z, curve(n, [(0, f0), (dur, f1)], 1.4), 3.5, "bp") * 4, 4) * np.linspace(0.4, 1, n)[:, None]


def snare(dur=0.22, f=190, dec=0.075):
    n = n_(dur)
    b = np.sin(2 * np.pi * np.cumsum(f + 160 * np.exp(-T(n) / 0.01)) / FS) * np.exp(-T(n) / 0.05)
    z = filt(noise(n), 1500, 0.6, "hp") * np.exp(-T(n) / dec)[:, None] * 2.6
    return gate(drive(np.stack([b, b], 1) + z, 3.2))


def tom(f=120, dur=0.3, dec=0.13):
    n = n_(dur)
    b = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.9 * np.exp(-T(n) / 0.03))) / FS) * np.exp(-T(n) / dec)
    return gate(drive(np.stack([b, b], 1) + tick(dur, 3500, 0.7, 0.012) * 1.2, 3.0))


def crash(dur=1.4, dec=0.45, bright=1.0):
    n = n_(dur)
    o = np.zeros((n, 2))
    r = np.random.default_rng(5)
    for i in range(34):
        f = r.uniform(900, 9500)
        g = r.uniform(0.3, 1) * np.exp(-T(n) / (dec * r.uniform(0.5, 1.3)))
        for c in (0, 1):
            o[:, c] += np.sign(np.sin(2 * np.pi * f * (1 + 0.003 * c) * T(n) + r.uniform(0, 6))) * g
    o = o / 8 + noise(n) * np.exp(-T(n) / (dec * 0.7))[:, None] * 1.6
    o *= (np.clip((dur - T(n)) / (dur * 0.5), 0, 1) ** 1.2)[:, None]
    return gate(shelf(filt(o, 1800, 0.6, "hp"), 7000, 3 * bright), 0.05)


def sparkle(dur=0.8, scale=(0, 7, 12), base=92, rate=34, dec=0.05, rise=0):
    o = np.zeros((n_(dur), 2))
    k = int(dur * rate)
    r = np.random.default_rng(11)
    for i in range(k):
        q = base + r.choice(scale) + 12 * r.integers(0, 2) + rise * i / k
        x = tone(q, 0.16, "bell", dec, octs=((0, 1),), uni=2, det=0.06)
        p = r.uniform(-1, 1)
        x = x * np.array([np.sqrt((1 - p) / 2), np.sqrt((1 + p) / 2)]) * 1.4 * (1 - 0.6 * i / k)
        o = add(o, x, i / rate)
    return pingpong(o, 0.071, 0.45, 0.4, 4)


def keen(k, dur, a=0.004, dec=1.2, s=0.5, vib=0.25, octs=((0, 1), (12, 0.55), (-12, 0.35))):
    return tone(k, dur, "sinsq", dec, a, s, octs=octs, uni=5, det=0.07, vib=vib)


def rush(dur, f0, f1, q=1.0, k=1.6, up=True):
    n = n_(dur)
    w = whoosh(n, [(0, f0), (dur, f1)], q, k)
    return w * ((T(n) / dur) ** 1.6 if up else np.exp(-T(n) / (dur * 0.35)))[:, None]


def space(x, t60=0.6, wet=0.25, bright=1.0, size=1.0, **k):
    return verb(x, t60, wet, bright, size, **k)


def sub(k, dur, dec=0.25, pulse=0):
    n = n_(dur)
    f = hz(np.full(n, float(k)))
    s = np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(f) / FS)) * np.exp(-T(n) / dec)
    if pulse:
        s *= 0.35 + 0.65 * (np.sin(2 * np.pi * pulse * T(n)) > -0.2)
    return gate(np.stack([s, s], 1), 0.02)


def roll(fn, times):
    o = np.zeros((1, 2))
    for i, t in enumerate(times):
        o = add(o, fn(i), t)
    return o
