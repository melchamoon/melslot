import { $ } from "./dom.ts";
import type { Action } from "./dom.ts";
import type { Spin, GameState } from "./engine/types.ts";
// Clock corrections and saves moved between devices must never put the
// player into a wait longer than a regular lever cycle.
export function waitLeft(
  started: number | undefined,
  fast: boolean,
  now = Date.now(),
) {
  if (
    fast ||
    started === undefined ||
    !Number.isFinite(started) ||
    started > now
  )
    return 0;
  return Math.max(0, 4100 - (now - started));
}

// The central button follows one deterministic priority order. Its label,
// pointer handler and Space shortcut share the same decision.
export function nextReel(spin: Spin) {
  return (spin.nav || [0, 1, 2]).find((i) => !spin.stopped.includes(i));
}
export function buttonAction(
  s: GameState,
  { auto, waiting, movie }: { auto: boolean; waiting: boolean; movie: boolean },
) {
  if (movie) return "skip";
  if (s.spin) return "stop";
  if (s.attack) return "push";
  if (!s.bet && !s.replay && s.coins < 3) return "credit";
  if (s.manualBet && !s.bet && !s.replay && !auto) return "bet";
  if (waiting) return "wait";
  if (s.manualBet && !auto) return "lever";
  return s.replay ? "replay" : "start";
}
const labels = {
  skip: "SKIP",
  stop: "STOP",
  push: "PUSH",
  bet: "MAX BET",
  lever: "LEVER",
  start: "START",
  replay: "REPLAY",
  credit: "借りる",
};
export function paintControls(
  action: ReturnType<typeof buttonAction>,
  delay: number,
  queued: boolean,
) {
  const button = $("start");
  button.dataset.action = action;
  button.classList.toggle("push", action === "push");
  button.classList.toggle("reserved", queued);
  button.textContent =
    action === "wait"
      ? (queued ? "予約 " : "WAIT ") + (Math.ceil(delay / 100) / 10).toFixed(1)
      : labels[action];
  for (const id of ["lowerPanel", "lever"] as const) {
    const control = $(id);
    control.dataset.action = action;
    const label = id === "lowerPanel" ? "下部パネル" : "レバー";
    control.setAttribute("aria-label", label + " " + button.textContent);
  }
  if (action === "wait")
    button.style.setProperty(
      "--elapsed",
      Math.min(100, 100 - delay / 41) + "%",
    );
}
// Key, touch, automatic play and a queued spin all hit the same knob.
// Keep the lever base still and leave the manual drag gesture independent.
export function strikeLever() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lever = $("lever");
  if (lever.classList.contains("strike")) {
    lever.classList.remove("strike");
    lever.getBoundingClientRect(); // Restart a rapid second spin before the knob resets.
  }
  lever.classList.add("strike");
  lever.onanimationend = () => lever.classList.remove("strike");
}
export function feedback(
  s: GameState,
  mode: "stop" | "lever" | "bet" | "push" | "win",
) {
  if (!s.vibrate || typeof navigator.vibrate !== "function") return;
  const duration = { stop: 12, lever: 20, bet: 8, push: 16, win: [22, 36, 36] }[
    mode
  ];
  try {
    navigator.vibrate(duration);
  } catch {
    /* Some web views block tactile feedback. */
  }
}

// Use pointer capture for a lever pull even when the finger leaves the key.
// The same gesture can dispatch a click after pointerup. Suppress only that
// click so it cannot also stop the first reel.
export function bindCenter(button: HTMLButtonElement, play: Action) {
  let press: { id: number; y: number } | null = null,
    dragged = false;
  const reset = () => {
    press = null;
    button.style.removeProperty("--throw");
  };
  button.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    if (button.dataset.action !== "lever") return;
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
    if (dragged && button.dataset.action === "lever") play();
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
