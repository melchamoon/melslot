// Sample across the traced line, not along the screen axes alone. Opposite
// edges have opposite normals, splitting the light around the white core.
export function* diffract(image: Pick<ImageData, "width" | "height" | "data">) {
  const { width, height, data } = image;
  const gems: number[] = [];
  const stride = width * 4;
  // One spectrum in 768 steps. Offset the three channels by a third
  // of a turn without evaluating trigonometric functions per pixel.
  const spectrum = Float32Array.from({ length: 768 }, (_, i) =>
    Math.max(0, 0.5 - Math.cos((i * Math.PI) / 384)),
  );
  for (let y = 2; y < height - 2; y++) {
    if (y % 90 === 0) yield;
    for (let x = 2; x < width - 2; x++) {
      const i = y * stride + x * 4;
      if (!data[i + 3]) continue;
      const a = i + 3;
      const dx = data[a + 8] - data[a - 8];
      const dy = data[a + 2 * stride] - data[a - 2 * stride];
      const strength = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 235);
      const phase = Math.round(
        768 + (x + 0.325 * y) * 3.91 + (dx - 0.65 * dy) * 0.66,
      );
      // Keep thick strokes luminous even where the two edges cancel.
      const depth = 66 + 145 * strength;
      data[i] = 255 - depth * spectrum[phase % 768];
      data[i + 1] = 255 - depth * spectrum[(phase + 512) % 768];
      data[i + 2] = 255 - depth * spectrum[(phase + 256) % 768];
      // Stable flecks on the lip of the stroke, never in the empty face.
      if (strength > 0.85 && data[a] > 180 && (x * 71 + y * 113) % 197 === 0)
        gems.push(i);
    }
  }
  return gems;
}

export function* hologram(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const gems = yield* diffract(image);
  ctx.putImageData(image, 0, 0);
  ctx.save();
  ctx.globalAlpha = 1;
  for (const i of gems) {
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    const r = 2 + (i % 5);
    ctx.fillStyle = `rgb(${image.data[i]} ${image.data[i + 1]} ${image.data[i + 2]})`;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.6, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.6, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(x - 0.8, y - r * 0.6, 1.6, r * 1.2);
    ctx.fillRect(x - r * 0.7, y - 0.6, r * 1.4, 1.2);
  }
  ctx.restore();
}
