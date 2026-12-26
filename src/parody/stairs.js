import more from "./stairs-1.js";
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
    back,
    hs,
    grad,
    glow,
    lit,
    embers,
    burst,
    focus,
    pic,
    at,
    push,
    jolt,
    bake,
    put,
    tate,
    title,
    poly,
    nextTag,
  } = kit;
  // メルの奇妙な階段。段はどの場面でも「下へ」だけ動く。1G目はごくゆっくり、オチで本来の速さになる
  const INK = "#1d0f2b",
    PAPER = "#fffdf3",
    ACCENT = "#97164d";

  /* ---------- 段を下へ流す ---------- */
  // 一枚絵の段を、段の境目ごとの帯に分け、次の段の位置まで動かす。動き終わりが次の始まりと同じ絵になるので、つなぎ目が出ない
  // g は {y:[段の境目（上から）], l:[上端の左, 下端の左], r:[上端の右, 下端の右]}（どれも絵の中の割合）、q は進んだ段の数
  function flow(k, g, q) {
    const base = bake("flat " + k, W, H, () => pic(k, 1)),
      Y = g.y.map((v) => v * H),
      n = Y.length,
      top = Y[0],
      end = Y[n - 1],
      p = q - Math.floor(q),
      L = (y) => lerp(g.l[0], g.l[1], (y - top) / (end - top)) * W,
      R = (y) => lerp(g.r[0], g.r[1], (y - top) / (end - top)) * W,
      E = (i) =>
        i < 0
          ? Y[0] - (Y[1] - Y[0]) * 0.92
          : i < n
            ? Y[i]
            : Y[n - 1] + (Y[n - 1] - Y[n - 2]) * 1.12;
    const ct = (g.top ?? g.y[0]) * H;
    c.save();
    c.beginPath();
    c.moveTo(L(ct) - 7, ct);
    c.lineTo(R(ct) + 7, ct);
    const cb = (g.bottom ?? g.y[n - 1]) * H;
    c.lineTo(R(cb) + 7, cb);
    c.lineTo(L(cb) - 7, cb);
    c.closePath();
    c.clip();
    const a0 = c.globalAlpha;
    for (let i = -1; i < n - 1; i++) {
      const y0 = lerp(E(i), E(i + 1), p),
        y1 = lerp(E(i + 1), E(i + 2), p),
        dm = (y0 + y1) / 2;
      for (const [j, a] of [
        [Math.max(0, i), 1],
        [Math.min(n - 2, i + 1), p],
      ]) {
        if (a <= 0.01) continue;
        const s0 = Y[j],
          s1 = Y[j + 1],
          sm = (s0 + s1) / 2,
          sl = L(sm),
          sw = R(sm) - sl,
          dl = L(dm),
          dw = R(dm) - dl;
        c.globalAlpha = a0 * a;
        c.drawImage(
          base,
          sl - sw * 0.02,
          s0,
          sw * 1.04,
          s1 - s0,
          dl - dw * 0.02,
          y0,
          dw * 1.04,
          y1 - y0 + 0.7,
        );
      }
    }
    c.restore();
  }
  // pic と同じ寄り方の座標系で f を描く。中は 1600×900 の絵の座標。揺れても絵の端が見えないところで止める
  const edge = (s, fx, fy, dx, dy) => [
    clamp(clamp(W / 2 - fx * W * s, W - W * s, 0) + dx, W - W * s, 0),
    clamp(clamp(H / 2 - fy * H * s, H - H * s, 0) + dy, H - H * s, 0),
  ];
  function cam(s, fx, fy, dx, dy, f) {
    const [x, y] = edge(s, fx, fy, dx, dy);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    f();
    c.restore();
  }
  const shot = (k, s, fx, fy, dx = 0, dy = 0) => {
    const [x, y] = edge(s, fx, fy, dx, dy),
      [x0, y0] = edge(s, fx, fy, 0, 0);
    pic(k, s, fx, fy, x - x0, y - y0);
  };

  // 小さく写るナギの、銀の交差ピン。絵の中の (u,v) に上下2組
  const pins = (list, z = 5) =>
    list.forEach(([u, v]) => {
      const x = u * W,
        y = v * H;
      for (const [col, w] of [
        [INK, 3.6],
        ["#c3ccda", 1.7],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x - z, y - z * 0.45);
        c.lineTo(x + z, y + z * 0.5);
        c.moveTo(x - z, y + z * 0.5);
        c.lineTo(x + z, y - z * 0.45);
        c.stroke();
      }
    });

  /* ---------- 自作の字と図形 ---------- */
  // 「ゴ」。角を段々に刻んだ石の板として描く。100×100 の枠
  const GO = [
    [
      [4, 20],
      [70, 10],
      [71, 4],
      [90, 1],
      [95, 27],
      [88, 28],
      [91, 52],
      [84, 53],
      [86, 86],
      [90, 87],
      [91, 96],
      [0, 99],
      [3, 75],
      [57, 72],
      [55, 58],
      [59, 57],
      [57, 33],
      [8, 41],
    ],
    [
      [74, -22],
      [86, -27],
      [95, -7],
      [83, -3],
    ],
    [
      [94, -30],
      [106, -35],
      [114, -16],
      [103, -11],
    ],
  ];
  const go = (() => {
    const M = 70,
      Z = 2.6;
    return (key) =>
      bake("go " + key, (130 + M) * Z, (140 + M) * Z, (x) => {
        const F = key
          ? ["#ffe45a", "#ffa63d", "#ff6f9e"]
          : ["#c44dff", "#7a2be0", "#4a14a8"];
        x.scale(Z, Z);
        x.translate(M / 2, M / 2 + 34);
        x.lineJoin = "round";
        const path = (q) => {
          x.beginPath();
          q.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
          x.closePath();
        };
        for (const [col, w] of [
          [INK, 17],
          [key ? "#fffdf3" : "#ffe45a", 9],
        ])
          for (const q of GO) {
            path(q);
            x.strokeStyle = col;
            x.lineWidth = w;
            x.stroke();
          }
        for (const q of GO) {
          path(q);
          x.fillStyle = grad(x, -34, 100, F);
          x.fill();
          x.save();
          x.clip();
          x.strokeStyle = key ? "rgba(140,30,90,.55)" : "rgba(29,8,60,.6)";
          x.lineWidth = 1.7;
          for (let i = 0; i < 34; i++) {
            const a = i * 5.4 - 30;
            x.beginPath();
            x.moveTo(a + 34, -40);
            x.lineTo(a - 10 + hs(i) * 9, 40 + hs(i + 9) * 66);
            x.stroke();
          }
          x.restore();
        }
      });
  })();
  // a：出てからのミリ秒。出たあとも石のように小刻みに震え続ける
  function rumbleWord(t, list, o = {}) {
    list.forEach(([x, y, z, r], i) => {
      const a = t - (o.at ?? 0) - i * (o.step ?? 90);
      if (a <= 0) return;
      const p = eo(seg(a, 0, 170)),
        f = Math.floor((t + i * 37) / 70),
        e = go(o.key || 0),
        k = (z / 100 / 2.6) * lerp(1.24, 1, p);
      c.save();
      c.globalAlpha = Math.min(1, p * 2) * (1 - seg(t, o.out ?? 1e9, 160));
      c.translate(
        x + (hs(f + i * 7) - 0.5) * z * 0.045,
        y +
          (hs(f * 3 + i) - 0.5) * z * 0.045 +
          Math.sin(t * 0.0016 + i) * z * 0.03,
      );
      c.rotate((r || 0) + (hs(f + i * 3) - 0.5) * 0.02);
      c.scale(k, k);
      c.drawImage(e, -e.width / 2, -e.height / 2);
      c.restore();
    });
  }
  // 縦書きの吹き出し。kind は soft（会話）・burst（叫び）・cold（館の主）
  function bub(s, t, o) {
    const p = seg(t, o.at ?? 0, 150),
      a = 1 - seg(t, o.out ?? 1e9, 140);
    if (p <= 0 || a <= 0) return;
    const { x, y, size = 80, lh = 1.34, kind = "soft" } = o,
      L = s.split("\n"),
      rows = Math.max(...L.map((l) => [...l].length)),
      w =
        ((L.length - 1) * size * lh + size * (kind === "burst" ? 2.9 : 2.3)) /
        2,
      h = (rows * size * 1.06 + size * (kind === "burst" ? 2.1 : 1.35)) / 2,
      z = lerp(0.82, 1, back(p)),
      n = kind === "burst" ? 22 : 64;
    c.save();
    c.globalAlpha = Math.min(1, p * 1.8) * a;
    c.translate(x, y);
    c.scale(z, z);
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2 - Math.PI / 2,
        C = Math.cos(an),
        Sn = Math.sin(an),
        e = kind === "burst" ? 1 : 0.5,
        q =
          kind === "burst"
            ? i % 2
              ? 0.93
              : 1.13 + hs(i + s.length) * 0.1
            : kind === "cold"
              ? 1 + 0.022 * Math.sin(an * 11 + t * 0.002)
              : 1,
        X = Math.sign(C) * Math.abs(C) ** e * w * q,
        Y = Math.sign(Sn) * Math.abs(Sn) ** e * h * q;
      if (i) c.lineTo(X, Y);
      else c.moveTo(X, Y);
    }
    c.closePath();
    c.lineJoin = "round";
    c.strokeStyle = INK;
    c.lineWidth = size * 0.17;
    c.stroke();
    c.strokeStyle = o.rim || (kind === "cold" ? "#b06cff" : "#ffd23d");
    c.lineWidth = size * 0.07;
    c.stroke();
    c.fillStyle = kind === "cold" ? "#f3e6ff" : PAPER;
    c.fill();
    c.restore();
    // 短い列ほど余白を振り分け、右上から左下に読み進める。語尾の列に強弱を付ける。
    const step = o.step ?? 0;
    let start = (o.at ?? 0) + 50;
    L.forEach((line, j) => {
      const chars = [...line].length,
        inset =
          (rows - chars) *
          (L.length > 1 ? lerp(0.04, 0.76, j / (L.length - 1)) : 0),
        accent = j === o.accent;
      tate(line, t, {
        x: x + ((L.length - 1) / 2 - j) * size * lh,
        y: y + (inset - rows / 2) * size * 1.06,
        size,
        at: start,
        out: o.out,
        step,
        font: o.font || (kind === "cold" ? "serif" : "round"),
        weight: 900,
        col: accent ? ACCENT : kind === "cold" ? "#2b0f52" : INK,
        edge: "none",
      });
      start += step * chars;
    });
  }
  // 「つづく」の矢印。左下へ下りていく階段の形
  const ARROW = 1210,
    SLIDE = 240; // arrow の風切り音と着地の間隔
  function tsuzuku(t, localat) {
    const a = t - localat;
    if (a <= 0) return;
    const p = eio(seg(a, 0, SLIDE)),
      bob = Math.sin(Math.max(0, a - SLIDE) * 0.0032),
      X = lerp(112, 39, p) + bob * 6,
      Y = 633 + bob * 3,
      opacity = seg(a, 0, 85);
    c.save();
    c.globalAlpha = opacity;
    c.translate(X, Y);
    c.scale(0.91, 0.91);
    const pts = [
      [0, 176],
      [104, 78],
      [104, 120],
      [222, 120],
      [222, 84],
      [340, 84],
      [340, 48],
      [470, 48],
      [470, 12],
      [560, 12],
      [532, 58],
      [560, 104],
      [470, 104],
      [470, 140],
      [340, 140],
      [340, 176],
      [222, 176],
      [222, 212],
      [104, 212],
      [104, 254],
    ];
    poly(
      pts.map(([x, y]) => [x + 9, y + 11]),
      {
        fill: "#b04a9c",
        edge: "#b04a9c",
        ew: 9,
        a: opacity,
      },
    );
    poly(pts, {
      fill: "#ffe45a",
      edge: INK,
      ew: 11,
      a: opacity,
    });
    poly(pts, {
      fill: "#ffe45a",
      edge: "#fffdf3",
      ew: 4,
      a: opacity,
    });
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = grad(c, 0, 254, ["#fff3a0", "#ffc93a", "#ff8fb0"]);
    c.fill();
    [
      ["つ", 163, 120],
      ["づ", 281, 84],
      ["く", 405, 48],
    ].forEach(([ch, x, y], i) =>
      title(ch, x, y, 90, {
        t: a - SLIDE - i * 74,
        mid: 1,
        font: "round",
        fill: INK,
        edges: [[PAPER, 0.16]],
        from: 1.24,
      }),
    );
    c.restore();
  }
  // 汗の粒。絵の中の (u,v) から下へ落ちる
  function sweat(k, s, fx, fy, t, list) {
    list.forEach(([u, v, len, z, T, o], i) => {
      const [x, y] = at(k, s, fx, fy, u, v);
      const p = ((t + o) / T) % 1,
        q = ei(clamp(p * 1.25)),
        Y = y + len * q,
        a = Math.sin(clamp(p * 1.05) * Math.PI) ** 0.5;
      c.save();
      c.globalAlpha = a;
      c.translate(x + Math.sin(q * 3 + i) * 5, Y);
      c.scale(z, z * (1 + q * 0.35));
      c.beginPath();
      c.moveTo(0, -20);
      c.bezierCurveTo(5, -8, 11, -1, 11, 7);
      c.arc(0, 7, 11, 0, Math.PI);
      c.bezierCurveTo(-11, -1, -5, -8, 0, -20);
      c.closePath();
      c.fillStyle = "#e8fbff";
      c.strokeStyle = INK;
      c.lineWidth = 3.4;
      c.stroke();
      c.fill();
      c.fillStyle = "#8fd3f2";
      c.beginPath();
      c.arc(3, 9, 5, 0, 7);
      c.fill();
      c.restore();
    });
  }
  const dust = (t, n = 20) =>
    embers(t, n, ["255,214,120", "255,150,210", "214,160,255"], 0.7);
  const lines = (t, a, o = {}) =>
    a > 0 &&
    focus(t, {
      r: 0.95,
      n: 90,
      col: "255,246,190",
      a,
      step: 110,
      ...o,
    });

  function drawHall(t, s) {
    const [x, y] = jolt(t, 12, 700);
    cam(s, 0.5, 0.3, x, y, () => {
      put(bake("flat hall", W, H, () => pic("hall", 1)));
      flow("hall", PT.hall, t * 0.00016);
      pins(PT.hall.pin);
    });
    lit(() =>
      glow(
        W / 2,
        H * 0.27,
        560,
        "255,214,130",
        0.2 + 0.05 * Math.sin(t * 0.0021),
      ),
    );
    dust(t);
    lines(t, 0.5 * (1 - seg(t, 300, 500)));
    rumbleWord(
      t,
      [
        [122, 134, 106, -0.12],
        [279, 266, 115, -0.05],
        [118, 414, 122, 0.05],
        [288, 565, 132, -0.05],
        [143, 731, 144, 0.04],
      ],
      {
        at: 60,
        step: 80,
      },
    );
  }

  /* ---------- 1G目：ナギの登場 ---------- */
  S.hall = {
    tr: "flash",
    bgm: ["theme", { at: 0, fade: 0.05 }],
    enter(a) {
      a(0, "rumble");
    },
    draw(t) {
      drawHall(t, push(t, 1.02, 1.1, 4200));
      nextTag(t);
    },
  };

  /* ---------- 2G目：ナギの命令 ---------- */
  S.order = {
    tr: "soft",
    len: 2450,
    enter(a) {
      a(400, "word");
      a(1330, "word");
    },
    draw(t) {
      drawHall(t + 4200, push(t, 1.12, 1.2, 2450));
      bub("仲間に\n入りたければ", t, {
        x: 1290,
        y: 345,
        size: 78,
        at: 350,
        out: 1150,
        kind: "cold",
      });
      bub("階段を\n二段\nおりろ。", t, {
        x: 1290,
        y: 307,
        size: 90,
        at: 1290,
        kind: "cold",
        accent: 1,
      });
    },
  };
  S.foot = {
    tr: "whipU",
    done: 1250,
    enter(a) {
      a(150, "step");
      a(670, "word", 0.7);
    },
    draw(t) {
      const s = push(t, 1.07, 1.16, 3600),
        [x, y] = jolt(t - 170, 26, 520),
        q = 1 - Math.exp(-t / 5200);
      shot("foot", s, 0.5, 0.5, x - q * 26, y + q * 16);
      lines(t, 0.36 * (1 - seg(t, 520, 520)), {
        y: H * 0.6,
        r: 0.8,
      });
      burst(
        t - 170,
        W * PT.foot.u,
        H * PT.foot.v,
        900,
        ["255,220,150", "255,170,220", "230,190,255"],
        34,
        560,
        30,
      );
      dust(t, 16);
      rumbleWord(t, PT.foot.go, {
        at: 620,
        step: 90,
      });
      nextTag(t);
    },
  };

  /* ---------- 3G目：いつのまにか下の段 ---------- */
  S.down = {
    tr: "slice",
    len: 1500,
    white: [[450, 0.5]],
    enter(a) {
      a(0, "slip");
      a(620, "word", 0.8);
    },
    draw(t) {
      const s = push(t, 1.06, 1.09, 3200),
        [x, y] = jolt(t - 450, 20, 520);
      shot("down", s, PT.down.fx, PT.down.fy, x, y);
      dust(t, 18);
      lines(t - 450, t > 450 ? 0.3 * (1 - seg(t, 800, 500)) : 0, {
        x: PT.down.mx * W,
        y: PT.down.my * H,
        r: 0.5,
      });
      bub("ほう……\nおりたな。", t, {
        x: PT.down.bx,
        y: PT.down.by,
        size: 84,
        at: 560,
        kind: "cold",
      });
    },
  };
  more({
    ...kit,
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
  });
}
