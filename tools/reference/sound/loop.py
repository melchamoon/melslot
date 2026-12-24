"""曲から、1拍目で始まってつなぎ目の目立たない繰り返しを切り出す。
使い方: python loop.py <出力フォルダー> <曲>:<およその速さ>[:<開始の小節>:<小節数>]...
開始の小節は最初の音がある拍から数える。省略すると、つながりのよい場所を選ぶ。4拍子の曲だけに対応する。"""

import json, os, subprocess, sys
import numpy as np, soundfile as sf, pyloudnorm as pl
from scipy.signal import stft

SR = 44100
HOP = 256
TARGET = -15.0


def load(p):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", p, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def spec(x):
    f, t, Z = stft(x.mean(1), SR, nperseg=2048, noverlap=2048 - HOP)
    return f, np.abs(Z)


def flux(M, f, lo, hi):
    L = np.log1p(200 * M[(f >= lo) & (f < hi)])
    return np.maximum(0, np.diff(L, axis=1, prepend=L[:, :1])).sum(0)


def comb(e, period, phase, n):
    i = np.round(phase + period * np.arange(n)).astype(int)
    i = i[(i >= 0) & (i < len(e) - 2)]
    return np.maximum.reduce([e[i - 1], e[i], e[i + 1]]).mean()


def tempo(e, bpm):
    fr = SR / HOP
    best = (0, 0, 0)
    for b in np.arange(bpm * 0.94, bpm * 1.06, 0.02):
        p = 60 / b * fr
        n = int(len(e) / p) - 1
        for ph in np.arange(1, p + 1, 1.5):
            v = comb(e, p, ph, n)
            if v > best[0]:
                best = (v, b, ph)
    return best


def feat(M, f):
    edges = np.geomspace(40, 14000, 49)
    return np.log1p(
        100
        * np.array(
            [
                M[(f >= a) & (f < b)].mean(0) if ((f >= a) & (f < b)).any() else M[np.argmin(abs(f - a))]
                for a, b in zip(edges, edges[1:])
            ]
        )
    )


def sim(F, i, j, n):
    a, b = F[:, i : i + n], F[:, j : j + n]
    m = min(a.shape[1], b.shape[1])
    a = a[:, :m] - F.mean(1)[:, None]
    b = b[:, :m] - F.mean(1)[:, None]
    return float((a * b).sum() / np.sqrt((a**2).sum() * (b**2).sum() + 1e-9))


def key(x):
    S = np.abs(np.fft.rfft(x.mean(1)))
    f = np.fft.rfftfreq(len(x), 1 / SR)
    s = (f > 60) & (f < 2000)
    pc = np.round(12 * np.log2(f[s] / 440)).astype(int) % 12
    c = np.bincount(pc, S[s] ** 1.0, 12)
    maj = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
    mi = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
    nm = "A A# B C C# D D# E F F# G G#".split()
    r = sorted(
        (
            (np.corrcoef(np.roll(p, k), c)[0, 1], nm[k] + s)
            for p, s in ((maj, " major"), (mi, " minor"))
            for k in range(12)
        ),
        reverse=True,
    )
    return [(round(a, 2), b) for a, b in r[:3]]


out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for arg in sys.argv[2:]:
    name, bpm = arg.split(":")[:2]
    force = arg.split(":")[2:]
    path = name
    name = os.path.basename(path).rsplit(".", 1)[0]
    x = load(path)
    f, M = spec(x)
    fr = SR / HOP
    e = flux(M, f, 30, 12000)
    low = flux(M, f, 30, 160)
    v, b, ph = tempo(e, float(bpm))
    p = 60 / b * fr
    level = np.sqrt((x**2).mean(1))
    quiet = np.flatnonzero(np.convolve(level, np.ones(441) / 441, "same") > 0.02)[0] / SR
    F = feat(M, f)
    beats = ph + p * np.arange(int((M.shape[1] - ph) / p))
    nov = np.array(
        [
            np.abs(F[:, int(q) : int(q + p)].mean(1) - F[:, max(0, int(q - p)) : int(q)].mean(1)).sum() if q >= p else 0
            for q in beats[:-1]
        ]
    )
    lows = np.array([low[max(0, int(q) - 2) : int(q) + 3].max() for q in beats[:-1]])
    first = int(np.argmin(abs(beats / fr - quiet)))
    phase = [round(float(nov[first + k :: 4].mean() + 0.15 * lows[first + k :: 4].mean()), 2) for k in range(4)]
    bar = 4 * p
    cands = []
    for s in range(0, 9):
        for n in (8, 16):
            i = beats[first] + s * bar
            j = i + n * bar
            if j + 2 * bar < M.shape[1]:
                cands.append(
                    (round(sim(F, int(i), int(j), int(2 * bar)) - 0.012 * s + (0.01 if n == 16 else 0), 3), s, n)
                )
    cands.sort(reverse=True)
    s, n = (float(force[0]), int(force[1])) if len(force) > 1 else cands[0][1:]
    a = (beats[first] + s * bar) / fr
    z = a + n * 4 * 60 / b

    def onset(t):  # 拍頭の立ち上がりへ細かく合わせる
        i = int((t - 0.015) * SR)
        w = np.abs(np.diff(x[max(0, i) : i + int(0.035 * SR)].mean(1), prepend=0))
        k = np.convolve(w**2, np.ones(64), "same")
        q = np.flatnonzero(k > k.max() * 0.25)
        return (max(0, i) + q[0]) / SR

    a0 = onset(a)
    i = int(a0 * SR)
    w = int(0.35 * SR)
    best = (-9, 0)
    ref = x[i : i + w].mean(1)
    base = int(z * SR + (a0 - a) * SR)
    seg = x[base - 1323 : base + w + 1323].mean(1)
    cc = np.correlate(seg, ref, "valid") / np.sqrt((ref**2).sum())
    j = base - 1323 + int(np.argmax(cc))
    fine = j if np.max(cc) / np.sqrt((x[j : j + w].mean(1) ** 2).sum() + 1e-9) > 0.5 else base
    pre = min(i, int(0.004 * SR))
    i -= pre
    fine -= pre
    y = x[i:fine].copy()
    k = int(0.02 * SR)
    lead = x[max(0, i - k) : i]
    if len(lead) == k:
        r = np.linspace(0, 1, k)[:, None]
        y[-k:] = y[-k:] * np.cos(r * np.pi / 2) + lead * np.sin(r * np.pi / 2)
    else:
        y[-220:] *= np.linspace(1, 0, 220)[:, None]
    y *= 10 ** ((TARGET - pl.Meter(SR).integrated_loudness(y)) / 20)
    peak = np.abs(y).max()
    sf.write(f"{out}/{name}.flac", y, SR, subtype="PCM_16")
    secs = [
        round(float(20 * np.log10(np.sqrt((y[int(q * SR) : int((q + 60 / b * 4) * SR)] ** 2).mean()) + 1e-9)), 1)
        for q in np.arange(0, len(y) / SR - 1, 60 / b * 4)
    ]
    info = dict(
        grid=round(a, 3),
        want=round(z - a, 3),
        corr=round(float(np.max(cc) / np.sqrt((x[j : j + w].mean(1) ** 2).sum() + 1e-9)), 2),
        bpm=round(b, 2),
        start=round(i / SR, 3),
        sec=round(len(y) / SR, 3),
        bars=n,
        key=key(y),
        seam=cands[:4],
        phase=phase,
        first=round(beats[first] / fr, 3),
        quiet=round(quiet, 3),
        total=round(len(x) / SR, 1),
        peak=round(float(peak), 2),
        bars_db=secs,
    )
    print(name, json.dumps(info, ensure_ascii=False), flush=True)
