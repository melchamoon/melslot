import { prepareBank } from "./sample-bank.ts";
import type { Bank, Cue, Receiver, Sample } from "./sample-bank.ts";

type Voice = { key: Cue; stop: (fade: number) => void };
type Request<Output> = { key: Cue; output: Output; time: number; gain: number };
type Start<Buffer, Output> = (
  bus: Output,
  sample: Sample<Buffer>,
  offset: number,
  delay: number,
  ended: () => void,
) => Voice["stop"] | undefined;

// Reel strikes have independent tails. The other cues are single voices:
// replaying a preview fades the old take, including any still decoding.
export function cabinetPlayer<Buffer extends { duration: number }, Output>(
  load: (receive: Receiver<Buffer>) => Promise<unknown>,
  start: Start<Buffer, Output>,
  clock = () => performance.now(),
) {
  const active = new Set<Voice>();
  const fading = new Set<Voice>();
  const pending = new Set<Request<Output>>();
  const samples: Bank<Buffer> = new Map();
  let warming = true;

  function fade(voice: Voice, duration: number) {
    active.delete(voice);
    fading.add(voice);
    voice.stop(duration);
  }
  function stopSample(key: Cue, duration = 0.025) {
    for (const req of pending) if (req.key === key) pending.delete(req);
    for (const voice of active) if (voice.key === key) fade(voice, duration);
  }
  function fadeSamples(duration: number) {
    pending.clear();
    for (const voice of active) fade(voice, duration);
  }
  function silenceSamples() {
    pending.clear();
    // Disconnect even the tail of a scheduled fade before suspension.
    for (const set of [active, fading]) {
      for (const voice of set) voice.stop(0);
      set.clear();
    }
  }
  function sound(
    { key, output, gain }: Request<Output>,
    sample: Sample<Buffer> | undefined,
    late = 0,
    delay = 0,
  ) {
    if (!sample) return;
    // A cold decode must not shift the two-second accent past the flowers.
    const long = key === "jackpot" || key === "stEntry";
    if (long ? late >= sample.buffer.duration : late > 0.25) return;
    const offset = (sample.offset ?? 0) + (long ? late : 0);
    // Never modify the shared sample. Session and V cues keep their
    // usual gain, including after a seven or an asynchronous bank load.
    const take =
      gain === 1 ? sample : { ...sample, level: sample.level * gain };
    const stop = start(output, take, offset, delay, () => {
      active.delete(voice);
      fading.delete(voice);
    });
    if (!stop) return;
    const voice = { key, stop };
    if (key === "reelStop") {
      const hits = [...active].filter((v) => v.key === key);
      if (hits.length >= 3) fade(hits[0], 0.025);
    }
    active.add(voice);
  }
  function playCue(event: Cue | "seven", output: Output) {
    // A seven is a single landing event. Keep the physical strike
    // unchanged and bring the existing rise forward by 3.52 dB.
    if (event !== "seven") return playSingle(event, output);
    playSingle("reelStop", output);
    playSingle("rise", output, 1.5);
  }
  function playSingle(key: Cue, output: Output, gain = 1) {
    if (key !== "reelStop") stopSample(key);
    const req = { key, output, time: clock(), gain };
    if (!warming || samples.has(key)) return sound(req, samples.get(key));
    // Separate the attacks of buttons pressed during initial decoding.
    // Once warm, each tap above starts immediately in its own callback.
    if (key === "reelStop") {
      const hits = [...pending].filter((v) => v.key === key);
      if (hits.length >= 3) pending.delete(hits[0]);
    }
    pending.add(req);
  }
  function receive(key: Cue, sample: Sample<Buffer>) {
    // A ready strike needn't wait for an unrelated ten-second WAV.
    samples.set(key, sample);
    let hits = 0;
    for (const req of pending) {
      if (req.key !== key) continue;
      pending.delete(req);
      const late = (clock() - req.time) / 1000;
      const strike = key === "reelStop" && late <= 0.25;
      sound(req, sample, late, strike ? 0.033 * hits++ : 0);
    }
  }
  function finish() {
    warming = false;
    pending.clear();
  }
  void load(receive).then(finish, finish);
  return { playCue, stopSample, fadeSamples, silenceSamples };
}

const trigger: Start<AudioBuffer, GainNode> = (
  output,
  sample,
  offset,
  delay,
  ended,
) => {
  const ctx = output.context;
  if (ctx.state === "closed" || document.hidden) return undefined;
  const source = ctx.createBufferSource();
  const volume = ctx.createGain();
  volume.gain.value = sample.level;
  source.buffer = sample.buffer;
  source.connect(volume).connect(output);
  source.onended = () => {
    source.disconnect();
    volume.disconnect();
    ended();
  };
  if (delay) source.start(ctx.currentTime + delay);
  else if (offset) source.start(0, offset);
  else source.start();
  return (duration) => {
    if (duration === 0) {
      volume.disconnect();
      source.stop();
      return;
    }
    const now = ctx.currentTime;
    volume.gain.setValueAtTime(volume.gain.value, now);
    volume.gain.linearRampToValueAtTime(0, now + duration);
    source.stop(now + duration + 0.001);
  };
};

const load =
  typeof document === "undefined" ? () => Promise.resolve() : prepareBank;
export const { playCue, stopSample, fadeSamples, silenceSamples } =
  cabinetPlayer(load, trigger);
