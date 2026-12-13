import { $ } from "./dom.ts";
import { period, stopCount, symbolAt, winningRows } from "./engine/reels.ts";
import type { GameState, Spin } from "./engine/types.ts";
import { barLabel, symbolNames, symbolSource } from "./symbols.ts";

type Reel = HTMLDivElement & { started: number; previous?: Spin | null };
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
  const award =
    !seven &&
    !s.verdict &&
    !s.spin &&
    !s.bet &&
    s.lastRole !== "miss" &&
    (s.pay > 0 || (s.lastRole === "replay" && s.replay))
      ? s.lastRole
      : "";
  const played = el.previous;
  el.previous = s.spin;
  el.classList.toggle("paid", !!(seven || award));
  if (running) return;

  const strip = el.firstElementChild!;
  if (!s.spin) strip.classList.remove("land");
  const rows = winningRows(seven ?? award, !seven && s.common, i);
  for (let row = 0; row < 3; row++)
    strip.children[row].classList.toggle("hit-lit", rows.includes(row - 1));
  if (award) strip.setAttribute("data-payline", award);
  else strip.removeAttribute("data-payline");
  strip.toggleAttribute(
    "data-down",
    award === "melon" || (award === "bell" && s.common),
  );

  // The accepted last stop mutates the old spin before clearing s.spin.
  // A static result from storage can light the line, never retrigger it.
  if (
    !award ||
    s.resultNotice ||
    s.bonusNotice ||
    s.bonusResult ||
    s.moviesMode !== "all" ||
    document.hidden ||
    $("panel").open ||
    el.closest("[data-calm]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    strip.querySelectorAll(".payline-beam").forEach((beam) => beam.remove());
    return;
  }
  if (played?.role === award && played.stopped.length === 3)
    for (const row of rows) lightCell(strip.children[row + 1]);
}

function lightCell(cell: Element) {
  const beam = document.createElement("i");
  beam.className = "payline-beam";
  beam.setAttribute("aria-hidden", "true");
  beam.onanimationend = beam.onanimationcancel = (event) => {
    if (!event.pseudoElement) beam.remove();
  };
  cell.prepend(beam);
}
