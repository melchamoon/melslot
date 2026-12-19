import {
  giftCount,
  giftInterval,
  livePointLimit,
} from "./engine/live-points.ts";
import { giftTone, previewSkills } from "./engine/gifts.ts";
import { chest } from "./gift-chest.ts";
import { pointMeter } from "./point-gain.ts";
import "./styles/gift-chest.css";
import { $, element } from "./dom.ts";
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
const presents = $("gifts");
const meter = $("points");
const fill = element("i", meter);
const label = element("b", meter);
const openingDelay = 470;
const openingDuration = 1850;
type FinalGifts = { scene: SceneHold; points: number };
let gain:
  | {
      state: GameState;
      node?: HTMLElement;
      reveal?: HTMLElement;
      pending: number;
      timer: number;
      nodeTimer?: number;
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

function revealGifts(gifts: Gift[]) {
  const stage = document.createElement("div");
  stage.id = "giftReveal";
  stage.setAttribute("role", "status");
  stage.style.setProperty("--gift-delay", openingDelay + "ms");
  presents.style.setProperty("--gift-delay", openingDelay + "ms");
  stage.style.setProperty("--duration", openingDuration + "ms");
  for (const [i, { tone, reward }] of gifts.entries()) {
    const item = document.createElement("div");
    item.dataset.tone = tone;
    item.style.setProperty(
      "--offset",
      (i - (gifts.length - 1) / 2) * 30 + "cqw",
    );
    item.innerHTML = chest(tone);
    if (reward) {
      const prize = document.createElement("strong");
      if (reward === "max") prize.textContent = "ライブポイント満タン";
      else if (reward.kind === "double")
        prize.append(letterMark("W"), "次回ダブル以上");
      else
        prize.append(
          lampImage(reward.part),
          parts[reward.part] + (reward.level === 2 ? " V" : "\nスキルアップ"),
        );
      item.append(prize);
    }
    stage.append(item);
  }
  meter.after(stage);
  return stage;
}

export function bonusSkills(s: GameState) {
  // On the last payout the engine has already applied all the rewards.
  const before = gain?.closing?.scene.readout;
  const base = before
    ? { ...s, skills: before.skills, doubleNext: before.doubleNext }
    : s;
  return previewSkills(base, gain?.pending ?? 0);
}

function clearGain() {
  if (!gain) return;
  clearTimeout(gain.timer);
  clearTimeout(gain.nodeTimer);
  gain.node?.remove();
  gain.reveal?.remove();
  delete meter.dataset.pulse;
  gain = undefined;
}

// Only a fresh third stop can start a reveal. Never reconstruct one from the saved history.
export function showPointGain(
  s: GameState,
  before: SceneHold,
  spin: Spin,
  onFinish: () => void,
) {
  clearGain();
  const step = rewardStep(s, before, spin);
  if (document.hidden || !step || !before.readout) return;
  const { gifts } = step;
  if (s.bonusResult && !gifts.length) return;
  const closing = s.bonusResult
    ? {
        scene: { ...before },
        points: Math.min(
          livePointLimit,
          before.readout.points + (spin.points?.gain ?? 0),
        ),
      }
    : undefined;
  const node =
    closing || spin.role === "middleCherry"
      ? undefined
      : gainLabel(s, spin, step.value, step.pulse);
  const reveal = gifts.length ? revealGifts(gifts) : undefined;
  if (!node && !reveal) return;
  gain = {
    state: s,
    node,
    closing,
    reveal,
    pending: gifts.length,
    nodeTimer:
      node && reveal ? window.setTimeout(() => node.remove(), 1000) : undefined,
    timer: window.setTimeout(
      () => {
        clearGain();
        if (reveal) onFinish();
      },
      reveal ? openingDelay + openingDuration : 1000,
    ),
  };
}
function gainLabel(s: GameState, spin: Spin, value: number, pulse: string) {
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
  return node;
}
function paintMeter(points: number) {
  const total = pointMeter(points, !!gain?.reveal);
  meter.classList.toggle("full", total.full);
  if (meter.getAttribute("aria-valuetext") !== total.spoken) {
    fill.style.width = (total.value * 100) / giftInterval + "%";
    meter.setAttribute("aria-valuemax", String(giftInterval));
    meter.setAttribute("aria-valuenow", String(total.value));
    meter.setAttribute("aria-valuetext", total.spoken);
  }
  if (label.textContent !== total.label) {
    if (total.full) label.textContent = total.label;
    else {
      const suffix = document.createElement("small");
      suffix.textContent = "/" + giftInterval;
      label.replaceChildren(String(total.value), suffix);
    }
  }
}
export function showGifts(
  s: GameState,
  {
    points,
    hidden,
    bonus,
    collecting,
  }: { points: number; hidden: boolean; bonus: boolean; collecting: boolean },
) {
  if (
    gain &&
    (s !== gain.state ||
      s.spin ||
      $("panel").open ||
      document.hidden ||
      !collecting)
  )
    clearGain();
  meter.hidden = hidden;
  paintMeter(points);
  presents.hidden = !collecting || (points >= livePointLimit && !gain?.reveal);
  meter.dataset.speed = bonus ? String(s.accel) : "0";
  if (gain?.reveal || presents.hidden) return;
  const tone = giftTone(giftCount(points) + 1);
  if (presents.dataset.tone !== tone) {
    presents.dataset.tone = tone;
    presents.innerHTML = chest(tone);
  }
}
