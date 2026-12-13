import { $ } from "./dom.ts";
import { period, stopCount, symbolAt, winningRows } from "./engine/reels.ts";
import type { GameState } from "./engine/types.ts";
import { barLabel, symbolNames, symbolSource } from "./symbols.ts";

type Reel = HTMLDivElement & { started: number };
export function installReels(halt: (i: number) => void) {
  const stops = [
    ...document.querySelectorAll<HTMLButtonElement>(".stops button"),
  ];
  const reels = stops.map((btn, i) => {
    const reel = document.createElement("div");
    btn.onclick = reel.onclick = () => halt(i);
    reel.className = "reel";
    $("reels").append(reel);
    return Object.assign(reel, { started: 0 });
  });
  return { stops, reels };
}
export function reelTime(el: Reel) {
  // A brake can pause the CSS strip. Judge the tile the player sees.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
  const animation = el.firstElementChild?.getAnimations()[0];
  const time = animation?.currentTime;
  return typeof time === "number" ? time : performance.now() - el.started;
}
export function makeStrip(i: number, pos: number, distance: number) {
  const strip = document.createElement("div");
  strip.className = "strip";
  // Three visible cells plus one below the window cover the slight
  // overshoot at the end of a reverse spin, including the extra bonus lap.
  for (let row = -1; row < distance + 3; row++) {
    const id = symbolAt(i, pos, row);
    const cell = document.createElement("div");
    cell.className = "cell";
    // Only the jackpot detent has a closed lower shutter. The rotating
    // strip always keeps the full 20-symbol order.
    if (!distance && i === 0 && symbolAt(i, pos) === 2 && row === 1) {
      cell.classList.add("shutter");
      cell.setAttribute("aria-hidden", "true");
      strip.append(cell);
      continue;
    }
    cell.dataset.symbol = String(id);
    const image = new Image();
    image.draggable = false;
    image.src = symbolSource(id);
    image.alt = distance || row === 2 ? "" : symbolNames[id];
    cell.append(image);
    if (id === 5) cell.insertAdjacentHTML("beforeend", barLabel(id));
    strip.append(cell);
  }
  return strip;
}
export function drawReel(s: GameState, el: Reel, i: number, running: boolean) {
  const pos = s.positions[i];
  const id = running ? "spin:" + pos : String(pos);
  const active = el.classList.contains("spinning");
  if (el.dataset.id !== id) {
    el.dataset.id = id;
    el.classList.toggle("spinning", running);
    const strip = makeStrip(i, pos, running ? stopCount : 0);
    if (running) {
      el.started = performance.now();
      strip.style.animationDuration = period + "ms";
      strip.style.setProperty("--turn", -((100 * stopCount) / 3) + "%");
    } else if (active && s.spin) strip.classList.add("land");
    el.replaceChildren(strip);
  }
  const seven = s.judge?.step === "seven" ? s.judge.kind : undefined;
  const hit =
    !!seven ||
    (!s.verdict && !s.spin && !s.bet && !!s.lastRole && s.lastRole !== "miss");
  const lit = hit
    ? winningRows(seven ?? s.lastRole, !seven && s.common, i)
    : [];
  const strip = el.firstElementChild!;
  if (!s.spin) strip.classList.remove("land");
  el.classList.toggle("paid", hit);
  if (!running)
    for (let row = 0; row < 3; row++) {
      const cell = strip.children[row];
      cell.classList.toggle("hit-lit", lit.includes(row - 1));
    }
}
