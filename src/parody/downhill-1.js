import more from "./downhill-2.js";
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
    glow,
    lit,
    embers,
    focus,
    speed,
    pic,
    at,
    push,
    jolt,
    sprite,
    crop,
    tate,
    balloon,
    title,
    nextTag,
    duck,
    rumble,
    sum,
    lamps,
    smoke,
    chips,
    steam,
    noise,
    say,
    hold,
    onCar,
    sideSign,
    chase,
    along,
  } = kit;
  S.over = {
    tr: "whipU",
    len: 950,
    enter(a) {
      a(0, "lamp", 0.6);
      a(120, "skid2", 0.45);
      a(520, "skid2", 0.35);
    },
    draw(t) {
      const s = push(t, 1.02, 1.12, 1100),
        [dx, dy] = rumble(t, 2);
      pic("over", s, 0.5, 0.5, dx, dy);
      const run = (d, col, r, a) => {
        for (let i = 7; i >= 0; i--) {
          const q = lerp(0.02, 1.02, (t - d - i * 20) / 900);
          if (q < 0) continue;
          const [u, v] = along(q),
            [x, y] = at("over", s, 0.5, 0.5, u, v);
          glow(x + dx, y + dy, r * (1 - i * 0.085), col, a * (1 - i * 0.11));
        }
      };
      for (let i = 0; i < 14; i++) {
        const q = (i + 0.5) / 14,
          b = t - lerp(0.02, 1.02, q) * 900;
        if (b < 0 || b > 700) continue;
        const [u, v] = along(q),
          [x, y] = at("over", s, 0.5, 0.5, u, v);
        glow(
          x + dx,
          y + dy,
          40 + b * 0.09,
          "244,249,255",
          0.55 * (1 - b / 700),
        );
      }
      lit(() => {
        run(0, "255,236,170", 92, 0.62);
        run(110, "170,205,255", 76, 0.5);
      });
    },
  };
  S.driftb = {
    tr: "whip",
    len: 600,
    enter(a) {
      a(0, "skid", 0.4);
      a(0, "hum");
    },
    draw(t) {
      const p = eo(seg(t, 0, 600)),
        s = 1.17 + 0.08 * p,
        [X, Y] = hold(
          "driftb",
          s,
          0.42,
          0.55,
          sum(rumble(t, 6), jolt(t, 28, 480), [lerp(74, -30, p), 0]),
        );
      pic("driftb", s, 0.42, 0.55, X, Y);
      onCar("driftb", s, 0.42, 0.55, X, Y, () => {
        sideSign(PT.driftb.sign);
        chase();
      });
      const [x, y] = at("driftb", s, 0.42, 0.55, ...PT.driftb.tyre);
      smoke(t + 700, x + X, y + Y, -1, 18, 1.2, 0.45);
      lamps("driftb", s, 0.42, 0.55, X, Y, t, PT.driftb.lamp, 178, 0.29);
      speed(t, {
        n: 20,
        a: 0.4,
        ang: 0.1,
        v: 1.9,
      });
      noise("ゴアアアッ", W / 2, 56, 146, t, {
        mid: 1,
        r: 0.05,
        skew: 0.2,
      });
    },
  };
  const crowdCues = [130, 365, 785, 1090];
  S.crowd = {
    tr: "whipR",
    done: 1580,
    enter(a) {
      a(crowdCues[0], "gasp", 0.5);
      a(crowdCues[1], "gasp", 0.65);
      a(crowdCues[2], "hit", 0.75);
      a(crowdCues[3], "hit");
      a(0, "over", 0.45);
    },
    draw(t) {
      const s = push(t, 1.03, 1.12),
        [dx, dy] = hold(
          "crowd",
          s,
          0.5,
          0.7,
          sum(jolt(t, 18, 420), [0, Math.sin(t * 0.006) * 2.5]),
        );
      pic("crowd", s, 0.5, 0.7, dx, dy);
      smoke(t + 500, W * 0.86, H * 0.9, -1, 16, 1.3, 0.32);
      lit(() =>
        glow(
          lerp(1700, -500, eo(seg(t, 0, 800))),
          H * 0.72,
          620,
          "255,226,150",
          0.5 * (1 - seg(t, 250, 800)),
        ),
      );
      focus(t, {
        y: H * 0.62,
        r: 1.08,
        n: 56,
        a: 0.38 * (1 - seg(t, 500, 900)),
      });
      const at0 = (k) => {
        const [x, y] = at("crowd", s, 0.5, 0.7, ...PT.crowd[k]);
        return [x + dx, y + dy];
      };
      balloon("なにィ！？", t, {
        x: 1252,
        y: 202,
        size: 66,
        shape: "shout",
        tail: at0(1),
        at: crowdCues[0],
        out: 665,
      });
      balloon("なにィ！？", t, {
        x: 486,
        y: 184,
        size: 92,
        shape: "shout",
        tail: at0(0),
        at: crowdCues[1],
        out: 945,
      });
      balloon("あの 車……", t, {
        x: 1332,
        y: 364,
        size: 65,
        tail: at0(1),
        at: crowdCues[2],
      });
      balloon("ブレーキを 踏んで ない！！", t, {
        x: 789,
        y: 162,
        size: 76,
        shape: "shout",
        tail: at0(0),
        at: crowdCues[3],
      });
      nextTag(t, {
        x: 156,
        y: 38,
        size: 52,
      });
    },
  };

  /* ---- 4G\u3000こぼれないみそ汁 ---- */
  // お椀の中で、汁が左右へ大きく揺れる。9枚のコマのあいだは重ねてなめらかにつなぐ（コマは slosh.py で作る）
  const slosh = (t, s, f, dx, dy) => {
    const q = clamp(0.5 - 0.5 * Math.cos((t / 1040) * Math.PI * 2)) * 8,
      i = Math.min(7, Math.floor(q)),
      k = q - i;
    pic("owan" + i, s, ...f, dx, dy);
    if (k > 0.02) {
      c.save();
      c.globalAlpha = k;
      pic("owan" + (i + 1), s, ...f, dx, dy);
      c.restore();
    }
    return at("owan4", s, ...f, ...PT.cup.top);
  };
  S.cup = {
    tr: "zoom",
    len: 1500,
    enter(a) {
      a(0, "slosh");
      a(0, "hum", 1.1);
      a(0, () => duck(0.8, 0.25));
      a(330, "hit", 0.7);
    },
    draw(t) {
      const s = push(t, 1.04, 1.13, 1800),
        f = PT.cup.f,
        [dx, dy] = hold("owan4", s, ...f, rumble(t, 2.5)),
        [X, Y] = slosh(t, s, f, dx, dy);
      steam(t, X, Y, 400, 330, 10, 0.16);
      speed(t, {
        n: 12,
        a: 0.22,
        y0: 0,
        y1: 110,
        ang: -0.05,
        v: 1.8,
      });
      say("一滴も……", t, {
        at: 300,
        size: 104,
        y: 848,
      });
    },
  };
  S.mel = {
    tr: "whip",
    len: 950,
    enter(a) {
      a(0, "lamp", 0.9);
      a(0, "hum", 1.1);
      a(0, () => duck(0.8, 0.1));
    },
    draw(t) {
      const s = push(t, 1.04, 1.13, 1300),
        f = PT.mel.f,
        [dx, dy] = hold(
          "mel",
          s,
          ...f,
          sum(rumble(t, 3), [Math.sin(t * 0.004) * 10, 0]),
        );
      pic("mel", s, ...f, dx, dy);
      const q = ((t + 250) % 900) / 900;
      lit(() =>
        glow(lerp(-500, W + 500, q), H * 0.36, 540, "190,212,255", 0.2),
      );
      speed(t, {
        n: 14,
        a: 0.28,
        y0: 0,
        y1: 70,
        dir: 1,
        ang: -0.03,
        v: 2.2,
      });
      speed(t + 300, {
        n: 14,
        a: 0.28,
        y0: 835,
        y1: 900,
        dir: 1,
        ang: -0.03,
        v: 2.4,
      });
    },
  };
  S.cup2 = {
    tr: "whipR",
    done: 1000,
    enter(a) {
      a(0, "slosh");
      a(180, "gasp", 0.7);
      a(0, "hum", 1.1);
      a(0, () => duck(0.8, 0.1));
    },
    draw(t) {
      const s = push(t, 1.24, 1.34, 2600),
        f = PT.cup.f,
        [dx, dy] = hold(
          "owan4",
          s,
          ...f,
          sum(rumble(t, 3), jolt(t - 180, 12, 400)),
        ),
        [X, Y] = slosh(t + 340, s, f, dx, dy);
      steam(t + 1500, X, Y, 460, 360, 10, 0.16);
      speed(t, {
        n: 12,
        a: 0.24,
        y0: 0,
        y1: 110,
        ang: -0.05,
        v: 2,
      });
      say("一滴も……", t + 400, {
        size: 78,
        y: 104,
      });
      say("こぼれない！？", t, {
        at: 180,
        size: 132,
        y: 837,
      });
      nextTag(t, {
        x: 156,
        y: 38,
        size: 52,
      });
    },
  };

  /* ---- 5G\u3000溝 → なにィ！？ → 抜き去る → 遠ざかる ---- */
  S.gutter = {
    tr: "flash",
    len: 750,
    enter(a) {
      a(0, "gutter", 0.6);
      a(200, "grind", 0.45);
    },
    draw(t) {
      const s = push(t, 1.17, 1.27, 900),
        f = PT.gutter.f,
        [dx, dy] = sum(jolt(t, 46, 620), rumble(t, 6), [
          0,
          18 * (1 - eo(seg(t, 0, 160))),
        ]);
      pic("gutter", s, ...f, dx, dy);
      const [x, y] = at("gutter", s, ...f, ...PT.gutter.hit);
      chips(t + 260, x + dx, y + dy, 40, 1, 1.2);
      chips(t + 700, x + dx, y + dy, 20, -1, 0.9);
      smoke(t + 600, x + dx, y + dy, 1, 12, 1.1, 0.35);
      noise("ガゴォッ", W / 2, 64, 182, t, {
        mid: 1,
        step: 55,
        r: -0.06,
      });
    },
  };
  S.shout = {
    tr: "zoom",
    len: 800,
    enter(a) {
      a(0, "nani", 0.75);
    },
    draw(t) {
      const s = push(t, 1.12, 1.22, 900),
        f = PT.shout.f,
        [dx, dy] = hold("shout", s, ...f, sum(jolt(t, 34, 600), rumble(t, 5)));
      pic("shout", s, ...f, dx, dy);
      focus(t, {
        x: W / 2,
        y: H * 0.36,
        r: 1.0,
        n: 80,
        a: 0.6,
        step: 80,
      });
      title("なにィ！？", W / 2, 610, 260, {
        t,
        mid: 1,
        step: 26,
        d: 110,
        from: 2.2,
        fill: ["#ffffff", "#ffffff", "#d6e8ff"],
        edges: [
          ["#0d1638", 0.34],
          ["#ff4a3a", 0.2],
          ["#ffffff", 0.1],
          ["#0d1638", 0.06],
        ],
        skew: 0.1,
        gap: 0.12,
        r: -0.03,
      });
    },
  };
  // 2台は切り抜きを動かす。x, y は元の絵（1344×756）の中で、左の後ろのタイヤが地面に着く所
  // 後ろ姿ではヘッドレスト越しに髪だけが見える。同じ原画の頭頂と両脇の毛先を使う。
  const melHair = new Path2D(
    "M572 337Q576 330 578 291Q576 259 599 260L606 254L613 255Q627 246 648 252L661 250Q680 272 668 3" +
      "00L680 326L662 318L658 304L657 280Q649 257 606 270L604 305Q600 338 585 342Z",
  );
  const crown = new Path2D(
    "M601 296Q594 255 628 254Q661 250 660 300L652 286Q650 279 641 279L615 279Q606 279 601 296Z",
  );
  const rearMel = (x, y, scale) => {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.translate(-625, -250);
    c.fillStyle = "#868c65";
    c.fill(crown);
    c.clip(melHair);
    crop(
      "drifta",
      [568 / 1344, 245 / 756, 116 / 1344, 100 / 756],
      568,
      245,
      116,
      100,
      {
        a: 0.68,
      },
    );
    c.restore();
  };
  const rearNagi = new Path2D(
    "M450 91C448 29 512 30 515 78L512 74L511 82Q510 61 499 61L478 61Q465 61 457 88Z",
  );
  const wiper = new Path2D("M370 145H250M390 165L368 147H327");
  const rear = (key, x, y, h, ax, ay, angle) => {
    const mel = key === "carA",
      w0 = mel ? 600 : 816,
      h0 = mel ? 426 : 375;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(h / h0, h / h0);
    c.translate(-ax * w0, -ay * h0);
    if (mel) {
      rearMel(369, 60, 0.82);
      c.strokeStyle = "#222b35";
      c.lineWidth = 5;
      c.stroke(wiper);
      lit(() => {
        glow(224, 232, 66, "255,65,35", 0.56);
        glow(554, 230, 54, "255,65,35", 0.48);
      });
    } else {
      c.clip(rearNagi);
      crop(
        "away",
        [1060 / 1344, 122 / 756, 160 / 1344, 278 / 756],
        444,
        40,
        74,
        56,
        {
          a: 0.8,
        },
      );
    }
    c.restore();
  };
  const way = (L, q) => {
    const i = Math.min(L.length - 2, Math.floor(q * (L.length - 1))),
      k = q * (L.length - 1) - i;
    return L[i].map((v, j) => lerp(v, L[i + 1][j], k));
  };
  const GUT = [
      [262, 690, 1.24],
      [284, 628, 1.09],
      [290, 580, 0.96],
      [272, 535, 0.84],
      [240, 488, 0.72],
    ],
    OUT = [
      [850, 512, 0.8],
      [868, 530, 0.88],
      [892, 556, 0.97],
      [920, 588, 1.06],
      [955, 626, 1.16],
    ];
  S.pass = {
    tr: "whip",
    len: 1150,
    enter(a) {
      a(0, "over", 0.6);
      a(60, "grind", 0.5);
      a(330, "hit", 0.9);
    },
    draw(t) {
      const p = clamp((t + 60) / 1260),
        s = 1.05 + 0.07 * p,
        f = PT.pass.f,
        [dx, dy] = hold("passbg", s, ...f, sum(rumble(t, 4), jolt(t, 16, 400)));
      pic("passbg", s, ...f, dx, dy);
      const g = (x, y) => {
          const [X, Y, m] = at("passbg", s, ...f, x / 1344, y / 756);
          return [X + dx, Y + dy, (m * H) / 756];
        },
        car = (k, L, q, h, localax, localay, r, [ox, oy, rx, ry]) => {
          const [x0, y0, z] = way(L, q),
            [x, y, m] = g(x0, y0),
            b = Math.sin(t * 0.07 + localax * 9) * 2.2;
          c.save();
          c.fillStyle = "rgba(14,20,42,.5)";
          for (const e of [1, 0.86]) {
            c.beginPath();
            c.ellipse(
              x + ox * z * m,
              y + oy * z * m,
              rx * z * m * e,
              ry * z * m * e,
              0,
              0,
              7,
            );
            c.fill();
          }
          c.restore();
          sprite(k, x, y + b, h * z * m, {
            ax: localax,
            ay: localay,
            r,
          });
          rear(k, x, y + b, h * z * m, localax, localay, r);
          return [x, y, z * m];
        };
      const [bx, by, bz] = car(
        "carB",
        OUT,
        eio(p),
        250,
        0.395,
        0.955,
        0.02 + 0.03 * p,
        [45, -34, 285, 36],
      );
      smoke(t + 800, bx + 20 * bz, by - 14 * bz, 1, 16, 0.95, 0.46);
      smoke(t + 300, bx + 300 * bz, by - 30 * bz, 1, 10, 0.8, 0.36);
      const [ax, ay, az] = car(
        "carA",
        GUT,
        p,
        284,
        0.3,
        0.965,
        -0.075,
        [120, -26, 165, 30],
      );
      chips(t + 500, ax, ay - 8 * az, 30, -1, 0.75 * az);
      chips(t + 900, ax - 88 * az, ay - 70 * az, 18, -1, 0.5 * az);
      speed(t, {
        n: 18,
        a: 0.3,
        ang: 0.3,
        v: 2,
        dir: 1,
      });
      say("溝に……", t, {
        at: 60,
        size: 92,
        x: PT.pass.s[0],
        y: PT.pass.s[1],
      });
      say("落としただとォ！？", t, {
        at: 330,
        size: 124,
        y: 232,
        col: "gold",
      });
    },
  };
  S.away = {
    tr: "soft",
    bgm: [
      null,
      {
        at: 0,
        fade: 0.24,
      },
    ],
    done: 1080,
    enter(a) {
      a(0, "away");
      a(240, "hit");
    },
    draw(t) {
      const s = push(t, 1.03, 1.115, 2200),
        f = PT.away.f,
        [dx, dy] = hold("away", s, ...f, [
          Math.sin(t * 0.0021) * 3,
          Math.sin(t * 0.0034) * 3,
        ]);
      pic("away", s, ...f, dx, dy);
      onCar("away", s, ...f, dx, dy, () => rearMel(403, 295, 0.19));
      lit(() =>
        PT.away.lamp.forEach(([u, v], i) => {
          const [x, y, m] = at("away", s, ...f, u, v);
          glow(
            x + dx,
            y + dy,
            70 * m * (1 + 0.08 * Math.sin(t * 0.006 + i)),
            "255,70,50",
            lerp(0.86, 0.28, eo(seg(t, 240, 980))),
          );
        }),
      );
      embers(t, 12, ["255,214,170", "255,190,200"], 0.5);
      say("なぜ そんなに 急ぐ！？", t, {
        at: 240,
        size: 112,
        y: 832,
      });
      nextTag(t, {
        x: 156,
        y: 38,
        size: 52,
      });
    },
  };

  /* ---- 6G\u3000オチ ---- */
  S.arrive = {
    tr: "flash",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.02,
        from: PT.chorus,
      },
    ],
    len: 1750,
    enter(a) {
      a(0, "dawn");
    },
    draw(t) {
      const s = push(t, 1.03, 1.13, 2200),
        f = PT.arrive.f;
      pic("arrive", s, ...f);
      const [x, y] = at("arrive", s, ...f, ...PT.arrive.bowl);
      steam(t + 900, x, y, 170, 330, 12, 0.24);
      embers(t, 18, ["255,226,160", "255,205,190"], 0.6);
      tate("みそ汁が\n冷めるから。", t + 60, {
        x: PT.arrive.x,
        y: 64,
        size: 116,
        lh: 1.42,
        step: 22,
        font: "round",
      });
    },
  };
  more({
    ...kit,
  });
}
