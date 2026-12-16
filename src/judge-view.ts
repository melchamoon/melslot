import { awardGames } from "./award-games.ts";
import { $, element } from "./dom.ts";
import { blueCounter, skyIntroMs, travelMs } from "./blue-collect.ts";
import { blueGuarantee } from "./engine/bonus-amount.ts";
import type { GameState } from "./engine/types.ts";
import { clearJudgeArtFade, showJudgeArt } from "./judge-art.ts";
import { judgeFrame, type JudgeFrame } from "./judge-frame.ts";
import { judgeBeat, judgeLamp } from "./judge-beat.ts";
import { judgeShots } from "./judge-shots.ts";
import { prepareMontage } from "./blue-montage.ts";
import { symbolSource } from "./symbols.ts";
import { driveFigure, prepareDriveNumerals } from "./drive-score.ts";
import { prepareSkyArt } from "./sky-art.ts";
import { aimSkyNumber, sizeAward } from "./sky-number.ts";
import stage from "./judge-stage.svg?raw";
import "./styles/gold-letters.css";
import "./styles/judge.css";

const layer = document.createElement("div");
layer.id = "judgeView";
layer.hidden = true;
layer.innerHTML = `
  ${stage}
  <div class="sky-background" aria-hidden="true"></div>
  <div class="judge-halo" aria-hidden="true"></div>
  <div class="judge-sweep" aria-hidden="true"></div>
  <div class="judge-shots" aria-hidden="true" hidden></div>
  <div class="judge-flash" aria-hidden="true"></div>
  <div class="judge-lights" aria-hidden="true"><span></span><span></span><span></span></div>
  <div class="judge-score" role="status" aria-atomic="true">
    <span class="judge-badge"></span>
    <div class="judge-sevens"></div>
    <b class="judge-title"></b>
    <div class="drive-title" hidden>SKY BONUS<strong>TOTAL</strong></div>
    <span class="judge-medals" role="img">
      <em>TOTAL</em><span class="judge-value"></span>
    </span>
    <span class="judge-add" aria-hidden="true"></span>
    <span class="judge-call" hidden></span>
  </div>`;
element(".lcd").append(layer);
const shots = element(".judge-shots", layer);
const badge = element(".judge-badge", layer);
const title = element(".judge-title", layer);
const resultTitle = element(".drive-title", layer);
const showGames = awardGames(title, false);
const sevens = element(".judge-sevens", layer);
const score = element(".judge-score", layer);
const medals = element(".judge-medals", layer);
const value = element(".judge-value", layer);
const addition = element(".judge-add", layer);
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

// The third stop slams the call for the lever in gold. Rays and a fixed
// ring of sparks sit behind it, so no draw RNG is consumed.
function buildCall() {
  const burst = document.createElement("i");
  burst.className = "judge-call-burst";
  burst.setAttribute("aria-hidden", "true");
  for (const name of ["judge-call-shade", "judge-call-rays"]) {
    const part = document.createElement("i");
    part.className = name;
    burst.append(part);
  }
  const sparks = document.createElement("i");
  sparks.className = "judge-call-sparks";
  for (let i = 0; i < 18; i++) {
    const spark = document.createElement("i");
    const angle = (i / 18) * Math.PI * 2 + 0.2;
    const reach = 34 + ((i * 7) % 5) * 6;
    spark.style.setProperty("--x", Math.cos(angle) * reach + "cqw");
    spark.style.setProperty("--y", Math.sin(angle) * reach * 0.45 + "cqw");
    spark.style.animationDelay = 230 + (i % 3) * 30 + "ms";
    sparks.append(spark);
  }
  burst.append(sparks);
  const words = document.createElement("b");
  words.className = "gold-letters";
  words.dataset.text = words.textContent = "レバーを叩け！";
  call.replaceChildren(burst, words, buildOdds());
}
buildCall();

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

function numeralFace(text: string) {
  const face = document.createElement("span");
  face.dataset.face = face.textContent = text;
  return face;
}

const panel = $("panel");
addition.style.setProperty("--travel", travelMs + "ms");
layer.style.setProperty("--sky-intro", skyIntroMs + "ms");

let gainKey = "";
const counter = blueCounter(({ total, gain, phase }) => {
  const flying = phase === "flight";
  const intro = phase === "intro";
  const revealed = phase === "reveal";
  const sky = layer.hasAttribute("data-sky");
  const result = layer.dataset.step === "result";
  const text =
    total == null ? "" : result ? String(total) : total.toLocaleString("ja-JP");
  if (sky && flying) aimSkyNumber(addition, value.firstElementChild ?? value);
  if (sky && gain) layer.dataset.skyAward = phase;
  else delete layer.dataset.skyAward;
  medals.hidden = total == null;
  medals.toggleAttribute("data-credited", phase === "arrival");
  medals.style.setProperty("--digits", String(Math.max(3, text.length)));
  const showsPrism = value.firstElementChild?.matches(".drive-figure") ?? false;
  if (value.textContent !== text || showsPrism !== result) {
    if (result && text) {
      sizeAward(value, text.length);
      value.replaceChildren(driveFigure(text));
    } else value.replaceChildren(numeralFace(text));
  }
  addition.hidden = !gain;
  const gainText = gain ? "＋" + gain : "";
  if (gainText !== gainKey || intro) {
    gainKey = gainText;
    if (gain) {
      sizeAward(addition, String(gain).length);
      addition.replaceChildren(driveFigure(gainText));
    } else addition.replaceChildren();
  }
  score.setAttribute("aria-busy", String(flying || intro));
  if (total != null) {
    const award = revealed ? gain + "枚上乗せ、" : "";
    medals.setAttribute(
      "aria-label",
      award + "TOTAL " + total + (result ? "" : "枚"),
    );
  } else medals.removeAttribute("aria-label");
});

function drawBlue(
  frame: JudgeFrame | undefined,
  local: boolean,
  fresh: boolean,
) {
  const sky = frame?.sky;
  if (sky) layer.dataset.sky = sky;
  else delete layer.dataset.sky;
  if (
    frame?.step === "amount" &&
    sky &&
    frame.stops !== 3 &&
    local &&
    !document.hidden &&
    !panel.open &&
    counter.advanceSky(fresh)
  )
    return;
  const gain = local && !document.hidden && !panel.open ? frame?.gain : 0;
  if (gain)
    layer.dataset.accent =
      gain < 100 ? "light" : gain < 300 ? "bright" : "gold";
  else delete layer.dataset.accent;
  const total = frame?.value;
  if (total != null && gain) counter.showSky(total, gain, fresh);
  else counter.show(total);
}

let previous = "";
let game: GameState | undefined;
let previousOrder: number[] = [];
function settleBlue() {
  clearJudgeArtFade();
  counter.settle();
  // Restoring a media query must not re-run the previous number's glint.
  medals.removeAttribute("data-credited");
  delete layer.dataset.skyAward;
}
document.addEventListener("visibilitychange", settleBlue);
panel.addEventListener("toggle", () => {
  if (panel.open) settleBlue();
});

export function showJudge(s: GameState, turning: boolean) {
  const landed = !!document.querySelector('.frame[data-reveal="seven"]');
  const frame = judgeFrame(s, turning, landed);
  const key = frame ? JSON.stringify(frame) : "";
  const local = game === s;
  const fresh =
    local &&
    !document.hidden &&
    !panel.open &&
    !layer.closest("[data-calm], [inert]");
  game = s;
  if (!fresh) {
    layer.removeAttribute("data-motion");
    if (
      !layer.hasAttribute("data-sky") ||
      !local ||
      document.hidden ||
      panel.open
    )
      settleBlue();
  }
  if (local && key === previous) return !!frame;
  layer.toggleAttribute("data-motion", !!frame && fresh);
  previous = key;
  layer.hidden = !frame;
  judgeShots(shots, frame);
  const fadeToSky =
    fresh &&
    layer.dataset.step === "seven" &&
    frame?.step === "amount" &&
    frame.sky != null &&
    frame.stops === 0;
  showJudgeArt(layer, frame, fadeToSky);
  if (frame?.kind === "blue") {
    prepareDriveNumerals();
    prepareSkyArt(layer);
  }
  showGames(
    frame?.step === "amount" && s.amount
      ? Math.max(0, blueGuarantee - s.amount.games - (s.spin ? 1 : 0))
      : undefined,
    fresh && frame?.stops === 0,
  );
  if (frame) layer.dataset.step = frame.step;
  else delete layer.dataset.step;
  title.hidden = frame?.step === "result";
  resultTitle.hidden = !title.hidden;
  drawBlue(frame, local, fresh);
  const order = s.spin?.stopped ?? [];
  const flash =
    fresh && frame?.sky && order.length === previousOrder.length + 1;
  if (flash && (order.length === 1 || order.length === 2))
    layer.dataset.skyFlash = String(order.length);
  else delete layer.dataset.skyFlash;
  const lamp = judgeLamp(frame, order, local ? previousOrder : []);
  previousOrder = frame ? [...order] : [];
  if (lamp) layer.dataset.lamp = lamp;
  else delete layer.dataset.lamp;
  const beat = judgeBeat(frame);
  if (beat) layer.dataset.cut = beat.cut;
  else delete layer.dataset.cut;
  const { kind, stops } = frame ?? {};
  if (kind) layer.dataset.kind = kind;
  else delete layer.dataset.kind;
  if (stops != null) layer.dataset.stops = String(stops);
  else delete layer.dataset.stops;
  call.hidden = beat?.cut !== "unison";
  if (!frame) {
    sevens.replaceChildren();
    return false;
  }
  if (frame.step === "ready") prepareMontage();
  title.dataset.face = title.textContent = frame.title;
  badge.hidden = !beat?.badge;
  badge.textContent = beat?.badge ?? "";
  drawSevens(frame);
  return true;
}
