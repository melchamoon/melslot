import { element } from "./dom.ts";
import { clearSceneChange, leaveSceneFilm } from "./scene-change.ts";
import { clearLightGuide } from "./light-guide.ts";
import { finaleStillTitle, followFilm } from "./film-titles.ts";
import type { Film } from "./film-titles.ts";
export type { Film } from "./film-titles.ts";
import { songTracks, type Track } from "./tracks.ts";
import {
  challengeIntroMs,
  challengeTitle,
  isChallenge,
} from "./challenge-intro.ts";
import { drivePreview } from "./drive-preview.ts";
import { bonusSong, type Music } from "./zone-music.ts";
import type { Action } from "./dom.ts";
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
const film = element(HTMLVideoElement, ".lcd > video");
const cabinet = element("main");
const filmLine = element("#filmLine");
let finish: Action | null,
  suspended = false,
  holdingTitle = false,
  duringSpin = false,
  watchdog: ReturnType<typeof setTimeout>,
  stopFollowing: Action | null = null;
let challengeScore: Action | undefined;
type MovieCues = [number, string][];
const filmTracks: Partial<Record<Film, Track>> = {
  opening: "normal",
  finale: "finale",
};
const scores: Partial<Record<Film, MovieCues>> = {
  session: [[0.08, "meet"]],
  live: [[0.1, "curtain"]],
  finale: [
    [1.03, "firework"],
    [2.81, "likeLast"],
    [5.61, "lastCrash"],
    [8.57, "nextStage"],
    [10.035, "countTogether"],
    [10.88, "higher"],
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
};
function scoreMovie(cues: MovieCues, effects = true) {
  const lines = cues.flatMap(([at, key]) =>
    isCaption(key) ? [{ at, key, until: at + captions[key][0] + 0.13 }] : [],
  );
  let current: (typeof lines)[number] | undefined;
  let cursor = 0;
  return (time: number) => {
    // A resumed or skipped frame only shows the dialogue for its position.
    // Short audio accents are consumed once, never replayed after a pause.
    const next = lines.findLast(({ at, until }) => time >= at && time < until);
    if (current !== next) {
      if (current) stopSample("dialogue");
      current = next;
      filmLine.classList.toggle(
        "above",
        next?.key === "legend" || next?.key === "higher",
      );
      if (!next) filmLine.replaceChildren();
      else {
        const [, who, words] = captions[next.key];
        say(filmLine, who, words, !film.paused && time - next.at < 0.32);
      }
    }
    while (cursor < cues.length && time >= cues[cursor][0]) {
      const [at, cue] = cues[cursor++];
      if (time - at >= 0.32) continue;
      if (!isCaption(cue)) {
        if (effects) movieScore(cue);
      } else if (next?.at === at && !film.paused) playSample("dialogue");
    }
  };
}
export function showing() {
  return !!finish;
}
// Story clips started by an accepted lever share the screen with a live
// spin. Deliberate previews and fixed freezes keep their own
// controls, even if opened from the middle of a game.
export function blockingMovie() {
  return showing() && !duringSpin;
}
// Preserve the cut when the phone is locked. While a film is suspended
// it owns neither a timeout nor the next queued spin.
export function resumeFilmScore() {
  if (challengeScore) return challengeScore();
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
function holdFinale() {
  holdingTitle = true;
  film.onclick = null;
  clearTimeout(watchdog);
  film.pause();
}

// Skips and reloads use the still background without replaying the cues.
let stillTitle: HTMLDivElement | undefined;
export function showFinaleStill(visible: boolean) {
  if (visible && !finish) {
    if (stillTitle) return;
    stillTitle = finaleStillTitle();
    film.after(stillTitle);
    const [, who, words] = captions.higher;
    filmLine.classList.add("above");
    say(filmLine, who, words, false);
  } else if (stillTitle) {
    stillTitle.remove();
    stillTitle = undefined;
    filmLine.replaceChildren();
    filmLine.classList.remove("above");
  }
}

export function filmVisibility() {
  if (!finish || holdingTitle) return;
  if (challengeScore) {
    if (document.hidden) endMovie();
    return;
  }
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
  if (challengeScore) {
    finish = null;
    challengeScore = undefined;
    clearTimeout(watchdog);
    done();
    return;
  }
  clearStageWait();
  playRequest = undefined;
  finish = null;
  duringSpin = false;
  holdingTitle = false;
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
  cabinet.classList.remove("rainbow");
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
  rolling?: boolean;
  entrySound?: "start" | "resume";
}
export function playMovie(
  clip: Film,
  done: Action,
  { score, stageMusic, rolling = false, entrySound }: Playback = {},
) {
  if (!clip) return;
  endMovie();
  showFinaleStill(false);
  clearSceneChange();
  if (isChallenge(clip)) {
    stopSample("dialogue");
    const card = challengeTitle(clip, true);
    film.after(card);
    const dispose = score ? undefined : openTrial();
    const started = performance.now();
    const clock = {
      paused: false,
      playbackRate: 1,
      get currentTime() {
        return (performance.now() - started) / 1000;
      },
    };
    const complete = () => {
      card.remove();
      dispose?.();
      done();
    };
    finish = complete;
    challengeScore = () =>
      syncFilmTrack(clock, () => finish === complete, songTracks[clip]);
    challengeScore();
    if (!score) chime(clip);
    card.onclick = endMovie;
    watchdog = setTimeout(endMovie, challengeIntroMs);
    return;
  }
  stopSample("dialogue");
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
  stopFollowing = followFilm(
    film,
    clip,
    play,
    rolling && clip === "finale" ? holdFinale : undefined,
  );
  cabinet.classList.toggle("rainbow", clip === "legend");
  watchdog = setTimeout(
    endMovie,
    clip === "opening" || clip === "finale"
      ? 21000
      : track || score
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
