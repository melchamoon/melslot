import type { LeverAccent } from "./reveal-timing.ts";
import { cutSounds, type Cue, type SkyGainCue } from "./sample-bank.ts";
import {
  playCue,
  playPreview,
  playSkyGain,
  fadeSamples,
  silenceSamples,
  stopSample,
  stopSkyGain,
} from "./samples.ts";
export { stopSample, stopSkyGain };
import { startAwardSound } from "./guide-sound.ts";
import { isBonus } from "./engine/rules.ts";
import { blueGainCue } from "./engine/signal.ts";
import { connectOutput, calibration } from "./output.ts";
import { accents, chimeNotes } from "./chime-notes.ts";
import { songTracks, tracks } from "./tracks.ts";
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
import type { GameState } from "./engine/types.ts";
import { stOpening } from "./st-music.ts";
import { displayedScene } from "./scene-view.ts";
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
  return isBonus(clip) || clip === "premium" ? "bonus" : null;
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
export function playBlueGain(game: GameState, previous: number) {
  if (game.amountResult?.last === 0) stopSkyGain();
  const key: SkyGainCue | "blueGain" | "" = blueGainCue(game, previous);
  if (!key || concert || !effectsOn()) return;
  if (key === "blueGain") playCue(key, fx);
  else playSkyGain(key, fx);
}
// A return to the upper live lands on the rainbow reverse like a bonus.
// It borrows the notice recording without opening the bonus fanfare.
export function playJackpotReveal() {
  if (!concert && effectsOn()) playCue("jackpot", fx);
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
export function syncSound(on: boolean, s: GameState) {
  if (!on || !levels.fx || document.hidden) {
    stopAwardSound();
    silenceSamples();
    trial?.bus?.disconnect();
    if (trial) trial.bus = undefined;
  }
  if (concert) return;
  // Keep the opening tail through BET if it still belongs to this set.
  const waiting = opening.waiting(s, on && !!levels.fx && !document.hidden);
  if ((s.scene ?? s).mode !== "rush") stopSample("stEntry", 0.09);
  const { mode, track } = musicPlan(s);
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
  if (fanfare || s.bonusNotice) {
    if (levels.music) prepareFanfare(s);
    return;
  }
  music.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.setTargetAtTime(levels.music / 100, ctx.currentTime, 0.04);
  if (trial) return;
  // The practice invitation holds the stage in silence until the lever.
  // LIVE JUDGE plays without music from its lever until the seven lever.
  const step = s.judge?.step;
  const judging = step === "live" || step === "ready";
  if (waiting || displayedScene(s).practiceNext || judging) {
    target = null;
    fadeLoop();
    return;
  }
  const wasPark = target === "park";
  target = levels.music ? mode : null;
  if (!levels.music) return;
  if (!isBonusMusic(mode)) {
    clearBonusTrack();
    prepareMusic();
  }
  // Get all three tracks ready before the 8th or 16th practice lever.
  if (track === "chance" && (s.cue?.left ?? 8) <= 2)
    for (const id of Object.values(songTracks))
      loopBuffer(ctx, id).catch(() => {});
  selectMix(mode, true);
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
// Cabinet play and synchronized films can use the same recording at different gains.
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
  // Original BGM loops over 16 bars. The longer recordings loop in full.
  source.loopEnd =
    isBonusMusic(mode) || isPart(mode)
      ? buffer.duration
      : Math.min(buffer.duration, (64 * (60000 / tracks[mode][1])) / 1000);
  source.connect(channel);
  origin = now - offset;
  source.start(now, offset % source.loopEnd);
  activeMode = mode;
}
export const canScoreFilm = () =>
  ctx && master.gain.value && levels.music && !concert && !fanfare;
// Re-align the score after a seek or buffering, including device latency.
export function syncFilmTrack(
  film: Pick<HTMLVideoElement, "paused" | "currentTime" | "playbackRate">,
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
export function unlock(on: boolean, s: GameState) {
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
// The award accent is keyed to playback time, so buffering or
// backgrounding the tab can't move the fanfare ahead of the picture.
export function movieScore(cue: string) {
  if (!ctx || fanfare === "result" || cue !== "award") return;
  tone(100, 0.7, 0.41, 0, 43, "sine");
  hiss(3150, 0.8, 0.58);
  [523, 784, 1047, 1319].forEach((f, i) => tone(f, 0.21, 0.72, i * 0.06));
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
