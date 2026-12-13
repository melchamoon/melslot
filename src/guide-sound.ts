// One three-second gesture. Pitches are in Hz and times are relative to
// the first flash. The two smaller lifts meet the two later light peaks.
const bend = [
  [0, 376],
  [0.046, 895],
  [0.113, 1795],
  [0.177, 2272],
  [0.234, 2116],
  [0.36, 2093],
  [0.93, 2093],
  [1.05, 2444],
  [1.16, 2349],
  [1.86, 2349],
  [2.03, 2145],
  [2.15, 2740],
  [2.25, 2637],
  [2.89, 2637],
] as const;
const contour = [
  [0, 0],
  [0.014, 0.54],
  [0.088, 1],
  [0.26, 0.73],
  [0.65, 0.49],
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
export function startGuideSound(ctx: BaseAudioContext, output: AudioNode) {
  const now = ctx.currentTime;
  const end = now + 3;
  const bus = ctx.createGain();
  bus.connect(output);
  const voices: OscillatorNode[] = [];
  function voice(type: OscillatorType, start: number, until: number) {
    const tone = ctx.createOscillator();
    tone.type = type;
    tone.start(start);
    tone.stop(until);
    voices.push(tone);
    return tone;
  }

  // A fast, shallow trill spreads into a slower vibrato as the bend settles.
  const vibrato = voice("sine", now, end);
  const depth = ctx.createGain();
  vibrato.frequency.setValueAtTime(28, now);
  vibrato.frequency.exponentialRampToValueAtTime(9.6, now + 0.4);
  vibrato.frequency.linearRampToValueAtTime(6.8, now + 2.95);
  depth.gain.setValueAtTime(9, now);
  depth.gain.linearRampToValueAtTime(35, now + 0.19);
  depth.gain.linearRampToValueAtTime(14, now + 0.72);
  depth.gain.linearRampToValueAtTime(6, now + 2.97);
  vibrato.connect(depth);

  // Soft lower octave for phone speakers, beating unisons and a glassy fifth.
  for (const [type, ratio, level] of [
    ["triangle", 0.5, 0.061],
    ["sine", 1, 0.113],
    ["sine", 1.0028, 0.04],
    ["sine", 1.502, 0.026],
  ] as const) {
    const tone = voice(type, now, end);
    const amp = ctx.createGain();
    depth.connect(tone.detune);
    for (const [at, hz] of bend) {
      if (at === 0) tone.frequency.setValueAtTime(hz * ratio, now);
      else tone.frequency.exponentialRampToValueAtTime(hz * ratio, now + at);
    }
    for (const [at, value] of contour) {
      if (at === 0) amp.gain.setValueAtTime(0, now);
      else amp.gain.linearRampToValueAtTime(level * value, now + at);
    }
    tone.connect(amp).connect(bus);
  }

  // Three short trails of harmonics. Schedule on the audio clock so a
  // delayed animation frame never plays several attacks at once.
  for (const [beat, root] of [
    [0, 1046.5],
    [1.05, 1174.7],
    [2.15, 1318.5],
  ]) {
    for (const [i, ratio] of [1, 1.5, 2, 3].entries()) {
      const at = now + beat + i * 0.046;
      const tone = voice("sine", at, at + 0.56);
      const amp = ctx.createGain();
      const hz = root * ratio;
      tone.frequency.setValueAtTime(hz * 0.957, at);
      tone.frequency.exponentialRampToValueAtTime(hz, at + 0.03);
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(0.047 - i * 0.006, at + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.00001, at + 0.55);
      tone.connect(amp).connect(bus);
    }
  }

  // Disconnect the entire mix on interruption, including future shimmer
  // voices. An AudioContext may be suspended immediately after muting.
  let done = false;
  function release() {
    if (done) return;
    done = true;
    bus.disconnect();
    depth.disconnect();
    for (const tone of voices) {
      if (ctx.currentTime < end) tone.stop();
      tone.disconnect();
    }
  }
  vibrato.onended = release;
  return release;
}
