const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  min,
  max,
  clamp,
  smooth,
  mix,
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
  round,
  halo,
  glint,
  still,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
const carved = seq(201, 35, (r) => ({
  y: r() * 296 - 148,
  x: r() * 760 - 23,
  w: r() * 420 + 47,
  offset: r() * 8 - 4,
  opacity: 0.04 + r() * 0.1,
}));
const flakes = seq(205, 77, (r) => ({
  x: r() * 130 - 64,
  y: r() * 157 - 156,
  r: 1 + r() * 3.1,
  a: TAU * r(),
}));
function pick(x, y, a) {
  transform(x, y, a, () => {
    const shape =
      "M -12 -6 Q -50 -57 -66 -109 C -86 -166 78 -174 72 -119 Q 61 -68 14 -7 Q 2 7 -12 -6Z";
    context(() => {
      c.translate(-5, 8);
      path(shape, "#070c2e66", "#160f3066", 5);
    });
    context(() => {
      c.translate(-1, 4);
      path(shape, "#821f48", "#421739", 4);
    });
    const body = path(
      shape,
      linear(-39, -145, 48, 0, "#ffb899", "#ea5682", "#c9205e", "#862243"),
      "#ffc4a5",
      2,
    );
    context(() => {
      c.clip(body);
      for (const d of flakes)
        ellipse(d.x, d.y, d.r * 1.5, d.r * 0.62, "#fff7dd32", null, 0, d.a);
      path("M-59 -97 Q-93 -170 61 -136 Q-45 -143 -59 -97Z", "#ffe9c3cb");
      path("M60 -90 Q44 -39 10 -12 Q47 -79 60 -90Z", "#f88b97");
    });
    path(
      "M -27 -95 Q -4 -110 6 -119 Q 4 -103 25 -97 Q 4 -86 0 -65 Q -9 -92 -27 -95 Z",
      "#ffecb3",
    );
    path("M -17 -74 Q -5 -54 24 -76 Q -5 -42 -17 -74Z", "#ffecb3");
  });
}
function guitarBody() {
  rect(
    radial(-95, -92, 638, "#fdf6d4", "#b2e2de", "#6796b3", "#203a5b"),
    -635,
    -488,
    1270,
    990,
  );
  path(
    "M-590 405L-590 -467 L-235 -460 C-149 -246 -152 -264 64 -275 Q195 -290 174 -234 Q162 -203 76 -182 L93 141 Q100 230 -92 209 C-240 197 -239 374 -271 442Z",
    linear(0, -282, 0, 285, "#6baebe", "#bbdfdf", "#e2efd8", "#71a4b8"),
    "#405c7b",
    10,
  );
  path(
    "M-590 414L-590 -467 L-301 -447 Q-272 -232 -174 -205 Q -143 -180 33 -188 L89 131 Q -25 148 -148 150 Q -259 140 -317 398Z",
    linear(-231, -221, -338, 236, "#b3b59f", "#fff6d6", "#cbc6b2"),
    "#45576d",
    6,
  );
  for (const xx of [-400, -126]) {
    round(xx - 68, -185, 134, 370, 17, "#131c35", "#3a495b", 8);
    for (const px of [xx - 26, xx + 26]) {
      round(
        px - 24,
        -155,
        48,
        310,
        21,
        linear(
          px - 28,
          0,
          px + 28,
          0,
          "#1a2436",
          "#3b485c",
          "#202e43",
          "#0c1930",
        ),
        "#0e1522",
        2,
      );
      for (let i = 0; i < 6; i++) {
        const y = -120 + 48 * i;
        circle(
          px,
          y,
          14,
          linear(
            px - 9,
            y - 15,
            px + 14,
            y + 16,
            "#374458",
            "#f2eee6",
            "#96adb6",
            "#383846",
          ),
          "#131732",
          2,
        );
        if (px < xx) line("#2d3440", 3, [px - 5, y - 7], [px + 5, y + 7]);
      }
    }
    for (const dy of [-167, 167]) circle(xx, dy, 9, "#c8d8d7", "#16192a", 2);
  }
  // The fret spacing grows towards the headstock.
  round(28, -158, 694, 324, 14, "#1b2635", "#605544", 7);
  round(
    23,
    -155,
    688,
    311,
    9,
    linear(0, -145, 0, 144, "#2e2731", "#543239", "#3b2728", "#362a37"),
    "#ddd7ac",
    7,
  );
  for (const d of carved)
    if (d.x > 36)
      line(
        rgb("#ecb39f", d.opacity),
        1.5,
        [d.x, d.y],
        [d.x + d.w, d.y + d.offset],
      );
  let px = 33,
    dx = 97;
  for (let i = 0; i < 5; i++) {
    const x = px + dx;
    if (i % 2 === 1)
      circle(
        x - dx * 0.5,
        0,
        18,
        linear(
          x - dx * 0.5,
          -22,
          x - dx * 0.45,
          24,
          "#8aa0b4",
          "#e9ddcb",
          "#b2cccd",
        ),
        "#171627",
        3,
      );
    round(
      x - 6,
      -155,
      13,
      310,
      5,
      linear(
        x - 8,
        0,
        x + 7,
        0,
        "#1e2434",
        "#94acad",
        "#ffeed5",
        "#acbbc5",
        "#48435b",
      ),
      "#272439",
      1,
    );
    px = x;
    dx *= 1.061;
  }
}
function string(i, t) {
  const y = i * 48 - 120;
  const at = i * 0.078 + 0.035,
    last = 0.615 + (5 - i) * 0.04;
  const phase = t >= last ? t - last : t - at;
  const dir = t >= last ? -1 : 1;
  const speed = (9 + 1.18 * i) * TAU;
  const amplitude =
    dir * (phase < 0 ? smooth(phase, -0.032, 0) : exp(-5.7 * phase)) * 16;
  const profile = (x, dt) => {
    const finger = clamp((x + 648) / 1390);
    const harmonics =
      sin(finger * PI) * cos(speed * dt) +
      sin(finger * TAU) * cos(2 * speed * dt) * 0.25;
    return y + amplitude * harmonics;
  };
  const points = (dt) =>
    Array.from({ length: 51 }, (_, j) => [
      j * 25 - 616,
      profile(j * 25 - 616, dt),
    ]);
  const p = points(max(0, phase));
  const size = 6.3 - i * 0.69;
  line("#100e2580", size + 3, ...p.map(([x, height]) => [x - 3, height + 10]));
  if (phase > 0 && phase < 0.33) {
    const vibration = exp(-5.4 * phase);
    for (const dt of [0.016, 0.029, 0.041])
      line(rgb("#73e8ff", 0.38 * vibration), size + 2, ...points(phase - dt));
    const ax = -277 + phase * 2751 * dir,
      ay = profile(ax, phase);
    halo(ax, ay, 102, 28, "#84e7ff", vibration * 0.8);
    glint(ax, ay, 34 * vibration, "#c6faff", vibration, 0.1, 2.4);
  }
  line("#282a39", size + 2, ...p);
  line(
    linear(
      -445,
      0,
      390,
      0,
      "#788ea4",
      "#ffefc0",
      "#e2ecf5",
      "#98989a",
      "#dceeff",
    ),
    size,
    ...p,
  );
  line("#fff7dbd8", 1.2, ...p.map(([x, height]) => [x, height - size * 0.3]));
}
function instrument(t) {
  rect(linear(0, 0, 0, 540, "#081733", "#163954"));
  transform(516, 252, -0.27, () => {
    guitarBody();
    for (let i = 0; i < 6; i++) string(i, t);
    const y =
      t < 0.55
        ? min(192, ((t - 0.035) * 48) / 0.078 - 120)
        : 120 - ((t - 0.615) * 48) / 0.04;
    pick(-278 + 45 * sin(6.9 * t), y + 14, 0.22 + sin(t * 7) * 0.31);
  });
  halo(846, 68, 444, 367, "#79d7ff", 0.16);
  fadeSides(0.36);
}
function resonating(t) {
  still("frets");
  halo(149, 313, 471, 421, "#106cbb", 0.29);
  // A dying blue resonance reflected in the cabinet glass.
  for (let f = 0; f < 3; f++) {
    const points = Array.from({ length: 74 }, (_, j) => {
      const x = j * 7 - 6;
      const gain = 30 + 85 * exp(-1.86 * t);
      const y =
        291 +
        f * 7 +
        sin(0.03 * x - t * 9 + f * 0.24) * gain * sin((PI * x) / 515) ** 2;
      return [x, y];
    });
    const color = linear(
      0,
      0,
      475,
      0,
      "#3694ec00",
      f === 0 ? "#a1ecffa8" : "#5394ef6c",
      "#4bb5ff00",
    );
    line(color, f === 0 ? 2.3 : 1.5, ...points);
    for (const q of [14, 31, 48]) {
      const index = (q + Math.floor(42 * t)) % 74;
      const [x, y] = points[index];
      if (f === 0) halo(x, y, 28, 10, "#82eaff", 0.6);
    }
  }
  edge(0.52, 0.58, "#081638");
}
function guitar(t) {
  if (t < 0.95) instrument(t);
  if (t > 0.78) {
    const y = mix(812, -266, smooth(t, 0.78, 0.95));
    context(() => {
      c.clip(
        poly(
          [
            [0, 552],
            [0, y],
            [960, y - 263],
            [960, 552],
          ],
          null,
        ),
      );
      resonating(t - 0.78);
    });
    line("#64d9ff", 10, [0, y], [960, y - 263]);
    line("#fff9fb", 3.5, [0, y - 2], [960, y - 265]);
    line("#81acffbb", 2.5, [0, y - 21], [960, y - 284]);
    halo(458, y - 120, 374, 93, "#82edff", 0.36);
  }
}
module.exports = guitar;
