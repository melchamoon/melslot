const {
  c,
  TAU,
  sin,
  cos,
  exp,
  abs,
  seq,
  context,
  linear,
  rect,
  path,
  circle,
  halo,
  still,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
const { shell, burst } = require("./pyrotechnics.cjs");
const { skyline } = require("./skyline.cjs");
const gold = ["#ffbd5f", "#fff0a9", "#fffce8"],
  rose = ["#ec777d", "#ffc3a2", "#ffe8aa"];
const cityEvents = [
  shell(1.03, 411, 181, 183, 11, rose, 113),
  shell(1.48, 608, 246, 97, 19, gold, 69),
  shell(5.61, 217, 243, 124, 29, rose, 83),
  shell(5.98, 730, 205, 117, 63, rose, 85),
  shell(6.43, 474, 182, 204, 3601, gold, 184),
  shell(6.94, 316, 270, 81, 42, gold, 55),
  shell(7.18, 658, 238, 97, 941, gold, 63),
];
const roofEvents = [
  shell(1.03, 97, 169, 99, 128, rose, 83),
  shell(6.43, 823, 127, 88, 38, gold, 68),
  shell(10.88, 84, 146, 97, 717, gold, 83),
  shell(11.01, 867, 147, 104, 324, rose, 103),
  shell(11.42, 944, 74, 69, 563, gold, 61),
  shell(11.91, 21, 131, 57, 465, gold, 55),
];
const rooftopStars = seq(120, 54, (r) => ({
  x: r() * 940,
  y: r() * 79,
  p: r() * TAU,
  r: r() ** 2 * 1.35 + 0.48,
}));
function rooftop(t) {
  still("rooftop");
  const shimmer = 0.48 + 0.47 * cos(4.37 * t);
  halo(485, 70, 75, 68, "#f7f3ca", 0.07 + 0.04 * shimmer);
  for (const p of rooftopStars) {
    const k = 0.36 + 0.29 * sin(t * 1.94 + p.p);
    circle(p.x, p.y, p.r, rgb("#fffadf", k));
  }
  for (const x of [67, 97, 123, 853, 871, 915]) {
    const k = 0.16 + 0.14 * sin(t * 3.7 + x);
    halo(x, 430 + sin(x) * 16, 20, 20, "#ffcf8c", k);
  }
  // These outlines keep the fireworks behind the two figures. The art is
  // left intact; only the separate fireworks layer is clipped to the sky.
  context(() => {
    c.clip(
      path(
        "M 0 0 H 960 V 366 L 908 393 L 861 330 L 880 281 L 835 234 L 785 155" +
          " L 723 96 L 604 74 L 541 90 L 522 136 L 474 207 L 432 94 L 335 71" +
          " L 239 98 L 201 179 L 157 205 L 133 276 L 84 343 L 0 330 Z",
        null,
      ),
    );
    for (const b of roofEvents) burst(b, t, 388);
  });
  const k = exp(-1.84 * abs(t - 10.98));
  const m = exp(-1.1 * abs(t - 2.37)) + exp(-1.61 * abs(t - 7.7));
  halo(29, 191, 491, 424, "#ef965f", k * 0.44 + m * 0.18);
  halo(948, 175, 492, 381, "#ff735b", k * 0.37 + m * 0.16);
  halo(474, 519, 797, 158, "#ed9d5f", k * 0.25);
}
function finale(t) {
  // The first view follows a single shell. Two quick kicks on the second
  // view lead into the large golden crash; the last volley stays on faces.
  const city = (t > 0.59 && t < 2.66) || (t >= 5.12 && t < 8.29);
  if (city) {
    const k = cityEvents.reduce(
      (s, b) => s + (t > b.time ? exp(-2 * (t - b.time)) : 0),
      0,
    );
    skyline(t, k);
    for (const b of cityEvents) burst(b, t, 432);
  } else rooftop(t);
  if (t > 10.71) {
    rect(linear(0, 0, 0, 119, "#06133365", "#06133300"));
  }
  edge(0.59, 0.66, "#0a1633");
  fadeSides(0.17);
}
module.exports = finale;
