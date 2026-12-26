export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    PT,
    seg,
    eo5,
    glow,
    lit,
    embers,
    aura,
    at,
    duck,
    shaken,
    BLUE,
    rays,
    BLOW1,
    BLOW2,
    hammer,
    cracks,
    shockwave,
  } = kit;
  S.result = {
    tr: "flash",
    keep: 0.45,
    white: [[BLOW2, 0.4]],
    done: 1400,
    hold: 5200,
    enter(a) {
      a(BLOW1 - 130, () => duck(0.25, 0.1));
      a(BLOW1, "jackpot");
      a(BLOW2 + 900, () => duck(1, 1));
    },
    draw(t) {
      const m = PT.victory,
        [lx, ly, ls] = m.lead,
        [hx, hy, hz] = m.heavy,
        a = t - BLOW1,
        b = t - BLOW2,
        // 一打ごとに寄り、そのあともゆっくり寄り続ける
        s =
          1.065 +
          0.03 * eo5(seg(a, 0, 220)) +
          0.055 * eo5(seg(b, 0, 320)) +
          0.05 * (1 - Math.exp(-Math.max(0, b - 200) / 7000)),
        kick = (u, w, d) => (u < 0 ? 0 : w * Math.exp((-u * d) / 1000)),
        f = kick(a, 24, 9) + kick(b, 36, 8),
        sx = Math.sin(t * 0.071) * f,
        sy = Math.cos(t * 0.083) * f,
        [dx, dy] = shaken("n-victory", s, 0.6, 0.4, sx * 0.7, sy * 0.6, 26, 26),
        [X, Y] = at("n-victory", s, 0.6, 0.4, m.x, m.y);
      aura(t, X + dx, Y + dy + 260, 330, 420, BLUE, 34, 0.16, 0.8);
      embers(t, 60, ["120,190,255", "190,230,255", "255,226,140"]);
      if (a > 0)
        lit(() => glow(hx, hy, 625, "255,240,190", 0.22 * seg(a, 0, 200)));
      // 集中線の中心は、顔と文字の両方が空く所に置く
      if (b < 0)
        rays(a, W * 0.53, H * 0.5, {
          r: 0.8,
          a: 0.6,
          d: 160,
        });
      else if (b < 520)
        rays(b, W * 0.53, H * 0.5, {
          r: 0.7,
          a: 0.85 * (1 - seg(b, 260, 260)),
          d: 140,
          n: 104,
          wide: 2.6,
        });
      // 輪の中心を左に取り、右へ走るひびは顔と拳の手前で止める。
      shockwave(a, lx, ly, 0.52);
      shockwave(b, hx, hy, 0.63);
      cracks(a, lx, ly, 11);
      cracks(b, hx, hy, 57, 13);
      c.save();
      c.translate(sx, sy);
      // 二打目の衝撃で「勝」もはね上がる
      hammer("勝", ls, a, lx - kick(b, 10, 8), ly - kick(b, 28, 9));
      hammer("利", hz, b, hx, hy);
      if (b > 380) {
        lit(() => {
          for (const [i, [x, y]] of [
            [lx - 118, ly - 128],
            [lx + 96, ly + 122],
            [hx - 104, hy - 138],
            [hx + 122, hy + 128],
          ].entries()) {
            const p = ((b - 380 - 325 * i) % 2550) / 490;
            if (p > 0 && p < 1)
              glow(x, y, 92, "255,249,215", Math.sin(Math.PI * p) ** 2 * 0.9);
          }
        });
      }
      c.restore();
    },
  };
}
