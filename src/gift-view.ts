import {
  giftCount,
  giftInterval,
  giftLimit,
  livePointLimit,
} from "./engine/live-points.ts";
import { $ } from "./dom.ts";
import type { GameState, Gift, SceneHold, Spin } from "./engine/types.ts";
import { parts, skillParts } from "./engine/skills.ts";
import { letterMark } from "./letter-marks.ts";
import { rewardStep } from "./reward-steps.ts";
import "./styles/point-gain.css";
import { symbolSource } from "./symbols.ts";

export function lampImage(part: number) {
  const image = new Image();
  image.src = symbolSource(skillParts[part].symbol);
  image.alt = "";
  return image;
}
const ribbon = $("giftTrack");
const presents = $("gifts");
const meter = $("points");
const marks = Array.from({ length: giftLimit }, (_, i) => {
  const mark = document.createElement("i");
  mark.style.setProperty("--slot", String(i + 1));
  const wrapped = document.createElement("span");
  wrapped.className = "gift-box gift-wrapped";
  wrapped.setAttribute("role", "img");
  wrapped.setAttribute(
    "aria-label",
    (i + 1) * giftInterval + "ポイントの未開封ギフト",
  );
  const opened = document.createElement("span");
  mark.append(wrapped, opened);
  presents.append(mark);
  return { mark, opened };
});
const shownRewards = new WeakMap<HTMLElement, Gift["reward"]>();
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
    !s.resultBet &&
    !document.hidden &&
    !$("panel").open
  )
    return gain.closing;
  return undefined;
}

function showReward(opened: HTMLElement, reward: Gift["reward"], slot: number) {
  if (shownRewards.has(opened) && shownRewards.get(opened) === reward) return;
  shownRewards.set(opened, reward);
  opened.replaceChildren();
  opened.className = reward ? "gift-reward" : "gift-box gift-empty";
  delete opened.dataset.icon;
  let label = "はずれ";
  if (reward === "max") {
    opened.dataset.icon = "max";
    label = "ライブポイント満タン";
  } else if (reward?.kind === "double") {
    opened.dataset.icon = "double";
    opened.append(letterMark("W"));
    label = "次回ダブル以上";
  } else if (reward?.kind === "lamp") {
    opened.dataset.icon = String(reward.part);
    opened.append(lampImage(reward.part));
    if (reward.level === 2) opened.append(letterMark("V"));
    label = parts[reward.part] + (reward.level === 2 ? " V" : " スキルアップ");
  }
  opened.setAttribute("role", "img");
  opened.setAttribute(
    "aria-label",
    (slot + 1) * giftInterval + "ポイントのギフト " + label,
  );
}

function displayTrack(s: GameState, closing?: FinalGifts) {
  const speed = $("accel");
  speed.dataset.level = String(s.accel);
  speed.textContent = ["", "加速", "超加速"][s.accel];
  const boxes = closing?.gifts ?? s.boxes;
  const first =
    closing?.first ?? Math.min(giftLimit, giftCount(s.points)) - boxes.length;
  for (const [i, { mark, opened }] of marks.entries()) {
    const box = boxes[i - first];
    mark.hidden = !box;
    if (box) {
      mark.dataset.tone = box.tone;
      mark.dataset.outcome = box.reward ? "hit" : "miss";
      showReward(opened, box.reward, i);
    }
  }
}
// A fresh third stop owns the animation. Repainting or loading shows
// the settled marks without playing the reveal again.
function clearPulse() {
  delete meter.dataset.pulse;
  for (const { mark } of marks) {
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
    const first = giftCount(from);
    const points = Math.min(livePointLimit, from + draw.gain);
    const gifts = draw.gifts.slice(0, giftCount(points) - first);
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
  const { value, pulse, lamps } = step;
  markArrivals(lamps);
  const node = document.createElement("output");
  node.id = "pointGain";
  node.textContent = "+" + value;
  node.setAttribute("aria-label", "ライブポイント " + value + "ポイント獲得");
  node.toggleAttribute("data-order", !!spin.nav);
  node.dataset.pulse = pulse;
  // Only travel to a point total the player can actually see.
  if (
    !s.bonusNotice &&
    !s.verdict &&
    !s.resultNotice &&
    !s.judge &&
    !s.amount &&
    !s.amountResult &&
    s.mode === "bonus" &&
    !meter.closest("[data-calm]")
  ) {
    meter.dataset.pulse = pulse;
    node.setAttribute("data-flight", "");
  }
  meter.after(node);
  gain = { state: s, node, timer: window.setTimeout(clearGain, 1000) };
}
function markArrivals(slots: number[]) {
  slots.forEach((slot, i) => {
    const { mark } = marks[slot];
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
