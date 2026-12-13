const {
  c,
  PI,
  TAU,
  sin,
  exp,
  abs,
  smooth,
  seq,
  context,
  transform,
  linear,
  rect,
  path,
  poly,
  line,
  circle,
  round,
  halo,
  glint,
  still,
  edge,
  fadeSides,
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
function tape(x, y, r, a) {
  circle(x, y, r, "#32263c", "#211829", 5);
  for (let i = 67; i < r - 3; i += 6) circle(x, y, i, null, "#56374b", 1.6);
  circle(x, y, 62, "#e4dcc9", "#584d5d", 3);
  transform(x, y, a, () => {
    for (let j = 0; j < 6; j++)
      transform(0, 0, (j * PI) / 3, () => {
        round(-12, -56, 24, 11, 4, "#a3979c");
      });
    circle(0, 0, 42, "#272131", "#cec4ae", 2);
    for (let i = 0; i < 6; i++)
      transform(0, 0, (i * PI) / 3, () =>
        round(-6, -43, 12, 21, 1.8, "#ebdbc7"),
      );
  });
}
function screw(x, y) {
  circle(x, y, 10, "#8a4038", "#f8a27a", 2);
  circle(
    x,
    y,
    7,
    linear(x - 2, y - 7, x, y + 8, "#d6d4c1", "#b88e75", "#592937"),
  );
  line("#7b473c", 2, [x - 4, y + 4], [x + 4, y - 4]);
}
function cassette(t) {
  const f = smooth(t, 0, 0.786);
  rect(linear(0, 0, 960, 540, "#ef8e61", "#f6ce8a", "#ffeec6"));
  for (let i = 0; i < 20; i++) {
    const y = i * 50 - 290;
    line("#fff3b65c", 16, [0, y - 311], [962, y + 103]);
  }
  transform(480, 275, -0.082 + sin(PI * f) * 0.021, () => {
    round(-347, -202, 696, 435, 35, "#8f393772");
    round(-350, -218, 700, 432, 32, "#cb504e", "#492b3e", 6);
    round(
      -342,
      -215,
      684,
      404,
      26,
      linear(-326, -197, 291, 159, "#ff9881", "#ffbf88", "#ec675e"),
      "#ffcab3",
      3,
    );
    round(-310, -185, 620, 288, 19, "#fff4d6", "#783548", 4);
    for (let i = 0; i < 3; i++) {
      const tone = ["#f59268", "#ef655c", "#663e60"][i];
      rect(tone, -309, -156 + 14 * i, 618, 14);
    }
    round(-268, -102, 536, 184, 77, "#533146", "#fffef2", 6);
    round(-255, -90, 510, 158, 77, "#201d32", "#e58464", 4);
    context(() => {
      c.clip(round(-255, -90, 510, 158, 77, null));
      const r = 101 + 37 * f;
      tape(-147, -11, r, -6.34 * f);
      tape(147, -11, Math.sqrt(101 ** 2 + 138 ** 2 - r * r), -7.1 * f);
      line("#876258", 3, [-176, 88], [184, 91]);
    });
    round(-75, -45, 150, 63, 8, "#fbdfad21", "#ffebc5", 4);
    for (let i = -3; i <= 3; i++)
      line("#ffebc5", 2, [i * 17, -44], [i * 17, -(i % 2 ? 34 : 29)]);
    for (const x of [-317, 317]) for (const y of [-188, 166]) screw(x, y);
    path(
      "M -221 191 L -191 122 L 188 122 L 219 191 Z",
      "#7a3946",
      "#fcc9a9",
      4,
    );
    for (let i = -2; i <= 2; i++)
      circle(i * 67, 159, i % 2 ? 11 : 16, "#221a2f", "#e17756", 4);
    const x = -358 + f * 722;
    context(() => {
      c.clip(round(-338, -213, 678, 402, 26, null));
      poly(
        [
          [x - 170, -227],
          [x - 84, -227],
          [x + 137, 205],
          [x + 52, 205],
        ],
        "#fff4c924",
      );
      poly(
        [
          [x - 194, -227],
          [x - 181, -227],
          [x + 41, 205],
          [x + 26, 205],
        ],
        "#fff4c929",
      );
    });
  });
  fadeSides(0.25);
}
function swap(t) {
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
function encore(t) {
  if (t < 0.79) cassette(t);
  else swap(t - 0.79);
  const tilt = t - 0.79;
  if (tilt < 0.28) {
    const a = tilt < 0 ? smooth(tilt, -0.21, 0) : exp(-10 * tilt);
    rect(rgb("#fff6d6", a * 0.86));
    halo(485, 270, 430, 202, "#fffed2", a * 0.93);
  }
}
module.exports = encore;
