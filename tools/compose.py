"""Render original instrumental loops. Requires numpy, scipy and ffmpeg."""
from pathlib import Path
import sys
from subprocess import run
from functools import lru_cache

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / 'public' / 'audio'
rng = np.random.default_rng(707)
sin = np.sin
pi = np.pi


def seconds(length):
    return np.arange(round(RATE * length)) / RATE


def eq(y, hz, kind):
    return sosfilt(butter(2, hz, btype=kind, fs=RATE, output='sos'), y)


def drum(name):
    t = seconds(1.7)
    noise = rng.normal(size=len(t))
    if name == 'kick':
        body = sin(2*pi*(49*t + 2.3*(1-np.exp(-t*75))))
        return body*np.exp(-t*14) + noise*.22*np.exp(-t*480)
    if name == 'snare':
        return (.7*sin(2*pi*(174*t+.5*(1-np.exp(-t*75))))*np.exp(-t*24)
                + eq(noise, [1250, 9500], 'bandpass')*.45*np.exp(-t*15))
    if name.startswith('tom'):
        return (sin(2*pi*(int(name[3:])*t+.6*(1-np.exp(-t*45))))*.75*np.exp(-t*10)
                + noise*.13*np.exp(-t*43))
    decay = {'hat': 50, 'open': 10, 'crash': 2.8, 'ride': 7}[name]
    metal = sum(np.sign(sin(t*2*pi*f)) for f in (3111, 4055, 5077, 6201))
    return eq(noise+metal*.25, 6500, 'highpass')*.24*np.exp(-t*decay)


def hz(n):
    return 440*2**((n-69)/12)


@lru_cache(maxsize=512)
def instrument(name, midi, duration):
    t = seconds(duration)
    f = hz(midi)
    phase = 2*pi*f*t
    if name == 'bass':
        x = np.tanh(1.6*sin(phase)+.46*sin(phase*2)+.32*sin(phase*3)*np.exp(-7*t))
    if name == 'keys':
        x = sin(phase + (1.1*np.exp(-t*6)+.12)*sin(phase*2.005))
        x *= np.exp(-t*2.8)
    if name in ('left', 'right', 'lead'):
        # Two independently tuned strings per power chord into a soft-clipped amp.
        x = 0
        lead = name == 'lead'
        for n in ([midi] if lead else [midi, midi+7, midi+12]):
            p = 2*pi*hz(n)*t*(.997 if name=='left' else 1.002)
            p += .14*sin(t*34)*np.minimum(1,t*6) if lead else 0
            for h in range(1, 11):
                x += (sin(p*h + .19*h)*np.exp(-t*h*.85)/h
                      *sin(h*.41*pi)*sin(h*.25*pi))
        x = np.tanh(eq(x, 100, 'highpass')*(5 if lead else 3))
        x = eq(eq(x, 3900, 'lowpass'), 4200, 'lowpass')
    return x*np.minimum(1,t*280)*np.clip((duration-t)*50,0,1)


drums = {n: drum(n) for n in ['kick','snare','hat','open','ride','crash','tom190','tom140','tom99']}
# Chord roots and major/minor thirds in the arrangement.
progressions = {
    'normal': (120, [(41,4),(43,4),(40,3),(45,3),(41,4),(43,4),(45,3),(48,4)]),
    'cz': (150, [(38,3),(38,3),(39,4),(41,4),(38,3),(41,4),(43,3),(45,4)]),
    'rush': (168, [(41,4),(43,4),(45,3),(48,4),(41,4),(40,3),(38,3),(40,4)]),
    'upper': (192, [(38,3),(46,4),(41,4),(48,4),(38,3),(46,4),(43,3),(45,4)]),
    'bonus': (180, [(48,4),(43,4),(45,3),(40,3),(41,4),(48,4),(38,3),(43,4)]),
}


def render(mode):
    bpm, chords = progressions[mode]
    step = 15 / bpm
    track = np.zeros((round(RATE*step*16*len(chords)*2), 2))

    def mix(y, pos, volume, pan=0):
        offset = round(pos*step*RATE) % len(track)
        sample = y[:,None]*np.sqrt([1-pan,1+pan])*volume
        end = min(len(y),len(track)-offset)
        track[offset:offset+end] += sample[:end]
        if len(y)>end:
            track[:len(y)-end] += sample[end:]

    def note(name, n, pos, length, vol, pan=0):
        y = instrument(name, n, length*step)
        mix(y, pos, vol, pan)
        if name in ('keys','lead'):
            mix(y, pos+3, vol*.22, -.65)
            mix(y, pos+6, vol*.1, .65)

    calm = mode == 'normal'
    for bar,(root,third) in enumerate(chords*2):
        pos = bar*16
        fill = bar%4==3
        for i in range(16):
            p=pos+i
            if i in ([0,6,10] if calm else [0,3,6,8,10,11,14]):
                mix(drums['kick'],p,.72)
            if fill and i>=12:
                mix(drums[['snare','tom190','tom140','tom99'][i-12]],p,.52,(i-13)*.26)
            elif i in (4,12):
                mix(drums['snare'],p,.55)
            if i==0 and bar%4==0:
                mix(drums['crash'],p,.58,-.38)
            if i%2==0 or (mode=='cz' and bar%4>=2):
                cymbal = 'open' if i==14 else 'ride' if mode=='bonus' else 'hat'
                mix(drums[cymbal],p,.34 if i%4==0 else .2,.44)
        chord = [root,root+third,root+7,root+12,root+12+third,root+19]
        for i in range(0,16,2):
            n = root-12 + (7 if i==10 else 12 if i==14 else 0)
            note('bass',n,pos+i,1.9,.24)
        if calm:
            for i in (0,6,10):
                for n in chord[1:4]:
                    note('keys',n+12,pos+i,5,.084,-.25)
        else:
            for i,length in ([(0,5),(6,1.8),(8,3),(12,3.8)] if mode!='cz'
                             else [(0,1.5),(3,1.4),(6,1.5),(8,1.5),(10,1.5),(14,1.5)]):
                for side,pan in [('left',-.76),('right',.76)]:
                    note(side,root,pos+i,length,.14,pan)
        rhythm = [(0,2),(3,3),(6,4),(10,2),(12,1)] if bar%2==0 else [(0,3),(4,2),(6,1),(8,2),(14,0)]
        if mode=='cz':
            rhythm = list(enumerate([0,1,2,3,4,3,2,1]))
            rhythm = [(i*2,j) for i,j in rhythm]
        if bar>=8:
            rhythm=[(i,5-j) for i,j in rhythm]
        if mode=='upper':
            rhythm = [(0,1),(2,2),(4,3),(7,4),(10,3),(12,2),(14,3)] if bar%2==0 else [(0,5),(6,4),(8,3),(11,1),(14,2)]
            if bar%4==3:
                rhythm = [(i*2,j) for i,j in enumerate([0,1,2,3,5,4,3,2])]
            for i,j in rhythm:
                note('keys',chord[max(0,j-1)]+24,pos+i,2.4,.12,-.33)
            if bar>=8:
                for i in [1,5,9,13]:
                    mix(drums['kick'],pos+i,.43)
        for i,j in rhythm:
            if calm and bar%4 in (0,3):
                continue
            note('keys' if calm or mode=='cz' else 'lead',chord[j]+24,pos+i,
                 1.8 if mode=='cz' else 3.2,.12 if calm else .145,.12)
    for delay,vol in [(0.043,.06),(.071,.04),(.101,.035)]:
        track += np.roll(track[:,::-1], round(RATE*delay), axis=0)*vol
    track = np.tanh(track*1.28)*.8
    print(mode, round(len(track)/RATE,3), 's, RMS', round(np.mean(track**2)**.5,3))
    run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','2',
         '-i','-','-b:a','160k',str(OUT/(mode+'.mp3'))],input=track.astype('<f4').tobytes(),check=True)


if __name__=="__main__":
    for mode in sys.argv[1:] or progressions:
        render(mode)
