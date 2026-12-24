import { needsMedals } from "./engine/medals.ts";
import { awaitsJudge } from "./engine/live-judge.ts";
import { hasBetResult } from "./engine/results.ts";
import { $ } from "./dom.ts";
import type { Action } from "./dom.ts";
import type { GameState } from "./engine/types.ts";

export function buttonAction(
  s: GameState,
  { movie, reveal }: { movie: boolean; reveal?: boolean },
) {
  if (reveal) return "wait";
  if (movie) return "skip";
  if (awaitsJudge(s)) return "open";
  if (s.judge?.step === "ready") return "judge";
  if (s.spin) return "stop";
  if (needsMedals(s)) return "credit";
  if (!s.resultBet && hasBetResult(s)) return "bet";
  return s.replay ? "replay" : "start";
}
const labels = {
  wait: "演出中",
  open: "LIVE JUDGE 開始",
  judge: "LIVE JUDGE 7揃い",
  skip: "演出をスキップ",
  stop: "リール停止",
  start: "回転開始",
  bet: "MAX BET",
  replay: "リプレイ",
  credit: "メダルを借りる",
};
export function paintControls(action: ReturnType<typeof buttonAction>) {
  for (const id of ["lowerPanel", "lever"] as const) {
    const control = $(id);
    control.dataset.action = action;
    const label = id === "lowerPanel" ? "下部パネル" : "レバー";
    control.setAttribute("aria-label", label + " " + labels[action]);
  }
}
// Keep the lever base still and leave the manual drag gesture independent.
export function strikeLever() {
  const lever = $("lever");
  if (lever.classList.contains("strike")) {
    lever.classList.remove("strike");
    lever.getBoundingClientRect(); // Restart a rapid second spin before the knob resets.
  }
  lever.classList.add("strike");
  lever.onanimationend = () => lever.classList.remove("strike");
}
export function feedback(s: GameState, mode: "stop" | "lever" | "bet" | "win") {
  if (!s.vibrate || typeof navigator.vibrate !== "function") return;
  const duration = { stop: 12, lever: 20, bet: 8, win: [22, 36, 36] }[mode];
  try {
    navigator.vibrate(duration);
  } catch {
    /* Some web views block tactile feedback. */
  }
}

// Use pointer capture for a lever pull even when the finger leaves the key.
// The same gesture can dispatch a click after pointerup. Suppress only that
// click so it cannot also stop the first reel.
export function bindCabinetControl(button: HTMLButtonElement, play: Action) {
  const canPull = () =>
    ["start", "replay", "open", "judge"].includes(button.dataset.action ?? "");
  let press: { id: number; y: number } | null = null,
    dragged = false;
  const reset = () => {
    press = null;
    button.style.removeProperty("--throw");
  };
  button.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    if (!canPull()) return;
    press = { id: event.pointerId, y: event.clientY };
    button.setPointerCapture(event.pointerId);
  };
  button.onpointermove = (event) => {
    if (press?.id !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - press.y);
    button.style.setProperty("--throw", Math.min(18, distance / 2) + "px");
  };
  button.onpointerup = (event) => {
    if (press?.id !== event.pointerId) return;
    dragged = event.clientY - press.y >= 20;
    reset();
    if (dragged && canPull()) play();
  };
  button.onpointercancel = reset;
  button.onlostpointercapture = reset;
  button.onclick = (event) => {
    if (event.detail && dragged) {
      dragged = false;
      return;
    }
    play();
  };
}
