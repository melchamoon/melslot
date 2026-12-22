import { openTrial, previewSample, tone, trialMusic } from "../audio.ts";
import { $, element } from "../dom.ts";
import { revealPositions, wrap, stopCount } from "../engine/reels.ts";
import { playLightGuide, clearLightGuide } from "../light-guide.ts";
import { makeStrip } from "../reel-view.ts";
import { reverseMoves } from "../reveal-timing.ts";
import { freezeScreen } from "../freeze-screen.ts";
import { lockMove, lead, type Plan } from "../freeze-plan.ts";

const shift = (cells: number) => ({
  transform: `translateY(${(-100 * cells) / 3}%)`,
});
export function freezePreview(plan: Plan, from: number[], done: () => void) {
  const { duration, locks, won, room } = plan;
  const display = freezeScreen(plan);
  const { screen, paint } = display;
  const frame = element(".frame");
  const wheel = document.createElement("div");
  wheel.className = "freeze-wheels";
  const reels = from.map((pos, i) => {
    const reel = document.createElement("div");
    reel.className = "reel";
    reel.append(makeStrip(i, pos, 0));
    wheel.append(reel);
    return reel;
  });
  $("reels").append(wheel);
  const stop = openTrial();
  const music = room === "paper" ? "festival" : "session";
  trialMusic(music);
  const releases = [stop];
  let releaseLock: (() => void) | undefined;
  let pos = from;
  const target = revealPositions();
  const events: [number, () => void][] = [];
  function at(time: number, fn: () => void) {
    events.push([time, fn]);
  }
  function move(
    i: number,
    start: number,
    cells: number,
    frames: Keyframe[],
    ms: number,
    easing = "linear",
  ) {
    const strip = makeStrip(i, start, cells);
    reels[i].replaceChildren(strip);
    strip.animate(frames, { duration: ms, fill: "both", easing });
  }
  locks.forEach((atMs, index) =>
    at(atMs, () => {
      if (index === 0) {
        trialMusic(null);
        frame.dataset.reveal = "freeze";
        frame.classList.add("flash");
      }
      const color = index === 0 ? "blue" : plan.color;
      frame.dataset.glow = color;
      display.lock(color);
      releaseLock?.();
      releaseLock = previewSample(
        index === 0 ? "freeze" : "overlayResultMediumA",
      );
      const { next, upper, moves } = lockMove(pos, index);
      moves.forEach(({ cells, frames, duration: ms }, i) =>
        move(i, upper[i], cells, frames, ms, "ease-out"),
      );
      pos = next;
    }),
  );
  at(duration, () => {
    releaseLock?.();
    releaseLock = undefined;
    display.result();
    if (won) {
      for (const pitch of [294, 370, 440, 587]) tone(pitch, 0.26, 0.96);
      releases.push(previewSample("jackpot"));
      playLightGuide({ silent: true, duration: 2000 });
      frame.dataset.reveal = "align";
      reverseMoves(pos, "bonus").forEach(({ cells, frames, duration: ms }, i) =>
        move(i, pos[i], cells, frames, ms),
      );
    } else {
      delete frame.dataset.reveal;
      frame.classList.remove("flash");
      tone(370, 0.23, 0.25, 0, 220);
      trialMusic(music);
      for (const [i, start] of pos.entries()) {
        move(
          i,
          wrap(start - 2 * stopCount),
          2 * stopCount,
          [shift(2 * stopCount), shift(0)],
          1500,
        );
      }
    }
  });
  if (!won) at(duration + 240, () => display.setRim("blue"));
  if (won)
    at(duration + 2000, () => {
      frame.dataset.reveal = "session";
      target.forEach((end, i) => {
        const strip = makeStrip(i, end, 0);
        strip.children[1].classList.add("hit-lit");
        reels[i].replaceChildren(strip);
      });
    });
  events.sort(([a], [b]) => a - b);
  let animation = 0;
  const origin = performance.now() + lead;
  const end = duration + (won ? 3150 : 1130);
  function tick() {
    const t = performance.now() - origin;
    while (events.length && events[0][0] <= t) events.shift()![1]();
    paint(t);
    screen.style.opacity = String(
      Math.min(1, (t + lead) / 140, (end - t) / 160),
    );
    if (t >= end) {
      done();
      return;
    }
    animation = requestAnimationFrame(tick);
  }
  tick();
  return () => {
    cancelAnimationFrame(animation);
    releaseLock?.();
    for (const release of releases) release();
    clearLightGuide();
    display.remove();
    wheel.remove();
    delete frame.dataset.reveal;
    delete frame.dataset.glow;
    frame.classList.remove("flash");
  };
}
