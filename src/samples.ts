import {
  cues,
  prepareBank,
  gainIntroSeconds,
  gainIntros,
  stageCues,
} from "./sample-bank.ts";
import type { Bank, Cue, Receiver, Sample, GainSound } from "./sample-bank.ts";
import { effects } from "./sound-files.ts";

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
  // Seconds after the request, for a cue that answers another one.
  after?: number;
  // Times the level of the cue, for a line spoken over a loud song.
  lift?: number;
  preview?: symbol;
  intro?: Cue;
  began?: Began;
};
// Hears where on the audio clock a recording began, for music booked against
// it. A silent head that is skipped still counts.
type Began = (at: number) => void;
type Start<Buffer, Output> = (
  bus: Output,
  sample: Sample<Buffer>,
  offset: number,
  delay: number,
  ended: () => void,
  key: Cue,
  began?: Began,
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
    { key, output, lift, preview, intro, began }: Request<Output>,
    sample: Sample<Buffer> | undefined,
    late = 0,
    delay = 0,
  ) {
    if (!sample) return;
    // Start long accents on the opening lever's clock, even on a cold decode.
    const long = key === "jackpot" || key === "stEntry" || key === "sirenHigh";
    if (long ? late >= sample.buffer.duration : late > 0.25) return;
    const offset = (sample.offset ?? 0) + (long || key === intro ? late : 0);
    const stop = start(
      output,
      lift ? { ...sample, level: sample.level * lift } : sample,
      offset,
      delay,
      () => {
        active.delete(voice);
        fading.delete(voice);
      },
      key,
      began,
    );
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
  function playRequest(req: Request<Output>, waited = 0, delay = 0) {
    if (!ready(req)) return;
    const { after = 0 } = req;
    const late = Math.max(0, waited - after);
    delay += Math.max(0, after - waited);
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
  function playPreview(key: Cue, output: Output, began?: Began) {
    const preview = Symbol();
    queue({ key, output, time: clock(), preview, began });
    return () => stopSample(preview);
  }
  function playCue(
    event: Cue | "seven",
    output: Output,
    after?: number,
    began?: Began,
    lift?: number,
  ) {
    // Keep the strike independent of the landing jingle. No V or flower
    // sound is reused here, including when animation is disabled.
    if (event !== "seven") return playSingle(event, output, after, began, lift);
    playSingle("reelStop", output);
    playSingle("jackpotHit", output);
  }
  function playSingle(
    key: Cue,
    output: Output,
    after?: number,
    began?: Began,
    lift?: number,
  ) {
    // The foreground effects share one voice. Cut-ins take over the
    // build-up, and the landing replaces the blue reversal, even on a
    // cold decode. Reel strikes, story progress and speech remain intact.
    if (stageCues.some((name) => name === key)) {
      for (const name of stageCues) stopSample(name);
    } else if (key !== "reelStop") {
      stopSample(key);
    }
    queue({ key, output, time: clock(), after, began, lift });
  }
  function queue(req: Request<Output>) {
    const { key } = req;
    if (!warming || ready(req)) return playRequest(req);
    // Separate the attacks of buttons pressed during initial decoding.
    // Once warm, each tap above starts immediately in its own callback.
    if (!req.preview && key === "reelStop") {
      const hits = [...pending].filter((v) => v.key === key && !v.preview);
      if (hits.length >= 3) pending.delete(hits[0]);
    }
    pending.add(req);
  }
  function receive(key: Cue, sample: Sample<Buffer>) {
    // A ready strike needn't wait for an unrelated ten-second WAV.
    samples.set(key, sample);
    let hits = 0;
    const gap = key === "reelStop" ? 0.033 : 0;
    for (const req of pending) {
      if ((req.key !== key && req.intro !== key) || !ready(req)) continue;
      pending.delete(req);
      const late = (clock() - req.time) / 1000;
      const delay = !req.preview && gap && late <= 0.25 ? gap * hits++ : 0;
      // Music never waits for a cue that was still decoding.
      playRequest({ ...req, began: undefined }, late, delay);
    }
  }
  function finish() {
    warming = false;
    pending.clear();
  }
  void load(receive).then(finish, finish);
  return {
    sampleOf: (key: Cue) => samples.get(key),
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
  key,
  began,
) => {
  const ctx = output.context;
  if (ctx.state === "closed" || document.hidden) return undefined;
  const source = ctx.createBufferSource();
  const volume = ctx.createGain();
  volume.gain.value = sample.level;
  source.buffer = sample.buffer;
  const rewindEnd =
    key === "sessionRewind" ? ctx.currentTime + delay + 1.07 : 0;
  if (rewindEnd) {
    volume.gain.setValueAtTime(sample.level, rewindEnd - 0.12);
    volume.gain.linearRampToValueAtTime(0, rewindEnd);
  }
  if (SLOT_LOCAL_DEBUG)
    window.dispatchEvent(
      new CustomEvent("melslot-audio-source", {
        detail: { source, name: key, kind: "SE" },
      }),
    );
  source.connect(volume).connect(output);
  source.onended = () => {
    source.disconnect();
    volume.disconnect();
    ended();
  };
  // Read the clock last: it runs on while the nodes above are made.
  const when = delay || began ? ctx.currentTime + delay : 0;
  if (offset) source.start(when, offset);
  else if (when) source.start(when);
  else source.start();
  began?.(when - offset);
  if (rewindEnd) source.stop(rewindEnd);
  return (duration) => {
    if (duration === 0) {
      volume.disconnect();
      source.stop();
      return;
    }
    const now = ctx.currentTime;
    if (rewindEnd) volume.gain.cancelScheduledValues(now);
    volume.gain.setValueAtTime(volume.gain.value, now);
    volume.gain.linearRampToValueAtTime(0, now + duration);
    source.stop(now + duration + 0.001);
  };
};

const load = (receive: Receiver) =>
  typeof document === "undefined"
    ? Promise.resolve()
    : prepareBank(receive, effects);
export const {
  sampleOf,
  playCue,
  playPreview,
  playGainSound,
  stopSample,
  stopGainSound,
  fadeSamples,
  silenceSamples,
} = cabinetPlayer(load, trigger);
