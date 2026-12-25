// Pictures of the stages in the sky. A scene lists what it needs and keeps
// drawing without a picture until it has arrived.
import { asset } from "../files.ts";
import {
  stageHeight,
  stageWidth,
  type Painter,
  type Rgb,
  type Sprite,
} from "./gl.ts";

const files = {
  sea: "sky-sea.jpg",
  dusk: "sky-dusk.jpg",
  cloudA: "sky-cloud-a.webp",
  cloudB: "sky-cloud-b.webp",
  cloudC: "sky-cloud-c.webp",
  cloudD: "sky-cloud-d.webp",
  five: "sky-duo-five.webp",
  back: "sky-duo-back.webp",
  tube: "sky-tube.webp",
  shell: "sky-shell.webp",
  ride: "sky-duo-ride.webp",
  climbCall: "climb-call.webp",
  climbCloud: "climb-cloud.jpg",
  climbBlue: "climb-blue.webp",
  climbDusk: "climb-dusk.webp",
  climbStars: "climb-stars.webp",
  climbEarth: "climb-earth.webp",
  climbMoon: "climb-moon.webp",
} as const;
export type Art = keyof typeof files;
export const cloudArt = ["cloudA", "cloudB", "cloudC", "cloudD"] as const;

/** Packed files, two megabytes together. */
const packed = new Map<Art, Promise<Blob>>();
function fetchArt(name: Art) {
  let job = packed.get(name);
  if (!job) {
    job = fetch(asset("assets/" + files[name])).then((answer) => {
      if (!answer.ok) throw Error(name);
      return answer.blob();
    });
    // A failed transfer may be tried again by the next stage.
    job.catch(() => packed.delete(name));
    packed.set(name, job);
  }
  return job;
}
/**
 * Unpacks a picture away from the page. WebGL would unpack an image element
 * once more while the page waits, a fifth of a second for all that a stage
 * needs on a phone.
 */
async function unpack(name: Art) {
  try {
    const file = await fetchArt(name);
    return await createImageBitmap(file, { premultiplyAlpha: "premultiply" });
  } catch {
    const image = new Image();
    image.src = asset("assets/" + files[name]);
    await image.decode();
    return image;
  }
}
/** Unpacked pictures take megabytes, so they only wait for the next stage. */
const warm = new Map<Art, ReturnType<typeof unpack>>();
export function warmArt(names: readonly Art[]) {
  for (const name of names) {
    if (warm.has(name)) continue;
    const job = unpack(name);
    job.catch(() => warm.delete(name));
    warm.set(name, job);
  }
}

export function createGallery(painter: Painter) {
  const sprites = new Map<Art, Sprite>();
  const asked = new Set<Art>();
  return {
    ask(names: readonly Art[]) {
      return Promise.allSettled(
        names.map(async (name) => {
          if (asked.has(name)) return;
          asked.add(name);
          const job = warm.get(name) ?? unpack(name);
          warm.delete(name);
          const picture = await job;
          if (!painter.lost) {
            const { width, height } = picture;
            sprites.set(
              name,
              painter.whole(painter.load(picture, width, height)),
            );
          }
          if (picture instanceof ImageBitmap) picture.close();
        }),
      );
    },
    get: (name: Art) => sprites.get(name),
    clouds: () => cloudArt.flatMap((name) => sprites.get(name) ?? []),
  };
}
export type Gallery = ReturnType<typeof createGallery>;

/** Fills the stage with a picture, slid by up to its own margin. */
export function drawBackdrop(
  painter: Painter,
  sprite: Sprite | undefined,
  {
    x = 0,
    y = 0,
    scale = 1.06,
    alpha = 1,
    tint,
  }: {
    x?: number;
    y?: number;
    scale?: number;
    alpha?: number;
    tint?: Rgb;
  } = {},
) {
  if (!sprite) return;
  painter.draw(sprite, {
    x: stageWidth / 2 + x,
    y: stageHeight / 2 + y,
    width: stageWidth * scale,
    height: stageHeight * scale,
    alpha,
    tint,
  });
}
