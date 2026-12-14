import type { LeverAccent } from "./reveal-timing.ts";
import { cutSounds, type Cue } from "./sample-bank.ts";
import {
  playCue,
  playPreview,
  fadeSamples,
  silenceSamples,
  stopSample,
} from "./samples.ts";
export { stopSample };
import { startAwardSound } from "./guide-sound.ts";
import { isBonus } from "./engine/rules.ts";
import { connectOutput, calibration, metronomeClick } from "./output.ts";
import { accents, chimeNotes } from "./chime-notes.ts";
import { type Track, songTracks } from "./tracks.ts";
import { isPart } from "./zone-score.ts";
import { clearBonusTrack, isBonusMusic } from "./bonus-track.ts";
import {
  type Music,
  loopBuffer,
  loopGain,
  musicBuffer,
  prepareMusic,
  prepareFanfare,
  musicPlan,
} from "./zone-music.ts";
import type { Action } from "./dom.ts";
import type { Instrument, GameState } from "./engine/types.ts";
import { beatLength, chordRoot } from "./chart.ts";
import { stOpening } from "./st-music.ts";
// One audio context for gapless music, cabinet sounds and the drum pads.
let ctx: AudioContext,
  master: GainNode,
  music: GainNode,
  fx: GainNode,
  source: AudioBufferSourceNode | null,
  channel: GainNode | null,
  activeMode: Music | null,
  target: Music | null,
  noise: AudioBuffer;
let origin = 0;
export const soundtrack = (state: GameState) => musicPlan(state).track;
export function beat(s: GameState) {
  const { mode, bpm } = musicPlan(s);
  const ms = 60000 / bpm;
  const synced =
    activeMode === mode &&
    ctx?.state === "running" &&
    levels.music &&
    master.gain.value;
  const elapsed = synced
    ? (ctx.currentTime - origin - (ctx.outputLatency || 0)) * 1000
    : performance.now();
  return { phase: (elapsed - (s.timing || 0)) / ms, ms };
}
export const levels = { music: 36, fx: 65 };
function fadeLoop() {
  if (!source || !channel) return;
  const now = ctx.currentTime;
  channel.gain.cancelScheduledValues(now);
  channel.gain.setTargetAtTime(0, now, 0.04);
  source.stop(now + 0.25);
  channel = null;
  source = null;
  activeMode = null;
}
type Fanfare = "notice" | "result";
let fanfare: Fanfare | null = null;
let concert: { dispose: Action } | null;
let cancelAward: Action | undefined;
export function stopAwardSound() {
  cancelAward?.();
  cancelAward = undefined;
}
export function awardForClip(clip: string) {
  return isBonus(clip) || clip === "countdown" ? "bonus" : null;
}
function effectsOn() {
  return (
    ctx &&
    ctx.state !== "closed" &&
    master.gain.value &&
    levels.fx &&
    !document.hidden &&
    fanfare !== "result"
  );
}
// Clear the old mix on entry. The notice keeps new reel and payout sounds
// alongside its jingle. Only the final result silences subsequent effects.
function connectChannels(context: AudioContext) {
  music = context.createGain();
  music.connect(master);
  fx = context.createGain();
  fx.gain.value = levels.fx / 100;
  fx.connect(master);
}
export function beginBonusFanfare(fresh: boolean, type: Fanfare) {
  opening.cancel();
  if (fanfare === type) {
    // Updating the same card preserves its jingle. Replacing a save or
    // importing another tab's game cancels even a pending decoded cue.
    if (!fresh) silenceSamples();
    return;
  }
  const audible = ctx && master.gain.value && !document.hidden;
  const play = fresh && audible && levels.fx;
  fanfare = type;
  if (type === "result") clearBonusTrack();
  target = null;
  closeStage();
  stopAwardSound();
  if (play && type === "notice") fadeSamples(0.08);
  else silenceSamples();
  if (!ctx || ctx.state === "closed") return;
  source?.stop();
  source = null;
  channel = null;
  activeMode = null;
  if (!play || type === "result") {
    music.disconnect();
    fx.disconnect();
    connectChannels(ctx);
  }
  if (play && type === "result") {
    playCue("reelStop", fx);
    playCue("result", fx);
  } else if (play) playCue("jackpot", fx);
}
export function endBonusFanfare(fresh = true) {
  if (!fresh) opening.cancel();
  if (!fresh || fanfare === "result") silenceSamples();
  else if (fanfare === "notice") stopSample("jackpot", 0.09);
  fanfare = null;
}
const opening = stOpening((game) => {
  // A finale can temporarily own the score. Its completion resyncs the game.
  if (!target && !concert && !fanfare && !trial) syncSound(true, game);
});
export function playAccent(key: LeverAccent, game: GameState) {
  if (key === "rise" || key === "sirenHigh") return playSample(key);
  if (key === "jackpot") return beginBonusFanfare(true, "notice");
  if (concert || !effectsOn()) return;
  target = null;
  fadeLoop();
  opening.begin(game);
  playCue(key, fx);
}
type Effect = Exclude<Cue, "result" | "stEntry" | "jackpot">;
export function playSample(key: Effect | "seven") {
  if (!concert && effectsOn()) playCue(key, fx);
}
export const playFinalCut = (cut: keyof typeof cutSounds) =>
  playSample(cutSounds[cut]);
export const playSevenLanding = () => playSample("seven");
export const canPlayBlueResult = () => !concert && !!effectsOn();
export const playBlueResult = () => playSample("hotCut");
export const previewSample = (key: Cue) =>
  !concert && effectsOn() ? playPreview(key, fx) : () => undefined;
export const previewJackpot = () => previewSample("jackpot");

// Enter a temporary film mix without changing the real award latch.
// A private bus also releases scheduled notes when a trial is cancelled.
let trial: { bus?: GainNode } | undefined;
export function openTrial() {
  const current: NonNullable<typeof trial> = (trial = {});
  target = null;
  fadeLoop();
  return () => {
    if (current !== trial) return;
    current.bus?.disconnect();
    trial = undefined;
    target = null;
    fadeLoop();
  };
}
function playAwardSound() {
  stopAwardSound();
  if (concert || !effectsOn()) return;
  cancelAward = startAwardSound(ctx, fx);
}
export function syncSound(on: boolean, s: GameState | Track) {
  if (!on || !levels.fx || document.hidden) {
    stopAwardSound();
    silenceSamples();
    trial?.bus?.disconnect();
    if (trial) trial.bus = undefined;
  }
  if (concert) return;
  // Keep the opening tail through BET if it still belongs to this set.
  const waiting = opening.waiting(s, on && !!levels.fx && !document.hidden);
  if (typeof s === "string" || (s.scene ?? s).mode !== "rush")
    stopSample("stEntry", 0.09);
  const { mode, track } =
    typeof s === "string" ? { mode: s, track: s } : musicPlan(s);
  if (!ctx || ctx.state === "closed") return;
  if (!on || document.hidden) {
    target = null;
    master.gain.value = 0;
    ctx.suspend().catch(() => {});
    return;
  }
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  master.gain.value = 0.76;
  fx.gain.value = levels.fx / 100;
  // The lever unlocks audio just before it starts the announcement.
  if (fanfare || (typeof s !== "string" && s.bonusNotice)) {
    if (levels.music && typeof s !== "string") prepareFanfare(s);
    return;
  }
  music.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.setTargetAtTime(levels.music / 100, ctx.currentTime, 0.04);
  if (trial) return;
  if (waiting) {
    target = null;
    fadeLoop();
    return;
  }
  const wasPark = target === "park";
  target = levels.music ? mode : null;
  if (!levels.music) return;
  if (typeof s !== "string" && !isBonusMusic(mode)) {
    clearBonusTrack();
    prepareMusic();
  }
  // Get all three tracks ready before the 8th or 16th practice lever.
  if (track === "chance" && typeof s !== "string" && (s.cue?.left ?? 8) <= 2)
    for (const id of Object.values(songTracks))
      loopBuffer(ctx, id).catch(() => {});
  selectMix(mode, typeof s !== "string");
  if (activeMode === mode) return;
  // Fade ST on the seven lever, even if the long recording needs
  // time to decode. A failed transfer keeps the fallback playing.
  const startBonus = isBonusMusic(mode) && activeMode !== "bonus";
  if (startBonus || activeMode === "park" || (mode === "park" && !wasPark))
    fadeLoop();
  musicBuffer(ctx, mode)
    .then((buffer) => {
      if (mode === target && activeMode !== mode) playLoop(mode, buffer);
    })
    .catch((error: unknown) => {
      // Cancelled A → B → A loads cannot launch a stale fallback.
      if (error instanceof DOMException && error.name === "AbortError") return;
      const bonus = isBonusMusic(mode);
      const fallback = bonus ? "bonus" : track;
      if (
        (!isPart(mode) && !bonus) ||
        mode !== target ||
        activeMode === fallback
      )
        return;
      loopBuffer(ctx, fallback)
        .then((buffer) => {
          if (mode === target && activeMode !== mode && activeMode !== fallback)
            playLoop(fallback, buffer);
        })
        .catch(() => {});
    });
}
// The music room may preview the same recording as the town. Keep the
// playback position, and only adjust its channel on entry or return.
let gameMix = true;
let appliedGain = 1;
function selectMix(mode: Music, playing: boolean) {
  gameMix = playing;
  const gain = loopGain(mode, playing);
  if (!channel || activeMode !== mode || gain === appliedGain) return;
  const now = ctx.currentTime;
  const current = channel.gain.value;
  channel.gain.cancelScheduledValues(now);
  channel.gain.setValueAtTime(current, now);
  channel.gain.setTargetAtTime(gain, now, 0.04);
  appliedGain = gain;
}
function playLoop(mode: Music, buffer: AudioBuffer, offset = 0) {
  const now = ctx.currentTime;
  fadeLoop();
  channel = ctx.createGain();
  channel.connect(music);
  channel.gain.setValueAtTime(0, now);
  appliedGain = loopGain(mode, gameMix);
  channel.gain.linearRampToValueAtTime(appliedGain, now + 0.12);
  source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  // Only arcade charts stop after 16 bars. The recorded song loops in full.
  source.loopEnd =
    isBonusMusic(mode) || isPart(mode)
      ? buffer.duration
      : Math.min(buffer.duration, (64 * beatLength(mode)) / 1000);
  source.connect(channel);
  origin = now - offset;
  source.start(now, offset % source.loopEnd);
  activeMode = mode;
}
export const canScoreFilm = () =>
  ctx && master.gain.value && levels.music && !concert && !fanfare;
// Re-align the score after a seek or buffering, including device latency.
export function syncFilmTrack(
  film: HTMLVideoElement,
  isCurrent: () => boolean,
  mode: Music,
) {
  if (!canScoreFilm()) return;
  target = mode;
  musicBuffer(ctx, mode)
    .then((buffer) => {
      if (!isCurrent() || film.paused || target !== mode) return;
      selectMix(mode, false);
      const offset =
        film.currentTime / film.playbackRate + (ctx.outputLatency || 0);
      if (
        activeMode !== mode ||
        Math.abs(ctx.currentTime - origin - offset) > 0.04
      )
        playLoop(mode, buffer, offset);
    })
    .catch(() => {});
}
export function unlock(on: boolean, s: GameState | Track) {
  if (!on || !window.AudioContext) return;
  if (!ctx) {
    try {
      const fresh = new AudioContext();
      master = fresh.createGain();
      connectOutput(fresh, master);
      connectChannels(fresh);
      noise = fresh.createBuffer(1, fresh.sampleRate, fresh.sampleRate);
      ctx = fresh;
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      return;
    }
  }
  syncSound(on, s);
}
function envelope(
  node: AudioNode,
  when: number,
  duration: number,
  volume: number,
) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  if (trial && !trial.bus) {
    trial.bus = ctx.createGain();
    trial.bus.connect(fx);
  }
  node.connect(gain).connect(trial?.bus ?? fx);
}
function tone(
  pitch: number,
  volume = 0.35,
  duration = 0.28,
  delay = 0,
  end = pitch,
  type: OscillatorType = "triangle",
) {
  if (!effectsOn()) return;
  const note = ctx.createOscillator(),
    now = ctx.currentTime + delay;
  note.type = type;
  note.frequency.setValueAtTime(pitch, now);
  note.frequency.exponentialRampToValueAtTime(end, now + duration * 0.3);
  envelope(note, now, duration, volume);
  note.start(now);
  note.stop(now + duration);
}
function hiss(frequency: number, duration: number, volume: number, delay = 0) {
  if (!effectsOn()) return;
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  src.buffer = noise;
  filter.type = "highpass";
  filter.frequency.value = frequency;
  const now = ctx.currentTime + delay;
  src.connect(filter);
  envelope(filter, now, duration, volume);
  src.start(now);
  src.stop(now + duration);
}
export function pad(i: number) {
  if (i === 0) {
    tone(185, 0.92, 0.27, 0, 46, "sine");
    hiss(3000, 0.04, 0.22);
  }
  if (i === 1) {
    tone(240, 0.55, 0.17, 0, 172);
    hiss(1200, 0.25, 0.6);
  }
  if (i === 2) {
    hiss(5900, 0.48, 0.5);
    tone(3170, 0.07, 0.14, 0, 3180);
  }
}
export function playLane(
  lane: number,
  part: Instrument,
  s: GameState | Track,
  bar?: number,
) {
  if (part === "drum") return pad(lane);
  const measure =
    bar ?? (typeof s === "string" ? 0 : Math.floor(beat(s).phase / 4));
  const root =
    chordRoot(typeof s === "string" ? s : soundtrack(s), measure) + 12;
  const frequency = 440 * 2 ** ((root + [0, 7, 12][lane] - 69) / 12);
  // Pluck plus a softer octave. Detuning and a short pick attack distinguish
  // the guitar from the bell and payout arpeggios.
  tone(frequency, 0.31, 0.42, 0, frequency * 1.007, "triangle");
  tone(frequency * 2.006, 0.095, 0.28, 0, frequency * 2, "sawtooth");
  tone(frequency * 3.008, 0.08, 0.2, 0, frequency * 3);
  hiss(2600, 0.044, 0.15);
}
export function pick(step: number, amount: number, last: boolean) {
  const f = [392, 494, 587, 740, 784, 988, 1175][step] || 1175;
  tone(f, 0.27, 0.4, 0, f * 1.012, "triangle");
  tone(f * 2, 0.12, 0.3, 0, f * 2);
  hiss(5200, 0.17, 0.16);
  if (amount >= 100) tone(f * 1.5, 0.18, 0.57, 0.06, f * 2);
  if (last) movieScore("award");
}
export function lever() {
  hiss(920, 0.12, 0.24);
  tone(140, 0.5, 0.17, 0, 72);
  tone(392, 0.22, 0.2, 0.06, 784);
}
export function chime(type: string) {
  if (type === "replay") {
    if (!levels.fx) return;
    // A quick E–A–C♯ pickup. Only the last note has a glassy octave.
    tone(1295, 0.21, 0.2, 0, 1319, "sine");
    tone(1739, 0.205, 0.21, 0.062, 1760, "sine");
    tone(2217, 0.185, 0.36, 0.13, 2217, "sine");
    tone(4438, 0.032, 0.14, 0.13, 4434, "sine");
    return;
  }
  if (awardForClip(type)) return playAwardSound();
  const notes = chimeNotes(type);
  notes.forEach((pitch, i) => tone(pitch, 0.28, 0.52, i * 0.078));
  if (accents.has(type)) hiss(4700, 0.95, 0.25, 0.12);
}
// The freeze, fill and downbeat are keyed to playback time, so buffering
// or backgrounding the tab can't move the fanfare ahead of the picture.
export function movieScore(cue: string) {
  if (!ctx || fanfare === "result") return;
  const now = ctx.currentTime;
  switch (cue) {
    case "freeze":
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(0, now, 0.045);
      tone(190, 0.24, 0.65, 0, 36, "sine");
      break;
    case "bloom":
      tone(104, 0.47, 0.21, 0, 43, "sine");
      hiss(3400, 0.08, 0.14);
      for (const pitch of [659, 988, 1319]) tone(pitch, 0.34, 0.19);
      break;
    case "stop1":
    case "stop2":
    case "stop3": {
      const n = Number(cue.at(-1));
      tone(170, 0.6, 0.23, 0, 40, "sine");
      tone(264 * n, 0.25, 0.26, 0, 285 * n, "triangle");
      hiss(1390, 0.14, 0.32);
      if (n === 3)
        [352, 528, 704].forEach((f) => tone(f, 0.19, 0.73, 0.05, f * 1.018));
      break;
    }
    case "tick":
      tone(880, 0.3, 0.37, 0, 870, "sine");
      tone(114, 0.53, 0.33, 0, 46);
      break;
    case "intro":
      tone(70, 0.72, 1.35, 0, 39, "sine");
      hiss(4600, 0.8, 0.55);
      break;
    case "fill":
      for (let i = 0; i < 8; i++) {
        const pitch = 315 - 18 * i;
        tone(pitch, 0.36, 0.2, 0.096 * i, pitch * 0.53);
        hiss(1200, 0.085, 0.24, i * 0.096);
      }
      break;
    case "bend":
      tone(659, 0.19, 0.5, 0, 784, "sawtooth");
      tone(988, 0.09, 0.5, 0, 1175);
      hiss(3100, 0.12, 0.25);
      break;
    case "highFive":
      hiss(1140, 0.058, 0.45);
      hiss(2700, 0.07, 0.28, 0.013);
      hiss(3750, 0.096, 0.23, 0.036);
      tone(264, 0.28, 0.093, 0, 111);
      tone(1690, 0.085, 0.09, 0.13, 1200);
      break;
    case "award":
      tone(100, 0.7, 0.41, 0, 43, "sine");
      hiss(3150, 0.8, 0.58);
      [523, 784, 1047, 1319].forEach((f, i) => tone(f, 0.21, 0.72, i * 0.06));
      break;
    case "downbeat":
      music.gain.setTargetAtTime(levels.music / 100, now, 0.1);
      tone(175, 0.75, 0.43, 0, 40, "sine");
      hiss(2600, 1, 0.6);
      chime("downbeat");
      break;
    case "end":
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(levels.music / 100, now, 0.15);
      break;
  }
}

// A practice run uses the same output and master gain as the slot. The
// backing track and count-in share the audio clock. Menus and tab changes
// can dispose it before decoding completes without launching a stale song.
export function openStage(
  mode: Track,
  { start = 0, bars = 16, rate = 1 } = {},
) {
  closeStage();
  unlock(true, mode);
  target = null;
  fadeLoop();
  if (!ctx) throw Error("no AudioContext");
  const bus = ctx.createGain();
  if (!fanfare) bus.connect(music);
  const backing = ctx.createBufferSource();
  backing.connect(bus);
  const unit = beatLength(mode) / 1000;
  const step = unit / rate;
  let zero = 0,
    paused = false;
  const owner = {
    async begin() {
      const buffer = await loopBuffer(ctx, mode);
      if (concert !== owner) return false;
      backing.buffer = buffer;
      const now = ctx.currentTime + 0.12;
      zero = now + 4 * step;
      for (let n = 0; n < 4; n++) {
        const t = now + n * step;
        metronomeClick(bus, t, n === 0);
      }
      backing.playbackRate.value = rate;
      const offset = unit * 4 * start;
      backing.start(
        zero,
        offset,
        Math.min(buffer.duration - offset, unit * 4 * bars),
      );
      return true;
    },
    now() {
      return (ctx.currentTime - zero - (ctx.outputLatency || 0)) * 1000;
    },
    pause() {
      if (paused || concert !== owner) return;
      paused = true;
      ctx.suspend().catch(() => {});
    },
    resume() {
      if (concert !== owner) return;
      paused = false;
      ctx.resume().catch(() => {});
    },
    dispose() {
      bus.disconnect();
      if (backing.buffer) backing.stop();
      backing.disconnect();
      concert = null;
    },
  };
  opening.cancel();
  silenceSamples();
  concert = owner;
  return owner;
}
export const closeStage = () => concert?.dispose();

// Calibration uses the same output path and latency adjustment as the song.
// Disconnect the whole bus on cancellation, including all scheduled clicks.
export function soundCheck(s: GameState) {
  closeStage();
  unlock(true, s);
  target = null;
  fadeLoop();
  if (!ctx) throw Error("no AudioContext");
  const owner = calibration(ctx, fanfare ? undefined : fx, () => {
    concert = null;
  });
  opening.cancel();
  silenceSamples();
  concert = owner;
  return owner;
}
