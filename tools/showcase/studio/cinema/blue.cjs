const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  abs,
  clamp,
  smooth,
  mix,
  seq,
  context,
  transform,
  linear,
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
const glass = seq(8833, 31, (r) => ({
  x: 985 * r(),
  y: r() * 610,
  p: TAU * r(),
  v: 41 + r() * 65,
  s: 2 + r() ** 2 * 10,
}));
function steel(x, y, w, h) {
  return linear(
    x - w * 0.5,
    y - h * 0.5,
    x + w * 0.5,
    y + h * 0.5,
    "#242539",
    "#95c8d8",
    "#eaf9fd",
    "#628292",
    "#46536d",
    "#d7f3ee",
    "#42516b",
  );
}
function tuner(x, y, phase) {
  transform(x, y, 0, () => {
    rect(steel(0, -71, 36, 2), -16, -102, 32, 98);
    round(-27, -61, 54, 37, 7, steel(0, -51, 54, 5), "#173748", 3);
    const width = 68 - 42 * (0.5 - 0.5 * cos(phase));
    const turned =
      "M " +
      -width +
      " -148 C " +
      -width * 1.18 +
      " -179 " +
      width * 1.18 +
      " -179 " +
      width +
      " -148 L " +
      width * 0.83 +
      " -112 Q 0 -77 " +
      -width * 0.83 +
      " -112Z";
    path(turned, steel(0, -144, width * 1.75, 30), "#143052", 5);
    path(
      "M " +
        -width * 0.81 +
        " -135 Q " +
        -width * 0.85 +
        " -163 " +
        width * 0.04 +
        " -159",
      null,
      "#e9f8fb",
      4.7,
    );
  });
}
function spool(x, y, i, t) {
  transform(x, y, 0, () => {
    ellipse(5, 14, 50, 41, "#26486179");
    circle(0, 0, 47, steel(0, 5, 54, 85), "#073452", 4);
    const ring = Array.from({ length: 6 }, (_, j) => [
      39 * cos((j * PI) / 3),
      37 * sin((j * PI) / 3),
    ]);
    poly(ring, steel(0, 0, 66, -36), "#204166", 2);
    circle(0, 0, 29, steel(0, 0, 60, 4), "#0f2432", 3);
    for (let j = 0; j < 3; j++)
      ellipse(1, -5 * j, 25, 20, null, steel(0, 0, 54, 4), 4);
    ellipse(0, -13, 22, 18, steel(0, 0, 26, 27), "#133d58", 3);
    transform(0, -13, 0.31 * i + (i === 3 ? t * 1.55 : 0), () => {
      line("#263b4e", 5, [-13, 0], [13, 0]);
      line("#d5e7f7", 2, [-11, -3], [10, -3]);
    });
  });
}
function head(t) {
  rect(linear(0, 0, 0, 540, "#071431", "#1c335a", "#235482", "#0c2042"));
  halo(840, 63, 440, 437, "#69d7f6", 0.34);
  halo(49, 479, 477, 258, "#675aef", 0.25);
  const phase = smooth(t, 0.43, 1.21);
  transform(456, 291, -0.189, () => {
    for (let i = 0; i < 6; i++) {
      const x = -330 + i * 135;
      tuner(x, -68 - i * 5, i === 3 ? 5.61 * phase : i * 0.39);
    }
    const main =
      "M -611 -77 L -502 -84 Q -458 -91 -414 -124 Q -383 -145 -311 -145" +
      " L 327 -170 Q 414 -170 472 -96 Q 546 0 469 82 Q 413 134 331 88 C 191 27 41 194 -85 201 Q -189 212 -273 142 Q -339 94 -431 98" +
      " L -641 113 Z";
    context(() => {
      c.translate(0, 17);
      path(main, "#3c6078", "#071732", 8);
    });
    path(
      main,
      linear(0, -169, 0, 172, "#ebf8e9", "#86cfdc", "#588fb5", "#b9e3eb"),
      "#143858",
      5,
    );
    path("M-405 -119 L325 -157 Q390 -161 421 -125", null, "#f3fff3", 5);
    rect("#203449", -640, -73, 184, 178);
    round(-473, -89, 27, 196, 6, "#fff4c8", "#273e50", 3);
    for (let i = 5; i >= 0; i--) {
      const x = -330 + 135 * i,
        y = -78 + 9 * i;
      const delta = t - 0.82;
      const f = delta > 0 ? sin(delta * 67) * exp(-delta * 3.91) * 11 : 0;
      const bend = i === 3 ? f : 0;
      const start = -56 + i * 29;
      const string =
        "M -636 " +
        start +
        " H -461 Q " +
        (-367 + 81 * i) +
        " " +
        ((start + y) * 0.5 + bend) +
        " " +
        x +
        " " +
        (y + 18);
      path(string, null, "#19314c", 5.8 - i * 0.42);
      path(string, null, "#eee6cc", 3.4 - i * 0.33);
      spool(x, y, i, phase);
    }
    halo(78, -45, 206, 145, "#52d6ff", 0.68 * exp(-4 * abs(t - 0.82)));
    glint(83, -75, 96, "#f1ffff", exp(-7 * abs(t - 0.82)), 0.086, 1.6);
  });
  fadeSides(0.46);
  edge(0.27, 0.74);
}
function solo(t) {
  const pan = t < 2.61;
  if (pan) still("solo", -25, -145, 1228);
  else still("solo");
  const beat = clamp(Math.floor((t - 1.45) / 0.096), 0, 7);
  const at = 1.45 + beat * 0.096;
  const pulse = exp(-12 * (t - at));
  const scale = pan ? 1228 / 960 : 1;
  const x = (180 + beat * 82) * scale - (pan ? 25 : 0),
    y = (436 - 20 * beat) * scale - (pan ? 145 : 0);
  if (pan) {
    halo(x, y, 89, 61, "#57edff", pulse * 0.77);
    glint(x, y, 29, "#efffff", pulse, 0.16, 1.25);
  }
  const angle = 0.44 * sin(2.8 * t);
  const beam = linear(730, 0, 426, 524, "#89e8ff52", "#60beee02");
  poly(
    [
      [693, -24],
      [755, -24],
      [941 + angle * 445, 580],
      [303 + angle * 421, 580],
    ],
    beam,
  );
  halo(709, 5, 223, 186, "#a0ecff", 0.38 + 0.17 * sin(6 * t));
  for (const p of glass) {
    const sparkY = (p.y + 655 - p.v * (t - 1.45)) % 635;
    const sparkX = p.x + 24 * sin(p.p + t);
    if (sparkX < 537 && sparkY < 421) continue;
    const gain = 0.51 + 0.39 * cos(2.5 * t + p.p);
    const s = p.s * (0.47 + gain * 0.53);
    poly(
      [
        [sparkX, sparkY - s],
        [sparkX + s * 0.58, sparkY],
        [sparkX, sparkY + s],
        [sparkX - s * 0.57, sparkY],
      ],
      rgb("#a6f1ff", 0.22 * gain),
      rgb("#ccffff", 0.63 * gain),
      1.2,
    );
  }
  if (!pan) {
    const sweep = t - 2.61;
    const light = exp(-4 * sweep);
    const headX = mix(134, 928, smooth(sweep, 0, 0.68));
    const headY = mix(447, 229, smooth(sweep, 0, 0.68));
    const level = sin(PI * smooth(sweep, 0, 0.68));
    halo(headX, headY, 196, 76, "#b6fcff", 0.64 * level);
    glint(headX, headY, 50, "#ffffff", 0.96 * level, 0.17, 1.2);
    rect(rgb("#a7edff", 0.53 * light));
  }
  edge(0.63, 0.6, "#001e52");
}
function blue(t) {
  if (t < 1.45) head(t);
  else solo(t);
  rect(rgb("#9ce5ff", 0.3 * exp(-14 * abs(t - 1.45))));
}
module.exports = blue;
