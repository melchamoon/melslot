import { $ } from "./dom.ts";
import {
  forwardTravel,
  maxSlide,
  period,
  rows,
  stopCount,
  strips,
  symbolAt,
  winningRows,
} from "./engine/reels.ts";
import type { GameState, Role } from "./engine/types.ts";
import { symbolNames, symbolSource } from "./symbols.ts";

type Reel = HTMLDivElement & { started: number };
export type ReelStop = { from: number; elapsed: number };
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
  stocks.forEach(fillStock);
  return { stops, reels };
}
export function reelTime(el: Reel) {
  // A brake can pause the CSS strip. Judge the tile the player sees.
  const animation = el.firstElementChild?.getAnimations()[0];
  const time = animation?.currentTime;
  return typeof time === "number" ? time : performance.now() - el.started;
}
function makeCell(id: number, label = "") {
  const cell = document.createElement("div");
  cell.className = "cell";
  cell.dataset.symbol = String(id);
  const image = new Image();
  image.draggable = false;
  image.src = symbolSource(id);
  image.alt = label;
  cell.append(image);
  return cell;
}
function fillStrip(
  i: number,
  pos: number,
  distance: number,
  labelWindow: boolean,
  cell: (id: number, label: string) => HTMLDivElement,
) {
  const strip = document.createElement("div");
  strip.className = "strip";
  // The lamp behind a seven spreads past its cell, also from above the window.
  strip.dataset.above = String(symbolAt(i, pos, rows[0] - 1));
  // Three visible cells plus one below the window cover the slight
  // overshoot at the end of a reverse spin, including the extra bonus lap.
  for (let row = rows[0]; row < rows[0] + rows.length + distance + 1; row++) {
    const id = symbolAt(i, pos, row);
    strip.append(
      cell(id, labelWindow && rows.includes(row) ? symbolNames[id] : ""),
    );
  }
  return strip;
}
// The reverse spin owns fresh cells, so it never takes the ordinary stock.
export function makeStrip(
  i: number,
  pos: number,
  distance: number,
  labelWindow = distance === 0,
) {
  return fillStrip(i, pos, distance, labelWindow, makeCell);
}
// The ordinary spin and stops move each reel's own cells into a new strip.
// Cells are kept per symbol, so an image never changes its source.
// The longest strip is a full spin: the window, a lap and one cell below.
const longest = rows.length + stopCount + 1;
const stocks = strips.map(() => new Map<number, HTMLDivElement[]>());
function fillStock(stock: Map<number, HTMLDivElement[]>, i: number) {
  for (let pos = 0; pos < stopCount; pos++) {
    const counts = new Map<number, number>();
    for (let row = 0; row < longest; row++) {
      const id = symbolAt(i, pos, row);
      const n = (counts.get(id) ?? 0) + 1;
      counts.set(id, n);
      const cells = stock.get(id) ?? [];
      stock.set(id, cells);
      while (cells.length < n) cells.push(makeCell(id));
    }
  }
}
function reuseStrip(
  i: number,
  pos: number,
  distance: number,
  labelWindow: boolean,
) {
  const taken = new Map<number, number>();
  return fillStrip(i, pos, distance, labelWindow, (id, label) => {
    const n = taken.get(id) ?? 0;
    taken.set(id, n + 1);
    const cells = stocks[i].get(id) ?? [];
    stocks[i].set(id, cells);
    const cell = (cells[n] ??= makeCell(id));
    // Clear the payline lamps left by the previous result.
    cell.className = "cell";
    const image = cell.querySelector("img")!;
    if (image.alt !== label) image.alt = label;
    return cell;
  });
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

function landingStrip(i: number, pos: number, { from, elapsed }: ReelStop) {
  // Match the visible strip at the sampled spin phase, then move the legal
  // landing window into view without delaying settlement or the next input.
  const distance = forwardTravel(from, pos, elapsed);
  const strip = reuseStrip(i, pos, Math.ceil(distance), true);
  // A guaranteed fruit may be farther away than a normal pull. Remove
  // only the unseen cells between the pressed and the final windows, so
  // the first frame still matches the running reel, including partial cells.
  const skip = Math.max(0, Math.floor(distance) - maxSlide);
  for (let n = 0; n < skip; n++) strip.children[maxSlide].remove();
  const travel = distance - skip;
  if (travel) {
    const duration = (travel * period) / stopCount;
    const extra = [...strip.children].slice(rows.length + 1);
    const animation = strip.animate(
      [
        { transform: `translateY(${(-100 * travel) / rows.length}%)` },
        { transform: "translateY(0)" },
      ],
      {
        duration: Math.min(190, Math.max(85, duration)),
        easing: "cubic-bezier(0.18, 0.48, 0.4, 1)",
      },
    );
    animation.id = "reel-landing";
    // A later strip may already hold these cells again.
    animation.onfinish = animation.oncancel = () =>
      extra.forEach((cell) => cell.parentNode === strip && cell.remove());
  }
  return strip;
}
export function resetReelEffects(reel: HTMLElement) {
  const strip = reel.firstElementChild;
  if (!strip) return;
  strip.removeAttribute("data-flashing");
  strip
    .getAnimations()
    .find((animation) => animation.id === "reel-landing")
    ?.cancel();
}
// The game that asks for a seven dims every other symbol from the lever until
// the last stop. The light never changes while a reel can still be stopped.
function aimLight(s: GameState, i: number) {
  const { nav, answer } = s.spin ?? {};
  if (!nav || !answer) return undefined;
  return nav[0] === i ? answer.seven : "rest";
}
export function drawReel(
  s: GameState,
  el: Reel,
  i: number,
  {
    running,
    award,
    flash,
    landing,
  }: {
    running: boolean;
    award?: Role;
    flash: boolean;
    landing?: ReelStop;
  },
) {
  const aim = aimLight(s, i);
  if (aim) el.dataset.aim = aim;
  else delete el.dataset.aim;
  const pos = s.positions[i];
  const id = running ? "spin:" + pos : String(pos);
  if (el.dataset.id !== id) {
    el.dataset.id = id;
    el.classList.toggle("spinning", running);
    const strip = landing
      ? landingStrip(i, pos, landing)
      : reuseStrip(i, pos, running ? stopCount : 0, !running);
    if (running) {
      el.started = performance.now();
      strip.style.animationDuration = period + "ms";
      strip.style.setProperty(
        "--turn",
        -((100 * stopCount) / rows.length) + "%",
      );
    }
    el.replaceChildren(strip);
  }
  const seven = s.judge?.step === "seven" ? s.judge.kind : undefined;
  el.classList.toggle("paid", !!(seven || award));
  if (running) return;

  const strip = el.firstElementChild!;
  const lit = winningRows(
    seven ?? award ?? "",
    !seven && s.common,
    i,
    s.positions,
  );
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
