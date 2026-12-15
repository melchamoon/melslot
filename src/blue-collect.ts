import { skyIntroSeconds } from "./sample-bank.ts";

// The engine owns the new total even while the screen plays the reveal.
export const travelMs = 440;
export const skyIntroMs = skyIntroSeconds * 1000;

type Frame = {
  total?: number;
  gain?: number;
  phase: "still" | "flight" | "arrival" | "intro" | "reveal";
};

type Flight = {
  total: number;
  timer: ReturnType<typeof setTimeout>;
  onResult?: () => void;
  gain?: number;
};

export function blueCounter(paint: (frame: Frame) => void) {
  let pending: Flight | undefined;

  function finish(land: boolean, audible: boolean) {
    if (!pending) return;
    const { timer, total, onResult, gain } = pending;
    pending = undefined;
    clearTimeout(timer);
    paint({
      total,
      gain: land ? gain : undefined,
      phase: land ? (gain ? "reveal" : "arrival") : "still",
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

  function showSky(total: number, gain: number) {
    clearTimeout(pending?.timer);
    paint({ total: total - gain, phase: "intro" });
    pending = {
      total,
      gain,
      timer: setTimeout(() => finish(true, false), skyIntroMs),
    };
  }

  function advanceSky() {
    if (!pending?.gain) return false;
    // The next wager uses the settled total. Keep the reveal on its
    // original clock if the player pulls again during the introduction.
    paint({ total: pending.total, phase: "intro" });
    return true;
  }

  return {
    show,
    showSky,
    advanceSky,
    settle: () => finish(false, false),
    // The payout lever can beat the last animation to the finish line.
    pay: () => finish(false, true),
    mute() {
      if (pending) delete pending.onResult;
    },
  };
}
