import { drawing, type Quality } from "./picture-quality.ts";

/** Milliseconds that a frame at 60 per second leaves for the graphics chip. */
const slow = 14;
/** Milliseconds from one look at a fence to the next. */
const often = 4;
/** A driver that never answers must not stop the picture. */
const patience = 250;
/** So many frames in time, one after another, make up for a late one. */
const steady = 120;
/** So many in time show that there is room for a sharper picture. */
const sure = 30;
/** Milliseconds without trouble before the picture gets sharper again. */
const calm = 20000;
/**
 * Milliseconds from one climb to the next. A load that comes and goes, or a
 * chip that is always a little too slow, would swing the quality all the time.
 */
const apart = 60000;
/** High quality only gives up what nobody can see, in one step. */
const lowest = { auto: 3, high: 1, light: 3 } satisfies Record<Quality, number>;

/** From this step on, the page takes more of the chip than its pictures do. */
const heavy = 2;
/** Ladders that went far down and are not back at the top yet. */
const spent = new Set<object>();
/**
 * Whether the page itself has to become lighter, because smaller pictures do
 * not save enough. It returns last, or it would change back and forth.
 */
export const lean = () =>
  drawing.quality === "light" || (drawing.quality === "auto" && spent.size > 0);

/**
 * Counts how many steps the picture is below the best. It drops quickly while
 * frames come late, waits until the load has passed, and then climbs back.
 */
export function createLadder(quality: () => Quality = () => drawing.quality) {
  let level = 0;
  let strikes = 0;
  let inTime = 0;
  let troubled = -Infinity;
  let climbed = -Infinity;
  let climbing = false;
  const own = {};
  return {
    get level() {
      return Math.min(level, lowest[quality()]);
    },
    /** A few late frames spread over many pictures are no reason to drop. */
    begin() {
      strikes = 0;
    },
    late(now: number) {
      inTime = 0;
      // A single one may come from anywhere.
      if (++strikes > 1) troubled = now;
      if (strikes < 3) return;
      strikes = 0;
      climbing = false;
      level = Math.min(level + 1, lowest[quality()]);
      if (level >= heavy) spent.add(own);
    },
    punctual(now: number) {
      if (++inTime >= steady) strikes = 0;
      if (!level || inTime < sure) return;
      if (!climbing) {
        if (now - troubled < calm || now - climbed < apart) return;
        climbed = now;
      }
      inTime = 0;
      climbing = --level > 0;
      if (!level) spent.delete(own);
    },
  };
}
export type Ladder = ReturnType<typeof createLadder>;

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
interface Pace {
  ladder: Ladder;
  /** Shares of the full width, from the best to the smallest. */
  scales: readonly [number, number, number, number];
  /** The share below which the eye would notice. */
  sharp: () => number;
  quality?: () => Quality;
  clock?: () => number;
  wait?: (next: () => void) => void;
}

/**
 * Finds out how long the graphics chip takes for a picture, and how large the
 * next one may be. The time between two frames would not tell: a phone that
 * saves power shows 30 a second with a chip that has nothing to do.
 */
export function pace(
  gl: Fences,
  {
    ladder,
    scales,
    sharp,
    quality = () => drawing.quality,
    clock = () => performance.now(),
    wait = (next) => void setTimeout(next, often),
  }: Pace,
) {
  let pending: { sync: WebGLSync; since: number; late: boolean } | undefined;

  function look() {
    if (!pending) return;
    const now = clock();
    const waited = now - pending.since;
    const done =
      gl.getSyncParameter(pending.sync, gl.SYNC_STATUS) === gl.SIGNALED;
    const fixed = quality() === "light";
    if (!done && waited > slow && !pending.late) {
      pending.late = true;
      if (!fixed) ladder.late(now);
    }
    if (!done && waited <= patience) return;
    // A busy page may look too late to tell when the chip was done.
    if (done && waited <= slow + often && !fixed) ladder.punctual(now);
    gl.deleteSync(pending.sync);
    pending = undefined;
  }
  function watch() {
    look();
    if (pending) wait(watch);
  }
  return {
    get scale() {
      const chosen = quality();
      if (chosen === "light") return scales[3];
      const scale = scales[ladder.level];
      return chosen === "high" ? Math.max(scale, Math.min(1, sharp())) : scale;
    },
    /** Whether the last picture is still being drawn. */
    busy() {
      look();
      return !!pending;
    },
    /** Follows the picture that was just drawn, unless one is under way. */
    sent() {
      if (pending) return;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) return;
      pending = { sync, since: clock(), late: false };
      wait(watch);
    },
  };
}
