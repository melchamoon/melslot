import { movieScore, playSample, stopSample } from "./audio.ts";
import { $, element } from "./dom.ts";
import { revealPositions, stopCount, wrap } from "./engine/reels.ts";
import type { ReelReveal } from "./engine/types.ts";
import { makeStrip } from "./reel-view.ts";

// Keep the visual alignment separate from the saved spin. A page refresh
// or interruption resumes the real spin without any further draw or bet.
export function reelReveal(reels: HTMLElement[], resume: () => void) {
  const frame = element(".frame");
  const wheel = $("reels");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let timer: number | undefined;
  let active = false;
  const moves: Animation[] = [];

  function clearMoves() {
    while (moves.length) moves.pop()?.cancel();
  }
  function cancel() {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    clearMoves();
    delete frame.dataset.reveal;
    frame.classList.remove("flash", "awarded");
    wheel.removeAttribute("aria-busy");
  }
  function finish() {
    cancel();
    resume();
  }

  function skip() {
    stopSample("reveal");
    finish();
  }

  function release(to: number[], next: ReelReveal | null) {
    frame.dataset.reveal = "release";
    frame.classList.remove("flash");
    for (const reel of reels) {
      reel.classList.remove("paid");
      reel.querySelector(".hit-lit")?.classList.remove("hit-lit");
    }
    timer = window.setTimeout(next ? () => align(to, next, null) : finish, 130);
  }
  function align(from: number[], target: ReelReveal, next: ReelReveal | null) {
    const flowers = target === "session";
    const to = revealPositions(target);
    // Alternate right–left–centre and centre–left–right from the old
    // detents. A visual flourish must never consume the next random draw.
    const rank = (from[0] + from[2]) % 2 ? [1, 2, 0] : [1, 0, 2];
    const durations = rank.map((place) => (flowers ? 420 + place * 90 : 360));
    frame.dataset.reveal = flowers ? "align" : "seven";
    frame.classList.remove("flash");
    if (flowers) playSample("reveal");
    else movieScore("tick");
    reels.forEach((reel, i) => {
      const cells = wrap(to[i] - from[i]) || stopCount;
      const strip = makeStrip(i, from[i], cells);
      reel.dataset.id = "reveal";
      reel.classList.remove("spinning", "paid");
      reel.replaceChildren(strip);
      const offset = (-100 * cells) / 3;
      moves.push(
        strip.animate(
          [
            {
              transform: "translateY(0)",
              easing: "cubic-bezier(.24,.04,.61,.92)",
            },
            { transform: "translateY(" + (offset - 1.6) + "%)", offset: 0.9 },
            { transform: "translateY(" + offset + "%)" },
          ],
          { duration: durations[i], fill: "both" },
        ),
      );
    });
    timer = window.setTimeout(
      () => {
        clearMoves();
        frame.dataset.reveal = target;
        frame.classList.add(flowers ? "flash" : "awarded");
        movieScore(flowers ? "bloom" : "stop3");
        reels.forEach((reel, i) => {
          const strip = makeStrip(i, to[i], 0);
          const rows = target === "double" && i !== 1 ? [0, 2] : [1];
          for (const row of rows) strip.children[row].classList.add("hit-lit");
          reel.classList.add("paid");
          reel.replaceChildren(strip);
        });
        timer = window.setTimeout(
          flowers ? () => release(to, next) : finish,
          flowers ? 700 : 480,
        );
      },
      Math.max(...durations),
    );
  }
  motion.addEventListener("change", () => {
    if (motion.matches && active) skip();
  });
  return {
    get active() {
      return active;
    },
    start(reveal: ReelReveal, from: number[]) {
      if (motion.matches) return;
      active = true;
      wheel.setAttribute("aria-busy", "true");
      align(from, "session", reveal === "session" ? null : reveal);
    },
    cancel,
    skip,
  };
}
