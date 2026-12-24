"""音声の読み書き、ラウドネスと帯域の測定、スペクトログラムの描画。FFmpeg が必要。"""

import re
import subprocess
import numpy as np
from scipy import signal

SR = 44100


def load(path, sr=SR):
    p = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(sr), "pipe:1"],
        capture_output=True,
    )
    if p.returncode:
        raise RuntimeError(p.stderr.decode()[:300])
    return np.frombuffer(p.stdout, np.float32).reshape(-1, 2).copy()


def save(path, x, sr=SR):
    x = np.asarray(x, np.float32)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-v",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ac",
            "2",
            "-ar",
            str(sr),
            "-i",
            "pipe:0",
            "-c:a",
            "pcm_s16le",
            path,
        ],
        input=x.astype(np.float32).tobytes(),
        check=True,
    )


def lufs(x, sr=SR):
    x = np.asarray(x, np.float32)
    n = int(sr * 0.6)
    if len(x) < n:
        x = np.concatenate([x, np.zeros((n - len(x), 2), np.float32)])
    p = subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-hide_banner",
            "-nostats",
            "-f",
            "f32le",
            "-ac",
            "2",
            "-ar",
            str(sr),
            "-i",
            "pipe:0",
            "-af",
            "ebur128=peak=true:framelog=verbose",
            "-f",
            "null",
            "-",
        ],
        input=x.tobytes(),
        capture_output=True,
    )
    s = p.stderr.decode().split("Summary:")[-1]
    i = float(re.search(r"I:\s+(-?[\d.]+) LUFS", s).group(1))
    pk = re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", s).group(1)
    return i, (-99 if pk == "-inf" else float(pk))


def env(x, sr=SR, hop=256, win=1024):
    m = x.mean(1) if x.ndim == 2 else x
    m = np.pad(m, (win // 2, win))
    n = (len(m) - win) // hop
    f = np.lib.stride_tricks.sliding_window_view(m, win)[::hop][:n]
    return np.sqrt((f**2).mean(1) + 1e-12)


def stft(m, n=4096, hop=512):
    m = np.pad(m, (n // 2, n))
    f = np.lib.stride_tricks.sliding_window_view(m, n)[::hop] * np.hanning(n)
    return np.abs(np.fft.rfft(f, axis=1)).T


def feats(x, sr=SR):
    m = x.mean(1)
    e = env(x)
    pk = e.max()
    act = np.where(e > pk * 10 ** (-40 / 20))[0]
    hop = 256
    start = act[0] * hop / sr
    end = act[-1] * hop / sr
    S = stft(m)
    P = S**2
    fr = np.fft.rfftfreq(4096, 1 / sr)
    tot = P.sum(1)
    T = tot.sum() + 1e-12
    low = tot[fr < 200].sum() / T
    mid = tot[(fr >= 200) & (fr < 2000)].sum() / T
    hi = tot[(fr >= 2000)].sum() / T
    air = tot[fr >= 6000].sum() / T
    cen = (tot * fr).sum() / T
    band = (fr > 100) & (fr < 12000)
    lp = np.log(P[band] + 1e-9)
    flat = np.exp(lp.mean(0)) / (P[band].mean(0) + 1e-9)
    w = P[band].sum(0)
    flatm = float((flat * w).sum() / (w.sum() + 1e-12))
    # onsets by spectral flux
    S2 = stft(m, 1024, 256)
    L = np.log1p(S2 * 20)
    fl = np.maximum(0, np.diff(L, axis=1)).sum(0)
    fl = fl / (fl.max() + 1e-9)
    pks, _ = signal.find_peaks(fl, height=0.22, distance=int(0.055 * sr / 256))
    on = [round(float((p + 1) * 256 / sr), 3) for p in pks if e[min(p + 1, len(e) - 1)] > pk * 0.05]
    tp = float(np.argmax(e) * hop / sr)
    # dominant notes per onset
    names = "C C# D D# E F F# G G# A A# B".split()

    def note(f):
        k = int(round(69 + 12 * np.log2(f / 440)))
        return names[k % 12] + str(k // 12 - 1)

    notes = []
    for a in on[:14]:
        i = int((a + 0.03) * sr / 512)
        seg = S[:, i : i + 4].mean(1) if i < S.shape[1] else None
        if seg is None or not len(seg):
            continue
        b = (fr > 90) & (fr < 6000)
        q = np.where(b, seg, 0)
        pp, pr = signal.find_peaks(q, height=q.max() * 0.3, distance=3)
        top = sorted(pp, key=lambda k: -q[k])[:4]
        notes.append([note(fr[k]) for k in sorted(top)])
    return dict(
        dur=round(len(x) / sr, 2),
        start=round(start, 3),
        end=round(end, 2),
        active=round(end - start, 2),
        peakAt=round(tp, 2),
        low=round(float(low), 2),
        mid=round(float(mid), 2),
        hi=round(float(hi), 2),
        air=round(float(air), 2),
        cen=int(cen),
        flat=round(flatm, 3),
        on=on,
        notes=notes,
    )


def sheet(items, path, cols=3, tmax=None, W=520, H=250):
    from PIL import Image, ImageDraw, ImageFont

    try:
        font = ImageFont.truetype("/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc", 14)
    except Exception:
        font = ImageFont.load_default()
    rows = (len(items) + cols - 1) // cols
    img = Image.new("RGB", (cols * W, rows * H), (14, 16, 22))
    d = ImageDraw.Draw(img)
    fmin, fmax = 40, 16000
    ph = H - 86
    pw = W - 46
    for k, (title, x) in enumerate(items):
        ox, oy = (k % cols) * W, (k // cols) * H
        m = x.mean(1)
        f = feats(x)
        T = max(0.4, min(len(m) / SR, f["end"] + 0.15))
        if tmax:
            T = min(T, tmax)
        m = m[: int(T * SR)]
        S = stft(m, 2048, max(64, int(len(m) / pw / 1.0)))
        S = S[:, : max(1, int(len(m) / max(64, int(len(m) / pw))))]
        fr = np.fft.rfftfreq(2048, 1 / SR)
        ys = np.geomspace(fmax, fmin, ph)
        ii = np.clip((ys / (SR / 2048)).astype(int), 0, len(fr) - 1)
        G = 20 * np.log10(S[ii] + 1e-6)
        G = np.clip((G - G.max() + 65) / 65, 0, 1)
        c = np.stack(
            [
                np.clip(G * 2.2 - 0.6, 0, 1),
                np.clip(G * 1.6 - 0.35, 0, 1) ** 1.2,
                np.clip(0.25 * G + np.sin(G * 3.1) * 0.55, 0, 1),
            ],
            2,
        )
        im = Image.fromarray((c * 255).astype(np.uint8)).resize((pw, ph), Image.BILINEAR)
        img.paste(im, (ox + 40, oy + 24))
        d.text((ox + 6, oy + 4), title, fill=(240, 215, 150), font=font)
        for ff in (100, 1000, 10000):
            y = oy + 24 + int(np.log(fmax / ff) / np.log(fmax / fmin) * ph)
            d.text((ox + 4, y - 7), {100: "100", 1000: "1k", 10000: "10k"}[ff], fill=(150, 160, 180), font=font)
            d.line((ox + 36, y, ox + 40, y), fill=(150, 160, 180))
        wy = oy + 24 + ph + 18
        b = np.array_split(np.abs(m), pw)
        mx = max(1e-6, np.abs(m).max())
        for i, s in enumerate(b):
            if len(s):
                h = int(16 * s.max() / mx)
                d.line((ox + 40 + i, wy - h, ox + 40 + i, wy + h), fill=(120, 190, 255))
        st = 0.25 if T < 1.6 else 0.5 if T < 4 else 1
        t = 0
        while t < T:
            xx = ox + 40 + int(t / T * pw)
            d.line((xx, oy + 24 + ph, xx, oy + 24 + ph + 4), fill=(200, 200, 200))
            d.text((xx - 6, oy + H - 26), ("%g" % t), fill=(150, 160, 180), font=font)
            t += st
    img.save(path)
