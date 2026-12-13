const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  max,
  abs,
  clamp,
  smooth,
  seq,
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
  arc,
  glint,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
const flecks = seq(780, 72, (r) => ({
  x: r() * 1080 - 60,
  y: r() * 583 - 24,
  t: r() * 4,
  s: r() * 4 + 1.4,
  a: r() * TAU,
  v: r() * 64 + 19,
}));
function tick(t) {
  const count = clamp(Math.floor(t * 2), 0, 3);
  const age = t - 0.5 * count;
  const power = exp(-6 * age) * (count ? 1 : 0.07);
  rect(radial(480, 270, 561, "#111b40", "#11102e", "#070819"));
  for (let side of [-1, 1]) {
    transform(480, 270, 0, () => {
      c.scale(side, 1);
      for (let j = 0; j < 6; j++) {
        const x = 252 + j * 62;
        const r = clamp(239 - ((t * 203 + j * 81) % 275), 0, 296);
        const color = j % 2 ? "#a172ee" : "#f67fb4";
        path(
          "M " + (x + 92) + " -152 L " + x + " 0 L " + (x + 92) + " 152",
          null,
          rgb(color, 0.1 + 0.33 * (r / 239)),
          9,
        );
      }
    });
  }
  transform(480, 270, 0, () => {
    circle(0, 0, 226, "#101236", "#281944", 8);
    for (let i = 0; i < 3; i++) {
      const lit = i < count,
        ang = (TAU * i) / 3 - PI / 2;
      const tone = lit ? "#fcad64" : "#434678";
      const open = lit ? smooth(t, 0.5 * (i + 1), 0.5 * (i + 1) + 0.13) : 0;
      arc(0, 0, 212, ang + 0.04, ang + TAU / 3 - 0.04, "#1b1d44", 23);
      arc(0, 0, 212, ang + 0.04, ang + TAU / 3 - 0.04, rgb(tone, 0.41), 11);
      if (open > 0) {
        arc(
          0,
          0,
          212,
          ang + 0.04,
          ang + 0.04 + open * (TAU / 3 - 0.08),
          "#ee6793",
          15,
        );
        arc(
          0,
          0,
          212,
          ang + 0.04,
          ang + 0.04 + open * (TAU / 3 - 0.08),
          "#fff4b4",
          6,
        );
      }
    }
    circle(0, 0, 193, null, "#9171cd", 2);
    circle(0, 0, 166, null, "#444a85", 2);
    circle(
      0,
      0,
      156,
      radial(0, 0, 156, "#090d23", "#0e0d23", "#231944"),
      "#09102a",
      4,
    );
    const spin = TAU * smooth(t, 0, 2.5);
    for (let i = 0; i < 72; i++) {
      const a = (TAU * i) / 72 + spin;
      const r = i % 6 ? 181 : 173;
      line(
        i % 6 ? "#6e64b9" : "#fedb9d",
        i % 6 ? 2.5 : 4,
        [r * cos(a), r * sin(a)],
        [187 * cos(a), 187 * sin(a)],
      );
    }
    if (count && age < 0.42) {
      const r = 195 + 190 * (1 - exp(-7 * age));
      circle(0, 0, r, null, rgb("#febfac", power * 0.62), 4);
      halo(0, 0, 421, 380, "#a949ff", power * 0.23);
    }
  });
  if (t > 2.16) {
    const v = smooth(t, 2.16, 2.51);
    halo(480, 259, 682, 460, "#fff5bc", v * 0.86);
    halo(480, 259, 712, 57, "#ffdc76", v * 0.9);
  }
}
function microphone() {
  // Art deco grille, yoke and brass locking screws, without brand marks.
  const steel = linear(
    -100,
    0,
    110,
    8,
    "#743549",
    "#d89a46",
    "#ffe9ac",
    "#fff7e7",
    "#d3954b",
    "#894338",
    "#ffe38f",
  );
  round(
    -15,
    139,
    30,
    312,
    8,
    linear(-15, 0, 15, 0, "#502034", "#ffbf59", "#ffe6a9", "#773343"),
    "#351326",
    3,
  );
  path("M-100 21 V68 Q-100 148 0 148 Q100 148 100 68 V21", null, "#401835", 22);
  path("M-100 21 V68 Q-100 148 0 148 Q100 148 100 68 V21", null, steel, 14);
  for (const x of [-97, 97]) {
    circle(x, 20, 23, steel, "#521a35", 3);
    circle(x, 20, 14, "#9a4f41", "#f3c55e", 1.9);
    line("#6f2834", 4, [x - 4, 14], [x + 4, 26]);
  }
  round(-81, -132, 162, 250, 63, steel, "#210f24", 6);
  round(-73, -123, 146, 231, 57, null, "#ffecb1", 3);
  for (let i = 0; i < 11; i++) {
    const y = i * 19 - 112;
    const w = clamp(64 - 27 * (abs(y + 8) / 106) ** 8, 33, 64);
    for (const side of [-1, 1]) {
      round(
        side < 0 ? -w : 9,
        y,
        w - 9,
        12,
        5,
        linear(0, y, 0, y + 11, "#5c2832", "#251124", "#682837"),
        "#4b2432",
        1.6,
      );
    }
  }
  line("#fff9ca", 3.2, [-3, -92], [-3, 71]);
  ellipse(0, 79, 20, 19, "#a55f31", "#ffc971", 3);
  ellipse(0, 79, 13, 13, "#f6bd6f", "#4a2439", 3);
  circle(-3, 75, 4, "#fffbee");
  path("M -65 -79 Q-55 -118 -16 -120", null, "#fffefd", 4);
}
function lounge(t) {
  rect(radial(480, 207, 533, "#ae4356", "#5a174c", "#301036", "#1f1032"));
  // Velvet swags and the row of bulbs above the central follow spot.
  for (let i = -1; i < 14; i++) {
    const x = 78 * i - 32;
    const y = 29 - 0.3 * (i - 6) ** 2;
    const shade = linear(
      x,
      0,
      x + 89,
      0,
      "#360e30",
      "#792044",
      "#ab3853",
      "#441338",
    );
    path(
      "M" +
        x +
        " -20 h 92 q-42 370 21 688 h-129 Q " +
        (x + 14) +
        " 266 " +
        x +
        " -20Z",
      shade,
    );
    circle(x + 44, y, 9, "#fff6bc", "#cf8b48", 3);
    halo(x + 44, y, 54, 67, "#ffce64", 0.41 + 0.22 * sin(i * 0.74 + t * 6));
  }
  for (const sign of [-1, 1]) {
    const x = 480 + sign * (289 + 42 * sin(t * 1.68));
    const y = 26;
    const beam = linear(x, y, 480, 473, "#ffefa0a8", "#ffa68920");
    poly(
      [
        [x - 17, y],
        [x + 19, y],
        [705 + sign * 153, 561],
        [230 + sign * 153, 561],
      ],
      beam,
    );
    halo(x, y, 108, 78, "#fff7bc", 0.75);
  }
  halo(480, 262, 299, 318, "#ffcc74", 0.74);
  for (const p of flecks) {
    const y = ((p.y + t * p.v + 675) % 656) - 27;
    const bright = 0.52 + 0.42 * sin(5 * t + p.a);
    const x = p.x + 23 * sin(t + p.a);
    if (x > 349 && x < 594) continue;
    if (p.s > 4.5) glint(x, y, p.s * 3, "#ffedad", bright, p.a + t);
    else circle(x, y, p.s, rgb("#ffeeb0", bright * 0.82));
  }
  transform(480, 201, -0.07 + sin(t * 2.2) * 0.026, () => {
    microphone();
    glint(-47, -111, 34, "#fffee0", max(0, cos(4 * t)), 0.13);
    glint(68, 47, 22, "#fffde1", max(0, sin(4 * t)), 0.1);
  });
  rect(rgb("#fff2b3", 0.79 * exp(-4.4 * t)));
  edge(0.8, 0.56, "#2e0d2e");
  fadeSides(0.33);
}
function countdown(t) {
  if (t < 2.5) tick(t);
  else lounge(t - 2.5);
}
module.exports = countdown;
