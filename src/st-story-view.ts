import { mountRim } from "./st-rim.ts";
import { flashScreen } from "./st-flash.ts";
import { playSample, storyArtShown } from "./audio.ts";
import { $, element } from "./dom.ts";
import {
  prepareStill,
  releaseStill,
  primeStory,
  settleStill,
} from "./st-art.ts";
import { portraitCut, primePortraits } from "./portrait-cut.ts";
import { moveHeading } from "./st-move.ts";
import { showVictory } from "./st-victory.ts";
import type { GameState } from "./engine/types.ts";
import {
  stories,
  storyFrame,
  storyCue,
  storyTitle,
  storyMove,
  type StoryFrame,
} from "./st-story.ts";
import episodeArt from "./st-episode.svg?raw";
import "./styles/st-story.css";

const layer = document.createElement("div");
layer.id = "stStory";
layer.hidden = true;
layer.setAttribute("role", "status");
layer.setAttribute("aria-atomic", "true");
layer.innerHTML = `
  <img alt="">
  <b></b>
  <span class="st-episode-stage">必殺ライブチャレンジ</span>
  <div class="st-episode" hidden>${episodeArt}</div>
  <div class="st-gauge" role="meter" aria-label="必殺ゲージ" aria-valuemin="0" aria-valuemax="24" hidden>
    <span>必殺ゲージ</span>
    <div>${"<i></i>".repeat(24)}</div>
  </div>
  <div class="st-v"></div>
  <div class="st-win"></div>`;
const picture = layer.querySelector("img")!;

// Keep lever flashes independent of the fade from the failure card.
const light = document.createElement("div");
light.className = "st-flash";
light.setAttribute("aria-hidden", "true");
let flash: Animation | undefined;
function stopFlash() {
  flash?.cancel();
  flash = undefined;
}
document.addEventListener("visibilitychange", stopFlash);

const victory = element(".st-v", layer);
const outcome = element(".st-win", layer);
const heading = element("b", layer);
const screen = element(".lcd");
const reflect = mountRim(layer);
screen.append(layer, light);
const moveName = moveHeading(heading);

export function playStoryCut(
  color: "normal" | "red" | "rainbow",
  face: "drum" | "string" | "duo",
) {
  const cut = portraitCut(layer, color, face);
  cut.onanimationend = (event) => {
    if (event.target === cut) cut.remove();
  };
  layer.append(cut);
}

const episode = element(".st-episode", layer);
function settleEpisode() {
  episode.removeAttribute("data-enter");
}
episode.addEventListener("animationstart", (event) => {
  if (
    event.animationName === "episode-line" &&
    episode.hasAttribute("data-enter")
  )
    playSample("episodeHit");
});
document.addEventListener("visibilitychange", settleEpisode);
$("panel").addEventListener("toggle", settleEpisode);

function showEpisode(frame: StoryFrame, fresh: boolean) {
  episode.hidden = frame.step !== 1;
  // Stops preserve the active entrance, including any remaining beats.
  if (episode.hidden || !fresh) settleEpisode();
  else if (frame.stops === 0) episode.setAttribute("data-enter", "");
}

const gauge = element(".st-gauge", layer);
const segments = gauge.querySelectorAll("i");
function showGauge({ charge }: StoryFrame, fresh: boolean) {
  gauge.hidden = charge === undefined;
  const previous = Number(gauge.getAttribute("aria-valuenow"));
  gauge.setAttribute("aria-valuenow", String(charge ?? 0));
  if (charge === undefined) return;
  const animate = fresh && !layer.closest("[data-calm]");
  segments.forEach((segment, i) => {
    const lit = i < charge;
    segment.classList.toggle("lit", lit);
    if (!animate || !lit) {
      for (const animation of segment.getAnimations()) animation.cancel();
    } else if (i >= previous) {
      segment.animate(
        [
          { filter: "brightness(2.6)", scale: "1 1.24" },
          { filter: "brightness(1)", scale: "1" },
        ],
        { duration: 350, delay: (i - previous) * 45 },
      );
    }
  });
}

let key = "";
let titleTimer: number | undefined;
function showFrame(
  s: GameState,
  frame: StoryFrame,
  fresh: boolean,
  flashCut: boolean,
) {
  const { story, step, guaranteed, level } = frame;
  if (level) screen.dataset.stLevel = String(level);
  else delete screen.dataset.stLevel;
  if (frame.move || frame.cut)
    prepareStill(picture, frame, fresh, flashCut, () => storyArtShown(s));
  else {
    releaseStill();
    picture.classList.remove("ready");
  }
  layer.toggleAttribute("data-pursuit", !!frame.pursuit);
  if (frame.move) layer.dataset.move = String(frame.move);
  else delete layer.dataset.move;
  layer.dataset.story = story;
  layer.dataset.step = String(step);
  layer.toggleAttribute("data-v", !!guaranteed);
  outcome.textContent = step === "win" ? stories[story].win : "";
  layer.hidden = false;
  showEpisode(frame, fresh);
  showGauge(frame, fresh);
  const move = storyMove(frame);
  // Reel stops keep the same title, including its pending delay or animation.
  if (
    move &&
    frame.stops &&
    fresh &&
    (titleTimer !== undefined ||
      heading.getAttribute("aria-label") === move.title)
  )
    return;
  clearTimeout(titleTimer);
  titleTimer = undefined;
  if (move && fresh && !frame.stops) {
    moveName.show(undefined, false, "");
    const reveal = () => {
      titleTimer = undefined;
      const animate = !document.hidden && !$("panel").open;
      if (animate) {
        playSample("moveTitle");
        if (frame.pursuit) playSample("overlayResultRainbowA");
      }
      moveName.show(move, animate, storyTitle(frame));
    };
    titleTimer = window.setTimeout(reveal, 480);
  } else moveName.show(move, false, storyTitle(frame));
}

let previous: GameState | undefined;
let sweep: Animation | undefined;
function settleLight() {
  sweep?.cancel();
  sweep = undefined;
}
document.addEventListener("visibilitychange", settleLight);

// The success line rises once with the first frame of its award card.
// A redraw, a restored save or a hidden tab shows the settled line only.
let arrival: Animation | undefined;
export function settleStoryWin() {
  arrival?.cancel();
  arrival = undefined;
}
document.addEventListener("visibilitychange", settleStoryWin);
export function playStoryWin() {
  settleStoryWin();
  if (
    layer.hidden ||
    layer.dataset.step !== "win" ||
    document.hidden ||
    $("panel").open ||
    layer.closest("[data-calm]")
  )
    return;
  arrival = outcome.animate(
    [
      { opacity: 0, translate: "0 2cqw" },
      { opacity: 1, translate: "0 0" },
    ],
    { id: "st-win-entry", duration: 400, easing: "ease-out" },
  );
}

// A glint follows a colour change, never mounting
// the same saved frame or toggling the presentation settings.
function follow(s: GameState, next?: StoryFrame) {
  const live = previous === s;
  previous = s;
  if (!next?.level && !layer.hasAttribute("data-rising")) return;
  if (
    !live ||
    !next?.level ||
    document.hidden ||
    $("panel").open ||
    layer.closest("[data-calm]")
  ) {
    layer.removeAttribute("data-rising");
    settleLight();
    return;
  }
  const prior = Number(screen.dataset.stLevel ?? 0);
  if (next.level <= prior) return;
  layer.toggleAttribute("data-rising", true);
  settleLight();
  sweep = reflect();
  // A move already has its own flash or still-to-still dissolve.
  if (!prior && next.step !== "final")
    layer.animate([{ opacity: 0 }, { opacity: 1 }], {
      id: "st-entry",
      duration: 245,
      easing: "ease-out",
    });
}

export function showStory(s: GameState, aligning: boolean, auto: boolean) {
  const local = previous === s;
  const next = storyFrame(s, aligning);
  const fresh = local && !auto && !document.hidden && !$("panel").open;
  if (!fresh || !next || next.step === "win" || next.step === "miss")
    stopFlash();
  follow(s, aligning ? undefined : next);
  if (s.mode === "rush") {
    primeStory();
    primePortraits();
  }
  if (!next?.stops || next.stops === 3 || !local)
    layer.querySelector(".st-last-cut")?.remove();
  showVictory(victory, s, next?.step === "v", aligning);
  if (!next) {
    clearTimeout(titleTimer);
    titleTimer = undefined;
    if (key) releaseStill();
    picture.classList.remove("ready");
    if (!key) return;
    delete screen.dataset.stLevel;
    layer.hidden = true;
    settleEpisode();
    episode.hidden = true;
    gauge.hidden = true;
    delete layer.dataset.step;
    delete layer.dataset.story;
    delete layer.dataset.v;
    settleStoryWin();
    outcome.replaceChildren();
    moveName.show(undefined, false, "");
    key = "";
    return;
  }
  const nextKey = [
    next.story,
    next.step,
    next.guaranteed,
    next.level,
    next.cut,
    next.stops,
    next.charge,
    next.move,
    next.pursuit,
  ].join("-");
  if (auto || document.hidden || $("panel").open) {
    settleEpisode();
    moveName.finish();
    settleStill();
  }
  if (key === nextKey && local) return;
  key = nextKey;
  let flashCut = false;
  if (fresh && !aligning && next.stops === 0) {
    stopFlash();
    const cue = storyCue(s);
    if (cue) {
      flash = flashScreen(light, cue === "rapidStop" ? "move" : "chance");
      flashCut = cue === "rapidStop";
    }
  }
  showFrame(s, next, fresh, flashCut);
}
