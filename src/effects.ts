import { element } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { makeStrip } from "./reel-view.ts";
import { stopCount, wrap } from "./engine/reels.ts";
import { isBonus } from "./engine/rules.ts";
import { gameZone } from "./engine/zone.ts";
import { movieScore } from "./audio.ts";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const frame = element(".frame");
const wheel = element("#reels");
const freeze = element("#lock");
const boost = element("#boost");
const returnLight = element("#returnLight");
let locked = 0,
  timer: ReturnType<typeof setTimeout>,
  rolling: { strip: Element; move: Animation }[] | null;
function unlockReels() {
  clearTimeout(timer);
  wheel.classList.remove("brake");
}
function brake(stage: number) {
  movieScore("stop" + stage);
  if (motion.matches) return;
  unlockReels();
  wheel.classList.add("brake");
  timer = setTimeout(unlockReels, stage === 3 ? 460 : 190);
}
let glowTimer: ReturnType<typeof setTimeout>;
function cancelReverse() {
  clearTimeout(glowTimer);
  frame.classList.remove("reverse", "awarded", "flash");
  for (const { strip, move } of rolling ?? []) {
    move.cancel();
    strip.remove();
  }
  rolling = null;
}
export function reverse(s: GameState, from?: number[], award = false) {
  cancelReverse();
  frame.classList.add(award ? "awarded" : "flash");
  glowTimer = setTimeout(cancelReverse, award ? 3100 : 1720);
  if (motion.matches) return;
  if (s.moviesMode !== "off") movieScore("scratch");
  frame.classList.add("reverse");
  // The logical outcome has already been saved. Scroll a second, disposable
  // strip from the actual last stop to the final position, then uncover it.
  rolling = [...wheel.children].map((el, i) => {
    const end = s.positions[i],
      start = from?.[i] ?? end;
    const steps = stopCount + wrap(end - start);
    const strip = makeStrip(i, start, steps);
    strip.classList.add("rewinding");
    strip.setAttribute("aria-hidden", "true");
    el.append(strip);
    const distance = (-100 * steps) / 3;
    const move = strip.animate(
      [
        { transform: "translateY(0)", offset: 0 },
        { transform: "translateY(4%)", offset: 0.08 },
        {
          transform: "translateY(" + (distance + 60) + "%)",
          filter: "blur(2px)",
          offset: 0.76,
        },
        {
          transform: "translateY(" + (distance - 4) + "%)",
          filter: "none",
          offset: 0.94,
        },
        { transform: "translateY(" + distance + "%)", offset: 1 },
      ],
      { duration: 860 + i * 155, fill: "forwards", easing: "ease-in-out" },
    );
    move.onfinish = () => {
      strip.remove();
      if (i === 2) frame.classList.remove("reverse");
    };
    return { strip, move };
  });
}
// Only a lever input starts the accent. No symbol name or stop target
// is exposed. UI refreshes, partial stops and restores cannot replay it.
const pulse = element("#accent");
let pulseTimer: ReturnType<typeof setTimeout>;
export function accent(s: GameState) {
  clearTimeout(pulseTimer);
  pulse.hidden = true;
  const role = s.spin?.role;
  if (!role || role === "miss" || isBonus(role)) return false;
  pulse.dataset.zone = gameZone(s);
  pulse.hidden = false;
  pulseTimer = setTimeout(() => {
    pulse.hidden = true;
  }, 900);
  return true;
}
export function showMotion(s: GameState) {
  if (!s.spin) pulse.hidden = true;
  if (s.spin || s.bet || element(HTMLDialogElement, "#panel").open)
    cancelReverse();
  const normal = s.mode === "normal";
  boost.hidden = !normal || !s.boost || s.secret;
  if (!boost.hidden) boost.lastElementChild!.textContent = s.boost + " G";
  const limit = s.ceiling ?? 850;
  returnLight.textContent = !normal
    ? ""
    : s.returning
      ? s.since >= 100
        ? "復帰チャンス"
        : "上位復帰　残り " + (100 - s.since) + " G"
      : limit < 850
        ? "短縮　天井 " + limit + " G"
        : "";
  const stage =
    s.moviesMode !== "off" && s.spin?.lock
      ? Math.min(s.spin.stopped.length + 1, s.spin.lock)
      : 0;
  if (stage !== locked) {
    locked = stage;
    freeze.hidden = !stage;
    if (stage) {
      freeze.dataset.stage = String(stage);
      element("b", freeze).textContent = ["", "LOCK  1", "LOCK  2", "FREEZE!!"][
        stage
      ];
      brake(stage);
    } else unlockReels();
  }
  return stage > 0;
}
