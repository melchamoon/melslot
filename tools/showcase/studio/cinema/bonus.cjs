// A pair of notes sync up at the high five, followed by leaves in a gust.
const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  max,
  abs,
  smooth,
  mix,
  seq,
  context,
  transform,
  linear,
  rect,
  path,
  circle,
  halo,
  glint,
  still,
  edge,
  rgb,
} = require("./screen.cjs");
const leaves = seq(260, 43, (r, i) => ({
  x: 1150 * r() - 170,
  y: 850 * r() - 425,
  z: 0.3 + r() * 0.81,
  phase: TAU * r(),
  speed: 76 + r() * 86,
  freq: r() * 1.6 + 1.39,
  shape: i % 3,
}));
const sparks = seq(227, 56, (r, i) => ({
  a: ((i + r()) * TAU) / 56,
  v: 70 + r() * 244,
  r: 2 + r() ** 2 * 6,
  t: r() * 0.76 + 0.73,
}));
function leaf(t, p) {
  const y = p.y + t * p.speed;
  const x = p.x + 76 * sin(p.phase + p.freq * t * 0.57) + t * 56;
  if (y > 580 || y < -38 || x < -25 || x > 985) return;
  if (y > 102 && y < 359 && ((x > 156 && x < 379) || (x > 596 && x < 800)))
    return;
  const a = p.phase + p.freq * t;
  const s = p.z * mix(0.64, 1.22, p.shape * 0.5);
  transform(x, y, a, () => {
    c.scale(s, s * (0.18 + 0.82 * abs(cos(a * 0.93))));
    path(
      "M-24 0 Q-4 -21 25 0 Q-1 22 -24 0 Z",
      linear(-14, -12, 12, 12, "#fffbea", "#ffd85e", "#f69040"),
      "#c3884378",
      1,
    );
    path("M-31 2 Q-4 -2 19 0", null, "#b87e4299", 1.4);
  });
}
function duet(t, side) {
  const sign = side === 0 ? -1 : 1;
  const x = 480 + sign * (48 + 354 * (1 - t)),
    y = 216 + 87 * sin(t * TAU + 1.77) * (0.68 + 0.32 * (1 - t));
  const color = side === 0 ? "#4f99e8" : "#ef4066";
  halo(x, y, 182, 173, color, 0.24);
  transform(x, y, -sign * (0.34 + 0.2 * sin(t * PI)), () => {
    const enamel = linear(
      -64,
      77,
      98,
      -45,
      color,
      side === 0 ? "#73ddff" : "#ffba67",
      color,
    );
    const quaver =
      "M 16 57 C 20 101 -68 121 -72 81 Q-74 44 -10 43 L-10 -89 C 22 -94 78 -66 55 -1 Q50 -45 16 -44 Z";
    context(() => {
      c.translate(2, 6);
      path(quaver, "#991e3355", "#ab502e", 10);
    });
    path(quaver, enamel, "#fff4b7", 9);
    path("M-58 80 Q-54 64 -30 61 M-2 -75 L-2 30", null, "#fffbd8", 4);
  });
}
function join(t) {
  rect(linear(0, 0, 0, 540, "#f6b355", "#fff0be", "#e19b39"));
  const v = smooth(t, 0, 0.669);
  const w = 495 * (1 - v);
  for (let i = 0; i < 16; i++) {
    const y = i * 54 - 174;
    path(
      "M" +
        -w +
        " " +
        y +
        " Q 274 " +
        (y + 89) +
        " 483 " +
        y +
        " T 979 " +
        (y + 23),
      null,
      "#fffbec57",
      3.3,
    );
  }
  duet(v, 0);
  duet(v, 1);
  halo(480, 128, 400, 253, "#fffee1", 0.38 * v);
}
function win(t) {
  still("clear");
  const pulse = exp(-max(0, t) * 2.78);
  const x = 478,
    y = 157;
  // The hand impact is the origin of every streak.
  for (const p of sparks) {
    const age = t / p.t;
    if (age < 0 || age > 1) continue;
    const radius = (1 - exp(-4 * t)) * p.v;
    const px = x + radius * cos(p.a),
      py = y + radius * sin(p.a) + 114 * t * t;
    const opacity = 1 - smooth(age, 0.17, 1);
    if (py > 129 && py < 323 && abs(x - px) > 132) continue;
    glint(px, py, p.r * 2.5, "#fff1a8", opacity, t + p.a);
    circle(px, py, p.r * 0.62, rgb("#ff9d33", opacity * 0.74));
  }
  halo(x, y, 261, 209, "#ffe375", pulse * 0.56);
  glint(x, y, 120, "#fffbd7", pulse * 0.87, -0.26, 1.22);
  if (t > 0 && t < 0.71)
    circle(
      x,
      y,
      364 * (1 - exp(-3 * t)),
      null,
      rgb("#fff9d3", 1 - smooth(t, 0.09, 0.71)),
      3.2,
    );
  for (const p of leaves) leaf(t, p);
  halo(380, 23, 513, 176, "#ffe87d", 0.14 + 0.05 * sin(t * 4.17));
  edge(0.67, 0.59, "#6d1a35");
}
function bonus(t) {
  if (t < 0.7) join(t);
  else win(t - 0.7);
  rect(rgb("#fff5db", 0.74 * exp(-13 * abs(t - 0.7))));
}
module.exports = bonus;
