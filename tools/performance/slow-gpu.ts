// This function runs inside the page. Playwright sends its source, so it cannot
// use anything from outside its own body.
/** What one press leads to, in work that is the same on every chip. */
export interface PressCost {
  action: string;
  /** Screens that are painted to put the page together, for every picture. */
  screens?: number;
  /** What the canvases draw at some moments after the press. */
  pictures: {
    /** Pictures of the same moment are drawn one after another. */
    moment: number;
    since: number;
    place: string;
    /** Pixels of the first pass. */
    drawn: number;
    /** Multiply-adds of the reference shader that take as long. */
    effort: number;
  }[];
}
/** Another app or the heat takes the chip away for a while, again and again. */
export interface Load {
  /** Milliseconds from one spell to the next, and how long it lasts. */
  every: number;
  lasts: number;
  /** How much longer everything takes meanwhile. */
  times: number;
}
export interface SlowGpu {
  /** Costs in high quality and in light quality. */
  high: PressCost[];
  light: PressCost[];
  /** Milliseconds for one multiply-add, and to paint one screen. */
  perEffort: number;
  perScreen: number;
  /** Milliseconds between two pictures of the screen. */
  refresh: number;
  load?: Load;
  /** This machine shows too few pictures itself, so a timer sets the pace. */
  timer: boolean;
}
/** How sharp the pictures of a canvas were, until that changed. */
export interface Look {
  at: number;
  /** The titles and the stages in the sky are paced on their own. */
  kind: "title" | "sky";
  /** Pixels for each CSS pixel. */
  density: number;
  pictures: number;
}
export interface Played {
  /** When each picture was begun and when the chip had it done. */
  shown: [begun: number, done: number][];
  /** Refreshes without a picture, because the chip was still busy. */
  missed: number[];
  looks: Look[];
  /** When the page began (true) or ended being put together more lightly. */
  lean: [at: number, on: boolean][];
  /** Pictures of a canvas that was never measured. */
  unknown: number;
}
declare global {
  interface Window {
    played?: Played;
  }
}

/**
 * Lets the page believe that its pictures take as long as on the phone. The
 * real chip draws them at once, but fences only report a picture after the
 * time it was measured to take, and the page is not asked for the next one
 * while more than one is waiting. So the game slows down and lowers its quality
 * as it would on the phone, without keeping this machine busy.
 */
export function slowDownGpu({
  high,
  light,
  perEffort,
  perScreen,
  refresh,
  load,
  timer,
}: SlowGpu) {
  const played: Played = {
    ...{ shown: [], missed: [], looks: [], lean: [] },
    unknown: 0,
  };
  window.played = played;
  let press = -1;
  let pressed = 0;
  let began: number | undefined;
  new PerformanceObserver((list) => {
    for (const { name, startTime } of list.getEntries()) {
      if (!name.startsWith("input:")) continue;
      press++;
      pressed = startTime;
      began ??= startTime;
    }
  }).observe({ type: "mark", buffered: true });

  /** When the chip will have done all that it was asked to do. */
  let free = 0;
  function submit(ms: number) {
    const now = performance.now();
    const spell =
      load && began !== undefined && (now - began) % load.every < load.lasts;
    free = Math.max(now, free) + ms * (spell ? load.times : 1);
  }

  /** The picture at a moment, between the two that were measured around it. */
  function measured(costs: readonly PressCost[], place: string, since: number) {
    const own = costs[press]?.pictures.filter((one) => one.place === place);
    const all = own?.length
      ? own
      : costs
          .flatMap(({ pictures }) => pictures)
          .filter((one) => one.place === place)
          .toSorted((a, b) => a.effort - b.effort);
    if (!own?.length) return all.length ? all[all.length >> 1] : undefined;
    const next = all.findIndex((one) => one.since >= since);
    if (next === -1) return all[all.length - 1];
    if (!next) return all[0];
    const [a, b] = [all[next - 1], all[next]];
    const share = (since - a.since) / (b.since - a.since || 1);
    const mix = (from: number, to: number) => from + (to - from) * share;
    return { drawn: mix(a.drawn, b.drawn), effort: mix(a.effort, b.effort) };
  }
  function effortOf(place: string, drawn: number) {
    const since = performance.now() - pressed;
    const sharp = measured(high, place, since);
    const small = measured(light, place, since);
    const known = sharp ?? small;
    if (!known) {
      played.unknown++;
      return 0;
    }
    // Some passes keep their size in every quality.
    const slope =
      sharp && small && sharp.drawn > small.drawn * 1.1
        ? Math.max(0, sharp.effort - small.effort) / (sharp.drawn - small.drawn)
        : known.effort / known.drawn;
    return Math.max(0, known.effort + slope * (drawn - known.drawn));
  }

  let across: number | undefined;
  const last = new Map<Look["kind"], Look>();
  function look(place: string, width: number) {
    across ??= document.querySelector(".lcd")?.clientWidth || 1;
    const kind = ["skyView", "driveNotes"].includes(place) ? "sky" : "title";
    const density = width / across;
    const before = last.get(kind);
    if (before && Math.abs(before.density / density - 1) < 0.02) {
      before.pictures++;
      return;
    }
    const next = { at: performance.now(), kind, density, pictures: 1 } as const;
    const kept = { ...next };
    last.set(kind, kept);
    played.looks.push(kept);
  }

  const proto = WebGL2RenderingContext.prototype;
  type Methods = Pick<
    WebGL2RenderingContext,
    "viewport" | "fenceSync" | "getSyncParameter"
  >;
  const wrap = <Name extends keyof Methods>(
    name: Name,
    around: (
      gl: WebGL2RenderingContext,
      args: Parameters<Methods[Name]>,
      run: () => ReturnType<Methods[Name]>,
    ) => ReturnType<Methods[Name]>,
  ) => {
    const method: Methods[Name] = Reflect.get(proto, name);
    Object.defineProperty(proto, name, {
      value(this: WebGL2RenderingContext, ...args: Parameters<Methods[Name]>) {
        return around(this, args, () => Reflect.apply(method, this, args));
      },
    });
  };
  // The first pass of a picture tells its size. The cost has to be known by the
  // time the game asks for a fence, which is before the end of the task.
  const drawing = new Set<WebGL2RenderingContext>();
  wrap("viewport", (gl, [, , width, height], run) => {
    const { canvas } = gl;
    if (
      !drawing.has(gl) &&
      canvas instanceof HTMLCanvasElement &&
      canvas.isConnected
    ) {
      drawing.add(gl);
      queueMicrotask(() => drawing.delete(gl));
      const place =
        canvas.closest("[id]")?.id ||
        canvas.parentElement?.className ||
        "canvas";
      submit(effortOf(place, width * height) * perEffort);
      look(place, width);
    }
    run();
  });
  const due = new WeakMap<WebGLSync, number>();
  wrap("fenceSync", (_, __, run) => {
    const sync = run();
    if (sync) due.set(sync, free);
    return sync;
  });
  wrap("getSyncParameter", (gl, [sync], run) => {
    const found = run();
    return found === gl.SIGNALED && performance.now() < (due.get(sync) ?? 0)
      ? gl.UNSIGNALED
      : found;
  });

  const native = requestAnimationFrame.bind(window);
  let waiting = new Map<number, FrameRequestCallback>();
  let running = new Map<number, FrameRequestCallback>();
  let count = 0;
  window.requestAnimationFrame = (callback) => {
    waiting.set(++count, callback);
    return count;
  };
  window.cancelAnimationFrame = (id) => {
    waiting.delete(id);
    running.delete(id);
  };
  const screensNow = () => {
    // The page tells when it is put together as in light quality.
    const lean = !!document.querySelector("main[data-lean]");
    const costs = lean ? light : high;
    if (lean !== (played.lean.at(-1)?.[1] ?? false))
      played.lean.push([performance.now(), lean]);
    const known = costs[press]?.screens;
    if (known !== undefined) return known;
    const all = costs.flatMap(({ screens }) => screens ?? []);
    return all.toSorted((a, b) => a - b)[all.length >> 1] ?? 0;
  };
  let turn = 0;
  function picture(now: number) {
    // A refresh of 30 Hz leaves out every other one of this machine.
    if (now - turn < refresh - 4) return;
    turn = now;
    // One picture may wait while the chip is busy with the one before.
    if (free - now > refresh) {
      played.missed.push(now);
      return;
    }
    running = waiting;
    waiting = new Map();
    for (const [id, callback] of running) {
      if (!running.has(id)) continue;
      try {
        callback(now);
      } catch (error) {
        reportError(error);
      }
    }
    submit(screensNow() * perScreen);
    played.shown.push([now, free]);
  }
  if (timer) {
    const first = performance.now();
    const step = () => {
      const now = performance.now();
      picture(now);
      const next = Math.floor((now - first) / refresh + 1) * refresh + first;
      setTimeout(step, next - performance.now());
    };
    step();
  } else {
    const step = (now: number) => {
      native(step);
      picture(now);
    };
    native(step);
  }
}
