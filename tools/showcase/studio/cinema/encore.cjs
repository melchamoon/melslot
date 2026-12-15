const {
  TAU,
  sin,
  abs,
  seq,
  circle,
  halo,
  glint,
  still,
  edge,
  rgb,
} = require("./screen.cjs");
const circles = seq(31, 42, (r, i) => ({
  x: r() * 942,
  y: r() * 600,
  phase: r() * TAU,
  r: 3 + r() ** 2 * 22,
  v: r() * 81 + 46,
  tone: r(),
  i,
}));
function encore(t) {
  still("encore");
  const q = 0.5 + 0.5 * sin(3.22 * t);
  // Sunny floating bubbles behind the instrument swap gag.
  for (const p of circles) {
    const x = p.x + 20 * sin(p.phase + t * 1.6),
      y = (p.y + 715 - t * p.v) % 680;
    if (x < 833 && x > 124 && abs(x - 491) > 42 && y < 326) continue;
    const tone = p.tone > 0.5 ? "#ffed9e" : "#ffae62";
    const pulse = 0.2 + 0.27 * (0.5 + 0.5 * sin(p.phase + t * 5));
    if (p.i % 4)
      circle(x, y, p.r, rgb(tone, pulse), rgb("#fff8de", pulse * 1.5), 2);
    else glint(x, y, p.r * 1.43, "#fffcce", 0.9, t * 0.54);
  }
  halo(470, 45, 283, 242, "#fff5be", 0.25 + 0.17 * q);
  halo(836, 380, 308, 272, "#ffee95", 0.13 + 0.06 * q);
  edge(0.6, 0.58, "#662439");
}
module.exports = encore;
