import { $ } from "./dom.ts";
import {
  aimSymbol,
  spinPeriod,
  stopCount,
  symbolAt,
  winningRows,
} from "./engine/reels.ts";
import type { GameState } from "./engine/types.ts";
import { symbolNames, symbolSource } from "./symbols.ts";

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
export function makeStrip(
  i: number,
  pos: number,
  distance: number,
  aim: number | null = null,
) {
  const strip = document.createElement("div");
  strip.className = "strip";
  for (let row = -1; row < distance + 3; row++) {
    const id = symbolAt(i, pos, row);
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.dataset.symbol = String(id);
    if (aim === id) cell.classList.add("target-lit");
    const image = new Image();
    image.draggable = false;
    image.src = symbolSource(id);
    image.alt = distance || row === 2 ? "" : symbolNames[id];
    cell.append(image);
    strip.append(cell);
  }
  return strip;
}
export function drawReel(s: GameState, el: Reel, i: number, running: boolean) {
  const pos = s.positions[i];
  const spin = running ? s.spin : null;
  const aim = spin ? aimSymbol(spin.role, i) : null;
  const id = spin ? "spin:" + pos + ":" + aim : String(pos);
  const active = el.classList.contains("spinning");
  if (el.dataset.id !== id) {
    el.dataset.id = id;
    el.classList.toggle("spinning", running);
    el.classList.toggle("aiming", aim !== null);
    const strip = makeStrip(i, pos, running ? stopCount : 0, aim);
    if (spin) {
      el.started = performance.now();
      strip.style.animationDuration = spinPeriod(spin, i) + "ms";
      strip.style.setProperty("--turn", -((100 * stopCount) / 3) + "%");
    } else if (active) strip.classList.add("land");
    el.replaceChildren(strip);
  }
  const hit = !s.spin && !s.bet && !!s.lastRole && s.lastRole !== "miss";
  const lit = hit ? winningRows(s.lastRole, s.common, i) : [];
  const target = !spin && s.spin ? aimSymbol(s.spin.role, i) : null;
  // Only update the stationary strip. Reverse motion is a transient layer.
  const strip = el.firstElementChild!;
  el.classList.toggle("paid", hit);
  if (!running)
    for (let row = 0; row < 3; row++) {
      const cell = strip.children[row];
      cell.classList.toggle("hit-lit", lit.includes(row - 1));
      cell.classList.toggle(
        "caught",
        target !== null && symbolAt(i, pos, row - 1) === target,
      );
    }
}
