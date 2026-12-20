import { $, element } from "./dom.ts";
import {
  prepareStill,
  releaseStill,
  primeStory,
  settleStill,
} from "./st-art.ts";
import { portraitCut, primePortraits } from "./portrait-cut.ts";
import { moveHeading, primeMoveFont } from "./st-move.ts";
import { showVictory } from "./st-victory.ts";
import type { GameState } from "./engine/types.ts";
import {
  stories,
  storyFrame,
  storyTitle,
  storyMove,
  type StoryFrame,
} from "./st-story.ts";
import "./styles/st-story.css";

const layer = document.createElement("div");
layer.id = "stStory";
layer.hidden = true;
layer.setAttribute("role", "status");
layer.setAttribute("aria-atomic", "true");
layer.innerHTML = `
  <img alt="">
  <b></b>
  <div class="st-v"></div>
  <div class="st-win"></div>
  <i class="st-rim" aria-hidden="true"><i></i><i></i><i></i><i></i><span></span></i>`;
const picture = layer.querySelector("img")!;

const victory = element(".st-v", layer);
const outcome = element(".st-win", layer);
const heading = element("b", layer);
const screen = element(".lcd");
const mirror = element(".st-rim > span", layer);
screen.append(layer);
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

let key = "";
function showFrame(frame: StoryFrame, fresh: boolean) {
  const { story, step, guaranteed, level } = frame;
  if (level) screen.dataset.stLevel = String(level);
  else delete screen.dataset.stLevel;
  if (frame.move || frame.cut) prepareStill(picture, frame, fresh);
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
  moveName.show(storyMove(frame), fresh, storyTitle(frame));
  outcome.textContent = step === "win" ? stories[story].win : "";
  layer.hidden = false;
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
  sweep = mirror.animate(
    [{ backgroundPosition: "150% 0" }, { backgroundPosition: "-50% 0" }],
    {
      id: "st-reflection",
      duration: 880,
      easing: "cubic-bezier(.22,.55,.34,1)",
    },
  );
  if (!prior)
    layer.animate([{ opacity: 0 }, { opacity: 1 }], {
      id: "st-entry",
      duration: 245,
      easing: "ease-out",
    });
}

export function showStory(s: GameState, aligning: boolean, auto: boolean) {
  const local = previous === s;
  const next = storyFrame(s, aligning);
  follow(s, aligning ? undefined : next);
  if (s.mode === "rush") {
    primeStory();
    primeMoveFont();
    primePortraits();
  }
  if (next?.step !== "final") layer.querySelector(".st-last-cut")?.remove();
  showVictory(victory, s, next?.step === "v", aligning);
  if (!next) {
    if (key) releaseStill();
    picture.classList.remove("ready");
    if (!key) return;
    delete screen.dataset.stLevel;
    layer.hidden = true;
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
    next.move,
    next.pursuit,
  ].join("-");
  if (auto || document.hidden || $("panel").open) {
    moveName.finish();
    settleStill();
  }
  if (key === nextKey && local) return;
  key = nextKey;
  showFrame(next, local && !auto && !document.hidden && !$("panel").open);
}
