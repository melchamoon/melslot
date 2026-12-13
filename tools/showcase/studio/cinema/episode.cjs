// The first 40 frames of the old render showed a score display. Keep the
// actor cuts at their original frame numbers and replace the screen with
// a physical, two-sided band medal photographed against velvet.
const { loadImage } = require("@napi-rs/canvas");
const nodePath = require("node:path");
const {
  c,
  PI,
  TAU,
  sin,
  cos,
  exp,
  max,
  abs,
  smooth,
  mix,
  seq,
  context,
  transform,
  linear,
  radial,
  rect,
  poly,
  line,
  ellipse,
  circle,
  halo,
  glint,
  edge,
} = require("./screen.cjs");
const glitter = seq(771, 67, (r) => ({
  x: 960 * r(),
  y: 540 * r(),
  v: 65 * r() + 20,
  a: TAU * r(),
  s: r() * 9 + 2,
}));
function medallion(t) {
  const v = smooth(t, 0.04, 0.89);
  const width = cos(PI * 2.43 * (1 - v));
  const origin = 157 + 64 * v;
  rect(radial(480, 229, 583, "#973440", "#541524", "#2a0c25", "#140c25"));
  for (const p of glitter) {
    const y = (p.y + 540 - t * p.v) % 540;
    glint(p.x, y, p.s, "#ffdf99", 0.36 + 0.35 * sin(4 * t + p.a), p.a + t);
  }
  const gold = linear(
    -153,
    -92,
    77,
    130,
    "#c2542e",
    "#fff79d",
    "#ce691e",
    "#ffef93",
    "#eab154",
    "#b65721",
  );
  for (const side of [-1, 1]) {
    transform(480, origin - 77, 0, () => {
      c.scale(side, 1);
      poly(
        [
          [24, 8],
          [130, -307],
          [211, -280],
          [64, 42],
        ],
        linear(
          31,
          -113,
          117,
          -73,
          side === 1 ? "#4e162f" : "#281449",
          side === 1 ? "#ea4c64" : "#6299ed",
          side === 1 ? "#b21d44" : "#353168",
        ),
        "#48172f",
        4,
      );
      line("#f5c979", 4, [38, -6], [150, -301]);
      line("#f9cc80", 3, [60, 14], [198, -295]);
    });
  }
  halo(480, origin, 319, 292, "#ffcf6d", 0.37);
  transform(480, origin, 0.032 * sin(t * 4.5), () => {
    circle(0, -155, 27, null, "#cb782e", 13);
    circle(0, -155, 27, null, "#ffe3aa", 6);
    const w = max(0.03, abs(width));
    const dx = 14 * max(0, 1 - abs(width));
    ellipse(-dx, 0, w * 158 + dx, 158, "#ac5123", "#45162d", 3);
    c.scale(w, 1);
    circle(0, 0, 157, gold, "#f5bc6f", 3.4);
    circle(
      0,
      0,
      146,
      radial(-67, -99, 281, "#fff1a6", "#e79629", "#a34b17"),
      "#994317",
      4,
    );
    circle(0, 0, 141, null, "#ffeaba", 2);
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48;
      circle(cos(a) * 127, sin(a) * 127, 3.5, "#fff4ac", "#b76222", 1);
    }
    const star = Array.from({ length: 10 }, (_, i) => {
      const a = (TAU * i) / 10 - PI / 2,
        r = i % 2 ? 54 : 110;
      return [cos(a) * r, sin(a) * r];
    });
    poly(star, gold, "#9b4324", 8);
    for (let i = 0; i < 10; i++) {
      const tone = [
        "#fff4bc",
        "#d68821",
        "#ffe997",
        "#c76629",
        "#fff09d",
        "#e59b3f",
        "#f8d35b",
        "#fff8bc",
        "#d48732",
        "#ffee95",
      ][i];
      poly([[0, 0], star[i], star[(i + 1) % 10]], tone);
    }
    poly(star, null, "#fff0aa", 3.2);
    const along = mix(-231, 250, smooth(t, 0.72, 1.29));
    context(() => {
      c.clip(circle(0, 0, 154, null));
      poly(
        [
          [along + 35, -161],
          [along + 85, -161],
          [along - 56, 166],
          [along - 101, 166],
        ],
        "#ffffcd6c",
      );
    });
  });
  const flash = exp(-9 * abs(t - 1.072));
  glint(604, origin - 96, 104, "#fff8dc", flash, 0.3, 1.24);
  halo(611, origin - 86, 278, 146, "#ffeb96", 0.45 * flash);
  edge(0.71, 0.62, "#240d29");
}
let scene;
function episode(t) {
  if (t < 40 / 30) return medallion(t);
  c.drawImage(scene, 0, 0, 960, 540);
  edge(0.34, 0.71, "#120920");
}
episode.load = async (i) => {
  if (i < 40) return;
  const name = (i - 39).toString().padStart(4, "0") + ".png";
  scene = await loadImage(nodePath.join(__dirname, "frames/highfive", name));
};
module.exports = episode;
