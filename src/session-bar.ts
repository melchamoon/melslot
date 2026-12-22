import { element } from "./dom.ts";
import { asset } from "./files.ts";
import { barPositions } from "./engine/reels.ts";
import { lit, sessionResult } from "./engine/session-signal.ts";
import type { GameState } from "./engine/types.ts";
import { reelFlashDuration } from "./guide-timing.ts";
import { drawReel, type ReelStop } from "./reel-view.ts";
import "./styles/session-bar.css";

const lamp = element(".vents");
lamp.id = "sessionLamp";
lamp.removeAttribute("aria-hidden");
lamp.setAttribute("role", "status");
const logo = new Image();
logo.src = asset("assets/reels/bloom.png");
logo.alt = "";
lamp.append(logo);
const cut = document.createElement("div");
cut.className = "bar-cut";
const caption = document.createElement("b");
const pictures = [
  "session-win",
  "cut-drum",
  "cut-string",
  "wagakki",
  "wagakki",
  "wagakki",
].map((name, i) => {
  const image = new Image();
  image.src = asset("assets/" + name + ".jpg");
  image.alt = "";
  image.dataset.shot = String(i % 3);
  return image;
});
cut.append(...pictures, caption);
const frame = element(".frame");
let lampTimer: ReturnType<typeof setTimeout>;
export function paintLamp(s: GameState, reversing = false) {
  clearTimeout(lampTimer);
  const state =
    s.bar?.landedAt !== undefined
      ? "rainbow"
      : lit(s, reversing)
        ? "on"
        : "off";
  lamp.dataset.state = state;
  lamp.setAttribute(
    "aria-label",
    "SESSION " +
      (state === "off" ? "消灯" : state === "on" ? "点灯" : "BAR揃い"),
  );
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
    cut.remove();
    return s;
  }
  const extra = signal.kind === "extra";
  const step = Math.min(2, bar.stopped.length);
  const index = step + (extra ? 3 : 0);
  caption.textContent =
    (signal.timing === "revive" ? "復活！ " : "") + "BARを狙え！";
  pictures.forEach((image, i) =>
    image.classList.toggle("current", index === i),
  );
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
