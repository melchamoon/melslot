const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  min,
  abs,
  clamp,
  smooth,
  seq,
  context,
  transform,
  linear,
  rect,
  poly,
  line,
  ellipse,
  round,
  halo,
  still,
  edge,
  rgb,
} = require("./screen.cjs");
const fans = seq(5531, 67, (r, i) => ({
  x: ((i * 91 + 19) % 1072) - 53,
  y: 461 + r() * 119,
  head: 12 + 19 * r(),
  p: TAU * r(),
  v: 0.84 + r() * 0.39,
  l: 30 + 52 * r(),
  side: r() > 0.55 ? 1 : -1,
}));
const gold = seq(261, 64, (r) => ({
  x: r() * 1200 - 120,
  y: r() * 715 - 375,
  s: r() * 5 + 3,
  phase: r() * TAU,
  rate: 3 + r() * 7,
  fall: 113 + 156 * r(),
  tone: r(),
}));
function lamp(x, y, col, angle, gain) {
  transform(x, y, angle, () => {
    // Barn doors crop the beam. Reflections on the lens are much brighter
    // than the translucent cone so the performers retain their contrast.
    const cone = linear(
      0,
      0,
      0,
      749,
      rgb(col, 0.29 * gain),
      rgb(col, 0.075 * gain),
      rgb(col, 0),
    );
    poly(
      [
        [-27, 8],
        [28, 8],
        [187, 770],
        [-186, 770],
      ],
      cone,
    );
    poly(
      [
        [-2, 8],
        [12, 8],
        [119, 770],
        [-17, 770],
      ],
      linear(0, 0, 0, 740, rgb("#fff5dd", 0.16 * gain), "#fff5dd00"),
    );
    round(
      -36,
      -66,
      72,
      82,
      9,
      linear(-38, 0, 38, 0, "#101327", "#454652", "#1b2039", "#0f1128"),
      "#090b1b",
      3,
    );
    ellipse(0, 13, 36, 16, "#171e35", "#646982", 2);
    ellipse(0, 12, 27, 11, rgb(col, 0.72 * gain));
    ellipse(0, 14, 17, 7, rgb("#fffccd", gain));
    halo(0, 17, 77, 49, col, 0.42 * gain);
  });
}
function audience(t) {
  for (const [i, p] of fans.entries()) {
    const phase = t * 5 * p.v + p.p;
    const wave = sin(phase);
    const x = p.x + wave * 6,
      y = p.y - 0.25 * p.head * (1 + sin(2 * phase));
    const shade = i < 27 ? "#151329" : "#090b20";
    const color = p.side === 1 ? "#f86757" : "#5cc4ff";
    const dx = wave * 0.64 + p.side * 0.14;
    if (i % 5) {
      transform(x + p.side * 28, y - 4, dx, () => {
        line(shade, 13, [1, 29], [0, -p.l * 0.47]);
        line("#242039", 11, [0, -p.l * 0.59], [0, -p.l]);
        line(color, 7, [0, -p.l * 0.59], [0, -p.l]);
        line("#fff2d4", 2.3, [0, -p.l * 0.63], [0, -p.l * 0.97]);
        halo(0, -p.l * 0.83, 13, 38, color, 0.34);
      });
    }
    ellipse(x, y, p.head, p.head * 1.18, shade);
    ellipse(x, y + p.head * 1.67, p.head * 2, p.head * 1.41, shade);
  }
}
function musician(red, t, combined) {
  const offset = combined ? (red ? -414 : 128) : 0;
  still(red ? "stage-red" : "stage-blue", offset, 0);
  if (red) {
    halo(467 + offset, 101, 177, 135, "#ff835a", 0.31 + 0.22 * cos(8 * t));
    halo(
      890 + offset,
      97,
      129,
      129,
      "#ffc389",
      0.48 + 0.24 * cos(7.2 * t + 0.28),
    );
    halo(combined ? 25 : 210, 23, 337, 530, "#f54859", 0.27);
  } else {
    halo(560 + offset, -37, 340, 215, "#44e0ff", 0.38 + 0.25 * sin(5.6 * t));
    halo(combined ? 937 : 157, 261, 324, 424, "#247bff", 0.32);
  }
}
function flutter(t) {
  for (const p of gold) {
    const y = p.y + p.fall * t;
    if (y < 0 || y > 553) continue;
    const x = p.x + sin(p.phase + p.rate * t * 0.51) * 34 + t * 31;
    if (x > 144 && x < 817 && y < 378 && abs(x - 478) > 65) continue;
    transform(x, y, sin(p.phase + p.rate * t * 0.52) * 2, () => {
      const w = p.s * abs(sin(p.phase + p.rate * t));
      const color = p.tone > 0.4 ? "#fdf0ad" : "#f0a662";
      rect(color, -w, -p.s * 0.44, w * 2, p.s * 0.88);
    });
  }
}
function live(t) {
  const both = t >= 1.705;
  const red = t < 0.86;
  if (both) {
    context(() => {
      c.clip(
        poly(
          [
            [0, 0],
            [546, 0],
            [400, 540],
            [0, 540],
          ],
          null,
        ),
      );
      musician(true, t, true);
    });
    context(() => {
      c.clip(
        poly(
          [
            [545, 0],
            [960, 0],
            [960, 540],
            [399, 540],
          ],
          null,
        ),
      );
      musician(false, t, true);
    });
    line("#21152d", 13, [544, -8], [398, 548]);
    line("#ffefba", 3, [544, -8], [398, 548]);
    const v = clamp((t - 1.78) * 1.55);
    halo(544 - 146 * v, 548 * v, 39, 110, "#fff3c3", sin(PI * v));
  } else musician(red, t, false);
  const beat = 0.52 + 0.48 * cos(TAU * t * 2.4) ** 4;
  for (const [i, x] of [61, 348, 629, 908].entries()) {
    const tone = (both ? i < 2 : red) ? "#fa725f" : "#5fdbff";
    const direction = 0.53 * cos(3.13 * t + i * 2.7);
    lamp(x, -12, tone, direction, beat + 0.31);
  }
  const a = exp(-9 * min(abs(t - 0.856), abs(t - 1.705)));
  if (!both) {
    const active = red ? "#ff9273" : "#4ba7fb";
    const dy = sin(t * 3) * 42;
    halo(131, 268 + dy, 259, 219, active, 0.25);
    for (let i = 0; i < 6; i++) {
      const x = 27 + i * 27,
        len = 70 * (0.56 + 0.44 * sin(t * 12 + i));
      line(rgb(active, 0.34), 6, [x, 341 - len], [x, 341 + len]);
    }
  } else {
    flutter(t - 1.705);
  }
  audience(t);
  edge(0.5, 0.58, "#05081a");
  rect(rgb("#fff0ce", a * 0.58));
  if (t < 0.23) rect(rgb("#0a1028", 0.61 * (1 - smooth(t, 0, 0.23))));
}
module.exports = live;
