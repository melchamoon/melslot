import type { Reveal } from "./reveal-timing.ts";

export const guideDuration = 3000;
export const guideTone = {
  chance: "silver",
  session: "cyan",
  bonus: "rainbow",
} as const satisfies Record<Reveal, string>;
export type GuideTone = (typeof guideTone)[Reveal];

// All three milestones count from the same lever. A delayed landing or
// an expensive first canvas draw must not extend the sequence.
export function guideClock(
  onset: number,
  landing: number,
  actions: { flowers: () => void; release: () => void; play: () => void },
  now = () => performance.now(),
) {
  let origin = onset;
  let suspended: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const steps = [
    [landing, actions.flowers],
    [guideDuration - 130, actions.release],
    [guideDuration, actions.play],
  ] as const;
  let index = 0;
  const elapsed = () => Math.max(0, (suspended ?? now()) - origin);
  function schedule() {
    const step = steps[index];
    if (!step || suspended !== undefined) return;
    const [at, action] = step;
    timer = setTimeout(
      () => {
        index++;
        action();
        schedule();
      },
      Math.max(0, Math.ceil(at - elapsed())),
    );
  }
  function pause(hidden: boolean) {
    if (hidden === (suspended !== undefined) || index >= steps.length) return;
    if (hidden) {
      suspended = now();
      clearTimeout(timer);
    } else if (suspended !== undefined) {
      origin += now() - suspended;
      suspended = undefined;
      schedule();
    }
  }
  function cancel() {
    clearTimeout(timer);
    index = steps.length;
  }
  schedule();
  return {
    pause,
    cancel,
    elapsed,
    get paused() {
      return suspended !== undefined;
    },
  };
}
