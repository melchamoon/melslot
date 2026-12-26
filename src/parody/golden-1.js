export default function install(kit) {
  const {
    W,
    S,
    c,
    seg,
    eo,
    glow,
    embers,
    aura,
    burst,
    ring,
    focus,
    pic,
    push,
    jolt,
    bake,
    put,
    sub,
    title,
    nextTag,
    duck,
    GOLD,
    pan,
    shake,
    lift,
    say,
  } = kit;
  const BEATS = [120, 900];
  S.murmur = {
    tr: "soft",
    done: BEATS[1] + 185,
    bgm: null,
    hold: 2400,
    enter(a) {
      BEATS.forEach((ms, i) => a(ms, "pulse", i ? 0.8 : 1));
    },
    draw(t) {
      const beat = BEATS.reduce((v, ms) => v + eo(seg(t, ms, 185)), 0);
      pan("m-eye", push(t, 1.04, 1.13, 3600) + beat * 0.035, 0.58, 0.4);
      aura(t, 980, 520, 430, 330, GOLD, 26, 0.13, 0.7, 1.3);
      embers(t, 22, GOLD, 0.7);
      sub("クリームパンの……", t, {
        at: BEATS[0],
        size: 98,
        y: 826,
        col: "gold",
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 6G ----
  const ROAR_HIT = 160;
  const SPLIT_HIT = 400;
  const HALF = 330;
  // 一撃目で上段、二撃目で叫びを着地させる。長音・感嘆符も1字ずつ離す。
  function cry(t) {
    const edges = [
      ["#3a0d05", 0.31],
      ["#fffdec", 0.205],
      ["#a31d09", 0.105],
    ];
    title("クリームパンの", W / 2, 608, 94, {
      mid: 1,
      gap: 0.15,
      fill: "#fff",
      edges,
      skew: 0.08,
    });
    const p = seg(t, 0, ROAR_HIT);
    const e = bake("shout", W, 210, () => {
      title("ことかーーーっ！！！！", W / 2, 30, 151, {
        mid: 1,
        gap: 0.155,
        fill: ["#fffde5", "#ffe475", "#ff9b14"],
        edges,
        skew: 0.085,
      });
    });
    const z = 1 + 0.095 * (1 - eo(p));
    c.save();
    c.globalAlpha = 0.45 + 0.55 * p;
    put(
      e,
      (W - e.width * z) / 2,
      893 - e.height * z,
      e.width * z,
      e.height * z,
    );
    c.restore();
  }
  S.shout = {
    tr: "flash",
    len: 1650,
    bgm: [
      "final",
      {
        at: 0,
        fade: 0.02,
      },
    ],
    enter(a) {
      a(0, "roar");
      a(420, "ki");
    },
    draw(t) {
      const [x, y] = jolt(t, 44, 950),
        [u, v] = shake(t, 5),
        s = push(t, 1.13, 1.27, 2200);
      pan("m-shout", s, 0.5, 0.86, x + u, y + v);
      for (const q of [-1, 1])
        glow(
          W / 2 + q * 640,
          420,
          460,
          "255,190,50",
          0.3 + 0.06 * Math.sin(t * 0.013 + q),
        );
      aura(t, W / 2, 560, 860, 420, GOLD, 54, 0.2, 1.9, 1.8);
      focus(t, {
        x: W / 2,
        y: 360,
        r: 0.74,
        n: 108,
        a: 0.66 * (1 - seg(t, 900, 500)),
        col: "255,244,187",
        step: 90,
      });
      ring(t, W / 2, 420, 900, "255,225,130", 1500);
      for (const x0 of [285, 1315])
        burst(t - ROAR_HIT, x0, 760, 1100, GOLD, 54, 870, 32);
      cry(t);
    },
  };
  S.erupt = {
    tr: "flash",
    len: 1090,
    enter(a) {
      a(0, "split", 1);
      a(200, "ki");
    },
    draw(t) {
      const [x, y] = jolt(t - SPLIT_HIT, 34, 680),
        [u, v] = shake(t, 7);
      pan("erupt", push(t, 1.05, 1.16, 1900), 0.5, 0.22, x + u, y + v);
      aura(t, W / 2, 300, 150, 380, GOLD, 46, 0.17, 2.4, 1.6);
      lift(t + 2600, 0, 18, {
        r0: 18,
        r1: 66,
        skip: [560, 1300],
        v: 2.6,
      });
      for (const q of [-1, 1])
        burst(t - SPLIT_HIT, W / 2 + q * 135, 752, 680, GOLD, 50, 940, 32);
      embers(t, 60, GOLD, 1.5);
    },
  };
  S.half = {
    tr: "soft",
    keep: 0.14,
    done: HALF + 520,
    hold: 4200,
    enter(a) {
      a(0, () => duck(0.45, HALF / 1000));
      a(HALF, "puff");
    },
    draw(t) {
      // 気が静まり、ぽふっと鳴ったら二人の間の食べかけに少し寄る。
      const z = push(t, 1.02, 1.075) + 0.055 * eo(seg(t, HALF, 520));
      pic("n-half", z, 0.59, 0.5);
      embers(t, 13, GOLD, 0.6);
      aura(
        t,
        250,
        560,
        260,
        420,
        GOLD,
        24,
        0.2 * (1 - seg(t, 0, 520)),
        1.1,
        1.4,
      );
      say("……半分、返します。", t, {
        at: HALF,
        size: 101,
        y: 829,
      });
    },
  };
}
