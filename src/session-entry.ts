// The song-success card uses one elapsed clock for the title, flash and
// thirteen fixed particles. Keep the finished frame until the next result.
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
  const paint = (t: number) => {
    const x = progress(t, 35, 305);
    band.style.opacity = String(x);
    band.style.scale = String(1 + 0.25 * (1 - x) ** 3);
    award.style.setProperty(
      "--entry-brightness",
      String(1 + 0.43 * Math.sin(Math.PI * progress(t, 0, 280))),
    );
    award.style.setProperty(
      "--entry-shade",
      String(handoff ? 1 : progress(t, 0, 180)),
    );
    for (const [i, dot] of particles.entries()) {
      const start = 90 + 23 * i;
      const u = progress(t, start, 1000 - start);
      dot.style.opacity = String(
        progress(t, start, 240) * (0.68 + 0.25 * Math.sin(4 * u + 2 * i)),
      );
      dot.style.translate =
        1.5 * Math.sin(2 * i) * u + "cqw " + (1 - u) * (3 + (i % 4)) + "cqw";
    }
  };
  let frame = 0;
  const main = award.closest("main")!;
  const onset = performance.now();
  const tick = (now: number) => {
    if (!current()) return;
    const t = main.hasAttribute("data-calm")
      ? 1000
      : Math.min(1000, Math.max(0, now - onset));
    paint(t);
    if (t < 1000) frame = requestAnimationFrame(tick);
  };
  if (fresh && !main.hasAttribute("data-calm")) {
    paint(0);
    frame = requestAnimationFrame(tick);
  } else paint(1000);

  return () => {
    cancelAnimationFrame(frame);
    dust.remove();
    band.style.removeProperty("opacity");
    band.style.removeProperty("scale");
    award.style.removeProperty("--entry-brightness");
    award.style.removeProperty("--entry-shade");
  };
}
