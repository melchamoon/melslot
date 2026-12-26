import more from "./shinken-4.js";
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
    eo5,
    ei,
    hs,
    grad,
    glow,
    lit,
    embers,
    aura,
    focus,
    pic,
    at,
    jolt,
    bake,
    put,
    title,
    nextTag,
    aids,
    swing,
    shaken,
    BLUE,
    say,
    smack,
    impact,
    slam,
    streak,
    rays,
    FOIL,
    share,
    shards,
    SUGAR,
  } = kit;

  // 鉄仮面の亀裂。座標は m-mask の中の割合。p を0〜1で動かすと、額から口元へ走る
  const CRACK = [
    [
      0,
      9,
      [
        [0.503, -0.02],
        [0.49, 0.07],
        [0.509, 0.13],
        [0.494, 0.22],
        [0.506, 0.3],
        [0.489, 0.39],
        [0.508, 0.47],
        [0.494, 0.57],
        [0.509, 0.67],
        [0.492, 0.78],
        [0.505, 0.89],
        [0.497, 1.02],
      ],
    ],
    [
      0.12,
      6,
      [
        [0.494, 0.22],
        [0.462, 0.2],
        [0.44, 0.235],
        [0.405, 0.21],
        [0.38, 0.238],
        [0.345, 0.225],
      ],
    ],
    [
      0.18,
      6,
      [
        [0.506, 0.3],
        [0.538, 0.262],
        [0.556, 0.285],
        [0.592, 0.24],
        [0.62, 0.255],
        [0.655, 0.21],
      ],
    ],
    [
      0.36,
      5,
      [
        [0.508, 0.47],
        [0.536, 0.5],
        [0.548, 0.545],
        [0.578, 0.56],
      ],
    ],
    [
      0.42,
      5,
      [
        [0.494, 0.57],
        [0.468, 0.585],
        [0.452, 0.635],
        [0.42, 0.645],
        [0.404, 0.69],
      ],
    ],
    [
      0.52,
      5,
      [
        [0.509, 0.67],
        [0.54, 0.7],
        [0.55, 0.755],
        [0.582, 0.78],
        [0.59, 0.83],
      ],
    ],
  ];
  function crack(k, s, fx, fy, p, dx = 0, dy = 0, hot = 0) {
    if (p <= 0) return;
    for (const [from, w0, P] of CRACK) {
      const g = clamp((p - from) / (1 - from)) * (P.length - 1);
      if (g <= 0) continue;
      const Q = P.map(([u, v]) => at(k, s, fx, fy, u, v)),
        z = Q[0][2],
        L = [];
      for (let i = 0; i <= Math.ceil(g); i++) {
        const j = Math.min(i, g),
          a = Math.floor(j),
          f = j - a,
          [x0, y0] = Q[a],
          [x1, y1] = Q[Math.min(a + 1, Q.length - 1)],
          last = P === CRACK[0][2] ? 0.75 : 0;
        L.push([
          lerp(x0, x1, f) + dx,
          lerp(y0, y1, f) + dy,
          w0 * z * lerp(1, last, j / (P.length - 1)) * (i % 2 ? 1.25 : 0.85),
        ]);
      }
      const n = L.length - 1;
      L[n][2] *= g >= P.length - 1 && P === CRACK[0][2] ? 1 : 0.15;
      const shape = (m, ox) => {
        c.beginPath();
        L.forEach(([x, y, w], i) => {
          const [ax, ay] = L[Math.max(0, i - 1)],
            [bx, by] = L[Math.min(n, i + 1)],
            d = Math.hypot(bx - ax, by - ay) || 1;
          L[i].n = [(-(by - ay) / d) * w * m, ((bx - ax) / d) * w * m];
          c.lineTo(x + L[i].n[0] + ox, y + L[i].n[1] + ox);
        });
        for (let i = n; i >= 0; i--)
          c.lineTo(L[i][0] - L[i].n[0] + ox, L[i][1] - L[i].n[1] + ox);
        c.closePath();
        c.fill();
      };
      c.fillStyle = "rgba(255,232,176,.92)";
      shape(1.45, 2.5 * z);
      c.fillStyle = "#0d0706";
      shape(1, 0);
      if (hot > 0)
        lit(() =>
          L.forEach(([x, y]) => glow(x, y, 70 * z, "255,200,120", 0.55 * hot)),
        );
    }
  }
  S.sugar = {
    tr: "soft",
    white: [[SUGAR, 0.48]],
    len: 1000,
    enter(a) {
      a(SUGAR, "sugar");
    },
    draw(t) {
      const m = PT.sugar,
        u = t - SUGAR,
        s = slam(u, m.z, 1.68),
        [x, y] = jolt(u, 25, 360),
        [dx, dy] = shaken("m-mask", s, m.x, m.y, x, y, swing(u, 25, 360));
      streak(u, "m-mask", s, m.x, m.y, dx, dy);
      if (u >= 0)
        crack(
          "m-mask",
          s,
          m.x,
          m.y,
          0.25 + 0.75 * eo(seg(u, 0, 420)),
          dx,
          dy,
          1 - seg(u, 0, 420),
        );
      // コマ送りを80ミリ秒にすると、寄りの動きと重なって点滅の検査で不合格になる
      rays(u, W / 2, H * 0.5, {
        r: 0.72,
        n: 104,
        wide: 2.1,
        a: 0.78,
        step: 120,
      });
      impact(u, W / 2 + dx, H * 0.3 + dy, 1.2, false);
      shards(u, W / 2, H * 0.32, 16, {
        size: 18,
        v: 1.1,
        eyeLine: H * 0.48,
      });
      embers(t, 22);
      smack("ズガァン！！", m, u, S.sugar.len - t, "red", -0.055);
      share("砂糖", t, u, S.sugar.len);
    },
  };
  // 音も曲も止め、拳と顔へ寄りきる。集中線を止めて闘気の粒を残し、次のレバーを待つ
  S.windup = {
    tr: "soft",
    bgm: [
      null,
      {
        fade: 0.05,
      },
    ],
    keep: 0.08,
    done: 1100,
    hold: 2600,
    draw(t) {
      const m = PT.windup,
        s =
          lerp(1.05, 1.38, eo(seg(t, 80, 800))) +
          0.08 * (1 - Math.exp(-Math.max(0, t - 500) / 5000)),
        [X, Y] = at("n-windup", s, 0.36, 0.38, m.x, m.y),
        p = seg(t, 200, 900);
      pic("n-windup", s, 0.36, 0.38);
      aura(t, X, Y + 90, 240, 250, BLUE, 34, 0.2 * p, 1.2);
      lit(() =>
        glow(X, Y, 330 + 24 * Math.sin(t * 0.006), "90,160,255", 0.22 * p),
      );
      embers(t, 60, ["120,190,255", "200,230,255", "90,150,255"]);
      rays(Math.min(t - 80, 800), W * 0.48, H * 0.5, {
        r: 0.76,
        a: 0.57 - 0.3 * p,
        d: 800,
        col: "214,234,255",
        step: 140,
        wide: 1.7,
      });
      say("そしてこれは……", t, {
        at: 220,
        size: 99,
        cool: true,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* 10 四発目と決着 */
  S.finalPunch = {
    tr: "zoom",
    keep: 0.03,
    bgm: [
      "win",
      {
        fade: 0.02,
      },
    ],
    white: [[0, 0.5]],
    len: 900,
    enter(a) {
      a(0, "lunge");
    },
    draw(t) {
      const s =
          lerp(1.06, 1.16, eo5(seg(t, 0, 420))) + 0.1 * ei(seg(t, 420, 480)),
        k = 4 + 8 * seg(t, 300, 600);
      shaken(
        "n-fist",
        s,
        0.46,
        0.42,
        Math.sin(t * 0.14) * k,
        Math.cos(t * 0.17) * k * 0.6,
        k,
      );
      focus(t, {
        x: W * 0.52,
        y: H * 0.45,
        r: 0.86,
        n: 60,
        a: 0.34,
        step: 80,
      });
      aura(t, 480, 560, 620, 420, BLUE, 44, 0.34, 1.9);
      // 「私の分」を三発の材料名と同じ金にする。拳が飛び出す間も文字列は揺らさない。
      const yell = {
        t: t - 78,
        font: "round",
        d: 125,
        step: 22,
        from: 1.12,
        gap: 0.09,
        skew: 0.1,
        fill: FOIL,
        edges: [
          ["#180609", 0.28],
          ["#a60811", 0.18],
          ["#52080c", 0.065],
        ],
        drop: ["#14030b", 2, 9],
      };
      title("私の分", 705, 622, 196, {
        ...yell,
        right: 1,
      });
      title("だぁぁぁぁ！！", 763, 670, 144, {
        ...yell,
        at: 66,
        fill: ["#fffef6", "#fff8df", "#ffd76f"],
      });
    },
  };
  S.split = {
    tr: "zoom",
    white: [[0, 0.7]],
    len: 750,
    enter(a) {
      a(0, "final");
    },
    draw(t) {
      const s = lerp(1.085, 1.17, eo(seg(t, 0, 1600))),
        [x, y] = jolt(t, 34, 700),
        [dx, dy] = shaken("m-split", s, 0.5, 0.4, x, y, swing(t, 34, 700));
      aids("m-split", s, 0.5, 0.4, dx, dy);
      embers(t, 26, ["255,214,120", "200,220,255"]);
      impact(t, W / 2, H * 0.4, 1.3);
      shards(t + 60, W / 2, H * 0.36, 34, {
        size: 30,
        v: 1.25,
        gap: 330,
      });
    },
  };
  const DROP = 270; // 膝が床に着く時刻
  S.kneel = {
    tr: "whipD",
    keep: 1.1,
    len: 950,
    enter(a) {
      a(DROP, "knee");
    },
    draw(t) {
      const m = PT.kneel,
        s = lerp(1.05, 1.12, eo(seg(t, DROP, 1600))),
        y =
          t < DROP ? 0 : Math.sin((t - DROP) * 0.07) * swing(t - DROP, 16, 380),
        [dx, dy] = shaken("m-kneel", s, 0.5, 0.55, 0, y, 0, 16),
        [X, Y] = at("m-kneel", s, 0.5, 0.55, m.x, m.y);
      aids("m-kneel", s, 0.5, 0.55, dx, dy);
      // 膝の着いた所から砂ぼこりが低く広がる
      if (t > DROP) {
        const p = seg(t, DROP, 900);
        for (let i = 0; i < 26; i++) {
          const d = (hs(i) - 0.5) * 2,
            a = 0.2 * (1 - p) * Math.min(1, (t - DROP) / 60 + 0.2);
          c.save();
          c.translate(
            X + dx + d * (150 + 420 * eo(p)),
            Y + dy + 34 - hs(i + 9) * 46 * eo(p),
          );
          c.scale(1, 0.42);
          glow(0, 0, 90 + 110 * p, "236,206,170", a);
          c.restore();
        }
      }
      shards(t + 330, W / 2, H * 0.1, 22, {
        size: 20,
        v: 0.75,
        floor: H * 0.87,
        up: 0.1,
        seed: 300,
        gap: 200,
      });
      embers(t, 30);
    },
  };
  // 「勝利」の打ち込み。本体の「上位ライブRUSH確定」（src/titles/scenes/fixed.ts）と同じく、2打で一字ずつ叩きつける
  const BLOW1 = 480,
    // 「勝」が着く時刻
    BLOW2 = 720,
    // 「利」が着く時刻。sfx/make.py の GAP（0.24秒）と合わせる
    RAIN = [
      "255,77,107",
      "255,158,38",
      "255,224,64",
      "89,217,107",
      "64,173,255",
      "184,115,255",
    ];
  // 字の中の白場を残せる太い明朝で、地金、面取り、虹色の字面を一度だけ焼く。
  function plate(s, size) {
    const width = Math.ceil(size * (s.length * 1.11 + 0.69));
    return bake("題字" + s + size, width, size * 1.6, (g) => {
      const alloy = grad(g, -size * 0.57, size * 0.55, [
        "#fffce9",
        "#8593ac",
        "#f4fbff",
        "#4e5365",
        "#fff6db",
        "#ac8442",
      ]);
      const opts = {
        mid: 1,
        gap: 0.12,
        font: "serif",
        weight: 900,
        skew: 0.12,
      };
      const draw = (dy, edges, fill) =>
        title(s, width / 2, size * (0.3 + dy), size, {
          ...opts,
          edges,
          fill,
        });
      draw(
        0.066,
        [
          ["#200d1a", 0.292],
          ["#653120", 0.233],
        ],
        "#2a1524",
      );
      draw(
        0,
        [
          ["#1a0c19", 0.278],
          [alloy, 0.203],
          ["#170c25", 0.124],
          ["#571543", 0.052],
        ],
        "#471459",
      );
      // 縦画の足元に色の濃い段を出す。内側の細い横画は縁で埋めない。
      draw(
        0.003,
        [["#29091a", 0.026]],
        ["#fbeacd", "#e0832a", "#62134d", "#3d185b", "#2d0b38"],
      );
      draw(
        -0.015,
        [["#fff7d6", 0.014]],
        [
          "#ffccc2",
          "#ff204b",
          "#ff6d0b",
          "#ffcc24",
          "#fff89b",
          "#fffde1",
          "#73f959",
          "#19f0c3",
          "#1ab6ff",
          "#4362fb",
          "#9d3dff",
          "#ff63e6",
        ],
      );
    });
  }
  function highlight(s, size) {
    const e = plate(s, size);
    return bake("反射" + s + size, e.width, e.height, (g) => {
      g.drawImage(e, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#fff";
      g.fillRect(0, 0, e.width, e.height);
    });
  }
  // 一字ずつ、手前から0.16秒で着地。「利」は「勝」に重ならないよう右下から入る。
  function hammer(s, size, u, x, y) {
    if (u < -160) return;
    const second = s === "利",
      p = seg(u, -160, 160),
      flight = 1 - p ** 3,
      bounce = u <= 0 ? 0 : 0.07 * Math.exp(-u * 0.012) * Math.sin(u * 0.04),
      e = plate(s, size),
      w = e.width * (1 + bounce + flight * (second ? 0.21 : 0.14)),
      h = e.height * (1 + bounce + flight * (second ? 0.17 : 0.62)),
      X = x + flight * (second ? 44 : 24),
      Y = y + (second ? 24 : -32) * flight,
      lay = (m) => put(m, X - w / 2, Y - h / 2, w, h);
    c.save();
    c.globalAlpha = eo(p);
    lay(e);
    if (u >= 0 && u < 200) {
      c.globalAlpha = 0.75 * (1 - u / 200) ** 2;
      lay(highlight(s, size));
    }
    c.restore();
  }
  // 打ち込んだ所から走る七色のひび
  function cracks(u, x, y, seed, n = 11) {
    if (u <= 0 || u > 600) return;
    c.save();
    c.lineCap = "round";
    c.globalAlpha = 1 - seg(u, 300, 300);
    for (let i = 0; i < n; i++) {
      const an = ((i + 0.6 * hs(seed + i)) / n) * 6.283,
        far =
          Math.min(
            420 + 460 * hs(seed + i + 40),
            442 / Math.max(0.1, Math.cos(an)),
          ) * eo(seg(u, 0, 90)),
        P = Array.from(
          {
            length: 8,
          },
          (_, k) => {
            const j = k ? 46 : 0;
            return [
              x +
                (Math.cos(an) * far * k) / 7 +
                (hs(seed + i * 9 + k) - 0.5) * j,
              y +
                ((Math.sin(an) * far * k) / 7) * 0.5 +
                (hs(seed + i * 9 + k + 200) - 0.5) * j,
            ];
          },
        );
      for (const [w, col] of [
        [20, "rgb(" + RAIN[i % 6] + ")"],
        [8, "#fff"],
      ]) {
        c.strokeStyle = col;
        for (let k = 0; k < 7; k++) {
          c.lineWidth = w * (1 - k / 7.5);
          c.beginPath();
          c.moveTo(...P[k]);
          c.lineTo(...P[k + 1]);
          c.stroke();
        }
      }
    }
    c.restore();
  }
  // 打ち込んだ所から広がる七色の輪と、飛び散る火花。字を隠さないよう字より先に描き、顔に届かないよう縦を低くする
  function shockwave(u, x, y, z = 1) {
    if (u < 0 || u > 620) return;
    const p = seg(u, 0, 460);
    c.save();
    [0, 2, 3, 4].forEach((k, i) => {
      c.strokeStyle = "rgb(" + RAIN[k] + ")";
      c.beginPath();
      c.ellipse(
        x,
        y,
        (170 + (900 - i * 110) * eo(p)) * z,
        (80 + (310 - i * 40) * eo(p)) * z,
        0,
        0,
        7,
      );
      for (const [w, a] of [
        [64, 0.2],
        [30, 0.3],
        [9, 0.5],
      ]) {
        c.globalAlpha = a * (1 - p) ** 1.2;
        c.lineWidth = w * (1 - 0.6 * p);
        c.stroke();
      }
    });
    c.lineCap = "round";
    for (let i = 0; i < 46; i++) {
      const an = hs(i + 500) * 6.283,
        v = 0.35 + 0.65 * hs(i + 560),
        far = (q) => (120 + 820 * v * eo(clamp(q / 560))) * z,
        life = 1 - seg(u, 180, 440 * v),
        [X, Y] = [Math.cos(an), Math.sin(an) * 0.46];
      if (life <= 0) continue;
      c.globalAlpha = life;
      c.strokeStyle = i % 3 ? "rgb(" + RAIN[i % 6] + ")" : "#fff";
      c.lineWidth = (4 + 8 * hs(i + 620)) * z;
      c.beginPath();
      c.moveTo(x + X * far(u - 45), y + Y * far(u - 45) + (u / 620) ** 2 * 70);
      c.lineTo(x + X * far(u), y + Y * far(u) + (u / 620) ** 2 * 70);
      c.stroke();
    }
    c.restore();
  }
  more({
    ...kit,
    BLOW1,
    BLOW2,
    hammer,
    cracks,
    shockwave,
  });
}
