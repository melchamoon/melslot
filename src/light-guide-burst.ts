import type { Brush } from "./light-guide-paint.ts";

// Radiant ribbons travel out from the bridge of the nose. Cache each shape
// once so the browser can composite the bursts while the movie decodes.
export function drawBurst(ctx: Brush, session: boolean) {
  ctx.translate(447, 261);
  const rays = ctx.createRadialGradient(0, 0, 150, 0, 0, 515);
  rays.addColorStop(0, "#5136ff00");
  rays.addColorStop(0.26, "#1deaff80");
  rays.addColorStop(0.54, "#fff");
  rays.addColorStop(0.76, session ? "#41caffd9" : "#ff77f8d9");
  rays.addColorStop(1, session ? "#1c86ff33" : "#ffde8633");
  ctx.fillStyle = ctx.strokeStyle = rays;
  for (let i = 0; i < 88; i++) {
    const r = 201 + 104 * Math.sin(i * 3.46) ** 2;
    const long = i % 5 === 0;
    const width = long ? 9 : 2.25;
    const tip = r + (long ? 220 : 82);
    ctx.rotate(Math.PI / 44);
    ctx.globalAlpha = long ? 0.86 : 0.7;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(tip, width * 0.75);
    ctx.lineTo(tip + 30, 0);
    ctx.lineTo(tip, -width);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillRect(tip + 39, -1.7, 18, 3.4);
    ctx.fillRect(tip + 70, -1.7, 4, 3.4);
  }
  for (const r of [242, 253, 379]) {
    ctx.globalAlpha = r === 242 ? 0.7 : 0.4;
    ctx.lineWidth = r === 253 ? 3.4 : 1.5;
    ctx.setLineDash(r === 253 ? [1, 8] : []);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Independent hotspots spread from the snare to the two tips. The inner
// face is intentionally clear of glints, even at the peak of each wave.
export function glints() {
  const nodes: HTMLElement[] = [];
  for (const [x, y, size, delay] of [
    [131, 154, 139, 0],
    [350, 39, 104, 116],
    [842, 307, 158, 255],
    [812, 70, 86, 370],
    [196, 389, 90, 420],
    [678, 193, 70, 592],
    [532, 357, 72, 730],
    [40, 297, 53, 822],
  ]) {
    const star = document.createElement("i");
    star.style.left = x / 9.6 + "%";
    star.style.top = y / 5.4 + "%";
    star.style.width = size / 9.6 + "%";
    star.style.animationDelay = delay + "ms";
    nodes.push(star);
  }
  return nodes;
}
