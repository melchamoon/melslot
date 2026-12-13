// Preserve the dynamics of a normal mix. When a chord, a voice and a hit
// coincide, bend the peaks smoothly toward 0.9 before hardware clipping.
const range = 4;
const knee = 0.625;
const headroom = 0.9 - knee;
export function outputCurve() {
  // An odd number of samples maps digital silence to exactly zero.
  const midpoint = 4096;
  const curve = new Float32Array(midpoint * 2 + 1);
  for (let i = 1; i <= midpoint; i++) {
    const x = (i * range) / midpoint;
    const sample =
      x <= knee ? x : knee + headroom * Math.tanh((x - knee) / headroom);
    curve[midpoint + i] = sample;
    curve[midpoint - i] = -sample;
  }
  return curve;
}

export function connectOutput(ctx: AudioContext, master: GainNode) {
  // WaveShaper clamps its input at 1. Scale the summed signal down before
  // the lookup so several simultaneous sources can share the same curve.
  const input = ctx.createGain();
  input.gain.value = 1 / range;
  const peaks = ctx.createWaveShaper();
  peaks.curve = outputCurve();
  master.connect(input).connect(peaks).connect(ctx.destination);
}
