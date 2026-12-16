// The engine owns the new total even while the screen plays the reveal.
export const travelMs = 440;
export const skyIntroMs = 500;

type Frame = {
  total?: number;
  gain?: number;
  phase: "still" | "flight" | "arrival" | "intro" | "reveal";
};

export function blueCounter(paint: (frame: Frame) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sky: { total: number; gain: number; flying: boolean } | undefined;

  function show(total?: number) {
    clearTimeout(timer);
    timer = undefined;
    sky = undefined;
    paint({ total, phase: "still" });
  }

  function showSky(total: number, gain: number, animate: boolean) {
    clearTimeout(timer);
    sky = { total, gain, flying: false };
    paint({ total: total - gain, gain, phase: animate ? "intro" : "reveal" });
    timer = animate
      ? setTimeout(() => {
          timer = undefined;
          paint({ total: total - gain, gain, phase: "reveal" });
        }, skyIntroMs)
      : undefined;
  }

  function advanceSky(fly: boolean) {
    if (!sky) return false;
    if (sky.flying) return true;
    const { total, gain } = sky;
    if (!fly) {
      show(total);
      return true;
    }
    clearTimeout(timer);
    sky.flying = true;
    paint({ total: total - gain, gain, phase: "flight" });
    timer = setTimeout(() => {
      timer = undefined;
      sky = undefined;
      paint({ total, phase: "arrival" });
    }, travelMs);
    return true;
  }

  return {
    show,
    showSky,
    advanceSky,
    settle() {
      if (sky) show(sky.total);
    },
  };
}
