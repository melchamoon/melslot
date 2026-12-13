"""明日の一曲目. The recorder scene is the first eight bars, 12.8s at 150."""

from functools import lru_cache
from subprocess import run

import numpy as np
from compose import OUT, RATE, hz, seconds, drums, instrument, eq, rng

t16 = 0.1
length = 256
mix = np.zeros((int(length * t16 * RATE), 2))
sin, pi = np.sin, np.pi
# A-flat, B-flat, G minor, C minor, F minor, B-flat, E-flat, C minor.
roots = [44, 46, 43, 48, 41, 46, 39, 48]
thirds = [4, 4, 3, 3, 3, 4, 4, 3]
melody = [
    [(0, 75), (3, 74), (6, 75), (8, 79), (12, 80)],
    [(0, 77), (4, 74), (6, 75), (10, 74), (14, 70)],
    [(0, 74), (3, 75), (6, 77), (8, 79), (12, 82)],
    [(0, 79), (4, 77), (6, 75), (8, 72), (14, 70)],
    [(0, 72), (3, 75), (6, 77), (8, 80), (12, 84)],
    [(0, 82), (4, 80), (6, 79), (10, 77), (14, 74)],
    [(0, 75), (3, 79), (6, 82), (8, 87), (12, 86)],
    [(0, 84), (4, 82), (6, 79), (8, 75), (14, 77)],
]


def add(y, pos, vol, pan=0):
    pos = round(pos * t16 * RATE) % len(mix)
    e = y[:, None] * np.sqrt([1 - pan, 1 + pan]) * vol
    count = min(len(e), len(mix) - pos)
    mix[pos : pos + count] += e[:count]
    mix[: len(e) - count] += e[count:]


@lru_cache(maxsize=192)
def softpiano(key, duration):
    t = seconds(duration * t16)
    hz0 = hz(key)
    signal = np.zeros_like(t)
    for drift in [-0.0007, 0.0009]:
        phase = 2 * pi * hz0 * (1 + drift) * t
        for n in range(1, 8):
            a = n * (1 + 0.00019 * n**2) ** 0.5
            signal += (
                sin(a * phase + 0.062 * n)
                * np.exp(-t * (1.58 + n * 0.77))
                * [1, 0.62, 0.26, 0.14, 0.092, 0.07, 0.05][n - 1]
                * 0.57
            )
    return signal * np.minimum(1, t * 418) * np.clip((t[-1] - t) * 8, 0, 1)


@lru_cache(maxsize=80)
def strings(key):
    t = seconds(1.76)
    drift = 0.00074 * sin(t * 29.94)
    alt = np.zeros_like(t)
    for change in [-0.0031, 0.0011, 0.0034]:
        phase = np.cumsum(2 * pi * hz(key) * (1 + change + drift) / RATE)
        alt += (
            sum(sin(n * phase + 0.03 * n) * n ** (-1.34) for n in range(1, 11)) * 0.28
        )
    return (
        eq(alt, 4760, "lowpass")
        * np.minimum(1, t * 3.47)
        * np.minimum(1, (t[-1] - t) * 3.7)
    )


def kit(key, when, gain, pan=0):
    add(drums[key], when, gain, pan)


for bar in range(16):
    b = bar % 8
    pos = bar * 16
    root = roots[b]
    third = thirds[b]
    delicate = bar < 4
    for i, note in enumerate([root + 12, root + 19, root + 24 + third, root + 31]):
        add(strings(note), pos, 0.068 if delicate else 0.077, (-1) ** i * 0.55)
    for i, note in enumerate(
        [
            root,
            root + 7,
            root + 12 + third,
            root + 19,
            root + 24,
            root + 19,
            root + 12 + third,
            root + 7,
        ]
    ):
        add(softpiano(note + 12, 9), pos + i * 2, 0.133 if delicate else 0.074, -0.443)
    for i, (beat, n) in enumerate(melody[b]):
        t = pos + beat
        duration = melody[b][i + 1][0] - beat if i < len(melody[b]) - 1 else 16 - beat
        add(softpiano(n, duration + 8), t, 0.175 if delicate else 0.132, 0.147)
        add(softpiano(n, duration + 7), t + 3, 0.046, -0.631)
        if bar >= 4:
            tone = instrument("lead", n - 12, (duration - 0.05) * t16)
            add(tone, t, 0.135, 0.073)
            add(tone, t + 3, 0.036, 0.591)
    for i in range(16):
        if delicate:
            if i in (0, 8):
                kit("kick", pos + i, 0.37)
                add(instrument("bass", root - 12, 0.672), pos + i, 0.127)
            if i in (4, 12):
                kit("snare", pos + i, 0.193)
            if not i % 2:
                kit("hat", pos + i, 0.174, -0.38)
        else:
            if i in (0, 3, 6, 8, 10, 11, 14):
                kit("kick", pos + i, 0.73)
            if b in (3, 7) and i >= 12:
                kit(
                    ["snare", "tom190", "tom140", "tom99"][i - 12],
                    pos + i,
                    0.51,
                    (i - 13.4) * 0.281,
                )
            elif i in (4, 12):
                kit("snare", pos + i, 0.64)
            if not i % 2:
                kit("ride" if b >= 4 else "hat", pos + i, 0.31, -0.387)
                add(
                    instrument("bass", root - 12 + (7 if i == 10 else 0), 0.19),
                    pos + i,
                    0.214,
                )
            if i in (0, 6, 8, 12):
                for side, pan in [("left", -0.8), ("right", 0.81)]:
                    add(
                        instrument(side, root, 0.20 if i == 6 else 0.382),
                        pos + i + 0.022 * pan,
                        0.098,
                        pan,
                    )
    if b in (0, 4, 5, 6) or bar >= 8:
        kit("crash", pos, 0.49 if bar >= 4 else 0.19, 0.482)
# Low and high bursts on the two kick drum cues and the cymbal response.
for k, tick in enumerate([13, 24, 38, 56, 64, 80, 92, 103, 112, 118]):
    t = seconds(1.13)
    air = eq(
        rng.standard_normal(len(t)), [62, 795 if k in (3, 4) else 2560], "bandpass"
    )
    boom = sin(2 * pi * (36 * t + 1.72 * (1 - np.exp(-t * 14)))) + air * 0.85
    add(boom * np.minimum(1, t * 80) * np.exp(-t * 6), tick, 0.263, (-1) ** k * 0.43)
    if k in (3, 4):
        kit("kick", tick, 0.61)
    if k == 5:
        kit("crash", tick, 0.356, -0.34)
for delay, vol in [
    (0.03, 0.057),
    (0.06, 0.047),
    (0.108, 0.046),
    (0.192, 0.032),
    (0.328, 0.023),
]:
    mix += np.roll(mix[:, ::-1], round(RATE * delay), axis=0) * vol
mix = np.tanh(mix * 1.36) * 0.828
print(len(mix) / RATE, float(np.mean(mix**2) ** 0.5))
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
        str(OUT / "finale.mp3"),
    ],
    input=mix.astype("<f4").tobytes(),
    check=True,
)
