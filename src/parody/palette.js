const W = 1600,
  H = 900,
  GAP = 340,
  REST = 300; // GAP：広い面の白い光どうしの間隔（ミリ秒）。REST：演出が終わってから NEXT を出すまでの一拍（ミリ秒）
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  lerp = (a, b, p) => a + (b - a) * p,
  seg = (t, a, d) => clamp((t - a) / d);
const eo = (p) => 1 - (1 - p) ** 3,
  eo5 = (p) => 1 - (1 - p) ** 5,
  ei = (p) => p * p * p,
  eio = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  back = (p) => {
    const k = 1.7;
    return 1 + (k + 1) * (p - 1) ** 3 + k * (p - 1) ** 2;
  };
// 乱数は番号から決める。同じ時刻なら同じ絵になり、コマを取り出して確かめられる
const hs = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const FAMILY = {
  title: "KitDela",
  round: "KitRock",
  serif: "Melslot Serif",
  sans: "Melslot Sans",
  dot: "KitDot",
};
const font = (name, size, weight = 700) => {
  return (
    (name === "serif" || name === "sans" ? weight + " " : "") +
    size +
    "px " +
    (FAMILY[name] || FAMILY.serif)
  );
};
const mk = (w, h) => {
  const e = document.createElement("canvas");
  e.width = Math.max(1, Math.ceil(w));
  e.height = Math.max(1, Math.ceil(h));
  return e;
};
const COLS = {
  silver: ["#ffffff", "#dfe5ee", "#7d8798", "#f4f7fb", "#98a2b3", "#4d5666"],
  red: ["#ffe9c8", "#ff8a4a", "#c60d16", "#ff6b3d", "#8d040c", "#4a0006"],
  gold: ["#fffbe0", "#ffe071", "#d98a0c", "#fff0a0", "#c06a06", "#6b3200"],
  green: ["#f2ffe9", "#9df0a0", "#15803a", "#c6ffbf", "#0d6b2e", "#05381a"],
  blue: ["#f2fbff", "#8fd8ff", "#1668c4", "#c9efff", "#0f4c9b", "#062a5c"],
  pink: ["#fff2f8", "#ffb0d2", "#e0447f", "#ffd3e6", "#b8215c", "#5e0a2c"],
};
const RAIN = ["#ff4d7d", "#ffa53d", "#ffee5c", "#54f29a", "#43cfff", "#8f73ff"];
const grad = (x, y0, y1, k) => {
  const g = x.createLinearGradient(0, y0, 0, y1);
  if (k === "rain") RAIN.forEach((s, i) => g.addColorStop(i / 5, s));
  else
    (Array.isArray(k) ? k : COLS[k]).forEach((s, i, l) =>
      g.addColorStop(
        l.length === 6
          ? [0, 0.3, 0.49, 0.52, 0.78, 1][i]
          : i / (l.length - 1 || 1),
        s,
      ),
    );
  return g;
};
const spr = {};
function dot(col) {
  return (spr[col] ??= (() => {
    const e = mk(128, 128),
      x = e.getContext("2d"),
      g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(" + col + ",1)");
    g.addColorStop(0.25, "rgba(" + col + ",.62)");
    g.addColorStop(0.6, "rgba(" + col + ",.16)");
    g.addColorStop(1, "rgba(" + col + ",0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return e;
  })());
}
const rgb = (s) => {
  if (/^\d/.test(s)) return s.split(",").map(Number);
  const m = s.replace("#", "");
  return (m.length === 3 ? [...m].map((q) => q + q) : m.match(/../g))
    .slice(0, 3)
    .map((q) => parseInt(q, 16));
};
const light = (s) => {
  const [r, g, b] = rgb(s).map((v) => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/* ドット文字：DotGothic16 を1ドット10画素で描いて読み取り、1ドット1画素の絵にする */
const dg = {};
function glyph(ch) {
  return (dg[ch] ??= (() => {
    const K = 10,
      N = 24,
      P = 4,
      e = document.createElement("canvas");
    e.width = e.height = N * K;
    const x = e.getContext("2d", {
      willReadFrequently: true,
    });
    x.font = "160px " + FAMILY.dot;
    const adv = Math.max(1, Math.round(x.measureText(ch).width / K));
    let best = null;
    // 字によって格子が半ドットずれているので、境目がいちばんはっきりする位置を探す
    for (const dy of [0, 5, -5, 3, -3])
      for (const dx of [0, 5, -5, 3, -3]) {
        x.clearRect(0, 0, N * K, N * K);
        x.fillText(ch, P * K + dx, (P + 14) * K + dy);
        const d = x.getImageData(0, 0, N * K, N * K).data,
          b = new Uint8Array(N * N);
        let worst = 0;
        for (let r = 0; r < N; r++)
          for (let q = 0; q < N; q++) {
            let v = 0;
            for (let i = 3; i < 7; i++)
              for (let j = 3; j < 7; j++)
                v += d[((r * K + i) * N * K + q * K + j) * 4 + 3];
            v /= 16 * 255;
            worst = Math.max(worst, Math.min(v, 1 - v));
            b[r * N + q] = v > 0.5 ? 1 : 0;
          }
        const s = worst + (Math.abs(dx) + Math.abs(dy)) * 1e-4;
        if (!best || s < best.s)
          best = {
            s,
            b,
            worst,
          };
        if (worst < 0.02) break;
      }
    return {
      b: best.b,
      adv,
      N,
      P,
      worst: best.worst,
    };
  })());
}
export {
  W,
  H,
  GAP,
  REST,
  clamp,
  lerp,
  seg,
  eo,
  eo5,
  ei,
  eio,
  back,
  hs,
  FAMILY,
  font,
  mk,
  COLS,
  RAIN,
  grad,
  spr,
  dot,
  rgb,
  light,
  dg,
  glyph,
};
