import more from "./golden-1.js";
export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    PT,
    clamp,
    lerp,
    seg,
    eo,
    eio,
    hs,
    glow,
    lit,
    embers,
    aura,
    burst,
    ring,
    bolt,
    focus,
    pic,
    at,
    push,
    jolt,
    sprite,
    crop,
    sub,
    tate,
    title,
    mtext,
    poly,
    nextTag,
    duck,
  } = kit;
  // 伝説の超メル人。場面の時刻 t は、場面が始まってからのミリ秒
  const GOLD = ["255,214,90", "255,240,170", "255,170,50"],
    VIO = ["190,130,255", "236,205,255", "150,110,255"],
    PALE = ["240,255,220", "255,255,255"];
  // 絵を揺らす。端が見えないよう、ずらす量を拡大した余白の中に収める
  const pan = (k, s, fx, fy, dx = 0, dy = 0) => {
    const [x0, y0] = at(k, s, fx, fy, 0, 0),
      [x1, y1] = at(k, s, fx, fy, 1, 1);
    pic(k, s, fx, fy, clamp(dx, W - x1, -x0), clamp(dy, H - y1, -y0));
  };
  const shake = (t, a = 3) => [
    Math.sin(t * 0.083) * a,
    Math.cos(t * 0.097) * a * 0.6,
  ];
  // セル画風の角ばった石。上の面を明るく、下の面を暗く塗り分ける
  function stone(x, y, r, k, rot = 0, a = 1) {
    const n = 7,
      P = [...Array(n)].map((_, i) => {
        const an = (i / n) * 6.283 + hs(k * 9 + i) * 0.55 + rot,
          q = r * (0.7 + hs(k * 13 + i * 3) * 0.4);
        return [x + Math.cos(an) * q * 1.15, y + Math.sin(an) * q * 0.86];
      }),
      m = [x + r * 0.12, y + r * 0.1];
    poly(P, {
      fill: "#a5704c",
      edge: "#2a170f",
      ew: Math.max(2.5, r * 0.055),
      a,
    });
    const top = P.filter((p) => p[1] < y + r * 0.12).sort(
      (p, q) => p[0] - q[0],
    );
    if (top.length > 1)
      poly([...top, m], {
        fill: "#d39f72",
        a,
      });
    const locallow = P.filter((p) => p[1] > y + r * 0.25).sort(
      (p, q) => p[0] - q[0],
    );
    if (locallow.length > 1)
      poly([...locallow, m], {
        fill: "#74452f",
        a,
      });
  }
  // 石が地面から浮き上がり、ゆっくり昇り続ける。at から始まる
  function lift(t, localat, n, o = {}) {
    const { r0 = 16, r1 = 58, x0 = 0, x1 = W, skip, v = 1 } = o;
    for (let i = 0; i < n; i++) {
      const s = t - localat - hs(i + 61) * 700;
      if (s < 0) continue;
      const x = lerp(x0, x1, (i + hs(i + 5) * 0.8) / n);
      if (skip && x > skip[0] && x < skip[1]) continue;
      const L = 3600 + hs(i + 8) * 2600,
        q = (s * v) / L,
        y = H + 70 - ((q * (1 + 0.4 * eo(clamp(q * 3)))) % 1.18) * (H + 160),
        r = lerp(r0, r1, hs(i + 19) ** 1.7);
      const a = x > 1160 ? seg(y, 82, 112) : 1;
      stone(
        x + Math.sin(t * 0.0013 + i) * 10,
        y,
        r,
        i + 3,
        (hs(i + 2) - 0.5) * t * 0.0006,
        a,
      );
    }
  }
  // 稲妻。at から 300 ミリ秒だけ光る
  function strike(t, localat2, x0, x1, y1, k) {
    const p = (t - localat2) / 320;
    if (p < 0 || p > 1) return;
    const a = (1 - p) ** 0.8;
    bolt(x0, -40, x1, y1, k, 300, "190,235,255", 1.5, a);
    bolt(
      lerp(x0, x1, 0.45),
      y1 * 0.42,
      x1 + (hs(k) - 0.5) * 560,
      y1 * 0.8,
      k + 7,
      170,
      "190,235,255",
      0.8,
      a * 0.8,
    );
    lit(() => {
      glow(x0, -20, 300, "210,240,255", 0.3 * a);
      glow(x1, y1, 130, "225,245,255", 0.5 * a);
    });
  }
  // ナギーザの言葉は、丸い書体に紫の縁でそろえる
  const say = (s, t, o) =>
    sub(s, t, {
      font: "round",
      edge: "#35175e",
      ...o,
    });
  // 低い弦の曲は控えめに流し、変身と最後の曲を大きく聞かせる
  const low = (a) => a(0, () => duck(0.72, 0.08));
  // 前のゲームの大きな題字が消えてから同じ位置に次の言葉を置く。
  const SOFT_END = 220;

  // ---- 1G ----
  S.float = {
    tr: "flash",
    bgm: [
      "dread",
      {
        at: 0,
        fade: 0.08,
      },
    ],
    len: 1900,
    enter(a) {
      low(a);
      a(0, "hit", 0.8);
      a(0, "hover");
    },
    draw(t) {
      const s = push(t, 1.03, 1.12);
      pic("land", s, 0.56, 0.5);
      const y = 656 + Math.sin(t * 0.0026) * 13,
        x = 1010 + Math.sin(t * 0.0013) * 8;
      glow(x, y - 300, 430, "140,80,225", 0.42);
      aura(t, x, y - 300, 190, 270, VIO, 26, 0.14, 0.55, 1.2);
      c.save();
      c.globalAlpha = 0.24;
      c.fillStyle = "#3a2418";
      c.beginPath();
      c.ellipse(x, 742, 118 + Math.sin(t * 0.0026) * 8, 15, 0, 0, 7);
      c.fill();
      c.restore();
      sprite("nagiza", x, y, 592 * (1 + 0.03 * seg(t, 0, 1900)));
      embers(t, 14, PALE, 0.5);
      say("わたしの 食欲は", t, {
        at: 0,
        out: 1720,
        size: 92,
        y: 826,
      });
    },
  };
  S.power = {
    tr: "zoom",
    done: 900,
    enter(a) {
      low(a);
      a(60, "power");
      a(300, "hover", 0.8);
    },
    draw(t) {
      const [x, y] = jolt(t - 60, 18, 480);
      pan("n-face", push(t, 1.05, 1.14), 0.68, 0.4, x, y);
      embers(t, 22, VIO, 0.7);
      // 数字を一塊で打ち、語尾は普段のナギーザの声に戻す。
      const edge = [
        ["#1b0d33", 0.29],
        ["#6930ac", 0.12],
      ];
      title("53万", 68, 530, 203, {
        t: t + 40,
        d: 100,
        from: 1.1,
        gap: 0.12,
        fill: ["#fff", "#fff8ff", "#d8b4ff"],
        edges: edge,
      });
      title("です。", 694, 575, 141, {
        t,
        at: 185,
        step: 38,
        from: 1.09,
        gap: 0.145,
        font: "round",
        fill: "#fff",
        edges: edge,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 2G ----
  S.lift = {
    tr: "soft",
    len: 950,
    enter(a) {
      low(a);
      a(0, "ascend");
      a(0, "hover", 0.7);
    },
    draw(t) {
      pic("land", push(t, 1.7, 1.84, 2400), 0.6, 0.16);
      const s = 1 + 0.06 * seg(t, 0, 950),
        X = 1090 + Math.sin(t * 0.0013) * 8,
        Y = 1590 + Math.sin(t * 0.0026) * 12,
        h = 1480 * s,
        p = eio(seg(t, 0, 980)),
        x = lerp(400, 450, p),
        y = lerp(1010, 300, p),
        tx = X + PT.tip.x * h,
        ty = Y - PT.tip.y * h;
      glow(X, Y - 1000, 760, "140,80,225", 0.4);
      aura(t, X, Y - 900, 300, 520, VIO, 26, 0.12, 0.6, 1.4);
      sprite("nagiza", X, Y, h);
      glow(tx, ty, 135 + 20 * Math.sin(t * 0.012), "130,50,225", 0.85);
      glow(tx, ty, 52, "246,226,255", 0.95);
      glow(x, y, 330, "130,60,225", 0.6);
      aura(t, x, y - 30, 150, 120, VIO, 20, 0.24, 1.1, 0.9);
      sprite("bread", x, y, 290, {
        ay: 0.5,
        r: Math.sin(t * 0.006) * 0.16,
      });
    },
  };
  S.reach = {
    tr: "whipU",
    len: 1450,
    enter(a) {
      low(a);
      a(40, "hit", 0.9);
      a(560, "hit");
      a(0, "ascend", 0.45);
    },
    draw(t) {
      const [jx, jy] = shake(t, 4);
      pan("m-reach", push(t, 1.03, 1.09, 2200), 0.3, 0.35, jx, jy);
      // 見下ろす構図なので、昇るパンは手の先からカメラへ近づいて大きくなる
      const p = seg(t, 0, 1450),
        x = lerp(610, 500, eo(p)),
        y = lerp(480, 165, eo(p)),
        h = lerp(84, 172, p);
      glow(x, y, h * 1.25, "130,60,225", 0.6);
      aura(t, x, y, h * 0.6, h * 0.4, VIO, 14, 0.22, 1.1, 0.4 + h / 400);
      sprite("bread", x, y, h, {
        ay: 0.5,
        r: -0.25 + t * 0.0006,
      });
      tate("やめろーっ！！", t, {
        x: 285,
        y: 60,
        size: 98,
        at: 30,
        font: "title",
        col: "#ffffff",
        edge: "#7a1405",
      });
      tate("ナギーザーーっ！！", t, {
        x: 120,
        y: 60,
        size: 84,
        at: 560,
        font: "title",
        col: "#ffe07a",
        edge: "#7a1405",
      });
    },
  };
  S.bite = {
    tr: "flash",
    done: 1240,
    keep: 0.12,
    enter(a) {
      low(a);
      a(0, "bite");
    },
    draw(t) {
      const [jx, jy] = jolt(t - 90, 24, 520),
        s = push(t, 1.04, 1.14);
      pan("n-bite", s, 0.64, 0.42, jx, jy);
      const m = at("n-bite", s, 0.64, 0.42, PT.mouth.u, PT.mouth.v);
      ring(t - 90, m[0], m[1], 900, "255,235,170", 1100);
      burst(
        t - 90,
        m[0],
        m[1],
        1150,
        ["255,232,150", "255,205,110", "255,255,255"],
        56,
        820,
        22,
      );
      embers(t, 20, ["255,235,170", "255,250,220"], -0.5);
      title("ぱくっ", 68, 330, 212, {
        t: t + 10,
        step: 85,
        font: "round",
        from: 1.18,
        gap: 0.13,
        skew: 0.1,
        r: -0.08,
        fill: ["#fffdf0", "#ffe9a8", "#ffc64a"],
        edges: [
          ["#5a2a06", 0.32],
          ["#ffffff", 0.19],
          ["#984013", 0.07],
        ],
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 3G ----
  S.bow = {
    tr: "soft",
    len: 1250,
    enter(a) {
      low(a);
      a(0, "hit", 0.7);
      a(0, "rumble", 0.8);
    },
    draw(t) {
      const [x, y] = shake(t, 2 + 3 * seg(t, 300, 900));
      pan("m-bow", push(t, 1.04, 1.14, 2400), 0.58, 0.42, x, y);
      lift(t, 200, 11, {
        r1: 44,
        skip: [560, 1330],
        v: 1.5,
      });
      embers(t, 16, PALE, 1);
      tate("よくも……", t, {
        x: 260,
        y: 120,
        size: 120,
        at: SOFT_END,
        out: 1080,
        step: 60,
      });
    },
  };
  // 髪の先は原画の上から8px。変身前後で体と足を同じ位置に残す。
  const WAKE_ZOOM = 1.018;
  S.storm = {
    tr: "zoom",
    len: 1150,
    enter(a) {
      low(a);
      a(0, "rumble");
      a(90, "thunder", 0.8);
      a(560, "thunder", 0.95);
    },
    draw(t) {
      const s = lerp(1.01, WAKE_ZOOM, eo(seg(t, 0, 1150))),
        [x, y] = shake(t, 5);
      pan("m-storm", s, 0.5, 0.4, x, y);
      // 2発目の稲妻で一瞬だけ金髪に。両方の髪が透けて見える時間を短くする。
      const k = seg(t, 610, 60) * (1 - seg(t, 785, 70));
      if (k > 0) {
        c.save();
        c.beginPath();
        c.ellipse(W / 2, 215, 340, 235, 0, 0, 7);
        c.clip();
        c.globalAlpha = k;
        pan("m-gold", s, 0.5, 0.4, x, y);
        c.restore();
      }
      lift(t + 900, 0, 14, {
        r1: 60,
        skip: [520, 1080],
        v: 1.7,
      });
      strike(t, 90, 300, 210, 640, 5);
      strike(t, 560, 1330, 1400, 600, 21);
      tate("よくも……！！", t, {
        x: 1330,
        y: 46,
        size: 112,
        at: 40,
        step: 36,
        col: "#fff2d0",
        edge: "#8a1605",
      });
    },
  };
  S.wake = {
    tr: "flash",
    done: 1500,
    bgm: [
      "awake",
      {
        at: 0,
        fade: 0.05,
      },
    ],
    enter(a) {
      a(0, "awaken");
      a(500, "ki");
    },
    draw(t) {
      const s = lerp(WAKE_ZOOM, 1.03, eo(seg(t, 0, 4200))),
        [x, y] = jolt(t, 13, 700);
      pan("m-gold", s, 0.5, 0.4, x, Math.max(-4, y));
      for (const q of [-1, 1])
        glow(
          W / 2 + q * 330,
          430,
          430,
          "255,196,60",
          0.3 + 0.03 * Math.sin(t * 0.005 + q),
        );
      aura(t, W / 2, 560, 470, 360, GOLD, 46, 0.12, 1.5, 1.4);
      ring(t, W / 2, 480, 900, "255,230,140", 1200);
      burst(t, W / 2, 470, 1500, GOLD, 70, 1100, 24);
      lift(t + 2600, 0, 14, {
        r1: 66,
        skip: [470, 1130],
        v: 2,
      });
      strike(t, 760, 1240, 1370, 560, 33);
      embers(t, 54, GOLD, 1.2);
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 4G ----
  S.point = {
    tr: "zoom",
    len: 1900,
    bgm: "awake",
    enter(a) {
      a(0, "point");
      a(200, "ki", 0.8);
      a(980, "hit", 0.9);
    },
    draw(t) {
      const [x, y] = jolt(t - 120, 20, 420);
      pan("m-point", push(t, 1.05, 1.14, 2600), 0.53, 0.4, x, y);
      aura(t, 1100, 560, 480, 330, GOLD, 40, 0.15, 1.3, 1.5);
      embers(t, 36, GOLD, 1.1);
      sub("はげしい 空腹に よって", t, {
        at: 0,
        size: 86,
        y: 714,
      });
      sub("目覚めた……", t, {
        at: 980,
        size: 92,
        y: 830,
        col: "gold",
      });
    },
  };
  S.name = {
    tr: "flash",
    done: 1300,
    keep: 0.1,
    enter(a) {
      a(0, "legend");
      a(700, "ki");
    },
    draw(t) {
      const [x, y] = jolt(t - 280, 26, 620);
      pan("m-gold", push(t, 1.62, 1.76), 0.5, 0.24, x, y);
      for (const q of [-1, 1])
        glow(
          W / 2 + q * 520,
          380,
          430,
          "255,196,60",
          0.34 + 0.05 * Math.sin(t * 0.012 + q),
        );
      aura(t, W / 2, 560, 620, 420, GOLD, 50, 0.18, 1.5, 1.6);
      lift(t + 2400, 0, 12, {
        r1: 52,
        skip: [380, 1220],
        v: 1.6,
      });
      embers(t, 48, GOLD, 1.2);
      focus(t, {
        r: 1.12,
        a: 0.4 * (1 - seg(t, 500, 600)),
        col: "255,240,180",
      });
      // legend の3連打（0、90、180ms）で「伝説の」、本打（280ms）で一行まとめて着地。
      title("伝説の", 90, 495, 112, {
        t: t + 90,
        d: 90,
        step: 90,
        from: 1.12,
        gap: 0.14,
        font: "round",
        fill: "#ffffff",
        edges: [
          ["#3a0d05", 0.36],
          ["#d8480e", 0.16],
        ],
        skew: 0.1,
      });
      mtext("超メル人だ！！", W / 2, 646, 189, "gold", t - 180, {
        mid: 1,
        d: 100,
        from: 1.08,
        flare: 1,
        gap: 0.16,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  // ---- 5G ----
  // かじった瞬間と返すときはクリームが本人の左頬。5Gだけ左右が逆なので、
  // 1344×756の原画から両頬の小片だけを入れ替える。輪郭、口、目、ピンには触れない。
  function swap(axis, contour) {
    const mask = new Path2D(contour);
    mask.addPath(
      new Path2D(contour),
      new DOMMatrix([-1, 0, 0, 1, 2 * axis, 0]),
    );
    return {
      axis,
      mask,
    };
  }
  const CREAM = {
    "n-anpan": [
      swap(
        910,
        "M855 321L858 310L870 312L873 321L887 328L887 338L869 339L859 331Z",
      ),
    ],
    // 口角が上がっているので、小さいしずくは口から少し離す。
    "n-smirk": [
      swap(669, "M559 348L570 329L591 323L597 328L595 380L579 380L565 366Z"),
      swap(674, "M594 321L600 314L606 314L606 326L598 326Z"),
    ],
  };
  function cheek(k, s, fx, fy) {
    pic(k, s, fx, fy);
    const [x, y, z] = at(k, s, fx, fy, 0, 0);
    for (const { axis, mask } of CREAM[k]) {
      c.save();
      c.translate(x, y);
      c.scale((z * W) / 1344, (z * W) / 1344);
      c.clip(mask);
      c.translate(2 * axis, 0);
      c.scale(-1, 1);
      crop(k, [0, 0, 1, 1], 0, 0, 1344, 756);
      c.restore();
    }
  }
  S.anpan = {
    tr: "soft",
    len: 1400,
    bgm: [
      "dread",
      {
        at: 0,
        fade: 0.12,
      },
    ],
    enter(a) {
      low(a);
      a(0, "hit", 0.75);
      a(0, "hover", 0.8);
    },
    draw(t) {
      cheek("n-anpan", push(t, 1.03, 1.11, 2400), 0.62, 0.45);
      embers(t, 20, VIO, 0.6);
      say("次は あんパンですよ。", t, {
        at: SOFT_END,
        out: 1235,
        size: 92,
        x: 565,
        y: 832,
      });
    },
  };
  S.smirk = {
    tr: "soft",
    len: 1350,
    enter(a) {
      low(a);
      a(0, "hit", 0.9);
      a(0, "hover", 0.7);
    },
    draw(t) {
      cheek("n-smirk", push(t, 1.05, 1.17, 2400), 0.5, 0.42);
      embers(t, 20, VIO, 0.6);
      say("あの クリームパンの ように……", t, {
        at: 40,
        out: 1185,
        size: 86,
        y: 826,
      });
    },
  };
  more({
    ...kit,
    GOLD,
    pan,
    shake,
    lift,
    say,
  });
}
