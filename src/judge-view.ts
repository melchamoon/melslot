import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { showJudgeArt } from "./judge-art.ts";
import { judgeFrame, type JudgeFrame } from "./judge-frame.ts";
import { blueBeat, judgeBeat, judgeLamp } from "./judge-beat.ts";
import { judgeShots } from "./judge-shots.ts";
import { symbolSource } from "./symbols.ts";
import stage from "./judge-stage.svg?raw";
import "./styles/judge.css";

const layer = document.createElement("div");
layer.id = "judgeView";
layer.hidden = true;
layer.innerHTML = `
  ${stage}
  <div class="judge-sweep" aria-hidden="true"></div>
  <div class="judge-shots" aria-hidden="true" hidden></div>
  <div class="judge-lights" aria-hidden="true"><span></span><span></span><span></span></div>
  <div class="judge-score" role="status" aria-atomic="true">
    <span class="judge-badge"></span>
    <div class="judge-sevens"></div>
    <b class="judge-title"></b>
    <span class="judge-medals">
      <em><span>合</span><span>計</span></em><strong class="judge-value"></strong><small>枚</small>
    </span>
    <span class="judge-add"></span>
    <div class="judge-hits"><i></i><i></i><i></i><i></i></div>
    <span class="judge-cue"></span>
  </div>`;
element(".lcd").append(layer);
const shots = element(".judge-shots", layer);
const badge = element(".judge-badge", layer);
const title = element(".judge-title", layer);
const cue = element(".judge-cue", layer);
const sevens = element(".judge-sevens", layer);
const medals = element(".judge-medals", layer);
const value = element(".judge-value", layer);
const addition = element(".judge-add", layer);
const hits = element(".judge-hits", layer);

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

function numerals(target: HTMLElement, text: string) {
  if (!text) return target.replaceChildren();
  const face = document.createElement("span");
  face.dataset.face = face.textContent = text;
  if (target === addition) face.append(document.createElement("i"));
  target.replaceChildren(face);
}

function drawBlue(frame?: JudgeFrame) {
  const beat = blueBeat(frame);
  if (beat) {
    layer.dataset.accent = beat.accent;
    layer.dataset.beat = String(beat.count);
  } else {
    delete layer.dataset.accent;
    delete layer.dataset.beat;
  }
  const total = frame?.value?.toLocaleString("ja-JP") ?? "";
  medals.hidden = !total;
  addition.hidden = !beat;
  addition.setAttribute("aria-hidden", String(!!frame?.hits));
  medals.style.setProperty("--digits", String(Math.max(3, total.length)));
  numerals(value, total);
  numerals(addition, beat ? "＋" + beat.amount : "");
}

let previous = "";
let game: GameState | undefined;
let previousOrder: number[] = [];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export function showJudge(s: GameState, turning: boolean) {
  const landed = !!document.querySelector('.frame[data-reveal="seven"]');
  const frame = judgeFrame(s, turning, landed);
  const key = frame ? JSON.stringify(frame) : "";
  const local = game === s;
  const fresh =
    local &&
    !document.hidden &&
    !reduced.matches &&
    !layer.closest("[data-calm]");
  game = s;
  if (!fresh) layer.removeAttribute("data-motion");
  if (local && key === previous) return !!frame;
  layer.toggleAttribute("data-motion", !!frame && fresh);
  previous = key;
  layer.hidden = !frame;
  judgeShots(shots, frame);
  showJudgeArt(layer, frame);
  drawBlue(frame);
  const order = s.spin?.stopped ?? [];
  const lamp = judgeLamp(frame, order, local ? previousOrder : []);
  previousOrder = frame ? [...order] : [];
  if (lamp) layer.dataset.lamp = lamp;
  else delete layer.dataset.lamp;
  const beat = judgeBeat(frame, order);
  if (beat) layer.dataset.cut = beat.cut;
  else delete layer.dataset.cut;
  const { kind, stops } = frame ?? {};
  if (kind) layer.dataset.kind = kind;
  else delete layer.dataset.kind;
  if (stops != null) layer.dataset.stops = String(stops);
  else delete layer.dataset.stops;
  if (!frame) {
    delete layer.dataset.step;
    sevens.replaceChildren();
    return false;
  }
  layer.dataset.step = frame.step;
  title.dataset.face = title.textContent = frame.title;
  badge.hidden = !beat?.badge;
  badge.textContent = beat?.badge ?? "";
  cue.hidden = !frame.cue;
  cue.textContent = frame.cue;
  drawSevens(frame);
  drawSteps(frame);
  return true;
}
