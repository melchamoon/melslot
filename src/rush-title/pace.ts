/** Longer than a frame at 60 per second leaves for drawing. */
const slow = 14;
/** A driver that never answers must not stop the title. */
const patience = 250;
const smallest = 0.5;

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
 * too long. The next title starts from the resolution that worked.
 */
export function pace(gl: Fences) {
  let scale = 1;
  let pending: { sync: WebGLSync; since: number; late: boolean } | undefined;
  let strikes = 0;
  return {
    get scale() {
      return scale;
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
        gl.deleteSync(pending.sync);
        pending = undefined;
        return false;
      }
      if (waited > slow && !pending.late) {
        pending.late = true;
        if (++strikes === 3) {
          strikes = 0;
          scale = Math.max(smallest, scale * 0.8);
        }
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
