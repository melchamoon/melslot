import { element } from "./dom.ts";
import { clearSceneChange, leaveSceneFilm } from "./scene-change.ts";
import { clearLightGuide } from "./light-guide.ts";
import { followFilm } from "./film-titles.ts";
import type { Film } from "./film-titles.ts";
export type { Film } from "./film-titles.ts";
import type { Track } from "./tracks.ts";
import { drivePreview } from "./drive-preview.ts";
import { bonusSong, type Music } from "./zone-music.ts";
import type { Action } from "./dom.ts";
import type { Clip, GameState } from "./engine/types.ts";
import { introClip } from "./intro-clip.ts";
export { introClip, deferredMovie } from "./intro-clip.ts";
import { isCaption, captions } from "./dialogue.ts";
import { asset } from "./files.ts";
import { say } from "./portrait.ts";
import {
  movieScore,
  openTrial,
  previewSample,
  canScoreFilm,
  chime,
  syncFilmTrack,
  awardForClip,
  playSample,
  stopSample,
} from "./audio.ts";
// The movie never owns game state. A missing codec, skipped clip or reload
// must leave exactly the same result on the cabinet.
const lcdFilm = element(HTMLVideoElement, ".lcd > video");
let film = lcdFilm;
const cabinet = element("main");
const filmLine = element("#filmLine");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let finish: Action | null,
  suspended = false,
  duringSpin = false,
  watchdog: ReturnType<typeof setTimeout>,
  stopFollowing: Action | null = null,
  premium = false;
type MovieCues = [number, string][];
const filmTracks: Partial<Record<Film, Track>> = {
  episode: "bonus",
  opening: "normal",
  finale: "finale",
};
const scores: Partial<Record<Film, MovieCues>> = {
  drum: [[0.04, "snare"]],
  guitar: [[0.04, "riff"]],
  duo: [[0.04, "unison"]],
  session: [[0.08, "meet"]],
  live: [[0.1, "curtain"]],
  finale: [
    [1.03, "firework"],
    [2.81, "likeLast"],
    [5.61, "lastCrash"],
    [8.57, "tomorrow"],
    [10.035, "countTogether"],
    [10.88, "parade"],
    [11.21, "award"],
  ],
  opening: [
    [0.13, "day"],
    [2.2, "chapter0"],
    [4.46, "drum"],
    [6.8, "guitar"],
    [8.56, "feel"],
    [11, "ready"],
    [12.45, "duo"],
    [14.16, "award"],
  ],
  legend: [
    [0.06, "signal"],
    [2.19, "answer"],
    [8.41, "legend"],
  ],
  countdown: [
    [0, "freeze"],
    [0.5, "tick"],
    [1, "tick"],
    [1.5, "tick"],
    [2.5, "downbeat"],
  ],
  double: [[1, "award"]],
  episode: [
    [0.08, "chapter4"],
    [3.404, "gold"],
    [4, "highFive"],
    [5.48, "award"],
  ],
  blue: [
    [0.82, "bend"],
    [1.45, "fill"],
    [2.61, "award"],
  ],
  premium: [
    [0, "freeze"],
    [1.64, "intro"],
    [2.51, "fill"],
    [3.71, "downbeat"],
    [5.26, "fill"],
  ],
};
export function hasCaption(clip: Clip | "opening") {
  return scores[clip]?.some(([, key]) => isCaption(key)) ?? false;
}
function scoreMovie(cues: MovieCues, effects = true) {
  const caption =
    film === lcdFilm ? filmLine : document.getElementById("caption");
  const lines = cues.flatMap(([at, key]) =>
    isCaption(key) ? [{ at, key, until: at + captions[key][0] + 0.13 }] : [],
  );
  let current: (typeof lines)[number] | undefined;
  let cursor = 0;
  return (time: number) => {
    // A resumed or skipped frame only shows the dialogue for its position.
    // Short audio accents are consumed once, never replayed after a pause.
    const next = lines.findLast(({ at, until }) => time >= at && time < until);
    if (caption && current !== next) {
      if (current) stopSample("dialogue");
      current = next;
      if (caption === filmLine)
        caption.classList.toggle(
          "above",
          next?.key === "legend" || next?.key === "parade",
        );
      if (!next) caption.replaceChildren();
      else {
        const [, who, words] = captions[next.key];
        say(
          caption,
          who,
          words,
          !filmLine.hidden && !film.paused && time - next.at < 0.32,
        );
      }
    }
    while (cursor < cues.length && time >= cues[cursor][0]) {
      const [at, cue] = cues[cursor++];
      if (cue === "intro" || cue === "downbeat")
        cabinet.classList.remove("freeze");
      if (time - at >= 0.32) continue;
      if (!isCaption(cue)) {
        if (effects) movieScore(cue);
      } else if (caption && !filmLine.hidden && next?.at === at && !film.paused)
        playSample("dialogue");
    }
  };
}
export function showing() {
  return !!finish;
}
// Story clips started by an accepted lever share the screen with a live
// spin. The gallery, deliberate previews and fixed freezes keep their own
// controls, even if opened from the middle of a game.
export function blockingMovie() {
  return showing() && !duringSpin;
}
// Preserve the cut when the phone is locked. While a film is suspended
// it owns neither a timeout nor the next queued spin.
export function resumeFilmScore() {
  if (finish && !document.hidden && !film.paused)
    film.onplaying?.(new Event("playing"));
}
// pause() can reject a pending play() after the tab has already resumed.
// A late rejection belongs to that call, not the new run of the same film.
let playRequest: Promise<void> | undefined;
let stageTimer: ReturnType<typeof setTimeout> | undefined;
function clearStageWait() {
  if (stageTimer === undefined) return;
  clearTimeout(stageTimer);
  stageTimer = undefined;
  film.removeAttribute("aria-busy");
}
function playVisibleFilm() {
  if (stageTimer !== undefined) return;
  const request = (playRequest = film.play());
  request.catch(() => {
    if (playRequest === request) endMovie();
  });
}
export function filmVisibility() {
  if (!finish) return;
  if (document.hidden) {
    suspended = true;
    playRequest = undefined;
    clearTimeout(watchdog);
    film.pause();
  } else if (suspended) {
    suspended = false;
    watchdog = setTimeout(endMovie, 21000);
    playVisibleFilm();
  }
}
export function endMovie() {
  if (!finish) return;
  const done = finish;
  clearStageWait();
  playRequest = undefined;
  finish = null;
  duringSpin = false;
  stopSample("dialogue");
  clearLightGuide();
  leaveSceneFilm(film);
  suspended = false;
  clearTimeout(watchdog);
  film.onplaying = null;
  delete film.dataset.waitingFrame;
  film.pause();
  film.hidden = true;
  stopFollowing?.();
  stopFollowing = null;
  filmLine.replaceChildren();
  filmLine.classList.remove("above");
  document.getElementById("caption")?.replaceChildren();
  if (premium) movieScore("end");
  premium = false;
  cabinet.classList.remove("rainbow", "freeze");
  done();
}
interface Playback {
  stageMusic?: Promise<AudioBuffer>;
  score?: {
    track: Music | null;
    rate: number;
    original: boolean;
    watch?: (video: HTMLVideoElement) => void;
  };
  player?: HTMLVideoElement;
  explicit?: boolean;
  rolling?: boolean;
  entrySound?: "start" | "resume";
}
export function playMovie(
  clip: Film,
  done: Action,
  {
    player = lcdFilm,
    score,
    stageMusic,
    explicit = false,
    rolling = false,
    entrySound,
  }: Playback = {},
) {
  if (!clip) return;
  endMovie();
  clearSceneChange();
  if (motion.matches && player === lcdFilm && !explicit) {
    if (!entrySound) chime(clip);
    return;
  }
  stopSample("dialogue");
  film = player;
  const drive =
    !score && clip === "legend"
      ? drivePreview({ openTrial, previewSample })
      : undefined;
  if (drive) {
    score = drive;
    if (canScoreFilm()) stageMusic = bonusSong(drive.track);
  }
  const current = () => {
    drive?.dispose();
    done();
  };
  film.onended =
    film.onerror =
    film.onclick =
      () => {
        if (finish === current) endMovie();
      };
  finish = current;
  duringSpin = rolling;
  let track = score ? score.track : filmTracks[clip];
  const original = score?.original ?? true;
  // Keep the previous still visible while the player loads its first frame.
  film.dataset.waitingFrame = "";
  film.onplaying = () => {
    if (finish !== current || film.readyState < 2) return;
    delete film.dataset.waitingFrame;
    if (track) syncFilmTrack(film, () => finish === current, track);
  };
  const freeze = clip === "premium" || clip === "countdown";
  premium = freeze && original;
  if (freeze) cabinet.classList.add("freeze");
  if (
    original &&
    !entrySound &&
    (awardForClip(clip) || (!track && !clip.startsWith("stage-")))
  )
    chime(clip);
  film.hidden = false;
  film.defaultPlaybackRate = film.playbackRate = score?.rate ?? 1;
  film.src = asset("assets/" + clip + ".mp4");
  const cues = scores[clip];
  const play = cues && scoreMovie(cues, original);
  score?.watch?.(film);
  // A fresh ST title is already on the live reels. Only a mid-set return
  // or an explicit preview uses the original encore lettering.
  stopFollowing =
    entrySound === "start" && clip === "encore"
      ? null
      : followFilm(film, clip, play);
  cabinet.classList.toggle(
    "rainbow",
    player === lcdFilm &&
      [
        "bonus",
        "blue",
        "premium",
        "countdown",
        "episode",
        "double",
        "legend",
      ].includes(clip),
  );
  watchdog = setTimeout(
    endMovie,
    clip === "opening" || clip === "finale"
      ? 21000
      : premium || track || score
        ? 14500
        : 8000,
  );
  if (!stageMusic) return playVisibleFilm();

  // Decode the stage or DRIVE song alongside its short preview.
  // Start both from zero. A late decode cannot
  // wake up a skipped clip, or join a preview that fell back to silence.
  film.setAttribute("aria-busy", "true");
  const begin = (ready: boolean) => {
    if (finish !== current || stageTimer === undefined) return;
    clearStageWait();
    if (!ready) track = null;
    if (!suspended) playVisibleFilm();
  };
  stageTimer = setTimeout(() => begin(false), 6000);
  stageMusic.then(
    () => begin(true),
    () => begin(false),
  );
}

// Only a newly accepted lever can start this film. Reloading mid-roll
// restores its song and running reels without replaying the title or chime.
export function playPracticeIntro(
  s: GameState,
  previous: Clip | "",
  onEnd: Action,
  entrySound?: Playback["entrySound"],
) {
  const clip = introClip(s, previous);
  if (!clip) return false;
  if (s.moviesMode !== "all") {
    if (!entrySound) chime(clip);
    return false;
  }
  playMovie(clip, onEnd, { rolling: true, entrySound });
  return showing();
}
