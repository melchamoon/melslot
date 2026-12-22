import { playSample } from "./audio.ts";
import { $, element } from "./dom.ts";
import { asset } from "./files.ts";
import { barPositions } from "./engine/reels.ts";
import { lit, sessionResult } from "./engine/session-signal.ts";
import type { GameState } from "./engine/types.ts";
import { reelFlashDuration } from "./guide-timing.ts";
import { drawReel, type ReelStop } from "./reel-view.ts";
import "./styles/session-bar.css";

const lamp = new Image();
lamp.id = "sessionLamp";
lamp.src = asset("assets/reels/bloom.png");
lamp.alt = "SESSION";
element(".bay").append(lamp);
const cut = document.createElement("div");
cut.className = "bar-cut";
const caption = document.createElement("b");
const pictures = ["session-win", "wagakki"].map((name) => {
  const image = new Image();
  image.src = asset("assets/" + name + ".jpg");
  image.alt = "";
  return image;
});
const frame = element(".frame");
// A newly loaded state may already be lit. Only a live rising edge rings.
const lampStates = new WeakMap<GameState, boolean>();
let lampTimer: ReturnType<typeof setTimeout>;
export function paintLamp(s: GameState, reversing = false) {
  clearTimeout(lampTimer);
  const state = lit(s, reversing) ? "on" : "off";
  if (state === "on" && lampStates.get(s) === false) {
    const signal = s.bar
      ? sessionResult(s.spin?.verdict)
      : (sessionResult(s.verdict) ?? s.spin?.signal);
    if (signal?.chime && !document.hidden && !$("panel").open)
      playSample("sessionChime");
  }
  lampStates.set(s, state === "on");
  lamp.dataset.state = state;
  lamp.alt = state === "on" ? "SESSION 点灯" : "SESSION 消灯";
  const due = sessionResult(s.verdict)?.due;
  if (state === "off" && due)
    lampTimer = setTimeout(() => paintLamp(s), Math.max(0, due - Date.now()));
}
let entering: GameState["bar"];
export function beginBar(s: GameState, from: number[]) {
  entering = s.bar = { from, stopped: [] };
  paintLamp(s);
}
export function barScreen(s: GameState): GameState {
  const bar = s.bar,
    signal = sessionResult(s.spin?.verdict);
  if (!bar || !signal || bar.landedAt !== undefined) {
    // Dissolve directly into the result without exposing the stage underneath.
    if (cut.isConnected && bar?.landedAt !== undefined) {
      const still = new Image();
      still.alt = "";
      still.src = cut.querySelector("img")!.src;
      cut.after(still);
      still.className = "bar-outgoing";
      const fade = still.animate({ opacity: [1, 0] }, 155);
      fade.onfinish = () => still.remove();
    }
    cut.remove();
    return s;
  }
  const extra = signal.kind === "extra";
  const image = pictures[extra ? 1 : 0];
  if (cut.firstChild !== image) cut.replaceChildren(image, caption);
  const text = (signal.timing === "revive" ? "復活！ " : "") + "BARを狙え！";
  if (caption.textContent !== text) caption.textContent = text;
  if (!cut.isConnected) {
    cut.toggleAttribute("data-restored", entering !== bar);
    entering = undefined;
    element(".lcd").append(cut);
  }
  return {
    ...s,
    judge: null,
    mode: extra ? "extra" : "cz",
    high: signal.kind === "high",
    legend: null,
    bonusType: "",
    bonusNotice: null,
    resultNotice: null,
    spin: null,
  };
}

type Reel = Parameters<typeof drawReel>[1];
export function barControls(
  reels: Reel[],
  stops: HTMLButtonElement[],
  land: () => void,
  release: () => void,
) {
  let timer: ReturnType<typeof setTimeout>;
  let waiting: GameState["bar"];
  return (s: GameState, landing?: ReelStop & { i: number }) => {
    clearTimeout(timer);
    const bar = s.bar;
    frame.toggleAttribute("data-bar", !!bar);
    if (!bar) {
      waiting = undefined;
      delete frame.dataset.barFlash;
      return false;
    }
    const elapsed =
      bar.landedAt === undefined ? undefined : Date.now() - bar.landedAt;
    const flash = elapsed !== undefined && elapsed < reelFlashDuration;
    if (flash && !frame.hasAttribute("data-bar-flash"))
      frame.style.setProperty("--bar-time", -elapsed + "ms");
    frame.toggleAttribute("data-bar-flash", flash);
    const view = {
      ...s,
      positions: bar.from.map((p, i) =>
        bar.stopped.includes(i) ? barPositions[i] : p,
      ),
    };
    reels.forEach((reel, i) => {
      const stopped = bar.stopped.includes(i);
      stops[i].disabled = stopped;
      drawReel(view, reel, i, {
        running: !stopped,
        flash: false,
        landing: landing?.i === i ? landing : undefined,
      });
      if (stopped) {
        reel.classList.toggle("paid", flash);
        reel.firstElementChild!.children[1].classList.toggle("hit-lit", flash);
      }
    });
    if (elapsed !== undefined) {
      timer = setTimeout(
        () => {
          if (s.bar !== bar) return;
          if (flash) frame.removeAttribute("data-bar-flash");
          timer = setTimeout(
            release,
            Math.max(0, reelFlashDuration + 130 - (Date.now() - bar.landedAt!)),
          );
        },
        Math.max(0, reelFlashDuration - elapsed),
      );
    } else if (bar.stopped.length === 3 && waiting !== bar) {
      waiting = bar;
      // Wait for every brake, including a longer slide from an earlier press.
      const brakes = reels.flatMap((r) =>
        r
          .firstElementChild!.getAnimations()
          .filter((a) => a.id === "reel-landing"),
      );
      void Promise.allSettled(brakes.map((a) => a.finished)).then(() => {
        if (waiting === bar && s.bar === bar) land();
      });
    } else if (bar.stopped.length < 3) waiting = undefined;
    return true;
  };
}
