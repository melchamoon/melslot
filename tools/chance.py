"""Render the backstage loop 「幕の向こう」. Run python tools/chance.py."""

from subprocess import run
import numpy as np
from compose import RATE, OUT, hz, eq, instrument, seconds, drums

# 16 bars of 4/4. MIDI roots and the upper chord voicings are deliberately
# independent: the pedal tone on B resolves to the first E minor downbeat.
bpm = 132
step = 15 / bpm
changes = [
    (40, [55, 59, 62, 66]), (38, [54, 57, 62, 64]),
    (36, [55, 59, 62, 64]), (35, [54, 59, 60, 63]),
    (40, [55, 59, 62, 66]), (43, [55, 59, 62, 69]),
    (45, [55, 60, 64, 71]), (35, [54, 57, 63, 66]),
]
answer = [
    [71, 74, 76, 78, 76], [74, 71, 69, 66, 69],
    [67, 71, 72, 76, 74], [71, 70, 71, 75, 78],
    [79, 78, 76, 74, 76], [74, 78, 79, 81, 79],
    [76, 72, 71, 69, 67], [66, 71, 75, 78, 83],
]
length = round(step * 256 * RATE)
bus = np.zeros((length, 2))
space = np.zeros_like(bus)


def mix(wave, tick, level, pan=0, wet=False):
    sample = level * wave[:, None] * np.sqrt([1 - pan, 1 + pan])
    at = round(tick * step * RATE) % length
    channel = space if wet else bus
    size = min(length - at, len(wave))
    channel[at:at + size] += sample[:size]
    channel[:len(wave) - size] += sample[size:]


def glass(note):
    # Short FM mallet with a clean fundamental and a slow stereo tail.
    t = seconds(1.65)
    phase = 2 * np.pi * hz(note) * t
    wave = np.sin(phase + .8 * np.exp(-9*t) * np.sin(3.007*phase))
    wave += .14 * np.sin(phase * 2.002) * np.exp(-5*t)
    return wave * np.minimum(t*330, 1) * np.exp(-4.2*t) * np.minimum(1, (1.65-t)*14)


def pad(note):
    t = seconds(21 * step)
    phase = 2 * np.pi * hz(note) * t
    tone = .5 * np.sin(phase * .997) + .5 * np.sin(phase * 1.003)
    tone += .23 * np.sin(phase * 2) + .08 * np.sin(phase * 3)
    envelope = np.minimum(1, t*3) * np.minimum(1, (21 * step - t)*1.7)
    return tone * envelope * (.78 + .22 * np.sin(2*np.pi*t/(step*4)-1))


def measure(bar):
    root, keys = changes[bar % 8]
    pos = bar * 16
    dark = bar < 8
    for j, note in enumerate(keys):
        mix(pad(note), pos, .059, [-.5, .4, -.25, .55][j])
    for tick, idx in enumerate([1, 2, 3, 2, 0, 1, 2, 3]):
        pan = -.52 if (bar + tick) % 2 else .47
        mix(instrument('keys', keys[idx], step * 3), pos + tick * 2, .075, pan, True)
    for tick in [0, 6, 8, 10, 14]:
        note = root - 12 if tick in (0, 8, 14) else root
        mix(instrument('bass', note, step * (3.4 if tick == 0 else 1.7)),
            pos + tick, .22 if tick % 4 == 0 else .136)
    for tick in [0, 3, 6, 8, 10, 11, 14]:
        if bar % 4 == 3 and tick >= 12:
            continue
        mix(drums['kick'], pos + tick, .6 if tick in [0, 6, 8, 10] else .22)
    for tick in (4, 12):
        if bar % 4 == 3 and tick == 12:
            continue
        mix(drums['snare'], pos+tick, .30 if dark else .41, -.13)
        mix(drums['snare'], pos+tick+.083, .13, .43, True)
    for tick in range(0, 16, 2):
        if bar % 4 == 3 and tick >= 12:
            break
        hat = 'crash' if bar % 4 == tick == 0 else 'open' if tick == 14 else 'hat'
        mix(drums[hat], pos+tick, .13 if tick % 4 != 0 else .21, .35)
    if bar % 4 == 3:
        for j, sound in enumerate(['snare', 'tom190', 'tom140', 'tom99']):
            mix(drums[sound], pos+12+j, .31, -.6+.36*j)
    if bar % 8 == 7:
        rise = drums['crash'][:round(step * 8 * RATE)][::-1]
        mix(rise, pos+8, .20, .2, True)
    if not dark:
        for tick in [0, 6, 8, 12]:
            mix(instrument('left', root+12, step*1.65), pos+tick, .063, -.63)
    melody = answer[bar % 8]
    taps = [0, 3, 6, 8, 13] if bar % 2 == 0 else [0, 4, 7, 10, 14]
    for j, (tick, pitch) in enumerate(zip(taps, melody)):
        if dark:
            mix(glass(pitch), pos+tick, .134, -.12, True)
        else:
            mix(instrument('lead', pitch-12, step * [2.3, 1.8, 1.7, 3.35, 1.45][j]),
                pos+tick, .116, .18, True)
            mix(glass(pitch), pos+tick, .064, -.36, True)


def render():
    for bar in range(16):
        measure(bar)
    music = bus + space
    for delay, gain in [(3*step, .17), (6*step, .06), (.031, .073)]:
        music += np.roll(space[:, ::-1], round(delay*RATE), axis=0) * gain
    # Keep all echoes in the loop. High-pass the complete period including
    # the final bar to make filter state continuous through the wrap.
    signal = eq(np.tile(music, (2, 1)).T, 31, 'highpass').T[-length:]
    song = .86 * np.tanh(1.4*signal)
    print(round(length / RATE, 3), 'seconds, RMS', round(np.mean(song**2)**.5, 3))
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2',
         '-i', '-', '-b:a', '160k', str(OUT / 'chance.mp3')],
        input=song.astype('<f4').tobytes(), check=True)


if __name__ == '__main__':
    render()
