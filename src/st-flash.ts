const flashes = {
  chance: { iterations: 1, duration: 150 },
  move: { iterations: 4, duration: 100 },
} as const;

export function flashScreen(light: HTMLElement, kind: keyof typeof flashes) {
  const { iterations, duration } = flashes[kind];
  // Hold the peak for one frame and fade over the rest of the pulse.
  return light.animate(
    [
      { opacity: 0.8 },
      { opacity: 0.8, offset: 17 / duration, easing: "ease-out" },
      { opacity: 0, offset: 0.8 },
      { opacity: 0 },
    ],
    { id: "st-" + kind + "-flash", duration, iterations },
  );
}
