// One canvas of the glass with its world. The stages in the sky fill the glass
// with it, and DUAL BONUS lays it over the film.
import { drawing } from "../picture-quality.ts";
import type { Words } from "./faces.ts";
import { pressed } from "./press.ts";
import * as sound from "./sound.ts";
import { createWorld, type World } from "./world.ts";

// A drawn frame reaches the eye about this much later, in ms.
const lag = 30;
/** The picture shrinks to this share in three steps. */
const smallest = 0.75 ** 3;
/** The browser may take the picture away. Do not insist forever. */
let losses = 0;
/** Canvases between two stages, by whether the page behind stays in sight. */
const resting = new Map<boolean, HTMLCanvasElement>();
function takeCanvas(clear: boolean) {
  const rested = resting.get(clear);
  resting.delete(clear);
  if (rested && !rested.getContext("webgl2")?.isContextLost()) return rested;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

type Look = {
  words: Words;
  /** The page behind the canvas stays in sight. */
  clear?: boolean;
  beat: () => { phase: number; ms: number };
  /** The pictures are gone. This glass is of no use any more. */
  lost: () => void;
};

export function openGlass(
  layer: HTMLElement,
  { words, clear = false, beat, lost }: Look,
) {
  if (losses > 2) return undefined;
  const canvas = takeCanvas(clear);
  const { playAt, strike, hush, mute } = sound;
  const world = createWorld(
    canvas,
    { playAt, strike, hush, mute, held: pressed, beat },
    words,
    clear,
  );
  if (!world) return undefined;
  layer.prepend(canvas);
  // Sharp on a phone, and never more pixels than the pictures have.
  let paced = 1;
  const wanted = () =>
    ({ auto: paced, high: 1, light: smallest })[drawing.quality];
  let quality = wanted();
  // The layer fills its parent, and has no size while it is still hidden.
  const room = layer.parentElement ?? layer;
  const resize = () => {
    quality = wanted();
    const scale = Math.min(2.5, devicePixelRatio) * quality;
    world.painter.resize(Math.min(1280, room.clientWidth * scale || 780));
  };
  const size = new ResizeObserver(resize);
  size.observe(room);
  let clock = 0;
  let slow = 0;
  const open = new AbortController();
  const onLost = () => {
    losses++;
    lost();
  };
  canvas.addEventListener("webglcontextlost", onLost, { signal: open.signal });
  return {
    canvas,
    world,
    /** A slow device gets a smaller picture instead of a slow one. */
    pace(now: number) {
      const gap = now - clock;
      clock = now;
      slow = Math.max(0, slow + (gap > 26 && gap < 200 ? 1 : -0.5));
      if (drawing.quality !== "auto") slow = 0;
      if (slow > 24 && paced > smallest) {
        slow = 0;
        paced *= 0.75;
      }
      if (quality !== wanted()) resize();
    },
    close() {
      open.abort();
      size.disconnect();
      canvas.remove();
      delete canvas.dataset.ready;
      if (!world.painter.lost) resting.set(clear, canvas);
      world.dispose();
    },
  };
}
export type Glass = NonNullable<ReturnType<typeof openGlass>>;

/** Brings the stage clock up to a moment, also between two frames. */
export function sync(world: World, now = performance.now()) {
  return world.advance(Math.max(world.time, now / 1000), now + lag);
}
