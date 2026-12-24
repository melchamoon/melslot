import type { Quality } from "../picture-quality.ts";

/** Longer than a frame at 60 per second leaves for drawing. */
const slow = 14;
/** A driver that never answers must not stop the title. */
const patience = 250;
const smallest = 0.5;
const scales = [1, 0.8, 0.64, smallest];
/** So many frames in time, one after another, call for a sharper picture. */
const steady = 120;
/** A chip that keeps failing is tried again about once a minute. */
const longest = steady * 32;

type Fences = Pick<
  WebGL2RenderingContext,
  | "fenceSync"
  | "flush"
  | "getSyncParameter"
  | "deleteSync"
  | "SYNC_GPU_COMMANDS_COMPLETE"
  | "SYNC_STATUS"
  | "SIGNALED"
>;

/**
 * Keeps a title in step with its fanfare on a slow graphics chip. A frame
 * waits for the one before it, and the resolution drops when that keeps taking
 * too long. It comes back step by step, since another page may have kept the
 * chip busy for a while. The next title starts from the resolution that worked.
 * In high quality the picture only gives up what nobody can see.
 */
export function pace(
  gl: Fences,
  quality: () => Quality = () => "auto",
  /** The resolution below which the eye would notice. */
  sharp = () => 1,
) {
  let level = 0;
  let pending: { sync: WebGLSync; since: number; late: boolean } | undefined;
  let strikes = 0;
  let inTime = 0;
  let needed = steady;
  /** The last step up still has to prove itself. */
  let trial = false;

  function late() {
    inTime = 0;
    if (++strikes < 3) return;
    strikes = 0;
    // Try less often, or a slow chip would stutter again and again.
    if (trial) needed = Math.min(longest, needed * 2);
    trial = false;
    level = Math.min(quality() === "high" ? 1 : scales.length - 1, level + 1);
  }
  function punctual() {
    if (++inTime >= steady) strikes = 0;
    if (inTime < needed) return;
    inTime = 0;
    if (trial) needed = steady;
    trial = level > 0;
    if (trial) level--;
  }
  return {
    get scale() {
      const chosen = quality();
      if (chosen === "auto") return scales[level];
      if (chosen === "light") return smallest;
      return Math.max(scales[Math.min(level, 1)], Math.min(1, sharp()));
    },
    /** A few late frames spread over many titles are no reason to drop. */
    begin() {
      strikes = 0;
    },
    /** Whether the last frame is still being drawn. */
    busy(now: number) {
      if (!pending) return false;
      const waited = now - pending.since;
      const done =
        gl.getSyncParameter(pending.sync, gl.SYNC_STATUS) === gl.SIGNALED;
      if (done || waited > patience) {
        if (done && !pending.late && quality() !== "light") punctual();
        gl.deleteSync(pending.sync);
        pending = undefined;
        return false;
      }
      if (waited > slow && !pending.late) {
        pending.late = true;
        if (quality() !== "light") late();
      }
      return true;
    },
    sent(now: number) {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      pending = sync ? { sync, since: now, late: false } : undefined;
    },
  };
}
