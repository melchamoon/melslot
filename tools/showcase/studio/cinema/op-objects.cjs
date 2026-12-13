const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  min,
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
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
function hardware(x, y, w, h) {
  const metal = linear(
    x - w * 0.5,
    0,
    x + w * 0.5,
    0,
    "#231c39",
    "#647085",
    "#fee7c7",
    "#8a8185",
    "#453d4f",
    "#242433",
    "#c0a8a2",
  );
  round(x - w * 0.5, y, w, h, 6, metal, "#16152a", 3);
}
const lathe = seq(71, 48, (r) => ({
  r: 119 + 291 * r(),
  opacity: 0.05 + 0.17 * r(),
  bright: r() > 0.5,
}));
function brass(a) {
  const g = c.createConicGradient(a * 0.5 + 0.3, 0, 0);
  const bloom = [
    "#8a5036",
    "#d29044",
    "#fff0ba",
    "#dc913e",
    "#854236",
    "#cc8f4c",
    "#fff5bc",
    "#d99c56",
    "#8b5437",
  ];
  bloom.forEach((shade, i) => g.addColorStop(i / (bloom.length - 1), shade));
  context(() => {
    c.scale(1, 0.348);
    circle(0, 17, 411, "#a1643c", "#251b28", 8);
    circle(0, 14, 411, null, "#f8d089", 3.5);
    circle(0, 0, 411, g, "#d28e44", 3);
    for (const p of lathe)
      circle(
        0,
        0,
        p.r,
        null,
        rgb(p.bright ? "#fff2b8" : "#713018", p.opacity),
        1.6,
      );
    circle(0, 1, 407, null, "#ffe995", 2.5);
    circle(0, 0, 114, "#a0582d48", "#664023", 2.7);
  });
  path(
    "M -116 -2 Q -92 -17 -68 -54 Q -35 -94 24 -84 Q 67 -75 82 -42 Q 98 -15 116 -2 Q 11 74 -116 -2Z",
    linear(
      -114,
      0,
      105,
      -7,
      "#875035",
      "#bf7d3e",
      "#ffe4a5",
      "#e8a456",
      "#824430",
      "#ad6132",
      "#efba6c",
    ),
    "#95522a",
    1.4,
  );
  ellipse(0, -78, 47, 14, "#e5b466", "#955622", 2);
  ellipse(0, -83, 38, 16, "#25192a", "#171723", 2);
  round(-37, -101, 74, 17, 6, "#392d38", "#281d26", 3);
  ellipse(0, -102, 38, 11, "#655258", "#382737", 2);
}
function crash(t) {
  const hit = [0.04, 0.52, 0.79, 1.04, 1.56, 2.04];
  const age = t - hit.reduce((m, n) => (n <= t ? n : m), -1);
  const signal = hit.reduce(
    (s, h) => s + (t < h ? 0 : exp(-5.1 * (t - h)) * sin(21 * (t - h))),
    0,
  );
  const angle = -0.065 + 0.18 * signal;
  rect(linear(0, 0, 0, 540, "#131b32", "#593445", "#8e4542", "#2c202f"));
  for (const [x, y, k] of [
    [47, 174, 124],
    [667, 30, 115],
    [308, -23, 81],
    [922, 231, 88],
  ]) {
    halo(x, y, k * 1.6, k * 1.6, "#f79654", 0.4);
    halo(x, y, k, k, "#ffdf7d", 0.42);
    circle(x, y, k * 0.34, "#ffdf9e63");
  }
  // The stand is fixed, the spring-felt mount tilts around its support.
  hardware(419, 279, 27, 334);
  hardware(420, 405, 55, 47);
  line("#302337", 15, [431, 448], [493, 446]);
  for (const x of [93, 854]) {
    round(
      x - 176,
      417,
      351,
      135,
      36,
      linear(x - 132, 0, x + 118, 0, "#351c31", "#b95d43", "#5b253b"),
      "#131226",
      6,
    );
    ellipse(x, 432, 179, 57, "#504455", "#a4a09d", 12);
    ellipse(x, 428, 163, 50, "#594952", "#201c29", 7);
    for (const side of [-1, 1]) hardware(x + side * 121, 478, 18, 103);
  }
  transform(420, 265, angle, () => brass(angle));
  hardware(412, 112, 19, 52);
  path(
    "M 405 124 L 376 111 Q 365 105 371 89 Q 383 86 388 94 L 413 106 L 441 93 Q 454 87 456 101 Q 455 109 445 113 L 424 125 Z",
    linear(375, 90, 450, 110, "#9da2a9", "#e2d3bc", "#66533f", "#d3bbb1"),
    "#372933",
    3,
  );
  // Reflected highlights travel with the wobble.
  const x = 672,
    y = 310 + angle * 250;
  halo(x, y, 112, 68, "#ffca58", exp(-9 * age));
  glint(x, y, 66, "#fff7c1", exp(-11 * age), angle, 1.77);
  const lift = hit.reduce((v, h) => {
    const d = t - h;
    return min(v, d < 0 ? smooth(-d, 0, 0.157) : 1 - exp(-21 * d));
  }, 1);
  transform(1032, -34, 2.38 + 0.585 * lift, () => {
    path(
      "M-100 -17 L 414 -13 Q 462 -12 488 -6 Q 517 -19 522 -2 Q 521 15 491 7 Q 451 11 413 13 L -100 17 Z",
      linear(
        0,
        -16,
        0,
        16,
        "#b17349",
        "#e9ad72",
        "#ffda94",
        "#bd7b51",
        "#8d5149",
      ),
      "#442536",
      2.5,
    );
    line("#ffefbc", 2, [144, -8], [378, -9], [454, -5]);
  });
  halo(120, 16, 583, 394, "#e9774b", 0.18);
  fadeSides(0.47);
  edge(0.54, 0.53, "#170e2c");
}
function speaker(t) {
  rect(linear(0, 0, 0, 490, "#0f1d32", "#343752", "#15162a"));
  const hz = 0.55 + 0.26 * sin(t * PI * 8) + 0.16 * sin(t * 39);
  const stroke = linear(
    0,
    72,
    0,
    518,
    "#39435d",
    "#bfb5a6",
    "#6b687c",
    "#0a1227",
  );
  const x = 114,
    y = 406;
  for (const [r, shade] of [
    [343, "#091426"],
    [320, stroke],
    [306, "#080f22"],
    [280, radial(x, y, 304, "#41526a", "#122440", "#1e3351", "#0c1020")],
  ])
    circle(x, y, r, shade);
  for (let i = 0; i < 10; i++) {
    const v = (i * PI) / 5;
    circle(x + cos(v) * 311, y + sin(v) * 311, 6, "#121421", "#637485", 1.5);
  }
  for (let i = 0; i < 5; i++)
    circle(x, y, 222 + i * 11 + 6 * hz, null, "#0a1728", 4);
  circle(
    x,
    y,
    117 + hz * 7,
    radial(x - 42, y - 51, 168, "#698793", "#1e354e", "#121b37"),
    "#121827",
    3,
  );
  // Amplifier cone behind a perforated screen.
  for (let i = -4; i < 48; i++) {
    line("#06142269", 3, [i * 10, 0], [i * 10 + 41, 540]);
    line("#14203180", 3, [0, i * 12], [441, i * 12 + 10]);
  }
  round(378, -37, 593, 641, 44, "#182537", "#0a0f26", 8);
  round(
    399,
    -37,
    535,
    620,
    12,
    linear(411, 0, 942, 0, "#182941", "#3b5162", "#18273d"),
    "#576777",
    4,
  );
  for (let i = 0; i < 8; i++)
    line("#132437a6", 1, [400, i * 76], [935, i * 76]);
}
function knob(x, y, r, turn, lit) {
  transform(x, y, 0, () => {
    for (let i = 0; i <= 20; i++) {
      const a = 0.78 * PI + i * 0.072 * PI;
      const s = i % 4 ? 7 : 14;
      line(
        i <= turn * 20 && lit ? "#97f3fc" : "#84939b",
        i % 4 ? 2 : 4,
        [(r + 11) * cos(a), (r + 11) * sin(a)],
        [(r + 11 + s) * cos(a), (r + 11 + s) * sin(a)],
      );
    }
    circle(0, 8, r + 3, "#0a1024", "#13192d", 4);
    circle(
      0,
      0,
      r,
      linear(
        -71,
        -55,
        48,
        93,
        "#7890a0",
        "#c5d1c6",
        "#3f4d65",
        "#2a384b",
        "#8598a0",
      ),
      "#121731",
      4,
    );
    circle(0, 0, r - 6, "#151f37", "#3f5063", 2);
    circle(
      0,
      0,
      r - 12,
      radial(-r * 0.4, -r * 0.6, r * 1.45, "#455769", "#232e45", "#0e1629"),
    );
    transform(0, 0, PI * (0.78 + turn * 1.44), () => {
      line(lit ? "#92eeff" : "#d3d4c8", 6, [r * 0.34, 0], [r * 0.88, 0]);
    });
  });
}
function amplifier(t) {
  const on = t > 0.39;
  const turn = smooth(t, 0.41, 1.15);
  speaker(t);
  knob(533, 130, 72, 0.61, on);
  knob(790, 130, 72, 0.175 + turn * 0.54, on);
  // LEDs react to the chord as the jack seats.
  for (let i = 0; i < 15; i++) {
    const x = 458 + i * 29;
    const power = t > 0.37 ? turn * 9 + 3 + sin(t * TAU * 4) * 2.2 : -1;
    const tone = i < 11 ? "#50e9ea" : "#ffbd6f";
    round(x, 247, 19, 29, 3, "#0c1a34", "#89909b", 1);
    if (i <= power) {
      round(x + 2, 249, 15, 23, 2, tone);
      halo(x + 9, 258, 26, 26, tone, 0.32);
    }
  }
  const x = 664,
    y = 376;
  circle(x, y, 67, "#15233b", "#0f1427", 3);
  const polygon = Array.from({ length: 6 }, (_, idx) => [
    x + 57 * cos((idx * PI) / 3),
    y + 57 * sin((idx * PI) / 3),
  ]);
  poly(
    polygon,
    linear(
      x - 47,
      y - 53,
      x + 32,
      y + 38,
      "#b1cace",
      "#eeeacc",
      "#607589",
      "#b7d3d8",
      "#38415c",
    ),
    "#111832",
    3,
  );
  circle(x, y, 39, "#0c1629", "#f4e9cb", 5);
  circle(x, y, 30, "#12223a", "#516072", 4);
  // The plug recedes into the socket, with the cable pulled by its ferrule.
  const z = smooth(t, 0.013, 0.395);
  const px = mix(-289, -12, z);
  transform(x, y, -0.225, () => {
    const ribbon =
      "M " +
      (px - 181) +
      " 0 Q " +
      (px - 330) +
      " -18 " +
      (px - 377) +
      " 128 Q " +
      (px - 410) +
      " 232 " +
      (px - 640) +
      " 192";
    path(ribbon, null, "#08101e", 47);
    path(ribbon, null, "#233046", 39);
    path(ribbon, null, "#425266", 5);
    if (px < 0) {
      const at = min(px + 121, 4);
      const nickel = linear(
        0,
        -17,
        0,
        17,
        "#2f3851",
        "#ede2c8",
        "#fff6e2",
        "#63687d",
        "#1e293d",
      );
      round(px, -17, at - px, 34, 5, nickel, "#151a34", 2);
      if (px < -100) rect("#232337", px + 93, -17, 7, 34);
    }
    round(
      px - 212,
      -36,
      216,
      72,
      6,
      linear(
        0,
        -36,
        0,
        36,
        "#293647",
        "#90a3b0",
        "#c6d9dd",
        "#394861",
        "#091323",
        "#364d64",
      ),
      "#07112b",
      4,
    );
    round(px - 221, -30, 63, 60, 7, "#101b35", "#080f24", 3);
    for (let i = 0; i < 5; i++)
      round(px - 221 + i * 12, -29, 6, 58, 3, "#405165");
    for (let i = 0; i < 7; i++)
      line("#17243b66", 1.5, [px - 113 + i * 9, -34], [px - 127 + i * 9, 31]);
    round(px - 28, -37, 13, 74, 2, "#f5aa52", "#102234", 2);
  });
  halo(199, 49, 531, 387, "#2a8cc9", 0.19);
  if (on) {
    halo(664, 372, 175, 96, "#8adfff", exp(-(t - 0.39) * 7) * 0.76);
    glint(704, 345, 61, "#daffff", exp(-(t - 0.39) * 5), -0.17, 1.5);
  }
  fadeSides(0.44);
  edge(0.57, 0.68);
}
module.exports = { crash, amplifier };
