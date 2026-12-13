import { $ } from "./dom.ts";
import { parts } from "./engine/rush.ts";
import type { GameState, Gift } from "./engine/types.ts";
import { symbolSource } from "./symbols.ts";

export function lampImage(part: number) {
  const image = new Image();
  image.src = symbolSource([6, 2, 4, 7][part]);
  image.alt = "";
  return image;
}
const ribbon = $("giftTrack");
const boxes = $("boxes");
const opened = $("giftCheck");
const notes = $("giftNotes");
const marks = Array.from({ length: 10 }, () => {
  const mark = document.createElement("i");
  boxes.append(mark);
  return mark;
});
function displayTrack(s: GameState) {
  const speed = $("accel");
  speed.dataset.level = String(s.accel);
  const label = ["ギフト", "加速", "超加速"][s.accel];
  speed.textContent = label + (s.accelLeft ? " " + s.accelLeft + "G" : "");
  const earned = Math.min(10, Math.floor(s.points / 100));
  const cleared = earned - s.boxes.length;
  for (const [i, mark] of marks.entries()) {
    mark.dataset.tone =
      i < cleared ? "past" : (s.boxes[i - cleared]?.tone ?? "next");
    mark.classList.toggle("next", i === earned);
  }
  boxes.setAttribute("aria-label", "未開封ギフト " + s.boxes.length + "個");
}
function giftNote({ tone, reward }: Gift, i: number) {
  const note = document.createElement("span");
  note.dataset.tone = tone;
  note.style.setProperty("--i", String(i));
  if (!reward) {
    note.textContent = "–";
    note.setAttribute("aria-label", "空箱");
  } else if (reward === "max") {
    note.textContent = "MAX";
    note.setAttribute("aria-label", "1,000ポイント達成");
  } else if (reward.kind === "double") {
    note.textContent = "W";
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
    return s.upper ? "上位ライブ　再セット！" : "上位CZ 獲得！";
  const count = s.boxes.filter(
    (box) => box.reward && box.reward !== "max" && box.reward.kind === "lamp",
  ).length;
  const awards = [];
  if (count) awards.push("スキル ×" + count);
  if (s.doubleNext) awards.push("次回 W 以上");
  return awards.join("　＋　") || "次の曲に、もう一度！";
}
export function showGifts(s: GameState, collecting: boolean) {
  ribbon.hidden = !collecting || !!s.attack;
  if (!ribbon.hidden) displayTrack(s);
  const reveal =
    !s.spin && s.boxes.length > 0 && (s.mode === "rush" || s.mode === "extra");
  opened.hidden = !reveal;
  if (!reveal) {
    delete opened.dataset.round;
    return;
  }
  if (opened.dataset.round === String(s.games)) return;
  opened.dataset.round = String(s.games);
  notes.replaceChildren(...s.boxes.map(giftNote));
  $("giftLine").textContent = outcome(s);
}
