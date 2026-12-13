import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { judgeFrame, type JudgeFrame } from "./judge-frame.ts";
import { symbolSource } from "./symbols.ts";
import stage from "./judge-stage.svg?raw";
import "./styles/judge.css";

const layer = document.createElement("div");
layer.id = "judgeView";
layer.hidden = true;
layer.innerHTML = `
  ${stage}
  <div class="judge-sweep" aria-hidden="true"></div>
  <div class="judge-score" role="status" aria-atomic="true">
    <span class="judge-badge"></span>
    <div class="judge-sevens"></div>
    <b class="judge-title"></b>
    <span class="judge-medals"><strong class="judge-value"></strong><small>枚</small></span>
    <span class="judge-add"></span>
    <div class="judge-hits"><i></i><i></i><i></i><i></i></div>
    <span class="judge-cue"></span>
  </div>
  <button id="amountPush" type="button" hidden>PUSH<small>連打・長押し</small></button>`;
element(".lcd").append(layer);
const badge = element(".judge-badge", layer);
const title = element(".judge-title", layer);
const cue = element(".judge-cue", layer);
const sevens = element(".judge-sevens", layer);
const medals = element(".judge-medals", layer);
const value = element(".judge-value", layer);
const addition = element(".judge-add", layer);
const hits = element(".judge-hits", layer);
const push = element("#amountPush", layer);

function drawSevens(frame: JudgeFrame) {
  sevens.replaceChildren();
  sevens.hidden = frame.step !== "seven";
  if (sevens.hidden) return;
  const blue = frame.kind === "blue";
  for (let n = 0; n < (frame.kind === "double" ? 2 : 1); n++) {
    const icon = new Image();
    icon.src = symbolSource(blue ? 3 : 0);
    icon.alt = blue ? "青7" : "赤7";
    sevens.append(icon);
  }
}

function drawSteps({ stops, hits: gains }: JudgeFrame) {
  hits.hidden = stops == null && !gains;
  hits.setAttribute("aria-hidden", String(!gains));
  [...hits.children].forEach((lamp, index) => {
    const gain = gains?.[index];
    lamp.textContent = gain ? "＋" + gain : "";
    lamp.classList.toggle("lit", gain != null || index < (stops ?? 0));
    lamp.classList.toggle(
      "latest",
      index === (gains?.length ?? stops ?? 0) - 1,
    );
  });
}

let previous = "";
export function showJudge(s: GameState, turning: boolean) {
  const landed = !!document.querySelector('.frame[data-reveal="seven"]');
  const frame = judgeFrame(s, turning, landed);
  const key = frame ? JSON.stringify(frame) : "";
  if (key === previous) return !!frame;
  previous = key;
  layer.hidden = !frame;
  const { step, kind, stops } = frame ?? {};
  if (kind) layer.dataset.kind = kind;
  else delete layer.dataset.kind;
  if (stops != null) layer.dataset.stops = String(stops);
  else delete layer.dataset.stops;
  push.hidden = step !== "amount" || kind !== "double";
  if (!frame) {
    delete layer.dataset.step;
    sevens.replaceChildren();
    return false;
  }
  layer.dataset.step = frame.step;
  title.dataset.face = title.textContent = frame.title;
  badge.hidden = frame.stops == null;
  badge.textContent = badge.hidden
    ? ""
    : step === "live"
      ? "1G勝負"
      : "運命の一音";
  cue.textContent = push.hidden ? frame.cue : "";
  cue.hidden = !push.hidden;
  medals.hidden = frame.value == null;
  value.textContent = frame.value?.toLocaleString("ja-JP") ?? "";
  addition.textContent = frame.last ? "＋" + frame.last : "";
  drawSevens(frame);
  drawSteps(frame);
  return true;
}
