const {
  TAU,
  abs,
  circle,
  clamp,
  exp,
  halo,
  edge,
  line,
  rgb,
  seq,
  sin,
  still,
} = require("./screen.cjs");
const current = seq(14, 53, (r) => ({
  x: 6 + r() * 948,
  phase: r() * TAU,
  speed: r() * 91 + 52,
  h: r() * 22 + 11,
  v: r() * 2 + 0.92,
}));
function session(t) {
  still("session");
  // The preview plays its landing accent at 1.68s.
  const pulse = exp(-9 * abs(t - 1.68));
  for (const side of [0, 1]) {
    const x = side ? 939 : 18;
    halo(x, 221, 225, 435, "#26f5df", 0.18 + pulse * 0.13);
  }
  halo(475, 33, 314, 213, "#8cf9e0", 0.22 + 0.07 * pulse);
  for (const p of current) {
    const y = 513 - ((p.phase * 95 + t * p.speed) % 528);
    const k = clamp(abs(p.x - 486) / 480);
    if (k < 0.23 || k > 0.83) {
      line(
        rgb("#7ffff0", 0.27 * (0.6 + 0.4 * sin(p.phase + t))),
        p.v,
        [p.x, y],
        [p.x, y + p.h],
      );
      circle(p.x, y, p.v * 1.22, rgb("#bbfff1", 0.64));
    }
  }
  edge(0.65, 0.62, "#002638");
}
module.exports = session;
