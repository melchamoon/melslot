// Sounds of the SKY BONUS stage. Every take knows where its attack lies, so a
// number can land at exactly the moment its strike leaves the speaker.
import { cabinetSample, effectBus, songBreath } from "../audio.ts";
import type { Cue } from "../sample-bank.ts";

type Take = {
  from: Cue;
  /** Replaces the level that the bank keeps for the cue. */
  gain?: number;
  /** Seconds from the first sound of the recording to the attack. Left out,
      the first loud moment counts. A riser is still when its strike follows. */
  hit?: number;
  rate?: number;
};

export const takes = {
  // The same press as everywhere else on the cabinet.
  stop: { from: "reelStop", hit: 0 },
  tomMid: { from: "skyTomMid" },
  kick: { from: "skyKick" },
  crash: { from: "skyCrash" },
  clap: { from: "skyClap" },
  // Five semitones down, into the key of the song.
  power: { from: "skyPower", rate: 2 ** (-5 / 12) },
  riser: { from: "skyRiser", hit: 2.49 },
  boom: { from: "skyBoom" },
  burst: { from: "skyBurst" },
  whistle: { from: "skyWhistle", hit: 0 },
  soar: { from: "skySoar", hit: 0 },
  crackle: { from: "skyCrackle", hit: 0.02 },
  small: { from: "overlayResultSmallA", hit: 0.015 },
  large: { from: "overlayResultLargeA", gain: 0.15, hit: 0.015 },
  rainbow: { from: "overlayResultRainbowA", gain: 0.16, hit: 0.015 },
  // The total of a zone, with nothing else around it.
  finale: { from: "confirmation" },
  jackpot: { from: "jackpotHit", gain: 0.2, hit: 0.004 },
  chime: { from: "skyChime", hit: 0.025 },
  title: { from: "bonusTitle", gain: 0.2, hit: 0.004 },
  // STAR MINE.
  volley: { from: "skyVolley", hit: 0 },
  shot: { from: "skyShot", hit: 0 },
  shotLarge: { from: "skyShotLarge", hit: 0 },
  mineGreen: { from: "skyGreen", hit: 0 },
  mineRed: { from: "skyRed", hit: 0 },
  mineRainbow: { from: "skyRainbow", hit: 0 },
  mineSkip: { from: "skySkip", hit: 0 },
  // DUAL DRIVE. Whatever does not hit at once has a rise that leads up to it.
  climbGreen: { from: "driveGreen", hit: 0 },
  climbRed: { from: "driveRed", hit: 0 },
  climbRainbow: { from: "driveRainbow", hit: 0 },
  climbSkip: { from: "driveSkip", hit: 0 },
  gain: { from: "driveGain", hit: 0 },
  slam: { from: "driveSlam", hit: 0.31 },
  slamTop: { from: "driveSlamTop", hit: 0.31 },
  rise: { from: "driveRise", hit: 0.66 },
  space: { from: "driveSpace", hit: 0.88 },
  ignite: { from: "driveIgnite", hit: 0 },
  depart: { from: "driveDepart", hit: 0.2 },
  // DUAL BONUS.
  chargeOne: { from: "payChargeOne", hit: 0 },
  chargeTwo: { from: "payChargeTwo", hit: 0 },
  pay: { from: "payGain", hit: 0 },
  payRich: { from: "payGainRich", hit: 0 },
  payPress: { from: "payPress", hit: 0 },
  // The omen that beats time.
  beatLever: { from: "beatLever", hit: 0 },
  beatOne: { from: "beatOne", hit: 0 },
  beatTwo: { from: "beatTwo", hit: 0 },
  beatThree: { from: "beatThree", hit: 0 },
} as const satisfies Record<string, Take>;
export type SkyCue = keyof typeof takes;

export type Tone = { gain?: number; rate?: number; pan?: number };
type Voice = { stop: (fade: number) => void };

const voices = new Set<Voice>();
const attacks = new WeakMap<AudioBuffer, number>();

/** The first moment that reaches half of the recording's own peak. */
function attack(buffer: AudioBuffer) {
  const known = attacks.get(buffer);
  if (known !== undefined) return known;
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (const sample of data) peak = Math.max(peak, Math.abs(sample));
  const first = data.findIndex((sample) => Math.abs(sample) >= peak / 2);
  const at = Math.max(0, first) / buffer.sampleRate;
  attacks.set(buffer, at);
  return at;
}

// What the audio clock reads when a given moment reaches the ear. The device
// reports the frame it is playing now; its own delay is already included.
function clockAt(context: AudioContext, moment: number) {
  const { currentTime, outputLatency, baseLatency } = context;
  const stamp = context.getOutputTimestamp();
  const { contextTime = 0, performanceTime = 0 } = stamp;
  const heard = contextTime + (performance.now() - performanceTime) / 1000;
  const reliable = performanceTime > 0 && Math.abs(currentTime - heard) < 0.5;
  const now = reliable ? heard : currentTime - (outputLatency || baseLatency);
  return now + (moment - performance.now()) / 1000;
}

function start(cue: SkyCue, when: number | undefined, tone: Tone) {
  const take: Take = takes[cue];
  const bus = effectBus();
  const sample = bus && cabinetSample(take.from);
  if (!bus || !sample) return performance.now();
  const { context, output } = bus;
  const { buffer, level, offset: head = 0 } = sample;
  const hit = take.hit === undefined ? attack(buffer) : head + take.hit;
  const rate = (take.rate ?? 1) * (tone.rate ?? 1);
  // A strike under the finger skips the silence ahead of its attack.
  const lead = when === undefined ? Math.min(hit, 0.004) : hit / rate;
  const from =
    when === undefined ? context.currentTime : clockAt(context, when);
  const begin = when === undefined ? from : from - lead;
  const late = Math.max(0, context.currentTime - begin);
  const offset = when === undefined ? hit - lead : late * rate;
  if (offset >= buffer.duration) return performance.now();

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const volume = context.createGain();
  const loudness = (take.gain ?? level) * (tone.gain ?? 1);
  volume.gain.value = loudness;
  if (late) {
    // It joins in the middle of a sound, so it must not click.
    volume.gain.setValueAtTime(0, context.currentTime);
    volume.gain.linearRampToValueAtTime(loudness, context.currentTime + 0.008);
  }
  let tail: AudioNode = source.connect(volume);
  if (tone.pan) {
    const pan = context.createStereoPanner();
    pan.pan.value = tone.pan;
    tail = tail.connect(pan);
  }
  tail.connect(output);
  const voice: Voice = {
    stop(fade) {
      voices.delete(voice);
      const now = context.currentTime;
      volume.gain.setTargetAtTime(0, now, fade / 3);
      source.stop(now + fade);
    },
  };
  voices.add(voice);
  source.onended = () => {
    voices.delete(voice);
    tail.disconnect();
  };
  if (SLOT_LOCAL_DEBUG)
    window.dispatchEvent(
      new CustomEvent("melslot-audio-source", {
        detail: { source, name: "sky-" + cue, kind: "SE" },
      }),
    );
  source.start(Math.max(context.currentTime, begin), offset);
  // When the attack of a strike under the finger reaches the ear.
  const heard =
    (context.currentTime - clockAt(context, performance.now())) * 1000;
  return performance.now() + Math.min(250, Math.max(0, heard) + lead * 1000);
}

/** Lets the attack of the cue be heard at a moment of performance.now(). */
export const playAt = (cue: SkyCue, moment: number, tone: Tone = {}) =>
  void start(cue, moment, tone);
/** Strikes at once and returns the moment at which the attack is heard. */
export const strike = (cue: SkyCue, tone: Tone = {}) =>
  start(cue, undefined, tone);
export function hush(fade = 0.06) {
  for (const voice of voices) voice.stop(fade);
}
/** Holds the song between two moments of performance.now(), then lets it
    return at a level. Without a gap it only moves to that level. */
export function mute(from: number, until: number, level = 1) {
  const song = songBreath();
  if (!song) return;
  const { context, gain } = song;
  const gap = until > from;
  const close = Math.max(context.currentTime, gap ? clockAt(context, from) : 0);
  gain.cancelScheduledValues(close);
  if (gap) gain.setTargetAtTime(0, close, 0.018);
  const open = gap ? Math.max(close + 0.02, clockAt(context, until)) : close;
  gain.setTargetAtTime(level, open, gap ? 0.012 : 0.06);
}
