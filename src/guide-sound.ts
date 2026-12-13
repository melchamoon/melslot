// One disposable mix per award, scheduled entirely on the Web Audio clock.
function gesture(ctx: BaseAudioContext, output: AudioNode) {
  const bus = ctx.createGain();
  bus.connect(output);
  const nodes: OscillatorNode[] = [];
  const now = ctx.currentTime;
  function voice(type: OscillatorType, at: number, duration: number) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.start(now + at);
    osc.stop(now + at + duration);
    nodes.push(osc);
    return osc;
  }
  function release() {
    bus.disconnect();
    for (const osc of nodes) {
      osc.onended = null;
      osc.stop();
      osc.disconnect();
    }
    nodes.length = 0;
  }
  return { voice, bus, now, release };
}
type Gesture = ReturnType<typeof gesture>;

// The short movie-preview cue has two bends separated by a pitch reset.
const bend = [
  [0, 438],
  [0.051, 1128],
  [0.121, 2230],
  [0.162, 2414],
  [0.221, 2217],
  [0.307, 2093],
  [0.329, 503],
  [0.378, 1245],
  [0.441, 2504],
  [0.49, 2840],
  [0.562, 2637],
  [0.72, 2490],
] as const;
const contour = [
  [0, 0],
  [0.012, 0.51],
  [0.09, 1],
  [0.168, 0.81],
  [0.24, 0.51],
  [0.287, 0.22],
  [0.308, 0],
  [0.329, 0],
  [0.341, 0.56],
  [0.419, 1],
  [0.498, 0.83],
  [0.572, 0.67],
  [0.72, 0.47],
] as const;
function win(ctx: BaseAudioContext, mix: Gesture) {
  const { now, bus, voice, release } = mix;
  const duration = 0.966;
  const pitches = [...bend, [0.94, 2349]];
  const shape = [...contour, [0.836, 0.18], [0.956, 0]];
  const vibrato = voice("sine", 0, duration);
  const depth = ctx.createGain();
  vibrato.frequency.setValueAtTime(28, now);
  vibrato.frequency.exponentialRampToValueAtTime(10, now + 0.29);
  vibrato.frequency.exponentialRampToValueAtTime(24, now + 0.349);
  vibrato.frequency.exponentialRampToValueAtTime(9.6, now + 0.67);
  vibrato.frequency.linearRampToValueAtTime(6.8, now + duration - 0.02);
  depth.gain.setValueAtTime(9, now);
  depth.gain.linearRampToValueAtTime(35, now + 0.19);
  depth.gain.linearRampToValueAtTime(14, now + 0.72);
  depth.gain.linearRampToValueAtTime(6, now + duration - 0.03);
  vibrato.connect(depth);
  for (const [type, ratio, level] of [
    ["triangle", 0.5, 0.061],
    ["sine", 1, 0.113],
    ["sine", 1.0028, 0.04],
    ["sine", 1.502, 0.026],
  ] as const) {
    const tone = voice(type, 0, duration);
    const amp = ctx.createGain();
    depth.connect(tone.detune);
    for (const [at, hz] of pitches) {
      if (at === 0) tone.frequency.setValueAtTime(hz * ratio, now);
      else tone.frequency.exponentialRampToValueAtTime(hz * ratio, now + at);
    }
    for (const [at, value] of shape) {
      if (at === 0) amp.gain.setValueAtTime(0, now);
      else amp.gain.linearRampToValueAtTime(level * value, now + at);
    }
    tone.connect(amp).connect(bus);
  }
  // A short glassy trail follows each rise, without another full fanfare.
  const accents = [
    [0, 1046.5],
    [0.329, 1318.5],
  ];
  for (const [beat, root] of accents) {
    for (const [i, ratio] of [1, 1.5, 2, 3].entries()) {
      const delay = beat + i * 0.046;
      const at = now + delay;
      const tone = voice("sine", delay, 0.39);
      const amp = ctx.createGain();
      const hz = root * ratio;
      tone.frequency.setValueAtTime(hz * 0.957, at);
      tone.frequency.exponentialRampToValueAtTime(hz, at + 0.03);
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(0.047 - i * 0.006, at + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.00001, at + 0.38);
      tone.connect(amp).connect(bus);
    }
  }
  vibrato.onended = release;
}

export function startAwardSound(ctx: BaseAudioContext, output: AudioNode) {
  const mix = gesture(ctx, output);
  win(ctx, mix);
  return mix.release;
}
