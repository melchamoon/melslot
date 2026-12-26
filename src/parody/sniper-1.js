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
    font,
    glow,
    lit,
    focus,
    pic,
    push,
    jolt,
    sprite,
    bake,
    put,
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
  } = kit;
  // 寄りの切り替えが終わり、目元だけになった瞬間
  function sneak(t, p, o = {}) {
    const q = PT.sneak,
      z = push(Math.min(t, SNEAK), 1.08, 1.13, 2600);
    let s = 0,
      up = 0;
    HOP.forEach((h) => {
      const f = seg(t, h, 300);
      s += eio(f) / 3;
      up += Math.sin(f * Math.PI);
    });
    const c2 = o.x || c;
    return koma(p, "sneak", z, o.fu ?? q.fu, o.fv ?? q.fv, {
      ...o,
      over: (x, y, w, h) => {
        const X = x + lerp(q.from[0], q.to[0], s) * w,
          Y = y + lerp(q.from[1], q.to[1], s) * h,
          m = lerp(q.from[2], q.to[2], s) * h;
        for (const [k, r, l] of [
          [-0.2, 0.2, 0.3],
          [0.22, 0.2, 0.3],
        ]) {
          c2.save();
          c2.globalAlpha = l * (1 - 0.35 * up);
          c2.fillStyle = "#1d1a22";
          c2.beginPath();
          c2.ellipse(X + k * m, Y - 0.012 * m, r * m, 0.022 * m, 0, 0, 7);
          c2.fill();
          c2.restore();
        }
        sprite("tiptoe", X, Y - up * 0.018 * h, m, {
          sx: 1 + 0.02 * up,
          sy: 1 - 0.02 * up + 0.004 * Math.sin(t * 0.006),
          r: 0.02 * up,
          shadow: 0,
        });
        o.over?.(x, y, w, h);
      },
    });
  }
  S.sneak = {
    tr: "soft",
    len: SNEAK,
    enter(a) {
      a(0, "town_hum");
      HOP.forEach((h, i) => a(h + 300 - 92, "tiptoe", 1 + i * 0.15));
    },
    draw(t) {
      paper();
      sneak(t, rect(44, 40, 1512, 820), {
        over: () => dust(t, 8, 0.4),
      });
    },
  };
  const WARNING_AT = 430,
    WARNING_CUES = [0, 53, 106, 159, 375, 428, 481, 534, 685, 826];
  const EYES = [
      [44, 40],
      [1180, 40],
      [1145, 474],
      [44, 474],
    ],
    HALT = [
      [44, 506],
      [1142, 506],
      [1113, 860],
      [44, 860],
    ];
  const still = (mono) =>
    bake("halt" + mono, W, H, (x) => {
      if (mono) x.filter = "grayscale(1) contrast(1.35) brightness(1.08)";
      const q = PT.halt;
      sneak(SNEAK, HALT, {
        x,
        lw: 10,
        fu: q.fu,
        fv: q.fv,
      });
    });
  S.glint = {
    tr: "zoom",
    bgm: [
      null,
      {
        at: 0,
        fade: 0.06,
      },
    ],
    done: WARNING_AT + WARNING_CUES.at(-1) + 130,
    white: [[GLINT, 0.28]],
    enter(a) {
      a(GLINT - 17, "gleam");
    },
    draw(t) {
      paper();
      const q = PT.eyes,
        g = t < GLINT ? 0 : Math.exp(-(t - GLINT) / 360),
        br = 0.15 + 0.05 * Math.sin(t * 0.0024),
        [jx, jy] = jolt(t - GLINT, 12, 420);
      put(still(0));
      const m = seg(t, GLINT - 60, 95);
      if (m > 0) {
        c.save();
        c.globalAlpha = m;
        put(still(1));
        c.restore();
      }
      koma(EYES, "eyes", push(t, 1.04, 1.17, 5200), q.fu, q.fv, {
        dx: jx,
        dy: jy,
        over: (x, y, w, h) =>
          lit(() =>
            q.eye.forEach(([u, v]) => {
              if (t < GLINT) return;
              const X = x + u * w,
                Y = y + v * h;
              glow(X, Y, h * (0.05 + 0.04 * g), "238,228,255", 0.7 * g + br);
              c.save();
              c.translate(X, Y);
              c.scale(1, 0.2);
              glow(
                0,
                0,
                h * (0.17 + 0.22 * g),
                "214,200,255",
                0.5 * g + br * 0.6,
              );
              c.restore();
            }),
          ),
      });
      vert("わたしの\nうしろに……", t - WARNING_AT, {
        x: 1462,
        y: 50,
        size: 113,
        lh: 1.4,
        cues: WARNING_CUES,
      });
      next(t);
    },
  };

  /* ---- 4G ならぶな ---- */
  S.turn = {
    tr: "flash",
    bgm: [
      "full",
      {
        at: 0,
        fade: 0.03,
      },
    ],
    len: 1450,
    enter(a) {
      a(0, "strike");
      a(40, "coat");
    },
    draw(t) {
      const q = PT.turn,
        [x, y] = jolt(t, 24, 520);
      c.fillStyle = PAPER;
      c.fillRect(0, 0, W, H);
      pic("turn", push(t, 1.05, 1.14, 1500), q.fu, q.fv, x, y);
      focus(t, {
        x: q.c[0] * W,
        y: q.c[1] * H,
        r: 1.12,
        n: 64,
        col: "23,21,26",
        a: 0.62 * (1 - seg(t, 380, 620)),
        step: 90,
        wide: 0.8,
      });
      // 前の「わたしの」が消えたあと、コートの第一音で決め台詞が着地。
      const p = eo(seg(t, 70, 177));
      c.save();
      c.translate(1414, 420);
      c.scale(lerp(1.23, 1, p), lerp(1.075, 1, p));
      c.translate(-1414, -420);
      vert("ならぶな。", (t - 70) * 2.4, {
        x: 1414,
        y: 58,
        size: 157,
        edge: PAPER,
        bold: 0.05,
      });
      c.restore();
    },
  };
  const PLANT = 420,
    HANDOFF = PLANT + 225,
    REPLY_PAUSE = 360;
  S.line = {
    tr: "whip",
    done: HANDOFF + 40 + REPLY_PAUSE + 130,
    hold: 4200,
    enter(a) {
      a(0, "whip", 0.8);
      a(240, "noren");
      a(PLANT, "plant");
      a(300, "pot");
    },
    draw(t) {
      paper();
      const q = PT.line,
        [jx, jy] = jolt(t - PLANT - 52, 9, 320);
      koma(
        rect(44, 40, 1512, 820),
        "line",
        push(t, 1.02, 1.08, 5200),
        q.fu,
        q.fv,
        {
          dx: jx,
          dy: jy,
          over: (x, y, w, h) => {
            for (let i = 0; i < 12; i++) {
              const localp = (t / (2300 + hs(i) * 1500) + hs(i + 3)) % 1;
              glow(
                x +
                  (q.steam[0] +
                    (hs(i + 8) - 0.5) * q.steam[2] +
                    0.018 * Math.sin(t * 0.0012 + i)) *
                    w,
                y + (q.steam[1] - localp * q.steam[3]) * h,
                h * (0.035 + 0.085 * localp),
                "255,250,238",
                Math.sin(localp * Math.PI) * 0.5,
              );
            }
            q.noren.forEach(([u, v, s, r], i) => {
              c.save();
              c.globalAlpha = 1;
              c.translate(x + u * w, y + v * h);
              c.rotate(r + 0.02 * Math.sin(t * 0.002 + i * 0.7));
              c.font = font("serif", s * h, 900);
              c.textAlign = "center";
              c.textBaseline = "middle";
              c.fillStyle = "#fff6e2";
              c.fillText("らーめん処"[i], 0, 0);
              c.restore();
            });
            const p = seg(t, PLANT - 80, 132);
            if (p > 0) {
              const [u, v, s, r] = q.sign,
                k = lerp(0.78, 1, eo(p));
              c.save();
              c.globalAlpha = Math.min(1, p * 2);
              c.translate(x + u * w, y + v * h);
              c.rotate(r);
              c.scale(k, k);
              c.font = font("round", s * h * 1.045);
              c.textAlign = "center";
              c.textBaseline = "middle";
              c.fillStyle = "#b3201c";
              c.fillText("最後尾", 0, s * h * 0.04);
              c.restore();
            }
          },
        },
      );
      say("……最後尾は\nあちらだ。", t, {
        x: q.say[0],
        y: q.say[1],
        size: q.say[2],
        at: HANDOFF,
        yoko: 1,
        tail: q.tail,
        pause: REPLY_PAUSE,
      });
    },
  };
}
