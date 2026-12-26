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
    eio,
    hs,
    glow,
    lit,
    wash,
    burst,
    speed,
    pic,
    push,
    jolt,
    sprite,
    bake,
    put,
    sub,
    title,
    nextTag,
    INK,
    PAPER,
    flow,
    edge,
    cam,
    shot,
    pins,
    bub,
    ARROW,
    SLIDE,
    tsuzuku,
    sweat,
    dust,
    lines,
  } = kit;
  S.close = {
    tr: "zoom",
    done: 2350,
    enter(a) {
      a(0, "shock");
      a(930, "word", 1.2);
      a(1580, "pulse");
    },
    draw(t) {
      const s = push(t, 1.2, 1.32, 5200),
        [x, y] = jolt(t, 18, 520),
        q = Math.sin(t * 0.031) * 1.6;
      shot("close", s, 0.5, 0.2, x + q, y);
      lines(t, 0.5 * (1 - seg(t, 420, 600)), {
        x: W * 0.66,
        r: 0.9,
      });
      sweat("close", s, 0.5, 0.2, t, PT.close.sweat);
      bub("あ……", t, {
        x: 470,
        y: 220,
        size: 84,
        at: 120,
        out: 720,
      });
      bub("ありのまま\n今 起こったことを\n話すぜ！", t, {
        x: 300,
        y: 450,
        size: 75,
        at: 880,
        step: 32,
        accent: 2,
      });
      nextTag(t);
    },
  };

  /* ---------- 3G目：上ったはずが一階 ---------- */
  S.climb = {
    tr: "whipD",
    len: 1950,
    enter(a) {
      a(80, "step", 0.9);
      a(620, "step");
      a(1160, "step", 1.1);
    },
    draw(t) {
      const s = push(t, 1.035, 1.057, 3600),
        k = [80, 620, 1160].reduce((v, b) => (t >= b ? b : v), -999),
        [x, y] = jolt(t - k, 16, 320),
        q = 1 - Math.exp(-t / 4200);
      shot("climb", s, 0.5, 0.522, x - q * 30, y + q * 18);
      speed(t, {
        dir: -1,
        n: 20,
        col: "255,240,170",
        a: 0.2 * (1 - seg(t, 1300, 500)),
        ang: -0.6,
      });
      dust(t, 18);
      bub("あたしは 階段を\n上ったと 思ったら", t, {
        x: PT.climb.bx,
        y: PT.climb.by,
        size: 74,
        at: 160,
        step: 26,
      });
    },
  };
  S.floor = {
    tr: "slice",
    done: 2050,
    enter(a) {
      a(0, "slip");
      a(890, "word");
      a(1280, "pulse", 0.8);
    },
    draw(t) {
      const s = push(t, 1.005, 1.024, 4600),
        [x, y] = jolt(t - 450, 22, 560);
      shot("floor", s, 0.3, 0.511, x, y);
      dust(t, 18);
      lines(t - 450, t > 450 ? 0.3 * (1 - seg(t, 820, 500)) : 0, {
        x: W * 0.36,
        r: 0.62,
      });
      bub("いつのまにか\n一階に いた。", t, {
        x: PT.floor.bx,
        y: PT.floor.by,
        size: 85,
        at: 620,
        step: 34,
        accent: 1,
      });
      nextTag(t);
    },
  };

  /* ---------- 4G目：階段の迷路 ---------- */
  // 段は動かさない。鼓動に合わせて少しずつ寄りながら、視線を左右にゆっくり迷わせる。
  S.shift = {
    tr: "soft",
    len: 1950,
    enter(a) {
      a(0, "pulse");
      a(180, "word", 0.8);
      a(1000, "pulse", 0.8);
      a(0, "motor", 0.55);
    },
    draw(t) {
      // 回転すると前の絵が透けたり補間の色が揺れたりする。つま先が切れない範囲で画面ごと動かす。
      const s =
          push(t, 1.02, 1.025, 3500) +
          0.004 * eo(seg(t, 200, 150)) +
          0.005 * eo(seg(t, 1200, 160)),
        g = PT.shift;
      shot(
        "shift",
        s,
        g.fx,
        g.fy,
        14 * Math.sin(t * 0.0038),
        -3 * (1 + Math.sin(t * 0.0031)),
      );
      dust(t, 12);
      bub("な……\n何を 言って\nいるのか", t, {
        x: g.bx,
        y: g.by,
        size: 82,
        at: 180,
        step: 30,
      });
    },
  };
  S.puzzled = {
    tr: "whip",
    done: 1750,
    enter(a) {
      a(0, "pulse");
      a(260, "word");
      a(0, "motor", 0.5);
      a(1070, "pulse", 0.8);
    },
    draw(t) {
      const s = push(t, 1.03, 1.14, 4600),
        q = Math.sin(t * 0.029) * 1.5;
      shot("puzzled", s, 0.34, 0.45, q, 0);
      dust(t, 14);
      sweat("puzzled", s, 0.34, 0.45, t, PT.puzzled.sweat);
      bub("わからねーと\n思うが……", t, {
        x: PT.puzzled.bx,
        y: PT.puzzled.by,
        size: 90,
        at: 200,
        step: 38,
      });
      nextTag(t);
    },
  };

  /* ---------- 5G目：曲が止まる ---------- */
  // 2つめの言葉へ視線を運ぶ間、寄りを戻さず右から左の吹き出しに場所を空ける
  const SWEEP = 1180;
  S.deny = {
    tr: "flash",
    len: 2240,
    enter(a) {
      a(0, "shock", 0.85);
      a(150, "word");
      a(SWEEP, "word", 1.2);
    },
    draw(t) {
      const g = PT.deny,
        p = eio(seg(t, SWEEP - 195, 195)),
        q = Math.sin(t * 0.043) * 2.4,
        [x, y] = jolt(t < SWEEP ? t : t - SWEEP, t < SWEEP ? 7 : 12, 480),
        [s, u, v] = g.s1.map((value, i) => lerp(value, g.s2[i], p));
      shot("deny", s * push(t, 1, 1.06, 5000), u, v, x + q, y);
      lines(
        t,
        0.22 *
          seg(t, 300, 200) *
          (1 - seg(t < SWEEP ? t : t - SWEEP, 500, 600)),
        {
          r: 1,
        },
      );
      bub("立ちくらみとか\n寝不足とか", t, {
        ...g.b1,
        size: 82,
        at: 100,
        step: 22,
        out: SWEEP - 215,
      });
      bub("そんな\nチャチな\nもんじゃあ……", t, {
        ...g.b2,
        size: 84,
        at: SWEEP - 50,
        step: 26,
        accent: 1,
      });
    },
  };

  // glint の低音、鼓動の二打と同時に瞳へ寄る。次のレバーまでは余韻だけを残す。
  const GLINT = 200,
    PULSE = 800;
  S.eyes = {
    tr: "soft",
    bgm: [
      null,
      {
        at: 495,
        fade: 0.24,
      },
    ],
    done: PULSE + 420,
    hold: 3200,
    white: [[GLINT, 0.42]],
    enter(a) {
      a(0, "glint");
      a(520, "word", 1.2);
      a(PULSE, "pulse", 0.88);
    },
    draw(t) {
      const beat = t - PULSE,
        s =
          push(t, 1.02, 1.08, 4200) +
          0.027 * eo(seg(beat, 0, 140)) +
          0.043 * eo(seg(beat, 200, 160)),
        [x, y] = jolt(t - GLINT, 14, 480);
      shot("eyes", s, 0.5, 0.45, x, y);
      const g =
        eo(seg(t, GLINT - 35, 100)) * (1 - 0.54 * seg(t, GLINT + 140, 310)) +
        0.26 * (seg(beat, 0, 32) - seg(beat, 32, 155)) +
        0.47 * (seg(beat, 200, 32) - seg(beat, 232, 185));
      const [left, top] = edge(s, 0.5, 0.45, x, y);
      lit(() => {
        for (const [u, v] of PT.eyes.e) {
          const X = left + u * W * s,
            Y = top + v * H * s;
          glow(X, Y, 260 * g, "214,120,255", 0.42);
          glow(X, Y, 120 * g, "255,150,235", 0.3);
          glow(X - 20 * s, Y - 14 * s, 40 * g, "255,255,255", 0.72);
        }
      });
      dust(t, 22);
      sub("教えて やろう……", t, {
        at: 470,
        size: 99,
        x: 757,
        y: 803,
        col: "#fff3a8",
        edge: "rgba(43,15,82,.96)",
      });
      nextTag(t);
    },
  };

  /* ---------- 6G目：正体 ---------- */
  // 正体を告げる三打の最後で揺らし、400msごとの駆動音に合わせてちょうど一段ずつ送る。
  const REVEAL = 150,
    CLUNK = 400;
  S.esc = {
    tr: "flash",
    bgm: [
      "mall",
      {
        at: 0,
        fade: 0.05,
      },
    ],
    len: 1950,
    enter(a) {
      a(0, "reveal", 0.6);
      a(S.esc.len - 4 * CLUNK, "motor", 0.7);
    },
    draw(t) {
      const s = push(t, 1.03, 1.12, 3600),
        [x, y] = jolt(t - REVEAL, 26, 560);
      cam(s, 0.5, 0.3, x, y, () => {
        put(bake("flat esc", W, H, () => pic("esc", 1)));
        flow("esc", PT.esc, (t - S.esc.len) / CLUNK);
        pins(PT.esc.pin);
      });
      lines(t, 0.4 * (1 - seg(t, 500, 600)), {
        y: H * 0.3,
        r: 0.85,
      });
      burst(
        t - REVEAL,
        W / 2,
        H * 0.3,
        1100,
        ["255,236,140", "255,170,220", "210,170,255"],
        56,
        1000,
        26,
      );
      // 長音にも濃い縁を残す。三段の字面は途中の拡大時にも互いに重ならない。
      const call = {
        t,
        mid: 1,
        fill: PAPER,
        edges: [
          [INK, 0.28],
          ["#b21961", 0.14],
        ],
        from: 1.16,
        gap: 0.12,
      };
      title("下りの", 214, 516, 92, call);
      title("エスカレーター", W / 2, 628, 144, {
        t,
        at: REVEAL,
        step: 24,
        mid: 1,
        font: "round",
        fill: ["#fffadd", "#ffe053", "#ff9f1b"],
        edges: [
          [INK, 0.3],
          [PAPER, 0.22],
          ["#4e143c", 0.125],
        ],
        from: 1.13,
        gap: 0.17,
      });
      title("だッ！！", 1330, 789, 85, {
        ...call,
        at: 385,
      });
    },
  };

  // 段とメルは画面の中で止まり、館の壁のほうが右上へ流れ続ける（一緒に下りながら見ている）
  function shaft(t) {
    const [u0, u1] = PT.wall.x,
      [v0, v1] = PT.wall.y,
      h = 1120,
      B = 96,
      z = h / ((v1 - v0) * H),
      w = (u1 - u0) * W * z,
      tile = bake("shaft", w, h + B, (x) => {
        const e = bake("flat wall", W, H, () => pic("wall", 1));
        x.drawImage(
          e,
          u0 * W,
          v0 * H,
          (u1 - u0) * W,
          (v1 - v0) * H,
          0,
          0,
          w,
          h,
        );
        const g = x.createLinearGradient(0, h, 0, h + B);
        [
          [0, "#ffd8f2"],
          [0.16, "#c58bff"],
          [0.6, "#8c4fe0"],
          [1, "#6a30bd"],
        ].forEach((q) => g.addColorStop(...q));
        x.fillStyle = g;
        x.fillRect(0, h, w, B);
        x.fillStyle = INK;
        x.fillRect(0, h - 4, w, 8);
        x.fillRect(0, h + B - 8, w, 8);
        x.strokeStyle = "rgba(29,15,43,.5)";
        x.lineWidth = 3;
        for (let i = 0; i < w / 16; i++) {
          x.beginPath();
          x.moveTo(i * 16, h + 22);
          x.lineTo(i * 16 - 12, h + 34 + hs(i) * 42);
          x.stroke();
        }
      }),
      v = t * 0.21,
      X = (v * PT.ride.dx) % w,
      Y = (v * PT.ride.dy) % (h + B);
    for (let y = -Y; y < H; y += h + B)
      for (let x = X - w; x < W; x += w)
        c.drawImage(tile, x, y, w + 1, h + B + 1);
    wash("#fff0fb", 0.2);
  }
  S.ride = {
    tr: "zoom",
    keep: 0.16,
    done: ARROW + SLIDE + 2 * 74 + 170,
    hold: 5200,
    enter(a) {
      a(0, "motor", 1.1);
      a(210, "word", 1.2);
      a(ARROW, "arrow");
    },
    draw(t) {
      shaft(t);
      speed(t, {
        dir: 1,
        n: 16,
        col: "255,244,190",
        a: 0.2,
        ang: -PT.ride.ang,
        v: 0.8,
      });
      // 待機を続けてもブーツの下に踏み板が残る範囲まで寄る。
      const z =
          lerp(1, 1.046, eo(seg(t, 0, 5200))) +
          0.01 * (1 - Math.exp(-t / 16000)),
        r =
          Math.sin(t * 0.021) * 1.3 +
          (Math.floor(t / CLUNK) % 2 ? 1 : -1) *
            2 *
            Math.exp(-(t % CLUNK) / 60);
      c.save();
      c.translate(W * PT.ride.fx, H * PT.ride.fy);
      c.scale(z, z);
      c.translate(-W * PT.ride.fx, -H * PT.ride.fy);
      sprite("ride", PT.ride.x, PT.ride.y + r, PT.ride.h, {
        ax: PT.ride.ax,
        ay: PT.ride.ay,
      });
      c.restore();
      dust(t, 18);
      bub("もっと\n恥ずかしい\n片鱗を\n味わったぜ……", t, {
        x: PT.ride.bx,
        y: PT.ride.by,
        size: 68,
        at: 160,
        step: 27,
        accent: 1,
      });
      tsuzuku(t, ARROW);
    },
  };
}
