import { playSample, stopSample } from "./audio.ts";
import { $, element } from "./dom.ts";
import { revealDistance, revealPositions } from "./engine/reels.ts";
import { makeStrip } from "./reel-view.ts";

type Reveal = "session" | "bonus" | "chance";

// The draw is already saved. A skip or refresh always resumes the same
// wager and must not replay the guide, the alignment or the award.
export function reelReveal(
  reels: HTMLElement[],
  resume: () => void,
  landed: () => void,
) {
  const frame = element(".frame");
  const wheel = $("reels");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let timer: number | undefined;
  let active = false;
  const moves: Animation[] = [];

  function clearMoves() {
    while (moves.length) moves.pop()?.cancel();
  }
  function reset() {
    active = false;
    clearTimeout(timer);
    clearMoves();
    delete frame.dataset.reveal;
    delete frame.dataset.glow;
    delete frame.dataset.chance;
    frame.classList.remove("flash");
    wheel.removeAttribute("aria-busy");
  }
  function cancel() {
    if (!active) return;
    stopSample("reveal");
    reset();
  }
  function skip() {
    if (!active) return;
    cancel();
    resume();
  }
  function release() {
    frame.dataset.reveal = "release";
    frame.classList.remove("flash");
    for (const reel of reels) {
      reel.classList.remove("paid");
      reel.querySelector(".hit-lit")?.classList.remove("hit-lit");
    }
    timer = window.setTimeout(() => {
      reset();
      resume();
    }, 130);
  }
  function lockFlowers(to: number[], cue: Reveal) {
    clearMoves();
    frame.dataset.reveal = "session";
    frame.dataset.glow = cue === "bonus" ? "rainbow" : "cyan";
    frame.classList.add("flash");
    reels.forEach((reel, i) => {
      const strip = makeStrip(i, to[i], 0);
      strip.children[1].classList.add("hit-lit");
      reel.classList.add("paid");
      reel.replaceChildren(strip);
    });
    // Only a verdict lights the guide. An ST story is still undecided.
    if (cue !== "chance") landed();
    if (active)
      timer = window.setTimeout(
        () => {
          if (cue === "chance") stopSample("reveal");
          release();
        },
        cue === "chance" ? 450 : 2870,
      );
  }
  function start(from: number[], cue: Reveal) {
    if (motion.matches || active) return;
    active = true;
    wheel.setAttribute("aria-busy", "true");
    frame.dataset.reveal = "align";
    frame.toggleAttribute("data-chance", cue === "chance");
    playSample("reveal");
    const to = revealPositions();
    // Alternate right–left–centre and centre–left–right without another draw.
    const rank = (from[0] + from[2]) % 2 ? [1, 2, 0] : [1, 0, 2];
    const durations = rank.map((place) => 820 + place * 90);
    reels.forEach((reel, i) => {
      const cells = revealDistance(from[i], to[i]);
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
              easing: "cubic-bezier(.25,.07,.64,.94)",
            },
            { transform: "translateY(" + (offset - 1.6) + "%)", offset: 0.9 },
            { transform: "translateY(" + offset + "%)" },
          ],
          { duration: durations[i], fill: "both" },
        ),
      );
    });
    timer = window.setTimeout(
      () => lockFlowers(to, cue),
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
    start,
    cancel,
    skip,
  };
}
