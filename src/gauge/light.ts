export const tau = Math.PI * 2;
export const clamp = (x: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, x));
export const fraction = (x: number) => x - Math.floor(x);
/** A fixed random value from 0 to 1 for each number. */
export const trait = (n: number) =>
  fraction(Math.sin(n * 127.1 + 311.7) * 43758.5453);

const grains = new Map<string, HTMLCanvasElement>();
function grain(color: string) {
  const ready = grains.get(color);
  if (ready) return ready;
  const image = document.createElement("canvas");
  image.width = image.height = 64;
  const c = image.getContext("2d");
  if (c) {
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, color);
    light.addColorStop(0.22, color + "a8");
    light.addColorStop(0.5, color + "3c");
    light.addColorStop(1, color + "00");
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
  }
  grains.set(color, image);
  return image;
}

type Canvas = CanvasRenderingContext2D;
/** Soft light that adds to the picture below. The colour needs six digits. */
export function glow(
  c: Canvas,
  [x, y]: readonly [x: number, y: number],
  radius: number,
  color: string,
  alpha = 1,
  height = radius,
) {
  if (alpha <= 0.004) return;
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.globalCompositeOperation = "lighter";
  c.drawImage(grain(color), x - radius, y - height, radius * 2, height * 2);
  c.restore();
}
export function dot(
  c: Canvas,
  [x, y]: readonly [x: number, y: number],
  radius: number,
  fill: string | CanvasGradient,
  alpha = 1,
) {
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, Math.max(0, radius), 0, tau);
  c.fill();
  c.restore();
}
