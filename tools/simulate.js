import { initial, start, stop, borrow } from "../game.js";
let seed = 1234567;
function random() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}
const games = Number(process.argv[2] || 1000000);
for (let setting = 1; setting <= 6; setting++) {
  const s = initial();
  s.setting = setting;
  let normal = 0,
    cost = 0,
    bonus = 0,
    gain = 0,
    first = 0,
    czPass = 0,
    czCount = 0;
  for (let i = 0; i < games; i++) {
    borrow(s);
    const { coins, mode, high, phase } = s;
    start(s, "", random);
    const { nav } = s.spin;
    for (const index of nav || [0, 1, 2]) stop(s, index);
    if (mode === "normal" || mode === "cz") {
      normal++;
      cost += coins - s.coins;
    }
    if (mode === "cz" && !high && s.mode !== "cz") {
      czCount++;
      if (s.mode === "bonus") czPass++;
    }
    if (mode === "bonus") {
      bonus++;
      gain += s.coins - coins;
    }
    if (mode === "rush" && phase === "intro" && s.mode === "bonus") first++;
  }
  const fmt = (n) => n.toFixed(2);
  console.log({
    setting,
    cz: fmt(normal / s.cz),
    at: fmt(normal / s.at),
    base: fmt((50 * normal) / cost),
    czPass: fmt((100 * czPass) / czCount),
    first: fmt((100 * first) / s.at),
    gain: fmt(gain / bonus),
    rtp: fmt(100 * (1 + (s.coins - s.loan - 500) / (games * 3))),
    top: s.top,
  });
}
