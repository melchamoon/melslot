import type { Page } from "@playwright/test";
import { titleNames } from "../src/titles/titles.ts";
import { expect } from "./fixtures.ts";

interface Drawing {
  /** Nothing while a stand-in takes its place. */
  gl: WebGL2RenderingContext | null;
  /** Finished pictures. The first of each title only gets it ready. */
  pictures: number;
}
declare global {
  interface Window {
    titleDrawing?: Drawing;
  }
}

// Counts the finished pictures and keeps the last one readable.
function watchDrawing() {
  const proto = HTMLCanvasElement.prototype;
  proto.getContext = new Proxy(Reflect.get(proto, "getContext"), {
    apply(get, canvas, args: [string, WebGLContextAttributes?]) {
      if (!args[1]?.failIfMajorPerformanceCaveat)
        return Reflect.apply(get, canvas, args);
      const made = Reflect.apply(get, canvas, [
        args[0],
        {
          ...args[1],
          failIfMajorPerformanceCaveat: false,
          preserveDrawingBuffer: true,
        },
      ]);
      const gl = made instanceof WebGL2RenderingContext ? made : null;
      const drawing: Drawing = (window.titleDrawing = { gl, pictures: 0 });
      if (gl) {
        const bind = gl.bindFramebuffer.bind(gl);
        gl.bindFramebuffer = (target, buffer) => {
          bind(target, buffer);
          if (!buffer) drawing.pictures++;
        };
      }
      return gl;
    },
  });
}

// A driver that accepts every call and draws nothing.
function pretendDrawing() {
  const proto = HTMLCanvasElement.prototype;
  proto.getContext = new Proxy(Reflect.get(proto, "getContext"), {
    apply(get, canvas, args: [string, WebGLContextAttributes?]) {
      if (!args[1]?.failIfMajorPerformanceCaveat)
        return Reflect.apply(get, canvas, args);
      const drawing: Drawing = { gl: null, pictures: 0 };
      window.titleDrawing = drawing;
      const known = {
        canvas,
        isContextLost: () => false,
        getSyncParameter: () => undefined,
        bindFramebuffer(_: unknown, buffer: unknown) {
          if (!buffer) drawing.pictures++;
        },
      };
      return new Proxy(known, {
        get(own, key) {
          if (key in own) return Reflect.get(own, key);
          return /^[A-Z]/.test(String(key)) ? undefined : () => true;
        },
      });
    },
  });
}

/** Draws the titles on the graphics chip of this machine, if it has one. */
export const drawTitles = (page: Page) => page.addInitScript(watchDrawing);
/**
 * Lets the titles play on any machine, for a spec about their times, their
 * sounds and their cards. Their pictures stay empty.
 */
export const playTitles = (page: Page) => page.addInitScript(pretendDrawing);

export const pictures = (page: Page) =>
  page.evaluate(() => window.titleDrawing?.pictures ?? 0);
/** Every title has drawn its first picture, again for each new driver. */
export const readyTitles = (page: Page, drivers = 1) =>
  expect
    .poll(() => pictures(page), { timeout: 60000 })
    .toBe(titleNames.length * drivers);
/** Stops an installed clock. Getting the titles ready takes its timers. */
export async function freeze(page: Page) {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
}
