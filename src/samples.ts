import {
  cues,
  prepareBank,
  gainIntroSeconds,
  gainIntros,
  stageCues,
} from "./sample-bank.ts";
import type { Bank, Cue, Receiver, Sample, GainSound } from "./sample-bank.ts";

const gainSounds = cues.filter(
  (key) =>
    Object.hasOwn(gainIntros, key) ||
    Object.values(gainIntros).some((intro) => intro === key),
);

type Voice = { key: Cue | symbol; stop: (fade: number) => void };
type Request<Output> = {
  key: Cue;
  output: Output;
  time: number;
  preview?: symbol;
  intro?: Cue;
};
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
  function stopSample(key: Cue | symbol, duration = 0.025) {
    for (const req of pending)
      if ((req.preview ?? req.key) === key) pending.delete(req);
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
    { key, output, preview, intro }: Request<Output>,
    sample: Sample<Buffer> | undefined,
    late = 0,
    delay = 0,
  ) {
    if (!sample) return;
    // Start long accents on the opening lever's clock, even on a cold decode.
    const long = key === "jackpot" || key === "stEntry" || key === "sirenHigh";
    if (long ? late >= sample.buffer.duration : late > 0.25) return;
    const offset = (sample.offset ?? 0) + (long || key === intro ? late : 0);
    const stop = start(output, sample, offset, delay, () => {
      active.delete(voice);
      fading.delete(voice);
    });
    if (!stop) return;
    const voice = { key: preview ?? key, stop };
    if (key === "reelStop") {
      const hits = [...active].filter((v) => v.key === key);
      if (hits.length >= 3) fade(hits[0], 0.025);
    }
    active.add(voice);
  }
  function ready(req: Request<Output>) {
    return samples.has(req.key) && (!req.intro || samples.has(req.intro));
  }
  function playRequest(req: Request<Output>, late = 0, delay = 0) {
    if (!ready(req)) return;
    if (req.intro) {
      // Schedule both attacks on the same audio clock. If either take is
      // still decoding, neither starts; the result can never lead its intro.
      sound({ ...req, key: req.intro }, samples.get(req.intro), late);
      delay = gainIntroSeconds - late;
    }
    sound(req, samples.get(req.key), late, delay);
  }
  function stopGainSound() {
    for (const key of gainSounds) stopSample(key);
  }
  function playGainSound(key: GainSound, output: Output) {
    stopGainSound();
    queue({ key, output, time: clock(), intro: gainIntros[key] });
  }
  // An audition shares a buffer, never the release handle. Stopping an
  // old trial cannot silence a new movie or a live play of the same cue.
  function playPreview(key: Cue, output: Output) {
    const preview = Symbol();
    queue({ key, output, time: clock(), preview });
    return () => stopSample(preview);
  }
  function playCue(event: Cue | "seven", output: Output) {
    // Keep the strike independent of the landing jingle. No V or flower
    // sound is reused here, including when animation is disabled.
    if (event !== "seven") return playSingle(event, output);
    playSingle("reelStop", output);
    playSingle("jackpotHit", output);
  }
  function playSingle(key: Cue, output: Output) {
    // The foreground effects share one voice. Cut-ins take over the
    // build-up, and the landing replaces the blue reversal, even on a
    // cold decode. Reel strikes, story progress and speech remain intact.
    if (stageCues.some((name) => name === key)) {
      for (const name of stageCues) stopSample(name);
    } else if (key !== "reelStop" && (key !== "blueGain" || samples.has(key))) {
      // On a cold restore each paid addition still needs its own attack.
      // Once decoded the previous button's tail gets its usual 25 ms fade.
      stopSample(key);
    }
    queue({ key, output, time: clock() });
  }
  function queue(req: Request<Output>) {
    const { key } = req;
    if (!warming || ready(req)) return playRequest(req);
    // Separate the attacks of buttons pressed during initial decoding.
    // Once warm, each tap above starts immediately in its own callback.
    if (!req.preview && (key === "reelStop" || key === "blueGain")) {
      const hits = [...pending].filter((v) => v.key === key && !v.preview);
      if (hits.length >= (key === "blueGain" ? 4 : 3)) pending.delete(hits[0]);
    }
    pending.add(req);
  }
  function receive(key: Cue, sample: Sample<Buffer>) {
    // A ready strike needn't wait for an unrelated ten-second WAV.
    samples.set(key, sample);
    let hits = 0;
    const gap = key === "reelStop" ? 0.033 : key === "blueGain" ? 0.018 : 0;
    for (const req of pending) {
      if ((req.key !== key && req.intro !== key) || !ready(req)) continue;
      pending.delete(req);
      const late = (clock() - req.time) / 1000;
      const delay = !req.preview && gap && late <= 0.25 ? gap * hits++ : 0;
      playRequest(req, late, delay);
    }
  }
  function finish() {
    warming = false;
    pending.clear();
  }
  void load(receive).then(finish, finish);
  return {
    playCue,
    playPreview,
    playGainSound,
    stopSample,
    stopGainSound,
    fadeSamples,
    silenceSamples,
  };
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
  if (offset) source.start(delay ? ctx.currentTime + delay : 0, offset);
  else if (delay) source.start(ctx.currentTime + delay);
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
export const {
  playCue,
  playPreview,
  playGainSound,
  stopSample,
  stopGainSound,
  fadeSamples,
  silenceSamples,
} = cabinetPlayer(load, trigger);
