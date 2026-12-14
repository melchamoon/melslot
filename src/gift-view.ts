import { $ } from "./dom.ts";
import { parts } from "./engine/rush.ts";
import type { GameState, Gift, SceneHold, Spin } from "./engine/types.ts";
import { rewardStep } from "./reward-steps.ts";
import "./styles/point-gain.css";
import { symbolSource } from "./symbols.ts";
import { letterMark } from "./letter-marks.ts";

export function lampImage(part: number) {
  const image = new Image();
  image.src = symbolSource([6, 2, 4, 7][part]);
  image.alt = "";
  return image;
}
const ribbon = $("giftTrack");
const presents = $("gifts");
const opened = $("giftCheck");
const notes = $("giftNotes");
const meter = $("points");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
// One present per 100pt, standing on the meter at the point that earned it.
// Only unopened gifts are drawn. Earlier and future slots stay empty.
const marks = Array.from({ length: 10 }, (_, i) => {
  const mark = document.createElement("i");
  mark.style.setProperty("--slot", String(i + 1));
  presents.append(mark);
  return mark;
});
function displayTrack(s: GameState) {
  const speed = $("accel");
  speed.dataset.level = String(s.accel);
  speed.textContent = ["", "加速", "超加速"][s.accel];
  const earned = Math.min(10, Math.floor(s.points / 100));
  const cleared = earned - s.boxes.length;
  for (const [i, mark] of marks.entries()) {
    const tone = i < cleared ? undefined : s.boxes[i - cleared]?.tone;
    mark.hidden = !tone;
    if (tone) mark.dataset.tone = tone;
    else delete mark.dataset.tone;
  }
  presents.setAttribute("aria-label", "未開封ギフト " + s.boxes.length + "個");
}
function giftNote({ tone, reward }: Gift, i: number) {
  const note = document.createElement("span");
  note.dataset.tone = tone;
  note.style.setProperty("--i", String(i));
  if (!reward) {
    note.textContent = "–";
    note.setAttribute("aria-label", "空箱");
  } else if (reward === "max") {
    note.dataset.reward = "full";
    note.textContent = "MAX";
    note.setAttribute("aria-label", "1,000ポイント達成");
  } else if (reward.kind === "double") {
    note.dataset.reward = "double";
    note.append(letterMark("W"));
    note.setAttribute("aria-label", "次回ダブル以上");
  } else {
    const { part, level } = reward;
    note.append(lampImage(part));
    note.dataset.level = String(level);
    note.setAttribute("aria-label", parts[part] + " Lv." + level);
  }
  return note;
}
function outcome(s: GameState) {
  if (s.boxes.some((box) => box.reward === "max"))
    return s.upper ? "再セット！" : "和楽器セッション獲得！";
  const count = s.boxes.filter(
    (box) => box.reward && box.reward !== "max" && box.reward.kind === "lamp",
  ).length;
  const awards = [];
  if (count) awards.push("スキル ×" + count);
  if (s.doubleNext) awards.push("次回 W 以上");
  return awards.join("　＋　");
}
// A fresh third stop owns the callout. A load, repaint, or storage event
// never recreates it, even if the other tab just won exactly the same points.
let gain: { state: GameState; node: HTMLElement; timer: number } | undefined;
let lastOpen: GameState | undefined;
function clearPulse() {
  delete meter.dataset.pulse;
  meter.style.removeProperty("--landing");
  for (const mark of marks) {
    delete mark.dataset.arrived;
    mark.style.removeProperty("--arrival-step");
  }
}
motion.addEventListener("change", clearGain);
function clearGain() {
  if (!gain) return;
  clearTimeout(gain.timer);
  gain.node.remove();
  clearPulse();
  gain = undefined;
}
export function showPointGain(s: GameState, before: SceneHold, spin: Spin) {
  clearGain();
  const step = rewardStep(s, before, spin);
  if (!step || document.hidden) return;
  const { value, pulse, lamps, landing, travel } = step;
  const node = document.createElement("output");
  node.id = "pointGain";
  node.textContent = "+" + value;
  node.setAttribute("aria-label", "ライブポイント " + value + "ポイント獲得");
  node.toggleAttribute("data-order", !!spin.nav);
  node.dataset.pulse = pulse;
  // Only travel to a meter the player can actually see. The result sleeve
  // and the confirmation illustration each have a dedicated open corner.
  if (
    !s.bonusResult &&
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
    lamps.forEach((slot, i) => {
      const mark = marks[slot];
      mark.dataset.arrived = "";
      mark.style.setProperty("--arrival-step", String(i));
    });
  }
  meter.after(node);
  gain = { state: s, node, timer: window.setTimeout(clearGain, 1000) };
}
export function showGifts(s: GameState, collecting: boolean) {
  if (
    gain &&
    (s !== gain.state || s.spin || $("panel").open || document.hidden)
  )
    clearGain();
  ribbon.hidden = !collecting;
  presents.hidden = !collecting;
  if (!ribbon.hidden) displayTrack(s);
  const reveal =
    !s.spin && s.boxes.length > 0 && (s.mode === "rush" || s.mode === "extra");
  opened.hidden = !reveal;
  if (!reveal) {
    delete opened.dataset.round;
    lastOpen = undefined;
    return;
  }
  if (lastOpen === s && opened.dataset.round === String(s.games)) return;
  lastOpen = s;
  opened.dataset.round = String(s.games);
  notes.replaceChildren(...s.boxes.map(giftNote));
  const line = $("giftLine");
  line.textContent = outcome(s);
  line.hidden = !line.textContent;
}
