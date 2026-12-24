"""厚みのある効果音を作る合成エンジン。録音素材を使わず、波形から作る。考え方は docs/sound-design.md を参照。"""

import numpy as np
from numba import njit
from scipy import signal
from lib import SR

FS = 88200
rng = np.random.default_rng(7)


def reseed(k):
    global rng
    rng = np.random.default_rng(k)


def n_(t):
    return max(1, int(round(t * FS)))


def T(n):
    return np.arange(n) / FS


NOTE = {
    "C": 0,
    "C#": 1,
    "Db": 1,
    "D": 2,
    "D#": 3,
    "Eb": 3,
    "E": 4,
    "F": 5,
    "F#": 6,
    "Gb": 6,
    "G": 7,
    "G#": 8,
    "Ab": 8,
    "A": 9,
    "A#": 10,
    "Bb": 10,
    "B": 11,
}


def m(s):
    return NOTE[s[:-1]] + 12 * (int(s[-1]) + 1)


def hz(k):
    return 440 * 2 ** ((np.asarray(k, float) - 69) / 12)


def curve(n, pts, k=1.0):
    """pts=[(秒,値[,曲がり])] 曲がり>1 は後半で急、<1 は前半で急"""
    t = T(n)
    out = np.full(n, float(pts[-1][1]))
    out[t <= pts[0][0]] = pts[0][1]
    for a, b in zip(pts[:-1], pts[1:]):
        i = (t >= a[0]) & (t < b[0])
        u = (t[i] - a[0]) / max(1e-9, b[0] - a[0])
        c = b[2] if len(b) > 2 else k
        out[i] = a[1] + (b[1] - a[1]) * u**c
    return out


def ad(n, a, d, s=0.0, hold=0.0):
    t = T(n)
    e = np.where(
        t < a, t / max(a, 1e-6), np.where(t < a + hold, 1.0, s + (1 - s) * np.exp(-(t - a - hold) / max(d, 1e-6)))
    )
    return e


def gate(x, rel=0.006):
    k = min(len(x), n_(rel))
    y = x.copy()
    w = np.linspace(1, 0, k)
    y[-k:] *= w[:, None] if y.ndim == 2 else w
    return y


@njit(cache=True)
def _saw(f, ph, fs):
    n = len(f)
    o = np.empty(n)
    for i in range(n):
        dt = f[i] / fs
        ph += dt
        if ph >= 1:
            ph -= 1
        v = 2 * ph - 1
        if ph < dt:
            x = ph / dt
            v -= x + x - x * x - 1
        elif ph > 1 - dt:
            x = (ph - 1) / dt
            v -= x * x + x + x + 1
        o[i] = v
    return o


def osc(f, shape="saw", ph=0.0):
    f = np.minimum(f, FS * 0.24)
    if shape == "saw":
        return _saw(f, ph, FS)
    if shape == "sq":
        return 0.5 * (_saw(f, ph, FS) - _saw(f, (ph + 0.5) % 1, FS)) * 1.0
    if shape == "pulse":
        return 0.5 * (_saw(f, ph, FS) - _saw(f, (ph + 0.22) % 1, FS))
    p = 2 * np.pi * (np.cumsum(f) / FS + ph)
    if shape == "sin":
        return np.sin(p)
    if shape == "sinsq":
        return np.tanh(2.6 * np.sin(p))
    if shape == "fm":
        return np.sin(p + 2.2 * np.sin(2 * p) + 0.8 * np.sin(5 * p))
    if shape == "bell":
        return np.sin(p + 1.6 * np.sin(3.5 * p))
    raise KeyError(shape)


def stack(pit, shape="saw", octs=((-12, 0.7), (0, 1), (12, 0.6)), uni=7, det=0.16, wide=1.0, shapes=None):
    """pit: 半音の時系列。octs を重ね、各層を uni 本にずらして左右に広げる"""
    n = len(pit)
    L = np.zeros(n)
    R = np.zeros(n)
    for oi, (o, g) in enumerate(octs):
        sh = shapes[oi] if shapes else shape
        for u in range(uni):
            s = 0 if uni == 1 else (u / (uni - 1) * 2 - 1)
            f = hz(pit + o + s * det + rng.normal(0, det * 0.12))
            w = osc(f, sh, rng.random())
            p = s * wide * (1 if u % 2 else -1)
            a = np.pi / 4 * (1 + p)
            gg = g / np.sqrt(uni)
            L += w * np.cos(a) * gg
            R += w * np.sin(a) * gg
    return np.stack([L, R], 1)


@njit(cache=True)
def _svf(x, fc, q, mode, fs):
    ic1 = 0.0
    ic2 = 0.0
    o = np.empty(len(x))
    k = 1 / q
    for i in range(len(x)):
        g = np.tan(np.pi * min(fc[i], fs * 0.45) / fs)
        a1 = 1 / (1 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v3 = x[i] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        if mode == 0:
            o[i] = v2
        elif mode == 1:
            o[i] = v1 * k
        else:
            o[i] = x[i] - k * v1 - v2
    return o


def filt(x, fc, q=0.7, mode="lp"):
    fc = np.full(len(x), float(fc)) if np.isscalar(fc) else fc
    md = {"lp": 0, "bp": 1, "hp": 2}[mode]
    return np.stack([_svf(x[:, c].copy(), fc, q, md, FS) for c in (0, 1)], 1)


def noise(n):
    return rng.normal(0, 0.33, (n, 2))


def whoosh(n, pts, q=1.2, k=1.0, mode="bp"):
    return filt(noise(n), curve(n, pts, k), q, mode)


def drive(x, amt=3.0, bias=0.08):
    y = np.tanh(x * amt + bias) - np.tanh(bias)
    return y / np.tanh(amt)


def fold(x, amt):
    return np.sin(x * amt)


def dc(x):
    return signal.sosfiltfilt(signal.butter(2, 24, "highpass", fs=FS, output="sos"), x, axis=0) if len(x) > 200 else x


def shelf(x, f, db, hi=True):
    s = signal.butter(1, f, "highpass" if hi else "lowpass", fs=FS, output="sos")
    return x + signal.sosfilt(s, x, axis=0) * (10 ** (db / 20) - 1)


def bell_eq(x, f, db, q=1.0):
    A = 10 ** (db / 40)
    w = 2 * np.pi * f / FS
    al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]
    a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


_ir = {}


def ir(t60, bright, size):
    key = (t60, bright, size)
    if key in _ir:
        return _ir[key]
    r = np.random.default_rng(int(t60 * 1000) + int(bright * 10))
    n = n_(t60 * 1.15)
    t = T(n)
    out = np.zeros((n, 2))
    for lo, hi, mul in ((60, 250, 1.15), (250, 1000, 1.0), (1000, 4000, 0.8 * bright), (4000, 16000, 0.45 * bright)):
        s = signal.butter(2, [lo, hi], "bandpass", fs=FS, output="sos")
        z = signal.sosfilt(s, r.normal(0, 1, (n, 2)), axis=0)
        z /= np.sqrt((z**2).mean()) + 1e-9
        out += z * np.exp(-6.91 * t / (t60 * mul))[:, None] * (1.0 if lo < 4000 else 0.75)
    b = n_(0.004 * size)
    out[:b] *= np.linspace(0, 1, b)[:, None]
    er = np.zeros_like(out)
    for i in range(10):
        d = n_((0.006 + 0.011 * i * r.uniform(0.7, 1.3)) * size)
        if d < n:
            er[d, i % 2] += r.choice([-1, 1]) * 0.8**i * 18
            er[min(n - 1, d + n_(0.0011)), 1 - i % 2] += r.choice([-1, 1]) * 0.8**i * 11
    out = out + er
    out /= np.sqrt((out**2).sum(0).mean())
    _ir[key] = out
    return out


def verb(x, t60=0.6, wet=0.25, bright=1.0, size=1.0, pre=0.0, hp=180):
    h = ir(t60, bright, size)
    y = signal.fftconvolve(np.concatenate([x, np.zeros((len(h), 2))]), h, axes=0)[: len(x) + len(h)]
    y = signal.sosfilt(signal.butter(2, hp, "highpass", fs=FS, output="sos"), y, axis=0)
    p = n_(pre)
    y = np.concatenate([np.zeros((p, 2)), y])
    o = np.zeros_like(y)
    o[: len(x)] += x
    return o + y * wet


def pingpong(x, dt=0.09, fb=0.35, wet=0.25, n=5):
    d = n_(dt)
    o = np.concatenate([x, np.zeros((d * n, 2))])
    for i in range(1, n + 1):
        z = x * (fb ** (i - 1)) * wet
        z = z[:, ::-1] if i % 2 else z
        g = np.array([0.45, 1.0]) if i % 2 else np.array([1.0, 0.45])
        o[d * i : d * i + len(x)] += z * g
    return o


def chorus(x, ms=9, dep=3.0, rate=0.9, wet=0.5):
    n = len(x)
    t = np.arange(n)
    o = x.copy()
    for c, ph in ((0, 0.0), (1, np.pi / 2)):
        for v, (r, p2) in enumerate(((rate, 0), (rate * 1.37, 2.1))):
            d = (ms + v * 4 + dep * np.sin(2 * np.pi * r * t / FS + ph + p2)) * FS / 1000
            o[:, c] += np.interp(t - d, t, x[:, (c + v) % 2], left=0) * wet * 0.7
    return o


def widen(x, amt=0.35, ms=11):
    d = n_(ms / 1000)
    mid = x.mean(1)
    s = np.concatenate([np.zeros(d), mid[:-d]]) if len(mid) > d else mid * 0
    s = signal.sosfilt(signal.butter(2, 300, "highpass", fs=FS, output="sos"), s)
    return x + np.stack([s, -s], 1) * amt


def kick(dur=0.25, f0=420, f1=52, tau=0.022, dec=0.09, click=0.5, drv=3.0, tone=1.0):
    n = n_(dur)
    t = T(n)
    f = f1 + (f0 - f1) * np.exp(-t / tau) + 1800 * np.exp(-t / 0.0022)
    s = np.sin(2 * np.pi * np.cumsum(f) / FS) * np.exp(-t / dec)
    s = np.stack([s, s], 1) * tone
    c = whoosh(n, [(0, 5200), (dur, 2600)], 0.8) * np.exp(-t / 0.006)[:, None] * click * 2.2
    return gate(drive(s + c, drv))


def boom(dur=0.9, f0=260, f1=38, dec=0.28, bright=1.0, air=0.5):
    """キックを歪ませ、広いリバーブ・帯域強調・圧縮で爆発音にする"""
    k = kick(dur * 0.5, f0, f1, 0.05, dec * 0.7, 0.9, 5.0)
    n = n_(dur)
    z = noise(n) * np.exp(-T(n) / (dec * 0.8))[:, None]
    z = filt(z, curve(n, [(0, 9000 * bright), (dur * 0.6, 700)], 0.5), 0.8, "lp") * air * 1.8
    b = np.zeros((n, 2))
    b[: len(k)] += k
    b = drive(b + z, 3.5)
    b = verb(b, 0.9 * dur + 0.25, 0.55, bright, 1.8, hp=45)
    return ott(shelf(bell_eq(b, 70, 5, 0.8), 3200, 6), 0.6)


def add(dst, x, at, g=1.0):
    i = n_(at) if at > 0 else 0
    if i + len(x) > len(dst):
        dst = np.concatenate([dst, np.zeros((i + len(x) - len(dst), 2))])
    dst[i : i + len(x)] += x * g
    return dst


def mix(*items):
    o = np.zeros((1, 2))
    for x, at, g in items:
        o = add(o, x, at, g)
    return o


@njit(cache=True)
def _envf(x, at, re):
    o = np.empty(len(x))
    e = 0.0
    for i in range(len(x)):
        v = x[i]
        e = at * e + (1 - at) * v if v > e else re * e + (1 - re) * v
        o[i] = e
    return o


def comp(x, thr, ratio, at=0.003, re=0.06, up=0.0, floor=-54):
    p = (x**2).mean(1)
    e = _envf(p, np.exp(-1 / (at * FS)), np.exp(-1 / (re * FS)))
    d = 10 * np.log10(e + 1e-10)
    g = np.where(d > thr, (thr - d) * (1 - 1 / ratio), 0.0)
    if up > 0:
        g = g + np.where(
            (d < thr) & (d > floor),
            np.minimum(16, (thr - d) * up),
            np.where(d <= floor, np.minimum(16, (thr - floor) * up) * np.clip(1 - (floor - d) / 14, 0, 1), 0),
        )
    return x * (10 ** (g / 20))[:, None]


def split(x, a=140, b=2600):
    lo = signal.sosfiltfilt(signal.butter(2, a, "lowpass", fs=FS, output="sos"), x, axis=0)
    hi = signal.sosfiltfilt(signal.butter(2, b, "highpass", fs=FS, output="sos"), x, axis=0)
    return lo, x - lo - hi, hi


def ott(x, amt=0.7, lo=0.0, mid=0.0, hi=0.0):
    """帯域別に強い所を抑え弱い所を持ち上げる"""
    x = x / (np.sqrt((x**2).mean()) + 1e-9) * 0.16
    L, M, H = split(x)
    y = (
        comp(L, -20, 4, 0.008, 0.09, 0.35) * 10 ** (lo / 20) * 1.1
        + comp(M, -22, 4, 0.004, 0.07, 0.45) * 10 ** (mid / 20) * 1.15
        + comp(H, -27, 4, 0.002, 0.05, 0.5) * 10 ** (hi / 20) * 1.35
    )
    return x * (1 - amt) + y * amt


def limit(x, ceil=0.97, look=0.0015, re=0.05):
    pk = np.abs(x).max(1)
    k = n_(look)
    from_ = np.lib.stride_tricks.sliding_window_view(np.pad(pk, (0, k)), k + 1).max(1)
    g = np.minimum(1, ceil / (from_ + 1e-9))
    e = 1 - _envf(1 - g, np.exp(-1 / (look * 0.35 * FS)), np.exp(-1 / (re * FS)))
    return np.clip(x * e[:, None], -ceil, ceil)


def tail(x, thr=-52, fade=0.03):
    e = np.abs(x).max(1)
    pk = e.max()
    w = np.where(e > pk * 10 ** (thr / 20))[0]
    x = x[: w[-1] + 1].copy()
    k = min(len(x) // 3, n_(fade))
    x[-k:] *= (np.linspace(1, 0, k) ** 1.5)[:, None]
    return x


TGT = None
PUSH = 0.0


def shares(x):
    y = x.mean(1)
    y = np.pad(y, (0, 8192))
    f = np.lib.stride_tricks.sliding_window_view(y, 8192)[::2048] * np.hanning(8192)
    P = (np.abs(np.fft.rfft(f, axis=1)) ** 2).sum(0)
    fr = np.fft.rfftfreq(8192, 1 / FS)
    t = P.sum() + 1e-12
    return np.array([P[fr < 200].sum(), P[(fr >= 200) & (fr < 2000)].sum(), P[fr >= 2000].sum()]) / t


def matcheq(x, tgt, lim=11.0, floor=(0, 0, 0)):
    """役割ごとの帯域比(200Hz/2kHz で3分割)に近づける"""
    g = np.zeros(3)
    L, M, H = split(x, 200, 2000)
    tg = np.array(tgt) / sum(tgt)
    for _ in range(8):
        y = L * 10 ** (g[0] / 20) + M * 10 ** (g[1] / 20) + H * 10 ** (g[2] / 20)
        s = shares(np.tanh(ott(y, 0.6) * 3.2))
        g = np.clip(g + 0.75 * 10 * np.log10(tg / (s + 1e-4)), -lim, lim)
        g -= g.mean() * 0.5
    return L * 10 ** (g[0] / 20) + M * 10 ** (g[1] / 20) + H * 10 ** (g[2] / 20)


def master(x, amt=0.6, push=9.0, clip=1.6, lo=0, mid=0, hi=0, width=1.0, end=None, fade=0.05, thr=-50):
    x = dc(x)
    if TGT is not None:
        x = matcheq(x / np.sqrt((x**2).mean() + 1e-12) * 0.16, TGT)
    x = ott(x, amt, lo, mid, hi)
    M, S = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    S = S - signal.sosfilt(signal.butter(2, 130, "lowpass", fs=FS, output="sos"), S)
    S = S * width
    x = np.stack([M + S, M - S], 1)
    x = x / np.abs(x).max() * 10 ** ((push + PUSH) / 20) * 0.7
    x = drive(x, clip / 1.6 if clip < 1.6 else 1.0, 0.0) if clip else x
    x = np.tanh(x * 0.9) / 0.9
    if end:
        x = x[: n_(end)].copy()
        k = min(len(x) // 2, n_(fade))
        x[-k:] *= (np.linspace(1, 0, k) ** 1.4)[:, None]
    x = limit(x)
    x = tail(x, thr, min(fade, 0.04))
    y = signal.resample_poly(x, 1, FS // SR, axis=0)
    return np.clip(y, -0.985, 0.985).astype(np.float32)
