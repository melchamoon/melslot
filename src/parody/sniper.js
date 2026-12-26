import more from "./sniper-1.js";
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
    back,
    hs,
    font,
    glow,
    push,
    jolt,
    sprite,
    bake,
    put,
    title,
    nextTag,
  } = kit;
  // 劇画の紙面：生成りの紙に、太い枠のコマと縦書きの台詞を置く
  const A = 16 / 9,
    PAPER = "#f4eddd",
    INK = "#17151a";
  const rect = (x, y, w, h) => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const trace = (x, p) => {
    x.beginPath();
    p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
  };
  const paper = () =>
    put(
      bake("paper", W, H, (x) => {
        x.fillStyle = PAPER;
        x.fillRect(0, 0, W, H);
        for (let i = 0; i < 2600; i++) {
          x.fillStyle =
            hs(i + 0.5) > 0.5 ? "rgba(120,96,60,.10)" : "rgba(255,255,255,.35)";
          x.fillRect(
            hs(i) * W,
            hs(i + 0.3) * H,
            1 + hs(i + 0.7) * 2,
            1 + hs(i + 0.9) * 2,
          );
        }
      }),
    );
  // 1コマ。p は枠の頂点、u・v は絵の中で枠の中央に置く場所。o.over(X,Y,幅,高さ) は枠の中だけに描く
  function koma(p, k, z = 1.04, u = 0.5, v = 0.5, o = {}) {
    const xs = p.map((q) => q[0]),
      ys = p.map((q) => q[1]),
      x0 = Math.min(...xs),
      y0 = Math.min(...ys),
      w = Math.max(...xs) - x0,
      h = Math.max(...ys) - y0,
      ih = Math.max(h, w / A) * z * 1.01,
      iw = ih * A,
      X = clamp(x0 + w / 2 - u * iw, x0 + w - iw, x0),
      Y = clamp(y0 + h / 2 - v * ih, y0 + h - ih, y0),
      a = o.a ?? 1,
      g = o.x || c;
    if (a <= 0) return [X, Y, iw, ih];
    g.save();
    g.globalAlpha = a;
    trace(g, p);
    g.fillStyle = PAPER;
    g.fill();
    g.clip();
    for (const [n, b] of Array.isArray(k) ? k : [[k, 1]])
      sprite(n, X + (o.dx || 0), Y + (o.dy || 0), ih, {
        ax: 0,
        ay: 0,
        a: a * b,
      });
    o.over?.(X + (o.dx || 0), Y + (o.dy || 0), iw, ih);
    g.restore();
    g.save();
    g.globalAlpha = a;
    trace(g, p);
    g.lineJoin = "miter";
    g.strokeStyle = INK;
    g.lineWidth = o.lw || 10;
    g.stroke();
    g.restore();
    return [X, Y, iw, ih];
  }
  // 縦書き。big に入れた字だけ太い題字の書体にする（明朝にない「尾」を含む語を強調に見せる）
  const BIG = "最後尾",
    TURNS = "…ー";
  function vert(s, t, o) {
    const {
      x,
      y,
      size,
      lh = 1.42,
      step = 0,
      col = INK,
      font: ff = "serif",
      edge,
      ew = 0.2,
    } = o;
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    for (const pass of edge ? [0, 1] : [1]) {
      let n = 0;
      s.split("\n").forEach((l, j) =>
        [...l].forEach((ch, i) => {
          const p = seg(t, o.cues?.[n] ?? step * n, 130);
          n++;
          if (p <= 0) return;
          const dot = "、。".includes(ch);
          c.save();
          c.globalAlpha *= p;
          c.font = font(BIG.includes(ch) ? "round" : ff, size, 900);
          c.translate(
            x - j * size * lh + (dot ? size * 0.62 : 0),
            y + (i + 0.5) * size * 1.06 - (dot ? size * 0.62 : 0),
          );
          if (TURNS.includes(ch)) c.rotate(Math.PI / 2);
          if (pass) {
            c.fillStyle = col;
            c.fillText(ch, 0, 0);
            if (o.bold) {
              c.strokeStyle = col;
              c.lineWidth = size * o.bold;
              c.strokeText(ch, 0, 0);
            }
          } else {
            c.strokeStyle = edge;
            c.lineWidth = size * ew;
            c.strokeText(ch, 0, 0);
          }
          c.restore();
        }),
      );
    }
    c.restore();
  }
  // 横書きの1行。中央ぞろえで、BIG の字は太い書体
  function hori(s, t, x, y, size) {
    const p = seg(t, 0, 130);
    if (p <= 0) return;
    const f = (ch) => font(BIG.includes(ch) ? "round" : "serif", size, 900),
      G = [...s].map((ch) => {
        c.font = f(ch);
        return [ch, ch === "。" ? size * 0.5 : c.measureText(ch).width];
      });
    let X = x - G.reduce((a, g) => a + g[1], 0) / 2;
    c.save();
    c.globalAlpha *= p;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillStyle = INK;
    for (const [ch, w] of G) {
      c.font = f(ch);
      c.fillText(ch, X, y + size * 0.03);
      X += w;
    }
    c.restore();
  }
  // 吹き出し。ふつうは縦書き、yoko:1 で横書き。tail は話し手の口元。輪郭は手描きのように少しゆがめる
  function say(s, t, o) {
    const t0 = t - (o.at || 0),
      p = seg(t0, 0, 150);
    if (p <= 0) return;
    const size = o.size || 96,
      lh = o.lh || 1.42,
      L = s.split("\n"),
      n = Math.max(...L.map((l) => [...l].length)),
      yoko = o.yoko,
      th = yoko ? L.length * size * 1.24 : n * size * 1.06,
      tw = yoko ? n * size : (L.length - 1) * size * lh + size,
      rx = tw / 2 + size * (yoko ? 0.6 : 0.74),
      ry = th / 2 + size * (yoko ? 0.42 : 0.66),
      z = lerp(0.8, 1, back(p)),
      { x, y } = o;
    c.save();
    c.globalAlpha = Math.min(1, p * 2.4);
    c.translate(x, y);
    c.scale(z, z);
    const body = () => {
        c.beginPath();
        for (let i = 0; i < 72; i++) {
          const a = (i / 72) * Math.PI * 2,
            q = 1 + 0.012 * Math.sin(a * 5 + n) + 0.008 * Math.sin(a * 9 + 1),
            f = (v) => Math.sign(v) * Math.abs(v) ** 0.78;
          c.lineTo(f(Math.cos(a)) * rx * q, f(Math.sin(a)) * ry * q);
        }
        c.closePath();
      },
      tail = () => {
        if (!o.tail) return;
        const tx = o.tail[0] - x,
          ty = o.tail[1] - y,
          l = Math.hypot(tx, ty) || 1,
          nx = (-ty / l) * size * 0.3,
          ny = (tx / l) * size * 0.3,
          bx = clamp(tx * 0.6, -rx * 0.7, rx * 0.7),
          by = clamp(ty * 0.6, -ry * 0.7, ry * 0.7);
        c.beginPath();
        c.moveTo(bx + nx, by + ny);
        c.quadraticCurveTo(
          lerp(bx, tx, 0.6) + nx * 0.2,
          lerp(by, ty, 0.6) + ny * 0.2,
          tx,
          ty,
        );
        c.quadraticCurveTo(
          lerp(bx, tx, 0.5) - nx * 0.9,
          lerp(by, ty, 0.5) - ny * 0.9,
          bx - nx,
          by - ny,
        );
        c.closePath();
      };
    c.lineJoin = "round";
    c.strokeStyle = INK;
    c.lineWidth = 13;
    tail();
    c.stroke();
    body();
    c.stroke();
    c.fillStyle = "#fffdf7";
    tail();
    c.fill();
    body();
    c.fill();
    c.restore();
    if (yoko)
      L.forEach((l, j) =>
        hori(
          l,
          t0 - 40 - j * (o.pause || 0),
          x,
          y + (j - (L.length - 1) / 2) * size * 1.24,
          size,
        ),
      );
    else
      vert(s, t0 - 40, {
        x: x + ((L.length - 1) * size * lh) / 2,
        y: y - th / 2,
        size,
        lh,
        cues: o.cues,
      });
  }
  // 描き文字
  const kaki = (s, t, localat, x, y, size, r, a = 1) =>
    title(s, x, y, size, {
      t: t - localat,
      step: 70,
      d: 120,
      from: 1.23,
      a,
      mid: 1,
      r,
      fill: INK,
      edges: [[PAPER, 0.3]],
      gap: 0.09,
    });
  const lamp = (t, x, y, r) =>
    glow(
      x,
      y,
      r * (1 + 0.03 * Math.sin(t * 0.0021)),
      "255,226,150",
      0.34 + 0.05 * Math.sin(t * 0.0034),
    );
  const dust = (t, n = 12, a = 0.5) => {
    for (let i = 0; i < n; i++) {
      const p = (t / (5200 + hs(i) * 3600) + hs(i + 40)) % 1;
      glow(
        hs(i + 7) * W + Math.sin(t * 0.0006 + i) * 60,
        H * (1.02 - p * 0.95),
        4 + hs(i + 3) * 6,
        "255,240,205",
        Math.sin(p * Math.PI) * a,
      );
    }
  };
  const drop = (x, y, r, a = 1) => {
    c.save();
    c.globalAlpha = a;
    c.beginPath();
    c.moveTo(x, y - r * 1.9);
    c.bezierCurveTo(
      x + r * 0.5,
      y - r * 0.8,
      x + r,
      y - r * 0.2,
      x + r,
      y + r * 0.3,
    );
    c.arc(x, y + r * 0.3, r, 0, Math.PI);
    c.bezierCurveTo(
      x - r,
      y - r * 0.2,
      x - r * 0.5,
      y - r * 0.8,
      x,
      y - r * 1.9,
    );
    c.fillStyle = "#eef4f6";
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2, r * 0.24);
    c.stroke();
    c.beginPath();
    c.arc(x - r * 0.3, y + r * 0.35, r * 0.28, 0, 7);
    c.fillStyle = "#fff";
    c.fill();
    c.restore();
  };

  /* ---- 1G 街角 ---- */
  const FIRST = 760,
    STEP = 560;
  const next = (t) =>
    nextTag(t, {
      x: 1420,
      y: 823,
      size: 52,
    });
  S.corner = {
    tr: "fade",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.05,
      },
    ],
    done: FIRST + STEP + 260,
    enter(a) {
      a(0, "town_hum");
      a(FIRST, "step", 0.42);
      a(FIRST + STEP, "step", 0.6);
    },
    draw(t) {
      paper();
      const q = PT.corner,
        [X, Y, w, h] = koma(
          rect(44, 40, 1512, 820),
          "corner",
          push(t, 1.02, 1.06, 4200),
          q.fu,
          q.fv,
          {
            over: (x, y, localw, localh) => {
              lamp(
                t,
                x + q.lamp[0] * localw,
                y + q.lamp[1] * localh,
                q.lamp[2] * localh,
              );
              dust(t, 10);
            },
          },
        );
      say("……。", t, {
        x: X + q.say[0] * w,
        y: Y + q.say[1] * h,
        size: 104,
        at: 420,
        tail: [X + q.mouth[0] * w, Y + q.mouth[1] * h],
      });
      kaki("コツ", t, FIRST, 300, 345, 86, -0.12);
      kaki("コツ", t, FIRST + STEP, 540, 554, 132, 0.08);
      next(t);
    },
  };

  // 2G 足元から依頼人へ
  const LEFT = 60,
    RIGHT = 400,
    HALT_AT = 740;
  S.steps = {
    tr: "soft",
    len: 1180,
    enter(a) {
      a(0, "town_hum");
      a(LEFT, "step", 1);
      a(RIGHT, "step", 1.35);
      a(HALT_AT, "stepbig");
    },
    draw(t) {
      paper();
      const q = PT.shoes,
        // 靴音の最も強いところは、歩く音が67ms、立ち止まる音が22ms。
        stop = HALT_AT + 22,
        k = seg(t, stop - 100, 100),
        z = lerp(
          lerp(1.03, 1.13, eo(seg(t, LEFT, 220))),
          1.25,
          eo(seg(t, RIGHT, 220)),
        ),
        n = t < RIGHT ? LEFT + 67 : t < HALT_AT ? RIGHT + 67 : stop,
        [jx, jy] = jolt(t - n, n === stop ? 16 : 7, 300);
      const top = [
          [44, 40],
          [1556, 40],
          [1556, 548],
          [44, 618],
        ],
        low = [
          [44, 652],
          [1556, 582],
          [1556, 860],
          [44, 860],
        ];
      if (k < 1)
        koma(top, "shoes", z, q.u, q.v, {
          dx: jx,
          dy: jy,
        });
      if (k > 0)
        koma(top, "shoes2", push(t - stop + 100, 1.04, 1.1, 3000), q.u2, q.v2, {
          a: k,
          dx: jx,
          dy: jy,
          over: (x, y, w, h) => {
            // 石畳の埃は接地した一度だけ。靴の両脇から上へ逃がす。
            if (t < stop || t >= stop + 540) return;
            for (let i = 0; i < 12; i++) {
              const f = seg(t, stop, 330 + hs(i) * 210);
              glow(
                x +
                  w *
                    (0.5 +
                      (i % 2 ? 1 : -1) *
                        (0.28 + 0.1 * hs(i + 2) + 0.06 * eo(f))),
                y + h * (q.g - (0.05 + 0.09 * hs(i + 1)) * f),
                h * (0.025 + 0.045 * f),
                "240,226,196",
                0.65 * (1 - f),
              );
            }
          },
        });
      if (k < 1) {
        kaki("コツ", t, LEFT, 266, 130, 143, -0.12, 1 - k);
        kaki("コツ", t, RIGHT, 1313, 114, 160, 0.1, 1 - k);
      }
      kaki("コ", t, HALT_AT, 172, 102, 158, -0.1);
      kaki("ツ", t, HALT_AT + 70, 186, 265, 158, -0.1);
      const s = eo5(seg(t, RIGHT, 260));
      if (s > 0)
        koma(
          low.map(([x, y]) => [x + (1 - s) * 1600, y]),
          "profile",
          push(t - RIGHT, 1.04, 1.1, 3200),
          PT.profile.fu,
          PT.profile.fv,
        );
    },
  };
  S.client = {
    tr: "soft",
    len: 1700,
    enter(a) {
      a(0, "town_hum");
      a(60, "heart");
      a(960, "heart", 0.8);
    },
    draw(t) {
      paper();
      const q = PT.client,
        sh = Math.sin(t * 0.055) * 2.2 * (1 - seg(t, 900, 900) * 0.5);
      koma(
        [
          [44, 40],
          [1130, 40],
          [1010, 860],
          [44, 860],
        ],
        "client",
        push(t, 1.03, 1.12, 3600),
        q.fu,
        q.fv,
        {
          dx: sh,
          over: (x, y, w, h) => {
            q.sweat.forEach(([u, v, r, d]) => {
              const p = ((t + d) % 2300) / 2300,
                g = ei(clamp(p * 1.25)),
                yy = v + g * 0.16;
              drop(
                x + (u + Math.sin(p * 3) * 0.002) * w,
                y + yy * h,
                r * h * (0.75 + 0.25 * clamp(p * 4)),
                clamp(p * 8) * (1 - clamp((p - 0.8) * 5)),
              );
            });
          },
        },
      );
      say("れ、例の\n件で……", t, {
        x: 1310,
        y: 430,
        size: 115,
        at: 160,
        tail: q.tail,
        cues: [0, 0, 305, 345, 715, 765, 890, 1020],
      });
    },
  };
  S.ask = {
    tr: "soft",
    done: 1500,
    enter(a) {
      a(0, "town_hum");
      a(435, "word");
    },
    draw(t) {
      paper();
      const q = PT.ask;
      koma(
        [
          [610, 40],
          [1556, 40],
          [1556, 860],
          [490, 860],
        ],
        "ask",
        push(t, 1.03, 1.13, 4200),
        q.fu,
        q.fv,
        {
          over: () => dust(t, 8, 0.45),
        },
      );
      say("……用件を\n聞こうか。", t, {
        x: 284,
        y: 440,
        size: 111,
        at: 180,
        tail: q.tail,
        cues: [0, 90, 230, 265, 300, 515, 555, 595, 635, 665],
      });
      next(t);
    },
  };

  /* ---- 3G 背後 ---- */
  const HOP = [150, 590, 1030],
    SNEAK = 1570,
    GLINT = 260;
  more({
    ...kit,
    PAPER,
    rect,
    paper,
    koma,
    vert,
    say,
    dust,
    next,
    HOP,
    SNEAK,
    GLINT,
  });
}
