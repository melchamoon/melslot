import { element } from "./dom.ts";
import type { GameState, SessionCut } from "./engine/types.ts";
import { movieScore, playSample, stopSample } from "./audio.ts";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const wheel = element("#reels");
const freeze = element("#lock");
const boost = element("#boost");
let locked = 0,
  timer: ReturnType<typeof setTimeout>;
function sessionLine(cut: SessionCut, stage: number, extra: boolean) {
  if (cut.reveal === "revive" && stage === 3) return "二人でもう一曲！";
  const drum = cut.actor === "M";
  const who = drum ? "めるちゃも" : "ナギ";
  const part = drum ? "和太鼓" : "三味線";
  const move = extra
    ? stage === 3
      ? "合奏…!?"
      : part
    : stage === 3
      ? "ユニゾン…!?"
      : drum
        ? "フィルイン"
        : "ワイリング";
  return who + (cut.echo ? "　×2　" : "　♪　") + move;
}
function showLock(stage: number, extra: boolean, cut?: SessionCut) {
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
  element("small", freeze).textContent = cut
    ? sessionLine(cut, stage, extra)
    : "";
  element("b", freeze).textContent = again
    ? "ENCORE!!"
    : ["", "LOCK  1", "LOCK  2", "FREEZE!!"][stage];
}
function unlockReels() {
  clearTimeout(timer);
  wheel.classList.remove("brake");
}
function freezing() {
  return locked === 3 && !freeze.hasAttribute("data-encore");
}
function brake(stage: number) {
  if (!freezing()) movieScore("stop" + stage);
  if (motion.matches) return;
  unlockReels();
  wheel.classList.add("brake");
  timer = setTimeout(unlockReels, stage === 3 ? 460 : 190);
}
export function showMotion(s: GameState, aligning: boolean) {
  const normal = s.mode === "normal";
  boost.hidden = !normal || !!s.cue || !s.boost || s.secret;
  const spin = aligning ? null : s.spin;
  // A one-step tease clears at the first stop. A full lock stays to the end.
  const stage =
    s.moviesMode !== "off" && spin?.lock && spin.stopped.length < spin.lock
      ? spin.stopped.length + 1
      : 0;
  if (stage !== locked) {
    locked = stage;
    freeze.hidden = !stage;
    if (stage) {
      showLock(stage, s.mode === "extra", spin?.session);
      brake(stage);
    } else {
      delete wheel.dataset.lockColor;
      unlockReels();
    }
  }
  return stage > 0;
}
// A restored lock or a high-state indicator uncovered after practice is
// a redraw. Only an accepted reel stop can start either sample.
export function playStopSample(wasBoosted: boolean) {
  if (freezing()) playSample("freeze");
  else if (!wasBoosted && !boost.hidden) playSample("power");
}
export function stopCabinetSamples() {
  stopSample("reveal");
  stopSample("freeze");
  stopSample("power");
  stopSample("session");
}
