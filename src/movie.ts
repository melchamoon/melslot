import { element } from "./dom.ts";
import { previewSessionAward } from "./award-view.ts";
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
import type { Music } from "./zone-music.ts";
import type { Action } from "./dom.ts";
import { isCaption, captions } from "./dialogue.ts";
import { asset } from "./files.ts";
import { say } from "./portrait.ts";
import {
  movieScore,
  chime,
  syncFilmTrack,
  playSample,
  stopSample,
} from "./audio.ts";
// The movie never owns game state. A missing codec, skipped clip or reload
// must leave exactly the same result on the cabinet.
const film = element(HTMLVideoElement, ".lcd > video");
const filmLine = element("#filmLine");
interface MovieRun {
  done: Action;
  watchdog?: ReturnType<typeof setTimeout>;
}
interface CardRun extends MovieRun {
  kind: "card";
  dispose: Action;
  syncScore: Action;
}
interface VideoRun extends MovieRun {
  kind: "video";
  clip: Film;
  rolling: boolean;
  phase: "playing" | "suspended" | "holding-title";
  syncScore: Action;
  playRequest?: Promise<void>;
  stageTimer?: ReturnType<typeof setTimeout>;
  stopFollowing?: Action | null;
}
let active: CardRun | VideoRun | undefined;

type MovieCues = [number, string][];
const filmTracks: Partial<Record<Film, Track>> = {
  finale: "finale",
};
const scores: Partial<Record<Film, MovieCues>> = {
  live: [[0.1, "curtain"]],
  finale: [
    [1.03, "thatSong"],
    [2.81, "stillScared"],
    [5.61, "didntWantItToEnd"],
    [8.57, "openingNumber"],
    [10.035, "countTogether"],
    [10.88, "songTogether"],
    [11.21, "award"],
  ],
};
function scoreMovie(clip: Film, effects = true) {
  const cues = scores[clip];
  if (!cues) return undefined;
  const lines = cues.flatMap(([at, key]) =>
    isCaption(key) ? [{ at, key, until: at + captions[key][0] + 0.13 }] : [],
  );
  let current: (typeof lines)[number] | undefined;
  let cursor = 0;
  let sampled = -1;
  return (time: number) => {
    // A resumed or skipped frame only shows the dialogue for its position.
    // Short audio accents are consumed once, never replayed after a pause.
    // A caption crossed since the previous sample still slides in, even when
    // a busy main thread delays that sample past the voice's window.
    const previous = sampled;
    sampled = time;
    const next = lines.findLast(
      ({ at, until, key }) =>
        time >= at &&
        (time < until || (clip === "finale" && key === "songTogether")),
    );
    if (current !== next) {
      if (current) stopSample("dialogue");
      current = next;
      filmLine.classList.toggle("above", next?.key === "songTogether");
      if (!next) filmLine.replaceChildren();
      else if (clip === "finale") filmLine.textContent = captions[next.key][2];
      else {
        const [, who, words] = captions[next.key];
        say(filmLine, who, words, !film.paused && previous < next.at);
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
  return !!active;
}
// Story clips started by an accepted lever share the screen with a live
// spin. Deliberate previews and fixed freezes keep their own
// controls, even if opened from the middle of a game.
export function blockingMovie() {
  return !!active && (active.kind === "card" || !active.rolling);
}
// The finale film rolls through its ten bonus games. Their reels keep the
// same navigation, payout and stop cues as any other bonus.
export function rollingFinale() {
  return active?.kind === "video" && active.rolling && active.clip === "finale";
}
export function resumeFilmScore() {
  if (active?.kind === "card" || (!document.hidden && !film.paused))
    active?.syncScore();
}
function watchTimeout(run: MovieRun, duration: number) {
  run.watchdog = setTimeout(() => {
    if (active === run) endMovie();
  }, duration);
}
function clearStageWait(run: VideoRun) {
  if (run.stageTimer === undefined) return;
  clearTimeout(run.stageTimer);
  run.stageTimer = undefined;
  film.removeAttribute("aria-busy");
}
function playVisibleFilm(run: VideoRun) {
  if (run.stageTimer !== undefined) return;
  const request = (run.playRequest = film.play());
  // A late rejection from pause() must not end playback after a resume.
  request.catch(() => {
    if (active === run && run.playRequest === request) endMovie();
  });
}
function holdFinale(run: VideoRun) {
  run.phase = "holding-title";
  film.onclick = null;
  clearTimeout(run.watchdog);
  film.pause();
}

// Skips and reloads use the still background without replaying the cues.
let stillTitle: HTMLDivElement | undefined;
export function showFinaleStill(visible: boolean) {
  if (visible && !active) {
    if (stillTitle) return;
    stillTitle = finaleStillTitle();
    film.after(stillTitle);
    filmLine.classList.add("above");
    filmLine.textContent = captions.songTogether[2];
  } else if (stillTitle) {
    stillTitle.remove();
    stillTitle = undefined;
    filmLine.replaceChildren();
    filmLine.classList.remove("above");
  }
}

export function filmVisibility() {
  const run = active;
  if (!run) return;
  if (run.kind === "card") {
    if (document.hidden) endMovie();
    return;
  }
  // The suspended film releases its timeout and keeps its playback position.
  if (run.phase === "holding-title") return;
  if (document.hidden) {
    run.phase = "suspended";
    run.playRequest = undefined;
    clearTimeout(run.watchdog);
    film.pause();
  } else if (run.phase === "suspended") {
    run.phase = "playing";
    watchTimeout(run, 21000);
    playVisibleFilm(run);
  }
}
export function endMovie() {
  const run = active;
  if (!run) return;
  active = undefined;
  clearTimeout(run.watchdog);
  if (run.kind === "card") {
    run.dispose();
  } else {
    clearStageWait(run);
    stopSample("dialogue");
    clearLightGuide();
    leaveSceneFilm(film);
    film.onplaying = film.onended = film.onerror = film.onclick = null;
    delete film.dataset.waitingFrame;
    film.pause();
    film.hidden = true;
    run.stopFollowing?.();
    filmLine.replaceChildren();
    filmLine.classList.remove("above");
  }
  run.done();
}
interface Playback {
  stageMusic?: Promise<AudioBuffer>;
  score?: {
    track: Music | null;
    rate: number;
    original: boolean;
  };
  rolling?: boolean;
  entrySound?: "start" | "resume";
}
function playCard(
  dispose: Action,
  track: Music,
  duration: number,
  done: Action,
) {
  const started = performance.now();
  const clock = {
    paused: false,
    playbackRate: 1,
    get currentTime() {
      return (performance.now() - started) / 1000;
    },
  };
  const run: CardRun = {
    kind: "card",
    done,
    dispose,
    syncScore: () => syncFilmTrack(clock, () => active === run, track),
  };
  active = run;
  run.syncScore();
  watchTimeout(run, duration);
}
function playChallenge(clip: keyof typeof songTracks, done: Action) {
  const card = challengeTitle(clip, true);
  film.after(card);
  playCard(() => card.remove(), songTracks[clip], challengeIntroMs, done);
  card.onclick = endMovie;
}
export function playSessionPreview(
  kind: "cz" | "high",
  landing: Action,
  done: Action,
) {
  prepareMovie();
  const dispose = previewSessionAward(kind, landing, endMovie);
  playCard(dispose, "session", 10000, done);
}
function prepareMovie() {
  endMovie();
  showFinaleStill(false);
  clearSceneChange();
  stopSample("dialogue");
}
export function playMovie(
  clip: Film,
  done: Action,
  { score, stageMusic, rolling = false, entrySound }: Playback = {},
) {
  prepareMovie();
  if (isChallenge(clip)) return playChallenge(clip, done);

  let track = score ? score.track : filmTracks[clip];
  const run: VideoRun = {
    kind: "video",
    clip,
    rolling,
    phase: "playing",
    done,
    syncScore() {
      if (active !== run || film.readyState < 2) return;
      delete film.dataset.waitingFrame;
      if (track) syncFilmTrack(film, () => active === run, track);
    },
  };
  active = run;
  film.onended =
    film.onerror =
    film.onclick =
      () => {
        if (active === run) endMovie();
      };
  if (rolling && clip === "finale") {
    film.onclick = null;
    film.onended = () => {
      if (active === run) holdFinale(run);
    };
  }
  // Keep the previous still visible while the player loads its first frame.
  film.dataset.waitingFrame = "";
  film.onplaying = run.syncScore;
  if (clip === "encore" && !score && !entrySound) chime(clip);
  film.hidden = false;
  film.defaultPlaybackRate = film.playbackRate = score?.rate ?? 1;
  film.src = asset("assets/" + clip + ".mp4");
  const play = scoreMovie(clip, score?.original ?? true);
  run.stopFollowing = followFilm(film, clip, play);
  watchTimeout(run, clip === "finale" ? 21000 : track || score ? 14500 : 8000);
  if (!stageMusic) return playVisibleFilm(run);

  // Decode the stage or DRIVE song alongside its short preview.
  // Start both from zero. A late decode cannot
  // wake up a skipped clip, or join a preview that fell back to silence.
  film.setAttribute("aria-busy", "true");
  const begin = (ready: boolean) => {
    if (active !== run || run.stageTimer === undefined) return;
    clearStageWait(run);
    if (!ready) track = null;
    if (run.phase === "playing") playVisibleFilm(run);
  };
  run.stageTimer = setTimeout(() => begin(false), 6000);
  stageMusic.then(
    () => begin(true),
    () => begin(false),
  );
}
