import { gainIntroSeconds } from "./sample-bank.ts";

// The engine owns the new total even while the screen plays the reveal.
export const travelMs = 440;
export const skyIntroMs = gainIntroSeconds * 1000;

type Frame = {
  total?: number;
  gain?: number;
  phase: "still" | "flight" | "arrival" | "intro" | "reveal";
};

type Flight = {
  total: number;
  timer: ReturnType<typeof setTimeout>;
  onResult?: () => void;
};

export function blueCounter(
  paint: (frame: Frame) => void,
  introMs = skyIntroMs,
) {
  let pending: Flight | undefined;
  let sky: { total: number; gain: number; flying: boolean } | undefined;

  function finish(land: boolean, audible: boolean) {
    if (!pending) return;
    const { timer, total, onResult } = pending;
    pending = undefined;
    clearTimeout(timer);
    paint({
      total,
      phase: land ? "arrival" : "still",
    });
    if (audible) onResult?.();
  }

  function show(
    total: number | undefined,
    gain: number | undefined,
    fly: boolean,
    onResult?: () => void,
  ) {
    clearTimeout(pending?.timer);
    pending = undefined;
    sky = undefined;
    if (total == null || !gain || !fly) {
      paint({ total, gain, phase: "still" });
      if (total != null && gain) onResult?.();
      return;
    }

    // For consecutive fast stops this is also the previous target. Never
    // queue animations or derive a balance from a half-finished display.
    paint({ total: total - gain, gain, phase: "flight" });
    pending = {
      total,
      onResult,
      timer: setTimeout(() => finish(true, true), travelMs),
    };
  }

  function showSky(total: number, gain: number, animate: boolean) {
    clearTimeout(pending?.timer);
    pending = undefined;
    sky = { total, gain, flying: false };
    paint({ total: total - gain, gain, phase: animate ? "intro" : "reveal" });
    if (animate)
      pending = {
        total,
        timer: setTimeout(() => {
          pending = undefined;
          paint({ total: total - gain, gain, phase: "reveal" });
        }, introMs),
      };
  }

  function advanceSky(fly: boolean) {
    if (!sky) return false;
    if (sky.flying) return true;
    const { total, gain } = sky;
    clearTimeout(pending?.timer);
    pending = undefined;
    if (!fly) {
      sky = undefined;
      paint({ total, phase: "still" });
      return true;
    }
    sky.flying = true;
    paint({ total: total - gain, gain, phase: "flight" });
    pending = {
      total,
      timer: setTimeout(() => {
        sky = undefined;
        finish(true, false);
      }, travelMs),
    };
    return true;
  }

  return {
    show,
    showSky,
    advanceSky,
    settle() {
      if (sky) {
        const { total } = sky;
        sky = undefined;
        clearTimeout(pending?.timer);
        pending = undefined;
        paint({ total, phase: "still" });
      } else finish(false, false);
    },
    // The payout lever can beat the last animation to the finish line.
    pay: () => finish(false, true),
    mute() {
      if (pending) delete pending.onResult;
    },
  };
}
