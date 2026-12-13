// Firework stars use an analytic drag curve; each tracer is sampled a few
// frames into its own past. Older embers fall below the advancing shell.
const {
  TAU,
  sin,
  cos,
  exp,
  max,
  clamp,
  smooth,
  seq,
  line,
  circle,
  halo,
  glint,
  rgb,
} = require("./screen.cjs");
function shell(time, x, y, r, seed, colors, count = 98) {
  const flakes = seq(seed, count, (rnd, i) => {
    const ring = i % 5;
    const a = (i / count) * TAU + rnd() * 0.027;
    const radius =
      (ring === 0 ? 0.53 : ring === 1 ? 0.78 : 1) * (0.95 + rnd() * 0.1);
    const speed = r * 1.66 * radius;
    return {
      vx: speed * cos(a),
      vy: speed * sin(a),
      size: (rnd() + 1.22) * clamp(r / 139, 0.6, 1.35) * 1.08,
      life: (1.01 + rnd() * 0.79) * (ring === 0 ? 0.8 : 1),
      trail: rnd() * 0.18 + 0.13,
      bias: rnd() * 0.049,
      phase: rnd() * TAU,
      tone: colors[ring === 0 ? 2 : ring % 2],
      twinkle: rnd() * 0.72 + 0.27,
    };
  });
  return { time, x, y, r, seed, colors, flakes };
}
function lift(payload, t, ground) {
  const { x, y, r, colors } = payload;
  const start = r > 140 ? 0.97 : 0.72;
  const duration = start;
  const height = ground - y;
  const point = (q) => {
    const z = clamp((duration + q) / duration);
    return [
      x + (23 * (z - 1) + 1.7 * sin(14 * z)) * (r / 197),
      ground - height * (1.63 * z - 0.63 * z * z),
    ];
  };
  const [px, py] = point(t);
  for (let j = 0; j < 21; j++) {
    const q = j / 21,
      age = t - j * 0.009;
    if (age < -duration) break;
    const p = point(age),
      b = point(age - 0.009);
    line(rgb(colors[0], 0.86 * (1 - q)), (1 - q) * 2.8, p, b);
    if (j % 2)
      circle(
        p[0] + sin(19 * age + j * 33) * 4,
        p[1] + 2,
        1.4,
        rgb("#ffeb9b", 0.95 * (1 - q)),
      );
  }
  halo(px, py, 22, 49, colors[2], 0.38);
  circle(px, py, 2.3, "#ffffda");
}
function burst(b, t, ground = 451) {
  const { time, x, y, r, flakes, colors } = b;
  const delta = t - time;
  if (delta < -1 || delta > 2.09) return;
  if (delta < 0) return lift(b, delta, ground);
  function pos(f, dt) {
    const q = max(0, dt);
    const velocity = (1 - exp(-1.46 * q)) / 1.46;
    const drift = q * q * r * 0.12;
    return [x + velocity * f.vx + drift * 0.19, y + velocity * f.vy + drift];
  }
  const early = exp(-6.23 * delta);
  const late = max(0, 1 - delta / 1.68);
  halo(x, y, r * 1.82, r * 1.53, colors[0], 0.48 * early + 0.18 * late);
  halo(x, y, r * 0.96, r * 0.93, colors[1], 0.73 * early + 0.07 * late);
  for (const f of flakes) {
    const age = delta - f.bias;
    if (age < 0 || age > f.life) continue;
    const k = age / f.life;
    const weight =
      (1 - smooth(k, 0.51, 1)) * (0.89 + 0.11 * sin(26 * age + f.phase));
    const tip = pos(f, age);
    const n = 7;
    for (let j = 0; j < n; j++) {
      const a = j / n,
        dt = age - f.trail * a;
      if (dt < 0) break;
      const p = pos(f, dt),
        q = pos(f, dt - f.trail / n);
      const width = (1.02 - 0.57 * a) * f.size;
      const value = weight * (1 - a) ** 1.7;
      line(rgb(f.tone, value * 0.89), width, p, q);
      if (j === 2 || j === 5) {
        const drift = age * 11 * f.twinkle;
        const dx = drift * sin(f.phase + dt * 9 + j);
        circle(
          p[0] + dx,
          p[1] + drift * 0.4,
          f.size * 0.5,
          rgb(f.tone, 0.65 * value),
        );
      }
    }
    const lum = weight * max(0, sin(f.phase + age * 22));
    if (lum > 0.44)
      halo(...tip, f.size * 4.6, f.size * 4.6, f.tone, lum * 0.42);
    circle(...tip, f.size * 0.89, rgb(f.tone, weight));
    if (lum > 0.4) circle(...tip, f.size * 0.6, rgb("#fffedc", lum));
    if (f.twinkle > 0.91 && lum > 0.59)
      glint(...tip, f.size * 4.68, "#fff5be", lum * 0.8, 0.22, 1.12);
  }
  const flare = exp(-9.14 * delta);
  halo(x, y, r * 0.83, r * 0.44, "#fff8d5", flare);
  halo(x, y, r * 0.21, r * 0.31, "#fffbe5", flare);
  glint(x, y, r * 0.48, "#fff8cd", flare, 0.11, 1.13);
}
module.exports = { shell, burst };
