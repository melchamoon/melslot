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

const decoded = new Map<Art, Promise<HTMLImageElement>>();
function decode(name: Art) {
  let job = decoded.get(name);
  if (!job) {
    const image = new Image();
    image.src = asset("assets/" + files[name]);
    job = image.decode().then(() => image);
    // A failed transfer may be tried again by the next stage.
    job.catch(() => decoded.delete(name));
    decoded.set(name, job);
  }
  return job;
}
export const warmArt = (names: readonly Art[]) =>
  Promise.allSettled(names.map(decode));

export function createGallery(painter: Painter) {
  const sprites = new Map<Art, Sprite>();
  const asked = new Set<Art>();
  return {
    ask(names: readonly Art[]) {
      return Promise.allSettled(
        names.map(async (name) => {
          if (asked.has(name)) return;
          asked.add(name);
          const image = await decode(name);
          if (painter.lost) return;
          const { naturalWidth, naturalHeight } = image;
          const texture = painter.load(image, naturalWidth, naturalHeight);
          sprites.set(name, painter.whole(texture));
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
