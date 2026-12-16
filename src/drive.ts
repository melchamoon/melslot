import { $, element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import {
  driveFrame,
  driveStep,
  driveAction,
  driveSize,
  type DriveFrame,
} from "./drive-frame.ts";
import { showDriveStage, settleDriveStage } from "./drive-stage.ts";
import { driveScore, prepareDriveNumerals } from "./drive-score.ts";

const drive = element("#drive");
const lights = element("#segments");
const total = element("#driveTotal");
const caption = document.createElement("small");
drive.insertBefore(caption, total);
const cabinet = element("main");
const motion = matchMedia("(prefers-reduced-motion:reduce)");
const keys = Array.from({ length: 7 }, () => {
  const lamp = document.createElement("i");
  lights.append(lamp);
  return lamp;
});
lights.setAttribute("role", "img");
let previous: ReturnType<typeof driveStep> | undefined;
let score: HTMLElement | undefined;
let previousPhase: DriveFrame["phase"] | undefined;

function indicators(frame: DriveFrame) {
  const { lamps, total: target, phase } = frame;
  for (const [i, lamp] of keys.entries()) {
    const state = i < lamps ? "clear" : i === lamps ? "active" : "";
    if (lamp.className !== state) lamp.className = state;
  }
  lights.setAttribute("aria-label", lamps + " / 7");
  const text = target.toLocaleString("ja-JP");
  const amount = text + " 枚";
  if (total.textContent !== amount) {
    total.textContent = amount;
    total.style.fontSize = driveSize(text, 14.6, 4.1);
  }
  const label = phase === "payout" ? "目標" : "合計";
  if (caption.textContent !== label) caption.textContent = label;
  drive.dataset.phase = phase;
}

// Removing the one-shot marker freezes an already credited value in
// place. Closing a menu or switching back to this tab never replays it.
function settle() {
  score?.removeAttribute("data-arrival");
  delete drive.dataset.hit;
  settleDriveStage();
}
motion.addEventListener("change", settle);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) settle();
});

export function showDrive(s: GameState) {
  const frame = driveFrame(s);
  // Keep only the comparison point while the generic win card is up.
  // The first real lever then moves the camera, unlike a resumed spin.
  const waiting = s.bonusNotice?.kind === "legend";
  if (!frame && !previous && !waiting) return;
  if (waiting || frame?.phase === "drive") prepareDriveNumerals();
  const step = driveStep(s);
  const action = driveAction(previous, step);
  const restored = !previous || previous.ledger !== step.ledger;
  previous = frame || waiting ? step : undefined;
  drive.hidden = !frame;
  cabinet.classList.toggle("legend", !!frame);
  const moving =
    !!frame &&
    !motion.matches &&
    !cabinet.hasAttribute("data-calm") &&
    !$("panel").open &&
    !document.hidden;
  const result =
    !restored && frame?.phase === "finish" && previousPhase === "drive";
  previousPhase = frame?.phase;
  const hit = moving && (action === "hit" || result) && !!frame?.gain;
  if (!moving || restored) settle();
  showDriveStage(frame, moving, hit, action);
  if (restored || !frame?.gain || hit || result) {
    score?.remove();
    score = undefined;
    delete drive.dataset.hit;
  }
  if (!frame) {
    cabinet.style.removeProperty("--drive-count-size");
    return;
  }
  indicators(frame);
  // Leave enough room for the fixed nameplate even after repeated extensions.
  if (frame.phase === "payout" && s.left >= 10000)
    cabinet.style.setProperty(
      "--drive-count-size",
      Math.min(3.1, 20 / (3.75 + String(s.left).length * 0.7)) + "cqw",
    );
  else cabinet.style.removeProperty("--drive-count-size");
  if (frame.gain && !score) {
    score = driveScore(frame, hit);
    drive.after(score);
    if (hit) drive.dataset.hit = frame.extended ? "hold" : "advance";
  }
}
