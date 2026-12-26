export default function install(kit) {
  const {
    W,
    H,
    S,
    c,
    clamp,
    lerp,
    seg,
    eo,
    eo5,
    eio,
    jolt,
    bake,
    put,
    dots,
    N,
    GY,
    q,
    NX,
    MX,
    MEL,
    RED,
    DARK,
    fig,
    shade,
    man,
    portrait,
    chips,
    big,
    stage,
    plate,
    hud,
    clockOf,
    ball,
    boom,
    pop,
    orb,
    ghost,
    BLUE,
    GOLD,
    stars,
    next,
  } = kit;

  // 2. ラウンド ワン。しゃがんで動かないナギ
  S.round = {
    tr: "flash",
    done: 2900,
    enter(a) {
      a(0, "call");
      a(900, "gong");
      a(1660, "hado");
      a(2470, "guard");
    },
    draw(t) {
      const F = 1900,
        HIT = 2470,
        [jx, jy] = jolt(t - HIT, 9, 260),
        [gx, gy] = jolt(t - 900, 12, 300);
      stage(2, jx + gx, jy + gy);
      const hop = t > 900 && t < 1450 ? (Math.floor(t / 140) % 2) * 2 * N : 0;
      if (t < 1380) man("n-stand", NX, GY, t);
      else
        man("n-wait", NX, GY, t, {
          still: true,
        });
      if (t < 1480)
        man("m-stand", MX, GY - hop, t, {
          ph: 210,
        });
      else if (t < F) {
        shade(MX, GY, 340);
        fig("m-charge", MX + (Math.floor(t / 50) % 2) * N, GY);
      } else if (t < 2950) {
        shade(MX - 20, GY, 340);
        fig("m-ken", MX - 20, GY);
      } else
        man("m-stand", MX, GY - (Math.floor(t / 260) % 2) * N * 2, t, {
          ph: 210,
          ms: 260,
        });
      if (t > 1480 && t < F) {
        const s = seg(t, 1480, 420);
        chips(
          (t * 1.7) % 300,
          MX + 100,
          564,
          BLUE,
          10,
          90,
          300,
          Math.floor(t / 180) * 7,
          0,
        );
        orb(MX + 118, 556, 3 + Math.round(s * 9), t);
      }
      if (t >= F && t < HIT) ball(lerp(1040, 520, (t - F) / (HIT - F)), 564, t);
      pop(t - F, 1060, 564, "hit", 130);
      pop(t - HIT, 500, 564, "hit", 180);
      chips(t - HIT, 500, 564, BLUE, 34, 330, 620, 3);
      hud(t, {
        time: clockOf(99, t, 900),
      });
      if (t < 860)
        big("ラウンド ワン……", W / 2, 200, 2, t, {
          at: 60,
          step: 50,
          mid: 1,
        });
      else if (t < 1640)
        big("ファイト！", W / 2, 208, 3, t, {
          at: 900,
          step: 0,
          mid: 1,
          cols: RED,
        });
      big("ハロー拳！！", 1548, 200, 2, t, {
        at: F - 30,
        step: 45,
        right: 1,
        cols: MEL,
      });
      next(t);
    },
  };

  // 3. 飛び道具どうしがぶつかる
  S.trade = {
    tr: "soft",
    done: 2700,
    white: [
      [790, 0.8],
      [2230, 0.5],
    ],
    enter(a) {
      a(0, "sonic");
      a(90, "hado", 0.75);
      a(790, "clash");
      a(1560, "hado", 0.7);
      a(1720, "sonic", 0.8);
      a(2230, "clash", 0.7);
      a(2330, "grind");
    },
    draw(t) {
      const C1 = 790,
        B2 = 1890,
        C2 = 2230,
        [jx, jy] = jolt(t - C1, 18, 460),
        [kx, ky] = jolt(t - C2, 12, 360),
        hold = t > C2 ? (Math.floor(t / 60) % 2) * N : 0;
      stage(3, jx + kx, jy + ky);
      const nb = (t >= 170 && t < 1250) || t >= B2,
        mk2 = (t >= 330 && t < 1250) || t >= 1800;
      shade(NX, GY, 330);
      shade(MX - 10, GY, 340);
      if (nb) fig("n-boom", NX + 10 - hold, GY);
      else if (t < 170 || t > 1560) fig("n-cross", NX, GY);
      else
        man("n-stand", NX, GY, t, {
          shadow: 0,
        });
      if (mk2) fig("m-ken", MX - 20 + hold, GY);
      else if (t < 330 || t > 1480) fig("m-charge", MX, GY);
      else
        man("m-stand", MX, GY, t, {
          shadow: 0,
        });
      // 刃の先端と玉の先端が中央に届いた瞬間を、白い光と打音にそろえる。
      const Y = 536,
        clash = (blade, shot, localat) => {
          if (t >= localat) return;
          if (t >= blade)
            boom(lerp(560, 700, seg(t, blade, localat - blade)), Y, t);
          if (t >= shot)
            ball(lerp(1040, 872, seg(t, shot, localat - shot)), Y, t);
        };
      clash(170, 330, C1);
      pop(t - C1, W / 2, Y, "bang", 230);
      chips(t - C1, W / 2, Y, [...GOLD, ...BLUE], 60, 560, 760, 11);
      clash(B2, 1800, C2);
      pop(t - C2, W / 2, Y, "bang", 200);
      chips(t - C2, W / 2, Y, [...GOLD, ...BLUE], 40, 420, 640, 23);
      if (t >= C2) {
        const x = W / 2 + Math.sin(t / 310) * 28;
        boom(x - 72, Y, t);
        ball(x + 44, Y, t);
        const f = Math.floor((t - C2) / 70) % 4;
        if (f < 3)
          fig("hit" + f, x - 10, Y, {
            ax: 0.5,
            ay: 0.5,
          });
        for (let i = 0; i < 3; i++)
          chips(
            (t + i * 150) % 450,
            x - 8,
            Y,
            [...GOLD, ...BLUE],
            12,
            230,
            450,
            40 + i * 17 + Math.floor((t + i * 150) / 450) * 5,
          );
      }
      hud(t, {
        n: 0.9,
        m: 0.72,
        time: clockOf(71, t),
      });
      if (t < 1300)
        big("トニックブーム！！", 56, 200, 2, t, {
          at: 120,
          step: 40,
        });
      // 2つの技名を1行に並べるので、長音は短い「ｰ」を使う（kana）
      big("ハロｰ拳！", 1572, 200, 2, t, {
        at: 1780,
        step: 30,
        right: 1,
        cols: MEL,
        gap: -8,
      });
      big("トニックブｰム！", 28, 200, 2, t, {
        at: 1870,
        step: 30,
        gap: -8,
      });
      next(t);
    },
  };

  // 4. 跳びこんだメルを、宙返りの蹴りで迎える
  S.leap = {
    tr: "soft",
    len: 1300,
    enter(a) {
      a(0, "leap");
    },
    draw(t) {
      stage(4);
      const P = (localt) => {
          const p = 1 - (1 - clamp(localt / 1300)) ** 2;
          return [
            lerp(MX - 30, 770, p),
            GY - q(128 * p + 52 * Math.sin(p * Math.PI)),
          ];
        },
        [x, y] = P(t);
      man("n-wait", NX, GY, t, {
        still: true,
      });
      shade(x, GY, 280, 0.26);
      [
        [170, true],
        [90, false],
      ].forEach(([b, thin]) => {
        if (t > b && t < 1000) ghost("m-jump", ...P(t - b), "#6fb8ff", thin);
      });
      fig("m-jump", x, y);
      chips(t, MX, GY, ["#fff6e0", "#e8dcc8"], 16, 220, 420, 5, -20);
      hud(t, {
        n: 0.9,
        m: 0.3,
        time: clockOf(40, t),
      });
      big("少々拳ーーッ！！", W / 2, 200, 2, t, {
        at: 60,
        step: 40,
        mid: 1,
        cols: MEL,
      });
    },
  };
  // 命中の静止から着地まで、K.O.をまたいで一本の放物線を描く。
  // 頂点でも技名の下に手袋と髪が収まるよう、浮く高さは最大182画素。
  const KICK = 170,
    FLIP = 1300,
    LAND = 700,
    TOUCH_X = 1216;
  function thrown(t) {
    const start = KICK + 150,
      p = seg(t, start, FLIP + LAND - start),
      x = lerp(880, TOUCH_X, 0.3 * eo(p) + 0.7 * p),
      y = GY - (1 - p) * (132 + 420 * p);
    shade(x, GY, 300, 0.24);
    fig("m-blow", x, y);
  }
  S.flip = {
    tr: "flash",
    len: FLIP,
    enter(a) {
      a(0, "flip");
    },
    draw(t) {
      const [jx, jy] = jolt(t - KICK, 22, 480),
        turn = seg(t, KICK + 150, 810),
        nx = NX + (t < 60 ? 20 : t < KICK - 30 ? 120 : 190 - q(64 * turn ** 2));
      stage(4, jx, jy);
      shade(nx, t < 60 ? GY : GY + 28, 300);
      // 蹴りの軌跡。太い三日月に風の筋を入れ、消えるときは細くなりながら市松に抜ける
      if (t >= KICK - 40 && t < KICK + 640) {
        const k = Math.max(
            0,
            Math.min(4, Math.floor((t - KICK - 260) / 76) + 1),
          ),
          e = bake("三日月" + k, 160, 160, (g) => {
            const depth = (i, j) => {
              const u = i - 62,
                localv = j - 88,
                r = Math.hypot(u, localv),
                a = Math.atan2(localv, u);
              if (a > 0.98 || a < -0.88) return -1;
              const s = clamp((0.98 - a) / 1.86),
                w = Math.sin(s * Math.PI * 0.5) * (25 - k * 4),
                wind = Math.sin(r * 2.1) * 0.1 + Math.sin(r * 0.9 + 1) * 0.08;
              const m = (78 - r) / w;
              return m > 0 && m < 1 + (s < 0.75 ? wind : 0) ? m : -1;
            };
            for (let j = 0; j < 160; j++)
              for (let i = 0; i < 160; i++) {
                const m = depth(i, j),
                  rim =
                    m < 0 &&
                    [
                      [1, 0],
                      [-1, 0],
                      [0, 1],
                      [0, -1],
                    ].some(([a, b]) => depth(i + a, j + b) >= 0);
                if (m < 0 && !rim) continue;
                if (k > 1 && (i + j) % 2 && m > 0.7 - k * 0.15) continue;
                if (k > 3 && i % 2) continue;
                g.fillStyle = rim
                  ? "#8c2a10"
                  : m < 0.16
                    ? "#ffffff"
                    : m < 0.36
                      ? "#fff6b0"
                      : m < 0.6
                        ? "#ffd83c"
                        : m < 0.82
                          ? "#ffa01e"
                          : "#ee5f1c";
                g.fillRect(i, j, 1, 1);
              }
          });
        c.save();
        c.imageSmoothingEnabled = false;
        put(e, 272, 244, 640, 640);
        c.restore();
      }
      if (t < 60) fig("n-wait", nx, GY);
      // 後ろへ倒れ、逆さで蹴り上げ、もう半分回って降りる
      else if (t < KICK - 30)
        fig("n-flip", nx, GY - 240, {
          ay: 0.5,
          r: Math.PI / 2,
        });
      // 伸びた靴の先も技名の縁に掛けない。蹴った勢いで後ろに戻る。
      else if (t < 1130)
        fig("n-flip", nx, GY - q(4 * Math.sin(turn * Math.PI)));
      else
        fig("n-flip", nx, GY - 240, {
          ay: 0.5,
          r: -Math.PI / 2,
        });
      if (t < KICK) fig("m-jump", 770, GY - 128);
      else thrown(t);
      pop(t - KICK, 800, 456, "bang", 170);
      chips(t - KICK, 800, 486, GOLD, 46, 460, 760, 31);
      const v = 0.3 * (1 - seg(t, KICK, 500));
      hud(t, {
        n: 0.9,
        m: t < KICK ? 0.3 : 0,
        gm: v,
        time: clockOf(39, t),
      });
      big("サンマソルトキック！！", W / 2, 200, 2, t, {
        at: 90,
        step: 28,
        mid: 1,
      });
    },
  };
  S.ko = {
    tr: "flash",
    bgm: null,
    done: 1450,
    enter(a) {
      a(0, "ko");
      a(LAND, "fall");
    },
    draw(t) {
      const ground = t - LAND,
        [jx, jy] = jolt(t - 170, 20, 520),
        [kx, ky] = jolt(ground, 8, 260);
      stage(4, jx + kx, jy + ky);
      if (t < 520)
        man("n-wait", NX - 10, GY, t, {
          still: true,
        });
      else if (t < 760)
        man("n-stand", NX - 20, GY, t, {
          still: true,
        });
      else
        man("n-win", NX - 30, GY, t, {
          waist: 0.4,
          ms: 560,
        });
      if (ground < 0) thrown(FLIP + t);
      else {
        // 「ドサッ」で接地し、二打目まで小さく跳ねて滑る。砂は接地した場所に残す。
        const X = lerp(TOUCH_X, 1292, eo(clamp(ground / 320))),
          b = q(16 * Math.sin(clamp(ground / 200) * Math.PI));
        shade(X, GY - 12, 400);
        if (t > 1000) stars(t, X + 124, GY - 200, 92, false);
        fig("m-down", X, GY - b);
        if (t > 1000) stars(t, X + 124, GY - 200, 92, true);
      }
      chips(
        ground,
        TOUCH_X,
        GY - 10,
        ["#fff6e0", "#e8dcc8", "#d8c8b0"],
        26,
        330,
        560,
        61,
        -30,
      );
      hud(t, {
        n: 0.9,
        m: 0,
        time: 38,
      });
      // まず中央で打音に合わせ、メルが落ちるにつれて「YOU WIN」の場所を空ける。
      const koX = W / 2 - 36 + q(148 * eio(seg(t, 380, 320)));
      big("K.O.", koX, 216, 2, t, {
        at: 170,
        step: 0,
        mid: 1,
        cols: RED,
        h: 54,
      });
      big("YOU WIN", 44, 200, 2, t, {
        at: 860,
        step: 55,
      });
      next(t);
    },
  };

  // 5. 勝利画面
  const lines = [
    {
      text: "おうちに かえるんだな。",
      y: 685,
      at: 300,
      step: 70,
    },
    {
      text: "おまえにも 門限が あるだろう……",
      y: 775,
      at: 1400,
      step: 80,
    },
  ];
  S.win = {
    tr: "flash",
    bgm: [
      "win",
      {
        at: 0,
        fade: 0.03,
      },
    ],
    done: 2750,
    enter(a) {
      a(0, "win");
      // 二文字ごと。空白と句読点の間は休み、次の言葉の頭で鳴らす。
      for (const { text, at: localat2, step } of lines) {
        let beat = 0;
        Array.from(text).forEach((ch, i) => {
          if (/[ 。…]/.test(ch)) beat = 0;
          else if (beat++ % 2 === 0) a(localat2 + i * step, "tap");
        });
      }
    },
    draw(t) {
      const e = bake("tile", W + 160, H + 160, (x) => {
          x.fillStyle = "#4a86e8";
          x.fillRect(0, 0, W + 160, H + 160);
          for (let j = 0; j < H / N + 40; j++)
            for (let i = 0; i < W / N + 40; i++) {
              const u = Math.abs((i % 40) - 20) + Math.abs((j % 40) - 20);
              if (u < 13 && u > 8) {
                x.fillStyle = "#6fa6f6";
                x.fillRect(i * N, j * N, N, N);
              } else if (u < 4) {
                x.fillStyle = "#8fc0ff";
                x.fillRect(i * N, j * N, N, N);
              }
            }
        }),
        o = (Math.floor(t / 60) * N) % 160;
      put(e, -o, -o);
      const p = eo5(seg(t, 0, 300));
      portrait("n-face", 400 - (1 - p) * 500, 740, t, 900);
      const mx = 1170 + (1 - p) * 500,
        sh = t > 500 && Math.floor(t / 90) % 16 < 2 ? N : 0;
      if (t > 400) stars(t, mx + 20, 128, 230, false, 9);
      portrait("m-face", mx + sh, 756, t + 200, 640);
      if (t > 400) stars(t, mx + 20, 128, 230, true, 9);
      // 台詞の窓。角を落とした二重の枠
      plate(44, 652, W - 88, 236, DARK);
      plate(48, 656, W - 96, 228, "#fffaf0");
      plate(56, 664, W - 112, 212, "#8fb4ff");
      plate(60, 668, W - 120, 204, DARK);
      plate(64, 672, W - 128, 196, "#2a4a9c");
      c.fillStyle = "#3a62c4";
      c.fillRect(68, 672, W - 136, 4);
      for (const { text, y, at: localat3, step } of lines)
        dots(text, 160, y, 5, {
          t,
          at: localat3,
          step,
          col: "#ffffff",
          edge: "#101c44",
        });
    },
  };
}
