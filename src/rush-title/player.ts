import { element } from "../dom.ts";
import { shaking } from "./effects.ts";
import { encore } from "./encore.ts";
import { drawsInSoftware } from "./gl.ts";
import { shapes } from "./glyphs.ts";
import { live } from "./live.ts";
import { clamp } from "./math.ts";
import { pace } from "./pace.ts";
import { createRenderer } from "./renderer.ts";
import type { Scene } from "./stage.ts";
import { upper } from "./upper.ts";

export const titles = { live, encore, upper } satisfies Record<string, Scene>;
export type TitleName = keyof typeof titles;
const names: readonly TitleName[] = ["live", "encore", "upper"];

const lcd = element(".lcd");
const canvas = document.createElement("canvas");
canvas.setAttribute("aria-hidden", "true");
const widest = 1600;
type Draw = (t: number, calm: boolean) => void;
let ready: Partial<Record<TitleName, Draw>> = {};
let clock: ReturnType<typeof pace> | undefined;
// A context can be lost and restored while its titles are still being built.
let build = 0;

function resize() {
  const pixels = lcd.clientWidth * devicePixelRatio;
  const width = Math.min(widest, Math.round(pixels) || widest);
  if (canvas.width === width) return;
  canvas.width = width;
  canvas.height = Math.round((width * 9) / 16);
}

async function prepare(gl: WebGL2RenderingContext) {
  const own = ++build;
  const renderer = await createRenderer(gl);
  if (!renderer || own !== build) return;
  const timing = (clock = pace(gl));
  const letters = names.flatMap((name) => titles[name].words).join("");
  for await (const { character, ...shape } of shapes(letters)) {
    if (own !== build) return;
    renderer.add(character, shape);
    for (const name of names) {
      const { compose, shakes, words } = titles[name];
      if (ready[name] || !renderer.has(words)) continue;
      const paint = compose(renderer.stage);
      const draw: Draw = (time, calm) =>
        renderer.frame(() => paint(time), {
          time,
          calm,
          shake: calm ? { x: 0, y: 0 } : shaking(time, shakes),
          scale: timing.scale,
        });
      // The driver finishes its programs on their first use. Use them now
      // instead of on the lever.
      resize();
      draw(1, false);
      ready[name] = draw;
    }
  }
}

/** Gets the titles ready in the background. Until then they are plain text. */
export function prepareTitles() {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    // Software drawing could not keep up with the fanfare.
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl || drawsInSoftware(gl)) return;
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    build++;
    ready = {};
    // Uncovers the plain words.
    canvas.remove();
  });
  canvas.addEventListener("webglcontextrestored", () => void prepare(gl));
  void prepare(gl);
}

// The stage behind shakes with the letters, a little less than they do. It
// grows just enough to keep its edges out of sight.
function tremble({ seconds, shakes }: Scene, onset: number) {
  const share = 0.6;
  const frames = Math.round(seconds * 60);
  const keyframes = Array.from({ length: frames + 1 }, (_, i) => {
    const { x, y, force } = shaking((i / frames) * seconds, shakes);
    const move = `${(x * share * 100) / 16}%, ${(-y * share * 100) / 9}%`;
    const scale = 1 + (2 * force * share) / 9;
    return { transform: `translate(${move}) scale(${scale})` };
  });
  // Added on top of any camera move.
  const animation = lcd
    .querySelector("#backdrop")
    ?.animate(keyframes, { duration: seconds * 1000, composite: "add" });
  if (animation) animation.currentTime = performance.now() - onset;
  return animation;
}

/**
 * Plays a title from the moment of its fanfare, or holds one picture of it
 * where motion is unwelcome. Returns nothing while the title is not ready.
 */
export function playTitle(name: TitleName, onset: number, calm: boolean) {
  const draw = ready[name];
  if (!draw) return undefined;
  const scene = titles[name];
  resize();
  if (calm) {
    draw(scene.pose, true);
    return { canvas, stop() {} };
  }
  let request = 0;
  const step = (now: number) => {
    // The context is gone.
    if (ready[name] !== draw) return;
    const t = clamp((now - onset) / 1000, 0, scene.seconds);
    const over = t === scene.seconds;
    if (!over) request = requestAnimationFrame(step);
    if (!over && clock?.busy(now)) return;
    draw(t, false);
    clock?.sent(now);
  };
  // The canvas still holds the picture of the title before.
  draw(0, false);
  clock?.begin();
  request = requestAnimationFrame(step);
  const shake = tremble(scene, onset);
  return {
    canvas,
    stop() {
      cancelAnimationFrame(request);
      shake?.cancel();
    },
  };
}
