import more from "./shinken-3.js";
export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    PT,
    lerp,
    seg,
    eo,
    ei,
    eio,
    hs,
    glow,
    lit,
    embers,
    heat,
    fire,
    aura,
    burst,
    ring,
    speed,
    pic,
    at,
    jolt,
    crop,
    bake,
    put,
    title,
    nextTag,
    HOOK,
    aids,
    swing,
    shaken,
    RED,
    BLUE,
    say,
    flame,
    smack,
    impact,
    slam,
    streak,
    rays,
    share,
    collar,
  } = kit;
  S.lid = {
    tr: "soft",
    len: 2240,
    enter(a) {
      a(0, "lid");
    },
    draw(t) {
      // フタを突き出した所から、フタの柄と名前が読める大きさまで、フタと顔へ寄る
      const s =
          lerp(1.045, 1.48, eo(seg(t, 160, 760))) + 0.06 * seg(t, 700, 4500),
        [fx, fy] = [0.42, 0.38];
      pic("n-aura", s, fx, fy);
      aura(t, W / 2, H * 0.9, 640, 380, BLUE, 52, 0.24);
      embers(t, 30, ["120,200,255", "200,230,255"]);
      const m = PT.lid,
        [X, Y, z] = at("n-aura", s, fx, fy, m.x, m.y),
        R = m.r * W * z;
      // 「ギィン」の打点では銀の縁の外だけを照らす。手書きの名前や原材料は白く飛ばさない。
      const ping = seg(t, 950, 560);
      if (ping > 0 && ping < 1) {
        const theta = Math.PI * (1.04 + 0.67 * eo(ping));
        const gx = X + Math.cos(theta) * R,
          gy = Y + Math.sin(theta) * R;
        lit(() =>
          glow(
            gx,
            gy,
            R * 0.32,
            "211,248,255",
            0.86 * Math.sin(ping * Math.PI),
          ),
        );
      }
      // 商品の柄は tools/lid.py で絵に入れてある。柄の空いた帯に、油性マジックの手書き文字（黒地に白で作った l-name の
      // 2行を1行に並べ、黒に染めたもの）を置く
      const name = bake("lid-name", 1930, 390, (g) => {
          crop("l-name", [0.13, 0, 0.76, 0.505], 0, 4, 828, 384);
          crop("l-name", [0, 0.506, 1, 0.494], 841, 4, 1089, 375);
          g.globalCompositeOperation = "source-in";
          g.fillStyle = "#1b1c23";
          g.fillRect(0, 0, 1930, 390);
        }),
        w = R * 1.66,
        h = (w * 390) / 1930;
      c.save();
      c.translate(X, Y);
      c.rotate(m.a);
      put(name, -w / 2, -h / 2 - R * 0.02, w, h);
      c.restore();
      say("メルギ……\nこのフタの 名を 言ってみろ！", t, {
        at: 300,
        cool: true,
        delay: 500,
      });
    },
  };
  // sweat の鼓動（sfx/make.py の beat2）に合わせ、目元へ一段ずつ寄る。
  const SWEAT = 240,
    HEARTBEATS = [500, 1000, 1440].map((ms) => SWEAT + ms),
    TREMOR = 155;
  S.mask = {
    tr: "whip",
    done: HEARTBEATS.at(-1) + TREMOR,
    hold: 2400,
    enter(a) {
      a(0, "whip");
      a(SWEAT, "sweat");
    },
    draw(t) {
      const s =
          lerp(1.04, 1.11, eo(seg(t, 0, 4600))) +
          HEARTBEATS.reduce((z, ms) => z + 0.038 * eo(seg(t, ms, TREMOR)), 0),
        pulse = HEARTBEATS.reduce((v, ms) => v + swing(t - ms, 7, TREMOR), 0);
      pic("m-mask", s, 0.5, 0.48, Math.sin(t * 0.05) * (1.2 + pulse), 0);
      embers(t, 24);
      say("よ……読めない 外国語だねえ……。", t, {
        at: 255,
        size: 80,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* 6〜7 炎の包囲と、メルギの自白 */
  S.surge = {
    tr: "zoom",
    len: 800,
    enter(a) {
      a(0, "blaze");
    },
    draw(t) {
      const p = eo(seg(t, 40, 620)),
        [x, y] = jolt(t - 60, 16, 700);
      const s = lerp(1.14, 1.24, eo(seg(t, 0, 1600))),
        [dx, dy] = shaken(
          "n-stance",
          s,
          0.5,
          0.42,
          x,
          y,
          swing(t - 60, 16, 700),
        );
      collar(s, 0.5, 0.42, dx, dy);
      const F = ["255,84,16", "255,128,30", "255,176,60"];
      for (const q of [0.04, 0.96])
        flame(
          t,
          W * q,
          H * 1.06,
          300,
          160 + 900 * p,
          F,
          130,
          0.75 * p,
          1.5,
          1.5,
        );
      flame(t, W / 2, H * 1.1, 860, 80 + 260 * p, F, 110, 0.7 * p, 1.4, 1.2);
      embers(t, 80, ["255,190,90", "255,130,50"], 1.2);
    },
  };
  S.trap = {
    tr: "whipU",
    len: 1650,
    enter(a) {
      a(0, "whip");
      a(200, "hitD");
    },
    draw(t) {
      const s = lerp(1.02, 1.08, eo(seg(t, 0, 2600)));
      pic("roof-trap", s, 0.5, 0.5);
      aids("roof-trap", s, 0.5, 0.5);
      embers(t, 60);
      heat(t, 0.8);
      say("フハハハハ！！\nこれで終わりだ！！", t, {
        at: 190,
        size: 86,
        delay: 165,
      });
    },
  };
  S.trap2 = {
    tr: "soft",
    keep: 0.9,
    done: 1100,
    hold: 2500,
    enter(a) {
      a(120, "hitA", 0.8);
    },
    draw(t) {
      const q = eio(seg(t, 0, 900)),
        m = PT.trap,
        v = [
          lerp(1.08, m.z, q) + 0.04 * seg(t, 900, 5000),
          lerp(0.5, m.x, q),
          lerp(0.5, m.y, q),
        ];
      pic("roof-trap", ...v);
      aids("roof-trap", ...v);
      embers(t, 60);
      heat(t, 0.8);
      say("冥土のみやげに\n教えてやろう……", t, {
        at: 220,
        delay: 220,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };
  S.own = {
    tr: "zoom",
    len: 640,
    enter(a) {
      a(0, "hitC");
    },
    draw(t) {
      const s = lerp(1.82, 2.14, eo(seg(t, 0, 1100)));
      pic("m-boast", s, 0.503, 0.24);
      aids("m-boast", s, 0.503, 0.24);
      fire(t);
      say("名前なら……", t, {
        at: 145,
        size: 94,
      });
    },
  };
  const SWAP = 1180; // 自白の二つ目の台詞に替わる時刻
  S.confess = {
    tr: "zoom",
    len: 2760,
    enter(a) {
      a(0, "hitB");
      a(SWAP, "hitC");
    },
    draw(t) {
      const s =
          lerp(1.04, 1.12, eo(seg(t, 0, 1400))) +
          0.1 * eio(seg(t, SWAP - 60, 700)),
        [x, y] = jolt(t - SWAP, 12, 420);
      shaken("m-grin", s, 0.5, 0.42, x, y, swing(t - SWAP, 12, 420));
      fire(t);
      say("最初から 読めていたわ！！", t, {
        at: 150,
        out: SWAP - 105,
        size: 94,
      });
      say("ナギシロウのだからこそ、\nうまかったのさぁ！！", t, {
        at: SWAP,
        size: 86,
        accent: true,
        y: 802,
      });
    },
  };
  S.wide = {
    tr: "zoom",
    bgm: [
      null,
      {
        fade: 0.04,
      },
    ],
    keep: 0.06,
    done: 600,
    hold: 2200,
    enter(a) {
      a(60, "pulse", 1.3);
    },
    draw(t) {
      pic(
        "n-wide",
        lerp(1.04, 1.14, eo(seg(t, 0, 500))) + 0.05 * seg(t, 500, 5000),
        0.5,
        0.45,
      );
      aura(
        t,
        W / 2,
        H * 0.98,
        900,
        260,
        BLUE,
        30,
        0.1 + 0.12 * seg(t, 400, 1400),
      );
      embers(t, 30);
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* 8 床を砕いて炎を吹き飛ばし、最後の拳を受け止める */
  const BOOM = 430;
  S.rage = {
    tr: "soft",
    keep: 0.03,
    bgm: [
      "battle",
      {
        at: BOOM - 10,
        fade: 0.02,
        from: HOOK,
      },
    ],
    len: BOOM,
    enter(a) {
      a(0, "rise");
    },
    draw(t) {
      const p = t / BOOM,
        k = 3 + 9 * p;
      shaken(
        "n-wide",
        lerp(1.2, 1.46, ei(p)),
        0.5,
        0.45,
        Math.sin(t * 0.13) * k,
        Math.cos(t * 0.17) * k * 0.6,
        k,
      );
      aura(t, W / 2, H * 0.95, 900, 420, BLUE, 60, 0.2 + 0.4 * p, 2);
      say("き……", t, {
        size: 116,
        cool: true,
      });
    },
  };
  S.ground = {
    tr: "zoom",
    white: [[0, 0.7]],
    len: 1350,
    enter(a) {
      a(0, "smash");
    },
    draw(t) {
      const s = lerp(1.08, 1.13, eo(seg(t, 0, 2400))),
        [x, y] = jolt(t, 20, 380),
        m = PT.ground;
      const [dx, dy] = shaken("n-ground", s, m.x, 0.8, x, y, swing(t, 20, 380)),
        out = seg(t, 90, 330),
        [X, Y] = at("n-ground", s, m.x, 0.8, m.x, m.y);
      // 炎の輪が消えた同じ絵を重ねる
      if (out > 0) {
        c.save();
        c.globalAlpha = out;
        pic("n-ground2", s, m.x, 0.8, dx, dy);
        c.restore();
      }
      aura(
        t,
        X + dx,
        Y + dy,
        560,
        320,
        BLUE,
        40,
        0.3 * (1 - seg(t, 500, 900)) + 0.08,
        1.6,
      );
      burst(
        t,
        X + dx,
        Y + dy,
        1000,
        ["255,150,60", "255,205,110", "150,210,255"],
        90,
        1200,
        34,
      );
      ring(t, X + dx, Y + dy, 640, "190,225,255", 1100);
      // 囲んでいた炎が、床を這って外へ吹き飛ぶ
      lit(() => {
        for (let i = 0; i < 90; i++) {
          const q = eo(seg(t, hs(i) * 90, 620 + hs(i + 3) * 260)),
            an = hs(i + 1) * 6.283,
            R = 330 + (900 + hs(i + 2) * 420) * q;
          glow(
            X + dx + Math.cos(an) * R,
            Y + dy - 150 + Math.sin(an) * R * 0.42 - 90 * q,
            58 + 74 * q,
            i % 3 ? "255,120,30" : "255,190,80",
            0.4 * (1 - q) ** 1.4,
          );
        }
      });
      embers(t, 40, ["255,170,80", "150,210,255"], 1.3);
      // 宣告と同じく右から読む。床の拳と亀裂は下まで見せる。
      const shout = (text, localx, localy, size, start, step) => {
        for (const [i, ch] of text.match(/！！|./g).entries()) {
          title(
            ch === "ぁ" ? "あ" : ch,
            localx - 17 * i,
            localy + i * step,
            size,
            {
              t: t - start - i * 36,
              mid: 1,
              d: 114,
              from: 1.1,
              skew: 0.12,
              font: "serif",
              weight: 900,
              gap: 0.16,
              fill: ["#fff4cf", "#ff973d", "#e81b0e", "#9c020b"],
              edges: [
                ["#21070b", 0.2],
                ["#fff9db", 0.075],
              ],
              drop: ["#190712", 4, 8],
            },
          );
        }
      };
      shout("きさま", 430, 55, 177, 0, 197);
      shout("ぁぁぁ！！", 203, 245, 134, 105, 150);
    },
  };
  S.shock = {
    tr: "whip",
    keep: 0.7,
    len: 820,
    enter(a) {
      a(0, "whip");
      a(200, "hitC", 0.8);
    },
    draw(t) {
      const s = lerp(1.05, 1.13, eo(seg(t, 0, 1400))),
        [x, y] = shaken(
          "m-shock",
          s,
          0.5,
          0.4,
          Math.sin(t * 0.09) * 5,
          Math.cos(t * 0.11) * 3,
          5,
        );
      aids("m-shock", s, 0.5, 0.4, x, y);
      speed(t, {
        dir: -1,
        n: 16,
        col: "255,236,205",
        a: 0.3,
        v: 1.5,
      });
      embers(t, 40);
      say("な、なにぃ！？", t, {
        at: 135,
        size: 107,
      });
    },
  };
  S.block = {
    tr: "zoom",
    white: [[0, 0.55]],
    done: 900,
    hold: 2400,
    enter(a) {
      a(0, "block");
    },
    draw(t) {
      const s = lerp(1.06, 1.18, eo(seg(t, 0, 4200))),
        m = PT.block,
        [x, y] = jolt(t, 24, 620);
      const [dx, dy] = shaken("block", s, m.x, m.y, x, y, swing(t, 24, 620)),
        [X, Y] = at("block", s, m.x, m.y, m.x, m.y),
        b = 0.75 + 0.25 * Math.sin(t * 0.012);
      aura(t, W * 0.14, H * 0.95, 260, 300, RED, 26, 0.24, 1.3);
      aura(t, W * 0.86, H * 0.95, 260, 300, BLUE, 26, 0.16, 1.3);
      impact(t, X + dx, Y + dy, 1.1);
      lit(() => {
        glow(X + dx, Y + dy, 150 * b, "255,235,205", 0.5);
        glow(X + dx, Y + dy, 330 * b, "150,200,255", 0.3);
      });
      embers(t, 40, ["255,180,90", "150,200,255"]);
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* 9 卵・牛乳・砂糖。命中の時刻はそれぞれの音の頭と同じ */
  const EGG = 110,
    MILK = 240,
    SUGAR = 170;
  S.egg = {
    tr: "zoom",
    white: [[EGG, 0.4]],
    len: 900,
    enter(a) {
      a(EGG, "egg");
    },
    draw(t) {
      const m = PT.egg,
        u = t - EGG,
        s = u < 0 ? lerp(1.05, 1.12, ei(t / EGG)) : slam(u, 1.12, 1.5),
        [x, y] = jolt(u, 26, 460),
        [dx, dy] = shaken("m-front", s, 0.5, 0.3, x, y, swing(u, 26, 460)),
        [X, Y] = at("m-front", s, 0.5, 0.3, m.x, m.y);
      streak(u, "m-front", s, 0.5, 0.3, dx, dy);
      embers(t, 26);
      rays(u, X, Y);
      impact(u, X + dx, Y + dy, 0.9, false);
      smack("ドゴォッ！！", m, u, S.egg.len - t, "gold", -0.115);
      share("卵", t, u, S.egg.len);
    },
  };
  S.milk = {
    tr: "whip",
    white: [[MILK, 0.4]],
    len: 900,
    enter(a) {
      a(0, "whip");
      a(MILK, "milk");
    },
    draw(t) {
      const m = PT.milk,
        u = t - MILK,
        s = slam(u, 1.08, 1.52),
        q = eo(seg(t, MILK, 260)) * 22,
        [x, y] = jolt(u, 24, 420),
        [dx, dy] = shaken(
          "m-side",
          s,
          0.45,
          0.36,
          x - q,
          y,
          swing(u, 24, 420) + 22,
        ),
        [X, Y] = at("m-side", s, 0.45, 0.36, m.x, m.y);
      aids("m-side", s, 0.45, 0.36, dx, dy);
      streak(u, "m-side", s, 0.45, 0.36, dx, dy);
      if (t > MILK)
        speed(t, {
          dir: -1,
          n: 18,
          a: 0.4 * (1 - seg(t, MILK, 420)),
          v: 2,
        });
      embers(t, 26);
      rays(u, X, Y);
      impact(u, X + dx, Y + dy, 0.9, false);
      smack("バキィッ！！", m, u, S.milk.len - t, "silver", 0.1);
      share("牛乳", t, u, S.milk.len);
    },
  };
  more({
    ...kit,
    SUGAR,
  });
}
