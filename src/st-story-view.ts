import { $, element } from "./dom.ts";
import { prepareStill, releaseStill } from "./st-art.ts";
import { showVictory } from "./st-victory.ts";
import { directStory } from "./st-cut.ts";
import { storyZoom } from "./st-shot.ts";
import type { GameState } from "./engine/types.ts";
import {
  stories,
  storyFrame,
  storyTitle,
  type StoryFrame,
} from "./st-story.ts";
import "./styles/st-story.css";

const layer = document.createElement("div");
layer.id = "stStory";
layer.hidden = true;
layer.setAttribute("role", "status");
layer.setAttribute("aria-atomic", "true");
layer.innerHTML = `
  <img alt=""><i class="st-light" aria-hidden="true"></i>
  <b></b>
  <div class="st-v"></div>
  <div class="st-win"></div>
  <i class="st-rim" aria-hidden="true"><i></i><i></i><i></i><i></i><span></span></i>`;
const picture = layer.querySelector("img")!;
picture.onload = () => picture.classList.add("ready");
const victory = element(".st-v", layer);
const outcome = element(".st-win", layer);
const heading = element("b", layer);
const screen = element(".lcd");
const mirror = element(".st-rim > span", layer);
screen.append(layer);

let key = "";
function showFrame(frame: StoryFrame, fresh: boolean) {
  const { story, step, guaranteed, level } = frame;
  if (level) screen.dataset.stLevel = String(level);
  else delete screen.dataset.stLevel;
  layer.style.setProperty("--st-push", String(storyZoom(frame)));
  if (step === "win" || step === "miss") releaseStill();
  else
    prepareStill(
      picture,
      story,
      step === "final" || step === "suspense",
      fresh,
    );
  layer.dataset.story = story;
  layer.dataset.step = String(step);
  layer.toggleAttribute("data-v", !!guaranteed);
  heading.textContent = storyTitle(frame);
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

// A glint and a camera move are tied to a new lever, never to mounting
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
  if (s.spin?.stopped.length !== 0 || next.level <= prior) return;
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
  directStory(layer, s, next, aligning, auto);
  showVictory(victory, s, next?.step === "v", aligning);
  if (!next) {
    if (key) releaseStill();
    if (s.hold?.story) prepareStill(picture, s.hold.story);
    if (!key) return;
    delete screen.dataset.stLevel;
    layer.hidden = true;
    delete layer.dataset.step;
    delete layer.dataset.story;
    delete layer.dataset.v;
    settleStoryWin();
    outcome.replaceChildren();
    heading.replaceChildren();
    key = "";
    return;
  }
  const nextKey = [next.story, next.step, next.guaranteed, next.level].join(
    "-",
  );
  if (key === nextKey) return;
  key = nextKey;
  showFrame(
    next,
    local &&
      next.step === "final" &&
      s.spin?.stopped.length === 0 &&
      !document.hidden &&
      !$("panel").open &&
      !layer.closest("[data-calm]"),
  );
}
