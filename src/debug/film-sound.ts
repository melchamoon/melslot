import { drivePreview } from "../drive-preview.ts";
import { bonusTracks, isBonusMusic, performanceRate } from "../bonus-track.ts";
import { flowerAccent } from "../guide-timing.ts";
import { sessionLanding } from "../reveal-timing.ts";
import { songTracks } from "../tracks.ts";
import type { Action } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import type { Film } from "../film-titles.ts";
import type { Music } from "../zone-music.ts";

interface Playback {
  chime: (key: string) => void;
  previewSample: (
    key: "stEntry" | "reveal" | "rise" | "jackpot" | "sirenHigh",
  ) => Action;
  openTrial: () => Action;
  levels: { fx: number };
  setlist: GameState["setlist"];
  cabinetMusic: Music;
}

type MediaClock = EventTarget &
  Pick<
    HTMLVideoElement,
    | "currentTime"
    | "playbackRate"
    | "paused"
    | "seeking"
    | "ended"
    | "hidden"
    | "readyState"
  > & { ownerDocument: EventTarget & Pick<Document, "hidden"> };

// A dropped animation frame must not drop the arrival. The timer only
// wakes the listener: a stalled video cannot trigger a cue by wall time.
function listenForLanding(player: MediaClock, play: Action) {
  const page = player.ownerDocument;
  const control = new AbortController();
  const { signal } = control;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  const remaining = () => sessionLanding - player.currentTime * 1000;
  function stop() {
    clearTimeout(timer);
    control.abort();
  }
  function pause() {
    clearTimeout(timer);
    running = false;
    if (remaining() <= 0) stop();
  }
  function check() {
    clearTimeout(timer);
    if (!running || signal.aborted) return;
    if (
      page.hidden ||
      player.hidden ||
      player.paused ||
      player.seeking ||
      player.ended
    )
      return pause();
    if (player.readyState < 2 || player.playbackRate <= 0) return;
    const left = remaining();
    if (left > 0) {
      timer = setTimeout(check, Math.max(12, left / player.playbackRate));
      return;
    }
    stop();
    if (left > -320) play();
  }
  function begin() {
    // A seek or a resumed tab may already have crossed the landing.
    if (!running && remaining() <= 0) return stop();
    running = true;
    check();
  }
  player.addEventListener("playing", begin, { signal });
  player.addEventListener("timeupdate", check, { signal });
  player.addEventListener("ratechange", check, { signal });
  player.addEventListener("pause", pause, { signal });
  player.addEventListener("seeking", pause, { signal });
  page.addEventListener(
    "visibilitychange",
    () => {
      if (page.hidden) pause();
    },
    { signal },
  );
  return stop;
}

// These are the *events* the short films introduce. They don't place a
// wager, alter a bonus, or select the music of the cabinet underneath.
export function filmScore(clip: Film, audio: Playback) {
  if (clip === "legend") return drivePreview(audio);
  const stop = audio.openTrial();
  const pending: Action[] = [];
  let track: Music | null = null;
  let rate = 1;
  let original = false;
  let watch: ((player: MediaClock) => void) | undefined;
  switch (clip) {
    case "opening":
    case "finale":
      // Keep the authored opening/ending scores and timed effects.
      original = true;
      track = clip === "opening" ? "normal" : "finale";
      break;
    case "drum":
    case "guitar":
    case "duo":
      track = songTracks[clip];
      audio.chime(clip);
      break;
    case "stage-drum":
    case "stage-guitar":
    case "stage-duo":
      // Camera angles are shared by all bonuses. Preview the visible
      // bonus song, or the original recording outside a bonus.
      track = isBonusMusic(audio.cabinetMusic)
        ? audio.cabinetMusic
        : "originalBonus";
      rate = performanceRate(60000 / bonusTracks[track].bpm);
      break;
    case "session":
      track = "session";
      pending.push(audio.previewSample("reveal"));
      watch = (player) => {
        const accent = flowerAccent("session", false);
        if (accent)
          pending.push(
            listenForLanding(player, () => {
              pending.push(audio.previewSample(accent));
            }),
          );
      };
      break;
    case "live":
    case "encore":
      // Both clips finish before the 5.25 s ST hand-off. Like a fresh
      // set, start with the music instead when effects are turned off.
      if (audio.levels.fx) pending.push(audio.previewSample("stEntry"));
      else track = audio.setlist === "auto" ? "live" : audio.setlist;
      break;
    case "bonus":
    case "double":
    case "episode":
    case "blue":
    case "premium":
    case "countdown":
      pending.push(audio.previewSample("jackpot"));
      break;
    default:
      return clip satisfies never;
  }
  return {
    original,
    rate,
    track,
    watch,
    dispose() {
      for (const release of pending.splice(0)) release();
      stop();
    },
  };
}
