import more from "./stick-1.js";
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
    font,
    glow,
    pic,
    at,
    push,
    jolt,
    sprite,
    bake,
    put,
    title,
    nextTag,
  } = kit;
  // メルシャダイ（スティック版）。絵の中の位置は demo.json の points に置く。どの絵も t だけから決まる
  const INK = "#18202e",
    VOICE = "#23427e",
    PAPER = "#ffffff";
  // 明朝の書体にない2字（万・神）は、同じ書体（Noto Serif JP、OFL）の輪郭をそのまま持つ。1000が1文字の幅、y は下が正
  const OUT = {
    万:
      "M376 -489H749V-461H376ZM38 -733H772L841 -819Q841 -819 854 -810Q866 -800 886 -784Q905 -769 926 " +
      "-752Q948 -735 966 -720Q962 -704 937 -704H47ZM695 -489H683L747 -551L854 -459Q841 -446 810 -441Q" +
      "804 -344 794 -266Q785 -188 772 -129Q758 -70 741 -30Q724 9 701 27Q673 51 638 62Q603 72 551 72Q5" +
      "51 46 546 25Q540 4 527 -8Q512 -23 480 -35Q447 -47 408 -54L409 -67Q436 -65 470 -62Q505 -59 534 " +
      "-58Q564 -56 576 -56Q591 -56 600 -59Q608 -62 617 -68Q631 -80 643 -115Q655 -150 664 -206Q674 -26" +
      "1 682 -333Q689 -405 695 -489ZM339 -725H474Q471 -633 464 -542Q457 -452 435 -366Q413 -279 368 -1" +
      "98Q322 -117 244 -45Q166 27 44 89L34 75Q126 1 184 -76Q241 -154 273 -234Q305 -315 318 -397Q332 -" +
      "479 335 -562Q338 -644 339 -725Z",
    神:
      "M494 -471H879V-443H494ZM494 -259H879V-230H494ZM614 -845 765 -830Q764 -820 756 -812Q749 -804 72" +
      "8 -801V45Q728 51 714 61Q700 71 679 78Q658 85 636 85H614ZM824 -669H815L866 -724L969 -644Q965 -6" +
      "39 956 -634Q948 -628 934 -626V-185Q934 -181 918 -174Q903 -167 882 -161Q861 -155 842 -155H824ZM" +
      "417 -669V-714L528 -669H848V-640H522V-177Q522 -172 509 -164Q496 -155 476 -148Q456 -141 432 -141" +
      "H417ZM280 -472V53Q280 57 268 66Q257 74 236 82Q216 89 187 89H166V-376ZM170 -848 314 -836Q313 -8" +
      "26 305 -818Q297 -811 278 -808V-636H170ZM40 -647H355V-619H49ZM281 -647 345 -708 437 -608Q430 -6" +
      "02 420 -598Q410 -595 392 -594Q356 -530 298 -463Q239 -396 168 -337Q97 -278 21 -236L13 -245Q57 -" +
      "285 98 -335Q139 -385 175 -439Q211 -493 238 -546Q266 -600 281 -647ZM268 -456Q325 -442 358 -421Q" +
      "391 -400 404 -376Q418 -353 416 -333Q415 -313 402 -300Q390 -287 371 -286Q352 -285 332 -301Q327 " +
      "-327 315 -354Q303 -381 288 -406Q273 -431 258 -450Z",
  };
  const shape = Object.fromEntries(
    Object.entries(OUT).map(([k, v]) => [k, new Path2D(v)]),
  );
  // 台詞を1枚に焼く。墨色の字に白い縁と、ぼけた白い光を付ける（白い空間でも黒い服の上でも読める）
  const ink2 = (s, size, col, gap) =>
    bake("say" + s + size + col + gap, W + 120, Math.ceil(size * 2.4), (x) => {
      const f = font("serif", size, 900),
        g = [...s];
      x.font = f;
      x.textBaseline = "alphabetic";
      x.lineJoin = "round";
      // 行末の句点の空きを半分詰め、見えている字面が中央に来るようにする。
      const w = g.map((ch) =>
          ch === " " ? size * 0.34 : shape[ch] ? size : x.measureText(ch).width,
        ),
        tot =
          w.reduce((a, b) => a + b, 0) +
          gap * size * (g.length - 1) -
          (s.endsWith("。") ? 0.46 * size : 0);
      if (tot + size * 0.5 > W) throw Error("台詞がはみ出します: " + s);
      const each = (fn) => {
          let X = (W + 120 - tot) / 2;
          g.forEach((ch, i) => {
            if (ch !== " ") {
              x.save();
              x.translate(X, size * 1.55);
              fn(ch);
              x.restore();
            }
            X += w[i] + gap * size;
          });
        },
        edge = (lw) =>
          each((ch) => {
            x.lineWidth = lw * size;
            x.strokeStyle = "#fff";
            if (shape[ch]) {
              x.scale(size / 1000, size / 1000);
              x.lineWidth = lw * 1000;
              x.stroke(shape[ch]);
            } else x.strokeText(ch, 0, 0);
          });
      x.shadowColor = "rgba(255,255,255,.95)";
      x.shadowBlur = size * 0.33;
      edge(0.2);
      x.shadowBlur = size * 0.22;
      edge(0.19);
      x.shadowColor = "transparent";
      x.fillStyle = col;
      each((ch) => {
        if (shape[ch]) {
          x.scale(size / 1000, size / 1000);
          x.lineWidth = 16;
          x.strokeStyle = col;
          x.fill(shape[ch]);
          x.stroke(shape[ch]);
        } else x.fillText(ch, 0, 0);
      });
    });
  const say = (s, t, o = {}) => {
    const p = seg(t, o.at ?? 0, 150) * (1 - seg(t, o.out ?? 1e9, 160));
    if (p <= 0) return;
    const size = o.size || 87,
      e = ink2(s, size, o.col || INK, o.gap ?? 0.044),
      x = (o.x ?? W / 2) - W / 2 - 60,
      y = (o.y ?? 828) - size * 1.55 + (1 - eo(p)) * 14;
    c.globalAlpha = p;
    put(e, x, y);
    c.globalAlpha = 1;
  };
  // 画面の外から響く声。文字のまわりに、薄い写しがゆっくり広がって消える
  const voice = (s, t, o = {}) => {
    const at0 = o.at ?? 0,
      size = o.size || 87,
      e = ink2(s, size, VOICE, 0.06),
      y = (o.y ?? 828) - size * 1.55;
    for (let i = 0; i < 2; i++) {
      const q = ((t - at0) / 1900 + i * 0.5) % 1;
      if (t < at0 + i * 950 || q < 0) continue;
      const z = 1 + q * 0.1;
      c.globalAlpha = 0.14 * (1 - q) * Math.min(1, q * 6);
      put(
        e,
        W / 2 - (W / 2 + 60) * z,
        y + e.height * 0.5 - e.height * 0.5 * z,
        e.width * z,
        e.height * z,
      );
    }
    c.globalAlpha = 1;
    say(s, t, {
      ...o,
      size,
      col: VOICE,
      gap: 0.06,
    });
  };
  // 白い霞。人物の手前をゆっくり流れる。dx・dy は流れる速さ（1秒あたりの画素数）
  const mist = (t, o = {}) => {
    const {
      n = 12,
      dx = 60,
      dy = 0,
      a = 0.34,
      y0 = 430,
      y1 = 930,
      r = 300,
      cols = ["255,255,255", "236,243,250", "252,240,243"],
    } = o;
    for (let i = 0; i < n; i++) {
      const R = r * (0.7 + hs(i + 2) * 0.8),
        span = W + R * 2,
        h = y1 - y0 + (dy ? R * 2 : 0),
        X =
          ((((hs(i) * span + t * 0.001 * dx * (0.6 + hs(i + 5) * 0.8)) % span) +
            span) %
            span) -
          R,
        Y = dy
          ? ((((hs(i + 9) * h + t * 0.001 * dy * (0.6 + hs(i + 5) * 0.8)) % h) +
              h) %
              h) +
            y0 -
            R
          : y0 + hs(i + 9) * (y1 - y0) + Math.sin(t * 0.0007 + i) * 18;
      glow(
        X,
        Y,
        R,
        cols[i % cols.length],
        a * (0.6 + 0.4 * Math.sin(t * 0.0011 + i * 1.9)),
      );
    }
    c.globalAlpha = 1;
  };
  // 光の粒。白い空間で見えるように、淡い金と青で描く
  const motes = (t, o = {}) => {
    const {
      n = 26,
      cols = ["226,196,128", "170,194,226", "255,255,255"],
      up = 1,
      a = 0.75,
      v = 1,
    } = o;
    for (let i = 0; i < n; i++) {
      const L = (5200 + hs(i) * 4600) / v,
        p = (t / L + hs(i + 50)) % 1,
        x = hs(i + 9) * W + Math.sin(t * 0.0008 + i) * 50,
        y = up > 0 ? H * (1.05 - p * 1.15) : H * (-0.08 + p * 1.15);
      glow(
        x,
        y,
        5 + hs(i + 20) * 11,
        cols[i % cols.length],
        Math.sin(p * Math.PI) * a,
      );
    }
    c.globalAlpha = 1;
  };
  // 絵を揺らしても、絵の外が画面の端に見えないように、12画素の余白を残す
  const frame = (k, s, fx, fy) => {
    const [x0, y0] = at(k, s, fx, fy, 0, 0),
      [x1, y1] = at(k, s, fx, fy, 1, 1),
      lim = (f, L, z) =>
        z - L < 24 ? 0.5 : clamp(f, (L / 2 + 12) / z, 1 - (L / 2 + 12) / z);
    return [lim(fx, W, x1 - x0), lim(fy, H, y1 - y0)];
  };
  const spot = (k, s, fx, fy, u, v) => at(k, s, ...frame(k, s, fx, fy), u, v);
  const art = (k, s, fx, fy, dx = 0, dy = 0) => {
    const f = frame(k, s, fx, fy),
      [x0, y0] = at(k, s, ...f, 0, 0),
      [x1, y1] = at(k, s, ...f, 1, 1);
    pic(k, s, ...f, clamp(dx, W - x1, -x0), clamp(dy, H - y1, -y0));
  };
  // 手で持ったカメラのような、ごく小さい揺れ
  const sway = (t, a = 4) => [
    Math.sin(t * 0.0011) * a,
    Math.cos(t * 0.0014 + 1) * a * 0.7,
  ];
  const plus = (...v) => v.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
  // 木くず。x, y から散って落ちる。d ミリ秒ごとに繰り返し、once なら1回だけ
  const bits = (t, x, y, o = {}) => {
    const {
      n = 16,
      r = 300,
      d = 900,
      once = false,
      size = 9,
      cols = ["#c79a62", "#a9783f", "#e2c08c"],
      up = 0.8,
    } = o;
    if (t < 0) return;
    for (let i = 0; i < n; i++) {
      const k = once
        ? t / (d * (0.7 + hs(i + 8) * 0.6))
        : (t / d + hs(i + 31)) % 1;
      if (k >= 1) continue;
      const an = (hs(i + 1) - 0.5) * 3,
        X = x + Math.sin(an) * r * k * (0.3 + hs(i + 2)),
        Y = y - r * up * k * (0.3 + hs(i + 4) * 0.9) + r * 2.1 * k * k,
        q = size * (0.5 + hs(i + 6));
      c.save();
      c.globalAlpha = Math.min(1, (1 - k) * 2.4);
      c.translate(X, Y);
      c.rotate(i + t * 0.006 * (hs(i + 3) - 0.5) * 5);
      c.fillStyle = cols[i % cols.length];
      c.beginPath();
      c.moveTo(-q * 1.7, -q * 0.3);
      c.lineTo(q * 1.5, -q * 0.45);
      c.lineTo(q * 1.9, q * 0.15);
      c.lineTo(-q * 1.4, q * 0.4);
      c.fill();
      c.restore();
    }
  };
  // 広がる細い輪。白い空間でも見え、絵を白く飛ばさないように、足し算ではなく薄い色で重ねる
  const halo = (t, x, y, d, r, col = "128,156,204", a = 0.42) => {
    const p = t / d;
    if (p < 0 || p > 1) return;
    const n = 30 + Math.ceil(r * 0.24),
      q = 0.3 + 0.7 * eo(p);
    for (let i = 0; i < n; i++) {
      const v = (i / n) * Math.PI * 2;
      glow(
        x + Math.cos(v) * r * q,
        y + Math.sin(v) * r * q * 0.8,
        (16 + r * 0.05) * (1 - p * 0.3),
        col,
        (1 - p) * a * Math.min(1, p * 8),
      );
    }
    c.globalAlpha = 1;
  };
  // 影の敵がほどけた黒い霧。x, y から外へ流れて薄れる。ax は横へ流れる量
  const smoke = (t, x, y, o = {}) => {
    const { n = 16, r = 420, d = 900, ax = 0, z = 1 } = o;
    if (t < 0) return;
    for (let i = 0; i < n; i++) {
      const k = (t / d + hs(i + 31)) % 1,
        an = hs(i + 1) * 6.28,
        q = eo(k);
      glow(
        x + Math.cos(an) * r * q * (0.3 + hs(i + 2) * 0.7) + ax * q,
        y + Math.sin(an) * r * q * (0.2 + hs(i + 4) * 0.5) - 120 * q * z,
        (46 + hs(i + 6) * 70) * z * (0.6 + q),
        ["34,38,48", "58,64,78", "92,100,116"][i % 3],
        Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.5,
      );
    }
    c.globalAlpha = 1;
  };
  // 着地の白い土けむり。中心から外へ、ふくらみながら広がる
  const dust = (t, x, y, o = {}) => {
    const {
        n = 26,
        d = 1500,
        r = 900,
        z = 1,
        cols = ["226,232,240", "255,255,255", "238,226,226"],
      } = o,
      p = t / d;
    if (p < 0 || p > 1) return;
    for (let i = 0; i < n; i++) {
      const s = hs(i + 3) * 2 - 1,
        q = eo(p);
      glow(
        x + s * r * q * (0.4 + hs(i)),
        y - hs(i + 7) * 230 * z * q + 30 * p,
        (90 + hs(i + 5) * 170) * z * (0.5 + q),
        cols[i % cols.length],
        (1 - p) ** 1.2 * 0.8,
      );
    }
    c.globalAlpha = 1;
  };
  const word = (s, x, y, size, t, o = {}) =>
    title(s, x, y, size, {
      t,
      step: o.step ?? 35,
      d: 120,
      from: o.from ?? 1.24,
      fill: o.fill ?? INK,
      edges: [[PAPER, 0.235]],
      gap: o.gap ?? 0.105,
      mid: o.mid ?? 1,
      r: o.r ?? -0.06,
      skew: 0.1,
    });

  /* ---- 1G\u3000白い空間で電話をするナギ ---- */
  S.call = {
    tr: "fade",
    bgm: [
      "theme",
      {
        at: 0,
        fade: 0.2,
      },
    ],
    done: 1500,
    enter(a) {
      a(0, "void");
      a(60, "hit", 0.8);
    },
    draw(t) {
      const P = PT.call;
      art("call", push(t, 1.02, 1.045, 1500), ...P.f, ...sway(t));
      mist(t, {
        y0: 560,
        a: 0.3,
      });
      motes(t);
      say("話を しよう。", t, {
        at: 40,
        size: 106,
        x: 430,
        y: 430,
        gap: 0.075,
      });
      nextTag(t, { y: 50 });
    },
  };
  // 2G 電話口で言い直す
  S.phone = {
    tr: "soft",
    len: 1400,
    enter(a) {
      a(40, "hit", 0.7);
    },
    draw(t) {
      art("phone", push(t, 1.03, 1.1, 1600), ...PT.phone.f, ...sway(t));
      mist(t + 900, {
        y0: 620,
        a: 0.32,
      });
      motes(t + 900);
      say("あれは 今から 36万……", t, {
        at: 40,
        out: 1240,
        size: 92,
      });
    },
  };
  S.watch = {
    tr: "soft",
    done: 1300,
    enter(a) {
      a(120, "hit", 0.8);
    },
    draw(t) {
      // 同じ顔で引きと寄りを二重写しにしない。まず前の画角を保ち、言い直すところで素早く寄る。
      const p = eio(seg(t, 130, 245));
      art(
        "phone",
        push(t, 1.102, 1.174, 2600) + 0.24 * p,
        ...PT.phone.f.map((v, i) => lerp(v, PT.phone.near[i], p)),
        ...sway(t + S.phone.len),
      );
      mist(t + S.phone.len + 900, {
        y0: 620,
        a: 0.32,
      });
      motes(t + S.phone.len + 900);
      say("いや、36分前 だったか。", t, {
        at: 120,
        size: 93,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 3G\u3000振り向くナギ。スティックは次のレバーまで見せない ---- */
  const turned = (t, line, d = 1500, z = 1.12) => {
    art("turn", push(t, 1.03, z, d), ...PT.turn.f, ...sway(t));
    mist(t, {
      y0: 620,
      dx: 130,
      a: 0.34,
    });
    motes(t, {
      v: 1.6,
    });
    say("そんな スティックで 大丈夫か？", t, {
      at: line,
    });
  };
  S.turn = {
    tr: "whip",
    done: 1300,
    enter(a) {
      a(0, "turn");
      a(260, "hit", 0.7);
    },
    draw(t) {
      turned(t, 140, 4200, 1.2);
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 4G\u3000「まだ 折れてない」の1カットだけ ---- */
  S.stance = {
    tr: "whip",
    done: 1200,
    enter(a) {
      a(0, "brace");
      a(255, "hit", 0.6);
    },
    draw(t) {
      const P = PT.stance,
        s = push(t, 1.03, 1.093, 4200),
        d = plus(sway(t), jolt(t, 8, 300));
      art("stance", s, ...P.f, ...d);
      const [x, y] = spot("stance", s, ...P.f, ...P.crack);
      bits(t - 150, x + d[0], y + d[1], {
        n: 9,
        r: 150,
        d: 1300,
        size: 8,
        up: 0.2,
      });
      mist(t, {
        y0: 640,
        dx: 150,
        a: 0.34,
      });
      say("大丈夫だ、まだ 折れてない。", t, {
        at: 135,
        size: 93,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };
  /* ---- 5G\u3000レバーで崖から飛び降り、振りかぶって、折れる寸前 ---- */
  // 崖の背景の前で、切り抜いたメルを動かす。q は 0 で画面の上の外（崖の上）、1 で雲の上の宙
  const flight = (t, q, d) => {
    const P = PT.leap,
      s = lerp(1.12, 1.25, q),
      fy = lerp(0.36, 0.6, q);
    art("leapbg", s, lerp(0.4, 0.5, q), fy, ...d);
    const h = P.h * H * lerp(0.8, 1.06, q),
      x = lerp(W * 0.33, W * 0.52, q) + d[0],
      y = lerp(-H * 0.5, H * 0.5, q) + d[1];
    sprite("leap-left", x, y, h, {
      ax: 0.5,
      ay: 0.5,
      r: lerp(-0.2, 0.02, q) + Math.sin(t * 0.0021) * 0.012,
    });
  };
  S.leap = {
    tr: "whipU",
    len: 1300,
    enter(a) {
      a(0, "leap");
    },
    draw(t) {
      const q = 0.27 + 0.67 * eo(seg(t, 0, 750)) + 0.06 * seg(t, 315, 955);
      flight(t, q, plus(sway(t, 7), jolt(t, 10, 320)));
      mist(t, {
        n: 16,
        dx: 40,
        dy: -lerp(900, 420, seg(t, 0, 1400)),
        y0: 0,
        y1: 900,
        a: 0.26,
        r: 240,
      });
      motes(t, {
        v: 3.4,
        n: 30,
      });
    },
  };
  const RS = [1.04, 1.072]; // 振りかぶりから折れた後まで、同じ画角で少しずつ寄る
  const face3 = (t) => lerp(...RS, eo(seg(t, 0, 1900)));
  // ひびの所で先だけが少しずつ傾く。0 はまっすぐ
  const bend = (t) =>
    -0.05 * eo(seg(t, 430, 110)) -
    0.07 * eo(seg(t, 760, 110)) +
    (t > 430 ? Math.sin(t * 0.034) * 0.0035 : 0);
  S.raise = {
    tr: "whip",
    done: 950,
    enter(a) {
      a(0, "windup");
      a(430, "mishi");
    },
    draw(t) {
      const P = PT.raise,
        s = face3(t),
        d = plus(sway(t), jolt(t - 430, 5, 220), jolt(t - 760, 6, 240)),
        on = t >= 430;
      art(on ? "broke" : "raise", s, ...P.f, ...d);
      const [sx, sy] = spot("broke", s, ...P.f, ...P.stump);
      mist(t, {
        y0: 600,
        dx: -90,
        a: 0.36,
      });
      motes(t);
      if (on) {
        const r = bend(t),
          X = sx + d[0],
          Y = sy + d[1];
        tip(fly(0, s, d, r), r);
        bits(t - 430, X, Y, {
          n: 9,
          r: 130,
          d: 1200,
          size: 6,
          up: 0.25,
        });
      }
      word("ミシッ……", P.creak[0], P.creak[1], 95, t - 430, {
        step: 45,
        from: 1.13,
      });
      nextTag(t, {
        y: 50,
      });
    },
  };

  /* ---- 6G\u3000レバーで折れる ---- */
  // 折れた先の位置。0 で手元、1 で敵の頭の上
  const TOK = 430;
  const fly = (p, s, d, bendAngle = 0) => {
    const P = PT.raise,
      [ax, ay, m] = spot("broke", s, ...P.f, ...P.tip),
      [bx, by] = spot("broke", s, ...P.f, ...P.head),
      [sx, sy] = spot("broke", s, ...P.f, ...P.stump),
      ux = ax - sx,
      uy = ay - sy,
      x = sx + ux * Math.cos(bendAngle) - uy * Math.sin(bendAngle),
      y = sy + ux * Math.sin(bendAngle) + uy * Math.cos(bendAngle);
    // 折れ口から飛び出した先を、縦に回っても画面に収まる低い放物線で頭まで運ぶ。
    return {
      x: lerp(x, bx, p) + d[0],
      y: lerp(y, by, p) - 4 * p * (1 - p) * 12 + d[1],
      m,
    };
  };
  const tip = (q, r, a = 1) =>
    sprite("tip", q.x, q.y, PT.raise.h * H * q.m, {
      ax: 0.5,
      ay: 0.5,
      r,
      a,
    });
  more({
    ...kit,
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
  });
}
