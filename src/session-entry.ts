// The title and flash settle while thirteen particles rise along the sides
// of the portrait until the next result.
const dots = [
  [5, 50, 1.3],
  [12, 70, 0.85],
  [8, 82, 1.6],
  [17, 56, 0.95],
  [4, 29, 0.8],
  [91, 44, 1.4],
  [95, 73, 1.7],
  [87, 65, 0.9],
  [91, 86, 0.9],
  [82, 54, 1.1],
  [16, 91, 0.8],
  [6, 65, 0.7],
  [96, 31, 0.75],
] as const;

const progress = (t: number, start: number, duration: number) =>
  Math.min(1, Math.max(0, (t - start) / duration));

export function playSessionEntry(
  award: HTMLElement,
  band: HTMLElement,
  fresh: boolean,
  handoff: boolean,
  current: () => boolean,
) {
  const dust = document.createElement("section");
  dust.className = "entry-dust";
  dust.setAttribute("aria-hidden", "true");
  const particles = dots.map(([x, y, width]) => {
    const dot = document.createElement("i");
    dot.style.left = x + "%";
    dot.style.top = y + "%";
    dot.style.width = dot.style.height = width + "cqw";
    dust.append(dot);
    return dot;
  });
  award.insertBefore(dust, band);
  const main = award.closest("main")!;
  let revealed = false;
  let titleSettled = false;
  const paint = (t: number) => {
    revealed ||= t >= 1000 || main.hasAttribute("data-calm");
    const revealTime = revealed ? 1000 : t;
    if (!titleSettled) {
      const x = progress(revealTime, 35, 305);
      band.style.opacity = String(x);
      band.style.scale = String(1 + 0.25 * (1 - x) ** 3);
      award.style.setProperty(
        "--entry-brightness",
        String(1 + 0.43 * Math.sin(Math.PI * progress(revealTime, 0, 280))),
      );
      award.style.setProperty(
        "--entry-shade",
        String(handoff ? 1 : progress(revealTime, 0, 180)),
      );
      titleSettled = x === 1;
    }
    for (const [i, dot] of particles.entries()) {
      const start = 90 + 23 * i;
      const phase = (t - start) / 1000 + 2 * i;
      dot.style.opacity = String(
        progress(revealTime, start, 240) * (0.68 + 0.25 * Math.sin(2 * phase)),
      );
      const dx = 1.5 * Math.sin(phase);
      const y = dots[i][1];
      // Rise by 18% of the LCD height each second. Wrap only after the
      // particle and its glow have left the screen, with 10% padding.
      const top = 110 - ((110 - y + 0.018 * t) % 120);
      dot.style.translate = dx + "cqw " + (top - y) + "cqh";
    }
  };
  let frame = 0;
  const onset = performance.now();
  const initial = fresh && !main.hasAttribute("data-calm") ? 0 : 1000;
  const tick = (now: number) => {
    if (!current()) return;
    paint(initial + Math.max(0, now - onset));
    frame = requestAnimationFrame(tick);
  };
  paint(initial);
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    dust.remove();
    band.style.removeProperty("opacity");
    band.style.removeProperty("scale");
    award.style.removeProperty("--entry-brightness");
    award.style.removeProperty("--entry-shade");
  };
}
