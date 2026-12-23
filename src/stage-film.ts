import { backgroundLoop, releaseVideo } from "./background-video.ts";
import "./styles/normal-camera.css";
import "./styles/normal-atmosphere.css";
import { showAtmosphere } from "./normal-atmosphere.ts";
import { showOuting } from "./outing-view.ts";
import { outingLever } from "./daily-stage.ts";
import "./styles/stage-camera.css";
import { $, element } from "./dom.ts";
import { lastFrame } from "./scene-still.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import { beat } from "./audio.ts";
import { performanceRate } from "./bonus-track.ts";
import { currentLegend } from "./engine/legend.ts";
import { gameZone } from "./engine/zone.ts";
import { showRushScenes } from "./encore-scenes.ts";
import { showPrologue } from "./prologue-scenes.ts";
import { showSessionStage } from "./session-stage.ts";
const deck = $("backdrop");
const cabinet = element("main");
const lcd = element(".lcd");

const parkLoop = backgroundLoop("parkLoop", "assets/night-park-loop.mp4");

// Match the still to the live camera even while a menu or a
// pending media request prevents playback. The prologue keeps its AT stage.
function camera(s: GameState, busy: boolean) {
  if (gameZone(s) !== "bonus") {
    delete lcd.dataset.performance;
    return undefined;
  }
  const left = s.scene?.left ?? s.left;
  // DRIVE and its payout share a ledger and a duet camera. Only the
  // displayed mode changes on the lever that starts DUAL BONUS.
  const angle =
    left < 45 || s.bonusType === "double" || currentLegend(s) ? "duo" : s.track;
  lcd.dataset.performance = angle;
  if (busy || s.mode !== "bonus" || left <= 0) return undefined;
  return angle;
}

// Eight beats, rendered at 120 BPM. Align the notes with the current
// soundtrack on entry and correct long-term drift at most once a second.
let view: string | null | undefined,
  film: HTMLVideoElement | null,
  solo: HTMLCanvasElement | undefined,
  timer: ReturnType<typeof setInterval> | null,
  lastState: GameState;
const seconds = (s: GameState) => (((beat(s).phase % 8) + 8) % 8) * 0.5;
function align() {
  if (!film || film.readyState < 2 || film.seeking || film.paused) return;
  const target = seconds(lastState);
  const error = ((target - film.currentTime + 6) % 4) - 2;
  const seek = Math.abs(error) > 0.145;
  // Setting currentTime can discard the decoder's surface immediately.
  // Keep one solo frame on entry and refresh it only before a real seek.
  if (view !== "duo" && (!solo || seek)) solo = lastFrame(film) ?? solo;
  if (seek) film.currentTime = target;
}
function holdCamera() {
  if (!film || !view) return undefined;
  if (film.classList.contains("ready") && !film.seeking) {
    const frame = lastFrame(film);
    if (frame) return frame;
  }
  if (solo) return solo;
  // A fast stop may precede the first playable frame. Keep the very same
  // poster the player saw underneath the pending solo, including offline.
  const poster = new Image();
  poster.alt = "";
  poster.src = asset("assets/stage-" + view + ".webp");
  return poster;
}
function clear() {
  deck.querySelector(".stage-still")?.remove();
  solo = undefined;
  if (timer !== null) clearInterval(timer);
  if (film) releaseVideo(film);
  view = film = null;
}

// Pause the existing pan under a movie or menu. Recreating the animation
// on every reel stop would visibly jump back to its first frame.
function frameStill(s: GameState, busy: boolean, prologue: boolean) {
  const zone = gameZone(s);
  const pause = busy || document.hidden || cabinet.hasAttribute("data-calm");
  const state = pause ? "paused" : "running";
  if (zone === "normal") {
    if (deck.dataset.camera !== state) deck.dataset.camera = state;
  } else delete deck.dataset.camera;
  // The pair chats in the park under a locked camera.
  parkLoop(
    zone === "normal" && cabinet.dataset.location === "night-park",
    pause,
  );
  // Fast play pauses the camera but still finishes a dissolve.
  deck.toggleAttribute("data-held", document.hidden || $("panel").open);
  showOuting(
    zone === "normal" && cabinet.dataset.location === s.daily.place
      ? s.daily.place
      : undefined,
    cabinet.hasAttribute("data-scenery"),
    s.daily.outing?.art,
    s.games + "/" + (s.spin ? s.spin.stopped.length : "idle"),
    outingLever(s),
  );
  showAtmosphere(
    deck,
    deck.dataset.camera &&
      !cabinet.hasAttribute("data-calm") &&
      (!cabinet.dataset.outing || deck.hasAttribute("data-original"))
      ? cabinet.dataset.location
      : undefined,
  );
  // Both CZs pan the art and its accents together. The encore moves its
  // individual cuts and stories instead, and the bonus has its own camera.
  // The finale's wide loop is a locked camera, without the stage drift.
  const stage =
    (zone === "at" && !prologue && s.mode !== "finale") ||
    zone === "chance" ||
    zone === "cz";
  if (stage) {
    if (lcd.dataset.stagePan !== state) lcd.dataset.stagePan = state;
  } else delete lcd.dataset.stagePan;
}

export function stageFilm(s: GameState, busy: boolean) {
  lastState = s;
  const prologue = s.mode === "bonus" && s.bonusType === "opening";
  frameStill(s, busy, prologue);
  showPrologue(prologue, busy || !!s.scene || document.hidden);
  showRushScenes(s, busy || document.hidden);
  showSessionStage(s);

  const next = camera(s, busy || document.hidden);
  if (!next) {
    if (view) clear();
    return;
  }
  const rate = performanceRate(beat(s).ms);
  if (next === view) {
    if (film && film.playbackRate !== rate) film.playbackRate = rate;
    return;
  }
  // Hold the last decoded frame of a solo while the duet buffers. Release
  // its decoder now, then dissolve into the new angle once it is playing.
  const still = holdCamera();
  clear();
  if (still) {
    still.className = "stage-still";
    still.setAttribute("aria-hidden", "true");
    deck.append(still);
  }
  view = next;
  const video = document.createElement("video");
  film = video;
  video.defaultMuted = true;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.defaultPlaybackRate = video.playbackRate = rate;
  video.setAttribute("aria-hidden", "true");
  video.className = "stageFilm";
  video.dataset.angle = next;
  if (still)
    video.addEventListener("transitionend", () => still.remove(), {
      once: true,
    });
  video.onplaying = () => {
    if (film !== video) return;
    // WebKit may reset muted as playback starts at the score’s non-unit rate.
    video.muted = true;
    video.classList.add("ready");
    if (timer === null) {
      align();
      timer = setInterval(align, 1200);
    }
  };
  function fallback() {
    if (film !== video) return;
    clear();
    // Avoid retrying a broken movie on every reel stop.
    view = next;
  }
  video.onerror = fallback;
  deck.append(video);
  timer = null;
  video.src = asset("assets/stage-" + next + ".mp4");
  video.play().catch(fallback);
}
