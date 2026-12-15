import { canPlayBlueResult, playBlueResult } from "./audio.ts";
import { $, element } from "./dom.ts";
import { blueCounter, skyIntroMs, travelMs } from "./blue-collect.ts";
import type { GameState } from "./engine/types.ts";
import { clearJudgeArtFade, showJudgeArt } from "./judge-art.ts";
import { judgeFrame, type JudgeFrame } from "./judge-frame.ts";
import { blueBeat, judgeBeat, judgeLamp } from "./judge-beat.ts";
import { judgeShots } from "./judge-shots.ts";
import { prepareMontage } from "./blue-montage.ts";
import { symbolSource } from "./symbols.ts";
import { awardNumerals, prepareAwardNumerals } from "./award-numerals.ts";
import { prepareSkyArt } from "./sky-art.ts";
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
    <span class="sky-remaining" hidden></span>
    <span class="judge-medals" role="img">
      <em><span>合</span><span>計</span></em><strong class="judge-value"></strong><small>枚</small>
    </span>
    <span class="judge-add" aria-hidden="true"></span>
    <span class="judge-cue"></span>
    <span class="judge-call" hidden></span>
  </div>`;
element(".lcd").append(layer);
const shots = element(".judge-shots", layer);
const badge = element(".judge-badge", layer);
const title = element(".judge-title", layer);
const remaining = element(".sky-remaining", layer);
const remainingValue = document.createElement("strong");
const cue = element(".judge-cue", layer);
const sevens = element(".judge-sevens", layer);
const score = element(".judge-score", layer);
const medals = element(".judge-medals", layer);
const value = element(".judge-value", layer);
const totalLabel = element(".judge-medals em", layer);
const totalLetters = [...totalLabel.children];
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

function numerals(target: HTMLElement, text: string) {
  if (!text) return target.replaceChildren();
  const face = document.createElement("span");
  face.dataset.face = face.textContent = text;
  if (target === addition) face.append(document.createElement("i"));
  target.replaceChildren(face);
}

const panel = $("panel");
addition.style.setProperty("--travel", travelMs + "ms");
layer.style.setProperty("--sky-intro", skyIntroMs + "ms");

function sizeSkyNumber(target: HTMLElement, width: number) {
  target.style.setProperty("--sky-start-size", String(1 / width));
  target.style.setProperty("--sky-pulse-size", String(20 / width));
}

const skySizes = new ResizeObserver((entries) => {
  for (const entry of entries) {
    const width = entry.borderBoxSize[0].inlineSize;
    const phase = layer.dataset.skyAward;
    if (width <= 0) continue;
    if (entry.target === addition && (phase === "intro" || phase === "reveal"))
      sizeSkyNumber(addition, width);
    if (
      entry.target === value &&
      layer.dataset.sky &&
      layer.dataset.step === "result"
    )
      sizeSkyNumber(value, width);
  }
});
skySizes.observe(addition, { box: "border-box" });
skySizes.observe(value, { box: "border-box" });

let gainKey = "";
const counter = blueCounter(({ total, gain, phase }) => {
  const text = total?.toLocaleString("ja-JP") ?? "";
  const flying = phase === "flight";
  const intro = phase === "intro";
  const revealed = phase === "reveal";
  const sky = layer.hasAttribute("data-sky");
  if (sky && flying) {
    const from = layer.getBoundingClientRect();
    const to = value.getBoundingClientRect();
    addition.style.setProperty(
      "--flight-from",
      getComputedStyle(addition).transform,
    );
    addition.style.setProperty(
      "--flight-x",
      to.x + (to.width - from.width) / 2 - from.x + "px",
    );
    addition.style.setProperty(
      "--flight-y",
      to.y + (to.height - from.height) / 2 - from.y + "px",
    );
  }
  if (sky && gain) layer.dataset.skyAward = phase;
  else delete layer.dataset.skyAward;
  medals.hidden = total == null;
  medals.toggleAttribute("data-collecting", flying);
  medals.toggleAttribute("data-credited", phase === "arrival");
  medals.style.setProperty("--digits", String(Math.max(3, text.length)));
  if (value.textContent !== text) numerals(value, text);
  addition.hidden = !gain;
  const gainText = gain ? "＋" + gain : "";
  const key = sky + "/" + gainText;
  if (!sky || key !== gainKey || intro) {
    gainKey = key;
    numerals(addition, gainText);
    const artwork = sky ? awardNumerals(gainText) : undefined;
    addition.toggleAttribute("data-illustrated", !!artwork);
    if (artwork) addition.append(artwork);
    if (intro) sizeSkyNumber(addition, Math.max(1, addition.offsetWidth));
  }
  score.setAttribute("aria-busy", String(flying || intro));
  if (sky && total != null) {
    const award = revealed ? gain + "枚上乗せ、" : "";
    medals.setAttribute("aria-label", award + "TOTAL " + total + "枚");
  }
});

function drawBlue(
  frame: JudgeFrame | undefined,
  local: boolean,
  fresh: boolean,
) {
  const beat = blueBeat(frame);
  const sky = frame?.sky;
  if (sky) layer.dataset.sky = sky;
  else delete layer.dataset.sky;
  const label = sky ? "TOTAL" : "合計";
  if (totalLabel.textContent !== label) {
    if (sky) totalLabel.textContent = label;
    else totalLabel.replaceChildren(...totalLetters);
  }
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
  if (beat) {
    layer.dataset.accent = beat.accent;
    layer.dataset.beat = String(beat.count);
  } else {
    delete layer.dataset.accent;
    delete layer.dataset.beat;
  }
  const total = frame?.value;
  const gain =
    local && !document.hidden && !panel.open ? beat?.amount : undefined;
  if (sky && total != null && gain) return counter.showSky(total, gain, fresh);
  const spoken = gain ? gain + "枚上乗せ、" : "";
  if (total != null)
    medals.setAttribute("aria-label", spoken + "合計" + total + "枚");
  else medals.removeAttribute("aria-label");
  const result = frame?.step === "result" && gain && canPlayBlueResult();
  counter.show(total, gain, fresh, result ? playBlueResult : undefined);
}

let previous = "";
let game: GameState | undefined;
let previousOrder: number[] = [];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function settleBlue() {
  clearJudgeArtFade();
  counter.settle();
  // Restoring a media query must not re-run the previous number's glint.
  medals.removeAttribute("data-credited");
  delete layer.dataset.skyAward;
}
reduced.addEventListener("change", () => {
  if (layer.hasAttribute("data-sky")) layer.removeAttribute("data-motion");
  else settleBlue();
});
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
    !reduced.matches &&
    !panel.open &&
    !layer.closest("[data-calm], [inert]");
  game = s;
  if (medals.hasAttribute("data-collecting")) {
    if (!canPlayBlueResult()) counter.mute();
    if (
      local &&
      !frame &&
      s.spin &&
      s.mode === "bonus" &&
      s.bonusType === "blue"
    )
      counter.pay();
  }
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
  const games = frame?.remaining;
  remaining.hidden = games == null;
  if (games == null) remaining.replaceChildren();
  else {
    const text = (games || "?") + "G";
    if (remainingValue.textContent !== text) remainingValue.textContent = text;
    if (!remainingValue.parentNode) remaining.append("残り ", remainingValue);
  }
  if (frame?.kind === "blue") {
    prepareAwardNumerals();
    prepareSkyArt(layer);
  }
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
    delete layer.dataset.step;
    sevens.replaceChildren();
    return false;
  }
  layer.dataset.step = frame.step;
  if (fresh && frame.sky && frame.step === "result")
    sizeSkyNumber(value, Math.max(1, value.offsetWidth));
  if (frame.step === "ready") prepareMontage();
  title.dataset.face = title.textContent = frame.title;
  badge.hidden = !beat?.badge;
  badge.textContent = beat?.badge ?? "";
  cue.hidden = !frame.cue;
  cue.textContent = frame.cue;
  drawSevens(frame);
  return true;
}
