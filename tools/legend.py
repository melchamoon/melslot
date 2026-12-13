"""The two-stage concert theme. First six bars follow the 300-frame cut."""

from subprocess import run
from functools import lru_cache
import numpy as np
from compose import OUT, RATE, hz, seconds, drums, instrument, eq, rng

step = 15 / 144
bars = [(40, 3), (43, 4), (38, 4), (45, 4), (48, 4), (38, 4), (40, 3), (47, 4)]
wave = np.zeros((round(256 * step * RATE), 2))
sin, pi = np.sin, np.pi


def add(sample, pos, volume, pan):
    offset = round(pos * step * RATE) % len(wave)
    channel = sample[:, None] * np.sqrt([1 - pan, 1 + pan]) * volume
    end = min(len(wave) - offset, len(channel))
    wave[offset : offset + end] += channel[:end]
    wave[: len(channel) - end] += channel[end:]


def kit(name, pos, vol, pan):
    add(drums[name], pos, vol, pan)


@lru_cache(maxsize=128)
def string(key, length, detune=0.0, bend=0.0):
    t = seconds(length * step)
    rate = (
        hz(key)
        * 2
        ** (
            (
                detune
                + np.minimum(1, t * 4) * bend
                + 0.21 * sin(34 * t) * np.clip(t * 7 - 0.7, 0, 1)
            )
            / 12
        )
    ) / RATE
    phase = np.cumsum(rate) * 2 * pi
    overtones = sum(
        sin(phase * h + 0.29 * h) * (0.54 ** (h - 1)) * np.exp(-t * h * 0.81)
        for h in range(1, 8)
    )
    volts = eq(overtones, 130, "highpass")
    pick = rng.standard_normal(len(t)) * np.exp(-t * 110)
    y = eq(np.tanh(3.1 * volts + 0.22 * pick), 4900, "lowpass")
    return y * np.minimum(1, t * 460) * np.clip((t[-1] - t) * 27, 0, 1)


def solo(key, pos, length, accent=False):
    sample = string(key - 2 if accent else key, length, 0.0, 2.0 if accent else 0.0)
    add(sample, pos, 0.155, 0.076)
    add(sample, pos + 3, 0.041, -0.63)
    add(sample, pos + 5.98, 0.024, 0.64)


riffs = [
    [(0, 71, 3), (3, 74, 2), (5, 76, 3), (8, 78, 2), (10, 79, 5.5)],
    [(0, 74, 2), (2, 71, 2), (4, 67, 3), (7, 69, 3), (10, 71, 2), (12, 74, 3.6)],
    [(0, 69, 4), (6, 71, 2), (8, 69, 3), (12, 66, 2), (14, 69, 2)],
    [(0, 76, 7.5), (8, 74, 2), (10, 73, 2), (12, 71, 4)],
    [(0, 72, 3), (3, 74, 2), (5, 76, 2), (7, 79, 4), (12, 76, 2), (14, 74, 2)],
    [(0, 78, 3), (4, 76, 3), (8, 74, 7.8)],
    [
        (0, 76, 1.9),
        (2, 79, 1.9),
        (4, 83, 3.5),
        (8, 81, 1.8),
        (10, 79, 1.8),
        (12, 78, 3.6),
    ],
    [(0, 75, 2), (3, 71, 2), (6, 66, 3.5), (10, 75, 5.9)],
]

for bar, (root, third) in enumerate(bars * 2):
    base = bar * 16
    # Pulse, snare backbeat and two-handed tom rolls
    for i in range(16):
        p = base + i
        if i in [0, 3, 6, 8, 10, 11, 14]:
            kit("kick", p, 0.83, 0)
        fill = bar % 8 == 2 or (bar % 8 == 4 and i >= 8) or bar % 8 == 7 and i >= 12
        if fill:
            j = i % 8
            kit(
                [
                    "snare",
                    "snare",
                    "tom190",
                    "tom190",
                    "tom140",
                    "tom140",
                    "tom99",
                    "tom99",
                ][j],
                p,
                0.55 if j % 2 == 0 else 0.4,
                (j - 3.5) * 0.138,
            )
        elif i % 2 == 0:
            if i in (4, 12):
                kit("snare", p, 0.64, 0.026)
            cymbal = ("open" if i == 14 else "hat") if bar < 8 else "ride"
            kit(cymbal, p, 0.36 if i % 4 == 0 else 0.25, -0.42)
        if i == 0 or (bar % 8 == 5 and i == 8):
            kit("crash", p, 0.48, (-1) ** bar * 0.41)
        if i % 2 == 0:
            n = root - 12 + (7 if i in [6, 10] else 12 if i == 14 else 0)
            add(instrument("bass", n, step * 1.93), p, 0.263, 0)
    for side, pan in [("left", -0.823), ("right", 0.823)]:
        for i in (0, 3, 6, 8, 12, 14):
            amount = 2.86 if i < 6 else 3.8 if i == 8 else 1.78
            add(
                instrument(side, root, step * amount),
                base + i + (0 if pan < 0 else 0.037),
                0.118,
                pan,
            )
    for i, key, length in riffs[bar % 8]:
        solo(key, base + i, length, length >= 5)
        if bar >= 8:
            for n in [root + 19, root + 24, root + 24 + third]:
                add(instrument("keys", n, step * 2.42), base + i, 0.054, -0.49)
    if bar in [3, 5, 8, 10, 13, 15]:
        k = base + 8
        t = seconds(4 * step)
        # a snapped octave, palm-muted before the next accent
        sample = np.sin(2 * pi * hz(root + 31) * t) * np.exp(-t * 7)
        add(sample, k, 0.136, -0.468)
for delay, volume in [(0.032, 0.048), (0.062, 0.045), (0.099, 0.047), (0.134, 0.018)]:
    wave += np.roll(wave[:, ::-1], round(delay * RATE), axis=0) * volume

wave = np.tanh(wave * 1.23) * 0.796
print(len(wave) / RATE, "s", np.mean(wave**2) ** 0.5)
run(
    [
        "ffmpeg",
        "-v",
        "error",
        "-y",
        "-f",
        "f32le",
        "-ar",
        str(RATE),
        "-ac",
        "2",
        "-i",
        "-",
        "-b:a",
        "192k",
        str(OUT / "legend.mp3"),
    ],
    input=wave.astype("<f4").tobytes(),
    check=True,
)
