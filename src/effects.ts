import { rewardCues, stageCues } from "./sample-bank.ts";
import { element } from "./dom.ts";
import type { GameState, SessionCut } from "./engine/types.ts";
import { movieScore, playSample, stopSample } from "./audio.ts";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const wheel = element("#reels");
const freeze = element("#lock");
let lastCut: SessionCut | undefined;
let locked = 0,
  timer: ReturnType<typeof setTimeout>;
function sessionLine(
  cut: SessionCut | undefined,
  stage: number,
  extra: boolean,
) {
  const line = element("small", freeze);
  if (!cut || (cut.reveal === "revive" && stage === 3)) {
    line.textContent = cut ? "二人でもう一曲！" : "";
    return;
  }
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
  const name = document.createElement("em");
  name.dataset.player = drum ? "M" : "N";
  name.textContent = who;
  const link = document.createElement("u");
  link.textContent = cut.echo ? "　×2　" : "　♪　";
  line.replaceChildren(name, link, move);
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
  sessionLine(cut, stage, extra);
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
  const spin = aligning ? null : s.spin;
  // A one-step tease clears at the first stop. A full lock stays to the end.
  const stage =
    s.moviesMode !== "off" && spin?.lock && spin.stopped.length < spin.lock
      ? spin.stopped.length + 1
      : 0;
  // A storage update can replace a spin without changing its visible step.
  if (stage && stage === locked && lastCut !== spin?.session)
    showLock(stage, s.mode === "extra", spin?.session);
  lastCut = spin?.session;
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
// Restoring a lock must not replay the freeze sound.
export function playStopSample() {
  if (freezing()) {
    stopSample("hotCut");
    playSample("freeze");
  }
}
export function stopCabinetSamples(reason?: "stop" | "drive") {
  // The introduction can span several fast spins, but never a menu,
  // the payout lever, or a transfer into a different game.
  if (!reason) stopSample("sirenHigh");
  stopSample("reveal");
  stopSample("freeze");
  // Let the short entrance chime finish even on a quick first stop.
  if (reason !== "stop") {
    stopSample("power");
    stopSample("session");
    for (const id of rewardCues) stopSample(id);
    for (const id of stageCues) stopSample(id);
  }
}
