import type { Reveal } from "./reveal-timing.ts";
import type { FreezeColor } from "./engine/types.ts";

export const driveStrike = 400 + 2000;
export const driveEntryDuration = 4000;
export const guideDuration = 3000;
export const reelFlashDuration = 2500;
const reelReleaseDuration = 130;
export const guideTone = {
  chance: "silver",
  session: "cyan",
  bonus: "rainbow",
} as const satisfies Record<Reveal, string>;
// White is reserved for the LIVE JUDGE reverse spin.
export type GuideTone = (typeof guideTone)[Reveal] | FreezeColor | "white";
// The lever freeze of a session moves the reels one cell down, then holds
// them still for 2.5 s before they spin or turn back into the line.
export const freezeStep = 200;
export const freezeDuration = freezeStep + 2500;

// The rainbow cue already has a landing accent in its jackpot recording.
export function flowerAccent(cue: Reveal, reduced: boolean) {
  return !reduced && (cue === "chance" || cue === "session")
    ? "rise"
    : undefined;
}

// Landing follows the audio cue. Glass goes dark after three seconds,
// while the reel lights keep a full 25 cycles from that landing.
export function guideClock(
  onset: number,
  landing: number,
  actions: {
    flowers: () => void;
    glassOff: () => void;
    release: () => void;
    play: () => void;
  },
  now = () => performance.now(),
) {
  const release = landing + reelFlashDuration;
  return reelClock(
    onset,
    [
      [landing, actions.flowers],
      [guideDuration, actions.glassOff],
      [release, actions.release],
      [release + reelReleaseDuration, actions.play],
    ],
    now,
  );
}

// Flower and seven presentations obey the same hide/resume/cancel contract.
export function reelClock(
  onset: number,
  steps: ReadonlyArray<readonly [number, () => void]>,
  now = () => performance.now(),
) {
  let origin = onset;
  let suspended: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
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
