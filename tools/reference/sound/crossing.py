"""一撃のあと、上がる音と下がる音がすれ違い、そのまま遠ざかる音の作例。録音素材は使わない。

tone=音程のある2つの音（楽曲チャレンジの結果を問う音）、wind=風切り音と金属の粒（保管）。
すれ違いで切る短い版を先に仕上げ、消えていく長い版の出だしを、短い版の帯域比と大きさにそろえる。
使い方: python crossing.py <出力フォルダー> [tone|wind ...]"""

import os
import subprocess
import sys
import numpy as np
import pyloudnorm
import soundfile as sf
from scipy import signal
import engine
from engine import *
from lib import load
from parts import lay, nz, slide, space
from thick import thick

GAIN = 0.5  # 自作の音に共通の再生ゲイン
LONG = 1.2  # 消えていく版で、材料を鳴らす秒数
db = lambda x: 10 ** (x / 20)
cosine = lambda n: (np.cos(np.linspace(0, np.pi, n)) * 0.5 + 0.5)[:, None]
sos = lambda f, kind, order=2: signal.butter(order, f, kind, fs=SR, output="sos")


# ---------- 材料 ----------


def puff(dur, f, dec, q):
    """1つの高さに寄せた短いノイズ。低ければ胴鳴り、高ければ打面の音になる"""
    n = n_(dur)
    return filt(noise(n), f, q, "bp") * np.exp(-T(n) / dec)[:, None]


def hit():
    return lay(
        (kick(0.3, 500, 58, 0.024, 0.09, 1.0, 3.5), 0, 1),
        (puff(0.25, 240, 0.06, 1.1), 0, -3),
        (puff(0.09, 3000, 0.014, 0.7), 0, -3),
    )


def breeze(dur, f0, f1):
    n = n_(dur)
    x = whoosh(n, [(0, f0), (dur, f1)], 0.7) * np.exp(-T(n) / (dur * 0.3))[:, None]
    x[-int(n * 0.4) :] *= cosine(int(n * 0.4))
    return x


def tone(long):
    """2つの音を近づける。long なら、すれ違ったあとも同じ向きへ動かし続ける"""
    meet = 0.5
    dur, dec, hold = (LONG, 0.9, 0.6) if long else (meet, 0.3, 0.38)

    def move(a, b, c, shape):
        path = [(0, m(a)), (meet, m(b), 0.8)] + ([(LONG, m(c), 0.75)] if long else [])
        return slide(path, dur, shape, dec, h=hold)

    def wind(a, b, c):
        return whoosh(n_(dur), [(0, a), (meet, b)] + ([(LONG, c)] if long else []), 1.6)

    low = lay((move("D3", "F#5", "G#6", "saw"), 0, 0), (move("D7", "G5", "F4", "saw"), 0, -3))
    high = lay((move("D4", "F#6", "G#7", "saw"), 0, 0), (move("D8", "G6", "F5", "sinsq"), 0, 0))
    high = high + 0.6 * chorus(high, ms=13, dep=4.0, rate=1.7, wet=1.0)
    air = wind(300, 1450, 4200) + wind(8200, 1650, 420)
    x = lay((high, 0, 0), (low, 0, -3.5), (air, 0, -6), (breeze(meet, 5200, 1800), 0, -7))
    return lay(
        (hit(), 0, 1),
        (boom(0.32, 300, 54, 0.11, 1.0), 0, -3),
        (puff(0.3, 330, 0.09, 1.1), 0, -2),
        (puff(0.12, 1150, 0.022, 0.7), 0, -3),
        (drive(nz(x), 2.4), 0.008, -2),
    )


def wind(long):
    """音程のある音を使わず、風と金属の粒だけをすれ違わせる"""
    meet = 0.56
    n = n_(LONG if long else meet)

    def gust(a, b, c, sides):
        return whoosh(n, [(0, a), (meet, b)] + ([(LONG, c)] if long else []), 2.6) * np.array(sides)

    air = gust(420, 7600, 11800, (1.25, 0.6)) + gust(9000, 560, 250, (0.6, 1.25))
    grains = np.zeros((n, 2))

    def grain(r, up, t, length=1.0, blur=0.25, level=1.0):
        # すれ違ったあとは、上がる粒をゆっくり、下がる粒をそのままの速さで動かす。
        # 同じ高さに残すと「ブーン」という低い唸りに聞こえる
        late = max(0, t - meet)
        u = min(t, meet) / meet + (min(0.25, late * 0.5) if up else late * 1.05)
        f = (380 * 15**u if up else 7800 * 15**-u) * 2 ** (blur * (r.random() - 0.5))
        k = n_((0.016 + 0.03 * r.random()) * length)
        s = T(k)
        side = float(np.clip(0.5 + 0.42 * (u * 2 - 1) * (1 if up else -1), 0.03, 0.97))
        ring = 2.6 * np.sin(2 * np.pi * f * 1.41 * s) * np.exp(-s / 0.006)
        y = np.sin(2 * np.pi * f * s + ring) * np.exp(-s / (k / FS / 4))
        i = n_(t)
        y = y[: n - i]
        grains[i : i + len(y)] += y[:, None] * np.sqrt([1 - side, side]) * level

    r = np.random.default_rng(21)
    for i in range(84):
        grain(r, i % 2, 0.54 * r.random())
    if long:
        r = np.random.default_rng(34)
        for i, t in enumerate(sorted(0.52 + (LONG - 0.58) * r.random(64) ** 1.35)):
            grain(r, i % 2, t, 1.7, 0.8, 1 if i % 2 else 0.6)
    return lay((hit(), 0, 1), (air, 0.01, -3), (grains, 0.01, -3))


# ---------- 仕上げ ----------


def loud(x):
    y = np.pad(x * GAIN, ((0, max(0, int(0.6 * SR) - len(x))), (0, 0)))
    return float(pyloudnorm.Meter(SR).integrated_loudness(y))


def three(x):
    lo = signal.sosfiltfilt(sos(200, "low"), x, axis=0)
    hi = signal.sosfiltfilt(sos(2000, "high"), x, axis=0)
    return lo, x - lo - hi, hi


def balance(x, want):
    """短い音は全体を1回で分析し、帯域比を合わせる"""
    fr = np.fft.rfftfreq(len(x), 1 / SR)
    for _ in range(5):
        p = (np.abs(np.fft.rfft(x, axis=0)) ** 2).sum(1)
        have = np.array([p[(fr >= a) & (fr < b)].sum() for a, b in ((20, 200), (200, 2000), (2000, 20000))])
        have /= have.sum()
        x = sum(b * np.clip(np.sqrt(w / max(h, 1e-4)), 0.5, 2) ** 0.8 for b, w, h in zip(three(x), want, have))
    return x


def spread(x, want):
    """130Hz より下は中央に置き、上は左右の広がりを want にそろえる"""
    mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    late = np.concatenate([np.zeros(int(0.009 * SR)), mid[: -int(0.009 * SR)]])
    side = signal.sosfiltfilt(sos(130, "high"), side + 0.35 * signal.sosfilt(sos(300, "high"), late))
    above = lambda v: (signal.sosfiltfilt(sos(250, "high", 4), v) ** 2).sum()
    side = side * want / (np.sqrt(above(side) / above(mid)) + 1e-9)
    return np.stack([mid + side, mid - side], 1)


def filled(x):
    """帯域の占有と平均の埋まり方。docs/sound-design.md の「厚みの条件」"""
    frames = x[: len(x) // 441 * 441].reshape(-1, 441, 2)
    e = np.sqrt((frames**2).mean((1, 2)))
    f, _, z = signal.stft(
        frames[e > e.max() * db(-26)].reshape(-1, 2), SR, nperseg=2048, noverlap=1536, axis=0
    )
    p = (np.abs(z) ** 2).sum(1)
    rows = []
    for c in 50 * 2 ** (np.arange(25) / 3):
        near = (f >= c * 2 ** (-1 / 6)) & (f < c * 2 ** (1 / 6))
        rows.append(p[near].sum(0) if near.any() else p[np.argmin(abs(f - c))])
    b = np.array(rows)
    b = b[:, b.sum(0) > b.sum(0).max() * 10**-2.6]
    each, mean = 10 * np.log10(b + 1e-15), 10 * np.log10(b.mean(1) + 1e-15)
    return (each > each.max(0) - 35).mean(), (mean > mean.max() - 30).mean()


def fill(x, squash):
    """音量に付いて動くノイズを、隙間が埋まる最小の量だけ敷き、軽くつぶす"""
    z = np.fft.rfft(np.random.default_rng(3).standard_normal(x.shape), axis=0)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    tilt = 1 / np.sqrt(np.maximum(f, 40)) / (1 + (40 / np.maximum(f, 1)) ** 6) / (1 + (f / 14000) ** 6)
    z = np.fft.irfft(z * tilt[:, None], len(x), axis=0)
    e = np.sqrt(np.maximum(0, signal.sosfiltfilt(sos(30, "low", 1), (x**2).mean(1))))
    for level in range(-36, -17):
        y = x + z / np.sqrt((z**2).mean()) * e[:, None] * db(level)
        y = np.tanh(squash * y / np.abs(y).max()) / np.tanh(squash)
        occupied, average = filled(y)
        if occupied >= 0.91 and average >= 0.92:
            break
    return y


def settle(x, hold, tau, floor):
    """打撃の低音は素早く沈め、180Hz より上は floor の割合を残して交差を聞かせる"""
    t = np.arange(len(x)) / SR
    k = int(0.0015 * SR)
    smooth = lambda v: np.convolve(np.pad(v, (k, k), "edge"), np.ones(k) / k, "same")[k:-k]
    e = smooth(np.exp(-np.maximum(0, t - hold) / tau))
    lo = signal.sosfiltfilt(sos(180, "low"), x, axis=0)
    y = lo * e[:, None] + (x - lo) * (floor + (1 - floor) * e)[:, None]
    rumble = signal.sosfilt(sos((45, 190), "band"), np.random.default_rng(2).standard_normal(x.shape), axis=0)
    on = t < t[np.flatnonzero(np.abs(y).max(1) > 1e-3)[-1]]
    return y + rumble / np.sqrt((rumble**2).mean()) * np.abs(y).max() * db(-33) * on[:, None]


def fade(x, start=0.4, end=1.15):
    """材料の揺れをならしてから、デシベルでほぼまっすぐ下げる"""
    t = np.arange(len(x)) / SR
    w = int(0.08 * SR)
    e = np.sqrt(np.convolve((x**2).mean(1), np.ones(w) / w, "same") + 1e-9)
    level = np.where(t > start, np.clip(e[int((start - 0.04) * SR)] / e, 0.5, 5), 1)
    level = np.convolve(np.pad(level, (w, w), "edge"), np.ones(w) / w, "same")[w:-w]
    u = np.clip((t - start) / (end - start), 0, 1)
    last = np.where(u > 0.75, np.cos((u - 0.75) / 0.25 * np.pi / 2), 1)
    return x * (level * db(-36 * u**1.2) * last)[:, None]


def follow(x, like):
    """出だし0.45秒の帯域比と大きさを、短い版にそろえる"""
    n = int(0.45 * SR)
    size = lambda v: np.sqrt((v[:n] ** 2).mean())
    want = three(np.pad(like[:n], ((0, SR), (0, 0))))
    for _ in range(6):
        x = sum(b * size(w) / size(b) for b, w in zip(three(x), want))
    return x, loud(x) - loud(x[:n]) + loud(like[:n])


def write(x, name):
    sf.write(name + ".wav", x, SR, subtype="PCM_16")
    lame = ["-map_metadata", "-1", "-id3v2_version", "0", "-c:a", "libmp3lame", "-q:a", "0"]
    command = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", name + ".wav", *lame, name + ".mp3"]
    subprocess.run(command, check=True)
    return np.abs(load(name + ".mp3")).max()


def export(x, level, name):
    """MP3 に変換しても1を超えないところまで、山だけを丸める"""
    for top in np.arange(0.72, 0.36, -0.04):
        y = x
        for _ in range(4):
            a = np.abs(y)
            y = np.sign(y) * np.where(a < top, a, top + 0.05 * np.tanh((a - top) / 0.05))
            y = y * db(level - loud(y))
        if write(y, name) < 0.96:
            break
    return y


MADE = {
    # 帯域比、短い版の秒数、つぶす強さ、残響、左右の広がり、打撃の保ち方、交差を残す割合、打撃の持ち上げ、大きさ
    "tone": (tone, (0.32, 0.45, 0.23), 0.52, 2.9, (0.3, 0.14), 0.92, (0.09, 0.12), 0.78, 0.42, -15.4),
    "wind": (wind, (0.26, 0.44, 0.3), 0.57, 2.4, (0.28, 0.11), 0.7, (0.07, 0.09), 0.55, 0, -16.5),
}


def make(kind, folder, like=None):
    build, want, end, squash, room, width, decay, floor, punch, level = MADE[kind]
    long = like is not None
    engine.reseed(11)
    engine.TGT = want
    x = master(space(build(long), *room, 1.08, 1.15), 0.5, 6.5, thr=-46).astype(float)
    engine.TGT = None
    x = fill(spread(balance(x, want), width), squash)
    x[-int(len(x) * 0.3) :] *= cosine(int(len(x) * 0.3))
    for _ in range(4):
        x = x * db(-16.5 - loud(x))
        a = np.abs(x)
        x = np.sign(x) * np.where(a < 0.8, a, 0.8 + 0.1 * np.tanh((a - 0.8) / 0.1))
    first = np.flatnonzero(np.abs(x).max(1) > np.abs(x).max() * 0.03)[0]  # 押した瞬間に鳴らす
    x = np.pad(x[max(0, first - 20) :], ((0, SR), (0, 0)))[: int((1.15 if long else end) * SR)]
    x = settle(x, *decay, floor)
    if long:
        x = fade(x)
    x = x * (1 + punch * np.exp(-np.arange(len(x)) / SR / 0.05))[:, None]
    x[-int(0.014 * SR) :] *= cosine(int(0.014 * SR))
    if long:
        x, level = follow(x * db(level - loud(x)), like)
    return export(x, level, os.path.join(folder, kind + ("-fade" if long else "-cut")))


if __name__ == "__main__":
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    for kind in sys.argv[2:] or MADE:
        short = make(kind, folder)
        for x in (short, make(kind, folder, short)):
            print(kind, round(len(x) / SR, 2), "秒", round(loud(x), 1), "LUFS", thick(x))
