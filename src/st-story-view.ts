import { element } from "./dom.ts";
import { asset } from "./files.ts";
import { showVictory } from "./st-victory.ts";
import { directStory } from "./st-cut.ts";
import type { GameState, HoldStory } from "./engine/types.ts";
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
  <div class="st-win"></div>`;
const picture = element("img", layer);
picture.onload = () => picture.classList.add("ready");
const victory = element(".st-v", layer);
const outcome = element(".st-win", layer);
const heading = element("b", layer);
const screen = element(".lcd");
screen.append(layer);

// Decode the still under the incoming reel reversal. Until it is ready,
// the live stage behind the story remains visible.
function prepare(story: HoldStory) {
  const source = asset("assets/st-" + story + ".jpg");
  if (picture.getAttribute("src") === source) return;
  picture.classList.remove("ready");
  picture.setAttribute("src", source);
}

let key = "";
function showFrame(frame: StoryFrame) {
  const { story, step, guaranteed, level } = frame;
  if (level) screen.dataset.stLevel = String(level);
  else delete screen.dataset.stLevel;
  prepare(story);
  layer.dataset.story = story;
  layer.dataset.step = String(step);
  layer.toggleAttribute("data-v", !!guaranteed);
  heading.textContent = storyTitle(frame);
  outcome.textContent = step === "win" ? "成功　" + stories[story].win : "";
  layer.hidden = false;
}

export function showStory(s: GameState, aligning: boolean) {
  const next = storyFrame(s, aligning);
  directStory(layer, s, next, aligning);
  showVictory(victory, s, next?.step === "v", aligning);
  if (!next) {
    if (s.hold?.story) prepare(s.hold.story);
    if (!key) return;
    delete screen.dataset.stLevel;
    layer.hidden = true;
    delete layer.dataset.step;
    delete layer.dataset.story;
    delete layer.dataset.v;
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
  showFrame(next);
}
