import more from "./stick-2.js";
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
    ei,
    eio,
    hs,
    glow,
    lit,
    wash,
    push,
    jolt,
    sprite,
    bake,
    put,
    nextTag,
    VOICE,
    say,
    voice,
    mist,
    motes,
    spot,
    art,
    sway,
    plus,
    bits,
    halo,
    smoke,
    dust,
    word,
    turned,
    RS,
    TOK,
    fly,
    tip,
  } = kit;
  // 頭に当たる向きを保って一回転分を足し、巻き戻しでは同じ角度を逆にたどる。
  const impactAngle = -2 * Math.PI - 0.6;
  S.broke = {
    tr: "cut",
    len: 950,
    enter(a) {
      a(0, "crack");
      a(TOK, "tok");
    },
    draw(t) {
      const P = PT.raise,
        s = push(t, RS[1], 1.108, 1300),
        d = plus(sway(t + 2600), jolt(t, 13, 360), jolt(t - TOK, 4, 200));
      art("broke", s, ...P.f, ...d);
      const [sx, sy] = spot("broke", s, ...P.f, ...P.stump);
      mist(t + 600, {
        y0: 600,
        dx: -90,
        a: 0.36,
      });
      motes(t + 600);
      bits(t, sx + d[0], sy + d[1], {
        n: 24,
        r: 330,
        d: 900,
        once: true,
        size: 7,
      });
      halo(t, sx, sy, 300, 170, "214,160,84");
      const u = seg(t, 30, TOK - 30);
      if (t < TOK) tip(fly(u, s, d, -0.12), lerp(-0.12, impactAngle, u));
      else {
        const k = (t - TOK) / 1000,
          q = fly(1, s, d);
        // 「コツン」の次の小さな打音まで170ms。頭をかすめて右へ跳ねる。
        tip(
          {
            ...q,
            x: q.x + k * 645,
            y: q.y + k * (k - 0.17) * 3370,
          },
          impactAngle - k * 10,
        );
        halo(t - TOK, q.x, q.y + 15, 240, 110);
      }
      word("ポキッ", PT.raise.word[0], PT.raise.word[1], 145, t, {
        step: 24,
        r: -0.09,
        fill: ["#6d390e", "#301d10"],
      });
    },
  };
  S.stare = {
    tr: "soft",
    len: 1200,
    enter(a) {
      a(0, "freeze");
      a(230, "hit", 0.7);
    },
    draw(t) {
      const P = PT.stare,
        s = push(t, 1.03, 1.09, 1700),
        d = sway(t, 3);
      art("stare", s, ...P.f, ...d);
      const [x, y] = spot("stare", s, ...P.f, ...P.crack);
      bits(t, x + d[0], y + d[1], {
        n: 5,
        r: 90,
        d: 1700,
        size: 7,
        up: 0.1,
      });
      mist(t, {
        y0: 640,
        dx: 30,
        a: 0.34,
      });
      motes(t, {
        v: 0.6,
      });
      voice("神は 言っている……", t, {
        at: 160,
      });
    },
  };
  S.deadpan = {
    tr: "zoom",
    done: 1050,
    enter(a) {
      a(80, "hit", 0.8);
    },
    draw(t) {
      const P = PT.deadpan,
        s = push(t, 1.03, 1.13, 3200),
        d = sway(t, 3);
      art("deadpan", s, ...P.f, ...d);
      const [x, y] = spot("deadpan", s, ...P.f, ...P.crack);
      bits(t, x + d[0], y + d[1], {
        n: 4,
        r: 100,
        d: 2100,
        size: 9,
        up: 0.1,
      });
      mist(t, {
        y0: 660,
        dx: 30,
        a: 0.34,
      });
      motes(t, {
        v: 0.6,
      });
      voice("ここで 折れる さだめでは ないと。", t, {
        at: 60,
        size: 81,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 6G\u3000指を鳴らすと、白く飛んで時間が戻る ---- */
  // 時間が戻る間の絵。白く飛んでにじみ、少し色あせ、まわりが外へ流れるようにぼける。一度だけ焼いて使い回す
  const FADED = "contrast(1.32) brightness(1.1) saturate(.7) sepia(.24)";
  const zoomed = (z, f, x = c, u = 0.5, v = 0.5) => {
    x.save();
    x.translate(W * u, H * v);
    x.scale(z, z);
    x.translate(-W * u, -H * v);
    f();
    x.restore();
  };
  // 中心から外へ流れるぼかし。n 枚を少しずつ大きくして平均する
  const CORE = {
    broke: [0.42, 0.27],
    raise: [0.42, 0.27],
    stance: [0.45, 0.4],
  }; // 流れるぼけの中心。見せたい所ははっきり残る
  const streak = (key, src, n, step, [u, v] = [0.5, 0.5]) =>
    bake("streak" + key, W, H, (x) => {
      for (let i = 0; i < n; i++) {
        const z = 1 + i * step;
        x.globalAlpha = 1 / (i + 1);
        zoomed(z, () => put(src), x, u, v);
      }
    });
  const film = (k, s, f) =>
    bake("film" + k, W, H, (x) => {
      const base = bake("film0" + k, W, H, (y) => {
          y.filter = FADED;
          art(k, s, ...f);
        }),
        m = CORE[k] || [0.5, 0.5],
        mx = W * m[0],
        my = H * m[1],
        far = streak("film" + k, base, 18, 0.012, m);
      const rim = bake("film1" + k, W, H, (y) => {
        put(far);
        y.globalCompositeOperation = "destination-in";
        const localg = y.createRadialGradient(
          mx,
          my,
          H * 0.26,
          mx,
          my,
          H * 0.95,
        );
        localg.addColorStop(0, "rgba(0,0,0,0)");
        localg.addColorStop(0.55, "rgba(0,0,0,.85)");
        localg.addColorStop(1, "#000");
        y.fillStyle = localg;
        y.fillRect(0, 0, W, H);
      });
      put(base);
      put(rim);
      x.globalCompositeOperation = "screen";
      x.globalAlpha = 0.42;
      x.filter = "blur(18px)";
      put(base);
      x.filter = "none";
      x.globalAlpha = 1;
      x.globalCompositeOperation = "multiply";
      const g = x.createRadialGradient(
        W / 2,
        H / 2,
        H * 0.45,
        W / 2,
        H / 2,
        H * 1.05,
      );
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, "#d9d3bd");
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = "source-over";
    });
  // 焼いた絵を、切り替わった直後ほど強くぼかして見せる。p は 0 が切り替わった瞬間、1 で落ち着いた状態。d はずらす量
  const past = (k, s, f, p, a = 1, d = [0, 0]) => {
    const e = film(k, s, f),
      q = 1 - eo(clamp(p, 0, 1));
    c.globalAlpha = a;
    put(e, ...d);
    c.globalAlpha = a * (0.26 + 0.74 * q);
    put(streak("past" + k, e, 22, 0.0135, CORE[k]), ...d);
    c.globalAlpha = 1;
  };
  // ぼかした絵を p の濃さで重ねる
  const blurred = (k, s, f, p, z = 1) => {
    if (p <= 0) return;
    const e = streak(
      "soft" + k,
      bake("softly" + k, W, H, (x) => {
        x.filter = "blur(12px)";
        art(k, s, ...f);
      }),
      12,
      0.016,
    );
    c.globalAlpha = Math.min(1, p);
    zoomed(z, () => put(e));
    c.globalAlpha = 1;
  };
  // 時間が戻りきって溶ける、淡い青の光。中心から筋が広がる
  const pale = (p, t) => {
    if (p <= 0) return;
    const e = bake("pale", W, H, (x) => {
      const g = x.createRadialGradient(
        W * 0.52,
        H * 0.46,
        20,
        W * 0.52,
        H * 0.46,
        H * 1.1,
      );
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.3, "#eaf1ff");
      g.addColorStop(1, "#cfdff8");
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      x.filter = "blur(14px)";
      for (let i = 0; i < 46; i++) {
        const a = hs(i + 3) * 6.283,
          w = 0.012 + hs(i + 8) * 0.05,
          r0 = 60 + hs(i + 5) * 260,
          R = 1900;
        x.globalAlpha = 0.16 + hs(i + 2) * 0.34;
        x.fillStyle = ["#ffffff", "#b9d2f7", "#dcd6f6", "#ffffff"][i % 4];
        x.beginPath();
        x.moveTo(W * 0.52 + Math.cos(a) * r0, H * 0.46 + Math.sin(a) * r0);
        x.lineTo(
          W * 0.52 + Math.cos(a - w) * R,
          H * 0.46 + Math.sin(a - w) * R,
        );
        x.lineTo(
          W * 0.52 + Math.cos(a + w) * R,
          H * 0.46 + Math.sin(a + w) * R,
        );
        x.fill();
      }
    });
    c.globalAlpha = Math.min(1, p);
    zoomed(1.02 + 0.16 * seg(t, 0, 620), () => put(e));
    c.globalAlpha = 1;
  };
  S.fingers = {
    tr: "soft",
    len: 810,
    enter(a) {
      a(160, "snap");
    },
    draw(t) {
      const P = PT.fingers,
        s = push(t, 1.03, 1.084, 810),
        d = plus(sway(t), jolt(t - 160, 10, 300));
      art("fingers", s, ...P.f, ...d);
      const [x, y] = spot("fingers", s, ...P.f, ...P.snap);
      halo(t - 160, x + d[0], y + d[1], 560, 470);
      halo(t - 225, x + d[0], y + d[1], 530, 310, "222,178,104");
      motes(t, {
        v: 1.5,
      });
      word("パチン", P.word[0], P.word[1], 137, t - 105, {
        step: 18,
        fill: VOICE,
      });
      // 指先と擬音を一拍見せてから、約0.4秒をかけて焦点を外し、白へつなぐ。
      blurred(
        "fingers",
        1.08,
        P.f,
        eio(seg(t, 410, 250)),
        1 + 0.05 * seg(t, 410, 400),
      );
      wash("#fff", eio(seg(t, 455, 350)));
    },
  };
  S.mend = {
    tr: "cut",
    len: 680,
    enter(a) {
      a(50, "mend");
    },
    draw(t) {
      const Q = PT.stare,
        P = PT.raise,
        s = 1.08,
        ok = t >= 520,
        d = jolt(t - 520, 7, 200);
      const rewind = () => {
        past("broke", s, P.f, (t - 130) / 300, 1, d);
        const j = seg(t, 490, 60);
        if (j > 0) past("raise", s, P.f, 1, j, d);
        const [sx, sy] = spot("broke", s, ...P.f, ...P.stump);
        if (!ok)
          for (let i = 4; i >= 0; i--) {
            const u = 1 - eio(seg(t - i * 14, 165, 355));
            tip(fly(u, s, d), impactAngle * u, i ? 0.13 : 1);
          }
        lit(() =>
          glow(
            sx + d[0],
            sy + d[1],
            90,
            "255,226,170",
            seg(t, 430, 90) * (1 - seg(t, 520, 110)) * 0.5,
          ),
        );
        halo(t - 520, sx, sy, 420, 190, "222,178,104");
      };
      zoomed(lerp(1.0, 1.03, eo(seg(t, 110, 570))), rewind, c, 0.5, 0);
      const q = 1 - seg(t, 130, 80);
      if (q > 0)
        zoomed(lerp(1.04, 1.09, eo(seg(t, 0, 210))), () =>
          past("stare", 1.06, Q.f, t / 260, q),
        );
      mist(t, {
        y0: 600,
        dx: 90,
        a: 0.36,
      });
      wash("#fff", 1 - eio(seg(t, 0, 170)));
    },
  };
  // 上へ流れるようにぼけたメル
  const flown = () =>
    bake("flown", W, 1040, (x) => {
      x.filter = FADED;
      x.globalCompositeOperation = "lighter";
      for (let k = 0; k < 30; k++)
        sprite("leap-left", W / 2, 520 + (k - 14.5) * 4.6, 860, {
          ax: 0.5,
          ay: 0.5,
          a: 1 / 30,
        });
      x.globalCompositeOperation = "source-over";
      sprite("leap-left", W / 2, 520, 860, {
        ax: 0.5,
        ay: 0.5,
        a: 0.42,
      });
    });
  S.back = {
    tr: "soft",
    len: 890,
    enter(a) {
      a(0, "float");
    },
    draw(t) {
      const q = 1 - ei(seg(t, 0, 525)),
        d = jolt(t - 580, 9, 200);
      zoomed(lerp(1.03, 1.09, eo(seg(t, 0, 460))), () =>
        past("leapbg", 1.2, [0.45, 0.5], 0.12),
      );
      {
        const e = flown(),
          h = (PT.leap.h * H * lerp(0.8, 1.06, q) * e.height) / 860,
          w = (h * e.width) / e.height;
        c.save();
        c.translate(lerp(W * 0.33, W * 0.52, q), lerp(-H * 0.5, H * 0.5, q));
        c.rotate(lerp(-0.2, 0.02, q));
        put(e, -w / 2, -h / 2, w, h);
        c.restore();
      }
      const p = seg(t, 470, 100);
      if (p > 0) {
        const P = PT.stance;
        zoomed(lerp(1.02, 1.05, eo(seg(t, 400, 400))), () =>
          past("stance", 1.06, P.f, (t - 400) / 230, p, d),
        );
      }
      mist(t, {
        n: 14,
        dx: -60,
        dy: lerp(900, 200, q),
        y0: 0,
        y1: 900,
        a: 0.26,
        r: 240,
      });
      pale(eio(seg(t, 655, 230)), t - 655);
    },
  };
  S.again = {
    tr: "cut",
    done: 1200,
    enter(a) {
      a(0, "turn", 0.7);
      a(180, "hit", 0.7);
    },
    draw(t) {
      turned(t, 170, 4200, 1.2);
      const q = 1 - eio(seg(t, 60, 300));
      blurred("turn", 1.03, PT.turn.f, q);
      pale(1 - eio(seg(t, 0, 320)), t + 260);
      nextTag(t, {
        y: 50,
      });
    },
  };
  /* ---- 7G\u3000「一番 いいのを 頼む。」の1カットだけ。ここで曲が止まる ---- */
  S.order = {
    tr: "zoom",
    bgm: [
      null,
      {
        at: 250,
        fade: 0.2,
      },
    ],
    done: 950,
    enter(a) {
      a(60, "hit");
    },
    draw(t) {
      art("order", push(t, 1.03, 1.17, 4200), ...PT.order.f, ...sway(t));
      mist(t, {
        y0: 640,
        dx: 120,
        a: 0.34,
      });
      motes(t);
      say("一番 いいのを 頼む。", t, {
        at: 50,
        size: 96,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 8G\u3000黄金に燃えるスティック ---- */
  // 棒に沿って立ちのぼる炎。a・b は絵の中の端の位置、dx は炎が流れる向き
  const FIRE = ["255,120,36", "255,168,52", "255,214,104"];
  const blaze = (t, A, B, o = {}) => {
    const { n = 34, h = 150, dx = 0, r = 46, a = 0.5 } = o;
    for (let i = 0; i < n; i++) {
      const L = 420 + hs(i + 3) * 420,
        k = (t / L + hs(i + 31)) % 1,
        m = Math.floor(t / L + hs(i + 31)),
        u = hs(i * 1.7 + m * 5.3),
        x =
          lerp(A[0], B[0], u) +
          (hs(i + 7) - 0.5) * r * 0.7 +
          dx * k * (0.5 + hs(i + 2)),
        y = lerp(A[1], B[1], u) - h * k * (0.5 + hs(i + 4) * 0.8);
      glow(
        x,
        y,
        r * (1 - k * 0.75) * (0.6 + hs(i + 9) * 0.7),
        FIRE[(i + (k > 0.55 ? 0 : 1)) % 3],
        Math.sin(Math.min(1, k * 1.4 + 0.12) * Math.PI) * a,
      );
    }
    for (let i = 0; i < n * 0.6; i++) {
      const L = 700 + hs(i + 60) * 700,
        k = (t / L + hs(i + 71)) % 1,
        u = hs(i + 13);
      glow(
        lerp(A[0], B[0], u) + dx * k * 1.7 + Math.sin(t * 0.004 + i) * 16,
        lerp(A[1], B[1], u) - h * 2.3 * k,
        5 + hs(i + 22) * 6,
        FIRE[i % 3],
        (1 - k) * 0.95,
      );
    }
    c.globalAlpha = 1;
  };
  const rods = (t, k, s, f, d, o) =>
    PT[k].rods.forEach(([u0, v0, u1, v1], i) =>
      blaze(
        t + i * 333,
        plus(spot(k, s, ...f, u0, v0), d),
        plus(spot(k, s, ...f, u1, v1), d),
        o,
      ),
    );
  S.logs = {
    tr: "flash",
    bgm: [
      "final",
      {
        at: 0,
        fade: 0.02,
      },
    ],
    len: 915,
    enter(a) {
      a(0, "logs");
    },
    draw(t) {
      const P = PT.logs,
        s = push(t, 1.05, 1.13, 1500),
        d = plus(jolt(t, 30, 620), jolt(t - 130, 18, 500));
      art("logs", s, ...P.f, ...d);
      rods(t, "logs", s, P.f, d, {
        h: 170,
      });
      dust(t, W * 0.25, H * 0.82, {
        d: 1300,
      });
      dust(t - 130, W * 0.75, H * 0.82, {
        d: 1300,
      });
      bits(t, W * 0.26, H * 0.8, {
        n: 16,
        r: 420,
        d: 1100,
        once: true,
        size: 9,
        cols: ["#b9c0ca", "#98a1ae", "#d9dee6"],
        up: 1.6,
      });
      bits(t - 130, W * 0.74, H * 0.8, {
        n: 16,
        r: 420,
        d: 1100,
        once: true,
        size: 9,
        cols: ["#b9c0ca", "#98a1ae", "#d9dee6"],
        up: 1.6,
      });
      motes(t, {
        up: 1,
        v: 2.4,
        n: 34,
        cols: ["255,170,60", "255,214,120"],
      });
      word("ズドォォン！！", W / 2, P.y, 166, t + 62, {
        step: 12,
        r: -0.03,
        gap: 0.135,
        fill: ["#633509", "#42230b", "#1d1622"],
      });
    },
  };
  S.side = {
    tr: "whip",
    len: 790,
    enter(a) {
      a(0, "charge");
    },
    draw(t) {
      const P = PT.side,
        p = seg(t, -200, 1300),
        s = 1.06 + 0.1 * p,
        f = [lerp(0.47, 0.53, p), 0.5],
        d = [0, 170, 330, 480, 620, 750].reduce(
          (v, q) => plus(v, jolt(t - q, 9, 160)),
          [0, 0],
        );
      art("side", s, ...f, ...d);
      rods(t, "side", s, f, d, {
        h: 120,
        dx: -170,
        r: 42,
        n: 18,
      });
      mist(t, {
        n: 14,
        dx: -1500,
        y0: 700,
        y1: 920,
        a: 0.3,
        r: 200,
      });
      smoke(t, W * 0.9, H * 0.34, {
        n: 12,
        r: 240,
        d: 760,
        ax: 220,
      });
      smoke(t + 300, W * 0.93, H * 0.74, {
        n: 12,
        r: 240,
        d: 760,
        ax: 240,
      });
      [170, 480].forEach((q, i) =>
        halo(
          t - q,
          ...plus(spot("side", s, ...f, ...P.hit[i]), d),
          340,
          230,
          "255,176,70",
          0.5,
        ),
      );
    },
  };
  S.dash = {
    tr: "zoom",
    len: 625,
    keep: 0.95,
    // 駆け抜ける音の最後の衝撃は side の開始から1240ms。ここに入って450ms後まで残す
    draw(t) {
      const P = PT.side,
        s = 1.86 + 0.12 * ei(seg(t, -250, 1200)) + 0.03 * seg(t, 0, 750),
        d = [80, 190, 300, 450].reduce(
          (v, q) => plus(v, jolt(t - q, 11, 170)),
          [0, 0],
        );
      art("side", s, ...P.near, ...d);
      rods(t, "side", s, P.near, d, {
        h: 190,
        dx: -220,
        r: 74,
        n: 20,
      });
      mist(t, {
        n: 12,
        dx: -2100,
        y0: 640,
        y1: 920,
        a: 0.32,
        r: 230,
      });
      smoke(t, W * 0.97, H * 0.3, {
        n: 12,
        r: 240,
        d: 700,
        ax: 240,
      });
    },
  };
  more({
    ...kit,
  });
}
