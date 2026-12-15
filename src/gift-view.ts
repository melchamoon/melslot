import { $ } from "./dom.ts";
import type { GameState, Gift, SceneHold, Spin } from "./engine/types.ts";
import { rewardStep } from "./reward-steps.ts";
import "./styles/point-gain.css";
import { symbolSource } from "./symbols.ts";

export function lampImage(part: number) {
  const image = new Image();
  image.src = symbolSource([6, 2, 4, 7][part]);
  image.alt = "";
  return image;
}
const ribbon = $("giftTrack");
const presents = $("gifts");
const meter = $("points");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const marks = Array.from({ length: 10 }, (_, i) => {
  const mark = document.createElement("i");
  mark.style.setProperty("--slot", String(i + 1));
  presents.append(mark);
  return mark;
});
type FinalGifts = {
  scene: SceneHold;
  points: number;
  first: number;
  gifts: Gift[];
};
let gain:
  | {
      state: GameState;
      node?: HTMLElement;
      timer: number;
      closing?: FinalGifts;
    }
  | undefined;

export function finalGifts(s: GameState) {
  if (
    gain?.state === s &&
    s.bonusResult &&
    !document.hidden &&
    !$("panel").open
  )
    return gain.closing;
  return undefined;
}

function displayTrack(s: GameState, closing?: FinalGifts) {
  const speed = $("accel");
  speed.dataset.level = String(s.accel);
  speed.textContent = ["", "加速", "超加速"][s.accel];
  const boxes = closing?.gifts ?? s.boxes;
  const first =
    closing?.first ?? Math.min(10, Math.floor(s.points / 100)) - boxes.length;
  for (const [i, mark] of marks.entries()) {
    const box = boxes[i - first];
    mark.hidden = !box;
    if (box) {
      mark.dataset.tone = box.tone;
      mark.dataset.outcome = box.reward ? "hit" : "miss";
      mark.setAttribute(
        "aria-label",
        (i + 1) * 100 +
          "ポイントのギフト " +
          (box.reward ? "当たり" : "はずれ"),
      );
      mark.setAttribute("role", "img");
    }
  }
}
// A fresh third stop owns the animation. Repainting or loading shows
// the settled marks without playing the reveal again.
function clearPulse() {
  delete meter.dataset.pulse;
  meter.style.removeProperty("--landing");
  for (const mark of marks) {
    delete mark.dataset.arrived;
    mark.style.removeProperty("--arrival-step");
  }
}

function clearGain() {
  if (!gain) return;
  clearTimeout(gain.timer);
  gain.node?.remove();
  clearPulse();
  gain = undefined;
}
export function showPointGain(
  s: GameState,
  before: SceneHold,
  spin: Spin,
  onFinish: () => void,
) {
  clearGain();
  const step = rewardStep(s, before, spin);
  if (document.hidden || !step) return;
  if (s.bonusResult) {
    const draw = spin.points;
    if (!draw?.gifts.length || !before.readout) return;
    const from = before.readout.points;
    const first = Math.floor(from / 100);
    const points = Math.min(1000, from + draw.gain);
    const gifts = draw.gifts.slice(0, Math.floor(points / 100) - first);
    if (!gifts.length) return;
    const previous = s.boxes.slice(0, -draw.gifts.length);
    const closing = {
      scene: { ...before },
      points,
      first: first - previous.length,
      gifts: [...previous, ...gifts],
    };
    markArrivals(gifts.map((_, i) => first + i));
    gain = {
      state: s,
      closing,
      timer: window.setTimeout(() => {
        clearGain();
        onFinish();
      }, 1000),
    };
    return;
  }
  const { value, pulse, lamps, landing, travel } = step;
  markArrivals(lamps);
  const node = document.createElement("output");
  node.id = "pointGain";
  node.textContent = "+" + value;
  node.setAttribute("aria-label", "ライブポイント " + value + "ポイント獲得");
  node.toggleAttribute("data-order", !!spin.nav);
  node.dataset.pulse = pulse;
  // Only travel to a meter the player can actually see.
  if (
    !s.bonusNotice &&
    !s.verdict &&
    !s.resultNotice &&
    !s.judge &&
    !s.amount &&
    !s.amountResult &&
    s.mode === "bonus" &&
    s.moviesMode === "all" &&
    !motion.matches &&
    !meter.closest("[data-calm]")
  ) {
    meter.dataset.pulse = pulse;
    meter.style.setProperty("--landing", landing + "cqw");
    node.setAttribute("data-flight", "");
    node.style.setProperty("--travel", travel + "cqw");
  }
  meter.after(node);
  gain = { state: s, node, timer: window.setTimeout(clearGain, 1000) };
}
function markArrivals(slots: number[]) {
  slots.forEach((slot, i) => {
    const mark = marks[slot];
    mark.dataset.arrived = "";
    mark.style.setProperty("--arrival-step", String(i));
  });
}

export function showGifts(s: GameState, collecting: boolean) {
  if (
    gain &&
    (s !== gain.state || s.spin || $("panel").open || document.hidden)
  )
    clearGain();
  ribbon.hidden = !collecting;
  presents.hidden = !collecting;
  if (collecting) displayTrack(s, finalGifts(s));
}
