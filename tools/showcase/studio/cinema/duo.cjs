const {
  c,
  PI,
  TAU,
  sin,
  exp,
  abs,
  smooth,
  mix,
  seq,
  context,
  linear,
  rect,
  path,
  poly,
  line,
  ellipse,
  circle,
  halo,
  glint,
  still,
  edge,
  rgb,
} = require("./screen.cjs");
const stars = seq(412, 184, (r, i) => ({
  x: r() * 960,
  y: r() * 510,
  s: r() ** 4 * 2 + 0.51,
  a: r() * TAU,
  rate: r() * 0.73 + 0.42,
  bright: i % 13 === 0,
}));
const wisps = seq(777, 112, (r) => ({
  p: r(),
  dx: r() * 54 - 27,
  dy: r() * 49 - 24,
  size: r() * 2.4 + 0.6,
  a: r() * TAU,
}));
function comet(t, side, base, hot) {
  // Counterrotating streaks cross on the last note of the arpeggio.
  const at = (l) => {
    const a = (l - 0.476) * 1.88;
    return [
      480 + side * (393 * sin(a * 2.32) + 100 * a),
      243 - side * (172 * sin(a * 3.72) + 11 * a),
    ];
  };
  const [x, y] = at(t);
  for (let i = 0; i < 60; i++) {
    const f = i / 60;
    const p = at(t - f * 0.48),
      q = at(t - ((i + 1) * 0.48) / 60);
    line(rgb(base, 0.25 * (1 - f)), 38 * (1 - f), p, q);
    line(rgb(base, 1 - f), 16 * (1 - f), p, q);
    line(rgb(hot, 0.9 * (1 - f)), 6 * (1 - f), p, q);
  }
  for (const d of wisps) {
    const phase = (d.p + t * 1.27) % 1;
    const [px, py] = at(t - phase * 0.47);
    circle(
      px + d.dx * (phase + 0.21),
      py + d.dy * (phase + 0.21) + sin(d.a + 12 * t) * 7,
      d.size,
      rgb(hot, 0.89 - phase * 0.82),
    );
  }
  halo(x, y, 103, 103, base, 0.6);
  halo(x, y, 51, 40, hot, 0.91);
  glint(x, y, 52, "#fffefa", 1, 0.1 + PI * t, 0.9);
}
function sky(t) {
  rect(linear(0, 0, 0, 540, "#0c122e", "#262357", "#754373"));
  halo(440, 480, 768, 342, "#df7388", 0.36);
  for (const p of stars) {
    const f = 0.3 + (0.33 + 0.3 * sin(p.a + t * p.rate * 6));
    if (p.bright) glint(p.x, p.y, p.s * 7, "#ffe9db", f, p.a);
    else circle(p.x, p.y, p.s, rgb("#f7f7ff", f));
  }
  for (let i = 0; i < 3; i++) {
    ellipse(
      485,
      242,
      534 + i * 13,
      173 + i * 13,
      null,
      rgb("#ffe7b7", 0.21 - i * 0.06),
      1.5,
      -0.24 + t * 0.1,
    );
  }
  comet(t, 1, "#fc6e91", "#fff2b3");
  comet(t, -1, "#759aff", "#b9f6ff");
  if (t > 0.433) {
    const a = exp(-8 * abs(t - 0.485));
    halo(480, 243, 690, 425, "#f6b580", a);
    halo(480, 243, 462, 79, "#fff5c6", a);
    glint(480, 243, 196, "#fff9d5", a, -0.19, 0.6);
  }
}
function velvet(x, dir) {
  context(() => {
    c.translate(x, 0);
    c.scale(dir, 1);
    const folds = path(
      "M0 -10 C -23 133 -10 190 5 286 Q 22 413 -8 561 H -522 V -10Z",
      linear(
        -1,
        0,
        -432,
        0,
        "#3d0e32",
        "#7b263d",
        "#2d152c",
        "#541533",
        "#1e1228",
      ),
    );
    context(() => {
      c.clip(folds);
      for (let i = 0; i < 7; i++) {
        const left = -i * 72;
        const shade = linear(
          left - 72,
          0,
          left + 16,
          0,
          "#120820cc",
          "#61213bbb",
          "#d2555b7a",
          "#320926bb",
        );
        path(
          "M" + left + " -20 q -34 190 17 594 h-70 q -15 -231 -19 -594 Z",
          shade,
        );
      }
    });
    path("M0 -10 C -23 133 -10 190 5 286 Q 22 413 -8 561", null, "#ffcb86", 5);
    path(
      "M-8 -10 C -31 133 -18 190 -3 286 Q 14 413 -16 561",
      null,
      "#d17040",
      2,
    );
  });
}
function duo(t) {
  if (t < 0.66) sky(t);
  if (t > 0.49) {
    const z = smooth(t, 0.49, 0.665);
    const j = 1 - smooth(t, 0.66, 1.02);
    if (t >= 0.666) {
      still("backstage");
      const ray = mix(320, 132, smooth(t, 0.75, 1.98));
      const light = linear(55, 0, ray + 150, 0, "#ffca7b59", "#fff28a00");
      poly(
        [
          [45, -4],
          [84, -4],
          [ray + 240, 560],
          [15, 560],
        ],
        light,
      );
      halo(44, 227, 336, 301, "#ffba70", 0.53);
      // Embers blow in from the open wing, outside both faces.
      for (const p of stars.slice(0, 63)) {
        const nx = (p.x * 0.75 + (t - 0.66) * 162 * p.rate) % 439;
        const ny = (p.y + 522 - (t - 0.63) * p.rate * 78) % 525;
        if (nx > 172 && ny < 358) continue;
        glint(
          nx,
          ny,
          p.s * 4,
          "#ffdfb3",
          0.68 * (0.6 + 0.4 * sin(p.a + t * 4)),
          p.a + t,
          0.83,
        );
      }
      edge(0.58, 0.61, "#2d0b20");
    }
    const delta = t < 0.666 ? 533 * z : 538 * j;
    velvet(-43 + delta, 1);
    velvet(1003 - delta, -1);
    if (t > 0.62) {
      const pulse = exp(-8 * abs(t - 0.69));
      halo(480, 270, 380, 670, "#fff5bb", pulse * 0.78);
      halo(480, 270, 61, 660, "#fff5bb", pulse * 0.9);
    }
  }
}
module.exports = duo;
