"""Render three original 16-bar challenge scores with numpy, scipy, Node 24 and FFmpeg."""
import json
from functools import lru_cache
from pathlib import Path
from subprocess import check_output, run

import numpy as np
from compose import RATE, OUT, drums, seconds, instrument, eq, hz

ROOT = Path(__file__).resolve().parents[1]
PI = np.pi


@lru_cache(maxsize=512)
def solo(note, duration):
    """Picked string with a short scoop into pitch and delayed vibrato."""
    t = seconds(duration)
    f = hz(note)
    vibrato = np.clip((t-.08)*9, 0, 1)*np.sin(2*PI*5.4*t)
    phase = 2*PI*f*(t-.0005*(1-np.exp(-90*t))+.00011*vibrato)
    harmonics = range(1, min(int(15000/f), 11))
    string = sum(np.sin(phase*n+.06*n)*np.sin(.27*PI*n)*np.exp(-n*1.9*t)/n for n in harmonics)
    attack = np.sin(phase*6.27)*.18*np.exp(-120*t)
    amp = np.tanh(2.8*(string + attack))
    amp = eq(eq(amp, 160, 'highpass'), 4500, 'lowpass')
    return amp*np.minimum(1, t*450)*np.clip((duration-t)*65, 0, 1)


def render(name, score):
    step = 15 / score['bpm']
    shape = (round(RATE*step*256), 2)
    kit, band, lead = [np.zeros(shape) for _ in range(3)]
    snare = name == 'songDrum'
    duo = name == 'songDuo'
    accents = np.ones(shape[0])

    def play(bus, wave, tick, level, pan=0):
        index = round(RATE*tick*step) % len(bus)
        mix = wave[:, None]*np.sqrt([1-pan, 1+pan])*level
        n = min(len(mix), len(bus)-index)
        bus[index:index+n] += mix[:n]
        bus[:len(mix)-n] += mix[n:]

    def part(bus, patch, pitch, tick, length, level, pan=0):
        wave = solo(pitch, step*length) if patch == 'solo' else instrument(patch, pitch, step*length)
        play(bus, wave, tick, level, pan)

    for bar, m in enumerate(score['bars']):
        pos = 16*bar
        root, third = m['root'], m['third']
        fill = m['beat'] in ('roll', 'stop')
        for i in m['kick']:
            play(kit, drums['kick'], pos+i, .76 if i % 2 == 0 else .57)
            first = round(step*RATE*(pos+i))
            gap = round(step*RATE*.85)
            accents[first:first+gap] *= np.linspace(.67, 1, gap)
        for i in m['snare']:
            play(kit, drums['snare'], pos+i, .78 if snare else .6, -.08)
            play(kit, drums['tom190'], pos+i+.035, .115, .18)
        for i in m['ghost']:
            if fill and i >= 13:
                patch = ['tom190','tom140','tom99'][i-13]
                play(kit, drums[patch], pos+i, .56, (i-14)*.42)
            else:
                play(kit, drums['snare'], pos+i, (.31 if snare else .17)*(1.25 if i % 2 else .88), -.16)
        for i in m['hats']:
            if i == 0 and bar % 4 == 0:
                play(kit, drums['crash'], pos, .5, -.37)
            else:
                patch = 'open' if i == 14 and not fill else 'ride' if duo and bar < 8 else 'hat'
                play(kit, drums[patch], pos+i, .32 if i % 4 == 0 else .22, .44)
        for j, i in enumerate(m['chords']):
            end = (m['chords']+[16])[j+1]
            length = (end-i)*(.7 if end-i <= 3 else .95)
            if snare:
                for pitch in (root+third, root+10+(third == 4), root+14):
                    part(band, 'keys', pitch+12, pos+i, min(length, 2.1), .078, -.4)
            else:
                for side, pan in [('left', -.75), ('right', .75)]:
                    part(band, side, root, pos+i, length, .134, pan)
        bass = sorted(set(m['kick'] + ([4, 12] if snare else m['chords'])))
        for j, i in enumerate(bass):
            end = (bass+[16])[j+1]
            pitch = root + (7 if i in (6, 11) else 12 if i == 14 else 0)
            part(band, 'bass', pitch-12, pos+i, (end-i)*.88, .255)
        for j, (i, pitch) in enumerate(m['lead']):
            end = (m['lead']+[[16]])[j+1][0]
            length = (end-i)*.985
            if snare:
                part(lead, 'keys', pitch, pos+i, length, .163, .2)
                part(lead, 'keys', pitch+12, pos+i, min(1.45, length), .059, -.25)
            else:
                part(lead, 'solo', pitch-12 if duo else pitch, pos+i, length, .202, -.1)
                if duo:
                    part(lead, 'keys', pitch, pos+i, length, .127, .35)
                elif bar >= 8:
                    part(lead, 'lead', pitch-12, pos+i, length, .081, .48)

    # Circular returns retain release tails at the end of the final measure.
    def delay(bus, ticks):
        return np.roll(bus[:, ::-1], round(RATE*ticks*step), axis=0)
    wet = lead + .17*delay(lead, 3) + .08*delay(lead, 6)
    room = .048*delay(kit, .39) + .036*delay(kit, .61)
    mix = kit + room + (band + wet)*accents[:, None]
    mix = eq(np.tile(mix.T, 2), 32, 'highpass').T[-len(mix):]
    gain = {'songDrum': 1.31, 'songGuitar': 1.15, 'songDuo': 1.15}[name]
    master = np.tanh(gain*mix)*.82
    run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2',
         '-i', '-', '-b:a', '160k', str(OUT/(name+'.mp3'))], input=master.astype('<f4').tobytes(), check=True)


if __name__ == '__main__':
    module = 'import {challengeScores} from "./src/challenge-score.ts"; console.log(JSON.stringify(challengeScores))'
    scores = json.loads(check_output(['node', '--input-type=module', '-e', module], cwd=ROOT))
    for song, data in scores.items():
        render(song, data)
