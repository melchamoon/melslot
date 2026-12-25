import { boostPhase } from "./engine/boost.ts";
import { parkDisplay } from "./engine/park.ts";
import { inPractice, practiceDisplay } from "./engine/practice.ts";
import type { GameState } from "./engine/types.ts";
import {
  type BonusMusic,
  bonusTracks,
  isBonusMusic,
  loadBonusTrack,
} from "./bonus-track.ts";
import { gameZone } from "./engine/zone.ts";
import { displayedScene } from "./scene-view.ts";
import {
  loopSeconds,
  openingOf,
  songTracks,
  type Track,
  tracks,
} from "./tracks.ts";
import {
  isPart,
  type Part,
  parts,
  readPart,
  readScore,
  softenSeam,
} from "./zone-score.ts";
import { decode } from "./decode.ts";
import { asset } from "./files.ts";

const loops = new Map<
  Track,
  { job: Promise<AudioBuffer>; buffer?: AudioBuffer }
>();
/** A recording that can start at once, if it has been decoded. */
export const decodedLoop = (mode: Music) =>
  isBonusMusic(mode) || isPart(mode) ? undefined : loops.get(mode)?.buffer;
export function loopBuffer(ctx: BaseAudioContext, mode: Track) {
  const cached = loops.get(mode);
  if (cached) return cached.job;
  const job = fetch(asset("audio/" + mode + ".mp3"))
    .then((r) => {
      if (!r.ok) throw Error("track");
      return r.arrayBuffer();
    })
    .then(async (data) => {
      const bytes = new Uint8Array(data);
      if (mode === "finale") return decode(ctx, bytes);
      const duration = loopSeconds(mode);
      // Some decoders retain a small amount of MP3 padding.
      const frames = Math.round(duration * ctx.sampleRate);
      const loop = await decode(ctx, bytes, { first: 0, frames });
      if (Math.abs(loop.duration - duration) > 0.08)
        throw Error("loop duration");
      const { sampleRate, numberOfChannels } = loop;
      const again = Math.round(openingOf(mode).again * sampleRate);
      for (let i = 0; i < numberOfChannels; i++)
        softenSeam(loop.getChannelData(i), sampleRate, again);
      return loop;
    })
    .then((buffer) => (entry.buffer = buffer))
    .catch((error) => {
      if (loops.get(mode) === entry) loops.delete(mode);
      throw error;
    });
  const entry: { job: typeof job; buffer?: AudioBuffer } = { job };
  loops.set(mode, entry);
  return job;
}

export type Music = Track | Part | BonusMusic;

// A premium film can accompany a blue seven. Only the actual bonus
// kind determines the recording, never the clip or camera.
function bonusMode(kind: GameState["bonusType"]): BonusMusic {
  if (kind === "opening") return "prologueBonus";
  if (kind === "bonus") return "singleBonus";
  if (kind === "blue") return "blueBonus";
  return "originalBonus";
}

// The songs of the ST, the sessions and the challenges sit at -14 LUFS with the
// bonus. The rehearsal stays at -17 LUFS. Films use the same level, so a song never jumps between a film and the reels.
const leveled: Partial<Record<Music, number>> = {
  rehearsal: 0.44,
  session: 0.63,
  festival: 0.5,
  live: 0.56,
  encore: 0.36,
  stChance: 0.73,
  songDrum: 0.83,
  songGuitar: 0.78,
  songDuo: 0.86,
};

// The score loader validates stored levels against the pack's index.
// Trim the town, training room and night park music only during gameplay.
export function loopGain(mode: Music, playing: boolean) {
  const fixed = leveled[mode];
  if (fixed) return fixed;
  const level = isBonusMusic(mode)
    ? bonusTracks[mode].gain
    : isPart(mode)
      ? parts[mode].gain
      : 1;
  if (!playing) return level;
  // The room sits higher, so its loop holds up against the fill that opens it.
  if (mode === "training") return level * 0.63;
  // The recording is quiet. Lift it to the level of the bonus songs.
  if (mode === "judgeIntro") return level * 1.1;
  return mode === "normal" || mode === "park" ? level * 0.4 : level;
}

// The lines are balanced against these songs. The others would bury a line,
// so it rises with them.
const quiet: readonly Music[] = [
  "normal",
  "park",
  "training",
  "starMine",
  "finale",
];
export function speechLift(mode: Music) {
  if (quiet.includes(mode)) return 1;
  // The encore buries a line more than the other songs of its level.
  if (mode === "encore") return 3;
  return mode === "rehearsal" ? 1.4 : 2.5;
}

function livePart(
  s: Pick<GameState, "mode" | "legend" | "phase">,
): Part | undefined {
  if (s.mode !== "rush" || s.legend) return undefined;
  return s.phase === "st" ? "encore" : "live";
}

// A held scene belongs to the previous spin, even after the real state has
// advanced. Never let the song, tempo or a preload announce the next prize.
export function musicPlan(state: GameState) {
  return sceneMusic(displayedScene(state));
}

type MusicScene = Partial<
  Pick<GameState, "amount" | "amountResult" | "bonusNotice">
> &
  Pick<
    GameState,
    | "mode"
    | "bonusType"
    | "park"
    | "boostView"
    | "spin"
    | "scene"
    | "cue"
    | "upper"
    | "phase"
    | "legend"
    | "hold"
    | "verdict"
    | "rematch"
  >;

export function sceneMusic(s: MusicScene) {
  const track = sceneTrack(s);
  let mode: Music;
  // Every confirmed card shares its song, whichever bonus follows it.
  if (s.bonusNotice) mode = "judgeIntro";
  else if (s.mode === "bonus")
    mode = s.amount || s.amountResult ? "starMine" : bonusMode(s.bonusType);
  else if (track === "legend") mode = "driveBonus";
  else if (track === "normal" && parkDisplay(s)) mode = "park";
  // Only the painted room has its own song. The calls before it do not.
  else if (track === "normal" && boostPhase(s) === "stage") mode = "training";
  else if (track === "chance") mode = "rehearsal";
  else if (track === "cz") mode = s.mode === "extra" ? "festival" : "session";
  else if (
    s.mode === "rush" &&
    !s.legend &&
    (s.verdict?.story ||
      s.rematch ||
      s.spin?.verdict?.story ||
      (s.hold?.story && s.hold.total && (s.spin || s.hold.left < s.hold.total)))
  )
    mode = "stChance";
  else if (track === "rush" || track === "upper") mode = livePart(s) ?? "live";
  else if (track === "bonus") mode = bonusMode(s.bonusType);
  else mode = track;
  const bpm = isBonusMusic(mode)
    ? bonusTracks[mode].bpm
    : isPart(mode)
      ? parts[mode].bpm
      : tracks[mode][1];
  return { track, mode, bpm };
}

// Stable scene labels describe the gameplay even when recording titles change.
function sceneTrack(s: MusicScene) {
  if (s.mode === "finale") return "finale";
  if (s.legend || s.mode === "legend") return "legend";
  const cue = practiceDisplay(s);
  if (cue && !inPractice(cue)) return songTracks[cue.track];
  const zone = gameZone(s);
  if (zone !== "at") return zone;
  return s.upper ? "upper" : "rush";
}

let sheet: ReturnType<typeof readScore> | undefined;
function score() {
  if (sheet) return sheet;
  const url =
    globalThis.melslotFiles?.["stage.score"] ??
    new URL("../assets/stage.score", import.meta.url).href;
  sheet = fetch(url)
    .then(async (response) => {
      if (!response.ok) throw Error("zone score unavailable");
      return readScore(await response.arrayBuffer());
    })
    .catch((error) => {
      // A failed transfer should not download the entire score on every reel stop.
      // Retry the package after connectivity returns or the next load.
      window.addEventListener(
        "online",
        () => {
          sheet = undefined;
          decoded.clear();
        },
        { once: true },
      );
      throw error;
    });
  return sheet;
}

// Download the package once. Decode only the requested section. Keep the
// two most recent long stereo loops to limit memory use on a small phone.
const decoded = new Map<Part, Promise<AudioBuffer>>();
function loadPart(part: Part) {
  let job = decoded.get(part);
  if (job) decoded.delete(part);
  else job = score().then((bank) => readPart(bank.get(part)!));
  decoded.set(part, job);
  if (decoded.size > 2) decoded.delete(decoded.keys().next().value!);
  return job;
}
export const prepareSkySong = () => loadPart("starMine");
export function prepareMusic() {
  if (!sheet) score().catch(() => {});
}

// A direct award already knows its song. LIVE JUDGE must wait for
// the seven lever, without even fetching a provisional recording.
export function prepareFanfare(s: GameState) {
  if (s.bonusResult) {
    const part = livePart(s);
    if (!s.verdict && part) loadPart(part).catch(() => {});
    return;
  }
  const kind = s.bonusNotice?.kind;
  if (kind && kind !== "judge")
    bonusSong(kind === "legend" ? "driveBonus" : bonusMode(kind)).catch(
      () => {},
    );
}

// The full stereo song occupies about 61 MiB when decoded at 44.1 kHz.
// Release references to the previous zone loops before warming it up.
// STAR MINE still plays while the song after it is on its way.
export function bonusSong(mode: BonusMusic) {
  for (const part of decoded.keys())
    if (part !== "starMine") decoded.delete(part);
  loops.delete("finale");
  return loadBonusTrack(mode);
}

// Cabinet playback and synchronized movies use the same packed music,
// tempo and caches.
export function musicBuffer(ctx: BaseAudioContext, mode: Music) {
  if (isBonusMusic(mode)) return bonusSong(mode);
  // The finale is a full-length recording, so release it after its scene.
  if (mode !== "finale") loops.delete("finale");
  return isPart(mode) ? loadPart(mode) : loopBuffer(ctx, mode);
}
