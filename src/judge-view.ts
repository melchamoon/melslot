import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { showJudgeArt } from "./judge-art.ts";
import { judgeFrame, sameJudgeFrame, type JudgeFrame } from "./judge-frame.ts";
import { judgeBeat } from "./judge-beat.ts";
import { judgeShots, prepareShots } from "./judge-shots.ts";
import { announcesJudge } from "./engine/live-judge.ts";
import { prepareMontage } from "./blue-montage.ts";
import { symbolSource } from "./symbols.ts";
import stage from "./judge-stage.svg?raw";
import poster from "./judge-poster.svg?raw";
import brush from "./judge-brush.svg?raw";
import "./styles/judge.css";

const layer = document.createElement("div");
layer.id = "judgeView";
layer.hidden = true;
layer.innerHTML = `
  ${stage}
  <div class="judge-halo" aria-hidden="true"></div>
  <div class="judge-sweep" aria-hidden="true"></div>
  <div class="judge-shots" aria-hidden="true" hidden></div>
  ${poster}
  <div class="judge-flash" aria-hidden="true"></div>
  <div class="judge-lights" aria-hidden="true"><span class="beam"></span><span class="beam"></span><span class="beam"></span></div>
  <div class="judge-score" role="status" aria-atomic="true">
    <span class="judge-badge"></span>
    <div class="judge-sevens"></div>
    ${brush}
    <b class="judge-title"></b>
    <span class="judge-call" hidden><b>レバーを叩け！</b></span>
  </div>`;
element(".lcd").append(layer);
const shots = element(".judge-shots", layer);
const badge = element(".judge-badge", layer);
const title = element(".judge-title", layer);
const sevens = element(".judge-sevens", layer);
const call = element(".judge-call", layer);

// The three outcomes under the call, drawn with the reel symbols:
// 赤7, 赤7 twice for the double, and 青7, joined by "or".
function buildOdds() {
  const odds = document.createElement("span");
  odds.className = "judge-call-odds";
  odds.setAttribute("role", "img");
  odds.setAttribute("aria-label", "赤7、赤7ダブル、青7のどれか");
  for (const [n, [id, count]] of [
    [0, 1],
    [0, 2],
    [3, 1],
  ].entries()) {
    if (n) {
      const or = document.createElement("small");
      or.textContent = "or";
      odds.append(or);
    }
    const group = document.createElement("span");
    for (let i = 0; i < count; i++) {
      const icon = new Image();
      icon.src = symbolSource(id);
      icon.alt = "";
      group.append(icon);
    }
    odds.append(group);
  }
  return odds;
}

call.append(buildOdds());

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

const panel = $("panel");
let previous: { game: GameState; frame: JudgeFrame | undefined } | undefined;
/** The sevens stay under the SKY stage until it has opened. */
let leaving: ReturnType<typeof setTimeout> | undefined;
const underSky = 340;

export function showJudge(s: GameState, turning: boolean, landed: boolean) {
  if (announcesJudge(s)) prepareShots();
  const frame = judgeFrame(s, turning, landed);
  const prior = previous?.frame;
  const local = previous?.game === s;
  const fresh =
    local &&
    !document.hidden &&
    !panel.open &&
    !layer.closest("[data-calm], [inert]");
  if (!fresh) layer.removeAttribute("data-motion");
  if (local && sameJudgeFrame(frame, prior)) return !!frame;
  previous = { game: s, frame };
  clearTimeout(leaving);
  if (!frame && fresh && prior?.step === "seven" && s.amount) {
    leaving = setTimeout(draw, underSky);
    return false;
  }
  draw(frame, fresh);
  return !!frame;
}

function draw(frame?: JudgeFrame, fresh = false) {
  layer.toggleAttribute("data-motion", !!frame && fresh);
  layer.hidden = !frame;
  judgeShots(shots, frame);
  showJudgeArt(layer, frame, fresh);
  if (frame) layer.dataset.step = frame.step;
  else delete layer.dataset.step;
  const beat = judgeBeat(frame);
  if (beat) layer.dataset.cut = beat.cut;
  else delete layer.dataset.cut;
  if (frame?.kind) layer.dataset.kind = frame.kind;
  else delete layer.dataset.kind;
  call.hidden = beat?.cut !== "call";
  if (!frame) {
    sevens.replaceChildren();
    return;
  }
  if (frame.step === "ready") prepareMontage();
  title.dataset.face = frame.title;
  if (beat?.cut === "call") {
    const [live, judge] = frame.title.split(" ");
    const first = document.createElement("span");
    first.textContent = live;
    title.replaceChildren(first, " " + judge);
  } else title.textContent = frame.title;
  badge.hidden = !beat?.badge;
  badge.textContent = beat?.badge ?? "";
  drawSevens(frame);
}
