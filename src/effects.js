import { asset } from "./files.js";
import { symbols } from "./engine/game.ts";
import { position, strips, wrap } from "./engine/reels.ts";
import { movieScore } from "./audio.js";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const frame = document.querySelector(".frame");
const wheel = document.querySelector("#reels");
const freeze = document.querySelector("#lock");
const boost = document.querySelector("#boost");
const returnLight = document.querySelector("#returnLight");
let locked = 0,
  timer,
  rolling;
function unlockReels() {
  clearTimeout(timer);
  wheel.classList.remove("brake");
}
function brake(stage) {
  movieScore("stop" + stage);
  if (motion.matches) return;
  unlockReels();
  wheel.classList.add("brake");
  timer = setTimeout(unlockReels, stage === 3 ? 460 : 190);
}
function cancelReverse() {
  if (!rolling) return;
  for (const { strip, move } of rolling) {
    move.cancel();
    while (strip.children.length > 4) strip.lastChild.remove();
  }
  rolling = null;
  frame.classList.remove("reverse");
}
export function reverse(s) {
  if (s.moviesMode !== "all" || motion.matches) return;
  cancelReverse();
  movieScore("scratch");
  frame.classList.add("reverse");
  // Run each physical 21-stop strip one revolution backwards, returning to
  // the awarded symbols. Never perform another draw or change credits.
  rolling = [...wheel.children].map((el, i) => {
    const strip = el.firstElementChild;
    strip.classList.remove("land");
    const pos = position(s, i);
    for (let row = 3; row < 24; row++) {
      const img = new Image();
      img.alt = "";
      img.src = asset(
        "assets/reels/" + symbols[strips[i][wrap(pos + row)]] + ".png",
      );
      strip.append(img);
    }
    const move = strip.animate(
      [
        { transform: "translateY(0)", filter: "blur(0)", offset: 0 },
        { transform: "translateY(-16%)", offset: 0.13 },
        { transform: "translateY(-649%)", filter: "blur(2px)", offset: 0.8 },
        { transform: "translateY(-703%)", filter: "blur(0)", offset: 0.95 },
        { transform: "translateY(-700%)", offset: 1 },
      ],
      { duration: 850 + i * 125, fill: "forwards" },
    );
    return { strip, move };
  });
  const group = rolling;
  group[2].move.onfinish = () => {
    if (group === rolling) cancelReverse();
  };
}
export function showMotion(s) {
  if (s.spin || s.bet || document.querySelector("#panel").open) cancelReverse();
  frame.classList.toggle("common", s.common && !s.spin && !s.bet);
  const normal = s.mode === "normal";
  boost.hidden = !normal || !s.boost || s.secret;
  if (!boost.hidden) boost.lastElementChild.textContent = s.boost + " G";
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
      freeze.dataset.stage = stage;
      freeze.querySelector("b").textContent = [
        "",
        "LOCK  1",
        "LOCK  2",
        "FREEZE!!",
      ][stage];
      brake(stage);
    } else unlockReels();
  }
  return stage > 0;
}
