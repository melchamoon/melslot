"""短い音の音程の動きを、時間の細かい連続ウェーブレット変換で読む。
使い方: python ridge.py <出力.png> <音声ファイル>..."""

import sys
import numpy as np
import lib
from PIL import Image, ImageDraw, ImageFont
from scipy import signal

SR = lib.SR


def cwt(x, lo=45, hi=14000, per=12, w0=7.0, hop=88):
    """1オクターブ per 本。戻り値は (周波数, 時間) の強さ"""
    m = x if x.ndim == 1 else x.mean(1)
    N = len(m)
    n = int(2 ** np.ceil(np.log2(N + SR // 4)))
    X = np.fft.fft(m, n)
    fr = np.fft.fftfreq(n, 1 / SR)
    F = lo * 2 ** (np.arange(int(np.log2(hi / lo) * per) + 1) / per)
    out = []
    for f in F:
        q = w0 if f > 250 else max(3.2, w0 * (f / 250) ** 0.45)  # 低い所は時間の細かさを優先する
        s = np.exp(-0.5 * ((fr / f - 1) * q) ** 2) * (fr > 0) * 2
        out.append(np.abs(np.fft.ifft(X * s))[:N:hop])
    return F, np.array(out)


def pic(items, path, cols=4, tmax=0.5, W=460, H=300, lo=45, hi=14000):
    rows = -(-len(items) // cols)
    im = Image.new("RGB", (W * cols, (H + 34) * rows), (14, 16, 22))
    d = ImageDraw.Draw(im)
    try:
        ft = ImageFont.truetype("/System/Library/Fonts/ヒラギノ角ゴシック W4.ttc", 13)
    except Exception:
        ft = ImageFont.load_default()
    for k, (name, x) in enumerate(items):
        x = x[: int(tmax * SR)]
        F, S = cwt(x, lo, hi)
        L = 20 * np.log10(S / S.max() + 1e-6)
        L = np.clip((L + 42) / 42, 0, 1)
        T_ = int(tmax * SR / 88) + 1
        G = np.zeros((len(F), T_))
        G[:, : L.shape[1]] = L[:, :T_]
        a = np.stack(
            [
                np.clip(G * 2.2 - 0.35, 0, 1),
                np.clip(G * 1.9 - 0.85, 0, 1),
                np.clip(0.18 + G * 0.9 - np.clip(G - 0.55, 0, 1) * 1.9, 0, 1),
            ],
            2,
        ) * (G[..., None] > 0)
        g = Image.fromarray((np.flipud(a) * 255).astype(np.uint8)).resize((W - 44, H - 14))
        X0, Y0 = (k % cols) * W + 38, (k // cols) * (H + 34) + 22
        im.paste(g, (X0, Y0))
        d.text((X0, Y0 - 18), name, fill=(240, 220, 160), font=ft)
        for f in (60, 125, 250, 500, 1000, 2000, 4000, 8000):
            if lo <= f <= hi:
                y = Y0 + (H - 14) * (1 - np.log2(f / lo) / np.log2(hi / lo))
                d.line((X0 - 4, y, X0, y), fill=(150, 160, 180))
                d.text((X0 - 36, y - 7), f"{f if f < 1000 else str(f // 1000) + 'k'}", fill=(150, 160, 180), font=ft)
        for t in np.arange(0, tmax + 1e-6, 0.1):
            xx = X0 + (W - 44) * t / tmax
            d.line((xx, Y0 + H - 14, xx, Y0 + H - 10), fill=(150, 160, 180))
            d.text((xx - 8, Y0 + H - 10), f"{t:.1f}", fill=(150, 160, 180), font=ft)
    im.save(path)


def peaks(x, step=0.01, tmax=0.4, top=4, floor=-15):
    F, S = cwt(x)
    L = 20 * np.log10(S / S.max() + 1e-9)
    o = []
    for t in np.arange(0, min(tmax, len(x) / SR), step):
        c = L[:, min(L.shape[1] - 1, int(t * SR / 88))]
        p, _ = signal.find_peaks(c, prominence=1.5)
        p = [i for i in p if c[i] > c.max() + floor]
        p = sorted(p, key=lambda i: -c[i])[:top]
        o.append(f"{t * 1000:3.0f}ms " + " ".join(f"{F[i]:5.0f}({c[i]:.0f})" for i in sorted(p)))
    return o


if __name__ == "__main__":
    items = [(p.rsplit("/", 1)[-1], lib.load(p)) for p in sys.argv[2:]]
    pic(items, sys.argv[1], cols=min(4, len(items)))
    for name, x in items:
        print(name, *peaks(x), sep="\n")
