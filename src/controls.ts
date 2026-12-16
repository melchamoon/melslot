import { hasBetResult } from "./engine/results.ts";
import { $ } from "./dom.ts";
import type { Action } from "./dom.ts";
import type { Spin, GameState } from "./engine/types.ts";

export function nextReel(spin: Spin, state?: GameState) {
  const order = state && driveHidesOrder(state) ? null : spin.nav;
  return (order ?? [0, 1, 2]).find((i) => !spin.stopped.includes(i));
}

function driveHidesOrder(s: GameState) {
  return s.mode === "legend" || s.bonusNotice?.kind === "legend";
}

// Keep the real SVG (including its local paint servers) in only one place.
// The retiring plate is decorative: navigation and speech update immediately.
let paintedSpin: Spin | null = null;
let pendingOrderEntrance: Spin | null = null;
const retiring = new Set<() => void>();

export function queueOrderEntrance(spin: Spin | null) {
  pendingOrderEntrance = spin?.nav ? spin : null;
}

export function clearStopLights() {
  for (const finish of retiring) finish();
}

function releasePlate(digit: HTMLElement, index: number) {
  const face = digit.querySelector("svg");
  if (digit.hidden || !face || !digit.dataset.nav) return;
  const flash = document.createElement("span");
  flash.dataset.value = digit.dataset.nav;
  flash.classList.toggle("lit", digit.classList.contains("next"));
  flash.style.gridColumn = String(index + 1);
  flash.append(face);
  for (let j = 0; j < 6; j++) flash.append(document.createElement("i"));
  const finish = () => {
    if (!retiring.delete(finish)) return;
    digit.append(face);
    flash.remove();
  };
  retiring.add(finish);
  const onEnd = (event: AnimationEvent) => {
    // The ::after glint also targets this span, but ends before the rim.
    if (
      event.target === flash &&
      !event.pseudoElement &&
      event.animationName === "ring-release"
    )
      finish();
  };
  flash.addEventListener("animationend", onEnd);
  flash.addEventListener("animationcancel", onEnd);
  $("orderTrails").append(flash);
}

function paintStopLights(
  s: GameState,
  blocked: boolean,
  digits: NodeListOf<HTMLElement>,
  previous: Spin | null,
) {
  if (!previous && !retiring.size) return;
  if (
    blocked ||
    s.amount ||
    s.amountResult ||
    s.bonusResult ||
    s.resultNotice ||
    s.verdict ||
    (s.spin && s.spin !== previous) ||
    document.hidden ||
    $("panel").open ||
    $("bonusOrder").closest("[data-calm]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    clearStopLights();
    return;
  }
  // The engine clears s.spin on the last stop, but the accepted stop
  // remains in the original spin until this paint.
  if (previous?.nav)
    for (const index of previous.stopped) releasePlate(digits[index], index);
}

// The buttons and LCD share one stop order. Keep the original numbers even
// when the player stops a reel out of order or reloads between stops.
export function paintStops(
  s: GameState,
  stops: HTMLButtonElement[],
  blocked: boolean,
) {
  const spin = blocked ? null : s.spin;
  const hideOrder = !!s.amount || driveHidesOrder(s);
  const nav = hideOrder ? null : spin?.nav;
  const next = nav && spin ? nextReel(spin) : undefined;
  const order = $("bonusOrder");
  const digits = order.querySelectorAll("span");
  // All inputs go through stop(). Its third press is still on the old
  // spin, while a save restored mid-spin always has a new object.
  const previous = paintedSpin;
  paintedSpin = s.spin;
  const fresh = !!s.spin && s.spin !== previous;
  const landed = fresh ? undefined : previous?.stopped.at(-1);
  const still =
    fresh ||
    document.hidden ||
    $("panel").open ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  paintStopLights(
    s,
    blocked || hideOrder,
    digits,
    previous?.nav ? previous : null,
  );
  order.hidden = next === undefined;
  const animate =
    !order.hidden &&
    !document.hidden &&
    !$("panel").open &&
    !order.closest("[data-calm]") &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!animate || fresh) delete order.dataset.motion;
  else if (landed !== undefined && !stops[landed].disabled)
    order.dataset.motion = "handoff";

  // Only the accepted lever can queue an entrance. Wait for the reels to
  // unlock, then consume it even if motion is disabled on that frame.
  if (pendingOrderEntrance !== s.spin || !blocked || hideOrder) {
    if (
      animate &&
      spin &&
      pendingOrderEntrance === spin &&
      !spin.stopped.length
    )
      order.dataset.motion = "enter";
    pendingOrderEntrance = null;
  }
  if (!order.hidden && spin && nav) {
    const remaining = nav.filter((i) => !spin.stopped.includes(i));
    order.setAttribute(
      "aria-label",
      "停止順 " + remaining.map((i) => ["左", "中", "右"][i]).join("、"),
    );
  } else order.removeAttribute("aria-label");

  stops.forEach((button, i) => {
    // Check before disabling. A redraw, lock or repeated tap is not a stop.
    if (still) button.classList.remove("stop-hit");
    else if (i === landed && !button.disabled) {
      button.classList.add("stop-hit");
      const release = () => button.classList.remove("stop-hit");
      button.onanimationend = release;
      button.onanimationcancel = release;
    }
    button.disabled = !spin || spin.stopped.includes(i);
    const action = ["左", "中", "右"][i] + "リール停止";
    if (button.getAttribute("aria-label") !== action)
      button.setAttribute("aria-label", action);
    const number = !button.disabled && nav ? String(nav.indexOf(i) + 1) : "";
    if (number) button.dataset.nav = number;
    else delete button.dataset.nav;
    button.classList.toggle("next", next === i);

    const digit = digits[i];
    digit.hidden = order.hidden || !number;
    digit.classList.toggle("next", !digit.hidden && next === i);
    if (digit.hidden) delete digit.dataset.nav;
    else digit.dataset.nav = number;
    const text = digit.hidden ? "" : number;
    const label = digit.querySelector("b")!;
    if (label.textContent !== text) label.textContent = text;
  });
}

export function buttonAction(
  s: GameState,
  { movie, reveal }: { movie: boolean; reveal?: boolean },
) {
  if (reveal) return "wait";
  if (movie) return "skip";
  if (s.judge?.step === "ready") return "judge";
  if (s.spin) return "stop";
  if (!s.bet && !s.replay && s.coins < 3) return "credit";
  if (!s.resultBet && hasBetResult(s)) return "bet";
  return s.replay ? "replay" : "start";
}
const labels = {
  wait: "演出中",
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
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
    ["start", "replay", "judge"].includes(button.dataset.action ?? "");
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
