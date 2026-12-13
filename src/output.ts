import { checkBeats, clickPeriod } from "./timing.ts";

// Preserve the dynamics of a normal mix. When a chord and a hit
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

export function metronomeClick(bus: GainNode, t: number, accent: boolean) {
  const ctx = bus.context;
  const click = ctx.createOscillator();
  const volume = ctx.createGain();
  volume.gain.setValueAtTime(0, t);
  volume.gain.linearRampToValueAtTime(0.48, t + 0.002);
  volume.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
  click.frequency.value = accent ? 1670 : 1230;
  click.connect(volume).connect(bus);
  click.start(t);
  click.stop(t + 0.1);
}

export function calibration(
  ctx: AudioContext,
  output: AudioNode | undefined,
  done: () => void,
) {
  const bus = ctx.createGain();
  if (output) bus.connect(output);
  const interval = clickPeriod / 1000;
  const zero = ctx.currentTime + 0.28 + interval * 4;
  for (let i = -4; i < checkBeats; i++)
    metronomeClick(bus, zero + i * interval, i % 4 === 0);
  return {
    now: () => (ctx.currentTime - zero - (ctx.outputLatency || 0)) * 1000,
    dispose() {
      bus.disconnect();
      done();
    },
  };
}
