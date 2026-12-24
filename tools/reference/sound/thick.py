"""効果音の厚みを測る。使い方: python thick.py <出力.json> <音声ファイル>..."""

import json
import os
import sys
import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d, median_filter
from lib import SR, env, load, lufs, stft

CEN = [50 * 2 ** (i / 3) for i in range(0, 25)]  # 50Hz..12.8k third-octave


def bands(x, hop=512, n=4096):
    fr = np.fft.rfftfreq(n, 1 / SR)
    out = []
    P = (stft(x[:, 0], n, hop) ** 2 + stft(x[:, 1], n, hop) ** 2) / 2
    for c in CEN:
        b = (fr >= c * 2 ** (-1 / 6)) & (fr < c * 2 ** (1 / 6))
        if not b.any():
            b = np.arange(len(fr)) == np.argmin(abs(fr - c))
        out.append(P[b].sum(0))
    return np.array(out)


def thick(x):
    e = env(x)
    pk = e.max()
    a = np.where(e > pk * 10 ** (-26 / 20))[0]
    s, t = a[0] * 256, min(len(x), a[-1] * 256 + 1024)
    y = x[s:t]
    if len(y) < 4096:
        y = np.pad(y, ((0, 4096 - len(y)), (0, 0)))
    B = bands(y)
    nf = max(1, len(y) // 512)
    B = B[:, :nf]
    L = 10 * np.log10(B.mean(1) + 1e-12)
    top = np.sort(L)[-3:].mean()
    fill = float((L > top - 30).mean())  # 長時間平均で最大帯域から30dB以内の1/3oct帯の割合
    BL = 10 * np.log10(B + 1e-12)
    w = BL.max(0)
    act = w > w.max() - 26
    tf = float((BL[:, act] > (w[act] - 35)).mean())  # 各瞬間に鳴っている帯の割合(35dB以内)
    # tonal density: スペクトルの谷の浅さ (谷/山) 200-8000Hz
    m = y.mean(1)
    S = stft(m, 4096, 512)[:, :nf]
    fr = np.fft.rfftfreq(4096, 1 / SR)
    b = (fr > 200) & (fr < 8000)
    G = 20 * np.log10(S[b] + 1e-7)
    k = 25
    floor = np.median(maximum_filter1d(G, k, axis=0) - median_filter(G, (k, 1)), axis=0)
    val = float(np.average(floor, weights=np.maximum(1e-9, (S[b] ** 2).sum(0))))
    rms = np.sqrt((y**2).mean())
    crest = 20 * np.log10(np.abs(y).max() / rms + 1e-9)
    mid = (y[:, 0] + y[:, 1]) / 2
    sd = (y[:, 0] - y[:, 1]) / 2
    hp = signal.butter(4, 250, "highpass", fs=SR, output="sos")
    mh = signal.sosfilt(hp, mid)
    sh = signal.sosfilt(hp, sd)
    width = float(np.sqrt((sh**2).mean() / ((mh**2).mean() + 1e-12)))
    # 音量の持続: active区間のうち -10dB以内の割合
    ee = e[a[0] : a[-1] + 1]
    sus = float((ee > pk * 10 ** (-10 / 20)).mean())
    I, tp = lufs(x)
    return dict(
        fill=round(fill, 2),
        tf=round(tf, 2),
        valley=round(val, 1),
        crest=round(float(crest), 1),
        width=round(width, 2),
        sus=round(sus, 2),
        plr=round(tp - I, 1),
        I=I,
        tp=tp,
        act=round((t - s) / SR, 2),
    )


if __name__ == "__main__":
    out = {}
    for p in sys.argv[2:]:
        try:
            out[os.path.basename(p)] = thick(load(p))
        except Exception as ex:
            out[os.path.basename(p)] = str(ex)[:80]
    json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, indent=0)
