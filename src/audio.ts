import { lastTurn } from "./engine/parody.ts";
import type { LeverAccent } from "./reveal-timing.ts";
import type { Cue, GainSound } from "./sample-bank.ts";
import {
  playCue,
  playPreview,
  playGainSound,
  fadeSamples,
  silenceSamples,
  stopSample,
  stopGainSound,
  sampleOf,
} from "./samples.ts";
export { stopSample, stopGainSound };
import { boostPhase } from "./engine/boost.ts";
import { latest } from "./engine/results.ts";
import { connectOutput } from "./output.ts";
import { accents, chimeNotes } from "./chime-notes.ts";
import { openingOf, pickups, songTracks, type Song } from "./tracks.ts";
import { clearBonusTrack, isBonusMusic } from "./bonus-track.ts";
import {
  type Music,
  decodedLoop,
  loopBuffer,
  loopGain,
  musicBuffer,
  prepareFanfare,
  bonusSong,
  musicPlan,
  sceneMusic,
  speechLift,
} from "./zone-music.ts";
import { isPart, loopStart, skyPickup } from "./zone-score.ts";
import { loadSounds } from "./sound-queue.ts";
import type { GameState } from "./engine/types.ts";
import { stOpening } from "./st-music.ts";
import { displayedScene } from "./scene-view.ts";
// One audio context for gapless music, cabinet sounds and the drum pads.
let ctx: AudioContext,
  master: GainNode,
  music: GainNode,
  breath: GainNode,
  fx: GainNode,
  source: AudioBufferSourceNode | null,
  channel: GainNode | null,
  activeMode: Music | null,
  target: Music | null,
  noise: AudioBuffer;
// When the current recording was at its beginning, and when it struck a beat.
let zero = 0;
let origin = 0;
let prepared: AudioContext | undefined;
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
  return { phase: elapsed / ms, ms };
}
export const levels = { music: 36, fx: 65 };
function fadeLoop(immediate = false) {
  if (!source || !channel) return;
  const now = ctx.currentTime;
  channel.gain.cancelScheduledValues(now);
  if (immediate) {
    // A short ramp avoids a click when cutting music on a lever.
    channel.gain.setValueAtTime(channel.gain.value, now);
    channel.gain.linearRampToValueAtTime(0, now + 0.005);
    source.stop(now + 0.005);
  } else {
    channel.gain.setTargetAtTime(0, now, 0.04);
    source.stop(now + 0.25);
  }
  channel = null;
  source = null;
  activeMode = null;
}
type Fanfare = "notice" | "result";
let fanfare: Fanfare | "drive" | null = null;

// The siren keeps its natural tail when the reels and music start together.
export function holdDriveMusic() {
  fanfare = "drive";
  target = null;
  fadeLoop();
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
  breath = context.createGain();
  music.connect(breath).connect(master);
  fx = context.createGain();
  fx.gain.value = levels.fx / 100;
  fx.connect(master);
}
function beginBonusFanfare(fresh: boolean, type: Fanfare) {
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
  if (play) playCue(type === "result" ? "result" : "jackpot", fx);
}
export function endBonusFanfare(fresh = true) {
  if (!fresh) opening.cancel();
  if (!fresh || fanfare === "result") silenceSamples();
  else if (fanfare === "notice") stopSample("jackpot", 0.09);
  fanfare = null;
}
export function hasResultFanfare(s: GameState) {
  return s.resultBet && !!(s.bonusResult || latest(s));
}
// Restoring a MAX BET result or a bonus announcement keeps it silent.
export function bonusSound(s: GameState, fresh: boolean) {
  if (hasResultFanfare(s)) beginBonusFanfare(fresh, "result");
  else if (s.bonusNotice || s.resultNotice?.kind === "upper")
    beginBonusFanfare(fresh, "notice");
  else endBonusFanfare(fresh);
}
const opening = stOpening((game) => {
  // A finale can temporarily own the score. Its completion resyncs the game.
  if (!target && !fanfare && !trial) syncSound(true, game);
});
export function playAccent(key: LeverAccent, game: GameState) {
  if (key === "jackpot") return beginBonusFanfare(true, "notice");
  if (!effectsOn()) return;
  target = null;
  fadeLoop();
  opening.begin(game);
  playCue(key, fx);
}
// The SKY stage books its strikes on the audio clock itself. The song
// can hold its breath ahead of a strike without losing its place.
export const effectBus = () =>
  effectsOn() ? { context: ctx, output: fx } : undefined;
export const songBreath = () =>
  ctx && ctx.state !== "closed"
    ? { context: ctx, gain: breath.gain }
    : undefined;
export function parodyChannels() {
  return { ac: ctx, fx, tune: music, musicOn: () => !!levels.music };
}
export const cabinetSample = sampleOf;
export type Effect = Exclude<Cue, "result" | "stEntry" | "jackpot">;
export function playSample(key: Effect | "seven", after?: number) {
  if (effectsOn()) playCue(key, fx, after);
}
/** Raises a line above the song of its scene, unless the music is off. */
export function playSpeech(key: "dialogue" | "hotDialogue", mode: Music) {
  const lift = levels.music ? speechLift(mode) : 1;
  if (effectsOn()) playCue(key, fx, undefined, undefined, lift);
}
export function playAdditionSound(key: GainSound) {
  if (effectsOn()) playGainSound(key, fx);
}
export const playSevenLanding = () => playSample("seven");
export const previewSample = (key: Cue) =>
  effectsOn() ? playPreview(key, fx) : () => undefined;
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
// A short lead-in makes the cut to silence audible even from an idle cabinet.
export function trialMusic(mode: "session" | "festival" | null) {
  if (!trial) return;
  target = mode;
  if (!mode) fadeLoop(true);
  else if (canScoreFilm())
    loadRequestedMusic(mode, (buffer) => {
      if (trial && activeMode !== mode) playLoop(mode, buffer);
    });
}
let soundEnabled = false;
// The reversal may pause or be skipped. Use the actual picture change,
// not a timer, and never carry a pending start into another spin.
let awaitingArt: GameState["spin"] = null;
export function waitForStoryArt(s: GameState) {
  awaitingArt = s.spin;
}
export function storyArtShown(s: GameState) {
  if (!awaitingArt || awaitingArt !== s.spin) return;
  awaitingArt = null;
  syncSound(soundEnabled, s);
}
// The sevens bring their song only once they are on the glass. The judge that
// is still in reverse stays quiet through any other sync.
let reversing: GameState["judge"] = null;
export function waitForSevens(s: GameState) {
  reversing = s.judge;
}
export function sevensShown(s: GameState) {
  if (!reversing || reversing !== s.judge) return;
  reversing = null;
  syncSound(soundEnabled, s);
}
// The song of the confirmed card starts with the card itself, not with the
// reversal that uncovers it.
let announcing: GameState["bonusNotice"] = null;
export function waitForNotice(s: GameState) {
  announcing = s.bonusNotice;
}
export function noticeShown(s: GameState) {
  if (!announcing || announcing !== s.bonusNotice) return;
  announcing = null;
  syncSound(soundEnabled, s);
}
/** Fetches the sounds that the page still lacks, first those of this scene. */
export function loadGameSounds(on: boolean, s: GameState) {
  const { mode } = musicPlan(s);
  loadSounds(
    on ? { mode, music: !!levels.music, effects: !!levels.fx } : undefined,
  );
}
export function syncSound(on: boolean, s: GameState) {
  soundEnabled = on;
  loadGameSounds(on, s);
  if (awaitingArt !== s.spin) awaitingArt = null;
  if (!on || !levels.fx || document.hidden) {
    silenceSamples();
    trial?.bus?.disconnect();
    if (trial) trial.bus = undefined;
  }
  // Keep the opening tail through BET if it still belongs to this set.
  const waiting = opening.waiting(s, on && !!levels.fx && !document.hidden);
  if ((s.scene ?? s).mode !== "rush") stopSample("stEntry", 0.09);
  const view = displayedScene(s);
  // Keep the current ST loop through the reversal. A revival comes
  // from a silent failure card and waits for its own artwork instead.
  const { mode, track } = sceneMusic(
    awaitingArt ? { ...s, scene: undefined, hold: null } : view,
  );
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
  if (awaitingArt && s.hold?.pursuit) {
    if (levels.music) musicBuffer(ctx, "stChance").catch(() => {});
    return;
  }
  syncGameMusic(s, waiting || view.practiceNext === true, mode, track);
}

function gameMusicAction(s: GameState, waiting: boolean) {
  // The lever unlocks audio just before it starts the announcement.
  if (fanfare === "drive") return "drive";
  const card = s.bonusNotice;
  if (card ? announcing === card : fanfare) return "fanfare";
  if (trial) return "trial";

  // The displayed loss survives settlement, BET and reload. A song or a story
  // can still revive on the next accepted lever, so the silence until then
  // must not tell.
  const lost = s.resultNotice?.kind;
  if (lost === "hold" || lost === "song") return "failure";
  // The practice invitation holds the stage in silence until the lever.
  // LIVE JUDGE plays without music from its lever until the sevens land.
  if (
    waiting ||
    s.judge?.step === "ready" ||
    (reversing && reversing === s.judge) ||
    s.resultNotice?.kind === "upper"
  )
    return "pause";
  return "play";
}

function syncGameMusic(
  s: GameState,
  waiting: boolean,
  mode: Music,
  track: ReturnType<typeof sceneMusic>["track"],
) {
  const action =
    s.parody && (!lastTurn(s.parody) || s.parody.id === "shop")
      ? "pause"
      : gameMusicAction(s, waiting);
  if (action === "fanfare" || action === "drive") {
    if (levels.music && action === "drive")
      void bonusSong("driveBonus").catch(() => {});
    else if (levels.music) {
      prepareFanfare(s);
      if (s.bonusNotice) musicBuffer(ctx, mode).catch(() => {});
    }
    return;
  }
  music.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.setTargetAtTime(levels.music / 100, ctx.currentTime, 0.04);
  if (action === "trial") return;
  if (action === "pause" || action === "failure") {
    target = null;
    fadeLoop(action === "failure");
    // The reversal leaves time to decode the song that meets the landing.
    if (
      levels.music &&
      reversing &&
      reversing === s.judge &&
      isBonusMusic(mode)
    )
      void bonusSong(mode).catch(() => {});
    return;
  }
  const wasPark = target === "park";
  target = levels.music ? mode : null;
  if (!levels.music) return;
  // The song of the bonus itself follows STAR MINE on a lever.
  if (mode === "starMine") void bonusSong("blueBonus").catch(() => {});
  else if (mode === "judgeIntro") prepareFanfare(s);
  else if (!isBonusMusic(mode)) clearBonusTrack();
  if (mode === "live" || mode === "encore")
    musicBuffer(ctx, "stChance").catch(() => {});
  // Fetch the room's loop during the calls, before either answer is known.
  if (mode === "normal" && boostPhase(displayedScene(s)))
    loopBuffer(ctx, "training").catch(() => {});
  // Get all three tracks ready before the 8th or 16th practice lever.
  if (track === "chance" && (s.cue?.left ?? 8) <= 2)
    for (const id of Object.values(songTracks))
      loopBuffer(ctx, id).catch(() => {});
  selectMix(mode, true);
  if (activeMode === mode) return;
  // Fade the previous music even if the long recording needs time to decode.
  const startBonus = isBonusMusic(mode) || mode === "starMine";
  if (startBonus || activeMode === "park" || (mode === "park" && !wasPark))
    fadeLoop();
  loadRequestedMusic(mode, (buffer) => {
    if (activeMode !== mode) playLoop(mode, buffer);
  });
}

function loadRequestedMusic(mode: Music, ready: (buffer: AudioBuffer) => void) {
  musicBuffer(ctx, mode)
    .then((buffer) => {
      if (mode === target) ready(buffer);
    })
    .catch((error: unknown) => {
      // A superseded decode cannot silence the newer selection.
      if (
        mode !== target ||
        (error instanceof DOMException && error.name === "AbortError")
      )
        return;
      fadeLoop(true);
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
// The fill into the training room or a challenge is a pickup. The song meets it
// on the beat it leads into, and never waits for it once that beat has passed.
const entrances = {
  training: "power",
  rehearsal: "practiceRetry",
  songDrum: "drumEntry",
  songGuitar: "guitarEntry",
  songDuo: "duoEntry",
} as const satisfies Record<keyof typeof pickups, Cue>;
// The song an entrance leads into, and when that recording is at its beginning.
let entrance: { mode: Music; zero: number } | undefined;
function enter<T>(
  mode: keyof typeof entrances,
  start: (key: Cue, output: GainNode, began: (at: number) => void) => T,
  after = 0,
) {
  entrance = undefined;
  if (!effectsOn()) return undefined;
  const lead = pickups[mode] - openingOf(mode).downbeat;
  const next = { mode, zero: ctx.currentTime + lead };
  entrance = next;
  // The clock runs on until the cue starts. Count the bar from the cue
  // itself, or a busy page pulls the two apart.
  return start(entrances[mode], fx, (at) => {
    next.zero = at - after + lead;
  });
}
export function playEntrance(mode: keyof typeof entrances, after = 0) {
  enter(
    mode,
    (key, output, began) => playCue(key, output, after, began),
    after,
  );
  // A song can start together with its cue, ahead of the rest of the lever.
  const buffer = decodedLoop(mode);
  if (buffer && target === mode && activeMode !== mode) playLoop(mode, buffer);
}
export const previewEntrance = (mode: Song) =>
  enter(mode, playPreview) ?? (() => undefined);
// Where a song stands by the clock of its entrance.
const sinceEntrance = (mode: Music, at: number) =>
  entrance?.mode === mode ? at - entrance.zero : undefined;
// A song that arrives during its fill joins it in time. After that, it starts
// from its opening.
function takeUp(mode: Music, at: number) {
  const { from, downbeat } = openingOf(mode);
  const position = sinceEntrance(mode, at) ?? from;
  return position > downbeat ? from : position;
}
function playLoop(
  mode: Music,
  buffer: AudioBuffer,
  current = ctx.currentTime,
  position = takeUp(mode, current),
) {
  const { from, downbeat, again } = openingOf(mode);
  const now = current + Math.max(0, from - position);
  const offset = Math.max(from, position);
  // STAR MINE, the bonus songs, the challenges and the song of the confirmed
  // card open on a beat of their own instead of fading in. DUAL DRIVE keeps its
  // fade. The drums under the guitar's fill strike 3 ms after the lever.
  const opens =
    mode === "starMine" ||
    mode === "judgeIntro" ||
    (isBonusMusic(mode) && mode !== "driveBonus");
  const booked = opens || now > current ? 0.01 : 0.12;
  const attack = downbeat ? 0.003 : booked;
  fadeLoop();
  channel = ctx.createGain();
  channel.connect(music);
  channel.gain.setValueAtTime(0, now);
  appliedGain = loopGain(mode, gameMix);
  channel.gain.linearRampToValueAtTime(appliedGain, now + attack);
  source = ctx.createBufferSource();
  source.buffer = buffer;
  if (SLOT_LOCAL_DEBUG)
    window.dispatchEvent(
      new CustomEvent("melslot-audio-source", {
        detail: { source, name: mode, kind: "BGM" },
      }),
    );
  source.loop = true;
  // Each audio file has already been edited to its intended loop length.
  source.loopEnd = buffer.duration;
  source.loopStart = isPart(mode) ? loopStart(mode) : again;
  source.connect(channel);
  zero = now - offset;
  origin = zero + (mode === "starMine" ? skyPickup : downbeat);
  source.start(now, offset % source.loopEnd);
  activeMode = mode;
}
export const canScoreFilm = () =>
  ctx && soundEnabled && !document.hidden && levels.music && !fanfare;
// Re-align the score after a seek or buffering, including device latency.
export function syncFilmTrack(
  film: Pick<HTMLVideoElement, "paused" | "currentTime" | "playbackRate">,
  isCurrent: () => boolean,
  mode: Music,
) {
  if (!canScoreFilm()) return;
  target = mode;
  loadRequestedMusic(mode, (buffer) => {
    if (!isCurrent() || film.paused) return;
    selectMix(mode, false);
    const current = ctx.currentTime;
    const offset =
      sinceEntrance(mode, current) ??
      openingOf(mode).from +
        film.currentTime / film.playbackRate +
        (ctx.outputLatency || 0);
    if (activeMode !== mode || Math.abs(current - zero - offset) > 0.04)
      playLoop(mode, buffer, current, offset);
  });
}
// Opening the default device can block the first frame of a lever pull.
// Create the context while Loading is visible and leave it silent until unlock.
export function prepareAudio() {
  if (ctx || prepared || !window.AudioContext) return;
  try {
    prepared = new AudioContext();
    void prepared.suspend().catch(() => {});
  } catch {
    // Retry on a gesture when the browser requires one to create the context.
  }
}
export function unlock(on: boolean, s: GameState) {
  if (!on || !window.AudioContext) return;
  if (!ctx) {
    try {
      const fresh = prepared ?? new AudioContext();
      prepared = undefined;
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
export function tone(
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
/** The sound of the reels as they begin to turn, not of the lever. */
export function startSound() {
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
  const notes = chimeNotes(type);
  notes.forEach((pitch, i) => tone(pitch, 0.28, 0.52, i * 0.078));
  if (accents.has(type)) hiss(4700, 0.95, 0.25, 0.12);
}
// The award accent is keyed to playback time, so buffering or
// backgrounding the tab can't move the fanfare ahead of the picture.
export function movieScore(cue: string) {
  if (!ctx || fanfare === "result" || cue !== "award") return;
  playSample("finaleAward");
}
