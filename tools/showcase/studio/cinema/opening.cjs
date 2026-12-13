// The first two character drawings were composed on the same eye line.
// A short dissolve moves her from the drizzle into the rehearsal room.
const {
  PI,
  TAU,
  sin,
  cos,
  pow,
  exp,
  max,
  abs,
  clamp,
  smooth,
  mix,
  seq,
  alpha,
  wrap,
  linear,
  rect,
  poly,
  line,
  ellipse,
  circle,
  round,
  halo,
  glint,
  still,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
const { crash, amplifier } = require("./op-objects.cjs");
const rain = seq(173, 228, (r, i) => ({
  x: r() * 994,
  y: r() * 613,
  z: 0.25 + r() * 0.75,
  a: 0.11 + r() * 0.17,
  length: r() * 45 + 12,
  front: i % 17 === 0,
}));
const splash = seq(127, 42, (r) => ({
  x: r() * 430,
  y: r() ** 2 * 153 + 343,
  s: r() * 0.33 + 0.31,
  offset: r(),
  size: r() * 0.7 + 0.3,
}));
const rays = seq(651, 94, (r) => ({
  x: r() * 567,
  y: r() * 570,
  phase: TAU * r(),
  v: r() * 27 + 4,
  r: r() ** 2 * 3 + 0.72,
}));
const sparkles = seq(181, 91, (r, i) => ({
  x: r() * 951,
  y: r() * 549,
  phase: r() * 1.26,
  size: 4 + r() ** 2 * 17,
  d: r() * 1.3 + 0.24,
  tone: r(),
  i,
}));
function arrive(t) {
  still("arcade");
  halo(135, 152, 89, 79, "#ffba66", 0.26 + 0.04 * sin(t * 4));
  halo(135, 397, 62, 96, "#ffc473", 0.066 + 0.026 * cos(t * 12));
  halo(657, 34, 195, 101, "#ffcb81", 0.25);
  for (const d of rain) {
    const fall = 174 + 488 * d.z;
    const y = wrap(d.y + t * fall, 613) - 42;
    const x = wrap(d.x - t * fall * 0.127, 1016) - 16;
    if (!d.front && x > 449) continue;
    if (x > 495 && x < 788 && y > 47 && y < 285) continue;
    const len = d.z * d.length;
    const a = d.a * (d.front ? 0.72 : 1);
    line(
      rgb("#d0e6ff", a),
      d.front ? 2.3 : 1 + d.z * 0.47,
      [x, y],
      [x - len * 0.14, y + len],
    );
  }
  for (const p of splash) {
    const age = wrap(t + p.offset, p.s) / p.s;
    const r = (8 + 21 * age) * p.size;
    ellipse(
      p.x,
      p.y,
      r,
      r * 0.15,
      null,
      rgb("#f2e9d3", 0.58 * (1 - age) ** 2),
      1.45,
    );
    if (age < 0.3) {
      const q = age * 3.4;
      circle(
        p.x + q * 6,
        p.y - 32 * p.size * q * (1 - q),
        1.7,
        rgb("#fff1d2", 0.65 * (1 - q)),
      );
    }
  }
  fadeSides(0.27);
  edge(0.53, 0.62);
}
function rehearsal(t) {
  still("night");
  const drift = 26 * sin(t * 1.65);
  poly(
    [
      [0, 92],
      [192, 168],
      [571 + drift, 540],
      [182, 540],
      [0, 403],
    ],
    linear(65, 132, 513, 479, "#ffdda456", "#ffcc6600"),
  );
  poly(
    [
      [6, 162],
      [188, 235],
      [468 + drift, 540],
      [374 + drift, 540],
    ],
    linear(105, 208, 443, 487, "#fff3b942", "#ffb97500"),
  );
  halo(31, 216, 469, 356, "#ffce82", 0.42 + 0.06 * cos(t * 2.44));
  halo(21, 120, 284, 126, "#fff3dc", 0.53);
  for (const d of rays) {
    const x = d.x + d.v * t,
      y = wrap(d.y - d.v * t, 570);
    if (x > 534 && y < 335) continue;
    const a =
      (0.5 + 0.48 * sin(t * 2.14 + d.phase)) * 0.56 * clamp(1.3 - x / 585);
    circle(x + 17 * sin(d.phase + t), y, d.r, rgb("#fff6cf", a));
  }
  glint(447, 326, 15, "#fff5c8", 0.27 + 0.27 * cos(5 * t), -0.35);
  edge(0.49, 0.64, "#2e1728");
}
function browse(t) {
  still("selection");
  // The cabinet's light bar follows the selection cursor.
  const phase = 0.5 + 0.5 * sin((t - 0.38) * 3.31);
  const x = mix(54, 896, phase);
  halo(x, 531, 518, 272, phase > 0.5 ? "#ffcca4" : "#7cc9fb", 0.39);
  halo(860, 78, 176, 160, "#ffcf8b", 0.17 + 0.09 * sin(t * 3));
  halo(128, 44, 214, 180, "#9576ed", 0.12);
  for (let i = 0; i < 12; i++) {
    const k = 80 * i + 26,
      level = 1 - abs(x - k) / 314;
    round(k, 516, 48, 29, 7, rgb("#17203c", 0.61));
    round(
      k + 3,
      522,
      42,
      19,
      4,
      rgb(i < 6 ? "#b4eeff" : "#ffe2a8", clamp(0.27 + level * 0.56)),
    );
  }
  for (const anchor of [335, 406, 569, 654]) {
    const y = anchor < 500 ? 217 : 244;
    const intensity =
      0.54 * pow(max(0, cos(PI * (t - 1.14) - anchor * 0.001)), 3);
    glint(anchor, y, 12, "#fff8db", intensity, 0.12);
  }
  edge(0.48, 0.67);
}
function closeCall(t) {
  // A single cut-in, not a warp of the original artwork.
  const nagi = t < 12.45;
  if (nagi) still("ready", -53, -111, 1472);
  else still("ready");
  const glow = 0.35 + 0.21 * sin(t * PI);
  halo(nagi ? 720 : 466, -44, 328, 271, "#ffdc79", glow);
  const energy = smooth(t, 13.78, 14.23);
  if (!nagi) {
    halo(932, 127, 276, 325, "#ffba82", 0.16);
    halo(17, 109, 214, 295, "#93beff", 0.17);
    halo(480, 465, 539, 243, "#ffbb64", 0.19 * energy);
    glint(722, 258, 41, "#ffebac", exp(-5 * abs(t - 12.71)) * 0.86, 0.16, 1.2);
    for (const p of sparkles) {
      const age = t - 13.99 - p.phase;
      if (age < 0) continue;
      const k = smooth(age, 0, 0.12) * (1 - smooth(age, 0.16, 0.93));
      const y = p.y - 110 * age * p.d;
      if (p.x > 118 && p.x < 862 && y > 120 && y < 338 && abs(p.x - 465) > 62)
        continue;
      const shade = p.tone < 0.44 ? "#ffda83" : "#fff6cd";
      if (p.i % 3) circle(p.x, y, p.size * 0.15, rgb(shade, k));
      else glint(p.x, y, p.size, shade, k, age * 0.76);
    }
    const burst = exp(-8 * abs(t - 14.16));
    halo(480, 451, 738, 335, "#fff6bf", burst * 0.79);
    halo(480, 424, 551, 26, "#ffce54", burst * 0.64);
  }
  edge(0.52 + 0.15 * energy, 0.616, "#1e132a");
}
function opening(t) {
  if (t < 2.34) {
    arrive(t);
    if (t > 1.994) alpha(smooth(t, 1.994, 2.34), () => rehearsal(t - 2.18));
  } else if (t < 4.46) rehearsal(t - 2.18);
  else if (t < 6.8) crash(t - 4.46);
  else if (t < 8.56) amplifier(t - 6.8);
  else if (t < 11) browse(t - 8.56);
  else closeCall(t);
  // Use the edge of the window and the cabinet gloss to motivate the cuts.
  for (const [when, tone] of [
    [4.46, "#ffcf8b"],
    [6.8, "#8fd7ff"],
    [8.56, "#c9e9ff"],
    [11, "#ffe1a5"],
    [12.45, "#ffdfb3"],
  ]) {
    if (abs(t - when) > 0.23) continue;
    const glow = exp(-15 * abs(t - when));
    rect(rgb(tone, 0.31 * glow));
  }
  if (t < 0.14) rect(rgb("#08132e", 0.6 * (1 - smooth(t, 0, 0.14))));
}
module.exports = opening;
