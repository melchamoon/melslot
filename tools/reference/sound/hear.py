"""聞こえ方の目安を測る。鋭さ、300Hz より下が出ないスピーカーでの音量の下がり方、BGM より強く聞こえる帯域の割合。
使い方: python hear.py <BGM> <BGMの再生音量> <効果音の再生音量> <効果音>...
再生音量は、ゲーム内のゲインを全部掛けた倍率（0〜1）で渡す。"""

import os
import sys
import numpy as np
import pyloudnorm
from scipy import signal
import lib
from lib import SR

_kf = list(pyloudnorm.Meter(SR)._filters.values())


def loud(y, gain=0.5, win=0.4):  # いちばん大きい0.4秒間のラウドネス。短い音でも測定区間の出入りで値が跳ばない
    v = np.pad(np.asarray(y, float) * gain, ((0, int(win * SR)), (0, 0)))
    for f in _kf:
        v = np.stack([f.apply_filter(v[:, c]) for c in (0, 1)], 1)
    e = np.concatenate([[0], np.cumsum((v**2).sum(1))])
    w = int(win * SR)
    return float(-0.691 + 10 * np.log10((e[w:] - e[:-w]).max() / w + 1e-12))


def sharp(x):
    """鋭さの目安(DIN 45692 の重み付けを簡略化)。大きさをそろえ、いちばん強い0.15秒で測る"""
    x = x / 10 ** ((loud(x, 1.0) + 20) / 20)
    n = int(0.15 * SR)
    P = signal.fftconvolve((x**2).mean(1), np.ones(n), "valid") if len(x) > n else [0]
    i = int(np.argmax(P))
    y = x[i : i + n]
    F = (np.abs(np.fft.rfft(y * np.hanning(len(y))[:, None], 1 << 14, axis=0)) ** 2).sum(1)
    f = np.fft.rfftfreq(1 << 14, 1 / SR)
    z = 13 * np.arctan(0.00076 * f) + 3.5 * np.arctan((f / 7500) ** 2)
    b = np.arange(0, 24, 0.5)
    E = np.array([F[(z >= a) & (z < a + 0.5)].sum() for a in b]) + 1e-9
    N = E**0.23
    c = b + 0.25
    g = np.where(c < 15.8, 1, 0.15 * np.exp(0.42 * (c - 15.8)) + 0.85)
    return float(0.11 * (N * g * c).sum() / N.sum())


def small(x):
    """300Hz より下が出ないスピーカーでの、音量の下がり方"""
    y = signal.sosfilt(signal.butter(4, 300, "highpass", fs=SR, output="sos"), x, axis=0)
    return loud(y, 1.0) - loud(x, 1.0)


C = np.array([100 * 2 ** (k / 3) for k in range(22)])
fr = np.fft.rfftfreq(2048, 1 / SR)


def tb(x):
    P = sum(lib.stft(x[:, c], 2048, 512) ** 2 for c in (0, 1))
    return np.array(
        [
            P[(fr >= q * 2 ** (-1 / 6)) & (fr < q * 2 ** (1 / 6))].sum(0)
            if ((fr >= q * 2 ** (-1 / 6)) & (fr < q * 2 ** (1 / 6))).any()
            else P[np.argmin(abs(fr - q))]
            for q in C
        ]
    )


def clear(x, bgm):
    """BGM の中央値より3dB 以上強い1/3オクターブ帯の割合。どちらも再生音量を掛けてから渡す"""
    bg = np.median(tb(bgm), axis=1)
    s = np.sort(tb(x), axis=1)[:, -6:].mean(1)
    return float((10 * np.log10(s / bg) > 3).mean())


if __name__ == "__main__":
    bgm = lib.load(sys.argv[1]) * float(sys.argv[2])
    gain = float(sys.argv[3])
    for p in sys.argv[4:]:
        x = lib.load(p)
        print(
            os.path.basename(p),
            dict(
                loud=round(loud(x, gain), 1),
                sharp=round(sharp(x), 2),
                small=round(small(x), 1),
                clear=round(clear(x * gain, bgm), 2),
            ),
        )
