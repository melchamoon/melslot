// Only the visible total waits for the flying increment. The engine already
// owns the new total, so no callback can add a second time or delay a stop.
export const travelMs = 440;

type Frame = {
  total?: number;
  gain?: number;
  phase: "still" | "flight" | "arrival";
};

type Flight = {
  total: number;
  timer: ReturnType<typeof setTimeout>;
  onResult?: () => void;
};

export function blueCounter(paint: (frame: Frame) => void) {
  let pending: Flight | undefined;

  function finish(land: boolean, audible: boolean) {
    if (!pending) return;
    const { timer, total, onResult } = pending;
    pending = undefined;
    clearTimeout(timer);
    paint({ total, phase: land ? "arrival" : "still" });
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

  return {
    show,
    settle: () => finish(false, false),
    // The payout lever can beat the last animation to the finish line.
    pay: () => finish(false, true),
    mute() {
      if (pending) delete pending.onResult;
    },
  };
}
