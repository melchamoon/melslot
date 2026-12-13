import { element } from "./dom.ts";
import { asset } from "./files.ts";
import type { GameState, HoldStory } from "./engine/types.ts";
import { playingResult } from "./verdict-still.ts";
import { stories, storyTurn } from "./st-story.ts";
import "./styles/st-story.css";

type Step = "v" | "final" | "suspense" | "win" | "miss" | number;
interface Frame {
  story: HoldStory;
  step: Step;
  guaranteed?: true;
  beat?: number;
}

function frame(s: GameState, aligning: boolean): Frame | undefined {
  if (s.bonusResult) return undefined;
  const verdict = playingResult(s);
  if (verdict && !aligning) {
    if (!verdict.story) return undefined;
    return { story: verdict.story, step: verdict.won ? "win" : "miss" };
  }
  const prior = s.scene;
  if ((s.verdict || aligning) && prior?.story)
    return {
      story: prior.story,
      step: "suspense",
      guaranteed: prior.guaranteed,
      beat: prior.storyLevel ?? 1,
    };
  if (verdict?.story)
    return {
      story: verdict.story,
      step: "suspense",
      guaranteed: verdict.guaranteed,
      beat: 1,
    };
  const turn = storyTurn(s);
  if (!turn) return undefined;
  if (!turn.beat || aligning) {
    if (turn.guaranteed) return { ...turn, beat: 0, step: "v" };
    return undefined;
  }
  return { ...turn, step: turn.final ? "final" : turn.beat };
}

const layer = document.createElement("div");
layer.id = "stStory";
layer.hidden = true;
layer.setAttribute("role", "status");
layer.setAttribute("aria-atomic", "true");
layer.innerHTML = `
  <img alt=""><i class="st-light" aria-hidden="true"></i>
  <span class="st-call">STチャンス</span><b></b><span class="st-rate"></span>
  <div class="st-progress">
    <strong></strong>
    <span class="st-steps" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <span class="st-task"></span>
  </div>
  <div class="st-v"></div>
  <div class="st-win"></div>`;
const picture = element("img", layer);
picture.onload = () => picture.classList.add("ready");
const victory = element(".st-v", layer);
const outcome = element(".st-win", layer);
const progress = element(".st-progress", layer);
const stars = [...layer.querySelectorAll(".st-steps i")];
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
function showFrame({ story, step, guaranteed, beat = 0 }: Frame) {
  const script = stories[story];
  const draw = step === "final" || step === "suspense";
  const level = step === "final" ? beat - 1 : beat;
  if (level) screen.dataset.stLevel = String(level);
  else delete screen.dataset.stLevel;
  prepare(story);
  layer.dataset.story = story;
  layer.dataset.step = String(step);
  layer.toggleAttribute("data-v", !!guaranteed);
  element("b", layer).textContent = script.title;
  element(".st-rate", layer).textContent = guaranteed
    ? "V確定"
    : "期待度 " + script.rank;
  victory.innerHTML = step === "v" ? "<strong>V</strong>確定" : "";
  outcome.textContent = step === "win" ? "成功　" + script.win : "";
  const label = draw ? "決着" : guaranteed ? "アンコール" : "チャンスアップ";
  progress.dataset.level = String(level);
  element("strong", progress).textContent = label;
  stars.forEach((star, index) => star.classList.toggle("lit", index < level));
  element(".st-task", progress).textContent = script.task;
  progress.setAttribute(
    "aria-label",
    label + (level || "") + "　" + script.task,
  );
  layer.hidden = false;
}

export function showStory(s: GameState, aligning: boolean) {
  if (s.hold?.story) prepare(s.hold.story);
  const next = frame(s, aligning);
  if (!next) {
    if (!key) return;
    delete screen.dataset.stLevel;
    layer.hidden = true;
    delete layer.dataset.step;
    delete layer.dataset.story;
    delete layer.dataset.v;
    victory.replaceChildren();
    outcome.replaceChildren();
    element(".st-rate", layer).replaceChildren();
    key = "";
    return;
  }
  const nextKey = [next.story, next.step, next.guaranteed, next.beat].join("-");
  if (key === nextKey) return;
  key = nextKey;
  showFrame(next);
}
