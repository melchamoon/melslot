// Two decks, two styluses and a matched pair of independent records.
const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  min,
  abs,
  smooth,
  mix,
  context,
  transform,
  linear,
  radial,
  rect,
  poly,
  line,
  circle,
  round,
  halo,
  glint,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
function star(x, y, r, fill, border, width, angle = -PI / 2) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const v = angle + (i * PI) / 5,
      R = i % 2 ? r * 0.5 : r;
    return [x + cos(v) * R, y + sin(v) * R];
  });
  poly(points, fill, border, width);
}
function luster(x, y, r) {
  return linear(
    x - r * 0.72,
    y - r * 0.65,
    x + r * 0.63,
    y + r * 0.65,
    "#6a3042",
    "#deb769",
    "#fff3c7",
    "#c78143",
    "#703141",
    "#f7ba72",
  );
}
function record(t, side) {
  const a = (t * TAU * 33.33) / 60;
  const r = 185;
  circle(0, 9, 200, "#211123", "#100e1b", 5);
  circle(0, 0, 197, luster(0, 0, 186), "#290e26", 3);
  circle(0, 0, 191, "#291226", "#ffefad", 2);
  transform(0, 0, a, () => {
    for (let i = 0; i < 78; i++) {
      const b = (TAU * i) / 78;
      line(
        i % 4 ? "#e47563" : "#fff6ae",
        2.61,
        [cos(b) * 186, sin(b) * 186],
        [cos(b) * 190, sin(b) * 190],
      );
    }
    // As the record rotates its fine concentric grooves catch the light.
    const vinyl = c.createConicGradient(0.82 - a + 0.2 * sin(t * TAU), 0, 0);
    const levels = [
      "#171124",
      "#451f3e",
      "#21162c",
      "#7e406a",
      "#241532",
      "#140f20",
      "#45203d",
      "#4e3852",
      "#171124",
    ];
    levels.forEach((shade, i) =>
      vinyl.addColorStop(i / (levels.length - 1), shade),
    );
    circle(0, 0, r, vinyl, "#171324", 2);
    for (let i = 0; i < 32; i++)
      circle(
        0,
        0,
        r - 6 - i * 3.21,
        null,
        i % 7 === 0 ? "#e29a7554" : "#ebb9f628",
        0.9,
      );
    const jewel = side === 0 ? "#b8153a" : "#ab2857";
    circle(0, 0, 79, luster(5, -9, 77), "#2f1226", 5);
    circle(
      0,
      0,
      73,
      radial(-31, -47, 131, "#fd9474", jewel, "#781535"),
      "#85354d",
      2,
    );
    circle(0, 0, 66, null, "#ffdc99", 2);
    star(0, 0, 52, luster(0, 0, 29), "#fff6b9", 2);
    circle(0, 0, 13, "#8d433e", "#e29564", 3);
    circle(0, 0, 8, luster(0, 0, 9));
  });
  const g = cos(a * 2) * 0.61 + 0.42;
  glint(-161, -113, 20, "#ffe590", g, 0.1);
}
function stylus(t) {
  const angle = mix(0.07, -0.522, smooth(t, 0.18, 0.96));
  transform(212, -186, angle, () => {
    const j = 1 - smooth(t, 0.89, 1.02);
    const x = -95 + j * 11;
    const v = linear(
      -83,
      -29,
      75,
      126,
      "#30132b",
      "#ef9f4d",
      "#ffffcf",
      "#be6350",
      "#3b1930",
    );
    line("#0d1024", 18, [4, -25], [x + 41, 91], [x, 121]);
    line(v, 12, [2, -26], [x + 41, 90], [x, 121]);
    line("#fff6c1ac", 2, [-2, -26], [x + 37, 88], [x - 3, 118]);
    transform(x, 120, 0.91, () => {
      round(-14, -7, 31, 52, 6, luster(2, 10, 23), "#53182d", 3);
      round(-10, 14, 23, 20, 3, "#da3755", "#99183d", 2);
      circle(0, 44, 5, "#fff6c1");
      const k = exp(-13 * abs(t - 1));
      halo(0, 43, 98, 81, "#ff9b54", k * 0.76);
      glint(0, 43, 66, "#fff0b2", k, 0.18, 1.37);
    });
    circle(0, 0, 34, "#251328", "#541428", 4);
    circle(0, 0, 31, luster(0, 0, 30), "#ffdea1", 1.6);
    circle(0, 0, 23, "#4b1e37", "#73454d", 2);
    line("#dda870", 4, [-9, -8], [7, 9]);
  });
}
function deck(t, side) {
  const sign = side === 0 ? -1 : 1;
  const x = 480 + sign * (232 + 198 * (1 - smooth(t, 0, 0.78)));
  transform(x, 254, 0, () => {
    round(
      -215,
      -211,
      429,
      428,
      22,
      linear(-229, -232, 237, 253, "#b23b4a", "#67213b", "#35152c"),
      "#ed9761",
      3,
    );
    round(-207, -203, 413, 411, 14, null, "#e5825e82", 1.5);
    record(t, side);
    const elapsed = t - 1;
    if (elapsed >= 0) {
      for (let i = 0; i < 2; i++) {
        const dt = elapsed - i * 0.125;
        if (dt <= 0) continue;
        const r = 128 + 223 * (1 - exp(-dt * 2.63));
        circle(0, 0, r, null, rgb("#ffd681", exp(-dt * 3) * 0.91), 4.7);
      }
    }
    context(() => {
      c.scale(sign, 1);
      stylus(t);
    });
  });
}
function double(t) {
  const pulse = 0.5 + 0.5 * cos(TAU * 2.5 * t);
  rect(radial(480, 173, 614, "#8d243a", "#53142f", "#1d1632"));
  for (let i = 0; i <= 34; i++) {
    const x = i * 29 - 8;
    const gain = 0.38 + 0.46 * (0.5 + 0.5 * sin(i * 0.99 - t * 5.16));
    round(x, 17, 16, 8, 4, rgb("#ffcf77", gain));
    halo(x + 8, 17, 33, 27, "#ff783c", 0.37 * gain);
  }
  deck(t, 0);
  deck(t, 1);
  const intensity = exp(-5 * abs(t - 1));
  halo(480, 232, 530, 354, "#ff9847", intensity * 0.63);
  if (t > 1) {
    const dt = t - 1;
    for (let i = 0; i < 11; i++) {
      const k = (dt * 2.2 + i * 1.23) % TAU;
      const x = 480 + 454 * cos(k),
        y = 247 + 252 * sin(k);
      glint(
        x,
        y,
        15 + 14 * sin(i) ** 2,
        "#ffedb1",
        (0.44 + 0.39 * sin(i * 91 + dt * 6)) * min(1, dt * 7),
        k,
        1.21,
      );
    }
    halo(236, 258, 171, 155, "#ff9325", 0.06 + 0.08 * pulse);
    halo(704, 258, 171, 155, "#ff694b", 0.06 + 0.08 * pulse);
  }
  edge(0.79, 0.54, "#2b0b22");
  fadeSides(0.28);
}
module.exports = double;
