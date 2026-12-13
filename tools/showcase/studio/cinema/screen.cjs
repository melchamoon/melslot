const { readdirSync } = require("node:fs");
const { createCanvas, loadImage, Path2D } = require("@napi-rs/canvas");
const nodePath = require("node:path");
const W = 960,
  H = 540,
  FPS = 30,
  PI = Math.PI,
  TAU = PI * 2;
const { sin, cos, pow, sqrt, exp, min, max, abs } = Math;
const screen = createCanvas(W, H);
const c = screen.getContext("2d");
const art = {};
const assets = readdirSync(nodePath.join(__dirname, "art"))
  .filter((name) => name.endsWith(".jpg"))
  .map((name) => name.slice(0, -4));
async function preload() {
  await Promise.all(
    assets.map(async (file) => {
      const img = await loadImage(
        nodePath.join(__dirname, "art", file + ".jpg"),
      );
      if (img.width / img.height !== W / H)
        throw Error("Unexpected frame ratio: " + file);
      art[file] = img;
    }),
  );
}
const clamp = (x, l = 0, h = 1) => min(max(x, l), h);
const u = (x, start, end) => clamp((x - start) / (end - start));
const ease = (x) => x * x * (3 - 2 * x);
const smooth = (x, a, b) => ease(u(x, a, b));
const mix = (a, b, q) => a + (b - a) * q;
const wrap = (x, n) => ((x % n) + n) % n;
const rgb = (color, a) =>
  color +
  Math.round(clamp(a) * 255)
    .toString(16)
    .padStart(2, "0");
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function seq(seed, n, make) {
  const r = random(seed);
  return Array.from({ length: n }, (_, i) => make(r, i));
}
function context(fn) {
  c.save();
  fn();
  c.restore();
}
function alpha(amount, fn) {
  if (amount < 0.002) return;
  c.save();
  c.globalAlpha *= clamp(amount);
  fn();
  c.restore();
}
function transform(x, y, angle, fn) {
  context(() => {
    c.translate(x, y);
    c.rotate(angle);
    fn();
  });
}
function stops(g, colors) {
  colors.forEach((value, index) => {
    if (Array.isArray(value)) g.addColorStop(value[0], value[1]);
    else g.addColorStop(index / (colors.length - 1), value);
  });
  return g;
}
const linear = (x1, y1, x2, y2, ...colors) =>
  stops(c.createLinearGradient(x1, y1, x2, y2), colors);
const radial = (x, y, r, ...colors) =>
  stops(c.createRadialGradient(x, y, 0, x, y, r), colors);
function rect(fill, x = 0, y = 0, w = W, h = H) {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}
function trace(p, fill = null, stroke = null, width = 1) {
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(p);
  }
  return p;
}
function path(data, fill, stroke, width) {
  return trace(new Path2D(data), fill, stroke, width);
}
function poly(points, fill, stroke, width, close = true) {
  const p = new Path2D();
  p.moveTo(...points[0]);
  for (const xy of points.slice(1)) p.lineTo(...xy);
  if (close) p.closePath();
  return trace(p, fill, stroke, width);
}
function line(stroke, width, ...points) {
  return poly(points, null, stroke, width, false);
}
function ellipse(x, y, rx, ry, fill, stroke, width, angle = 0) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, angle, 0, TAU);
  return trace(p, fill, stroke, width);
}
function circle(x, y, r, fill, stroke, width) {
  return ellipse(x, y, r, r, fill, stroke, width);
}
function round(x, y, w, h, r, fill, stroke, width) {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return trace(p, fill, stroke, width);
}
function arc(x, y, r, start, end, color, width) {
  const p = new Path2D();
  p.arc(x, y, r, start, end);
  trace(p, null, color, width);
}
function halo(x, y, rx, ry, color, opacity = 1) {
  if (rx < 0.1 || ry < 0.1 || opacity <= 0.003) return;
  context(() => {
    c.translate(x, y);
    c.scale(1, ry / rx);
    rect(
      radial(
        0,
        0,
        rx,
        rgb(color, opacity),
        [0.37, rgb(color, opacity * 0.48)],
        rgb(color, 0),
      ),
      -rx,
      -rx,
      rx * 2,
      rx * 2,
    );
  });
}
function glint(x, y, size, color, opacity = 1, angle = 0.1, ratio = 0.7) {
  if (size <= 0 || opacity <= 0.003) return;
  alpha(opacity, () =>
    transform(x, y, angle, () => {
      halo(0, 0, size * 1.16, size * 1.16, color, 0.2);
      c.scale(size * ratio, size);
      path(
        "M0 -1 Q.06 -.13 .16 -.105 Q.32 -.04 1 0 Q.18 .04 .12 .13 Q.05 .22 0 1 Q-.05 .22 -.12 .13 Q-.18 .04 -1 0 Q-.16 -.04 -.12 -.13 Q-.05 -.22 0 -1Z",
        color,
      );
    }),
  );
}
function still(name, x = 0, y = 0, w = W) {
  c.drawImage(art[name], x, y, w, (w * H) / W);
}
function edge(strength = 0.32, start = 0.63, color = "#07142e") {
  rect(linear(0, H * start, 0, H, rgb(color, 0), rgb(color, strength)));
}
function fadeSides(amount = 0.3) {
  rect(
    radial(
      480,
      255,
      620,
      "#03142700",
      [0.54, "#03142700"],
      rgb("#030f2d", amount),
    ),
  );
}
function film(fn, time) {
  context(() => {
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.lineJoin = "round";
    c.lineCap = "round";
    rect("#080d20");
    fn(time);
  });
}
module.exports = {
  W,
  H,
  FPS,
  PI,
  TAU,
  sin,
  cos,
  pow,
  sqrt,
  exp,
  min,
  max,
  abs,
  clamp,
  u,
  ease,
  smooth,
  mix,
  wrap,
  rgb,
  random,
  seq,
  context,
  alpha,
  transform,
  linear,
  radial,
  rect,
  trace,
  path,
  poly,
  line,
  ellipse,
  circle,
  round,
  arc,
  halo,
  glint,
  still,
  edge,
  fadeSides,
  c,
  screen,
  preload,
  film,
  Path2D,
};
