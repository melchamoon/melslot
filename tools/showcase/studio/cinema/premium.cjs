const nodePath = require("node:path");
const { loadImage } = require("@napi-rs/canvas");
const {
  c,
  TAU,
  sin,
  cos,
  exp,
  max,
  abs,
  clamp,
  smooth,
  mix,
  seq,
  context,
  alpha,
  wrap,
  transform,
  linear,
  radial,
  rect,
  path,
  poly,
  line,
  circle,
  halo,
  glint,
  edge,
  fadeSides,
  rgb,
} = require("./screen.cjs");
const shards = seq(716, 233, (r, i) => ({
  a: TAU * r(),
  r: r() ** 0.5 * 596 + 0.01,
  phase: r() * TAU,
  dx: r() * 42 - 21,
  size: r() ** 2 * 2.9 + 0.63,
  bright: i % 19 === 0,
}));
const fountain = seq(1566, 131, (r, i) => ({
  life: 0.61 + r() * 0.93,
  offset: r() * 2,
  w: 1.2 + r() ** 2 * 4.1,
  rise: 239 + 483 * r(),
  dx: r() * 193 - 52,
  r: r() * 3.5,
  i,
}));
let stage;
function jewel(x, y, w, h, lit, blue = false) {
  const lights = blue
    ? ["#dfffff", "#64c9ff", "#1e3edd", "#375ae6", "#17239a"]
    : ["#fffeff", "#ff936f", "#dc2159", "#ed2956", "#7f124b"];
  const v = lit
    ? lights
    : ["#c39892", "#81505c", "#672b49", "#78435a", "#3c1945"];
  const a = [x - w, y],
    b = [x, y - h],
    d = [x + w, y],
    e = [x, y + h],
    middle = [x - w * 0.14, y - h * 0.12];
  poly([a, b, d, e], "#7d3643", "#ffcc75", 6);
  poly([a, b, middle], v[1]);
  poly([b, d, middle], v[2]);
  poly([d, e, middle], v[4]);
  poly([e, a, middle], v[3]);
  poly([a, b, middle, d, e], null, rgb("#fff0c2", lit ? 0.78 : 0.34), 1.3);
  if (lit) {
    halo(x - 3, y - h * 0.26, w * 2.3, h * 2.45, lights[1], 0.21);
    glint(x - w * 0.38, y - h * 0.47, h * 0.42, lights[0], 0.94, 0.31);
  }
}
function feathers(t, side) {
  const opening = smooth(t, 1.25, 1.88);
  context(() => {
    c.scale(side, 1);
    c.translate(97, 14);
    c.rotate((1 - opening) * 0.71 - 0.06);
    for (let i = 4; i >= 0; i--) {
      transform(0, 0, i * 0.195, () => {
        const x = 316 - i * 48;
        const w = 32 - i * 3;
        const co = linear(
          31,
          -81,
          x,
          -26,
          "#893229",
          "#e19033",
          "#fff6b9",
          "#e78332",
          "#fff3b5",
        );
        const d =
          "M-12 13 Q " +
          x * 0.56 +
          " -30 " +
          x +
          " -119 Q " +
          x * 0.88 +
          " " +
          (-131 + w * 2) +
          " " +
          x * 0.51 +
          " -11 Q " +
          x * 0.22 +
          " 26 -12 13Z";
        context(() => {
          c.translate(0, 5);
          path(d, "#812938", "#5e223d", 4);
        });
        path(d, co, "#ffdb82", 2.1);
        path(
          "M 18 7 Q " +
            x * 0.57 +
            " -20 " +
            x * 0.91 +
            " -95 Q " +
            x * 0.48 +
            " -6 18 7Z",
          "#fffee077",
        );
      });
    }
  });
}
function crest(t) {
  const rise = smooth(t, 0.63, 1.71);
  const lift = exp(-max(0, t - 1.64) * 3.8);
  const drop = (1 - rise) * 164;
  transform(480, 196 + drop + 4 * sin(t * TAU * 0.59), 0, () => {
    const s = 0.73 + 0.27 * rise + 0.022 * lift * sin(17 * (t - 1.64));
    c.scale(s, s);
    feathers(t, -1);
    feathers(t, 1);
    const filigree = linear(
      -117,
      -119,
      104,
      131,
      "#bf682a",
      "#fff7b8",
      "#f5b454",
      "#743038",
      "#ffe399",
      "#f2a944",
      "#c6563f",
    );
    const face = linear(
      -104,
      -121,
      62,
      88,
      "#ef9f4c",
      "#bc254f",
      "#5b1047",
      "#351943",
      "#9d2647",
    );
    const crown =
      "M-163 -64 Q-105 -31 -89 -55 L-82 -91 Q-31 -45 0 -143 Q32 -45 82 -91 L89 -55 Q105 -31 163 -64 L111 76 Q0 134 -111 76Z";
    context(() => {
      c.translate(0, 7);
      path(crown, "#471a36", "#5e2234", 18);
    });
    path(crown, face, filigree, 15);
    path(crown, null, "#ffe9a3", 3.6);
    path(
      "M-138 -21 L-109 49 Q0 87 109 49 L138 -21 Q66 27 0 -84 Q-65 30 -138 -21Z",
      filigree,
      "#b45b34",
      3,
    );
    path(
      "M-117 48 Q0 78 117 48 L109 82 Q0 128 -109 82Z",
      filigree,
      "#ffe798",
      3,
    );
    path("M-105 66 Q0 99 105 66", null, "#87322e", 4);
    for (const [x, y, r] of [
      [-163, -64, 14],
      [-82, -91, 12],
      [0, -143, 18],
      [82, -91, 12],
      [163, -64, 14],
    ]) {
      circle(
        x,
        y,
        r,
        radial(x - 3, y - 4, r * 1.24, "#fffced", "#e2a85b", "#a94538"),
        "#fff0a6",
        2,
      );
    }
    jewel(0, 8, 37, 56, t > 1.53);
    jewel(-84, 23, 16, 21, t > 1.74, true);
    jewel(84, 23, 16, 21, t > 1.74, true);
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 26;
      const y = 80 - 0.0015 * x * x;
      const age = t - (2.51 + i * 0.096);
      const flash = age > 0 ? exp(-13 * age) : 0;
      circle(x, y, 7, age > 0 ? "#fff2b1" : "#78354b", "#ffcf77", 2);
      if (flash > 0) {
        halo(x, y, 70, 81, "#fff2ad", flash * 0.73);
        glint(x, y, 29, "#fffbea", flash, 0.16);
      }
    }
    const sx = mix(-181, 180, smooth(t, 1.91, 2.46));
    if (t > 1.91 && t < 2.46)
      glint(sx, -47 - 27 * cos(sx * 0.019), 38, "#fff6c8", 1, 0.21, 0.92);
  });
}
function prologue(t) {
  const fill = smooth(t, 1.35, 1.73);
  const beat = t < 2.51 ? 0 : clamp((t - 2.51) * 1.24);
  const gathering = 1 - smooth(t, 0.063, 1.61);
  rect(radial(480, 216, 680, "#3b1546", "#170e2d", "#09091e", "#030613"));
  halo(480, 206, 497, 378, "#ff8f46", 0.09 + 0.28 * fill);
  for (const p of shards) {
    const angle = p.a + 0.47 * sqrtFalloff(t);
    const radius =
      p.r * (t < 1.64 ? 0.18 + 0.87 * gathering : smooth(t, 1.33, 2.08) * 1.18);
    const x = 480 + cos(angle) * radius,
      y = 199 + sin(angle) * radius * 0.6;
    const a = (0.65 + 0.27 * sin(p.phase + 5 * t)) * (0.52 + 0.44 * fill);
    const tone = p.bright ? "#fff8d3" : "#ffc578";
    if (x < -22 || x > 990 || y < -22 || y > 553) continue;
    if (p.bright) glint(x, y, 5 + p.size * 3, tone, a, 0.31 + t * 0.2);
    else circle(x, y, p.size, rgb(tone, a * 0.79));
  }
  if (t < 1.63) {
    const k = smooth(t, 0.071, 0.79);
    halo(480, 208, 198, 185, "#ee8853", 0.18 * k);
    glint(480, 196, 67 * k, "#fff2bc", k * (1 - fill), t * 0.62, 1.3);
  }
  const already = smooth(t, 1.12, 1.68);
  alpha(already, () => crest(t));
  const hit = exp(-10 * abs(t - 1.64));
  halo(480, 197, 572, 258, "#fff3c6", hit * 0.78);
  halo(480, 188, 696, 39, "#ffe990", hit * 0.67);
  if (beat > 0.87) {
    const end = smooth(t, 3.31, 3.71);
    halo(480, 202, 735, 445, "#ffcd66", end * 0.75);
    halo(480, 202, 438, 269, "#fffdce", end * 0.88);
  }
  edge(0.57, 0.59, "#220e2e");
  fadeSides(0.3);
}
function sqrtFalloff(t) {
  return t < 1.64 ? 1 - (1 - t / 1.64) ** 2 : 1 + (t - 1.64) * 0.35;
}
function jets(t, side) {
  const baseX = side < 0 ? 49 : 911;
  const baseY = 496;
  const start = smooth(t, -0.04, 0.09);
  const gain = start * (1 - smooth(t, 0.86, 1.75));
  halo(baseX, baseY, 136, 218, "#ff862e", gain * 0.72);
  halo(baseX, baseY, 47, 182, "#ffe367", gain * 0.8);
  for (const p of fountain) {
    const dt = wrap(t + p.offset, p.life);
    if (dt > t || dt > p.life) continue;
    const x = baseX - p.dx * dt * side;
    const y = baseY - p.rise * dt + 331 * dt * dt;
    if (y > baseY + 13 || x > 991 || x < -31) continue;
    const q = gain * (1 - smooth(dt, p.life * 0.45, p.life));
    const prev = dt - 0.021;
    const tail = baseY - p.rise * prev + 331 * prev * prev;
    const tint = p.i % 3 === 0 ? "#fff6c2" : "#ffd15e";
    line(rgb(tint, q), p.w, [x, y], [baseX - p.dx * prev * side, tail]);
    if (p.i % 7 === 0) halo(x, y, p.w * 3, p.w * 4, tint, q * 0.53);
  }
}
function encoreStage(t) {
  const both = t >= 7.4;
  const take = t < 5.26 ? 3.71 : both ? 7.4 : 5.26;
  const age = t - take;
  const w = both ? 1020 : t < 5.26 ? 1042 : 1062;
  c.drawImage(stage, (960 - w) / 2, -8, w, (w * 9) / 16);
  if (both) {
    jets(age, -1);
    jets(age, 1);
    halo(480, 8, 467, 96, "#ffee95", 0.29 + 0.16 * cos(3 * age));
  } else {
    const x = t < 5.26 ? 165 : 827;
    const shade = t < 5.26 ? "#fc6695" : "#6edbff";
    const f =
      t < 5.26 ? age : age - 0.096 * clamp(Math.floor(age / 0.096), 0, 7);
    halo(x, 15, 349, 212, shade, 0.17 + 0.25 * exp(-11 * f));
    const torque = mix(-91, 106, smooth(age, 0, 1.3));
    poly(
      [
        [x - 13, -8],
        [x + 27, -8],
        [x + 189 + torque, 540],
        [x - 213 + torque, 540],
      ],
      linear(x, 0, x, 520, rgb(shade, 0.21), rgb(shade, 0)),
    );
  }
  const burst = exp(-7 * age);
  rect(rgb("#fff6d8", burst * (both ? 0.6 : 0.38)));
  if (both) edge(0.65, 0.6, "#210f24");
  else edge(0.17, 0.72, "#210f24");
  fadeSides(0.31);
}
function premium(t) {
  if (t < 3.71) prologue(t);
  else encoreStage(t);
}
premium.load = async (frame) => {
  if (frame < 112) return;
  const [cam, base, start] =
    frame < 158 ? [0, 112, 44] : frame < 222 ? [1, 158, 51] : [2, 222, 66];
  const filename =
    cam + "_" + String(frame - base + start).padStart(3, "0") + ".png";
  stage = await loadImage(
    nodePath.join(__dirname, "frames/sessions", filename),
  );
};
module.exports = premium;
