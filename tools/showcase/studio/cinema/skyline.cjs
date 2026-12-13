const {
  c,
  TAU,
  sin,
  cos,
  seq,
  transform,
  linear,
  rect,
  path,
  line,
  circle,
  halo,
  rgb,
} = require("./screen.cjs");
const buildings = [];
for (let z = 0; z < 3; z++) {
  let x = -22;
  const list = seq(8125 + z, 66, (r, i) => {
    const w = 13 + Math.floor(r() * 18) * (z + 1);
    const height = 18 + r() ** 1.36 * (127 - 26 * z);
    const y = 439 + z * 13 - height;
    const tone = [
      ["#334468", "#364d69", "#2d4160"],
      ["#243351", "#202f4e", "#314061"],
      ["#152237", "#142037", "#1e2a45"],
    ][z][i % 3];
    const windows = [];
    const size = 2 + z * 0.55;
    for (let ax = x + 4; ax < x + w - 4; ax += size + 3)
      for (let ay = y + 6; ay < 457; ay += 6 + z) {
        if (r() < 0.33)
          windows.push({
            x: ax,
            y: ay,
            bright: r(),
            color: r() < 0.65 ? "#ffe8ab" : "#9ed4ff",
            phase: r() * TAU,
          });
      }
    const b = {
      x,
      y,
      w,
      height,
      tone,
      windows,
      size,
      antenna: r() > 0.56,
      beacon: r() > 0.71,
    };
    x += w + r() * 5;
    return b;
  });
  buildings.push(...list.filter((p) => p.x < 962));
}
const stars = seq(63, 129, (r) => ({
  x: r() * 960,
  y: r() * 336,
  a: r() * TAU,
  size: r() ** 3 * 1.7 + 0.43,
}));
const waves = seq(82, 261, (r) => ({
  x: r() * 960,
  y: 460 + r() * 80,
  w: r() * 24 + 3,
  a: r() * TAU,
  vel: r() * 4 + 1,
  opacity: r() * 0.42,
}));
function moon(x, y, r, t) {
  halo(x, y, r * 4, r * 4, "#ffe9ad", 0.16 + 0.02 * cos(t * 2.3));
  transform(x, y, 0.63, () => {
    c.scale(r / 25, r / 25);
    path(
      "M -9 -24 C 29 -23 31 30 -7 24 Q-21 21 -25 8 Q -15 20 -2 12 Q 18 -3 -9 -24Z",
      "#fff0c9",
    );
  });
}
function skyline(t, k) {
  rect(linear(0, 0, 0, 462, "#080f2d", "#15244b", "#263967", "#bc7687"));
  halo(480, 367, 736, 166, "#ff9d77", 0.22);
  for (const p of stars) {
    const q = 0.43 + 0.26 * sin(p.a + 3 * t);
    circle(p.x, p.y, p.size, rgb("#dde5fd", q));
  }
  moon(793, 66, 19, t);
  for (const b of buildings) {
    rect(b.tone, b.x, b.y, b.w, b.height + 35);
    rect("#0d1c3942", b.x, b.y, b.w * 0.22, b.height + 32);
    if (b.antenna) {
      rect(b.tone, b.x + b.w * 0.35, b.y - 8, b.w * 0.41, 9);
      line(b.tone, 2, [b.x + b.w * 0.55, b.y], [b.x + b.w * 0.55, b.y - 20]);
    }
    if (b.beacon) {
      const x = b.x + b.w - 3,
        y = b.y - 1;
      const blink = sin(t * 5 + b.x) > 0.31;
      circle(x, y, 1.5, blink ? "#ff9d88" : "#5b4353");
      if (blink) halo(x, y, 8, 8, "#ff8d79", 0.38);
    }
    for (const d of b.windows) {
      rect(
        rgb(d.color, 0.26 + d.bright * 0.54 + sin(t + d.phase) * 0.085),
        d.x,
        d.y,
        b.size,
        b.size * 0.72,
      );
    }
  }
  rect(
    linear(0, 458, 0, 540, "#10182d", "#243857", "#101c42"),
    0,
    458,
    960,
    82,
  );
  for (let i = 0; i < 28; i++) {
    const x = 35 * i + 3;
    const cast = sin(x * 3.73) * 0.25 + 0.33;
    halo(x, 450, 35, 22, "#ffcd8b", cast * 0.45);
    circle(x, 454, 1.8, "#fbd397");
    halo(x + 5, 488, 15, 67, "#ffd08a", cast * 0.43);
  }
  for (const p of waves) {
    const tone = p.x % 73 > 32 ? "#ffebaf" : "#a2d2fa";
    const glow = sin(p.vel * t + p.a) * 0.48 + 0.52;
    const x = p.x + 8 * sin(t * p.vel * 0.6 + p.a);
    line(rgb(tone, p.opacity * glow), 1.52, [x, p.y], [x + p.w, p.y]);
  }
  if (k > 0) halo(479, 393, 587, 159, "#ff935e", 0.3 * k);
}
module.exports = { skyline };
