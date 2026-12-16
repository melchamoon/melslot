import { $ } from "./dom.ts";
import {
  period,
  rows,
  stopCount,
  symbolAt,
  winningRows,
} from "./engine/reels.ts";
import type { GameState, Role } from "./engine/types.ts";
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
  const animation = el.firstElementChild?.getAnimations()[0];
  const time = animation?.currentTime;
  return typeof time === "number" ? time : performance.now() - el.started;
}
export function makeStrip(i: number, pos: number, distance: number) {
  const strip = document.createElement("div");
  strip.className = "strip";
  // Three visible cells plus one below the window cover the slight
  // overshoot at the end of a reverse spin, including the extra bonus lap.
  for (let row = rows[0]; row < rows[0] + rows.length + distance + 1; row++) {
    const id = symbolAt(i, pos, row);
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.dataset.symbol = String(id);
    const image = new Image();
    image.draggable = false;
    image.src = symbolSource(id);
    image.alt = distance || !rows.includes(row) ? "" : symbolNames[id];
    cell.append(image);
    if (id === 5) cell.insertAdjacentHTML("beforeend", barLabel(id));
    strip.append(cell);
  }
  return strip;
}
export function paidRole(s: GameState) {
  if (
    s.judge?.step !== "seven" &&
    !s.spin &&
    !s.bet &&
    s.lastRole &&
    s.lastRole !== "miss" &&
    (s.pay > 0 || (s.lastRole === "replay" && s.replay))
  )
    return s.lastRole;
  return undefined;
}

export function drawReel(
  s: GameState,
  el: Reel,
  i: number,
  { running, award, flash }: { running: boolean; award?: Role; flash: boolean },
) {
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
      strip.style.setProperty(
        "--turn",
        -((100 * stopCount) / rows.length) + "%",
      );
    } else if (active && s.spin?.stopped.includes(i))
      strip.classList.add("land");
    el.replaceChildren(strip);
  }
  const seven = s.judge?.step === "seven" ? s.judge.kind : undefined;
  el.classList.toggle("paid", !!(seven || award));
  if (running) return;

  const strip = el.firstElementChild!;
  if (!s.spin) strip.classList.remove("land");
  const lit = winningRows(seven ?? award ?? "", !seven && s.common, i);
  for (const [cell, row] of rows.entries())
    strip.children[cell].classList.toggle("hit-lit", lit.includes(row));
  if (award) strip.setAttribute("data-payline", award);
  else strip.removeAttribute("data-payline");

  // Only the accepted third stop supplies the one-shot effect.
  if (
    !award ||
    document.hidden ||
    $("panel").open ||
    el.closest("[data-calm]")
  ) {
    strip.removeAttribute("data-flashing");
    return;
  }
  if (flash) strip.setAttribute("data-flashing", "");
}
