import { prepareBank } from "./sample-bank.ts";
import type { Bank, Cue, Sample } from "./sample-bank.ts";

type Voice = { source: AudioBufferSourceNode; volume: GainNode };
const playing = new Map<Cue, Voice>();
const fading = new Map<Cue, Voice>();
const waiting = new Map<Cue, symbol>();
let samples: Bank;
const ready =
  typeof document === "undefined"
    ? undefined
    : prepareBank()
        .then((bank) => {
          samples = bank;
        })
        .catch(() => {});

// A short fade on explicit skips. Muting and hiding cancel immediately,
// including any pending fade, before the context's clock can be suspended.
function silence(voice: Voice) {
  voice.volume.disconnect();
  voice.source.stop();
}
export function stopSample(key: Cue) {
  waiting.delete(key);
  const voice = playing.get(key);
  if (!voice) return;
  playing.delete(key);
  const tail = fading.get(key);
  if (tail) silence(tail);
  fading.set(key, voice);
  const now = voice.source.context.currentTime;
  voice.volume.gain.setValueAtTime(voice.volume.gain.value, now);
  voice.volume.gain.linearRampToValueAtTime(0, now + 0.025);
  voice.source.stop(now + 0.026);
}
export function silenceSamples() {
  waiting.clear();
  for (const voices of [playing, fading]) {
    for (const voice of voices.values()) silence(voice);
    voices.clear();
  }
}
function play(key: Cue, output: GainNode, sample?: Sample) {
  const ctx = output.context;
  if (!sample || ctx.state === "closed" || document.hidden) return;
  const source = ctx.createBufferSource();
  const volume = ctx.createGain();
  volume.gain.value = sample.level;
  source.buffer = sample.buffer;
  source.connect(volume).connect(output);
  const voice = { source, volume };
  playing.set(key, voice);
  source.onended = () => {
    source.disconnect();
    volume.disconnect();
    if (playing.get(key) === voice) playing.delete(key);
    if (fading.get(key) === voice) fading.delete(key);
  };
  if (sample.offset) source.start(0, sample.offset);
  else source.start();
}
export function playCue(key: Cue, output: GainNode) {
  stopSample(key);
  if (samples) return play(key, output, samples.get(key));
  // If a first tap beats the decoder, only the latest still-live cue may play.
  // Drop stale requests instead of playing a burst after a slow startup.
  const token = Symbol();
  const since = performance.now();
  waiting.set(key, token);
  void ready?.then(() => {
    if (waiting.get(key) !== token) return;
    waiting.delete(key);
    if (performance.now() - since < 250) play(key, output, samples?.get(key));
  });
}
