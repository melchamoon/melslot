// One disposable mix per award, scheduled entirely on the Web Audio clock.
export type AwardSound = "session" | "bonus" | "guide";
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

// Three distinct four-note replies climb from D to E to G. Each has
// a small breath before the next attack, including on a phone speaker.
const trills = [
  [1174.66, 1479.98, 1760, 2349.32],
  [1318.51, 1661.22, 1975.53, 2637.02],
  [1567.98, 1975.53, 2349.32, 3135.96],
] as const;
function session(ctx: BaseAudioContext, mix: Gesture) {
  const { now, bus, voice, release } = mix;
  for (const [group, notes] of trills.entries()) {
    for (const [i, pitch] of notes.entries()) {
      const delay = group * 0.221 + i * 0.043;
      const at = now + delay;
      const final = group === 2 && i === 3;
      const length = final ? 0.255 : 0.119;
      const osc = voice("sine", delay, length);
      osc.frequency.setValueAtTime(pitch * 0.968, at);
      osc.frequency.exponentialRampToValueAtTime(pitch, at + 0.012);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(i === 0 ? 0.183 : 0.154, at + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.063, at + 0.036);
      amp.gain.exponentialRampToValueAtTime(0.00001, at + length - 0.003);
      osc.connect(amp).connect(bus);
      if (final) osc.onended = release;
    }
  }
}

// Both versions share exactly the same two upward bends. The brief zero
// between them hides the pitch reset. The long tail meets both light peaks.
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
const longBend = [
  [0.93, 2093],
  [1.05, 2444],
  [1.16, 2349],
  [1.86, 2349],
  [2.03, 2145],
  [2.15, 2740],
  [2.25, 2637],
  [2.89, 2637],
] as const;
const longContour = [
  [0.96, 0.33],
  [1.05, 0.73],
  [1.2, 0.56],
  [1.89, 0.29],
  [2.04, 0.24],
  [2.15, 0.68],
  [2.32, 0.41],
  [2.67, 0.16],
  [2.91, 0.025],
  [2.99, 0],
] as const;

function win(ctx: BaseAudioContext, mix: Gesture, long: boolean) {
  const { now, bus, voice, release } = mix;
  const duration = long ? 3 : 0.966;
  const pitches = long ? [...bend, ...longBend] : [...bend, [0.94, 2349]];
  const shape = long
    ? [...contour, ...longContour]
    : [...contour, [0.836, 0.18], [0.956, 0]];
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
  if (long) accents.push([1.05, 1174.7], [2.15, 1318.5]);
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

export function startAwardSound(
  ctx: BaseAudioContext,
  output: AudioNode,
  kind: AwardSound,
) {
  const mix = gesture(ctx, output);
  if (kind === "session") session(ctx, mix);
  else win(ctx, mix, kind === "guide");
  return mix.release;
}
