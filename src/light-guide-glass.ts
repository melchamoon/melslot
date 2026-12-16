import { layer } from "./light-guide-finish.ts";
import { ink } from "./light-guide-lines.ts";

// The ink is a depth map. Sample opposite sides of each groove along
// the incident light, with a weaker return from the back of the sheet.
export function cutGlass(
  depth: Uint8ClampedArray,
  width: number,
  pixels: Uint8ClampedArray,
) {
  const row = width * 4;
  for (let i = 3; i < depth.length; i += 4) {
    const x = (i >> 2) % width;
    const cut = depth[i];
    const back = x >= 3 && i >= 2 * row ? depth[i - 2 * row - 12] : 0;
    const above = x && i >= row ? depth[i - row - 4] : cut;
    const below =
      x < width - 1 && i + row < depth.length ? depth[i + row + 4] : cut;
    if (!(cut || back || above || below)) continue;

    // Coordinate-locked grain keeps the same facets through every pulse.
    const hash = Math.imul(i ^ (i >>> 9), 0x9e3779b1);
    const grain = ((hash >>> 16) ^ (hash & 65535)) / 65535;
    const slope = (above - below) * (0.46 + grain * 0.48);
    const light = slope + cut * (grain - 0.54) + back * 0.32;
    pixels[i - 3] = light > 0 ? 212 : 13;
    pixels[i - 2] = light > 0 ? 249 : 23;
    pixels[i - 1] = light > 0 ? 255 : 53;
    pixels[i] = Math.abs(light);
  }
}

// Bake once, independently of awards, workers and the reel clock.
export function installGuideGlass(lcd: HTMLElement) {
  const glass = layer("guide-glass");
  const ctx = glass.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const { width, height } = glass;
  ctx.fill(new Path2D(ink), "evenodd");
  const depth = ctx.getImageData(0, 0, width, height);
  const relief = ctx.createImageData(width, height);
  cutGlass(depth.data, width, relief.data);
  ctx.putImageData(relief, 0, 0);
  glass.setAttribute("aria-hidden", "true");
  lcd.append(glass);
}
