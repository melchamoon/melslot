// One translucent print per symbol. Do the colour conversion once, never
// during a flash or on the long strips used for the high-speed spin.
const prints = new Map<string, HTMLCanvasElement>();

// Each pair of peak and ink values has one output. At most 32,896
// combinations need gamma correction across all strips.
const levels = new Uint8ClampedArray(256 * 256);
for (let peak = 1; peak < 256; peak++) {
  const light = 255 * Math.min(1, (peak * 1.95) / 255) ** 0.62;
  for (let ink = 0; ink <= peak; ink++)
    levels[peak * 256 + ink] = light * (0.115 + 0.885 * (ink / peak) ** 0.78);
}

function litPrint(image: HTMLImageElement) {
  const cached = prints.get(image.src);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const a = pixels.data;
  for (let j = 0; j < a.length; j += 4) {
    if (!a[j + 3]) continue;
    // Compress highlights by the brightest channel, preserving ink hues.
    const peak = Math.max(a[j], a[j + 1], a[j + 2]);
    for (let n = j; n < j + 3; n++) a[n] = levels[peak * 256 + a[n]];
  }
  ctx.putImageData(pixels, 0, 0);
  prints.set(image.src, canvas);
  return canvas;
}

export function lightStrip(strip: Element) {
  if (strip.hasAttribute("data-print")) return;
  strip.setAttribute("data-print", "");
  for (const image of strip.querySelectorAll("img")) {
    const lamp = document.createElement("canvas");
    lamp.setAttribute("aria-hidden", "true");
    image.after(lamp);
    function paint() {
      if (!image.naturalWidth) return;
      const source = litPrint(image);
      lamp.width = source.width;
      lamp.height = source.height;
      lamp.getContext("2d")!.drawImage(source, 0, 0);
      lamp.className = "lit-print";
    }
    if (image.complete) paint();
    else image.addEventListener("load", paint, { once: true });
  }
}
