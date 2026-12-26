export default function install(kit) {
  const { S, PT, glow, lit, embers, pic, at, push, jolt, tate, steam } = kit;
  S.duo = {
    tr: "fade",
    len: 1000,
    enter(a) {
      a(90, "bowl");
    },
    draw(t) {
      const s = push(t, 1.03, 1.12, 1500),
        f = PT.duo.f,
        b = jolt(t - 90, 5, 260);
      pic("duo", s, ...f, b[0] * 0.4, b[1]);
      const [x, y] = at("duo", s, ...f, ...PT.duo.bowl);
      steam(t + 700, x, y, 110, 250, 12, 0.24);
      embers(t + 900, 14, ["255,226,160", "255,205,190"], 0.6);
    },
  };
  const tofuAt = 635;
  S.tofu = {
    tr: "zoom",
    done: 1080,
    hold: 3200,
    enter(a) {
      a(tofuAt, "hit");
    },
    draw(t) {
      const s = push(t, 1.03, 1.14, 5200),
        f = PT.tofu.f;
      pic("tofu", s, ...f);
      const [x, y] = at("tofu", s, ...f, ...PT.tofu.bowl);
      steam(t + 500, x, y, 300, 480, 16, 0.22);
      embers(t + 600, 18, ["255,226,160", "255,205,190"], 0.6);
      const [u, v] = at("tofu", s, ...f, ...PT.tofu.cube);
      const glint = Math.exp(-(((t - tofuAt - 85) / 155) ** 2));
      lit(() =>
        glow(u, v, 128 + 48 * glint, "255,244,214", 0.12 + 0.24 * glint),
      );
      // 店主の無表情を一拍残し、豆腐に照りが戻る瞬間に答えを置く。
      const column = {
        y: 90,
        size: 118,
        font: "round",
      };
      tate("……具は", t, {
        ...column,
        x: 350,
        at: 190,
        step: 48,
      });
      tate("豆腐か。", t, {
        ...column,
        x: 182,
        at: tofuAt,
        step: 28,
      });
    },
  };
}
