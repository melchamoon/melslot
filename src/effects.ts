import { element } from "./dom.ts";
import type { GameState, SessionCut } from "./engine/types.ts";
import { makeStrip } from "./reel-view.ts";
import { stopCount, wrap } from "./engine/reels.ts";
import { movieScore } from "./audio.ts";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const frame = element(".frame");
const wheel = element("#reels");
const freeze = element("#lock");
const boost = element("#boost");
let locked = 0,
  timer: ReturnType<typeof setTimeout>,
  rolling: { strip: Element; move: Animation }[] | null;
function sessionLine(cut: SessionCut, stage: number) {
  if (cut.reveal === "revive" && stage === 3) return "二人でもう一曲！";
  const drum = cut.actor === "M";
  const who = drum ? "めるちゃも" : "ナギ";
  const move =
    stage === 3 ? "ユニゾン成功！" : drum ? "フィルイン" : "ワイリング";
  return who + (cut.echo ? "　×2　" : "　♪　") + move;
}
function showLock(stage: number, cut?: SessionCut) {
  const again = cut?.reveal === "revive" && stage === 3;
  const color =
    stage === 1
      ? (cut?.first ?? "blue")
      : stage === 2
        ? (cut?.second ?? "green")
        : "red";
  freeze.dataset.stage = String(stage);
  freeze.dataset.lockColor = wheel.dataset.lockColor = color;
  freeze.toggleAttribute("data-encore", again);
  element("small", freeze).textContent = cut ? sessionLine(cut, stage) : "";
  element("b", freeze).textContent = again
    ? "ENCORE!!"
    : ["", "LOCK  1", "LOCK  2", "FREEZE!!"][stage];
}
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
export function showMotion(s: GameState) {
  if (s.spin || s.bet || element(HTMLDialogElement, "#panel").open)
    cancelReverse();
  const normal = s.mode === "normal";
  boost.hidden = !normal || !!s.cue || !s.boost || s.secret;
  const spin = s.spin;
  // A one-step tease clears at the first stop. A full lock stays to the end.
  const stage =
    s.moviesMode !== "off" && spin?.lock && spin.stopped.length < spin.lock
      ? spin.stopped.length + 1
      : 0;
  if (stage !== locked) {
    locked = stage;
    freeze.hidden = !stage;
    if (stage) {
      showLock(stage, spin?.session);
      brake(stage);
    } else {
      delete wheel.dataset.lockColor;
      unlockReels();
    }
  }
  return stage > 0;
}
