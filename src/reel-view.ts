import { $ } from "./dom.ts";
import {
  period,
  reelSteps,
  rows,
  stopCount,
  symbolAt,
  winningRows,
  wrap,
} from "./engine/reels.ts";
import type { GameState, Role } from "./engine/types.ts";
import { barLabel, symbolNames, symbolSource } from "./symbols.ts";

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
  if (id === 5) cell.insertAdjacentHTML("beforeend", barLabel(id));
  return cell;
}
export function makeStrip(
  i: number,
  pos: number,
  distance: number,
  labelWindow = distance === 0,
) {
  const strip = document.createElement("div");
  strip.className = "strip";
  // Three visible cells plus one below the window cover the slight
  // overshoot at the end of a reverse spin, including the extra bonus lap.
  for (let row = rows[0]; row < rows[0] + rows.length + distance + 1; row++) {
    const id = symbolAt(i, pos, row);
    strip.append(
      makeCell(id, labelWindow && rows.includes(row) ? symbolNames[id] : ""),
    );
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

function landingStrip(i: number, pos: number, { from, elapsed }: ReelStop) {
  // Match the visible strip at the sampled spin phase, then move the legal
  // landing window into view without delaying settlement or the next input.
  const steps = reelSteps(elapsed);
  const passed = Math.floor(steps);
  const distance = wrap(from - passed - pos);
  const travel = distance - (steps - passed);
  const strip = makeStrip(i, pos, distance, true);
  if (travel < 0) {
    const lead = makeCell(symbolAt(i, pos, rows[0] - 1));
    lead.classList.add("reel-lead-in");
    strip.append(lead);
  }
  if (travel) {
    const extra = [...strip.children].slice(rows.length + 1);
    const animation = strip.animate(
      [
        { transform: `translateY(${(-100 * travel) / rows.length}%)` },
        { transform: "translateY(0)" },
      ],
      {
        duration: Math.min(
          220,
          Math.max(85, Math.abs(travel) * (period / stopCount)),
        ),
        easing: "cubic-bezier(0.18, 0.48, 0.4, 1)",
      },
    );
    animation.id = "reel-landing";
    animation.onfinish = animation.oncancel = () =>
      extra.forEach((cell) => cell.remove());
  }
  return strip;
}
export function resetReelEffects(reel: Reel) {
  const strip = reel.firstElementChild;
  if (!strip) return;
  strip.removeAttribute("data-flashing");
  strip
    .getAnimations()
    .find((animation) => animation.id === "reel-landing")
    ?.cancel();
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
  const pos = s.positions[i];
  const id = running ? "spin:" + pos : String(pos);
  if (el.dataset.id !== id) {
    el.dataset.id = id;
    el.classList.toggle("spinning", running);
    const strip = landing
      ? landingStrip(i, pos, landing)
      : makeStrip(i, pos, running ? stopCount : 0);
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
