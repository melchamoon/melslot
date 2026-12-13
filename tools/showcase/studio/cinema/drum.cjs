// A pair of wooden sticks seen from behind the kit. Lengths stay constant
// through each stroke, with the wrist outside the frame.
const {
  c,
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
  radial,
  rect,
  path,
  poly,
  line,
  ellipse,
  circle,
  arc,
  halo,
  glint,
  still,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
const onsets = [0, 0.156, 0.312, 0.51, 0.72];
const dust = seq(30, 17, (r, i) => ({
  angle: r() * TAU,
  vel: r() * 215 + 108,
  lift: 45 + 360 * r(),
  r: 1 + 3 * r(),
  end: r() * 0.23 + 0.23,
  shine: i % 5 === 0,
}));
const stars = seq(102, 12, (r) => ({
  x: r() * 414,
  y: 105 + 335 * r(),
  start: r() * 0.9,
  vx: 70 * r() - 35,
  r: 4 + r() * 18,
  vy: r() * 68 + 35,
}));
function screw(x, y, angle) {
  transform(x, y, angle, () => {
    circle(0, 0, 16, "#131326", "#5d4556", 1);
    circle(
      0,
      0,
      12,
      linear(
        -8,
        -10,
        9,
        13,
        "#afb3c7",
        "#fff6f1",
        "#928890",
        "#625e6b",
        "#363043",
        "#958f9e",
      ),
    );
    const inner = Array.from({ length: 6 }, (_, i) => [
      cos((i * TAU) / 6) * 7,
      sin((i * TAU) / 6) * 7,
    ]);
    poly(inner, "#252436", "#4c4b50", 2);
    line("#bbbbdd", 1, [3, 6], [-3, 6], [-7, 0]);
  });
}
function pad(t) {
  rect(linear(0, 0, 0, 490, "#181f39", "#583248", "#161b31"));
  halo(318, 0, 622, 255, "#ff9667", 0.34);
  // Out-of-focus additional cymbal pads and the chromed rack.
  for (const [x, y, s] of [
    [17, -65, -0.25],
    [939, -76, 0.18],
  ]) {
    transform(x, y, s, () => {
      rect(
        linear(-24, 0, 17, 0, "#2b2941", "#c99d96", "#444051", "#241c32"),
        -24,
        0,
        38,
        290,
      );
      for (const [dy, co] of [
        [23, "#0a0c24"],
        [12, "#463047"],
        [10, "#141327"],
      ])
        ellipse(0, dy, 334, 169, co);
      ellipse(0, 2, 311, 152, "#222235", "#59384d", 3);
      ellipse(0, 0, 273, 137, "#24223b", "#101324", 2);
    });
  }
  halo(767, 12, 434, 340, "#ee6f7a", 0.22);
  const pulse = onsets.reduce(
    (a, o) => (t >= o ? a + exp(-12 * (t - o)) : a),
    0,
  );
  const metal = linear(
    22,
    0,
    918,
    0,
    "#141933",
    "#38364a",
    "#181c2c",
    "#101328",
    "#303949",
    "#706070",
    "#111527",
  );
  const rubber = linear(
    110,
    70,
    660,
    420,
    "#a38486",
    "#493445",
    "#2d2539",
    "#151931",
    "#302a3b",
  );
  const rim = linear(
    0,
    18,
    0,
    460,
    "#eac5bf",
    "#736582",
    "#46364f",
    "#302739",
    "#5a4a61",
  );
  const X = 480,
    Y = 278,
    ratio = 0.584,
    rx = 446;
  ellipse(X, Y + 81, rx - 8, rx * ratio, "#0a1022");
  ellipse(X, Y + 51, rx, rx * ratio, metal, "#17182f", 7);
  ellipse(X, Y + 37, rx + 1, rx * ratio, metal, "#5e4a63", 1.5);
  ellipse(X, Y + 23, rx + 3, rx * ratio, metal, "#14162b", 7);
  ellipse(
    X,
    Y + 10,
    rx + 3,
    rx * ratio,
    metal,
    rgb("#fd7258", 0.42 + pulse * 0.52),
    6,
  );
  ellipse(X, Y, rx + 4, rx * ratio, rim, "#1b1727", 2);
  ellipse(X, Y - 2, rx + 1, rx * ratio - 2, rubber);
  ellipse(X, Y, rx - 36, (rx - 36) * ratio, "#111226", "#4e3e4c", 2);
  ellipse(X, Y, rx - 54, (rx - 54) * ratio, null, "#977882", 3);
  const head = radial(
    394,
    150,
    529,
    "#e1b3a2",
    "#938198",
    "#54495c",
    "#2b293e",
  );
  const membrane = ellipse(
    X,
    Y + 6,
    rx - 60,
    ratio * (rx - 60),
    head,
    "#111320",
    7,
  );
  context(() => {
    c.clip(membrane);
    // Woven fabric falls into fine bands along the direction of tension.
    for (let n = -88; n < 115; n++) {
      line("#17172619", 1, [n * 8, 0], [n * 8 + 286, 553]);
      line("#fffee919", 1.3, [n * 9 + 323, 0], [n * 9, 553]);
    }
    ellipse(X, Y, rx - 73, (rx - 74) * ratio, null, "#16142780", 1.5);
    halo(312, 220, 404, 215, "#fff4da", 0.17);
  });
  for (let i = 0; i < 10; i++) {
    const a = (TAU * (i + 0.5)) / 10;
    const x = X + cos(a) * (rx - 19),
      y = Y + sin(a) * (rx - 19) * ratio;
    context(() => {
      c.translate(x, y);
      c.scale(1, 0.61);
      screw(0, 0, a * 1.4);
    });
  }
  for (const side of [-1, 1]) {
    context(() => {
      c.translate(X, Y);
      c.scale(side, ratio);
      for (let i = 0; i < 6; i++) {
        const v = 0.145 + i * 0.077;
        arc(0, 0, 402, v, v + 0.053, "#171725", 12);
        arc(
          0,
          0,
          402,
          v,
          v + 0.053,
          rgb("#ff9874", clamp(0.26 + pulse * 1.1 - i * 0.045)),
          5,
        );
      }
    });
  }
}
function stickShape(length) {
  const a = length;
  path(
    "M -12 -17 L " +
      (a - 83) +
      " -12 Q " +
      (a - 60) +
      " -12 " +
      (a - 27) +
      " -6 L " +
      (a - 17) +
      " -6 Q " +
      (a - 11) +
      " -12 " +
      a +
      " -10 Q " +
      (a + 11) +
      " -8 " +
      (a + 11) +
      " 0 Q " +
      (a + 11) +
      " 8 " +
      a +
      " 10 Q " +
      (a - 10) +
      " 12 " +
      (a - 17) +
      " 6 L " +
      (a - 27) +
      " 6 Q " +
      (a - 60) +
      " 12 " +
      (a - 83) +
      " 12 L -12 17 Z",
    linear(
      0,
      -15,
      0,
      14,
      "#8f583d",
      "#e2a775",
      "#ffe8b1",
      "#ffd9a3",
      "#c58b65",
      "#774038",
    ),
    "#432739",
    2,
  );
  line("#fff9ce", 2, [7, -9], [a - 93, -6], [a - 40, -4]);
  for (let i = 0; i < 4; i++)
    line(
      "#874e2929",
      1.3,
      [26 + i * 10, -6 + i * 4],
      [a * (0.4 + 0.099 * i), i * 3 - 2],
      [a - 68, i * 2 - 4],
    );
  ellipse(a - 1, -4, 5, 2, "#ffefc8");
  for (const v of [150, 159, 166])
    line("#444458", v === 150 ? 7 : 2, [v, -14], [v, 14]);
}
function stroke(side, t, shadow = false) {
  const x = side === 0 ? -95 : 1055,
    y = side === 0 ? -24 : -52,
    gx = side === 0 ? 392 : 575,
    gy = side === 0 ? 267 : 290;
  const sign = side === 0 ? 1 : -1;
  const lifting = onsets.reduce((v, onset, i) => {
    if (i % 2 !== side) return v;
    const d = t - onset;
    return min(
      v,
      d < 0 ? smooth(abs(d), 0, 0.134) : 1 - exp(-19 * d) * (1 + 3 * d),
    );
  }, 1);
  const length = Math.hypot(gx - x, gy - y);
  const angle = Math.atan2(gy - y, gx - x) - sign * lifting * 0.415;
  const tx = x + cos(angle) * length;
  if (shadow) {
    ellipse(
      tx,
      gy + 5,
      32 + lifting * 28,
      12 + lifting * 11,
      rgb("#120d20", 0.21 - lifting * 0.16),
    );
    line(
      rgb("#130e22", 0.18 - lifting * 0.16),
      24,
      [tx, gy + 10],
      [x, gy + 92],
    );
    return;
  }
  transform(x, y, angle, () => stickShape(length));
}
function impact(i, t) {
  if (t < 0 || t > 0.53) return;
  const x = i % 2 === 0 ? 398 : 568,
    y = i % 2 === 0 ? 273 : 297;
  const r = 365 * (1 - exp(-5 * t));
  const a = 1 - smooth(t, 0.012, 0.36);
  halo(x, y, 157 + 107 * t, 106, "#ffad76", a * 0.68);
  halo(x, y, 84 + 58 * t, 61, "#fff6c9", exp(-14 * t));
  if (r > 0)
    ellipse(x, y, r, r * 0.574, null, rgb("#ffe0b7", a * 0.89), 2 + 3 * a);
  if (r > 52)
    ellipse(x, y, r - 51, (r - 51) * 0.574, null, rgb("#f5826a", a * 0.75), 2);
  glint(x, y - 8, 84, "#fff8ce", exp(-20 * t), -0.13, 1.4);
  for (const d of dust) {
    const theta = d.angle + 2 * i;
    const px = x + cos(theta) * t * d.vel * 1.57,
      py = y + sin(theta) * t * d.vel * 0.58 - d.lift * t + 335 * t * t;
    const k = 1 - smooth(t, 0.019, d.end);
    if (d.shine) glint(px, py, d.r * 4, "#fff7c7", k, 0.2 + i * t);
    else circle(px, py, d.r, rgb("#ffdda8", k));
  }
}
function studio(t) {
  still("practice");
  const glow = 0.5 + 0.5 * cos(TAU * t);
  halo(100, 53, 526, 388, "#fff6d7", 0.6);
  halo(250, 506, 370, 197, "#ef7864", 0.32 + glow * 0.15);
  for (const p of stars) {
    const age = t + 0.19 - p.start,
      y = p.y - p.vy * age;
    if (age < 0) continue;
    const k = smooth(age, 0, 0.18) * (1 - smooth(age, 0.26, 0.78));
    glint(p.x + p.vx * age, y, p.r, "#fff7d9", k, 0.24 * age);
  }
  edge(0.56, 0.56, "#421938");
}
function drum(t) {
  if (t < 0.9) {
    pad(t);
    stroke(0, t, true);
    stroke(1, t, true);
    onsets.forEach((o, i) => impact(i, t - o));
    stroke(0, t);
    stroke(1, t);
    fadeSides(0.26);
  }
  if (t > 0.72) {
    // A warm sweep from the last strike brings up the studio.
    const r = 31 + 750 * smooth(t, 0.72, 0.898);
    context(() => {
      c.clip(circle(398, 263, r, null));
      studio(t - 0.72);
    });
    if (t < 0.91) {
      circle(398, 263, r, null, "#ffdeb7", 17);
      circle(398, 263, r + 8, null, "#ffeeda", 4);
    }
    rect(rgb("#fff0cb", 0.47 * exp(-12 * (t - 0.72))));
  }
}
module.exports = drum;
